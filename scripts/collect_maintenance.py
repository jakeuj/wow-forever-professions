"""Publish World of Warcraft: Forever notices from Blizzard Taiwan's forum."""

import argparse
from datetime import datetime, timezone
from html import unescape
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

FORUM = "https://tw.forums.blizzard.com/zh/wow"
SERVICE_STATUS = 12
FEED = f"{FORUM}/c/customer-support/service-status/{SERVICE_STATUS}.rss"
MAX_ITEMS = 12
MAINTENANCE = re.compile(r"伺服器.{0,12}維護")
FOREVER = re.compile(r"《\s*(?:魔獸世界\s*:\s*)?永恆\s*》")


def normalize(text):
    return unicodedata.normalize("NFKC", unescape(text).replace("\u200b", ""))


def read_url(url):
    request = Request(url, headers={"User-Agent": "Dawnblade-WoW-Forever-News/1.0"})
    with urlopen(request, timeout=10) as response:
        return response.read()


def maintenance_topic_ids(feed):
    root = ElementTree.fromstring(feed)
    channel = root.find("channel")
    if root.tag != "rss" or channel is None:
        raise ValueError("Unexpected Blizzard forum feed")

    topics = {}
    for item in channel.findall("item"):
        if not MAINTENANCE.search(normalize(item.findtext("title", ""))):
            continue
        url = urlsplit(item.findtext("link", ""))
        if url.scheme != "https" or url.netloc != "tw.forums.blizzard.com":
            continue
        match = re.fullmatch(r"/zh/wow/t/(?:[^/]+/)?([1-9][0-9]*)/?", url.path)
        if match:
            topics[int(match[1])] = None
    return list(topics)[:MAX_ITEMS]


def maintenance_notice(topic_id, topic):
    posts = topic["post_stream"]["posts"]
    if not posts or posts[0].get("post_number") != 1 or topic.get("id") != topic_id:
        raise ValueError(f"Missing first forum post for topic {topic_id}")

    post = posts[0]
    title = topic["title"].strip()
    body = normalize(re.sub(r"<[^>]*>", "", post["cooked"]))
    if topic.get("category_id") != SERVICE_STATUS or post.get("staff") is not True:
        return None
    if not MAINTENANCE.search(normalize(title)) or not FOREVER.search(body):
        return None

    date = datetime.fromisoformat(post["created_at"].replace("Z", "+00:00"))
    if date.utcoffset() is None:
        raise ValueError(f"Missing time zone for topic {topic_id}")
    return {
        "id": topic_id,
        "title": title,
        "publishedAt": date.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "url": f"{FORUM}/t/{topic_id}",
    }


def collect(previous=(), read=read_url):
    notices = {row["id"]: row for row in previous}
    for topic_id in maintenance_topic_ids(read(FEED)):
        topic = json.loads(read(f"{FORUM}/t/{topic_id}.json"))
        notice = maintenance_notice(topic_id, topic)
        if notice is None:
            notices.pop(topic_id, None)
        else:
            notices[topic_id] = notice
    def newest_first(row):
        return datetime.fromisoformat(row["publishedAt"].replace("Z", "+00:00")), row["id"]

    return sorted(notices.values(), key=newest_first, reverse=True)[:MAX_ITEMS]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    previous = json.loads(args.out.read_text(encoding="utf-8"))["items"] if args.out.is_file() else []
    items = collect(previous)
    staged = args.out.with_suffix(".tmp")
    staged.write_text(json.dumps({"schema": 1, "items": items}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    staged.replace(args.out)
    print(f"Verified Taiwan maintenance notices: {len(items)}")


if __name__ == "__main__":
    main()
