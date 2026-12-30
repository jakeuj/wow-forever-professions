#!/usr/bin/env python3
"""檢查、套用或還原 Forever Leveling BiS 拍賣場的 60 級評分開關，含背包、銀行與信箱比裝。"""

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
VERSION = "v1.23.1"
PATCH = Path(__file__).resolve().parents[1] / "data" / f"auction-score60-{VERSION}.patch"

# SHA-256 of the original and patched files, without a UTF-8 BOM and with LF.
HASHES = {
    CORE + "/Equipped.lua": ("1b2f28cd9144089cc2f752240fa7f93b264539a06ac570131d9d39819bcd57b9",
                             "69dec49b03337ab8ce900d5e47d1a458ba839e299c0870353d15d9a5404113aa"),
    CORE + "/Tooltip.lua": ("fe1870777623883bc6343e9da13c4ad633457df9af913b7aca73d63b18511378",
                            "1bd67b7188b3dd55494a36498c7760997f38de3eb723df850567a6b1bd3347a3"),
    MODULE + "/Judge.lua": ("e371bee12b9b6afa2caa23a45ea55a827e89ca1f109d44616dbe5346e0b46b8e",
                            "5cb063dfd8397a5413d7c75832728b01427048b7e8c2227bb16e13e8d9ea5f63"),
    MODULE + "/Locales.lua": ("d8f3633a30a7b65cf53adb3789296c80207d5be164366cc9957784f17020f193",
                              "ac50302bf66b4689e881160f00d935f85eec697d33fde2f9bf24bb852b4a5ea5"),
    MODULE + "/Menus.lua": ("2a8b00e563b45f34fd4d15e81046f788e955465e2b4b283e13023f18f60f5579",
                            "12dc5886ae68364ad8d700c0cf195f1ed988f534337b4204e5e42f18af3576b3"),
    MODULE + "/Tip.lua": ("cdfcd756a18d549031ee32afe181bede3d59ccff1ee12c7e018d88189266c9bf",
                          "f65152243ec43b4cb1f1e510431262673072a625e7f31d0201333c168874c47a"),
}


def locate(root):
    client = root if root.name.lower() == "_forever_" else root / "_forever_"
    if not client.is_dir() or read_flavor(client) not in (None, "wowf"):
        raise ValueError(f"找不到永恆客戶端，請用 --root 指定含 _forever_ 的目錄。檢查路徑 {client}")
    addons = client / "Interface" / "AddOns"
    for name in (CORE, MODULE):
        version = read_toc(addons / name / (name + ".toc")).get("version")
        if version != VERSION:
            raise ValueError(f"{name} 版本為 {version}，此修補只支援 {VERSION}。請先核對新版程式。")
    return addons


def normalized(raw):
    return raw.removeprefix(codecs.BOM_UTF8).replace(b"\r\n", b"\n")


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
            (work / name).parent.mkdir(exist_ok=True)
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


def install(addons, before, after):
    backups = Path.home() / ".config" / "wow-forever" / "patches"
    backups.mkdir(parents=True, exist_ok=True)
    backup = Path(tempfile.mkdtemp(prefix=datetime.now().strftime("auction-score60-%Y%m%d-%H%M%S-"), dir=backups))
    for name, raw in before.items():
        (backup / name).parent.mkdir(exist_ok=True)
        (backup / name).write_bytes(raw)
    print(f"變更前的 {len(before)} 個檔案已備份到 {backup}")
    changed = []
    try:
        for name in before:
            replace(addons / name, before[name], after[name])
            changed.append(name)
        if any((addons / n).read_bytes() != raw for n, raw in after.items()):
            raise ValueError("安裝後回讀不符。")
    except (OSError, ValueError) as error:
        failed = []
        for name in reversed(changed):
            try:
                replace(addons / name, after[name], before[name])
            except (OSError, ValueError):
                failed.append(name)
        if failed:
            raise ValueError(f"請依備份檢查未能回復的檔案 {', '.join(failed)}。原錯誤為 {error}") from error
        raise


def run(action, root):
    addons = locate(root)
    print(f"{CORE} {VERSION}  {addons}")
    files = {name: (addons / name).read_bytes() for name in HASHES}
    current = patched(files)
    print("已套用 60 級評分修補。" if current else "原版，可套用 60 級評分修補。")
    if action == "check" or current == (action == "apply"):
        return
    install(addons, files, prepare(files, reverse=current))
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
