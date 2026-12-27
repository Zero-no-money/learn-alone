from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

EPSILON = 1e-6
MATH_CONTROL_CHAR_RE = re.compile(r"\$[^$]*[\x07\x08\x0b\x0c\t][^$]*\$")
VALID_BLOCK_SOURCES = {"slide", "university_reference"}
VALID_DIAGRAM_KINDS = {"mermaid", "image", "svg"}
VALID_INTERACTIVE_MODES = {"slider-states", "toggle-states"}
VALID_THEME_KEYS = {"indigo", "cyan", "emerald", "amber", "rose", "violet"}
VALID_EXAM_STYLES = {"closed_book", "open_book"}
VALID_QUESTION_TYPES = {"mcq", "true_false_explain", "essay"}
VALID_DIFFICULTIES = {"foundation", "application", "advanced"}


def _err(file: str, path: str, message: str) -> dict[str, str]:
    return {"file": file, "path": path, "message": message}


def _is_positive_number(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val)) and float(val) > 0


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


def _validate_solution(
    container: dict[str, Any],
    field: str,
    rel_name: str,
    parent_path: str,
    errors: list[dict[str, str]],
) -> None:
    val = container.get(field)
    fpath = f"{parent_path}.{field}"
    if isinstance(val, str):
        if not val.strip():
            errors.append(_err(rel_name, fpath, f"Missing or empty string field '{field}'"))
        elif MATH_CONTROL_CHAR_RE.search(val):
            errors.append(_err(rel_name, fpath, "Unescaped control character found inside LaTeX math"))
        return
    if isinstance(val, dict):
        steps = val.get("steps")
        if not isinstance(steps, list) or len(steps) == 0:
            errors.append(_err(rel_name, f"{fpath}.steps", "Field 'steps' must be a non-empty array"))
        else:
            for s_idx, st in enumerate(steps):
                spath = f"{fpath}.steps[{s_idx}]"
                if not isinstance(st, dict):
                    errors.append(_err(rel_name, spath, "Step item must be an object"))
                    continue
                st_title = _require_non_empty_str(st, "stepTitle", rel_name, spath, errors)
                if st_title and MATH_CONTROL_CHAR_RE.search(st_title):
                    errors.append(
                        _err(rel_name, f"{spath}.stepTitle", "Unescaped control character found inside LaTeX math")
                    )
                st_content = _require_non_empty_str(st, "content", rel_name, spath, errors)
                if st_content and MATH_CONTROL_CHAR_RE.search(st_content):
                    errors.append(
                        _err(rel_name, f"{spath}.content", "Unescaped control character found inside LaTeX math")
                    )
        final_ans = _require_non_empty_str(val, "finalAnswer", rel_name, fpath, errors)
        if final_ans and MATH_CONTROL_CHAR_RE.search(final_ans):
            errors.append(
                _err(rel_name, f"{fpath}.finalAnswer", "Unescaped control character found inside LaTeX math")
            )
        return
    errors.append(
        _err(rel_name, fpath, "Field 'solution' must be a non-empty string or a { steps, finalAnswer } object")
    )


