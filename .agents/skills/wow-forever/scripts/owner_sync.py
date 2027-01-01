#!/usr/bin/env python3
"""Upload your own game saves to the guild Worker, for its private MCP address.

Run it on the computer with the game, after /reload (or logging out):

    python3 owner_sync.py                 # build and upload
    python3 owner_sync.py --dry-run --out <file>    # build only, to look at it
    python3 owner_sync.py status          # what the Worker holds now
    python3 owner_sync.py setup           # make both secrets, print the wrangler commands
    python3 owner_sync.py mcp-url         # copy the private MCP address (for Gemini)
    python3 owner_sync.py autosync install    # Windows/macOS: push after /reload or logout
    python3 owner_sync.py discord-buy-preview     # private eligible buys, no message sent
    python3 owner_sync.py discord-hourly-preview  # the hourly Discord report as it would read now

What goes up, as one JSON of a few hundred KB, each part with its own save time:
- scan: DungeonsForever's complete Horde scan (price levels per item; ids it could not read are
  listed so the Worker keeps another source's price for them).
- auctionator: Auctionator's last full scan: lowest price and units of every item listed on that
  day, and random-stat gear per bonus id ("gr:<item>:<suffix>" mapped with Data_Forever/Suffixes.lua).
- syndicator: every character's level (from its worn item links), money, worn items, bags, bank
  and mail, and where each tradable stack sits (places: bags, bank body, Nth bank bag, mail with
  its expiry, own auction listings).
- shop: level 60 upgrade candidates and stat deltas, independent of current listings.
- gear: auction_gear.py's upgrades for the main character (API 角色 slug in local.md), for each
  spec of its class, from Syndicator and the auction API or Auctionator scan.
The Publisher keeps a stored part when the pushed one is older, so pushing from a computer whose
saves are older does not undo a newer push. The Worker drops the whole snapshot 30 days after
the last push; `--delete` removes it now.

Secrets, never in the repo: OWNER_PUSH_TOKEN lets this script write (Publisher Worker secret),
OWNER_MCP_KEY lets the MCP read (Reader Worker secret). On macOS both live in the Keychain
(service wow-forever-owner-sync, accounts push and mcp); elsewhere set the environment variables
WOW_FOREVER_OWNER_PUSH_TOKEN and WOW_FOREVER_OWNER_MCP_KEY.
"""

import argparse
import datetime
import email.utils
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auction_gear as ag  # noqa: E402
import auctionator_prices as ap  # noqa: E402
import syndicator_inventory as si  # noqa: E402

SERVICE = "wow-forever-owner-sync"
SECRETS = {  # Keychain account: (Worker secret, environment variable, wrangler config in guild/worker)
    "push": ("OWNER_PUSH_TOKEN", "WOW_FOREVER_OWNER_PUSH_TOKEN", "wrangler.publish.toml"),
    "mcp": ("OWNER_MCP_KEY", "WOW_FOREVER_OWNER_MCP_KEY", "wrangler.toml"),
}
PUBLISH_URL = "https://dawnblade-guild-publish.jakeuj.workers.dev"
READER_URL = "https://dawnblade-guild-data.jakeuj.workers.dev"
HORDE = "PvP Horde"
TAIPEI = datetime.timezone(datetime.timedelta(hours=8))
USER_AGENT = "wow-forever-owner-sync/1.0"
AUTOSYNC_LABEL = "com.wow-forever.owner-sync"
AUTOSYNC_LOG = Path("~/Library/Logs/wow-forever-owner-sync.log").expanduser()
PART_OF = {"equipped": "equipped", "bags": "bags", "bankTabs": "bank", "bank": "bank", "mail": "mail"}
WHERE = {"equipped": "身上", "bags": "背包", "bankTabs": "銀行", "bank": "銀行", "mail": "信箱", "之前穿著": "之前穿著"}


