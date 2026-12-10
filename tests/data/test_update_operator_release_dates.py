from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from story_data.data_updates import UpdateError
from update_operator_release_dates import update_release_dates


def row(name, release):
    return {"title": {"name": name, "release_date": release}}


class OperatorReleaseDateTests(TestCase):
    def setUp(self):
        temporary = TemporaryDirectory(dir=Path(__file__).resolve().parent)
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        (self.root / "config").mkdir()
        (self.root / "data/generated").mkdir(parents=True)
        self.lock = self.root / "config/data-source.json"
        self.catalog = self.root / "data/generated/catalog.json"
        self.dates = self.root / "config/operator-release-dates.json"
        self.lock.write_text(json.dumps({"sha256": "active"}), encoding="utf-8")
        self.write_catalog("active")
        self.snapshot = {
            "source": "https://prts.wiki/w/干员实装时间",
            "sourceRevision": 307987,
            "license": "https://creativecommons.org/licenses/by-nc-sa/4.0/",
            "dates": {"char_001_old": "2024-01-02", "char_003_absent": "2021-01-01"},
        }
        self.dates.write_text(json.dumps(self.snapshot, ensure_ascii=False), encoding="utf-8")
        self.rows = [row("阿米娅", "2024-01-02 16:00:00")]
        self.requests = []

    def write_catalog(self, snapshot):
        self.catalog.write_text(
            json.dumps(
                {
                    "snapshot": {"id": snapshot},
                    "operators": [
                        {"id": "char_001_old", "name": "阿米娅"},
                        {"id": "char_002_new", "name": "Alpha & Beta"},
                        {"id": "char_003_absent", "name": "缺席干员"},
                        {"id": "char_004_clone", "name": "同名"},
                        {"id": "char_005_clone", "name": "同名"},
                    ],
                },
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )

    def get_json(self, url):
        self.assertEqual(urlsplit(url).hostname, "prts.wiki")
        args = parse_qs(urlsplit(url).query)
        self.requests.append(args)
        if args["action"] == ["parse"]:
            return {"parse": {"revid": 307987}}
        limit, offset = int(args["limit"][0]), int(args["offset"][0])
        return {"cargoquery": self.rows[offset : offset + limit]}

    def test_dates_change_even_when_story_lock_and_wiki_page_revision_match(self):
        original_lock = self.lock.read_bytes()
        self.rows = [
            row("阿米娅", "2024-01-01 16:00:00"),
            row("Ａｌｐｈａ &amp; Beta", "2026-12-02 12:00:00"),
            row("同名", "2026-12-03 12:00:00"),
            row("其他干员", "2026-12-04 12:00:00"),
        ]
        result = update_release_dates(self.root, self.get_json)
        self.assertEqual(
            result, {"changed": True, "sourceNames": 4, "matched": 2, "added": 1, "corrected": 1}
        )
        written = json.loads(self.dates.read_text(encoding="utf-8"))
        self.assertEqual(written["sourceRevision"], self.snapshot["sourceRevision"])
        self.assertEqual(written["source"], self.snapshot["source"])
        self.assertEqual(written["license"], self.snapshot["license"])
        self.assertEqual(
            written["dates"],
            {
                "char_001_old": "2024-01-01",
                "char_002_new": "2026-12-02",
                "char_003_absent": "2021-01-01",
            },
        )
        self.assertEqual(self.lock.read_bytes(), original_lock)

    def test_unchanged_and_conflicting_dates_keep_current_snapshot(self):
        original = self.dates.read_bytes()
        self.rows += [row("Alpha & Beta", "2026-12-02"), row("Alpha &amp; Beta", "2026-12-03")]
        result = update_release_dates(self.root, self.get_json)
        self.assertFalse(result["changed"])
        self.assertEqual(result["matched"], 1)
        self.assertEqual(self.dates.read_bytes(), original)
        self.assertEqual([request["action"] for request in self.requests], [["cargoquery"]])

    def test_reads_all_cargo_pages(self):
        self.rows += [row("其他干员", "2026-12-01"), row("Alpha & Beta", "2026-12-02")]
        with patch("update_operator_release_dates.PAGE_SIZE", 2):
            self.assertEqual(update_release_dates(self.root, self.get_json)["matched"], 2)
        self.assertEqual([query.get("offset") for query in self.requests], [["0"], ["2"], None])

    def test_unusable_wiki_data_leaves_snapshot_untouched(self):
        original = self.dates.read_bytes()
        for rows in ([], [row("阿米娅", "2026-02-30")], [row("另一个名字", "2026-12-01")]):
            with self.subTest(rows=rows):
                self.rows = rows
                with self.assertRaises(UpdateError):
                    update_release_dates(self.root, self.get_json)
                self.assertEqual(self.dates.read_bytes(), original)

    def test_rejects_unrelated_catalog_before_contacting_wiki(self):
        self.write_catalog("old")
        with self.assertRaisesRegex(UpdateError, "剧情数据锁不一致"):
            update_release_dates(self.root, self.get_json)
        self.assertEqual(self.requests, [])
