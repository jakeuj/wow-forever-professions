"""Read the catalog and Forever tooltip values for selling equipment to a merchant."""

import json
from pathlib import Path
import re

CATALOG = Path(__file__).resolve().parents[4] / "market" / "data.json"
SELL_PRICE = re.compile(r'<div class="whtt-sellprice">售價:\s*(.*?)</div>', re.S)
COINS = re.compile(r'<span class="money(gold|silver|copper)">([\d,]+)</span>')
COPPER_PER_COIN = {"gold": 10000, "silver": 100, "copper": 1}


def tooltip_vendor_sell(tooltip):
    sale = SELL_PRICE.search(tooltip or "")
    coins = COINS.findall(sale[1]) if sale else []
    return sum(COPPER_PER_COIN[coin] * int(amount.replace(",", "")) for coin, amount in coins) if coins else None


def catalog_vendor_prices(path=CATALOG):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        item_id = data["fields"].index("id")
        value = data["fields"].index("vendorSellCopper")
    except (OSError, ValueError, KeyError):
        return {}
    return {row[item_id]: row[value] for row in data["items"]
            if len(row) > value and type(row[value]) is int and row[value] >= 0}


def gear_cost(price, vendor_sell):
    return {"buyoutCopper": price, "vendorSellCopper": vendor_sell,
            "netCostCopper": price - vendor_sell if vendor_sell is not None else None}
