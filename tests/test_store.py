import json
import tempfile
import unittest
from pathlib import Path

from backend.store import StudyStore


def _sample_exam() -> dict:
    return {
        "id": "ex-1",
        "courseId": "int2210-dsa",
        "title": "Đề cuối kỳ mẫu",
        "totalPoints": 10.0,
        "questions": [
            {
                "id": "q1",
                "number": 1,
                "type": "mcq",
                "points": 4.0,
                "conceptTags": ["big-o"],
                "relatedLessonId": "l1",
                "relatedSectionId": "s1",
                "promptMarkdown": "Độ phức tạp Merge Sort?",
                "correctOptionId": "a",
                "solutionMarkdown": "$O(n \\log n)$",
                "rubric": [{"id": "r1", "criterion": "Đúng A", "points": 4.0}],
            },
            {
                "id": "q2",
                "number": 2,
                "type": "essay",
                "points": 6.0,
                "conceptTags": ["bst", "recursion"],
                "relatedLessonId": "l2",
                "relatedSectionId": "s1",
                "promptMarkdown": "Viết hàm chèn BST",
                "solutionMarkdown": "Đệ quy so sánh key",
                "rubric": [
                    {"id": "r2a", "criterion": "Base case", "points": 2.0},
                    {"id": "r2b", "criterion": "Recursive insert", "points": 4.0},
                ],
            },
        ],
    }


