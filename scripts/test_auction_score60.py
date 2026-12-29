import codecs
import contextlib
import difflib
import hashlib
import io
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
import auction_score60 as score  # noqa: E402


class Score60Test(unittest.TestCase):
    def test_distributed_patch_targets(self):
        stats = subprocess.check_output(["git", "apply", "--numstat", "--unidiff-zero"],
                                        input=score.normalized(score.PATCH.read_bytes()), cwd=ROOT)
        self.assertEqual({line.split("\t")[-1] for line in stats.decode().splitlines()}, set(score.HASHES))

    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(Path, "home", return_value=self.home))
        self.root = self.home / "遊戲 World of Warcraft"
        self.client = self.root / "_forever_"
        self.addons = self.client / "Interface/AddOns"
        self.folder = self.addons / score.MODULE
        for addon in (score.CORE, score.MODULE):
            (self.addons / addon).mkdir(parents=True)
            (self.addons / addon / (addon + ".toc")).write_text("## Version: " + score.VERSION + "\n")
        (self.client / ".flavor.info").write_text("Product Flavor!STRING:0\nwowf\n")
        self.backups = self.home / ".config/wow-forever/patches"

    def fixture(self):
        # Use synthetic Lua files, including the Windows autocrlf form of the patch.
        hashes, edits, self.old, self.new = {}, [], {}, {}
        for i, name in enumerate(score.HASHES):
            first = f"-- {name}\nlocal value = 59\n"
            second = f"-- {name}\nlocal value = 60\n"
            hashes[name] = tuple(hashlib.sha256(x.encode()).hexdigest() for x in (first, second))
            edits.extend(difflib.unified_diff(first.splitlines(True), second.splitlines(True),
                                              "a/" + name, "b/" + name, n=0))
            prefix = codecs.BOM_UTF8 if i % 2 else b""
            end = b"\r\n" if i < 2 else b"\n"
            self.old[name], self.new[name] = (prefix + x.encode().replace(b"\n", end) for x in (first, second))
            (self.folder / name).write_bytes(self.old[name])
        delta = self.home / "change.patch"
        delta.write_bytes("".join(edits).replace("\n", "\r\n").encode())
        self.enterContext(patch.object(score, "PATCH", delta))
        self.enterContext(patch.object(score, "HASHES", hashes))

    def contents(self):
        return {p.name: p.read_bytes() for p in self.folder.glob("*.lua")}

    def test_roundtrip_and_idempotence(self):
        self.fixture()
        score.run("check", self.root)
        self.assertFalse(self.backups.exists())
        score.run("apply", self.client)
        self.assertEqual(self.contents(), self.new)
        score.run("apply", self.root)
        backup, = self.backups.iterdir()
        self.assertEqual({f.name: f.read_bytes() for f in backup.iterdir()}, self.old)
        score.run("restore", self.root)
        score.run("restore", self.client)
        self.assertEqual(self.contents(), self.old)
        self.assertEqual(len(list(self.backups.iterdir())), 2)

    def test_earlier_patch_is_updated_or_restored(self):
        self.fixture()
        # Judge.lua as the first release left it: patched, but with another value.
        earlier = {**self.new, "Judge.lua": self.new["Judge.lua"].replace(b"60", b"50")}
        digest = hashlib.sha256(score.normalized(earlier["Judge.lua"])).hexdigest()
        self.enterContext(patch.object(score, "EARLIER", digest))
        self.enterContext(patch.object(score, "EARLIER_EDITS", ((b"value = 50", b"value = 60"),)))
        for action, expected in (("apply", self.new), ("restore", self.old)):
            with self.subTest(action=action):
                for name, raw in earlier.items():
                    (self.folder / name).write_bytes(raw)
                score.run("check", self.root)
                self.assertEqual(self.contents(), earlier)
                score.run(action, self.root)
                self.assertEqual(self.contents(), expected)
        for backup in self.backups.iterdir():
            self.assertEqual({f.name: f.read_bytes() for f in backup.iterdir()}, earlier)
        # The other three files still have to be patched too.
        for name, raw in {**self.old, "Judge.lua": earlier["Judge.lua"]}.items():
            (self.folder / name).write_bytes(raw)
        with self.assertRaises(ValueError):
            score.run("apply", self.root)

    def test_version_flavor_edits_and_partial_patch(self):
        self.fixture()
        for path, data in (
            (self.client / ".flavor.info", b"Product\nwow\n"),
            (self.addons / score.CORE / (score.CORE + ".toc"), b"## Version: v2\n"),
            (self.folder / (score.MODULE + ".toc"), b"## Version: v2\n"),
            (self.folder / "Judge.lua", b"-- custom\n"),
            (self.folder / "Judge.lua", self.new["Judge.lua"]),
        ):
            with self.subTest(path=path, data=data):
                before = path.read_bytes()
                path.write_bytes(data)
                files = self.contents()
                for action in ("apply", "restore"):
                    with self.assertRaises(ValueError):
                        score.run(action, self.root)
                    self.assertEqual(self.contents(), files)
                path.write_bytes(before)
        self.assertFalse(self.backups.exists())

    def test_wrong_output_never_installed(self):
        self.fixture()
        score.PATCH.write_bytes(score.PATCH.read_bytes().replace(b"value = 60", b"value = 65"))
        with self.assertRaises(ValueError):
            score.run("apply", self.root)
        self.assertEqual(self.contents(), self.old)
        self.assertFalse(self.backups.exists())

    def test_midway_error_rolls_back(self):
        self.fixture()
        replace = score.replace

        def fail_second(path, expected, data):
            if path.name == "Locales.lua":
                raise PermissionError("locked")
            replace(path, expected, data)

        with patch.object(score, "replace", fail_second), self.assertRaises(PermissionError):
            score.run("apply", self.root)
        self.assertEqual(self.contents(), self.old)
