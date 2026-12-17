import json
import tempfile
import threading
import unittest
from pathlib import Path
from urllib import error, request

from backend.server import create_server
from tests.test_validator import _build_valid_course


def _http_json(url: str, method: str = "GET", body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = request.Request(url, data=data, headers=headers, method=method)
    try:
        with request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as exc:
        payload = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(payload)
        except json.JSONDecodeError:
            parsed = {"raw": payload}
        return exc.code, parsed


class TestServer(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.courses_root = self.root / "courses"
        self.static_dir = self.root / "static"
        self.static_dir.mkdir(parents=True)
        (self.static_dir / "index.html").write_text("<html><body><div id='app'></div></body></html>", encoding="utf-8")
        _build_valid_course(self.courses_root / "int2210-dsa")
        (self.root / "secret.txt").write_text("top-secret", encoding="utf-8")

        self.server = create_server(
            host="127.0.0.1",
            port=0,
            static_dir=self.static_dir,
            courses_root=self.courses_root,
            db_path=self.root / "data" / "study.db",
            weak_topics_path=self.root / "data" / "weak-topics.json",
        )
        self.port = self.server.server_address[1]
        self.base = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self._tmp.cleanup()

    def test_courses_and_lesson_and_exam_endpoints(self):
        status, data = _http_json(f"{self.base}/api/courses")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["courses"]), 1)
        self.assertEqual(data["courses"][0]["code"], "INT2210")

        status, course = _http_json(f"{self.base}/api/courses/int2210-dsa")
        self.assertEqual(status, 200)
        self.assertEqual(len(course["lessons"]), 1)
        self.assertEqual(len(course["exams"]), 1)

        status, lesson = _http_json(f"{self.base}/api/courses/int2210-dsa/lessons/l1")
        self.assertEqual(status, 200)
        self.assertEqual(lesson["lesson"]["id"], "l1")

        status, exam = _http_json(f"{self.base}/api/courses/int2210-dsa/exams/e1")
        self.assertEqual(status, 200)
        self.assertEqual(exam["exam"]["id"], "e1")

    def test_active_recall_exam_submit_and_mistakes_flow(self):
        status, _ = _http_json(
            f"{self.base}/api/active-recall",
            method="POST",
            body={
                "courseId": "int2210-dsa",
                "lessonId": "l1",
                "sectionId": "s1",
                "recallId": "ar1",
                "status": "needs_review",
                "questionText": "Big-O là gì?",
                "answerMarkdown": "Cận trên",
                "conceptTags": ["big-o"],
                "note": "Chưa chắc",
            },
        )
        self.assertEqual(status, 200)

        status, mlist = _http_json(f"{self.base}/api/mistakes?courseId=int2210-dsa")
        self.assertEqual(status, 200)
        self.assertEqual(len(mlist["mistakes"]), 1)
        mid = mlist["mistakes"][0]["id"]

        status, _ = _http_json(
            f"{self.base}/api/exams/draft",
            method="POST",
            body={
                "courseId": "int2210-dsa",
                "examId": "e1",
                "answers": {"q1": "b"},
                "flagged": ["q2"],
                "remainingSeconds": 1000,
            },
        )
        self.assertEqual(status, 200)

        status, submitted = _http_json(
            f"{self.base}/api/exams/submit",
            method="POST",
            body={
                "courseId": "int2210-dsa",
                "examId": "e1",
                "answers": {"q1": "b", "q2": "proof"},
                "checkedRubricIds": {"q2": ["r4"]},
                "durationUsedSeconds": 600,
                "saveMistakes": True,
                "mistakeNotes": {"q1": "Nhầm đáp án"},
            },
        )
        self.assertEqual(status, 200)
        self.assertAlmostEqual(submitted["attempt"]["score10"], 9.0)
        self.assertEqual(submitted["attempt"]["letter"], "A+")

        status, patched = _http_json(
            f"{self.base}/api/mistakes/{mid}",
            method="PATCH",
            body={"status": "reviewing", "note": "Đang ôn lại"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(patched["mistake"]["status"], "reviewing")

        status, exported = _http_json(
            f"{self.base}/api/weak-topics/export",
            method="POST",
            body={"courseId": "int2210-dsa"},
        )
        self.assertEqual(status, 200)
        self.assertIn("weak-topics.json", exported["prompt"])
        self.assertIn("int2210-dsa", exported["data"]["courses"])

    def test_asset_serving_and_path_traversal_blocked(self):
        with request.urlopen(f"{self.base}/assets/int2210-dsa/fig1.svg") as resp:
            self.assertEqual(resp.status, 200)
            self.assertIn("svg", resp.headers.get("Content-Type", ""))
            self.assertIn(b"<svg>", resp.read())

        for bad_path in (
            "/assets/int2210-dsa/../../secret.txt",
            "/assets/int2210-dsa/..%2F..%2Fsecret.txt",
            "/assets/int2210-dsa/../course.json",
        ):
            status, _ = _http_json(f"{self.base}{bad_path}")
            self.assertIn(status, (400, 403))

        status, _ = _http_json(f"{self.base}/assets/int2210-dsa/does-not-exist.png")
        self.assertEqual(status, 404)

    def test_corrupted_course_json_does_not_break_api(self):
        bad_dir = self.courses_root / "broken-course"
        bad_dir.mkdir()
        (bad_dir / "course.json").write_text("{broken", encoding="utf-8")

        status, data = _http_json(f"{self.base}/api/courses")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["courses"]), 1)
        self.assertGreaterEqual(len(data["warnings"]), 1)

    def test_spa_index_and_js_modules_served(self):
        real_static = Path(__file__).resolve().parent.parent / "static"
        srv = create_server(
            host="127.0.0.1",
            port=0,
            static_dir=real_static,
            courses_root=self.courses_root,
            db_path=self.root / "data" / "spa_test.db",
            weak_topics_path=self.root / "data" / "spa_weak.json",
        )
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        base = f"http://127.0.0.1:{srv.server_address[1]}"
        try:
            with request.urlopen(f"{base}/") as resp:
                self.assertEqual(resp.status, 200)
                html = resp.read().decode("utf-8")
                self.assertIn('id="app"', html)
                self.assertIn("katex", html.lower())
                self.assertIn("mermaid", html.lower())
                self.assertIn("marked@12.0.2/lib/marked.umd.js", html)
                self.assertIn("@highlightjs/cdn-assets@11.10.0/highlight.min.js", html)

            for path, expected_mime in (
                ("/static/styles.css", "text/css"),
                ("/static/js/main.js", "text/javascript"),
                ("/static/js/icons.js", "text/javascript"),
                ("/static/js/dashboard.js", "text/javascript"),
                ("/static/js/lesson_view.js", "text/javascript"),
                ("/static/js/exam_view.js", "text/javascript"),
                ("/static/js/mistakes_view.js", "text/javascript"),
                ("/static/js/example_generators.js", "text/javascript"),
                ("/static/js/renderer.js", "text/javascript"),
            ):
                with request.urlopen(f"{base}{path}") as resp:
                    self.assertEqual(resp.status, 200)
                    self.assertIn(expected_mime, resp.headers.get("Content-Type", ""))
        finally:
            srv.shutdown()
            srv.server_close()
            t.join(timeout=2)

    def test_orphan_mistake_flag_progress_cap_and_bad_post_payloads(self):
        # Record progress on both existing section and removed section
        status, _ = _http_json(
            f"{self.base}/api/progress",
            method="POST",
            body={"courseId": "int2210-dsa", "lessonId": "l1", "sectionId": "s1", "completed": True},
        )
        self.assertEqual(status, 200)
        status, _ = _http_json(
            f"{self.base}/api/progress",
            method="POST",
            body={"courseId": "int2210-dsa", "lessonId": "deleted-l", "sectionId": "deleted-s", "completed": True},
        )
        self.assertEqual(status, 200)

        status, courses_resp = _http_json(f"{self.base}/api/courses")
        self.assertEqual(status, 200)
        c0 = courses_resp["courses"][0]
        # Only active sections count toward course progress (must not exceed total sectionCount)
        self.assertEqual(c0["completedActiveSectionsCount"], 1)
        self.assertIn("l1", c0["lessonIds"])

        # Add an active recall mistake on a nonexistent lesson -> lessonExists must be False
        status, _ = _http_json(
            f"{self.base}/api/active-recall",
            method="POST",
            body={
                "courseId": "int2210-dsa",
                "lessonId": "deleted-l",
                "sectionId": "deleted-s",
                "recallId": "ar-old",
                "status": "needs_review",
                "questionText": "Old Q",
                "answerMarkdown": "Old A",
                "conceptTags": ["old"],
            },
        )
        self.assertEqual(status, 200)
        status, m_resp = _http_json(f"{self.base}/api/mistakes?courseId=int2210-dsa")
        self.assertEqual(status, 200)
        self.assertFalse(m_resp["mistakes"][0]["lessonExists"])

        # Malformed POST payload types return 400 Bad Request (never 500)
        status, _ = _http_json(
            f"{self.base}/api/exams/submit",
            method="POST",
            body={
                "courseId": "int2210-dsa",
                "examId": "e1",
                "answers": "not-a-dict",
                "durationUsedSeconds": "abc",
            },
        )
        self.assertEqual(status, 400)
        status, _ = _http_json(
            f"{self.base}/api/progress",
            method="POST",
            body={"courseId": "int2210-dsa", "lessonId": "l1", "sectionId": "s1", "completed": "false"},
        )
        self.assertEqual(status, 400)


if __name__ == "__main__":
    unittest.main()
