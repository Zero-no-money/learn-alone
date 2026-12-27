import json
import re
import tempfile
import unittest
from pathlib import Path

from backend.validator import validate_all_courses, validate_course_dir


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def _build_valid_course(course_dir: Path) -> None:
    (course_dir / "assets").mkdir(parents=True, exist_ok=True)
    (course_dir / "assets" / "fig1.svg").write_text("<svg></svg>", encoding="utf-8")
    _write_json(
        course_dir / "course.json",
        {
            "id": "int2210-dsa",
            "code": "INT2210",
            "title": "Cấu trúc dữ liệu và giải thuật",
            "credits": 4,
            "semester": "HK1",
            "description": "Môn lõi KHMT UET",
            "sourcePdfs": [{"filename": "week1.pdf", "pagesCount": 20, "addedAt": "2026-12-17"}],
            "references": [
                {
                    "id": "ref-clrs",
                    "title": "Introduction to Algorithms (CLRS)",
                    "authorOrOrg": "Cormen et al.",
                    "url": "https://mitpress.mit.edu",
                    "note": "Giáo trình chuẩn",
                }
            ],
            "coverageMap": [
                {
                    "pdfFile": "week1.pdf",
                    "pageRange": "tr. 1-3",
                    "topic": "Big-O",
                    "lessonId": "l1",
                    "sectionId": "s1",
                }
            ],
            "lessonOrder": ["l1"],
        },
    )
    _write_json(
        course_dir / "lessons" / "l1.json",
        {
            "id": "l1",
            "courseId": "int2210-dsa",
            "title": "Độ phức tạp thuật toán",
            "summary": "Big-O và đệ quy",
            "estimatedMinutes": 30,
            "objectives": ["Hiểu Big-O"],
            "sections": [
                {
                    "id": "s1",
                    "title": "Ký hiệu tiệm cận",
                    "conceptTags": ["big-o"],
                    "blocks": [
                        {
                            "id": "b1",
                            "sourceType": "slide",
                            "slidePages": "tr. 1-3",
                            "sourceFile": "week1.pdf",
                            "markdown": "Định nghĩa $O(g(n))$.",
                        },
                        {
                            "id": "b2",
                            "sourceType": "university_reference",
                            "referenceIds": ["ref-clrs"],
                            "markdown": "Phân tích sâu từ CLRS.",
                        },
                    ],
                    "diagrams": [
                        {
                            "id": "d1",
                            "title": "Sơ đồ",
                            "kind": "mermaid",
                            "sourceType": "slide",
                            "code": "graph TD; A-->B;",
                        },
                        {
                            "id": "d2",
                            "title": "Hình minh họa",
                            "kind": "image",
                            "sourceType": "university_reference",
                            "assetPath": "fig1.svg",
                        },
                    ],
                    "examTips": ["Luôn kiểm tra worst-case"],
                    "activeRecall": [
                        {
                            "id": "ar1",
                            "question": "$n^2 + 3n$ thuộc lớp nào?",
                            "hint": "Giữ số hạng bậc cao nhất",
                            "answerMarkdown": "$O(n^2)$",
                            "conceptTags": ["big-o"],
                        }
                    ],
                }
            ],
        },
    )
    _write_json(
        course_dir / "exams" / "e1.json",
        {
            "id": "e1",
            "courseId": "int2210-dsa",
            "title": "Đề mẫu",
            "durationMinutes": 90,
            "examStyle": "open_book",
            "totalPoints": 10.0,
            "description": "Đề thử",
            "questions": [
                {
                    "id": "q1",
                    "number": 1,
                    "type": "mcq",
                    "difficulty": "foundation",
                    "points": 1.0,
                    "conceptTags": ["big-o"],
                    "relatedLessonId": "l1",
                    "relatedSectionId": "s1",
                    "promptMarkdown": "Chọn đúng",
                    "options": [{"id": "a", "text": "A"}, {"id": "b", "text": "B"}],
                    "correctOptionId": "a",
                    "solutionMarkdown": "Đáp án A",
                    "rubric": [
                        {"id": "r1", "criterion": "Ý 1", "points": 0.1},
                        {"id": "r2", "criterion": "Ý 2", "points": 0.2},
                        {"id": "r3", "criterion": "Ý 3", "points": 0.7},
                    ],
                },
                {
                    "id": "q2",
                    "number": 2,
                    "type": "essay",
                    "difficulty": "advanced",
                    "points": 9.0,
                    "conceptTags": ["big-o"],
                    "relatedLessonId": "l1",
                    "relatedSectionId": "s1",
                    "promptMarkdown": "Chứng minh",
                    "solutionMarkdown": "Lời giải",
                    "rubric": [{"id": "r4", "criterion": "Chứng minh đủ", "points": 9.0}],
                },
            ],
        },
    )


