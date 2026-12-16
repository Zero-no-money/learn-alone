from __future__ import annotations

import json
from pathlib import Path
from typing import Any

EPSILON = 1e-6
VALID_BLOCK_SOURCES = {"slide", "university_reference"}
VALID_DIAGRAM_KINDS = {"mermaid", "image"}
VALID_EXAM_STYLES = {"closed_book", "open_book"}
VALID_QUESTION_TYPES = {"mcq", "true_false_explain", "essay"}
VALID_DIFFICULTIES = {"foundation", "application", "advanced"}


def _err(file: str, path: str, message: str) -> dict[str, str]:
    return {"file": file, "path": path, "message": message}


def _load_json(path: Path, rel_name: str, errors: list[dict[str, str]]) -> dict[str, Any] | None:
    try:
        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw)
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        errors.append(_err(rel_name, "$", f"Invalid JSON: {exc}"))
        return None
    if not isinstance(data, dict):
        errors.append(_err(rel_name, "$", "Top-level JSON must be an object"))
        return None
    return data


def _require_non_empty_str(
    obj: dict[str, Any], key: str, rel_name: str, path: str, errors: list[dict[str, str]]
) -> str | None:
    val = obj.get(key)
    if not isinstance(val, str) or not val.strip():
        errors.append(_err(rel_name, f"{path}.{key}", f"Missing or empty string field '{key}'"))
        return None
    return val.strip()


