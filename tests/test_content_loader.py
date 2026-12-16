import json
import tempfile
import unittest
from pathlib import Path

from backend.content_loader import ContentLoader
from tests.test_validator import _build_valid_course, _write_json


class TestContentLoader(unittest.TestCase):
    def test_lists_valid_course_and_isolates_malformed_json_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            valid_dir = root / "int2210-dsa"
            _build_valid_course(valid_dir)
            (valid_dir / "lessons" / "broken.json").write_text("{invalid json", encoding="utf-8")

            broken_course = root / "bad-course"
            broken_course.mkdir(parents=True)
            (broken_course / "course.json").write_text("not json", encoding="utf-8")

            loader = ContentLoader(root)
            listing = loader.list_courses()
            self.assertEqual([c["id"] for c in listing["courses"]], ["int2210-dsa"])
            self.assertGreaterEqual(len(listing["warnings"]), 2)

            detail = loader.get_course("int2210-dsa")
            self.assertIsNotNone(detail)
            self.assertEqual([l["id"] for l in detail["lessons"]], ["l1"])
            self.assertTrue(any("broken.json" in w["file"] for w in detail["warnings"]))

    def test_instant_pickup_of_newly_added_lesson_without_recreating_loader(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            course_dir = root / "int2210-dsa"
            _build_valid_course(course_dir)
            loader = ContentLoader(root)

            first = loader.get_course("int2210-dsa")
            self.assertEqual(len(first["lessons"]), 1)

            _write_json(
                course_dir / "lessons" / "l2.json",
                {
                    "id": "l2",
                    "courseId": "int2210-dsa",
                    "title": "Bài mới",
                    "summary": "Thêm nóng",
                    "estimatedMinutes": 20,
                    "objectives": ["Mục tiêu"],
                    "sections": [
                        {
                            "id": "s2",
                            "title": "Phần mới",
                            "conceptTags": ["tree"],
                            "blocks": [
                                {
                                    "id": "b1",
                                    "sourceType": "slide",
                                    "slidePages": "tr. 10",
                                    "markdown": "Nội dung mới",
                                }
                            ],
                            "diagrams": [],
                            "examTips": [],
                            "activeRecall": [],
                        }
                    ],
                },
            )
            second = loader.get_course("int2210-dsa")
            self.assertEqual([l["id"] for l in second["lessons"]], ["l1", "l2"])

    def test_resolve_asset_path_blocks_traversal_and_allows_valid_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            course_dir = root / "int2210-dsa"
            _build_valid_course(course_dir)
            (root / "secret.txt").write_text("secret", encoding="utf-8")

            loader = ContentLoader(root)
            self.assertIsNone(loader.resolve_asset_path("int2210-dsa", "../course.json"))
            self.assertIsNone(loader.resolve_asset_path("int2210-dsa", "../../secret.txt"))
            self.assertIsNone(loader.resolve_asset_path("int2210-dsa", "nonexistent.svg"))

            resolved = loader.resolve_asset_path("int2210-dsa", "fig1.svg")
            self.assertIsNotNone(resolved)
            self.assertTrue(resolved.is_file())

    def test_wrong_typed_lesson_and_exam_fields_do_not_crash_loader(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            cdir = root / "weird"
            _build_valid_course(cdir)
            _write_json(
                cdir / "course.json",
                {
                    "id": "weird",
                    "code": "INT0000",
                    "title": "Weird",
                    "credits": 3,
                    "sourcePdfs": "not-list",
                    "references": "not-list",
                    "coverageMap": "not-list",
                    "lessonOrder": [{"bad": 1}],
                },
            )
            _write_json(
                cdir / "lessons" / "l1.json",
                {"id": "l1", "courseId": "weird", "title": "L1", "sections": 123},
            )
            _write_json(
                cdir / "exams" / "e1.json",
                {"id": "e1", "courseId": "weird", "title": "E1", "questions": [None, {"difficulty": ["x"]}]},
            )
            loader = ContentLoader(root)
            listing = loader.list_courses()
            self.assertEqual(len(listing["courses"]), 1)
            self.assertEqual(listing["courses"][0]["sourcePdfs"], [])
            self.assertIsInstance(listing["courses"][0]["lessonIds"], list)
            self.assertIsInstance(listing["courses"][0]["sectionKeys"], list)
            detail = loader.get_course("weird")
            self.assertIsNotNone(detail)
            self.assertGreaterEqual(len(detail["warnings"]), 1)


if __name__ == "__main__":
    unittest.main()
