from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
import math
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


def _round2_half_up(value: float) -> float:
    if not math.isfinite(value):
        return 0.0
    dec = Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return float(dec)


def score_to_vnu_grade(score_10: float) -> dict[str, Any]:
    try:
        numeric = float(score_10)
    except (TypeError, ValueError):
        numeric = 0.0
    if not math.isfinite(numeric):
        numeric = 0.0
    clamped = max(0.0, min(10.0, numeric))
    rounded = _round2_half_up(clamped)
    for threshold, letter, gpa4 in VNU_GRADE_SCALE:
        if rounded + EPSILON >= threshold:
            return {"score10": rounded, "letter": letter, "gpa4": gpa4}
    return {"score10": rounded, "letter": "F", "gpa4": 0.0}


def grade_exam_submission(
    exam: dict[str, Any],
    answers: dict[str, Any],
    checked_rubric_ids: dict[str, list[str]],
) -> dict[str, Any]:
    questions = exam.get("questions") if isinstance(exam.get("questions"), list) else []
    raw_total = exam.get("totalPoints", 10.0)
    total_points = float(raw_total) if isinstance(raw_total, (int, float)) and not isinstance(raw_total, bool) else 10.0
    if not math.isfinite(total_points) or total_points <= 0:
        total_points = 10.0

    earned_total = 0.0
    question_results: list[dict[str, Any]] = []
    suggested_mistakes: list[dict[str, Any]] = []

    for q in questions:
        if not isinstance(q, dict) or not isinstance(q.get("id"), str):
            continue
        qid = q["id"]
        qtype = q.get("type", "essay")
        raw_pts = q.get("points", 0.0)
        max_points = float(raw_pts) if isinstance(raw_pts, (int, float)) and not isinstance(raw_pts, bool) else 0.0
        if not math.isfinite(max_points) or max_points < 0:
            max_points = 0.0
        rubric = [r for r in (q.get("rubric") or []) if isinstance(r, dict)]
        user_answer = answers.get(qid)
        raw_checked = checked_rubric_ids.get(qid, [])
        checked_set = {x for x in raw_checked if isinstance(x, str)} if isinstance(raw_checked, list) else set()

        if qtype == "mcq":
            is_correct = user_answer is not None and user_answer == q.get("correctOptionId")
            earned = max_points if is_correct else 0.0
            applied_rubric = [r["id"] for r in rubric if isinstance(r.get("id"), str)] if is_correct else []
        else:
            valid_ids = {r["id"] for r in rubric if isinstance(r.get("id"), str)}
            applied_rubric = [rid for rid in checked_set if rid in valid_ids]
            raw_earned = sum(
                float(r["points"])
                for r in rubric
                if isinstance(r.get("id"), str)
                and r["id"] in checked_set
                and isinstance(r.get("points"), (int, float))
                and not isinstance(r.get("points"), bool)
                and math.isfinite(float(r["points"]))
            )
            earned = min(max_points, max(0.0, _round2_half_up(raw_earned)))
            is_correct = earned >= max_points - EPSILON

        earned_total += earned
        q_result = {
            "questionId": qid,
            "number": q.get("number"),
            "type": qtype,
            "earnedPoints": _round2_half_up(earned),
            "maxPoints": _round2_half_up(max_points),
            "isFullCredit": is_correct,
            "checkedRubricIds": applied_rubric,
            "userAnswer": user_answer,
        }
        question_results.append(q_result)

        if not is_correct:
            tags = q.get("conceptTags")
            suggested_mistakes.append(
                {
                    "questionId": qid,
                    "number": q.get("number"),
                    "earnedPoints": _round2_half_up(earned),
                    "maxPoints": _round2_half_up(max_points),
                    "conceptTags": [t for t in tags if isinstance(t, str)] if isinstance(tags, list) else [],
                    "relatedLessonId": q.get("relatedLessonId") if isinstance(q.get("relatedLessonId"), str) else None,
                    "relatedSectionId": q.get("relatedSectionId") if isinstance(q.get("relatedSectionId"), str) else None,
                }
            )

    earned_rounded = _round2_half_up(min(total_points, earned_total))
    raw_score10 = (earned_rounded / total_points) * 10.0 if total_points > 0 else 0.0
    vnu = score_to_vnu_grade(raw_score10)

    return {
        "earnedPoints": earned_rounded,
        "totalPoints": _round2_half_up(total_points),
        "score10": vnu["score10"],
        "letter": vnu["letter"],
        "gpa4": vnu["gpa4"],
        "questionResults": question_results,
        "suggestedMistakes": suggested_mistakes,
    }
