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
PATCH_DIR = Path(__file__).resolve().parents[1] / "data"

# SHA-256 of the original and patched files, without a UTF-8 BOM and with LF.
HASHES = {
    "v1.23.1": {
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
    },
    "v1.24.0": {
        CORE + "/Equipped.lua": ("1b2f28cd9144089cc2f752240fa7f93b264539a06ac570131d9d39819bcd57b9",
                                 "0b41d8efc3d03bb59b2043af5ec1755651837d155eed0e7f5ed47eb61a4050eb"),
        CORE + "/Tooltip.lua": ("7c4f8264d2f459140f879a905fee02dd0466671e8903ee8e0a46ad6e63674757",
                                "7cc1605d17738b532947720a30fe20074560037c28a8af41e080d0b67c03e2d3"),
        MODULE + "/Judge.lua": ("6956a67caed58cc334c5804c7757a7bc07da2bc28cce3871aa8e5fbb490c2cf7",
                                "0cf8974b3a43044d48e8ae9e6c5f307429db095db7822bb3be6ec999a44c9f11"),
        MODULE + "/Locales.lua": ("8c8cd7ae2daa668fe6f2f2fdb83f456b79304cd3b00c28242ac608ef38c69dbb",
                                  "81890f65cfa7d6305c0846fb6e6446ac1bfb9a4c5e04309de956ad90b06644b0"),
        MODULE + "/Menus.lua": ("a81382621e7bb1e2390bbddd450ee63826095f5840ac23518ed4affe1ecba0fc",
                                "7a8bf17b65aa20f647aee17442ef4c6c174ff7c32dbe43f17191604cb31780c8"),
        MODULE + "/Tip.lua": ("f9b56c870d7b009c1e0535210eb2150ae844ce72df18f13e26e1a11833976690",
                              "9d5103629c4d4fd22129cbe482e71f3a4dd36dc81024e1b68fb6d879534ed8d7"),
    },
}

# v1.24.1 changes the two core files. All four auction files match v1.24.0 on both sides.
HASHES["v1.24.1"] = {
    **HASHES["v1.24.0"],
    CORE + "/Equipped.lua": ("15dda24f2a944347b0a56791a25600d9abc7885decba80d260488739cecd6886",
                             "6bd40f4deb91c74421ae3dda37fe7796224da02dcfa42ac6bb1af1b9e4644fc9"),
    CORE + "/Tooltip.lua": ("97b84bbbe0334bd75fb6e647cac2a5c55cbc958e612ed965b16f64e1376d62eb",
                            "f768413d5127770f147b72a158a4a3f098fca8770086bc7f853354756b04c7c9"),
}


def locate(root):
    client = root if root.name.lower() == "_forever_" else root / "_forever_"
    if not client.is_dir() or read_flavor(client) not in (None, "wowf"):
        raise ValueError(f"找不到永恆客戶端，請用 --root 指定含 _forever_ 的目錄。檢查路徑 {client}")
    addons = client / "Interface" / "AddOns"
    core, module = (read_toc(addons / name / (name + ".toc")).get("version") for name in (CORE, MODULE))
    if core != module:
        raise ValueError(f"{CORE} {core} 與 {MODULE} {module} 版本不一致，請先核對安裝。")
    if core not in HASHES:
        raise ValueError(f"{CORE} 版本為 {core}，此修補只支援 {'、'.join(HASHES)}。請先核對新版程式。")
    return addons, core


def normalized(raw):
    return raw.removeprefix(codecs.BOM_UTF8).replace(b"\r\n", b"\n")


def patched(files, version):
    states = set()
    for name, hashes in HASHES[version].items():
        raw = files[name]
        if b"\r\n" in raw and b"\n" in raw.replace(b"\r\n", b""):
            raise ValueError(f"{name} 混用 LF 與 CRLF，請先確認原檔。")
        digest = hashlib.sha256(normalized(raw)).hexdigest()
        if digest not in hashes:
            raise ValueError(f"{name} 與已驗證的 {version} 不符，請先比對其他本機修改。")
        states.add(digest == hashes[1])
    if len(states) != 1:
        raise ValueError("只套用過部分檔案，請先比對備份，避免混用版本。")
    return states.pop()


def prepare(files, version, reverse):
    # Apply only to disposable copies. Verify both sides of the zero-context diff.
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        for name, raw in files.items():
            (work / name).parent.mkdir(exist_ok=True)
            (work / name).write_bytes(normalized(raw))
        cmd = ["git", "-c", "core.autocrlf=false", "apply", "--unidiff-zero"]
        if reverse:
            cmd.append("--reverse")
        patch = PATCH_DIR / f"auction-score60-{version}.patch"
        subprocess.run(cmd, cwd=work, input=normalized(patch.read_bytes()), check=True)
        result = {}
        for name, raw in files.items():
            data = (work / name).read_bytes()
            if b"\r\n" in raw:
                data = data.replace(b"\n", b"\r\n")
            result[name] = (codecs.BOM_UTF8 if raw.startswith(codecs.BOM_UTF8) else b"") + data
    if patched(result, version) == reverse:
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
    if any((backup / name).read_bytes() != raw for name, raw in before.items()):
        raise ValueError(f"備份回讀不符，未寫入遊戲目錄。請檢查 {backup}")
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
    addons, version = locate(root)
    print(f"{CORE} {version}  {addons}")
    files = {name: (addons / name).read_bytes() for name in HASHES[version]}
    current = patched(files, version)
    print("已套用 60 級評分修補。" if current else "原版，可套用 60 級評分修補。")
    if action == "check" or current == (action == "apply"):
        return
    install(addons, files, prepare(files, version, reverse=current))
    if action == "restore":
        print("已還原原版。請重新載入介面。")
    elif version == "v1.24.1":
        print("已套用並驗證。更新後請完整重啟遊戲以載入背景排名模組。若更新後已重啟，只需 /reload。"
              "到推薦購買 → 裝備 → 左上角角色選單，勾選「以 60 級評分」。")
    elif version == "v1.24.0":
        print("已套用並驗證。更新後請完整重啟遊戲以載入消耗品模組，再到推薦購買 → 裝備 → 角色，勾選「以 60 級評分」。")
    else:
        print("已套用並驗證。重新載入後，到推薦購買 → 角色，勾選「以 60 級評分」。")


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
