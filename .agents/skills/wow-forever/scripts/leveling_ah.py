#!/usr/bin/env python3
"""Personal Horde AH brief using the same evaluator as the market page and private MCP."""
import argparse
import email.utils
import json
from pathlib import Path
import subprocess
import sys

import auction_changes as prices
import owner_sync as sync
from leveling_route import local_slug

REPO = Path(__file__).resolve().parents[4]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root")
    p.add_argument("--character")
    p.add_argument("--snapshot", type=Path, help="reuse an owner_sync --out file")
    p.add_argument("--auctions", help="official hourly record URL or path")
    p.add_argument("--category", default="全部")
    p.add_argument("--zone", default="")
    p.add_argument("--done-writs", nargs="*", type=int, default=[])
    p.add_argument("--json", action="store_true")
    args = p.parse_args()
    slug = args.character or local_slug("~/.config/wow-forever/local.md")
    if args.snapshot:
        owner = json.loads(args.snapshot.read_text(encoding="utf-8"))
    else:
        if not slug:
            p.error("請指定 --character 或在 local.md 填 API 角色 slug")
        owner, notes = sync.build_snapshot(sync.ap.resolve_wow_root(args.root), slug, profile=True)
        for note in notes:
            print(note, file=sys.stderr)
    market = None
    try:
        depth, stamp = prices.live_levels()
        market = {"schema": 1, "region": "tw", "house": 113, "ruleset": 1, "source": "official",
                  "updatedAt": email.utils.parsedate_to_datetime(stamp).isoformat(), "depth": depth}
    except (OSError, ValueError, TypeError, SystemExit) as error:
        print(f"官方價階暫缺：{error}", file=sys.stderr)
    try:
        record = prices.load_record(args.auctions)
    except (OSError, ValueError) as error:
        print(f"七天紀錄暫缺：{error}", file=sys.stderr)
        record = None
    data = {"owner": owner, "market": market, "record": record, "character": slug,
            "category": args.category, "zone": args.zone, "done": args.done_writs, "json": args.json}
    subprocess.run(["node", str(Path(__file__).with_name("leveling_ah.mjs"))], cwd=REPO,
                   input=json.dumps(data).encode(), check=True)


if __name__ == "__main__":
    main()
