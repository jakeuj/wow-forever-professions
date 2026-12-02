import io
import json
from pathlib import Path
import tempfile
from unittest import TestCase
from unittest.mock import patch

from collect_maintenance import FEED, FORUM, collect, main


def feed(*topics):
    return ("<rss><channel>" + "".join(
        f"<item><title>{title}</title><link>{url}</link></item>" for title, url in topics
    ) + "</channel></rss>").encode()


def topic(topic_id, *, body="<p>《魔獸世界：永恆》也維護。</p>", staff=True, day=2):
    return {
        "id": topic_id,
        "category_id": 12,
        "title": "《魔獸世界》伺服器維護通知",
        "post_stream": {"posts": [{
            "post_number": 1,
            "staff": staff,
            "cooked": body,
            "created_at": f"2026-12-0{day}T02:17:28+00:00",
        }]},
    }


class MaintenanceCollectionTest(TestCase):
    def test_requires_first_party_evergreen_notice_and_deduplicates_topics(self):
        title = "《魔獸世界》伺服器維護通知"
        data = {
            FEED: feed(
                (title, f"{FORUM}/t/old-slug/11"),
                (title, f"{FORUM}/t/new-slug/11"),
                (title, f"{FORUM}/t/12"),
                (title, f"{FORUM}/t/13"),
                (title, f"{FORUM}/t/14"),
                ("尋求技術協助", f"{FORUM}/t/15"),
                (title, "https://example.com/zh/wow/t/16"),
            ),
            f"{FORUM}/t/11.json": json.dumps(topic(11, body="<p>《魔獸世界：永\u200b恆》維護</p>")),
            f"{FORUM}/t/12.json": json.dumps(topic(12, body="<p>《魔獸世界：至暗之夜》維護</p>")),
            f"{FORUM}/t/13.json": json.dumps(topic(13, staff=False)),
            f"{FORUM}/t/14.json": json.dumps(topic(14, day=1)),
        }
        read = []
        def fixture(url):
            read.append(url)
            return data[url]

        previous = [
            {"id": 11, "title": "舊標題", "publishedAt": "2026-12-01T03:00:00Z", "url": f"{FORUM}/t/11"},
            {"id": 10, "title": title, "publishedAt": "2026-12-01T02:00:00Z", "url": f"{FORUM}/t/10"},
        ]
        rows = collect(previous, read=fixture)
        self.assertEqual([row["id"] for row in rows], [11, 14, 10])
        self.assertEqual(read.count(f"{FORUM}/t/11.json"), 1)
        self.assertEqual(rows[0], {
            "id": 11, "title": title, "publishedAt": "2026-12-02T02:17:28Z", "url": f"{FORUM}/t/11",
        })

    def test_feed_failure_leaves_previous_file_intact(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory, "maintenance.json")
            before = '{"schema":1,"items":[]}\n'
            path.write_text(before, encoding="utf-8")
            with patch("sys.argv", ["collect_maintenance.py", "--out", str(path)]), \
                 patch("collect_maintenance.urlopen", return_value=io.BytesIO(b"<html />")):
                with self.assertRaisesRegex(ValueError, "Unexpected Blizzard forum feed"):
                    main()
            self.assertEqual(path.read_text(encoding="utf-8"), before)