def iso(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def taipei(text):
    when = datetime.datetime.fromisoformat(text.replace("Z", "+00:00"))
    return when.astimezone(TAIPEI).strftime("%m/%d %H:%M")


def slug_of(name):
    """The character API slug for "名字 姓氏": the same rule as players/model.mjs characterSlug."""
    return re.sub(r"\s+", "-", name.strip()).lower()


# ---- parts -----------------------------------------------------------------

def favorites_section(forever, slug):
    """Read the main character's Auction Star cache. Forever may save only its given name."""
    if not slug:
        return None
    from waylaid_crates import lua_table
    matches = []
    for path in forever.glob("WTF/Account/*/SavedVariables/AuctionStar.lua"):
        account = path.parent.parent
        roster = {slug_of(folder.name) for folder in account.glob("*/*") if (folder / "SavedVariables").is_dir()}
        if slug not in roster:
            continue
        data = (lua_table(path, "AuctionStarDB") or {}).get("data") or {}
        for raw_key, bucket in data.items():
            realm, faction, name = si.utf8(raw_key).split("|")
            if faction != "Horde" or realm not in ("", "PvP"):
                continue
            key = slug_of(name)
            possible = {s for s in roster if s == key or s.split("-")[0] == key}
            if possible != {slug} or not bucket.get("lastScan"):
                continue
            items = []
            for entry in (bucket.get("favorites") or {}).values():
                if not isinstance(entry.get("itemID"), int):
                    continue
                items.append({"id": entry["itemID"], "name": si.utf8(entry.get("name", "")),
                              "itemLevel": entry.get("itemLevel", 0), "suffix": entry.get("itemSuffix", 0),
                              "petSpeciesID": entry.get("petSpeciesID", 0), "minPrice": entry.get("minPrice"),
                              "quantity": entry.get("quantity"), "updated": entry.get("updated")})
            matches.append({"character": slug, "at": iso(bucket["lastScan"]), "savedAt": iso(path.stat().st_mtime), "items": items})
    return max(matches, key=lambda part: part["at"], default=None)


def character_section(api, slug, section):
    path = "professions" if section == "professions" else "quests/completed"
    result = api.get(f"/profile/wow/character/{slug}/{path}")
    data = result["payload"]
    if result["status"] != 200 or not result["last_modified"]:
        raise ValueError(f"{path}: HTTP {result['status']} 或時間不明")
    stamp = email.utils.parsedate_to_datetime(result["last_modified"]).timestamp()
    part = {"at": iso(stamp), "character": slug}
    if section == "quests":
        part["completed"] = [q["id"] for q in data["quests"]]
    else:
        skills = {}
        for row in data["primaries"] + data.get("secondaries", []):
            tiers = row.get("tiers") or []
            if tiers:
                strongest = max(tiers, key=lambda t: t.get("skill_points", 0))
                skills[str(row["profession"]["id"])] = {
                    "skill": strongest.get("skill_points", 0), "cap": strongest.get("max_skill_points", 0),
                    "known": sorted({r["id"] for t in tiers for r in t.get("known_recipes", [])})}
        part["skills"] = skills
    return part


def scan_section(root):
    """Return the latest complete Horde scan for the private price readers."""
    latest = ap.latest_scan_with_source(root, with_variants=True)
    if not latest:
        return None
    at, levels, unread, origin, summary, *extra = latest
    record = {"at": iso(at), "levels": {str(i): [list(level) for level in rows] for i, rows in sorted(levels.items())},
              "unread": sorted(unread)}
    if origin == "forever-ah":
        record["origin"] = origin
        if extra:
            record.update(extra[0])
        if summary:
            record["summary"] = {**summary, "historyAt": iso(summary["historyAt"]) if summary["historyAt"] else None}
    return record


def auctionator_section(save, suffixes):
    """Auctionator's last full scan of the Horde house: {at, mode, items, random}, or None.

    Same rule as auction_gear.scan_listings: m is an item's latest lowest buyout and a[day] the
    most units seen on the scan's day, so an item sold since an earlier scan that day still shows.
    A DungeonsForever snapshot of the same visit drops those and gives exact units; it counts every
    suffix of a random-stat item together, so those keep the smaller count and may still list a
    sold suffix. Without the snapshot, mode says the units may include sold items. Plain item keys
    stay even when random-stat keys exist, since the price tools ask by item id; random ones are
    kept per bonus id as [bonus, low, units].
    """
    full = ap.last_full_scan(save)
    if not full:
        return None
    prices = ap.load_price_db(save).get(HORDE) or {}
    if not prices:
        return None
    at, mode = full
    try:
        snapshot = ap.horde_full_scan(save, same_visit=True, with_ref=True)
    except (OSError, ValueError, IndexError):
        snapshot = None
    present = {int(i): row.get("q") for i, row in snapshot[1].items()} if snapshot else None
    day = ap.scan_day(prices, at)
    items, random = {}, {}
    for key, rec in prices.items():
        if not isinstance(rec, dict) or not isinstance(rec.get("m"), (int, float)) or rec["m"] <= 0:
            continue
        avail = rec.get("a") or {}
        units = avail.get(str(day), avail.get(day))
        if not isinstance(units, (int, float)) or units <= 0:
            continue
        key = str(key)
        if key.isdigit():
            item, bonus = int(key), None
        elif (m := re.fullmatch(r"gr:(\d+):(\d+)", key)) and int(m[2]) in suffixes:
            item, bonus = int(m[1]), suffixes[int(m[2])]
        else:
            continue
        if present is not None:
            if not present.get(item):
                continue
            units = present[item] if bonus is None else min(units, present[item])
        row = [int(rec["m"]), int(units)]
        if bonus is None:
            items[str(item)] = row
        else:
            random.setdefault(str(item), []).append([bonus, *row])
    mode += "＋無限副本手冊快照" if present is not None else "，件數是當天看過最多，可能含已賣掉的"
    record = {"at": iso(at), "mode": mode, "items": items, "random": random}
    if present is not None:
        confirmed = ag.confirmed_randoms(prices, at, suffixes, present)
        record["confirmed"] = {str(i): sorted(k[0] for k in keys) for i, keys in confirmed.items()}
        record["fullCounts"] = True
    return record


def syndicator_section(save):
    """Every character Syndicator saw: {at, characters}. at is the file's time (its last /reload)."""
    data = si.load_data(save)
    characters = []
    for key, character in si.ordered_items(data.get("Characters", {})):
        details = character.get("details") or {}
        name = si.utf8(details.get("character") or str(key).rsplit("-", 1)[0])
        person = {"name": name, "slug": slug_of(name), "classId": details.get("class"),
                  "className": details.get("className"), "faction": details.get("faction"),
                  "money": character.get("money"), "level": None}
        parts = {}
        tradable = {}
        for source, part in PART_OF.items():
            rows = si.ordered(character.get(source)) if source == "equipped" else si.slots(character.get(source))
            merged = parts.setdefault(part, {})
            for slot in rows:
                if not isinstance(slot, dict) or not isinstance(slot.get("itemID"), int):
                    continue
                link = si.utf8(slot.get("itemLink") or "")
                info = ag.link_info(link)
                enchant = re.search(r"\|Hitem:\d+:([1-9]\d*):", link)
                if enchant:
                    person.setdefault("enchants", []).append([slot["itemID"], int(enchant[1])])
                bonus = tuple(info[2]) if info else ()
                if part == "equipped" and info and info[1]:
                    person["level"] = max(person["level"] or 0, info[1])  # links carry the owner's level
                count = slot.get("itemCount") if isinstance(slot.get("itemCount"), int) else 1
                if (part != "equipped" and not bonus and slot.get("isBound") is False
                    and not slot.get("accountBound") and count > 0):
                    item_id = slot["itemID"]
                    tradable[item_id] = tradable.get(item_id, 0) + count
                key = (slot["itemID"], bonus)
                if key in merged:
                    merged[key][1] += count
                else:
                    merged[key] = [slot["itemID"], count, info[3] if info else str(slot["itemID"])] + ([list(bonus)] if bonus else [])
        person.update({part: list(rows.values()) for part, rows in parts.items()})
        person["tradable"] = list(sorted(tradable.items()))
        person["places"] = item_places(character)
        characters.append(person)
    return {"at": iso(save.stat().st_mtime), "characters": characters}


def item_places(character):
    """{item id: [[place, count], ...]} for tradable stacks (no bonus id, not bound), and for the
    character's own auction listings. Mail rows add the mail's expirationTime (Unix seconds):
    [place, count, expires], one row per expiry. Places as in syndicator_inventory.places."""
    found = {}
    for place, slot in si.places(character):
        if not isinstance(slot, dict) or not isinstance(slot.get("itemID"), int):
            continue
        count = slot.get("itemCount") if isinstance(slot.get("itemCount"), int) else 1
        info = ag.link_info(si.utf8(slot.get("itemLink") or ""))
        if count <= 0 or (info and info[2]):
            continue
        if place != "auctions" and (slot.get("isBound") is not False or slot.get("accountBound")):
            continue
        when = slot.get("expirationTime") if place == "mail" else None
        key = (slot["itemID"], place, int(when) if isinstance(when, (int, float)) else None)
        found[key] = found.get(key, 0) + count
    out = {}
    for (item, place, when), count in found.items():
        out.setdefault(str(item), []).append([place, count] + ([when] if when is not None else []))
    return out


def compact_gear(out):
    """auction_gear.analyze()'s result, trimmed to what the MCP tool shows."""
    def owned(o, key):
        return {"id": o["id"], "name": o["name"], "score": o["score"], "where": WHERE.get(o["where"], o["where"]),
                "stats": ag.stat_text(o, key)}

    def offer(o, key):
        # "search": the auction house finds random-stat gear by its base name only (銀石項鏈, not 猛虎之銀石項鏈).
        return {"id": o["id"], "bonus": list(o["bonus"]), "name": o["name"], "search": o.get("search") or o["name"],
                "req": o["req"], "score": o["score"],
                "gain": o["gain"], "priceCopper": o["price"], "priceAt": o.get("priceAt"),
                "vendorSellCopper": o.get("vendorSellCopper"), "units": o["units"], "stats": ag.stat_text(o, key)}

    listed, who = out["listing_source"], out["character_source"]
    label = {"scan": f"拍賣小幫手完整掃描（{listed.get('mode') or ''}）", "api": "官方拍賣 API"}.get(listed["kind"], listed["kind"])
    if listed.get("note"):
        label += f"；{listed['note']}"
    elif listed["kind"] == "scan":
        label += "；拍賣 API 沒讀到，隨機屬性裝備的詞綴可能已賣掉"
    return {"label": out["label"], "unit": out["unit"], "level": out["level"],
            "weightsSource": out.get("weights_source"),
            "listings": {"kind": listed["kind"], "label": label,
                         "at": iso(listed["at"]) if listed["at"] else None},
            "characterData": {"kind": who["kind"], "label": {"local": "Syndicator", "api": "角色 API"}.get(who["kind"]),
                              "at": iso(who["at"]) if who["at"] else None},
            "slots": [{"slot": r["slot"], "baseline": r["baseline"],
                       "owned": [owned(o, r["key"]) for o in r["owned"]], "crafts": r.get("crafts", []),
                       "now": [offer(o, r["key"]) for o in r["now"]],
                       "later": [offer(o, r["key"]) for o in r["later"]]} for r in out["slots"]]}


def shared_listings(notes):
    """auction_gear.api_listings fetched once for every spec, failure included."""
    box = []

    def fetch():
        if not box:
            try:
                box.append((ag.api_listings(), None))
            except (SystemExit, OSError, ValueError) as error:
                box.append((None, error))
                notes.append(f"拍賣 API：{error}")
        rows, error = box[0]
        if error:
            raise error
        return rows
    return fetch


def gear_section(root, slug, cache, notes, workers=4, now=None, known=(), source="auto", level=None):
    """Compare Syndicator gear against the latest listings for each spec. Use the auction API
    alone if the local scan was unavailable, otherwise let auction_gear choose the newer source."""
    specs = {}
    listings = shared_listings(notes)
    from leveling_route import recipe_library
    craftable = {r["product"]: r for r in (recipe_library("blacksmithing") or {}).values()
                 if r.get("product") and r.get("battle_net_recipe_id") in known and r.get("reagents")}
    capped = (level or 0) >= 60
    for key in (("prot", "holy") if capped else ("ret", "prot")):
        args = argparse.Namespace(spec=key, character=slug, level=None, ahead=0 if capped else 5,
                                  below=15 if capped else 10, top=3, source=source,
                                  character_source="local", root=str(root), cache=cache, workers=workers,
                                  api_listings=listings, craftable=craftable)
        try:
            specs[key] = compact_gear(ag.analyze(args))
        except SystemExit as error:  # another class, or a save is missing
            notes.append(f"裝備 {key}：{error}")
        except (OSError, ValueError, KeyError) as error:
            notes.append(f"裝備 {key}：{type(error).__name__} {error}")
    if not specs:
        return None
    times = [t for s in specs.values() for t in (s["listings"]["at"], s["characterData"]["at"]) if t]
    return {"at": max(times), "computedAt": iso(time.time() if now is None else now), "character": slug, "specs": specs}


def active_route_needs(professions):
    path = Path("~/.config/wow-forever/route.json").expanduser()
    if not path.is_file() or not professions:
        return []
    route = json.loads(path.read_text(encoding="utf-8"))
    start = re.search(r"（(\d+)→\d+", route.get("name", ""))
    skill = professions["skills"].get("164", {}).get("skill")
    if not start or int(start[1]) != skill or not route["name"].startswith("鍛造路線"):
        return []
    needs = {}
    for group, field in [("buy", "qty"), ("hold", "use")]:
        for row in route.get(group, []):
            count = row.get(field)
            if isinstance(count, int) and count > 0:
                name = row["item"]
                previous = needs.get(name, (0, None))
                needs[name] = (previous[0] + count, row.get("vendor") or previous[1])
    return [[name, count, limit] for name, (count, limit) in needs.items()]


def shop_section(forever, save, slug):
    """Run only the local addon. Lua and the original saves never leave this computer."""
    import importlib.util
    if importlib.util.find_spec("lupa"):
        import bis_shop
        try:
            result = bis_shop.build(forever, save, slug)
        except Exception as error:
            raise ValueError("評分引擎：" + type(error).__name__) from error
    elif shutil.which("uv"):
        run = subprocess.run(["uv", "run", "--script", str(Path(__file__).with_name("bis_shop.py"))],
                             input=json.dumps({"forever": str(forever), "save": str(save), "slug": slug}),
                             capture_output=True, text=True, encoding="utf-8")
        if run.returncode:
            raise ValueError("無法載入 Lua 評分引擎，請檢查 uv、Forever Leveling BiS 安裝與角色存檔")
        result = json.loads(run.stdout)
    else:
        raise ValueError("60 級評分需要 uv 或 lupa")
    return dict(result, at=iso(save.stat().st_mtime), character=slug)


def build_snapshot(root, slug=None, gear=True, cache=None, now=None, profile=False, fast=False):
    """(snapshot, notes). A part whose save is missing or unreadable is null, with a note."""
    root = Path(root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    notes = []
    snapshot = {"schema": 1, "pushedAt": iso(time.time() if now is None else now)}

    def part(name, build):
        try:
            snapshot[name] = build()
        except (OSError, ValueError, IndexError, KeyError, TypeError, AttributeError, SystemExit) as error:
            snapshot[name] = None
            notes.append(f"{name}：{type(error).__name__} {error}")

    if profile and slug:
        import forever_api
        try:
            api = forever_api.Api()
            for section in ("professions", "quests"):
                part(section, lambda: character_section(api, slug, section))
        except (SystemExit, OSError, ValueError) as error:
            notes.append(f"角色 API：{error}")

    part("favorites", lambda: favorites_section(forever, slug))
    part("scan", lambda: scan_section(root))
    saves = ap.find_saved_files(root)
    suffixes = ag.suffix_bonus(forever / "Interface" / "AddOns")
    part("auctionator", lambda: auctionator_section(saves[0], suffixes) if saves else None)
    synd = si.find_saved_files(root)
    part("syndicator", lambda: syndicator_section(synd[0]) if synd else None)
    level = None
    if snapshot["syndicator"] and slug:
        try:
            for person in snapshot["syndicator"]["characters"]:
                if person["slug"] == slug:
                    level = person.get("level")
                    person["routeNeeds"] = active_route_needs(snapshot.get("professions"))
        except (OSError, ValueError, TypeError, KeyError) as error:
            notes.append(f"鍛造路線：{type(error).__name__} {error}")
    snapshot["gear"] = None
    if gear and slug and level == 60 and synd:
        part("shop", lambda: shop_section(forever, synd[0], slug))
    if gear and not fast and slug and snapshot["syndicator"]:
        cache = cache or Path(tempfile.gettempdir()) / "wow-forever-site-cache" / "wowhead-tooltip"
        book = (snapshot.get("professions") or {}).get("skills", {}).get("164", {})
        # Avoid parsing a failed Auctionator save again inside analyze().
        source = "auto" if snapshot["auctionator"] else "api"
        part("gear", lambda: gear_section(root, slug, cache, notes, known=book.get("known", []), source=source, level=level))
    return snapshot, notes


def describe(snapshot):
    lines = []
    for key, label in (("professions", "專業配方"), ("quests", "已完成任務")):
        if s := snapshot.get(key):
            lines.append(f"{label} {taipei(s['at'])}")
    if s := snapshot.get("favorites"):
        source = "坦補關注清單" if s.get("source") == "price-watch" else "Auction Star"
        lines.append(f"{source} {taipei(s['at'])}：{len(s['items'])} 項星號收藏")
    if s := snapshot.get("scan"):
        label = "永恆拍賣買點掃描" if s.get("origin") == "forever-ah" else "無限副本手冊掃描"
        lines.append(f"{label} {taipei(s['at'])}：{len(s['levels'])} 項有價階，{len(s['unread'])} 項沒讀到價階")
    if s := snapshot.get("auctionator"):
        lines.append(f"拍賣小幫手完整掃描（{s['mode']}）{taipei(s['at'])}：{len(s['items'])} 項，"
                     f"隨機屬性 {sum(len(v) for v in s['random'].values())} 種")
    if s := snapshot.get("syndicator"):
        lines.append(f"Syndicator {taipei(s['at'])}：{len(s['characters'])} 個角色")
    if s := snapshot.get("shop"):
        lines.append(f"BiS {s['version']} 60 級索引：" + "、".join(f"{k} {len(v)}" for k, v in s["specs"].items()))
    if s := snapshot.get("gear"):
        levels = {spec["level"] for spec in s["specs"].values()}
        times = {(spec.get("characterData") or {}).get("at") for spec in s["specs"].values()}
        saved = "、".join(taipei(at) for at in sorted(filter(None, times))) or "時間不明"
        lines.append(f"裝備升級：{'、'.join(s['specs'])}（{'、'.join(map(str, sorted(levels)))} 級，角色資料 {saved}）")
    return lines


# ---- secrets and the Worker ------------------------------------------------

def secret(account):
    """The secret for 'push' or 'mcp': environment variable, else the macOS Keychain, else None."""
    _, env_name, _ = SECRETS[account]
    if os.environ.get(env_name):
        return os.environ[env_name]
    if sys.platform == "darwin" and shutil.which("security"):
        found = subprocess.run(["security", "find-generic-password", "-s", SERVICE, "-a", account, "-w"],
                               capture_output=True, text=True)
        if found.returncode == 0 and found.stdout.strip():
            return found.stdout.strip()
    return None


def windows_credential(name):
    """Read a current-user DPAPI credential without passing its value on a command line."""
    path = Path.home() / ".config/wow-forever" / (name + ".xml")
    if not path.is_file() or sys.platform != "win32":
        return None
    cmd = "$c=Import-Clixml -LiteralPath $env:WOWF_CRED;[Console]::Write($c.GetNetworkCredential().Password)"
    proc = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd],
                          env={**os.environ, "WOWF_CRED": str(path)}, capture_output=True,
                          creationflags=subprocess.CREATE_NO_WINDOW)
    return proc.stdout.decode("utf-8").strip() if proc.returncode == 0 else None


