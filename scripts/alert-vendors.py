"""Verify NPC payouts for up to 24 cheap official AH candidates per collection."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor

from blizzard_api import Api, get_token


def official_sell_prices(ids):
    api = Api("tw", get_token())

    def check(item_id):
        try:
            response = api.get(f"/data/wow/item/{item_id}", kind="static", timeout=7)
        except (OSError, ValueError):
            return item_id, None
        preview = (response["payload"] or {}).get("preview_item") or {}
        return item_id, (preview.get("sell_price") or {}).get("value")

    with ThreadPoolExecutor(max_workers=6) as workers:
        return {item_id: price for item_id, price in workers.map(check, ids)
                if type(price) is int and price > 0}


if __name__ == "__main__":
    ids = json.load(sys.stdin)
    if not isinstance(ids, list) or len(ids) > 24 or any(type(i) is not int or i < 1 for i in ids):
        raise SystemExit("預期最多 24 個有效物品 ID")
    print(json.dumps(official_sell_prices(ids) if ids else {}))
