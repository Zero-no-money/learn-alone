from __future__ import annotations

from contextlib import contextmanager
import json
import os
import sqlite3
import tempfile
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from backend.grading import grade_exam_submission

VALID_MISTAKE_STATUSES = {"needs_review", "reviewing", "mastered"}
VALID_RECALL_STATUSES = {"understood", "needs_review"}


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class StudyStore:
    def __init__(self, db_path: Path, weak_topics_path: Path) -> None:
        self.db_path = Path(db_path)
        self.weak_topics_path = Path(weak_topics_path)
        self._export_lock = threading.Lock()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.weak_topics_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        try:
            with conn:
                yield conn
        finally:
            conn.close()

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS section_progress (
                    course_id TEXT NOT NULL,
                    lesson_id TEXT NOT NULL,
                    section_id TEXT NOT NULL,
                    completed INTEGER NOT NULL DEFAULT 1,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (course_id, lesson_id, section_id)
                );

                CREATE TABLE IF NOT EXISTS active_recall_state (
                    course_id TEXT NOT NULL,
                    lesson_id TEXT NOT NULL,
                    section_id TEXT NOT NULL,
                    recall_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (course_id, lesson_id, section_id, recall_id)
                );

                CREATE TABLE IF NOT EXISTS exam_drafts (
                    course_id TEXT NOT NULL,
                    exam_id TEXT NOT NULL,
                    answers_json TEXT NOT NULL,
                    flagged_json TEXT NOT NULL,
                    remaining_seconds INTEGER,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (course_id, exam_id)
                );

                CREATE TABLE IF NOT EXISTS exam_attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    course_id TEXT NOT NULL,
                    exam_id TEXT NOT NULL,
                    exam_title TEXT NOT NULL,
                    earned_points REAL NOT NULL,
                    total_points REAL NOT NULL,
                    score10 REAL NOT NULL,
                    letter TEXT NOT NULL,
                    gpa4 REAL NOT NULL,
                    duration_used_seconds INTEGER NOT NULL,
                    answers_json TEXT NOT NULL,
                    checked_rubric_json TEXT NOT NULL,
                    question_results_json TEXT NOT NULL,
                    submitted_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS mistakes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    course_id TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    source_ref_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    prompt_markdown TEXT NOT NULL,
                    solution_markdown TEXT NOT NULL,
                    concept_tags_json TEXT NOT NULL,
                    lesson_id TEXT,
                    section_id TEXT,
                    note TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'needs_review',
                    updated_at TEXT NOT NULL,
                    UNIQUE (course_id, source_type, source_ref_id)
                );
                """
            )

    def _upsert_mistake_on_conn(
        self,
        conn: sqlite3.Connection,
        course_id: str,
        source_type: str,
        source_ref_id: str,
        title: str,
        prompt_markdown: str,
        solution_markdown: str,
        concept_tags: list[str],
        lesson_id: str | None,
        section_id: str | None,
        note: str,
        status: str,
        now: str,
    ) -> sqlite3.Row:
        existing = conn.execute(
            """
            SELECT id, note FROM mistakes
            WHERE course_id = ? AND source_type = ? AND source_ref_id = ?
            """,
            (course_id, source_type, source_ref_id),
        ).fetchone()
        effective_note = note if note else (existing["note"] if existing else "")
        conn.execute(
            """
            INSERT INTO mistakes (
                course_id, source_type, source_ref_id, title,
                prompt_markdown, solution_markdown, concept_tags_json,
                lesson_id, section_id, note, status, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(course_id, source_type, source_ref_id)
            DO UPDATE SET
                title = excluded.title,
                prompt_markdown = excluded.prompt_markdown,
                solution_markdown = excluded.solution_markdown,
                concept_tags_json = excluded.concept_tags_json,
                lesson_id = excluded.lesson_id,
                section_id = excluded.section_id,
                note = excluded.note,
                status = excluded.status,
                updated_at = excluded.updated_at
            """,
            (
                course_id,
                source_type,
                source_ref_id,
                title,
                prompt_markdown,
                solution_markdown,
                json.dumps(concept_tags, ensure_ascii=False),
                lesson_id,
                section_id,
                effective_note,
                status,
                now,
            ),
        )
        return conn.execute(
            """
            SELECT * FROM mistakes
            WHERE course_id = ? AND source_type = ? AND source_ref_id = ?
            """,
            (course_id, source_type, source_ref_id),
        ).fetchone()

    def set_section_progress(
        self, course_id: str, lesson_id: str, section_id: str, completed: bool
    ) -> dict[str, Any]:
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO section_progress (course_id, lesson_id, section_id, completed, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(course_id, lesson_id, section_id)
                DO UPDATE SET completed = excluded.completed, updated_at = excluded.updated_at
                """,
                (course_id, lesson_id, section_id, 1 if completed else 0, now),
            )
        return {
            "courseId": course_id,
            "lessonId": lesson_id,
            "sectionId": section_id,
            "completed": completed,
            "updatedAt": now,
        }

    def get_course_progress(self, course_id: str) -> dict[str, Any]:
        with self._connect() as conn:
            sec_rows = conn.execute(
                """
                SELECT lesson_id, section_id FROM section_progress
                WHERE course_id = ? AND completed = 1
                """,
                (course_id,),
            ).fetchall()
            completed_sections = [f"{r['lesson_id']}::{r['section_id']}" for r in sec_rows]

            recall_rows = conn.execute(
                """
                SELECT lesson_id, section_id, recall_id, status FROM active_recall_state
                WHERE course_id = ?
                """,
                (course_id,),
            ).fetchall()
            recall_states = {
                f"{r['lesson_id']}::{r['section_id']}::{r['recall_id']}": r["status"]
                for r in recall_rows
            }

            latest_row = conn.execute(
                """
                SELECT id, exam_id, exam_title, score10, letter, gpa4, submitted_at
                FROM exam_attempts WHERE course_id = ?
                ORDER BY id DESC LIMIT 1
                """,
                (course_id,),
            ).fetchone()
            best_row = conn.execute(
                """
                SELECT id, exam_id, exam_title, score10, letter, gpa4, submitted_at
                FROM exam_attempts WHERE course_id = ?
                ORDER BY score10 DESC, id DESC LIMIT 1
                """,
                (course_id,),
            ).fetchone()

            open_mistakes = conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM mistakes
                WHERE course_id = ? AND status != 'mastered'
                """,
                (course_id,),
            ).fetchone()["cnt"]

        def _fmt_attempt(row: sqlite3.Row | None) -> dict[str, Any] | None:
            if row is None:
                return None
            return {
                "id": row["id"],
                "examId": row["exam_id"],
                "examTitle": row["exam_title"],
                "score10": row["score10"],
                "letter": row["letter"],
                "gpa4": row["gpa4"],
                "submittedAt": row["submitted_at"],
            }

        return {
            "completedSections": completed_sections,
            "activeRecallStates": recall_states,
            "latestAttempt": _fmt_attempt(latest_row),
            "bestAttempt": _fmt_attempt(best_row),
            "openMistakesCount": open_mistakes,
        }

    def record_active_recall(
        self,
        course_id: str,
        lesson_id: str,
        section_id: str,
        recall_id: str,
        status: str,
        question_text: str,
        answer_markdown: str,
        concept_tags: list[str],
        note: str = "",
    ) -> dict[str, Any]:
        if status not in VALID_RECALL_STATUSES:
            raise ValueError(f"Invalid Active Recall status: {status}")
        now = _utc_now()
        ref_id = f"{lesson_id}::{section_id}::{recall_id}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO active_recall_state (course_id, lesson_id, section_id, recall_id, status, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(course_id, lesson_id, section_id, recall_id)
                DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
                """,
                (course_id, lesson_id, section_id, recall_id, status, now),
            )
            if status == "needs_review":
                self._upsert_mistake_on_conn(
                    conn=conn,
                    course_id=course_id,
                    source_type="active_recall",
                    source_ref_id=ref_id,
                    title=question_text[:120],
                    prompt_markdown=question_text,
                    solution_markdown=answer_markdown,
                    concept_tags=concept_tags,
                    lesson_id=lesson_id,
                    section_id=section_id,
                    note=note,
                    status="needs_review",
                    now=now,
                )
            else:
                conn.execute(
                    """
                    UPDATE mistakes SET status = 'mastered', updated_at = ?
                    WHERE course_id = ? AND source_type = 'active_recall' AND source_ref_id = ?
                    """,
                    (now, course_id, ref_id),
                )

        self.export_weak_topics()
        return {
            "courseId": course_id,
            "lessonId": lesson_id,
            "sectionId": section_id,
            "recallId": recall_id,
            "status": status,
            "updatedAt": now,
        }

    def save_exam_draft(
        self,
        course_id: str,
        exam_id: str,
        answers: dict[str, Any],
        flagged: list[str],
        remaining_seconds: int | None,
    ) -> dict[str, Any]:
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO exam_drafts (course_id, exam_id, answers_json, flagged_json, remaining_seconds, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(course_id, exam_id)
                DO UPDATE SET
                    answers_json = excluded.answers_json,
                    flagged_json = excluded.flagged_json,
                    remaining_seconds = excluded.remaining_seconds,
                    updated_at = excluded.updated_at
                """,
                (
                    course_id,
                    exam_id,
                    json.dumps(answers, ensure_ascii=False),
                    json.dumps(flagged, ensure_ascii=False),
                    remaining_seconds,
                    now,
                ),
            )
        return {
            "courseId": course_id,
            "examId": exam_id,
            "answers": answers,
            "flagged": flagged,
            "remainingSeconds": remaining_seconds,
            "updatedAt": now,
        }

    def get_exam_draft(self, course_id: str, exam_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT answers_json, flagged_json, remaining_seconds, updated_at
                FROM exam_drafts WHERE course_id = ? AND exam_id = ?
                """,
                (course_id, exam_id),
            ).fetchone()
        if row is None:
            return None
        return {
            "courseId": course_id,
            "examId": exam_id,
            "answers": json.loads(row["answers_json"]),
            "flagged": json.loads(row["flagged_json"]),
            "remainingSeconds": row["remaining_seconds"],
            "updatedAt": row["updated_at"],
        }

    def submit_exam_attempt(
        self,
        exam: dict[str, Any],
        answers: dict[str, Any],
        checked_rubric_ids: dict[str, list[str]],
        duration_used_seconds: int,
        save_mistakes: bool = True,
        mistake_notes: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        graded = grade_exam_submission(exam, answers, checked_rubric_ids)
        now = _utc_now()
        course_id = exam["courseId"]
        exam_id = exam["id"]
        exam_title = exam.get("title", exam_id)
        notes_map = mistake_notes or {}

        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO exam_attempts (
                    course_id, exam_id, exam_title,
                    earned_points, total_points, score10, letter, gpa4,
                    duration_used_seconds, answers_json, checked_rubric_json,
                    question_results_json, submitted_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    course_id,
                    exam_id,
                    exam_title,
                    graded["earnedPoints"],
                    graded["totalPoints"],
                    graded["score10"],
                    graded["letter"],
                    graded["gpa4"],
                    int(duration_used_seconds),
                    json.dumps(answers, ensure_ascii=False),
                    json.dumps(checked_rubric_ids, ensure_ascii=False),
                    json.dumps(graded["questionResults"], ensure_ascii=False),
                    now,
                ),
            )
            attempt_id = cur.lastrowid
            conn.execute(
                "DELETE FROM exam_drafts WHERE course_id = ? AND exam_id = ?",
                (course_id, exam_id),
            )

            if save_mistakes and graded["suggestedMistakes"]:
                q_by_id = {
                    q["id"]: q
                    for q in (exam.get("questions") or [])
                    if isinstance(q, dict) and isinstance(q.get("id"), str)
                }
                for item in graded["suggestedMistakes"]:
                    qid = item["questionId"]
                    q = q_by_id.get(qid, {})
                    title = f"{exam_title} — Câu {q.get('number', qid)}"
                    self._upsert_mistake_on_conn(
                        conn=conn,
                        course_id=course_id,
                        source_type="exam",
                        source_ref_id=f"{exam_id}::{qid}",
                        title=title,
                        prompt_markdown=str(q.get("promptMarkdown", "")),
                        solution_markdown=str(q.get("solutionMarkdown", "")),
                        concept_tags=list(item.get("conceptTags", [])),
                        lesson_id=item.get("relatedLessonId"),
                        section_id=item.get("relatedSectionId"),
                        note=str(notes_map.get(qid, "")),
                        status="needs_review",
                        now=now,
                    )

        if save_mistakes and graded["suggestedMistakes"]:
            self.export_weak_topics()

        return {
            "id": attempt_id,
            "courseId": course_id,
            "examId": exam_id,
            "examTitle": exam_title,
            "durationUsedSeconds": int(duration_used_seconds),
            "submittedAt": now,
            **graded,
        }

    def list_exam_attempts(
        self, course_id: str, exam_id: str | None = None
    ) -> list[dict[str, Any]]:
        query = (
            "SELECT * FROM exam_attempts WHERE course_id = ?"
            + (" AND exam_id = ?" if exam_id else "")
            + " ORDER BY id DESC"
        )
        params: tuple[Any, ...] = (course_id, exam_id) if exam_id else (course_id,)
        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
        return [
            {
                "id": r["id"],
                "courseId": r["course_id"],
                "examId": r["exam_id"],
                "examTitle": r["exam_title"],
                "earnedPoints": r["earned_points"],
                "totalPoints": r["total_points"],
                "score10": r["score10"],
                "letter": r["letter"],
                "gpa4": r["gpa4"],
                "durationUsedSeconds": r["duration_used_seconds"],
                "answers": json.loads(r["answers_json"]),
                "checkedRubricIds": json.loads(r["checked_rubric_json"]),
                "questionResults": json.loads(r["question_results_json"]),
                "submittedAt": r["submitted_at"],
            }
            for r in rows
        ]

    def upsert_mistake(
        self,
        course_id: str,
        source_type: str,
        source_ref_id: str,
        title: str,
        prompt_markdown: str,
        solution_markdown: str,
        concept_tags: list[str],
        lesson_id: str | None,
        section_id: str | None,
        note: str = "",
        status: str = "needs_review",
    ) -> dict[str, Any]:
        if status not in VALID_MISTAKE_STATUSES:
            raise ValueError(f"Invalid mistake status: {status}")
        now = _utc_now()
        with self._connect() as conn:
            row = self._upsert_mistake_on_conn(
                conn=conn,
                course_id=course_id,
                source_type=source_type,
                source_ref_id=source_ref_id,
                title=title,
                prompt_markdown=prompt_markdown,
                solution_markdown=solution_markdown,
                concept_tags=concept_tags,
                lesson_id=lesson_id,
                section_id=section_id,
                note=note,
                status=status,
                now=now,
            )

        self.export_weak_topics()
        return self._row_to_mistake(row)

    def list_mistakes(
        self,
        course_id: str | None = None,
        status: str | None = None,
        concept_tag: str | None = None,
        source_type: str | None = None,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if course_id:
            clauses.append("course_id = ?")
            params.append(course_id)
        if status:
            clauses.append("status = ?")
            params.append(status)
        if source_type:
            clauses.append("source_type = ?")
            params.append(source_type)

        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM mistakes {where} ORDER BY updated_at DESC, id DESC",
                tuple(params),
            ).fetchall()

        items = [self._row_to_mistake(r) for r in rows]
        if concept_tag:
            items = [m for m in items if concept_tag in m["conceptTags"]]
        return items

    def update_mistake(
        self, mistake_id: int, status: str | None = None, note: str | None = None
    ) -> dict[str, Any] | None:
        if status is not None and status not in VALID_MISTAKE_STATUSES:
            raise ValueError(f"Invalid mistake status: {status}")
        now = _utc_now()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
            if row is None:
                return None
            new_status = status if status is not None else row["status"]
            new_note = note if note is not None else row["note"]
            conn.execute(
                "UPDATE mistakes SET status = ?, note = ?, updated_at = ? WHERE id = ?",
                (new_status, new_note, now, mistake_id),
            )
            updated = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()

        self.export_weak_topics()
        return self._row_to_mistake(updated)

    def export_weak_topics(self) -> dict[str, Any]:
        with self._export_lock:
            with self._connect() as conn:
                rows = conn.execute(
                    "SELECT * FROM mistakes WHERE status != 'mastered' ORDER BY updated_at DESC, id DESC"
                ).fetchall()

            courses_summary: dict[str, dict[str, Any]] = {}
            for row in rows:
                m = self._row_to_mistake(row)
                cid = m["courseId"]
                bucket = courses_summary.setdefault(
                    cid,
                    {"courseId": cid, "openMistakesCount": 0, "conceptCounts": {}, "items": []},
                )
                bucket["openMistakesCount"] += 1
                for tag in m["conceptTags"]:
                    bucket["conceptCounts"][tag] = bucket["conceptCounts"].get(tag, 0) + 1
                bucket["items"].append(
                    {
                        "id": m["id"],
                        "sourceType": m["sourceType"],
                        "title": m["title"],
                        "conceptTags": m["conceptTags"],
                        "lessonId": m["lessonId"],
                        "sectionId": m["sectionId"],
                        "note": m["note"],
                        "status": m["status"],
                    }
                )

            payload = {"generatedAt": _utc_now(), "courses": courses_summary}
            serialized = json.dumps(payload, ensure_ascii=False, indent=2)
            fd, tmp_name = tempfile.mkstemp(
                prefix="weak-topics-", suffix=".tmp", dir=str(self.weak_topics_path.parent)
            )
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    fh.write(serialized)
                os.replace(tmp_name, self.weak_topics_path)
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise
            return payload

    @staticmethod
    def _row_to_mistake(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "courseId": row["course_id"],
            "sourceType": row["source_type"],
            "sourceRefId": row["source_ref_id"],
            "title": row["title"],
            "promptMarkdown": row["prompt_markdown"],
            "solutionMarkdown": row["solution_markdown"],
            "conceptTags": json.loads(row["concept_tags_json"]),
            "lessonId": row["lesson_id"],
            "sectionId": row["section_id"],
            "note": row["note"],
            "status": row["status"],
            "updatedAt": row["updated_at"],
        }
