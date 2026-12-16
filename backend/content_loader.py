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


def _safe_list(val: Any) -> list[Any]:
    return val if isinstance(val, list) else []


def _safe_str(val: Any, default: str = "") -> str:
    return val if isinstance(val, str) else default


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
            if err is None and data is not None and isinstance(data.get("id"), str) and data["id"] == course_id:
                return cdir, data
        return None, None

    def _load_lessons(self, course_dir: Path, lesson_order: Any) -> list[dict[str, Any]]:
        lessons_dir = course_dir / "lessons"
        by_id: dict[str, dict[str, Any]] = {}
        if lessons_dir.is_dir():
            for lfile in sorted(lessons_dir.glob("*.json")):
                data, err = _read_json_safe(lfile)
                if err is None and data is not None and isinstance(data.get("id"), str) and data["id"].strip():
                    by_id[data["id"]] = data

        ordered: list[dict[str, Any]] = []
        seen: set[str] = set()
        for lid in _safe_list(lesson_order):
            if isinstance(lid, str) and lid in by_id and lid not in seen:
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
                if err is None and data is not None and isinstance(data.get("id"), str) and data["id"].strip():
                    exams.append(data)
        return exams

    @staticmethod
    def _valid_sections(lesson: dict[str, Any]) -> list[dict[str, Any]]:
        return [
            s
            for s in _safe_list(lesson.get("sections"))
            if isinstance(s, dict) and isinstance(s.get("id"), str) and s["id"].strip()
        ]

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
            if err is not None or course is None or not isinstance(course.get("id"), str) or not course["id"].strip():
                continue

            lessons = self._load_lessons(cdir, course.get("lessonOrder"))
            exams = self._load_exams(cdir)
            section_keys: list[str] = []
            for l in lessons:
                for s in self._valid_sections(l):
                    section_keys.append(f"{l['id']}::{s['id']}")

            source_pdfs = [p for p in _safe_list(course.get("sourcePdfs")) if isinstance(p, dict)]
            credits_val = course.get("credits", 0)
            credits_safe = credits_val if isinstance(credits_val, (int, float)) and not isinstance(credits_val, bool) else 0

            courses.append(
                {
                    "id": course["id"],
                    "code": _safe_str(course.get("code")),
                    "title": _safe_str(course.get("title")),
                    "credits": credits_safe,
                    "semester": _safe_str(course.get("semester")),
                    "description": _safe_str(course.get("description")),
                    "sourcePdfs": source_pdfs,
                    "lessonCount": len(lessons),
                    "lessonIds": [l["id"] for l in lessons],
                    "sectionCount": len(section_keys),
                    "sectionKeys": section_keys,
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
        lessons = self._load_lessons(cdir, course.get("lessonOrder"))
        exams = self._load_exams(cdir)

        lesson_summaries = []
        for l in lessons:
            valid_secs = self._valid_sections(l)
            est = l.get("estimatedMinutes", 0)
            est_safe = est if isinstance(est, (int, float)) and not isinstance(est, bool) else 0
            lesson_summaries.append(
                {
                    "id": l["id"],
                    "title": _safe_str(l.get("title")),
                    "summary": _safe_str(l.get("summary")),
                    "estimatedMinutes": est_safe,
                    "sectionCount": len(valid_secs),
                    "sections": [{"id": s["id"], "title": _safe_str(s.get("title"))} for s in valid_secs],
                }
            )

        exam_summaries = []
        for e in exams:
            qs = [q for q in _safe_list(e.get("questions")) if isinstance(q, dict)]
            dur = e.get("durationMinutes", 90)
            dur_safe = dur if isinstance(dur, (int, float)) and not isinstance(dur, bool) else 90
            pts = e.get("totalPoints", 10.0)
            pts_safe = pts if isinstance(pts, (int, float)) and not isinstance(pts, bool) else 10.0
            exam_summaries.append(
                {
                    "id": e["id"],
                    "title": _safe_str(e.get("title")),
                    "durationMinutes": dur_safe,
                    "examStyle": _safe_str(e.get("examStyle"), "closed_book"),
                    "totalPoints": pts_safe,
                    "description": _safe_str(e.get("description")),
                    "questionCount": len(qs),
                    "difficultyBreakdown": self._difficulty_counts(qs),
                }
            )

        return {
            **course,
            "sourcePdfs": [p for p in _safe_list(course.get("sourcePdfs")) if isinstance(p, dict)],
            "references": [r for r in _safe_list(course.get("references")) if isinstance(r, dict)],
            "coverageMap": [c for c in _safe_list(course.get("coverageMap")) if isinstance(c, dict)],
            "lessons": lesson_summaries,
            "exams": exam_summaries,
            "warnings": warnings,
        }

    def get_lesson(self, course_id: str, lesson_id: str) -> dict[str, Any] | None:
        cdir, course = self._find_course_dir(course_id)
        if cdir is None or course is None:
            return None
        for lesson in self._load_lessons(cdir, course.get("lessonOrder")):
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
            if not isinstance(q, dict):
                continue
            diff = q.get("difficulty")
            if isinstance(diff, str) and diff in counts:
                counts[diff] += 1
        return counts
