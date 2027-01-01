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
    judge = score.MODULE + "/Judge.lua"
    version = "v1.24.1"

    def test_distributed_patch_targets(self):
        for version, hashes in score.HASHES.items():
            with self.subTest(version=version):
                delta = score.PATCH_DIR / f"auction-score60-{version}.patch"
                stats = subprocess.check_output(["git", "apply", "--numstat", "--unidiff-zero"],
                                                input=score.normalized(delta.read_bytes()), cwd=ROOT)
                self.assertEqual({line.split("\t")[-1] for line in stats.decode().splitlines()}, set(hashes))

    def setUp(self):
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))
        self.home = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.object(Path, "home", return_value=self.home))
        self.root = self.home / "遊戲 World of Warcraft"
        self.client = self.root / "_forever_"
        self.addons = self.client / "Interface/AddOns"
        self.client.mkdir(parents=True)
        (self.client / ".flavor.info").write_text("Product Flavor!STRING:0\nwowf\n")
        self.backups = self.home / ".config/wow-forever/patches"

    def set_version(self, version):
        for addon in (score.CORE, score.MODULE):
            (self.addons / addon).mkdir(parents=True, exist_ok=True)
            (self.addons / addon / (addon + ".toc")).write_text("## Version: " + version + "\n")

    def fixture(self, version=None):
        # Use synthetic Lua files, including the Windows autocrlf form of the patch.
        version = version or self.version
        self.set_version(version)
        hashes, edits, self.old, self.new = {}, [], {}, {}
        for i, name in enumerate(score.HASHES[version]):
            first = f"-- {name}\nlocal value = 59\n"
            second = f"-- {name}\nlocal value = 60 -- {version}\n"
            hashes[name] = tuple(hashlib.sha256(x.encode()).hexdigest() for x in (first, second))
            edits.extend(difflib.unified_diff(first.splitlines(True), second.splitlines(True),
                                              "a/" + name, "b/" + name, n=0))
            prefix = codecs.BOM_UTF8 if i % 2 else b""
            end = b"\r\n" if i < 3 else b"\n"
            self.old[name], self.new[name] = (prefix + x.encode().replace(b"\n", end) for x in (first, second))
            (self.addons / name).write_bytes(self.old[name])
        self.delta = self.home / f"auction-score60-{version}.patch"
        self.delta.write_bytes("".join(edits).replace("\n", "\r\n").encode())
        self.enterContext(patch.object(score, "PATCH_DIR", self.home))
        self.enterContext(patch.dict(score.HASHES, {version: hashes}))

    def contents(self):
        return self.read(self.addons)

    @staticmethod
    def read(folder):
        return {p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.glob("*/*.lua")}

    def test_roundtrip_and_idempotence(self):
        self.fixture()
        score.run("check", self.root)
        self.assertFalse(self.backups.exists())
        score.run("apply", self.client)
        self.assertEqual(self.contents(), self.new)
        self.assertIn("背景排名模組", sys.stdout.getvalue())
        self.assertIn("推薦購買 → 裝備", sys.stdout.getvalue())
        with patch.object(score, "install") as install:
            score.run("apply", self.root)
            install.assert_not_called()
        backup, = self.backups.iterdir()
        self.assertEqual(self.read(backup), self.old)
        score.run("restore", self.root)
        score.run("restore", self.client)
        self.assertEqual(self.contents(), self.old)
        self.assertEqual(len(list(self.backups.iterdir())), 2)

    def test_version_flavor_edits_and_partial_patch(self):
        self.fixture()
        for path, data in (
            (self.client / ".flavor.info", b"Product\nwow\n"),
            (self.addons / score.CORE / (score.CORE + ".toc"), b"## Version: v2\n"),
            (self.addons / score.MODULE / (score.MODULE + ".toc"), b"## Version: v2\n"),
            (self.addons / score.MODULE / (score.MODULE + ".toc"), b"## Version: v1.23.1\n"),
            (self.addons / self.judge, b"-- custom\n"),
            (self.addons / self.judge, self.new[self.judge]),
            (self.addons / score.CORE / "Equipped.lua", self.new[score.CORE + "/Equipped.lua"]),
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

    def test_legacy_restore_and_version_specific_hashes(self):
        for version in ("v1.23.1", "v1.24.0"):
            with self.subTest(version=version):
                self.fixture(version)
                score.run("apply", self.root)
                self.assertEqual(self.contents(), self.new)
                self.set_version(self.version)
                with self.assertRaises(ValueError):
                    score.run("restore", self.root)
                self.assertEqual(self.contents(), self.new)
                self.set_version(version)
                score.run("restore", self.root)
                self.assertEqual(self.contents(), self.old)

    def test_1241_only_core_fingerprints_changed(self):
        old, new = score.HASHES["v1.24.0"], score.HASHES["v1.24.1"]
        self.assertEqual(old.keys(), new.keys())
        for name in old:
            if name.startswith(score.MODULE + "/"):
                self.assertEqual(old[name], new[name])
            else:
                self.assertTrue(set(old[name]).isdisjoint(new[name]))

    def test_unknown_matching_versions_rejected(self):
        self.fixture()
        self.set_version("v2")
        with self.assertRaises(ValueError):
            score.run("apply", self.root)
        self.assertFalse(self.backups.exists())

    def test_wrong_output_never_installed(self):
        self.fixture()
        self.delta.write_bytes(self.delta.read_bytes().replace(b"value = 60", b"value = 65"))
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

    def test_backup_mismatch_prevents_install(self):
        self.fixture()
        read = Path.read_bytes

        def corrupt_backup(path):
            return b"corrupt" if self.backups in path.parents else read(path)

        with patch.object(Path, "read_bytes", corrupt_backup), self.assertRaisesRegex(ValueError, "備份回讀"):
            score.run("apply", self.root)
        self.assertEqual(self.contents(), self.old)
