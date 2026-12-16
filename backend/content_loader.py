from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from backend.validator import validate_course_dir


def _read_json_safe(path: Path) -> tuple[dict[str, Any] | None, str | None]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        return None, str(exc)
    if not isinstance(data, dict):
        return None, "Top-level JSON must be an object"
    return data, None


class ContentLoader:
    def __init__(self, courses_root: Path) -> None:
        self.courses_root = Path(courses_root)

    def _iter_course_dirs(self) -> list[Path]:
        if not self.courses_root.is_dir():
            return []
        return [
            p
            for p in sorted(self.courses_root.iterdir())
            if p.is_dir() and not p.name.startswith(".")
        ]

    def _find_course_dir(self, course_id: str) -> tuple[Path | None, dict[str, Any] | None]:
        for cdir in self._iter_course_dirs():
            cfile = cdir / "course.json"
            if not cfile.is_file():
                continue
            data, err = _read_json_safe(cfile)
            if err is None and data is not None and data.get("id") == course_id:
                return cdir, data
        return None, None

    def _load_lessons(self, course_dir: Path, lesson_order: list[str]) -> list[dict[str, Any]]:
        lessons_dir = course_dir / "lessons"
        by_id: dict[str, dict[str, Any]] = {}
        if lessons_dir.is_dir():
            for lfile in sorted(lessons_dir.glob("*.json")):
                data, err = _read_json_safe(lfile)
                if err is None and data is not None and isinstance(data.get("id"), str):
                    by_id[data["id"]] = data

        ordered: list[dict[str, Any]] = []
        seen: set[str] = set()
        for lid in lesson_order:
            if lid in by_id and lid not in seen:
                ordered.append(by_id[lid])
                seen.add(lid)
        for lid in sorted(by_id):
            if lid not in seen:
                ordered.append(by_id[lid])
                seen.add(lid)
        return ordered

    def _load_exams(self, course_dir: Path) -> list[dict[str, Any]]:
        exams_dir = course_dir / "exams"
        exams: list[dict[str, Any]] = []
        if exams_dir.is_dir():
            for efile in sorted(exams_dir.glob("*.json")):
                data, err = _read_json_safe(efile)
                if err is None and data is not None and isinstance(data.get("id"), str):
                    exams.append(data)
        return exams

    def list_courses(self) -> dict[str, Any]:
        courses: list[dict[str, Any]] = []
        warnings: list[dict[str, str]] = []

        for cdir in self._iter_course_dirs():
            dir_warnings = validate_course_dir(cdir)
            for w in dir_warnings:
                warnings.append({"courseDir": cdir.name, **w})

            cfile = cdir / "course.json"
            if not cfile.is_file():
                continue
            course, err = _read_json_safe(cfile)
            if err is not None or course is None or not isinstance(course.get("id"), str):
                continue

            lessons = self._load_lessons(cdir, course.get("lessonOrder") or [])
            exams = self._load_exams(cdir)
            total_sections = sum(len(l.get("sections") or []) for l in lessons)
            courses.append(
                {
                    "id": course["id"],
                    "code": course.get("code", ""),
                    "title": course.get("title", ""),
                    "credits": course.get("credits", 0),
                    "semester": course.get("semester", ""),
                    "description": course.get("description", ""),
                    "sourcePdfs": course.get("sourcePdfs") or [],
                    "lessonCount": len(lessons),
                    "sectionCount": total_sections,
                    "examCount": len(exams),
                    "firstLessonId": lessons[0]["id"] if lessons else None,
                    "warningCount": len(dir_warnings),
                }
            )

        return {"courses": courses, "warnings": warnings}

    def get_course(self, course_id: str) -> dict[str, Any] | None:
        cdir, course = self._find_course_dir(course_id)
        if cdir is None or course is None:
            return None

        warnings = validate_course_dir(cdir)
        lessons = self._load_lessons(cdir, course.get("lessonOrder") or [])
        exams = self._load_exams(cdir)

        lesson_summaries = [
            {
                "id": l["id"],
                "title": l.get("title", ""),
                "summary": l.get("summary", ""),
                "estimatedMinutes": l.get("estimatedMinutes", 0),
                "sectionCount": len(l.get("sections") or []),
                "sections": [
                    {"id": s.get("id", ""), "title": s.get("title", "")}
                    for s in (l.get("sections") or [])
                    if isinstance(s, dict)
                ],
            }
            for l in lessons
        ]
        exam_summaries = [
            {
                "id": e["id"],
                "title": e.get("title", ""),
                "durationMinutes": e.get("durationMinutes", 90),
                "examStyle": e.get("examStyle", "closed_book"),
                "totalPoints": e.get("totalPoints", 10.0),
                "description": e.get("description", ""),
                "questionCount": len(e.get("questions") or []),
                "difficultyBreakdown": self._difficulty_counts(e.get("questions") or []),
            }
            for e in exams
        ]

        return {
            **course,
            "lessons": lesson_summaries,
            "exams": exam_summaries,
            "warnings": warnings,
        }

    def get_lesson(self, course_id: str, lesson_id: str) -> dict[str, Any] | None:
        cdir, course = self._find_course_dir(course_id)
        if cdir is None or course is None:
            return None
        for lesson in self._load_lessons(cdir, course.get("lessonOrder") or []):
            if lesson.get("id") == lesson_id:
                return lesson
        return None

    def get_exam(self, course_id: str, exam_id: str) -> dict[str, Any] | None:
        cdir, _ = self._find_course_dir(course_id)
        if cdir is None:
            return None
        for exam in self._load_exams(cdir):
            if exam.get("id") == exam_id:
                return exam
        return None

    def resolve_asset_path(self, course_id: str, relative_path: str) -> Path | None:
        cdir, _ = self._find_course_dir(course_id)
        if cdir is None or not relative_path:
            return None
        if ".." in Path(relative_path).parts:
            return None
        assets_root = (cdir / "assets").resolve()
        candidate = (assets_root / relative_path).resolve()
        if not candidate.is_relative_to(assets_root) or not candidate.is_file():
            return None
        return candidate

    @staticmethod
    def _difficulty_counts(questions: list[dict[str, Any]]) -> dict[str, int]:
        counts = {"foundation": 0, "application": 0, "advanced": 0}
        for q in questions:
            diff = q.get("difficulty")
            if diff in counts:
                counts[diff] += 1
        return counts
