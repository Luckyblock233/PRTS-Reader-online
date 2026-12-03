from pathlib import Path
from unittest import TestCase
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare import project_storylines


class StorylinesTests(TestCase):
    def test_projects_in_source_order_and_retains_unavailable_entries(self):
        retro_id = "permanent_main_1_Dissociative_Recombination"
        stage = {
            "storylineStorySets": {
                "activity": {"relevantActivityId": "act9d0"},
                "old-mainline": {"mainlineData": {"zoneId": "main_0"}},
                "new-mainline": {"mainlineData": {"retroId": retro_id}},
                "missing": {"relevantActivityId": "missing-event"},
            },
            "storylines": {
                "empty": {"storylineId": "empty", "storylineName": "空乐章", "sortId": 2},
                "main": {
                    "storylineId": "main",
                    "storylineName": "为了明日",
                    "sortId": 1,
                    "locations": {
                        "after": {
                            "locationId": "after",
                            "locationType": "AFTER",
                            "sortId": 5,
                            "relevantStorySetId": "missing",
                        },
                        "before": {
                            "locationId": "before",
                            "locationType": "BEFORE",
                            "sortId": 2,
                            "relevantStorySetId": "activity",
                        },
                        "split": {
                            "locationId": "split",
                            "locationType": "MAINLINE_SPLIT",
                            "sortId": 1,
                            "mainlineSplitData": {"subName": "源分组名称"},
                        },
                        "new": {
                            "locationId": "new",
                            "locationType": "STORY_SET",
                            "sortId": 4,
                            "relevantStorySetId": "new-mainline",
                        },
                        "old": {
                            "locationId": "old",
                            "locationType": "STORY_SET",
                            "sortId": 3,
                            "relevantStorySetId": "old-mainline",
                        },
                    },
                },
            },
        }
        events = {
            "main_0": {"name": "黑暗时代·上"},
            "main_15": {"name": "离解复合"},
            "act9d0": {"name": "生于黑夜"},
            "missing-event": {"name": "暂无正文的活动"},
        }
        chapters = [{"eventId": event_id} for event_id in ("main_0", "main_15", "act9d0")]
        result = project_storylines(stage, {}, events, chapters)
        self.assertEqual([line["id"] for line in result], ["main", "empty"])
        locations = result[0]["locations"]
        self.assertEqual(
            [location["id"] for location in locations], ["split", "before", "old", "new", "after"]
        )
        self.assertEqual(
            [location["eventId"] for location in locations],
            [None, "act9d0", "main_0", "main_15", None],
        )
        self.assertEqual(locations[0]["name"], "源分组名称")
        self.assertEqual(locations[1]["type"], "BEFORE")
        self.assertEqual(locations[-1]["type"], "AFTER")
        self.assertEqual(locations[-1]["storySetId"], "missing")
        self.assertEqual(locations[-1]["name"], "暂无正文的活动")
