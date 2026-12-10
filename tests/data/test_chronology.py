from pathlib import Path
from unittest import TestCase
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from story_data.chronology import chapter_chronology, parse_date_stamp


def line(index, text, prop="name", kind="narration", **attrs):
    return {"index": index, "text": text, "kind": kind, "raw": {"prop": prop, "attributes": attrs}}


class ChronologyTests(TestCase):
    def test_keeps_literal_precision_and_cross_year_spans(self):
        self.assertEqual(
            parse_date_stamp("泰拉纪元 1096 年 12 月 23 日 5:57 A.M."),
            {"year": 1096, "month": 12, "day": 23, "endYear": 1096, "label": "1096年12月23日"},
        )
        self.assertEqual(parse_date_stamp("1097年秋")["label"], "1097年秋")
        self.assertEqual(parse_date_stamp("1096—1098年")["endYear"], 1098)
        self.assertIsNone(parse_date_stamp("1099年11月31日"))
        self.assertIsNone(parse_date_stamp("1098年—1096年"))

    def test_location_stamps_and_standalone_dates_retain_exact_script_indexes(self):
        script = [
            line(
                3,
                "<p=1>场景一</><p=2>1099年5月</>",
                "animtext",
                "text",
                name="group_location_stamp",
            ),
            line(4, "1099年5月"),
            line(7, "1099年6月，曾举办过庆典"),
            line(8, "1099年6月", "name", "dialogue"),
            line(12, "1100年初", "Subtitle", "text"),
            line(13, "1096年后", "Subtitle", "text"),
        ]
        anchors = chapter_chronology("chapter", script)
        self.assertEqual(
            [(item["index"], item["label"]) for item in anchors],
            [(3, "1099年5月"), (12, "1100年初")],
        )
        self.assertTrue(all(item["chapterId"] == "chapter" for item in anchors))

    def test_reviewed_date_only_uses_a_unique_matching_source_line(self):
        reference = {"title": "年表", "url": "https://example.org/timeline"}
        reviewed = [{"match": "12月23日。", "date": "1096年12月23日", "reference": reference}]
        self.assertEqual(chapter_chronology("chapter", [line(50, "12月22日。")], reviewed), [])
        self.assertEqual(
            chapter_chronology(
                "chapter", [line(18, "12月23日。"), line(40, "12月23日。")], reviewed
            ),
            [],
        )
        anchor = chapter_chronology("chapter", [line(21, "  12月23日。")], reviewed)[0]
        self.assertEqual(anchor["index"], 21)
        self.assertEqual(anchor["reference"], reference)