def validate_course_dir(course_dir: Path) -> list[dict[str, str]]:
    errors: list[dict[str, str]] = []
    course_file = course_dir / "course.json"
    if not course_file.is_file():
        errors.append(_err("course.json", "$", "Missing course.json"))
        return errors

    course = _load_json(course_file, "course.json", errors)
    if course is None:
        return errors

    course_id = _require_non_empty_str(course, "id", "course.json", "$", errors)
    _require_non_empty_str(course, "code", "course.json", "$", errors)
    _require_non_empty_str(course, "title", "course.json", "$", errors)
    credits = course.get("credits")
    if not isinstance(credits, (int, float)) or credits <= 0:
        errors.append(_err("course.json", "$.credits", "Field 'credits' must be a positive number"))

    for list_field in ("sourcePdfs", "references", "coverageMap", "lessonOrder"):
        if not isinstance(course.get(list_field), list):
            errors.append(_err("course.json", f"$.{list_field}", f"Field '{list_field}' must be a list"))

    ref_ids: set[str] = set()
    for idx, ref in enumerate(course.get("references") or []):
        rpath = f"$.references[{idx}]"
        if not isinstance(ref, dict):
            errors.append(_err("course.json", rpath, "Reference entry must be an object"))
            continue
        rid = _require_non_empty_str(ref, "id", "course.json", rpath, errors)
        _require_non_empty_str(ref, "title", "course.json", rpath, errors)
        if rid:
            if rid in ref_ids:
                errors.append(_err("course.json", rpath, f"Duplicate reference id '{rid}'"))
            ref_ids.add(rid)

    # Validate lessons
    lessons_dir = course_dir / "lessons"
    assets_root = (course_dir / "assets").resolve()
    lesson_sections: dict[str, set[str]] = {}
    seen_lesson_ids: set[str] = set()

    if lessons_dir.is_dir():
        for lfile in sorted(lessons_dir.glob("*.json")):
            rel = f"lessons/{lfile.name}"
            lesson = _load_json(lfile, rel, errors)
            if lesson is None:
                continue
            lid = _require_non_empty_str(lesson, "id", rel, "$", errors)
            l_course_id = _require_non_empty_str(lesson, "courseId", rel, "$", errors)
            _require_non_empty_str(lesson, "title", rel, "$", errors)
            if course_id and l_course_id and l_course_id != course_id:
                errors.append(_err(rel, "$.courseId", f"Lesson courseId '{l_course_id}' != '{course_id}'"))
            if lid:
                if lid in seen_lesson_ids:
                    errors.append(_err(rel, "$.id", f"Duplicate lesson id '{lid}'"))
                seen_lesson_ids.add(lid)
                lesson_sections.setdefault(lid, set())

            sections = lesson.get("sections")
            if not isinstance(sections, list):
                errors.append(_err(rel, "$.sections", "Field 'sections' must be a list"))
                continue

            seen_sec_ids: set[str] = set()
            seen_block_ids: set[str] = set()
            seen_recall_ids: set[str] = set()
            for s_idx, sec in enumerate(sections):
                spath = f"$.sections[{s_idx}]"
                if not isinstance(sec, dict):
                    errors.append(_err(rel, spath, "Section must be an object"))
                    continue
                sid = _require_non_empty_str(sec, "id", rel, spath, errors)
                _require_non_empty_str(sec, "title", rel, spath, errors)
                if sid:
                    if sid in seen_sec_ids:
                        errors.append(_err(rel, spath, f"Duplicate section id '{sid}'"))
                    seen_sec_ids.add(sid)
                    if lid:
                        lesson_sections[lid].add(sid)

                blocks = sec.get("blocks")
                if not isinstance(blocks, list) or len(blocks) == 0:
                    errors.append(_err(rel, f"{spath}.blocks", "Section must have a non-empty 'blocks' list"))
                else:
                    for b_idx, blk in enumerate(blocks):
                        bpath = f"{spath}.blocks[{b_idx}]"
                        if not isinstance(blk, dict):
                            errors.append(_err(rel, bpath, "Block must be an object"))
                            continue
                        bid = _require_non_empty_str(blk, "id", rel, bpath, errors)
                        if bid:
                            if bid in seen_block_ids:
                                errors.append(_err(rel, bpath, f"Duplicate block id '{bid}'"))
                            seen_block_ids.add(bid)
                        stype = blk.get("sourceType")
                        if stype not in VALID_BLOCK_SOURCES:
                            errors.append(
                                _err(rel, f"{bpath}.sourceType", f"Invalid block sourceType '{stype}'")
                            )
                        elif stype == "slide":
                            _require_non_empty_str(blk, "slidePages", rel, bpath, errors)
                        elif stype == "university_reference":
                            rlist = blk.get("referenceIds")
                            if not isinstance(rlist, list) or len(rlist) == 0:
                                errors.append(
                                    _err(
                                        rel,
                                        f"{bpath}.referenceIds",
                                        "university_reference block requires non-empty 'referenceIds'",
                                    )
                                )
                            else:
                                for rid in rlist:
                                    if rid not in ref_ids:
                                        errors.append(
                                            _err(
                                                rel,
                                                f"{bpath}.referenceIds",
                                                f"Unknown referenceId '{rid}' not declared in course.json",
                                            )
                                        )
                        _require_non_empty_str(blk, "markdown", rel, bpath, errors)

                for d_idx, diag in enumerate(sec.get("diagrams") or []):
                    dpath = f"{spath}.diagrams[{d_idx}]"
                    if not isinstance(diag, dict):
                        errors.append(_err(rel, dpath, "Diagram must be an object"))
                        continue
                    kind = diag.get("kind")
                    if kind not in VALID_DIAGRAM_KINDS:
                        errors.append(_err(rel, f"{dpath}.kind", f"Invalid diagram kind '{kind}'"))
                    elif kind == "mermaid":
                        _require_non_empty_str(diag, "code", rel, dpath, errors)
                    elif kind == "image":
                        asset_rel = _require_non_empty_str(diag, "assetPath", rel, dpath, errors)
                        if asset_rel:
                            candidate = (assets_root / asset_rel).resolve()
                            if not candidate.is_relative_to(assets_root) or not candidate.is_file():
                                errors.append(
                                    _err(
                                        rel,
                                        f"{dpath}.assetPath",
                                        f"Asset '{asset_rel}' not found under course assets/",
                                    )
                                )

                for ar_idx, ar in enumerate(sec.get("activeRecall") or []):
                    arpath = f"{spath}.activeRecall[{ar_idx}]"
                    if not isinstance(ar, dict):
                        errors.append(_err(rel, arpath, "Active recall item must be an object"))
                        continue
                    arid = _require_non_empty_str(ar, "id", rel, arpath, errors)
                    if arid:
                        if arid in seen_recall_ids:
                            errors.append(_err(rel, arpath, f"Duplicate activeRecall id '{arid}'"))
                        seen_recall_ids.add(arid)
                    _require_non_empty_str(ar, "question", rel, arpath, errors)
                    _require_non_empty_str(ar, "answerMarkdown", rel, arpath, errors)

    # Validate course.lessonOrder and course.coverageMap references
    for idx, lid in enumerate(course.get("lessonOrder") or []):
        if lid not in seen_lesson_ids:
            errors.append(
                _err("course.json", f"$.lessonOrder[{idx}]", f"Unknown lessonId '{lid}' in lessonOrder")
            )

    for idx, cov in enumerate(course.get("coverageMap") or []):
        cpath = f"$.coverageMap[{idx}]"
        if not isinstance(cov, dict):
            errors.append(_err("course.json", cpath, "coverageMap item must be an object"))
            continue
        cov_lid = cov.get("lessonId")
        cov_sid = cov.get("sectionId")
        if cov_lid not in lesson_sections:
            errors.append(_err("course.json", cpath, f"coverageMap references unknown lessonId '{cov_lid}'"))
        elif cov_sid and cov_sid not in lesson_sections[cov_lid]:
            errors.append(
                _err(
                    "course.json",
                    cpath,
                    f"coverageMap references unknown sectionId '{cov_sid}' in lesson '{cov_lid}'",
                )
            )

    # Validate exams
    exams_dir = course_dir / "exams"
    seen_exam_ids: set[str] = set()
    if exams_dir.is_dir():
        for efile in sorted(exams_dir.glob("*.json")):
            rel = f"exams/{efile.name}"
            exam = _load_json(efile, rel, errors)
            if exam is None:
                continue
            eid = _require_non_empty_str(exam, "id", rel, "$", errors)
            e_course_id = _require_non_empty_str(exam, "courseId", rel, "$", errors)
            _require_non_empty_str(exam, "title", rel, "$", errors)
            if course_id and e_course_id and e_course_id != course_id:
                errors.append(_err(rel, "$.courseId", f"Exam courseId '{e_course_id}' != '{course_id}'"))
            if eid:
                if eid in seen_exam_ids:
                    errors.append(_err(rel, "$.id", f"Duplicate exam id '{eid}'"))
                seen_exam_ids.add(eid)

            if exam.get("examStyle") not in VALID_EXAM_STYLES:
                errors.append(_err(rel, "$.examStyle", f"Invalid examStyle '{exam.get('examStyle')}'"))
            duration = exam.get("durationMinutes")
            if not isinstance(duration, (int, float)) or duration <= 0:
                errors.append(_err(rel, "$.durationMinutes", "durationMinutes must be > 0"))
            total_points = exam.get("totalPoints")
            if not isinstance(total_points, (int, float)) or total_points <= 0:
                errors.append(_err(rel, "$.totalPoints", "totalPoints must be > 0"))
                total_points = None

            questions = exam.get("questions")
            if not isinstance(questions, list) or len(questions) == 0:
                errors.append(_err(rel, "$.questions", "Exam must have a non-empty 'questions' list"))
                continue

            seen_qids: set[str] = set()
            q_points_sum = 0.0
            for q_idx, q in enumerate(questions):
                qpath = f"$.questions[{q_idx}]"
                if not isinstance(q, dict):
                    errors.append(_err(rel, qpath, "Question must be an object"))
                    continue
                qid = _require_non_empty_str(q, "id", rel, qpath, errors)
                if qid:
                    if qid in seen_qids:
                        errors.append(_err(rel, qpath, f"Duplicate question id '{qid}'"))
                    seen_qids.add(qid)
                qtype = q.get("type")
                if qtype not in VALID_QUESTION_TYPES:
                    errors.append(_err(rel, f"{qpath}.type", f"Invalid question type '{qtype}'"))
                if q.get("difficulty") not in VALID_DIFFICULTIES:
                    errors.append(
                        _err(rel, f"{qpath}.difficulty", f"Invalid difficulty '{q.get('difficulty')}'")
                    )
                _require_non_empty_str(q, "promptMarkdown", rel, qpath, errors)
                _require_non_empty_str(q, "solutionMarkdown", rel, qpath, errors)

                qpts = q.get("points")
                if not isinstance(qpts, (int, float)) or qpts <= 0:
                    errors.append(_err(rel, f"{qpath}.points", "Question points must be > 0"))
                    qpts = None
                else:
                    q_points_sum += float(qpts)

                if qtype == "mcq":
                    opts = q.get("options")
                    if not isinstance(opts, list) or len(opts) < 2:
                        errors.append(_err(rel, f"{qpath}.options", "MCQ requires at least 2 options"))
                    else:
                        opt_ids = {o.get("id") for o in opts if isinstance(o, dict)}
                        if q.get("correctOptionId") not in opt_ids:
                            errors.append(
                                _err(
                                    rel,
                                    f"{qpath}.correctOptionId",
                                    f"correctOptionId '{q.get('correctOptionId')}' not in options",
                                )
                            )

                rubric = q.get("rubric")
                if not isinstance(rubric, list) or len(rubric) == 0:
                    errors.append(_err(rel, f"{qpath}.rubric", "Question must have a non-empty rubric"))
                else:
                    r_sum = 0.0
                    seen_rids: set[str] = set()
                    for r_idx, r in enumerate(rubric):
                        rpath = f"{qpath}.rubric[{r_idx}]"
                        if not isinstance(r, dict):
                            errors.append(_err(rel, rpath, "Rubric item must be an object"))
                            continue
                        rid = _require_non_empty_str(r, "id", rel, rpath, errors)
                        if rid:
                            if rid in seen_rids:
                                errors.append(_err(rel, rpath, f"Duplicate rubric id '{rid}'"))
                            seen_rids.add(rid)
                        _require_non_empty_str(r, "criterion", rel, rpath, errors)
                        rpts = r.get("points")
                        if not isinstance(rpts, (int, float)) or rpts <= 0:
                            errors.append(_err(rel, f"{rpath}.points", "Rubric points must be > 0"))
                        else:
                            r_sum += float(rpts)
                    if qpts is not None and abs(r_sum - float(qpts)) > EPSILON:
                        errors.append(
                            _err(
                                rel,
                                f"{qpath}.rubric",
                                f"Rubric points sum ({r_sum:.4f}) != question points ({float(qpts):.4f})",
                            )
                        )

            if total_points is not None and abs(q_points_sum - float(total_points)) > EPSILON:
                errors.append(
                    _err(
                        rel,
                        "$.totalPoints",
                        f"Sum of question points ({q_points_sum:.4f}) != totalPoints ({float(total_points):.4f})",
                    )
                )

    return errors


def validate_all_courses(courses_root: Path) -> dict[str, list[dict[str, str]]]:
    results: dict[str, list[dict[str, str]]] = {}
    if not courses_root.is_dir():
        return results
    for entry in sorted(courses_root.iterdir()):
        if entry.is_dir() and not entry.name.startswith("."):
            results[entry.name] = validate_course_dir(entry)
    return results