def _validate_exercise_diagram(
    container: dict[str, Any],
    rel_name: str,
    parent_path: str,
    assets_root: Path,
    errors: list[dict[str, str]],
) -> None:
    diag = container.get("diagram")
    if diag is None:
        return
    dpath = f"{parent_path}.diagram"
    if not isinstance(diag, dict):
        errors.append(_err(rel_name, dpath, "Field 'diagram' must be an object"))
        return
    raw_svg = diag.get("svg")
    raw_asset = diag.get("assetPath")
    has_svg = isinstance(raw_svg, str) and bool(raw_svg.strip())
    has_asset = isinstance(raw_asset, str) and bool(raw_asset.strip())
    if has_svg:
        if "<svg" not in raw_svg.lower():
            errors.append(_err(rel_name, f"{dpath}.svg", "Exercise diagram svg must contain an <svg> element"))
    elif has_asset:
        candidate = (assets_root / raw_asset).resolve()
        if not candidate.is_relative_to(assets_root) or not candidate.is_file():
            errors.append(
                _err(rel_name, f"{dpath}.assetPath", f"Asset '{raw_asset}' not found under course assets/")
            )
    else:
        errors.append(_err(rel_name, dpath, "Exercise diagram requires non-empty 'svg' or valid 'assetPath'"))
    for opt_field in ("title", "caption"):
        val = diag.get(opt_field)
        if val is not None and not isinstance(val, str):
            errors.append(_err(rel_name, f"{dpath}.{opt_field}", f"Field '{opt_field}' must be a string"))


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
    if not _is_positive_number(course.get("credits")):
        errors.append(_err("course.json", "$.credits", "Field 'credits' must be a positive number"))
    raw_theme = course.get("themeKey")
    if raw_theme is not None and (not isinstance(raw_theme, str) or raw_theme not in VALID_THEME_KEYS):
        errors.append(_err("course.json", "$.themeKey", f"Invalid themeKey '{raw_theme}'"))

    for list_field in ("sourcePdfs", "references", "coverageMap", "lessonOrder"):
        if not isinstance(course.get(list_field), list):
            errors.append(_err("course.json", f"$.{list_field}", f"Field '{list_field}' must be a list"))

    ref_ids: set[str] = set()
    raw_refs = course.get("references")
    if isinstance(raw_refs, list):
        for idx, ref in enumerate(raw_refs):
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
                        if not isinstance(stype, str) or stype not in VALID_BLOCK_SOURCES:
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
                                    if not isinstance(rid, str) or rid not in ref_ids:
                                        errors.append(
                                            _err(
                                                rel,
                                                f"{bpath}.referenceIds",
                                                f"Unknown referenceId '{rid}' not declared in course.json",
                                            )
                                        )
                        md_val = _require_non_empty_str(blk, "markdown", rel, bpath, errors)
                        if md_val and MATH_CONTROL_CHAR_RE.search(md_val):
                            errors.append(
                                _err(
                                    rel,
                                    f"{bpath}.markdown",
                                    "Unescaped control character (e.g. \\t/\\b/\\f) found inside LaTeX math; use double backslash (e.g. \\\\times)",
                                )
                            )

                raw_diagrams = sec.get("diagrams")
                if raw_diagrams is not None and not isinstance(raw_diagrams, list):
                    errors.append(_err(rel, f"{spath}.diagrams", "Field 'diagrams' must be a list"))
                elif isinstance(raw_diagrams, list):
                    for d_idx, diag in enumerate(raw_diagrams):
                        dpath = f"{spath}.diagrams[{d_idx}]"
                        if not isinstance(diag, dict):
                            errors.append(_err(rel, dpath, "Diagram must be an object"))
                            continue
                        kind = diag.get("kind")
                        if not isinstance(kind, str) or kind not in VALID_DIAGRAM_KINDS:
                            errors.append(_err(rel, f"{dpath}.kind", f"Invalid diagram kind '{kind}'"))
                        elif kind == "mermaid":
                            _require_non_empty_str(diag, "code", rel, dpath, errors)
                        elif kind == "svg":
                            raw_panels = diag.get("panels")
                            raw_svg = diag.get("svg")
                            if isinstance(raw_panels, list) and len(raw_panels) > 0:
                                for p_idx, panel in enumerate(raw_panels):
                                    ppath = f"{dpath}.panels[{p_idx}]"
                                    if not isinstance(panel, dict):
                                        errors.append(_err(rel, ppath, "SVG panel must be an object"))
                                        continue
                                    _require_non_empty_str(panel, "title", rel, ppath, errors)
                                    raw_spec = panel.get("interactiveSpec")
                                    raw_panel_svg = panel.get("svg")
                                    if raw_spec is not None:
                                        if not isinstance(raw_spec, dict):
                                            errors.append(_err(rel, f"{ppath}.interactiveSpec", "interactiveSpec must be an object"))
                                        else:
                                            smode = raw_spec.get("mode")
                                            if not isinstance(smode, str) or smode not in VALID_INTERACTIVE_MODES:
                                                errors.append(_err(rel, f"{ppath}.interactiveSpec.mode", f"Invalid interactiveSpec mode '{smode}'"))
                                            sstates = raw_spec.get("states")
                                            if not isinstance(sstates, list) or len(sstates) < 2:
                                                errors.append(_err(rel, f"{ppath}.interactiveSpec.states", "interactiveSpec.states must have at least 2 states"))
                                            else:
                                                for st_idx, st in enumerate(sstates):
                                                    stpath = f"{ppath}.interactiveSpec.states[{st_idx}]"
                                                    if not isinstance(st, dict):
                                                        errors.append(_err(rel, stpath, "Interactive state must be an object"))
                                                        continue
                                                    _require_non_empty_str(st, "label", rel, stpath, errors)
                                                    st_svg = _require_non_empty_str(st, "svg", rel, stpath, errors)
                                                    if st_svg and "<svg" not in st_svg.lower():
                                                        errors.append(_err(rel, f"{stpath}.svg", "Interactive state svg must contain an <svg> element"))
                                    if raw_spec is None or (isinstance(raw_panel_svg, str) and raw_panel_svg.strip()):
                                        psvg = _require_non_empty_str(panel, "svg", rel, ppath, errors)
                                        if psvg and "<svg" not in psvg.lower():
                                            errors.append(_err(rel, f"{ppath}.svg", "SVG panel must contain an <svg> element"))
                            elif isinstance(raw_svg, str) and raw_svg.strip():
                                if "<svg" not in raw_svg.lower():
                                    errors.append(_err(rel, f"{dpath}.svg", "Inline SVG diagram must contain an <svg> element"))
                            else:
                                errors.append(
                                    _err(rel, dpath, "SVG diagram requires non-empty 'svg' string or 'panels' list")
                                )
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

                raw_recall = sec.get("activeRecall")
                if raw_recall is not None and not isinstance(raw_recall, list):
                    errors.append(_err(rel, f"{spath}.activeRecall", "Field 'activeRecall' must be a list"))
                elif isinstance(raw_recall, list):
                    for ar_idx, ar in enumerate(raw_recall):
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
    raw_order = course.get("lessonOrder")
    if isinstance(raw_order, list):
        for idx, lid in enumerate(raw_order):
            if not isinstance(lid, str) or lid not in seen_lesson_ids:
                errors.append(
                    _err("course.json", f"$.lessonOrder[{idx}]", f"Unknown lessonId '{lid}' in lessonOrder")
                )

    raw_cov = course.get("coverageMap")
    if isinstance(raw_cov, list):
        for idx, cov in enumerate(raw_cov):
            cpath = f"$.coverageMap[{idx}]"
            if not isinstance(cov, dict):
                errors.append(_err("course.json", cpath, "coverageMap item must be an object"))
                continue
            cov_lid = cov.get("lessonId")
            cov_sid = cov.get("sectionId")
            if not isinstance(cov_lid, str) or cov_lid not in lesson_sections:
                errors.append(_err("course.json", cpath, f"coverageMap references unknown lessonId '{cov_lid}'"))
            elif cov_sid is not None and (not isinstance(cov_sid, str) or (cov_sid and cov_sid not in lesson_sections[cov_lid])):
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

            style = exam.get("examStyle")
            if not isinstance(style, str) or style not in VALID_EXAM_STYLES:
                errors.append(_err(rel, "$.examStyle", f"Invalid examStyle '{style}'"))
            raw_combined = exam.get("isCombined")
            if raw_combined is not None and not isinstance(raw_combined, bool):
                errors.append(_err(rel, "$.isCombined", "Field 'isCombined' must be a boolean"))
            if not _is_positive_number(exam.get("durationMinutes")):
                errors.append(_err(rel, "$.durationMinutes", "durationMinutes must be > 0"))
            raw_total = exam.get("totalPoints")
            if not _is_positive_number(raw_total):
                errors.append(_err(rel, "$.totalPoints", "totalPoints must be > 0"))
                total_points = None
            else:
                total_points = float(raw_total)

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
                if not isinstance(qtype, str) or qtype not in VALID_QUESTION_TYPES:
                    errors.append(_err(rel, f"{qpath}.type", f"Invalid question type '{qtype}'"))
                diff = q.get("difficulty")
                if not isinstance(diff, str) or diff not in VALID_DIFFICULTIES:
                    errors.append(_err(rel, f"{qpath}.difficulty", f"Invalid difficulty '{diff}'"))
                _require_non_empty_str(q, "promptMarkdown", rel, qpath, errors)
                _require_non_empty_str(q, "solutionMarkdown", rel, qpath, errors)

                raw_qpts = q.get("points")
                if not _is_positive_number(raw_qpts):
                    errors.append(_err(rel, f"{qpath}.points", "Question points must be > 0"))
                    qpts = None
                else:
                    qpts = float(raw_qpts)
                    q_points_sum += qpts

                if qtype == "mcq":
                    opts = q.get("options")
                    if not isinstance(opts, list) or len(opts) < 2:
                        errors.append(_err(rel, f"{qpath}.options", "MCQ requires at least 2 options"))
                    else:
                        opt_ids = {
                            o.get("id")
                            for o in opts
                            if isinstance(o, dict) and isinstance(o.get("id"), str) and o.get("id").strip()
                        }
                        correct_id = q.get("correctOptionId")
                        if not isinstance(correct_id, str) or correct_id not in opt_ids:
                            errors.append(
                                _err(
                                    rel,
                                    f"{qpath}.correctOptionId",
                                    f"correctOptionId '{correct_id}' not in options",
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
                        raw_rpts = r.get("points")
                        if not _is_positive_number(raw_rpts):
                            errors.append(_err(rel, f"{rpath}.points", "Rubric points must be > 0"))
                        else:
                            r_sum += float(raw_rpts)
                    if qpts is not None and abs(r_sum - qpts) > EPSILON:
                        errors.append(
                            _err(
                                rel,
                                f"{qpath}.rubric",
                                f"Rubric points sum ({r_sum:.4f}) != question points ({qpts:.4f})",
                            )
                        )

            if total_points is not None and abs(q_points_sum - total_points) > EPSILON:
                errors.append(
                    _err(
                        rel,
                        "$.totalPoints",
                        f"Sum of question points ({q_points_sum:.4f}) != totalPoints ({total_points:.4f})",
                    )
                )

    # Validate optional exercises.json
    ex_file = course_dir / "exercises.json"
    if ex_file.is_file():
        rel = "exercises.json"
        ex_doc = _load_json(ex_file, rel, errors)
        if ex_doc is not None:
            doc_subj = _require_non_empty_str(ex_doc, "subjectId", rel, "$", errors)
            doc_chap = _require_non_empty_str(ex_doc, "chapterId", rel, "$", errors)
            if course_id and doc_chap and doc_chap != course_id:
                errors.append(_err(rel, "$.chapterId", f"Exercise chapterId '{doc_chap}' != '{course_id}'"))
            ex_list = ex_doc.get("exercises")
            if not isinstance(ex_list, list):
                errors.append(_err(rel, "$.exercises", "Field 'exercises' must be a list"))
            else:
                seen_ex_ids: set[str] = set()
                for e_idx, ex in enumerate(ex_list):
                    epath = f"$.exercises[{e_idx}]"
                    if not isinstance(ex, dict):
                        errors.append(_err(rel, epath, "Exercise item must be an object"))
                        continue
                    eid = _require_non_empty_str(ex, "id", rel, epath, errors)
                    if eid:
                        if eid in seen_ex_ids:
                            errors.append(_err(rel, epath, f"Duplicate exercise id '{eid}'"))
                        seen_ex_ids.add(eid)
                    esubj = _require_non_empty_str(ex, "subjectId", rel, epath, errors)
                    if doc_subj and esubj and esubj != doc_subj:
                        errors.append(_err(rel, f"{epath}.subjectId", f"subjectId '{esubj}' != '{doc_subj}'"))
                    echap = _require_non_empty_str(ex, "chapterId", rel, epath, errors)
                    if course_id and echap and echap != course_id:
                        errors.append(_err(rel, f"{epath}.chapterId", f"chapterId '{echap}' != '{course_id}'"))
                    _require_non_empty_str(ex, "title", rel, epath, errors)
                    prob = _require_non_empty_str(ex, "problem", rel, epath, errors)
                    if prob and MATH_CONTROL_CHAR_RE.search(prob):
                        errors.append(
                            _err(rel, f"{epath}.problem", "Unescaped control character found inside LaTeX math")
                        )
                    stem = ex.get("stem")
                    if stem is not None:
                        if not isinstance(stem, str):
                            errors.append(_err(rel, f"{epath}.stem", "Field 'stem' must be a string"))
                        elif MATH_CONTROL_CHAR_RE.search(stem):
                            errors.append(
                                _err(rel, f"{epath}.stem", "Unescaped control character found inside LaTeX math")
                            )
                    sub_qs = ex.get("subQuestions")
                    if sub_qs is not None:
                        if not isinstance(sub_qs, list):
                            errors.append(_err(rel, f"{epath}.subQuestions", "Field 'subQuestions' must be an array"))
                        else:
                            for sq_idx, sq in enumerate(sub_qs):
                                sqpath = f"{epath}.subQuestions[{sq_idx}]"
                                if not isinstance(sq, dict):
                                    errors.append(_err(rel, sqpath, "subQuestion item must be an object"))
                                    continue
                                _require_non_empty_str(sq, "label", rel, sqpath, errors)
                                sq_prob = _require_non_empty_str(sq, "prompt", rel, sqpath, errors)
                                if sq_prob and MATH_CONTROL_CHAR_RE.search(sq_prob):
                                    errors.append(
                                        _err(rel, f"{sqpath}.prompt", "Unescaped control character found inside LaTeX math")
                                    )
                                sq_hint = sq.get("hint")
                                if sq_hint is not None:
                                    if not isinstance(sq_hint, str):
                                        errors.append(_err(rel, f"{sqpath}.hint", "Field 'hint' must be a string"))
                                    elif MATH_CONTROL_CHAR_RE.search(sq_hint):
                                        errors.append(
                                            _err(rel, f"{sqpath}.hint", "Unescaped control character found inside LaTeX math")
                                        )
                                _validate_solution(sq, "solution", rel, sqpath, errors)
                                _validate_exercise_diagram(sq, rel, sqpath, assets_root, errors)
                    hint = ex.get("hint")
                    if hint is not None:
                        if not isinstance(hint, str):
                            errors.append(_err(rel, f"{epath}.hint", "Field 'hint' must be a string"))
                        elif MATH_CONTROL_CHAR_RE.search(hint):
                            errors.append(
                                _err(rel, f"{epath}.hint", "Unescaped control character found inside LaTeX math")
                            )
                    _validate_solution(ex, "solution", rel, epath, errors)
                    _validate_exercise_diagram(ex, rel, epath, assets_root, errors)
                    if not isinstance(ex.get("isCompleted"), bool):
                        errors.append(_err(rel, f"{epath}.isCompleted", "Field 'isCompleted' must be a boolean"))
                    diff = ex.get("difficulty")
                    if diff is not None and (not isinstance(diff, str) or diff not in VALID_DIFFICULTIES):
                        errors.append(_err(rel, f"{epath}.difficulty", f"Invalid difficulty '{diff}'"))
                    rlid = ex.get("relatedLessonId")
                    if rlid is not None and rlid != "" and rlid not in lesson_sections:
                        errors.append(
                            _err(rel, f"{epath}.relatedLessonId", f"Unknown relatedLessonId '{rlid}'")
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