def require_secret(account):
    value = secret(account)
    if not value:
        name, env_name, _ = SECRETS[account]
        sys.exit(f"no {name}: run `python3 owner_sync.py setup` on macOS, or set {env_name}")
    return value


def worker(url, token, method="GET", snapshot=None, path="/owner-snapshot.json"):
    body = None if snapshot is None else json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"), default=list).encode()
    request = urllib.request.Request(url.rstrip("/") + path, data=body, method=method, headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            text = response.read()
            return json.loads(text) if text else None
    except urllib.error.HTTPError as error:
        hint = {401: "token 不符：Worker 的 OWNER_PUSH_TOKEN 和本機的不一樣，或還沒設定",
                400: "Worker 拒收：格式或時間不對",
                404: "Worker 沒有快照" if path == "/owner-snapshot.json" else "找不到推播管理端點",
                413: "快照太大"}.get(error.code, "")
        sys.exit(f"Publisher {method}: HTTP {error.code} {hint}")


def setup():
    """Make both secrets in the Keychain (when missing) and print how to give them to the Workers."""
    if sys.platform != "darwin" or not shutil.which("security"):
        sys.exit("setup uses the macOS Keychain; elsewhere set WOW_FOREVER_OWNER_PUSH_TOKEN and "
                 "WOW_FOREVER_OWNER_MCP_KEY to the same values as the Worker secrets")
    for account in SECRETS:
        if secret(account):
            print(f"鑰匙圈已有 {SERVICE}／{account}")
            continue
        # `security -i` reads the command from stdin, so the value never shows in the process list.
        command = f"add-generic-password -s {SERVICE} -a {account} -w {secrets.token_urlsafe(32)}\n"
        subprocess.run(["security", "-i"], input=command, text=True, capture_output=True, check=True)
        print(f"已在鑰匙圈建立 {SERVICE}／{account}")
    print("\n在 guild/worker 執行（值從鑰匙圈直接傳給 wrangler，不顯示在畫面）：")
    for account, (name, _, config) in SECRETS.items():
        print(f"  security find-generic-password -s {SERVICE} -a {account} -w | "
              f"npx wrangler secret put {name} --config {config}")


def autosync(mode, root):
    """macOS LaunchAgent that runs `push` when the game writes SavedVariables (/reload, logout).

    Watches every account's SavedVariables folder; launchd starts it at most once a minute, and
    --settle waits for the game to finish writing every addon's save first."""
    if sys.platform == "win32":
        script = Path(__file__).resolve().with_name("windows_sync.ps1")
        subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-File", str(script),
                        "-Mode", mode, "-Python", sys.executable, "-Root", str(root)], check=True)
        return
    if sys.platform != "darwin" or not shutil.which("launchctl"):
        sys.exit("autosync 支援 Windows 與 macOS")
    plist = Path("~/Library/LaunchAgents").expanduser() / f"{AUTOSYNC_LABEL}.plist"
    target = f"gui/{os.getuid()}/{AUTOSYNC_LABEL}"
    if mode == "status":
        shown = subprocess.run(["launchctl", "print", target], capture_output=True, text=True)
        if shown.returncode:
            print("未安裝（或未載入）")
            return
        for line in shown.stdout.splitlines():
            if line.strip().startswith(("state =", "runs =", "last exit code =")):
                print(line.strip())
        if plist.is_file():
            for path in plistlib.loads(plist.read_bytes()).get("WatchPaths", []):
                print(f"監看 {path}")
        if AUTOSYNC_LOG.is_file():
            print(f"紀錄 {AUTOSYNC_LOG}（最後幾行）：")
            print("\n".join(AUTOSYNC_LOG.read_text(encoding="utf-8", errors="replace").splitlines()[-8:]))
        return
    subprocess.run(["launchctl", "bootout", target], capture_output=True)
    if mode == "uninstall":
        plist.unlink(missing_ok=True)
        print("已移除自動同步")
        return
    root = Path(root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    folders = sorted({str(path.parent) for path in si.find_saved_files(root)})
    if not folders:
        sys.exit(f"{forever} 下找不到 Syndicator.lua；先在遊戲裡 /reload 一次")
    require_secret("push")
    plist.parent.mkdir(parents=True, exist_ok=True)
    AUTOSYNC_LOG.parent.mkdir(parents=True, exist_ok=True)
    plist.write_bytes(plistlib.dumps({
        "Label": AUTOSYNC_LABEL,
        "ProgramArguments": [sys.executable, str(Path(__file__).resolve()), "push", "--root", str(root), "--settle", "20"],
        "WatchPaths": folders, "ThrottleInterval": 60, "ProcessType": "Background",
        "StandardOutPath": str(AUTOSYNC_LOG), "StandardErrorPath": str(AUTOSYNC_LOG),
        "EnvironmentVariables": {"PYTHONUNBUFFERED": "1", "PATH": "/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin"},
    }))
    subprocess.run(["launchctl", "bootstrap", f"gui/{os.getuid()}", str(plist)], check=True)
    print(f"已安裝自動同步：{plist}")
    for folder in folders:
        print(f"監看 {folder}")
    print(f"紀錄寫在 {AUTOSYNC_LOG}。第一次執行若跳出鑰匙圈存取提示（{SERVICE}），請按「永遠允許」。")


def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", nargs="?", default="push", choices=(
        "push", "status", "setup", "mcp-url", "autosync", "discord-status", "discord-test", "discord-confirm-test",
        "discord-buy-status", "discord-buy-preview", "discord-check", "discord-hourly", "discord-hourly-preview", "discord-daily", "discord-daily-preview"))
    parser.add_argument("mode", nargs="?", choices=("install", "uninstall", "status"), help="for autosync")
    parser.add_argument("--root", help="WoW install root (default: 安裝根目錄 in ~/.config/wow-forever/local.md)")
    parser.add_argument("--character", help="main character's API slug 名字-姓氏 (default: API 角色 slug in local.md)")
    parser.add_argument("--url", default=os.environ.get("DAWNBLADE_PUBLISH_URL", PUBLISH_URL), help="Publisher Worker URL")
    parser.add_argument("--reader", default=READER_URL, help="Reader Worker URL, for mcp-url")
    parser.add_argument("--fast", action="store_true", help="only update local saves and the level 60 BiS index")
    parser.add_argument("--no-gear", action="store_true", help="skip the gear upgrades (they read Wowhead tooltips)")
    parser.add_argument("--cache", type=Path, help="Wowhead tooltip cache (default: auction_gear.py's)")
    parser.add_argument("--dry-run", action="store_true", help="build without uploading")
    parser.add_argument("--out", type=Path, help="also write the snapshot to this file")
    parser.add_argument("--delete", action="store_true", help="with status: remove the Worker's snapshot")
    parser.add_argument("--settle", type=float, default=0, help="wait this many seconds before reading the saves")
    args = parser.parse_args()

    if args.command == "setup":
        return setup()
    if args.command == "mcp-url":
        address = f"{args.reader.rstrip('/')}/mcp/{urllib.parse.quote(require_secret('mcp'), safe='')}"
        if shutil.which("pbcopy"):
            subprocess.run(["pbcopy"], input=address, text=True, check=True)
            print(f"已複製私人 MCP 網址到剪貼簿（{args.reader.rstrip('/')}/mcp/…）。網址本身就是鑰匙，不要貼到公開的地方。")
        else:
            print(address)
        return None
    if args.command == "autosync":
        return autosync(args.mode or "status", ap.resolve_wow_root(args.root))
    if args.command.startswith("discord-"):
        # discord-daily and discord-daily-preview are the old names of the hourly report's commands.
        action = args.command.removeprefix("discord-").replace("daily", "hourly")
        token = secret("push")
        if not token and action in ("buy-preview", "buy-status") and args.url == PUBLISH_URL:
            token = windows_credential("owner-win")
        result = worker(args.url, token or require_secret("push"), "GET" if action in ("status", "hourly-preview", "buy-preview", "buy-status") else "POST",
                        path=f"/discord-alerts/{action}")
        print(result["content"] if action == "hourly-preview" else json.dumps(result, ensure_ascii=False, indent=2))
        return None
    if args.command == "status":
        token = require_secret("push")
        if args.delete:
            worker(args.url, token, "DELETE")
            print("已刪除 Worker 上的快照")
            return None
        stored = worker(args.url, token)
        print(f"上次推送 {taipei(stored['pushedAt'])}")
        for line in describe(stored):
            print(f"- {line}")
        return None

    if args.settle:
        time.sleep(args.settle)
        print(f"== {datetime.datetime.now(TAIPEI):%m/%d %H:%M:%S} 自動同步")
    root = ap.resolve_wow_root(args.root)
    slug = args.character
    if not slug:
        from leveling_route import local_slug
        slug = local_slug("~/.config/wow-forever/local.md")
    snapshot, notes = build_snapshot(root, slug=slug, gear=not args.no_gear, cache=args.cache, profile=not args.fast, fast=args.fast)
    body = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"), default=list)
    for line in describe(snapshot) or ["沒有讀到任何存檔"]:
        print(f"- {line}")
    for note in notes:
        print(f"  注意：{note}", file=sys.stderr)
    print(f"大小 {len(body.encode()) // 1024} KB")
    if args.out:
        args.out.write_text(body, encoding="utf-8")
    if args.dry_run:
        return None
    if args.fast and (not snapshot.get("syndicator") or any(n.startswith("shop：") for n in notes)):
        sys.exit("等待完整角色資料和評分索引，下次再試")
    if not any(snapshot[name] for name in ("scan", "auctionator", "syndicator", "gear", "favorites")):
        sys.exit("nothing to upload: /reload in game first, or check --root")
    token = secret("push")
    if not token and sys.platform == "win32" and args.url == PUBLISH_URL:
        token = windows_credential("owner-win")
    if snapshot.get("shop") and snapshot["shop"]["at"] != snapshot["syndicator"]["at"]:
        sys.exit("同步途中角色存檔改變，等待下次再試")
    result = worker(args.url, token or require_secret("push"), "PUT", snapshot) or {}
    kept = [name for name, part in (result.get("sections") or {}).items() if part and part.get("from") == "stored"]
    print("已上傳" + (f"；Worker 保留了較新的 {'、'.join(kept)}" if kept else ""))
    return None


if __name__ == "__main__":
    main()
