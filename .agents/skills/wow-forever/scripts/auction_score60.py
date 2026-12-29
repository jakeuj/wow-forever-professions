#!/usr/bin/env python3
"""檢查、套用或還原 Forever Leveling BiS 拍賣場的 60 級評分開關。"""

import argparse
import codecs
from datetime import datetime
import hashlib
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile

from auctionator_prices import resolve_wow_root
from inspect_install import read_flavor, read_toc

CORE = "ForeverLevelingBiS"
MODULE = CORE + "_Auction"
VERSION = "v1.23.0"
PATCH = Path(__file__).resolve().parents[1] / "data" / f"auction-score60-{VERSION}.patch"

# SHA-256 of the original and patched files, without a UTF-8 BOM and with LF.
HASHES = {
    "Judge.lua": ("4f5c0e0134db7a5aa512067efa7ebec2f84a1e632a377f467efbf228c8fa3aeb",
                  "eae11d8a3fd37017bd1571bded2cb99c7c6fc525f1256fbefaf0d026a21cbb86"),
    "Locales.lua": ("0ab678fa8a24b87fc0986c05d854baaf6f1404ed1b07c957eeb7c6533a14fc16",
                    "b2dd59c9b5fcd55f9a0d820964eed029a1ca87207dfb6977d61add6476431303"),
    "Menus.lua": ("c947e0d25083634a0f9e8283053d8acae090ddb7a3ab12c70e833ab30e824a4b",
                  "11644ab575e235fc674aff83318dce648af2568cb8feba2ae9b59c9ff63dcfc4"),
    "Tip.lua": ("cdfcd756a18d549031ee32afe181bede3d59ccff1ee12c7e018d88189266c9bf",
                "f65152243ec43b4cb1f1e510431262673072a625e7f31d0201333c168874c47a"),
}

# The first release of this patch started the level-60 view at 50. Only Judge.lua differs.
EARLIER = "cd5058ba6b605e7fb521ac53764f8133095670b412cbe29da6c1c0e9b3a3f3dc"
EARLIER_EDITS = ((b"starts at 50-60.", b"starts at 40-60."),
                 (b"under = 10, defaultUnder = 10", b"under = 20, defaultUnder = 20"))


def locate(root):
    client = root if root.name.lower() == "_forever_" else root / "_forever_"
    if not client.is_dir() or read_flavor(client) not in (None, "wowf"):
        raise ValueError(f"找不到永恆客戶端，請用 --root 指定含 _forever_ 的目錄。檢查路徑 {client}")
    addons = client / "Interface" / "AddOns"
    for name in (CORE, MODULE):
        version = read_toc(addons / name / (name + ".toc")).get("version")
        if version != VERSION:
            raise ValueError(f"{name} 版本為 {version}，此修補只支援 {VERSION}。請先核對新版程式。")
    return addons / MODULE


def normalized(raw):
    return raw.removeprefix(codecs.BOM_UTF8).replace(b"\r\n", b"\n")


def upgraded(files):
    """Bring the earlier patch up to date in memory. Other files come back unchanged."""
    raw = files["Judge.lua"]
    if hashlib.sha256(normalized(raw)).hexdigest() != EARLIER:
        return files
    for old, new in EARLIER_EDITS:
        raw = raw.replace(old, new)
    return {**files, "Judge.lua": raw}


def patched(files):
    states = set()
    for name, hashes in HASHES.items():
        raw = files[name]
        if b"\r\n" in raw and b"\n" in raw.replace(b"\r\n", b""):
            raise ValueError(f"{name} 混用 LF 與 CRLF，請先確認原檔。")
        digest = hashlib.sha256(normalized(raw)).hexdigest()
        if digest not in hashes:
            raise ValueError(f"{name} 與已驗證的 {VERSION} 不符，請先比對其他本機修改。")
        states.add(digest == hashes[1])
    if len(states) != 1:
        raise ValueError("只套用過部分檔案，請先比對備份，避免混用版本。")
    return states.pop()


def prepare(files, reverse):
    # Apply only to disposable copies. Verify both sides of the zero-context diff.
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        for name, raw in files.items():
            (work / name).write_bytes(normalized(raw))
        cmd = ["git", "-c", "core.autocrlf=false", "apply", "--unidiff-zero"]
        if reverse:
            cmd.append("--reverse")
        subprocess.run(cmd, cwd=work, input=normalized(PATCH.read_bytes()), check=True)
        result = {}
        for name, raw in files.items():
            data = (work / name).read_bytes()
            if b"\r\n" in raw:
                data = data.replace(b"\n", b"\r\n")
            result[name] = (codecs.BOM_UTF8 if raw.startswith(codecs.BOM_UTF8) else b"") + data
    if patched(result) == reverse:
        raise ValueError("修補結果不符預期，未寫入遊戲目錄。")
    return result


def replace(path, expected, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        tmp = Path(stream.name)
    try:
        tmp.write_bytes(data)
        tmp.chmod(stat.S_IMODE(path.stat().st_mode))
        if path.is_symlink() or path.read_bytes() != expected:
            raise ValueError(f"{path.name} 已被其他程式改動，停止覆寫。")
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def install(folder, before, after):
    backups = Path.home() / ".config" / "wow-forever" / "patches"
    backups.mkdir(parents=True, exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix=datetime.now().strftime("auction-score60-%Y%m%d-%H%M%S-"), dir=backups))
    for name, raw in before.items():
        (backup / name).write_bytes(raw)
    print(f"變更前的四個檔案已備份到 {backup}")
    changed = []
    try:
        for name in before:
            replace(folder / name, before[name], after[name])
            changed.append(name)
        if any((folder / n).read_bytes() != raw for n, raw in after.items()):
            raise ValueError("安裝後回讀不符。")
    except (OSError, ValueError) as error:
        failed = []
        for name in reversed(changed):
            try:
                replace(folder / name, after[name], before[name])
            except (OSError, ValueError):
                failed.append(name)
        if failed:
            raise ValueError(f"請依備份檢查未能回復的檔案 {', '.join(failed)}。原錯誤為 {error}") from error
        raise


def run(action, root):
    folder = locate(root)
    print(f"{MODULE} {VERSION}  {folder}")
    files = {name: (folder / name).read_bytes() for name in HASHES}
    latest = upgraded(files)
    current, earlier = patched(latest), latest is not files
    print("已套用舊版修補，60 級評分從需求 50 級找起。執行 apply 可更新為 40 級。" if earlier else
          "已套用 60 級評分修補。" if current else "原版，可套用 60 級評分修補。")
    if action == "check" or current == (action == "apply") and not earlier:
        return
    result = latest if earlier and action == "apply" else prepare(latest, reverse=current)
    install(folder, files, result)
    print("已還原原版。請重新載入介面。" if action == "restore" else
          "已套用並驗證。重新載入後，到推薦購買 → 角色，勾選「以 60 級評分」。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("check", "apply", "restore"), nargs="?", default="check")
    parser.add_argument("--root", help="WoW 安裝根目錄或 _forever_。預設依本機 local.md 和常用安裝路徑尋找。")
    args = parser.parse_args()
    try:
        run(args.action, resolve_wow_root(args.root).resolve())
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"操作失敗。{error}\n")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