class TestValidator(unittest.TestCase):
    def test_valid_course_passes_with_floating_point_rubric_sum(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            errors = validate_course_dir(course_dir)
            self.assertEqual(errors, [])
            all_res = validate_all_courses(Path(tmp))
            self.assertEqual(all_res, {"int2210-dsa": []})

    def test_slide_block_missing_slide_pages_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lesson_path = course_dir / "lessons" / "l1.json"
            data = json.loads(lesson_path.read_text(encoding="utf-8"))
            data["sections"][0]["blocks"][0]["slidePages"] = ""
            _write_json(lesson_path, data)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("slidePages" in e["message"] for e in errors))

    def test_university_reference_block_unknown_ref_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lesson_path = course_dir / "lessons" / "l1.json"
            data = json.loads(lesson_path.read_text(encoding="utf-8"))
            data["sections"][0]["blocks"][1]["referenceIds"] = ["ref-missing"]
            _write_json(lesson_path, data)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("ref-missing" in e["message"] for e in errors))

    def test_rubric_sum_and_exam_total_mismatch_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            exam_path = course_dir / "exams" / "e1.json"
            data = json.loads(exam_path.read_text(encoding="utf-8"))
            data["questions"][0]["rubric"][0]["points"] = 0.5  # sum 1.4 != 1.0
            data["questions"][1]["points"] = 7.0  # total 8.0 != 10.0
            _write_json(exam_path, data)
            errors = validate_course_dir(course_dir)
            messages = " ".join(e["message"] for e in errors)
            self.assertIn("rubric", messages.lower())
            self.assertIn("totalPoints", messages)

    def test_missing_asset_and_invalid_coverage_map_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lesson_path = course_dir / "lessons" / "l1.json"
            ldata = json.loads(lesson_path.read_text(encoding="utf-8"))
            ldata["sections"][0]["diagrams"][1]["assetPath"] = "missing.svg"
            _write_json(lesson_path, ldata)

            course_path = course_dir / "course.json"
            cdata = json.loads(course_path.read_text(encoding="utf-8"))
            cdata["coverageMap"][0]["sectionId"] = "nonexistent-sec"
            _write_json(course_path, cdata)

            errors = validate_course_dir(course_dir)
            messages = " ".join(e["message"] for e in errors)
            self.assertIn("missing.svg", messages)
            self.assertIn("nonexistent-sec", messages)

    def test_duplicate_ids_and_invalid_json_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lesson_path = course_dir / "lessons" / "l1.json"
            ldata = json.loads(lesson_path.read_text(encoding="utf-8"))
            sec_dup = dict(ldata["sections"][0])
            ldata["sections"].append(sec_dup)
            _write_json(lesson_path, ldata)
            (course_dir / "exams" / "broken.json").write_text("{bad json", encoding="utf-8")

            errors = validate_course_dir(course_dir)
            messages = " ".join(e["message"] for e in errors)
            self.assertIn("Duplicate", messages)
            self.assertIn("Invalid JSON", messages)

    def test_wrong_typed_and_unhashable_fields_do_not_crash_validator(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "bad-types"
            _build_valid_course(course_dir)
            _write_json(
                course_dir / "course.json",
                {
                    "id": "bad-types",
                    "code": "INT9999",
                    "title": "Bad Types",
                    "credits": True,
                    "sourcePdfs": "not-a-list",
                    "references": 123,
                    "coverageMap": {"invalid": 1},
                    "lessonOrder": [{"unhashable": 1}],
                },
            )
            _write_json(
                course_dir / "lessons" / "l1.json",
                {
                    "id": "l1",
                    "courseId": "bad-types",
                    "title": "Lesson",
                    "sections": [
                        {
                            "id": "s1",
                            "title": "Sec",
                            "blocks": [
                                {
                                    "id": "b1",
                                    "sourceType": ["unhashable"],
                                    "referenceIds": [["bad"]],
                                    "markdown": "x",
                                }
                            ],
                            "diagrams": 42,
                            "activeRecall": "oops",
                        }
                    ],
                },
            )
            _write_json(
                course_dir / "exams" / "e1.json",
                {
                    "id": "e1",
                    "courseId": "bad-types",
                    "title": "Exam",
                    "durationMinutes": True,
                    "examStyle": {"bad": 1},
                    "totalPoints": True,
                    "questions": [
                        {
                            "id": "q1",
                            "type": ["mcq"],
                            "difficulty": {"x": 1},
                            "points": True,
                            "promptMarkdown": "P",
                            "solutionMarkdown": "S",
                            "options": [{"id": ["unhashable"]}],
                            "correctOptionId": ["unhashable"],
                            "rubric": [{"id": "r1", "criterion": "C", "points": True}],
                        }
                    ],
                },
            )
            errors = validate_course_dir(course_dir)
            self.assertGreaterEqual(len(errors), 5)

    def test_inline_svg_diagram_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lfile = course_dir / "lessons" / "l1.json"
            data = json.loads(lfile.read_text(encoding="utf-8"))
            data["sections"][0]["diagrams"].append(
                {
                    "id": "d-svg-ok",
                    "title": "Inline SVG 2 cột",
                    "kind": "svg",
                    "sourceType": "slide",
                    "panels": [
                        {"title": "A", "svg": "<svg viewBox='0 0 100 100'></svg>"},
                        {"title": "B", "svg": "<svg viewBox='0 0 100 100'></svg>"},
                    ],
                }
            )
            _write_json(lfile, data)
            self.assertEqual(validate_course_dir(course_dir), [])

            data["sections"][0]["diagrams"].append(
                {
                    "id": "d-svg-bad",
                    "title": "Broken SVG",
                    "kind": "svg",
                    "sourceType": "slide",
                    "svg": "not-an-svg",
                }
            )
            _write_json(lfile, data)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("<svg>" in e["message"] for e in errors))

    def test_unescaped_control_char_in_latex_math_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            lfile = course_dir / "lessons" / "l1.json"
            data = json.loads(lfile.read_text(encoding="utf-8"))
            data["sections"][0]["blocks"][0]["markdown"] = "Công thức lỗi ($\times \\lambda$)"
            _write_json(lfile, data)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("control character" in e["message"] for e in errors))

    def test_interactive_spec_and_theme_key_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "cs-algo"
            _build_valid_course(course_dir)
            cfile = course_dir / "course.json"
            cdata = json.loads(cfile.read_text(encoding="utf-8"))
            cdata["themeKey"] = "emerald"
            _write_json(cfile, cdata)

            lfile = course_dir / "lessons" / "l1.json"
            data = json.loads(lfile.read_text(encoding="utf-8"))
            data["sections"][0]["diagrams"].append(
                {
                    "id": "d-interactive-spec",
                    "title": "Mô phỏng từng bước",
                    "kind": "svg",
                    "sourceType": "slide",
                    "panels": [
                        {
                            "title": "Thuật toán động",
                            "interactiveSpec": {
                                "mode": "slider-states",
                                "label": "Bước",
                                "states": [
                                    {"label": "B1", "svg": "<svg viewBox='0 0 100 100'></svg>"},
                                    {"label": "B2", "svg": "<svg viewBox='0 0 100 100'></svg>"},
                                ],
                            },
                        }
                    ],
                }
            )
            _write_json(lfile, data)
            self.assertEqual(validate_course_dir(course_dir), [])

            data["sections"][0]["diagrams"][-1]["panels"][0]["interactiveSpec"]["states"] = [
                {"label": "OnlyOne", "svg": "not-svg"}
            ]
            _write_json(lfile, data)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("interactiveSpec" in e["path"] for e in errors))

    def test_real_lessons_have_no_trailing_section_numbers(self):
        courses_root = Path(__file__).resolve().parent.parent / "content" / "courses"
        trailing_re = re.compile(
            r"\s*\(\s*(?:(?:mục|phần|chương|bài|tiết|sec\.?|section)\s*)?\d+(?:\.\d+)*(?:\s*(?:[&,/–—\-+]|và)\s*(?:(?:mục|phần|chương|bài|tiết|sec\.?|section)\s*)?\d+(?:\.\d+)*)*\s*\)\s*$",
            re.IGNORECASE,
        )
        for lesson_file in sorted(courses_root.glob("*/lessons/*.json")):
            data = json.loads(lesson_file.read_text(encoding="utf-8"))
            title = data.get("title", "")
            self.assertIsNone(
                trailing_re.search(title),
                f"{lesson_file}: trailing section number in title: {title!r}",
            )
            comp = data.get("comparisonTable") or {}
            if comp.get("title"):
                self.assertIsNone(
                    trailing_re.search(comp["title"]),
                    f"{lesson_file}: trailing section number in comparisonTable.title: {comp['title']!r}",
                )

    def test_exercises_json_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            ex_file = course_dir / "exercises.json"
            _write_json(
                ex_file,
                {
                    "subjectId": "ctdl-gt",
                    "chapterId": "int2210-dsa",
                    "exercises": [
                        {
                            "id": "ex-1",
                            "subjectId": "ctdl-gt",
                            "chapterId": "int2210-dsa",
                            "title": "Câu 1: Đánh giá Big-O",
                            "problem": "Tìm cận trên tiệm cận của $T(n) = 3n^2 + 5n$.",
                            "hint": "Giữ số hạng bậc cao nhất.",
                            "solution": "Vì $3n^2 + 5n \\le 8n^2$ với $n \\ge 1$, nên $T(n) = O(n^2)$.",
                            "isCompleted": False,
                            "difficulty": "foundation",
                            "relatedLessonId": "l1",
                            "relatedSectionId": "s1",
                        }
                    ],
                },
            )
            self.assertEqual(validate_course_dir(course_dir), [])

            bad_payload = json.loads(ex_file.read_text(encoding="utf-8"))
            bad_payload["exercises"][0]["isCompleted"] = "no"
            bad_payload["exercises"][0]["problem"] = "Lỗi $\times n$"
            _write_json(ex_file, bad_payload)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("isCompleted" in e["path"] for e in errors))
            self.assertTrue(any("control character" in e["message"] for e in errors))

    def test_exercises_structured_solution_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            ex_file = course_dir / "exercises.json"
            _write_json(
                ex_file,
                {
                    "subjectId": "ctdl-gt",
                    "chapterId": "int2210-dsa",
                    "exercises": [
                        {
                            "id": "ex-struct-1",
                            "subjectId": "ctdl-gt",
                            "chapterId": "int2210-dsa",
                            "title": "Câu 1: Giải phương trình bậc hai",
                            "problem": "Giải $x^2 - 5x + 6 = 0$.",
                            "solution": {
                                "steps": [
                                    {"stepTitle": "Tính biệt thức $\\Delta$", "content": "$\\Delta = (-5)^2 - 4(1)(6) = 1$."},
                                    {"stepTitle": "Tìm hai nghiệm", "content": "$x_1 = \\frac{5-1}{2} = 2$, $x_2 = \\frac{5+1}{2} = 3$."},
                                ],
                                "finalAnswer": "$x \\in \\{2, 3\\}$",
                            },
                            "subQuestions": [
                                {
                                    "id": "sub-a",
                                    "label": "(a)",
                                    "prompt": "Kiểm tra $x = 2$.",
                                    "solution": {
                                        "steps": [
                                            {"stepTitle": "Thay $x = 2$", "content": "$2^2 - 5\\cdot 2 + 6 = 0$."},
                                        ],
                                        "finalAnswer": "Thỏa mãn",
                                    },
                                }
                            ],
                            "isCompleted": False,
                            "difficulty": "foundation",
                            "relatedLessonId": "l1",
                            "relatedSectionId": "s1",
                        }
                    ],
                },
            )
            self.assertEqual(validate_course_dir(course_dir), [])

            bad_payload = json.loads(ex_file.read_text(encoding="utf-8"))
            bad_payload["exercises"][0]["solution"]["steps"] = []
            bad_payload["exercises"][0]["solution"]["finalAnswer"] = ""
            bad_payload["exercises"][0]["subQuestions"][0]["solution"]["steps"][0]["content"] = "$\times 2$"
            bad_payload["exercises"][0]["subQuestions"][0]["solution"]["finalAnswer"] = "$\times 3$"
            _write_json(ex_file, bad_payload)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("solution.steps" in e["path"] for e in errors))
            self.assertTrue(any("solution.finalAnswer" in e["path"] for e in errors))
            self.assertTrue(any("subQuestions[0].solution.steps[0].content" in e["path"] for e in errors))
            self.assertTrue(any("subQuestions[0].solution.finalAnswer" in e["path"] for e in errors))

    def test_exercise_diagram_validation(self):
        with tempfile.TemporaryDirectory() as tmp:
            course_dir = Path(tmp) / "int2210-dsa"
            _build_valid_course(course_dir)
            ex_file = course_dir / "exercises.json"
            payload = {
                "subjectId": "ctdl-gt",
                "chapterId": "int2210-dsa",
                "exercises": [
                    {
                        "id": "ex-diag-1",
                        "subjectId": "ctdl-gt",
                        "chapterId": "int2210-dsa",
                        "title": "Câu 1: Hình thang",
                        "problem": "Tính lực.",
                        "diagram": {
                            "title": "Mặt cắt máng dầu",
                            "svg": "<svg viewBox=\"0 0 100 60\"><rect width=\"50\" height=\"30\"/></svg>",
                            "caption": "Minh họa hình học",
                        },
                        "solution": {
                            "steps": [{"stepTitle": "Bước 1", "content": "$F = 10$"}],
                            "finalAnswer": "$10$ N",
                        },
                        "isCompleted": False,
                    }
                ],
            }
            _write_json(ex_file, payload)
            self.assertEqual(validate_course_dir(course_dir), [])

            payload["exercises"][0]["diagram"] = {"title": "Lỗi", "svg": "not-an-svg"}
            _write_json(ex_file, payload)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("diagram.svg" in e["path"] for e in errors))

            payload["exercises"][0]["diagram"] = {"title": "Thiếu nguồn"}
            _write_json(ex_file, payload)
            errors = validate_course_dir(course_dir)
            self.assertTrue(any("diagram" in e["path"] for e in errors))


if __name__ == "__main__":
    unittest.main()
