import unittest
from backend.grading import grade_exam_submission, score_to_vnu_grade


class TestGrading(unittest.TestCase):
    def test_vnu_grade_boundaries(self):
        cases = [
            (10.0, "A+", 4.0),
            (9.0, "A+", 4.0),
            (8.94, "A", 3.7),
            (8.5, "A", 3.7),
            (8.0, "B+", 3.5),
            (7.0, "B", 3.0),
            (6.5, "C+", 2.5),
            (5.5, "C", 2.0),
            (5.0, "D+", 1.5),
            (4.0, "D", 1.0),
            (3.99, "F", 0.0),
            (0.0, "F", 0.0),
        ]
        for raw, letter, gpa4 in cases:
            with self.subTest(raw=raw):
                res = score_to_vnu_grade(raw)
                self.assertEqual(res["letter"], letter)
                self.assertAlmostEqual(res["gpa4"], gpa4)

    def test_vnu_grade_clamps_and_rounds_floating_point_noise(self):
        self.assertEqual(score_to_vnu_grade(8.9999999)["letter"], "A+")
        self.assertEqual(score_to_vnu_grade(10.5)["score10"], 10.0)
        self.assertEqual(score_to_vnu_grade(-1.0)["score10"], 0.0)

    def test_vnu_grade_handles_nan_inf_and_half_up_rounding(self):
        self.assertEqual(score_to_vnu_grade(float("nan"))["score10"], 0.0)
        self.assertEqual(score_to_vnu_grade(float("nan"))["letter"], "F")
        self.assertEqual(score_to_vnu_grade(float("inf"))["score10"], 0.0)
        # Half-up rounding matches JS Math.round(x * 100) / 100
        res = score_to_vnu_grade(8.995)
        self.assertEqual(res["score10"], 9.0)
        self.assertEqual(res["letter"], "A+")

    def test_grade_exam_submission_mcq_and_essay_rubric(self):
        exam = {
            "id": "ex-1",
            "courseId": "int2210-dsa",
            "totalPoints": 10.0,
            "questions": [
                {
                    "id": "q1",
                    "number": 1,
                    "type": "mcq",
                    "points": 2.0,
                    "conceptTags": ["big-o"],
                    "relatedLessonId": "l1",
                    "relatedSectionId": "s1",
                    "correctOptionId": "b",
                    "rubric": [{"id": "r1", "criterion": "Chọn đúng B", "points": 2.0}],
                },
                {
                    "id": "q2",
                    "number": 2,
                    "type": "mcq",
                    "points": 2.0,
                    "conceptTags": ["stack"],
                    "relatedLessonId": "l1",
                    "relatedSectionId": "s2",
                    "correctOptionId": "a",
                    "rubric": [{"id": "r2", "criterion": "Chọn đúng A", "points": 2.0}],
                },
                {
                    "id": "q3",
                    "number": 3,
                    "type": "essay",
                    "points": 6.0,
                    "conceptTags": ["bst", "recursion"],
                    "relatedLessonId": "l2",
                    "relatedSectionId": "s1",
                    "rubric": [
                        {"id": "r3a", "criterion": "Base case", "points": 2.0},
                        {"id": "r3b", "criterion": "Recursive step", "points": 2.5},
                        {"id": "r3c", "criterion": "Complexity", "points": 1.5},
                    ],
                },
            ],
        }
        result = grade_exam_submission(
            exam=exam,
            answers={"q1": "b", "q2": "c", "q3": "void insert(...)"},
            checked_rubric_ids={"q3": ["r3a", "r3b", "unknown-id"]},
        )
        self.assertAlmostEqual(result["earnedPoints"], 6.5)
        self.assertAlmostEqual(result["score10"], 6.5)
        self.assertEqual(result["letter"], "C+")
        self.assertAlmostEqual(result["gpa4"], 2.5)
        mistake_qids = [m["questionId"] for m in result["suggestedMistakes"]]
        self.assertEqual(mistake_qids, ["q2", "q3"])


if __name__ == "__main__":
    unittest.main()
