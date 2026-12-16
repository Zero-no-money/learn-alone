from __future__ import annotations

from typing import Any

EPSILON = 1e-6

VNU_GRADE_SCALE: tuple[tuple[float, str, float], ...] = (
    (9.0, "A+", 4.0),
    (8.5, "A", 3.7),
    (8.0, "B+", 3.5),
    (7.0, "B", 3.0),
    (6.5, "C+", 2.5),
    (5.5, "C", 2.0),
    (5.0, "D+", 1.5),
    (4.0, "D", 1.0),
    (0.0, "F", 0.0),
)


def score_to_vnu_grade(score_10: float) -> dict[str, Any]:
    clamped = max(0.0, min(10.0, float(score_10)))
    rounded = round(clamped, 2)
    for threshold, letter, gpa4 in VNU_GRADE_SCALE:
        if rounded + EPSILON >= threshold:
            return {"score10": rounded, "letter": letter, "gpa4": gpa4}
    return {"score10": rounded, "letter": "F", "gpa4": 0.0}


def grade_exam_submission(
    exam: dict[str, Any],
    answers: dict[str, Any],
    checked_rubric_ids: dict[str, list[str]],
) -> dict[str, Any]:
    questions = exam.get("questions", [])
    total_points = float(exam.get("totalPoints", 10.0))
    earned_total = 0.0
    question_results: list[dict[str, Any]] = []
    suggested_mistakes: list[dict[str, Any]] = []

    for q in questions:
        qid = q["id"]
        qtype = q["type"]
        max_points = float(q["points"])
        rubric = q.get("rubric", [])
        user_answer = answers.get(qid)
        checked_set = set(checked_rubric_ids.get(qid, []) or [])

        if qtype == "mcq":
            is_correct = user_answer is not None and user_answer == q.get("correctOptionId")
            earned = max_points if is_correct else 0.0
            applied_rubric = [r["id"] for r in rubric] if is_correct else []
        else:
            valid_ids = {r["id"] for r in rubric}
            applied_rubric = [rid for rid in checked_set if rid in valid_ids]
            raw_earned = sum(float(r["points"]) for r in rubric if r["id"] in checked_set)
            earned = round(min(max_points, max(0.0, raw_earned)), 4)
            is_correct = earned >= max_points - EPSILON

        earned_total += earned
        q_result = {
            "questionId": qid,
            "number": q.get("number"),
            "type": qtype,
            "earnedPoints": round(earned, 2),
            "maxPoints": round(max_points, 2),
            "isFullCredit": is_correct,
            "checkedRubricIds": applied_rubric,
            "userAnswer": user_answer,
        }
        question_results.append(q_result)

        if not is_correct:
            suggested_mistakes.append(
                {
                    "questionId": qid,
                    "number": q.get("number"),
                    "earnedPoints": round(earned, 2),
                    "maxPoints": round(max_points, 2),
                    "conceptTags": list(q.get("conceptTags", [])),
                    "relatedLessonId": q.get("relatedLessonId"),
                    "relatedSectionId": q.get("relatedSectionId"),
                }
            )

    earned_rounded = round(min(total_points, earned_total), 2)
    raw_score10 = (earned_rounded / total_points) * 10.0 if total_points > 0 else 0.0
    vnu = score_to_vnu_grade(raw_score10)

    return {
        "earnedPoints": earned_rounded,
        "totalPoints": round(total_points, 2),
        "score10": vnu["score10"],
        "letter": vnu["letter"],
        "gpa4": vnu["gpa4"],
        "questionResults": question_results,
        "suggestedMistakes": suggested_mistakes,
    }
