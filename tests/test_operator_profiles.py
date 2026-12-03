from pathlib import Path
from unittest import TestCase
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from operator_profiles import project_operators


class OperatorProfilesTests(TestCase):
    def test_preserves_source_identity_forms_conditions_and_text(self):
        base = "char_001_test"
        form = "char_1001_test"
        duplicate = "char_002_test"
        characters = {
            base: {"name": "测试", "appellation": "Test"},
            duplicate: {"name": "测试", "appellation": "Other"},
            "npc_003_test": {"name": "某人"},
        }
        patches = {
            "infos": {base: {"tmplIds": [base, form]}},
            "patchChars": {form: {"name": "测试"}},
            "patchDetailInfoList": {base: {"infoParam": "术师"}, form: {"infoParam": "近卫"}},
        }
        section = {
            "storyTitle": "履历",
            "stories": [
                {"storyText": "一段\n原文<保留>", "unLockType": "FAVOR", "unLockParam": "50"},
                {
                    "storyText": "第二形态的经历",
                    "unLockString": "？？？？？",
                    "patchIdList": [form],
                },
            ],
        }
        handbook = {
            "handbookDict": {
                base: {"infoName": "Unknown", "storyTextAudio": [section]},
                duplicate: {"storyTextAudio": [section]},
                "npc_003_test": {"storyTextAudio": [section]},
            }
        }
        equipment = {
            "equipDict": {
                "initial": {"type": "INITIAL", "charId": base, "uniEquipDesc": "初始证章"},
                "advanced": {
                    "type": "ADVANCED",
                    "charId": base,
                    "tmplId": form,
                    "uniEquipName": "模组",
                    "uniEquipDesc": "模组原文",
                    "unlockEvolvePhase": "PHASE_2",
                    "unlockLevel": 50,
                    "unlockFavors": {"1": 0, "2": 2732, "3": 10070},
                    "missionList": ["example_mission"],
                },
            },
            "missionList": {"example_mission": {"desc": "完成指定任务"}},
        }
        favor = {
            "favorFrames": [
                {"data": {"favorPoint": 2732, "percent": 50}},
                {"data": {"favorPoint": 10070, "percent": 100}},
            ]
        }
        summaries, profiles = project_operators(characters, patches, handbook, equipment, favor)
        self.assertEqual([item["id"] for item in summaries], [base, duplicate])
        self.assertEqual(summaries[0]["names"], ["测试", "Test"])
        self.assertEqual(summaries[1]["names"], ["测试", "Other"])
        self.assertFalse(summaries[1]["hasModules"])
        self.assertEqual(
            profiles[0]["forms"], [{"id": base, "name": "术师"}, {"id": form, "name": "近卫"}]
        )
        first, second = profiles[0]["archive"][0]["entries"]
        self.assertEqual(first["text"], section["stories"][0]["storyText"])
        self.assertEqual(first["unlock"], "信赖达到 50%")
        self.assertTrue(
            first["pointer"].endswith(f"#/handbookDict/{base}/storyTextAudio/0/stories/0/storyText")
        )
        self.assertEqual(second["forms"], [form])
        self.assertEqual(second["unlock"], "？？？？？")
        self.assertEqual(
            profiles[0]["modules"],
            [
                {
                    "id": "advanced",
                    "name": "模组",
                    "text": "模组原文",
                    "formId": form,
                    "unlock": "精英化 2 · 等级 50\n完成指定任务\n模组 2 级 · 信赖达到 50%\n模组 3 级 · 信赖达到 100%",
                    "pointer": "zh_CN/gamedata/excel/uniequip_table.json#/equipDict/advanced/uniEquipDesc",
                }
            ],
        )

    def test_old_packs_without_profile_tables_have_an_empty_projection(self):
        self.assertEqual(project_operators({}, {}, {}, {}), ([], []))
