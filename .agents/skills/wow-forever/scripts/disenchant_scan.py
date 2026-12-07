"""Emit the latest local Horde prices for disenchant_ah.mjs; read-only and offline."""
import argparse
from datetime import datetime, timedelta, timezone
import json

import auctionator_prices as ap


def scan_snapshot(root):
    latest = None
    for path in ap.find_saved_files(root):
        try:
            scan = ap.horde_full_scan(path, with_ref=True)
        except (OSError, ValueError, IndexError, TypeError, AttributeError):
            continue
        if scan and (latest is None or scan[0] > latest[0]):
            latest = (*scan, path)
    standalone = ap.latest_forever_ah_scan(root)
    if standalone and (latest is None or standalone[0] >= latest[0]):
        stamp, depth, *_ = standalone
        updated = datetime.fromtimestamp(stamp, timezone(timedelta(hours=8)))
        return {"schema": 1, "region": "tw", "ruleset": 1, "house": 113, "source": "scan",
                "origin": "forever-ah", "updatedAt": updated.isoformat(), "depth": depth, "listedTotals": {}}
    if latest is None:
        raise ValueError("找不到部落完整掃描。請完成掃描後輸入 /reload。")

    stamp, rows, path = latest
    updated = datetime.fromtimestamp(stamp, timezone(timedelta(hours=8)))
    depth, unread = ap.scan_levels(rows)
    totals = {}
    started = ap.full_scan_started(path)
    if started and abs(started - stamp) <= ap.SAME_VISIT:
        database = ap.load_price_db(path).get("PvP Horde", {})
        day = (datetime.fromtimestamp(started, updated.tzinfo).date() - ap.DAY0).days
        for item_id in unread:
            row = rows[item_id]
            if not row.get("ref") or (row.get("q") or 0) <= 0:
                continue
            record = database.get(str(item_id), {})
            price = record.get("m")
            days = {int(d) for key in ("l", "h") for d in (record.get(key) or {})}
            if price and price > 0 and days and max(days) == day:
                totals[item_id] = row["q"]
                depth[item_id] = [[price, 1 if row["q"] == 1 else None]]
    return {"schema": 1, "region": "tw", "ruleset": 1, "house": 113, "source": "scan",
            "updatedAt": updated.isoformat(), "depth": depth, "listedTotals": totals}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root")
    args = parser.parse_args()
    try:
        print(json.dumps(scan_snapshot(ap.resolve_wow_root(args.root))))
    except (OSError, ValueError) as error:
        parser.exit(1, str(error) + "\n")