class TestStore(unittest.TestCase):
    def test_progress_and_active_recall_auto_upsert_and_deduplicate_mistake(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = StudyStore(Path(tmp) / "study.db", Path(tmp) / "weak-topics.json")
            store.set_section_progress("int2210-dsa", "l1", "s1", True)
            prog = store.get_course_progress("int2210-dsa")
            self.assertIn("l1::s1", prog["completedSections"])

            store.record_active_recall(
                course_id="int2210-dsa",
                lesson_id="l1",
                section_id="s1",
                recall_id="ar1",
                status="needs_review",
                question_text="Big-O là gì?",
                answer_markdown="Cận trên tiệm cận",
                concept_tags=["big-o"],
                note="Hay nhầm với Theta",
            )
            store.record_active_recall(
                course_id="int2210-dsa",
                lesson_id="l1",
                section_id="s1",
                recall_id="ar1",
                status="needs_review",
                question_text="Big-O là gì?",
                answer_markdown="Cận trên tiệm cận",
                concept_tags=["big-o"],
                note="Cần xem lại định nghĩa hình thức",
            )

            mistakes = store.list_mistakes(course_id="int2210-dsa")
            self.assertEqual(len(mistakes), 1)
            self.assertEqual(mistakes[0]["note"], "Cần xem lại định nghĩa hình thức")
            self.assertEqual(mistakes[0]["status"], "needs_review")

            store.record_active_recall(
                course_id="int2210-dsa",
                lesson_id="l1",
                section_id="s1",
                recall_id="ar1",
                status="understood",
                question_text="Big-O là gì?",
                answer_markdown="Cận trên tiệm cận",
                concept_tags=["big-o"],
            )
            mistakes_after = store.list_mistakes(course_id="int2210-dsa")
            self.assertEqual(len(mistakes_after), 1)
            self.assertEqual(mistakes_after[0]["status"], "mastered")

    def test_exam_draft_autosave_and_submit_clears_draft_and_records_mistakes(self):
        with tempfile.TemporaryDirectory() as tmp:
            weak_path = Path(tmp) / "weak-topics.json"
            store = StudyStore(Path(tmp) / "study.db", weak_path)
            exam = _sample_exam()

            store.save_exam_draft("int2210-dsa", "ex-1", {"q1": "b"}, ["q2"], 1800)
            draft = store.get_exam_draft("int2210-dsa", "ex-1")
            self.assertIsNotNone(draft)
            self.assertEqual(draft["answers"], {"q1": "b"})
            self.assertEqual(draft["flagged"], ["q2"])
            self.assertEqual(draft["remainingSeconds"], 1800)

            attempt = store.submit_exam_attempt(
                exam=exam,
                answers={"q1": "b", "q2": "if (!root) return new Node(x);"},
                checked_rubric_ids={"q2": ["r2a"]},
                duration_used_seconds=1200,
                save_mistakes=True,
                mistake_notes={"q1": "Nhầm với Quicksort worst-case"},
            )
            self.assertAlmostEqual(attempt["score10"], 2.0)
            self.assertEqual(attempt["letter"], "F")
            self.assertIsNone(store.get_exam_draft("int2210-dsa", "ex-1"))

            # Re-submitting same mistakes must deduplicate
            store.submit_exam_attempt(
                exam=exam,
                answers={"q1": "b", "q2": "partial"},
                checked_rubric_ids={"q2": ["r2a"]},
                duration_used_seconds=900,
                save_mistakes=True,
            )
            mistakes = store.list_mistakes(course_id="int2210-dsa", source_type="exam")
            self.assertEqual(len(mistakes), 2)

            weak_data = json.loads(weak_path.read_text(encoding="utf-8"))
            course_weak = weak_data["courses"]["int2210-dsa"]
            self.assertIn("big-o", course_weak["conceptCounts"])
            self.assertIn("bst", course_weak["conceptCounts"])

    def test_state_survives_orphan_lesson_and_mistake_filters(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = StudyStore(Path(tmp) / "study.db", Path(tmp) / "weak-topics.json")
            m = store.upsert_mistake(
                course_id="int2210-dsa",
                source_type="exam",
                source_ref_id="old-ex::q9",
                title="Câu cũ",
                prompt_markdown="Đề bài cũ",
                solution_markdown="Lời giải cũ",
                concept_tags=["heap"],
                lesson_id="deleted-lesson",
                section_id="deleted-sec",
                note="Cần ôn",
            )
            filtered = store.list_mistakes(
                course_id="int2210-dsa", status="needs_review", concept_tag="heap"
            )
            self.assertEqual(len(filtered), 1)
            self.assertEqual(filtered[0]["id"], m["id"])
            self.assertEqual(filtered[0]["lessonId"], "deleted-lesson")

    def test_update_mistake_status_and_note_refreshes_weak_topics(self):
        with tempfile.TemporaryDirectory() as tmp:
            weak_path = Path(tmp) / "weak-topics.json"
            store = StudyStore(Path(tmp) / "study.db", weak_path)
            m = store.upsert_mistake(
                course_id="int2210-dsa",
                source_type="active_recall",
                source_ref_id="l1::s1::ar1",
                title="Big-O",
                prompt_markdown="Q",
                solution_markdown="A",
                concept_tags=["big-o"],
                lesson_id="l1",
                section_id="s1",
            )
            updated = store.update_mistake(m["id"], status="mastered", note="Đã vững")
            self.assertEqual(updated["status"], "mastered")
            self.assertEqual(updated["note"], "Đã vững")

            weak_data = json.loads(weak_path.read_text(encoding="utf-8"))
            self.assertEqual(weak_data["courses"], {})

    def test_concurrent_export_weak_topics_is_thread_safe(self):
        import threading

        with tempfile.TemporaryDirectory() as tmp:
            weak_path = Path(tmp) / "weak-topics.json"
            store = StudyStore(Path(tmp) / "study.db", weak_path)
            errors = []

            def worker(idx: int):
                try:
                    for j in range(5):
                        store.upsert_mistake(
                            course_id="int2210-dsa",
                            source_type="exam",
                            source_ref_id=f"ex::{idx}-{j}",
                            title=f"Q {idx}-{j}",
                            prompt_markdown="P",
                            solution_markdown="S",
                            concept_tags=["big-o"],
                            lesson_id="l1",
                            section_id="s1",
                        )
                except Exception as exc:  # pragma: no cover
                    errors.append(exc)

            threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
            for t in threads:
                t.start()
            for t in threads:
                t.join()

            self.assertEqual(errors, [])
            weak_data = json.loads(weak_path.read_text(encoding="utf-8"))
            self.assertEqual(weak_data["courses"]["int2210-dsa"]["openMistakesCount"], 20)


if __name__ == "__main__":
    unittest.main()
