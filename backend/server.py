from __future__ import annotations

import json
import mimetypes
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from backend.content_loader import ContentLoader
from backend.store import StudyStore

EXPLICIT_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


class StudyHubHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        loader: ContentLoader,
        store: StudyStore,
        static_dir: Path,
    ) -> None:
        self.loader = loader
        self.store = store
        self.static_dir = Path(static_dir).resolve()
        super().__init__(server_address, StudyHubRequestHandler)


class StudyHubRequestHandler(BaseHTTPRequestHandler):
    server: StudyHubHTTPServer

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, path: Path) -> None:
        try:
            data = path.read_bytes()
        except OSError:
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "File not found"})
            return
        mime = EXPLICIT_MIME_TYPES.get(path.suffix.lower())
        if not mime:
            guessed, _ = mimetypes.guess_type(str(path))
            mime = guessed or "application/octet-stream"
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def _read_json_body(self) -> tuple[dict[str, Any] | None, str | None]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}, None
        try:
            raw = self.rfile.read(length).decode("utf-8")
            parsed = json.loads(raw)
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return None, f"Invalid JSON body: {exc}"
        if not isinstance(parsed, dict):
            return None, "JSON body must be an object"
        return parsed, None

    def _has_traversal(self, raw_path: str) -> bool:
        decoded = unquote(raw_path)
        return ".." in decoded or "\\" in decoded

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        raw_path = parsed.path
        if self._has_traversal(raw_path):
            self._send_json(HTTPStatus.FORBIDDEN, {"error": "Invalid path"})
            return

        path = unquote(raw_path)
        query = parse_qs(parsed.query)

        if path == "/" or path == "/index.html":
            index_file = self.server.static_dir / "index.html"
            if not index_file.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Frontend not found"})
                return
            self._send_file(index_file)
            return

        if path.startswith("/static/"):
            rel = path[len("/static/") :]
            target = (self.server.static_dir / rel).resolve()
            if not target.is_relative_to(self.server.static_dir) or not target.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Static file not found"})
                return
            self._send_file(target)
            return

        if path.startswith("/assets/"):
            rest = path[len("/assets/") :]
            parts = rest.split("/", 1)
            if len(parts) != 2 or not parts[0] or not parts[1]:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid asset URL"})
                return
            course_id, rel_asset = parts
            target = self.server.loader.resolve_asset_path(course_id, rel_asset)
            if target is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Asset not found"})
                return
            self._send_file(target)
            return

        if path == "/api/courses":
            listing = self.server.loader.list_courses()
            enriched = []
            for course in listing["courses"]:
                prog = self.server.store.get_course_progress(course["id"])
                enriched.append({**course, "progress": prog})
            self._send_json(
                HTTPStatus.OK,
                {"courses": enriched, "warnings": listing["warnings"]},
            )
            return

        if path == "/api/mistakes":
            mistakes = self.server.store.list_mistakes(
                course_id=(query.get("courseId") or [None])[0],
                status=(query.get("status") or [None])[0],
                concept_tag=(query.get("conceptTag") or [None])[0],
                source_type=(query.get("sourceType") or [None])[0],
            )
            self._send_json(HTTPStatus.OK, {"mistakes": mistakes})
            return

        segments = [s for s in path.strip("/").split("/") if s]
        if len(segments) == 3 and segments[:2] == ["api", "courses"]:
            course_id = segments[2]
            course = self.server.loader.get_course(course_id)
            if course is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Course not found"})
                return
            course["progress"] = self.server.store.get_course_progress(course_id)
            course["attempts"] = self.server.store.list_exam_attempts(course_id)
            self._send_json(HTTPStatus.OK, course)
            return

        if len(segments) == 5 and segments[:2] == ["api", "courses"] and segments[3] == "lessons":
            course_id, lesson_id = segments[2], segments[4]
            lesson = self.server.loader.get_lesson(course_id, lesson_id)
            course = self.server.loader.get_course(course_id)
            if lesson is None or course is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Lesson not found"})
                return
            progress = self.server.store.get_course_progress(course_id)
            self._send_json(
                HTTPStatus.OK,
                {
                    "course": {
                        "id": course["id"],
                        "code": course.get("code", ""),
                        "title": course.get("title", ""),
                        "references": course.get("references", []),
                        "coverageMap": course.get("coverageMap", []),
                        "lessons": course.get("lessons", []),
                    },
                    "lesson": lesson,
                    "progress": progress,
                },
            )
            return

        if len(segments) == 5 and segments[:2] == ["api", "courses"] and segments[3] == "exams":
            course_id, exam_id = segments[2], segments[4]
            exam = self.server.loader.get_exam(course_id, exam_id)
            course = self.server.loader.get_course(course_id)
            if exam is None or course is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Exam not found"})
                return
            self._send_json(
                HTTPStatus.OK,
                {
                    "course": {
                        "id": course["id"],
                        "code": course.get("code", ""),
                        "title": course.get("title", ""),
                    },
                    "exam": exam,
                    "draft": self.server.store.get_exam_draft(course_id, exam_id),
                    "attempts": self.server.store.list_exam_attempts(course_id, exam_id),
                },
            )
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Route not found"})

    def do_POST(self) -> None:
        path = unquote(urlparse(self.path).path)
        body, err = self._read_json_body()
        if err is not None or body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": err or "Invalid request"})
            return

        if path == "/api/progress":
            try:
                res = self.server.store.set_section_progress(
                    course_id=body["courseId"],
                    lesson_id=body["lessonId"],
                    section_id=body["sectionId"],
                    completed=bool(body.get("completed", True)),
                )
            except KeyError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": f"Missing field: {exc}"})
                return
            self._send_json(HTTPStatus.OK, {"progress": res})
            return

        if path == "/api/active-recall":
            try:
                res = self.server.store.record_active_recall(
                    course_id=body["courseId"],
                    lesson_id=body["lessonId"],
                    section_id=body["sectionId"],
                    recall_id=body["recallId"],
                    status=body["status"],
                    question_text=body.get("questionText", ""),
                    answer_markdown=body.get("answerMarkdown", ""),
                    concept_tags=list(body.get("conceptTags") or []),
                    note=body.get("note", ""),
                )
            except (KeyError, ValueError) as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            self._send_json(HTTPStatus.OK, {"activeRecall": res})
            return

        if path == "/api/exams/draft":
            try:
                res = self.server.store.save_exam_draft(
                    course_id=body["courseId"],
                    exam_id=body["examId"],
                    answers=dict(body.get("answers") or {}),
                    flagged=list(body.get("flagged") or []),
                    remaining_seconds=body.get("remainingSeconds"),
                )
            except KeyError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": f"Missing field: {exc}"})
                return
            self._send_json(HTTPStatus.OK, {"draft": res})
            return

        if path == "/api/exams/submit":
            course_id = body.get("courseId")
            exam_id = body.get("examId")
            if not course_id or not exam_id:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "courseId and examId are required"})
                return
            exam = self.server.loader.get_exam(course_id, exam_id)
            if exam is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Exam not found"})
                return
            attempt = self.server.store.submit_exam_attempt(
                exam=exam,
                answers=dict(body.get("answers") or {}),
                checked_rubric_ids=dict(body.get("checkedRubricIds") or {}),
                duration_used_seconds=int(body.get("durationUsedSeconds") or 0),
                save_mistakes=bool(body.get("saveMistakes", True)),
                mistake_notes=dict(body.get("mistakeNotes") or {}),
            )
            self._send_json(HTTPStatus.OK, {"attempt": attempt})
            return

        if path == "/api/weak-topics/export":
            payload = self.server.store.export_weak_topics()
            target_course = body.get("courseId")
            if target_course:
                prompt = (
                    f"Dùng skill uet-study-compiler đọc file data/weak-topics.json "
                    f"trong dự án uet-cs-study-hub và biên soạn 1 đề luyện tập chuẩn UET (thang 10.0) "
                    f"xoáy sâu vào các khái niệm yếu của môn '{target_course}'."
                )
            else:
                prompt = (
                    "Dùng skill uet-study-compiler đọc file data/weak-topics.json "
                    "trong dự án uet-cs-study-hub và biên soạn đề luyện tập chuẩn UET (thang 10.0) "
                    "tập trung ôn các khái niệm đang yếu trong Sổ lỗi sai của mình."
                )
            self._send_json(
                HTTPStatus.OK,
                {
                    "data": payload,
                    "filePath": str(self.server.store.weak_topics_path),
                    "prompt": prompt,
                },
            )
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Route not found"})

    def do_PATCH(self) -> None:
        path = unquote(urlparse(self.path).path)
        body, err = self._read_json_body()
        if err is not None or body is None:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": err or "Invalid request"})
            return

        segments = [s for s in path.strip("/").split("/") if s]
        if len(segments) == 3 and segments[:2] == ["api", "mistakes"]:
            try:
                mistake_id = int(segments[2])
            except ValueError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid mistake id"})
                return
            try:
                updated = self.server.store.update_mistake(
                    mistake_id=mistake_id,
                    status=body.get("status"),
                    note=body.get("note"),
                )
            except ValueError as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return
            if updated is None:
                self._send_json(HTTPStatus.NOT_FOUND, {"error": "Mistake not found"})
                return
            self._send_json(HTTPStatus.OK, {"mistake": updated})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Route not found"})


def create_server(
    host: str,
    port: int,
    static_dir: Path,
    courses_root: Path,
    db_path: Path,
    weak_topics_path: Path,
) -> StudyHubHTTPServer:
    loader = ContentLoader(courses_root)
    store = StudyStore(db_path, weak_topics_path)
    return StudyHubHTTPServer((host, port), loader=loader, store=store, static_dir=static_dir)
