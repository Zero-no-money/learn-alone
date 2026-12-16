# UET CS Study Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **UET CS Study Hub** — a zero-external-API-key study & exam platform for VNU-UET Computer Science students consisting of a Python 3.12 local web app (`app.py`), an Antigravity PDF-to-study-pack compiler plugin (`uet-study-compiler`), a content validator CLI, and a bundled UET `INT2210` sample course.

**Architecture:** Component A (`plugin/uet-study-compiler/`) compiles UET PDF slides + university references into validated JSON/asset packs under `content/courses/<courseId>/`. Component B (`backend/` + `static/`) reads `content/courses/` dynamically on every request (read-only, error-isolated per file) and persists all student state (progress, Active Recall, exam drafts, exam attempts, Mistake Notebook) in `data/study_state.db` (Python stdlib `sqlite3`), auto-exporting `data/weak-topics.json` for Component A to generate targeted weak-topic exams.

**Tech Stack:** Python 3.12 standard library (`http.server`, `sqlite3`, `unittest`, `json`, `pathlib`, `shutil`), vanilla ES-module frontend (`HTML`, `CSS`, `JS`) with Marked + KaTeX + Mermaid + Highlight.js (graceful fallback when offline).

**Spec:** `docs/superpowers/specs/2026-12-17-uet-cs-study-hub-design.md`

## Global Constraints

- Target runtime is **Python 3.12** on Windows with **zero third-party pip dependencies** and **zero Node.js / C++ build tool requirements**.
- Project root is `C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub`.
- Single-command local startup: `python app.py` (or `start.bat` on Windows).
- Strict data separation: `content/courses/<courseId>/` is read-only for the Web App; `data/study_state.db` and `data/weak-topics.json` hold mutable student state linked only via stable IDs (`courseId`, `lessonId`, `sectionId`, `questionId`, `conceptTag`).
- Instant content pickup: changes to `content/courses/` are reflected immediately on reload/refresh without restarting the server.
- VNU (ĐHQGHN) 10-point grading scale cutoffs: `9.0–10.0: A+ (4.0)`, `8.5–8.9: A (3.7)`, `8.0–8.4: B+ (3.5)`, `7.0–7.9: B (3.0)`, `6.5–6.9: C+ (2.5)`, `5.5–6.4: C (2.0)`, `5.0–5.4: D+ (1.5)`, `4.0–4.9: D (1.0)`, `< 4.0: F (0.0)`.
- Lesson content uses block-level source tagging (`sections[].blocks[]`): `"slide"` blocks MUST provide non-empty `slidePages`; `"university_reference"` blocks MUST reference at least one valid `referenceId` in `course.references`.
- Exam rubric validation: sum of `rubric[].points` per question MUST equal `question.points`, and sum of `questions[].points` MUST equal `exam.totalPoints` (default `10.0`).
- Antigravity plugin `uet-study-compiler` lives in `plugin/uet-study-compiler/` and syncs to `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` via `python scripts/install_plugin.py` (never editing `~/.gemini/config/config.json`).

## Review Focus

1. **Floating-point rounding & VNU boundary values:** `0.25 + 0.25 + 0.5` or `0.1 + 0.2` rubric totals must compare within epsilon `1e-6`, and scores like `8.94` vs `8.95` vs `9.0` must map deterministically after rounding to 2 decimals (`8.94 → A`, `9.0 → A+`, `3.99 → F`, `4.0 → D`). *(Pinned in Task 1 & Task 2 tests.)*
2. **Malformed or schema-invalid content files:** A broken JSON syntax error or missing required field in one lesson/exam/course must surface in `warnings[]` without crashing the server or hiding other valid courses/lessons. *(Pinned in Task 3 & Task 5 tests.)*
3. **Updating courses without losing student state & orphaned IDs:** When a lesson/exam is added or updated, existing progress/mistakes remain intact; if a stored mistake points to a deleted lesson/section, APIs and UI degrade cleanly without 500 errors. *(Pinned in Task 4 & Task 5 tests.)*
4. **Path traversal & missing course assets:** Requesting `/assets/<courseId>/../../data/study_state.db` must return HTTP `400` or `403`, and missing asset files return HTTP `404`. *(Pinned in Task 5 tests.)*
5. **Duplicate mistake prevention:** Repeatedly marking the same Active Recall item as `needs_review` or re-saving the same exam question mistake must upsert (update note/timestamp/status) rather than creating duplicate rows in Mistake Notebook or `weak-topics.json`. *(Pinned in Task 4 tests.)*

## File Structure

- `backend/__init__.py` — Package marker.
- `backend/grading.py` — VNU grade conversion (`score_to_vnu_grade`) and full exam evaluation (`grade_exam_submission`).
- `backend/validator.py` — Pure validation functions for course directories (`validate_course_dir`, `validate_all_courses`).
- `scripts/validate_content.py` — CLI entry point wrapping `backend.validator` (prints structured report, exits 0/1).
- `backend/content_loader.py` — Read-only disk loader (`ContentLoader`) returning courses, lessons, exams, and isolated per-file warnings.
- `backend/store.py` — SQLite state repository (`StudyStore`) + atomic `weak-topics.json` generator.
- `backend/server.py` — `ThreadingHTTPServer` request handler wiring JSON REST endpoints, static SPA files, and path-safe course asset serving.
- `app.py` — CLI runner starting the server (`--host`, `--port`, `--open`) and ensuring `data/` exists.
- `start.bat` — Windows 1-click launcher opening `http://127.0.0.1:8765` and running `python app.py`.
- `static/index.html`, `static/styles.css`, `static/js/{api,renderer,dashboard,lesson_view,exam_view,mistakes_view,main}.js` — 4-screen SPA with Light/Dark theme, KaTeX, Highlight.js, Mermaid (per-diagram fallback + offline fallback), and image lightbox.
- `content/courses/int2210-dsa/{course.json,lessons/*.json,exams/*.json,assets/bst-insertion-trace.svg}` — Complete UET `INT2210` sample course.
- `plugin/uet-study-compiler/{plugin.json,skills/uet-study-compiler/SKILL.md,skills/uet-study-compiler/references/{uet-cs-catalog.md,content-schema.md}}` — Antigravity compiler plugin source.
- `scripts/install_plugin.py` — Syncs `plugin/uet-study-compiler/` to `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` (supports `--target` for testing).
- `README.md` — Concise Vietnamese usage & workflow guide.
- `tests/test_{grading,validator,content_loader,store,server,install_plugin}.py` — Automated `unittest` suite.

---

### Task 1: VNU Grading & Exam Scoring Core

**Files:**
- Create: `backend/__init__.py`
- Create: `backend/grading.py`
- Test: `tests/test_grading.py`

**Interfaces:**
- Consumes: None (pure Python domain logic).
- Produces:
  - `score_to_vnu_grade(score_10: float) -> dict[str, Any]` returning `{"score10": float, "letter": str, "gpa4": float}`
  - `grade_exam_submission(exam: dict[str, Any], answers: dict[str, Any], checked_rubric_ids: dict[str, list[str]]) -> dict[str, Any]` returning:
    `{"earnedPoints": float, "totalPoints": float, "score10": float, "letter": str, "gpa4": float, "questionResults": list[dict[str, Any]], "suggestedMistakes": list[dict[str, Any]]}`

- [ ] **Step 1: Write the failing tests in `tests/test_grading.py`**

```python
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_grading -v` (from project root)
Expected: FAIL with `ModuleNotFoundError: No module named 'backend'`

- [ ] **Step 3: Implement `backend/__init__.py` and `backend/grading.py`**

Implement:
- `score_to_vnu_grade(score_10: float) -> dict[str, Any]`: clamp to `[0.0, 10.0]`, round to 2 decimals (`round(clamped, 2)`), map against the exact VNU thresholds (`>= 9.0: A+/4.0`, `>= 8.5: A/3.7`, `>= 8.0: B+/3.5`, `>= 7.0: B/3.0`, `>= 6.5: C+/2.5`, `>= 5.5: C/2.0`, `>= 5.0: D+/1.5`, `>= 4.0: D/1.0`, else `F/0.0`).
- `grade_exam_submission(exam, answers, checked_rubric_ids) -> dict[str, Any]`:
  - For `"mcq"`: full `points` if `answers.get(qid) == q["correctOptionId"]`, else `0.0`.
  - For `"true_false_explain"` and `"essay"`: sum `r["points"]` for rubric items whose `r["id"]` is in `set(checked_rubric_ids.get(qid, []))`, capped at `q["points"]`. Ignore unknown rubric IDs.
  - Scale `score10 = (earned / totalPoints) * 10.0` (if `totalPoints > 0`, else `0.0`), apply `score_to_vnu_grade`.
  - Include any question where `earned < q["points"] - 1e-6` in `suggestedMistakes` with `questionId`, `number`, `earnedPoints`, `maxPoints`, `conceptTags`, `relatedLessonId`, `relatedSectionId`.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests.test_grading -v`
Expected: PASS (all 3 tests OK)

- [ ] **Step 5: Commit**

```powershell
git init
git add .gitignore docs/ backend/__init__.py backend/grading.py tests/test_grading.py
git commit -m "feat: add VNU grading and exam scoring core"
```

---

### Task 2: Content Schema Validator & CLI

**Files:**
- Create: `backend/validator.py`
- Create: `scripts/validate_content.py`
- Test: `tests/test_validator.py`

**Interfaces:**
- Consumes: None.
- Produces:
  - `validate_course_dir(course_dir: Path) -> list[dict[str, str]]` returning a list of error dicts `{"file": str, "path": str, "message": str}` (empty list means valid).
  - `validate_all_courses(courses_root: Path) -> dict[str, list[dict[str, str]]]` mapping `course_dir.name -> errors`.
  - CLI `python scripts/validate_content.py [--root <path>]` exiting `0` when all courses have zero errors, `1` otherwise.

- [ ] **Step 1: Write the failing tests in `tests/test_validator.py`**

Write tests covering:
- `test_valid_course_passes_with_floating_point_rubric_sum`: course with `course.json`, 1 lesson having both `"slide"` (`slidePages: "tr. 1-3"`) and `"university_reference"` (`referenceIds: ["ref-clrs"]`) blocks, 1 mermaid diagram + 1 existing SVG asset diagram, 1 exam whose question rubrics sum with float noise (`0.1 + 0.2 + 0.7 = 1.0`, total `10.0`) → returns `[]`.
- `test_slide_block_missing_slide_pages_fails`: `"slide"` block with empty/missing `slidePages` → returns error mentioning `slidePages`.
- `test_university_reference_block_unknown_ref_fails`: `"university_reference"` block referencing `"ref-missing"` → returns error mentioning `ref-missing`.
- `test_rubric_sum_and_exam_total_mismatch_fail`: rubric sum `1.5 != 2.0` and exam total `8.0 != 10.0` → returns errors for both.
- `test_missing_asset_and_invalid_coverage_map_fail`: `diagram.assetPath: "missing.svg"` and `coverageMap` pointing to nonexistent `lessonId`/`sectionId` → returns errors for both.
- `test_duplicate_ids_and_invalid_json_fail`: malformed JSON file + duplicate `section.id` → returns clear errors without raising unhandled exceptions.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_validator -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.validator'`

- [ ] **Step 3: Implement `backend/validator.py` and `scripts/validate_content.py`**

Implement `validate_course_dir(course_dir: Path) -> list[dict[str, str]]` checking:
- `course.json` valid JSON with required keys (`id`, `code`, `title`, `credits`, `sourcePdfs`, `references`, `coverageMap`, `lessonOrder`), unique `references[].id`.
- Every `lessons/*.json`: valid JSON, `courseId == course["id"]`, unique `lesson.id`, `section.id`, `block.id`, `activeRecall.id`; each `block.sourceType` in `{"slide", "university_reference"}`; `"slide"` requires non-empty `slidePages`; `"university_reference"` requires non-empty `referenceIds` all present in `course.references`; `diagram.kind` in `{"mermaid", "image"}`; `"mermaid"` requires non-empty `code`; `"image"` requires `assetPath` resolving safely inside `course_dir / "assets"` and existing on disk.
- `course.lessonOrder` IDs exist in loaded lessons; `coverageMap[]` `lessonId` and `sectionId` exist in loaded lessons.
- Every `exams/*.json`: valid JSON, `courseId == course["id"]`, `examStyle` in `{"closed_book", "open_book"}`, `durationMinutes > 0`, `totalPoints > 0`, unique `question.id`; each `question.type` in `{"mcq", "true_false_explain", "essay"}`; `difficulty` in `{"foundation", "application", "advanced"}`; `"mcq"` requires `options` and valid `correctOptionId`; `abs(sum(r["points"]) - q["points"]) <= 1e-6`; `abs(sum(q["points"]) - exam["totalPoints"]) <= 1e-6`.
- `scripts/validate_content.py`: accepts `--root` (default `<repo>/content/courses`), prints concise Vietnamese/ASCII summary per course, exits `0` or `1`.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests.test_validator -v`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add backend/validator.py scripts/validate_content.py tests/test_validator.py
git commit -m "feat: add content schema validator and CLI"
```

---

### Task 3: Resilient Content Loader

**Files:**
- Create: `backend/content_loader.py`
- Test: `tests/test_content_loader.py`

**Interfaces:**
- Consumes: `backend.validator.validate_course_dir`
- Produces:
  - `class ContentLoader(courses_root: Path)` with methods:
    - `list_courses() -> dict[str, Any]` returning `{"courses": list[dict], "warnings": list[dict]}` (reads fresh from disk every call)
    - `get_course(course_id: str) -> dict[str, Any] | None` returning full course metadata, ordered lesson summaries, exam summaries, `coverageMap`, `references`, and per-course `warnings`
    - `get_lesson(course_id: str, lesson_id: str) -> dict[str, Any] | None`
    - `get_exam(course_id: str, exam_id: str) -> dict[str, Any] | None`
    - `resolve_asset_path(course_id: str, relative_path: str) -> Path | None` (strictly constrained inside `<course_dir>/assets/`, returns `None` on traversal or missing file)

- [ ] **Step 1: Write the failing tests in `tests/test_content_loader.py`**

Write tests covering:
- `test_lists_valid_course_and_isolates_malformed_json_file`: directory containing 1 valid course (with 1 valid lesson + 1 syntax-broken lesson JSON) and 1 broken course directory (invalid `course.json`) → `list_courses()` still returns the valid course, includes warnings for both broken files, and `get_course()` returns the valid lesson while reporting the broken lesson in `warnings`.
- `test_instant_pickup_of_newly_added_lesson_without_recreating_loader`: add a new lesson JSON to disk after first `get_course()` call → next `get_course()` immediately sees it.
- `test_resolve_asset_path_blocks_traversal_and_allows_valid_file`: `resolve_asset_path("int2210", "../course.json")` and `resolve_asset_path("int2210", "../../secret.txt")` return `None`; valid file in `assets/fig1.svg` returns resolved `Path`.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_content_loader -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.content_loader'`

- [ ] **Step 3: Implement `backend/content_loader.py`**

Implement `ContentLoader` reading from `courses_root` fresh on each call, isolating `json.JSONDecodeError` / `OSError` / schema warnings per file, ordering lessons by `course.lessonOrder` (appending any extra valid lesson files alphabetically so newly compiled lessons are never silently dropped), and enforcing `(assets_root / relative_path).resolve().is_relative_to(assets_root.resolve())` in `resolve_asset_path`.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests.test_content_loader -v`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add backend/content_loader.py tests/test_content_loader.py
git commit -m "feat: add resilient read-only content loader with error isolation"
```

---

### Task 4: SQLite Study State Store & Weak-Topics Exporter

**Files:**
- Create: `backend/store.py`
- Test: `tests/test_store.py`

**Interfaces:**
- Consumes: `backend.grading.grade_exam_submission`
- Produces:
  - `class StudyStore(db_path: Path, weak_topics_path: Path)` with methods:
    - `set_section_progress(course_id: str, lesson_id: str, section_id: str, completed: bool) -> dict`
    - `get_course_progress(course_id: str) -> dict[str, Any]` (`completedSections`, `activeRecallStates`, `latestAttempt`, `bestAttempt`, `openMistakesCount`)
    - `record_active_recall(course_id: str, lesson_id: str, section_id: str, recall_id: str, status: str, question_text: str, answer_markdown: str, concept_tags: list[str], note: str = "") -> dict` (`status` in `{"understood", "needs_review"}`; auto-upserts mistake when `"needs_review"`, marks existing recall mistake `"mastered"` when `"understood"`, refreshes `weak-topics.json`)
    - `save_exam_draft(course_id: str, exam_id: str, answers: dict, flagged: list[str], remaining_seconds: int | None) -> dict`
    - `get_exam_draft(course_id: str, exam_id: str) -> dict | None`
    - `submit_exam_attempt(exam: dict, answers: dict, checked_rubric_ids: dict, duration_used_seconds: int, save_mistakes: bool = True, mistake_notes: dict[str, str] | None = None) -> dict` (persists attempt, clears draft, upserts mistakes for imperfect questions when `save_mistakes=True`, refreshes `weak-topics.json`)
    - `list_exam_attempts(course_id: str, exam_id: str | None = None) -> list[dict]`
    - `upsert_mistake(course_id: str, source_type: str, source_ref_id: str, title: str, prompt_markdown: str, solution_markdown: str, concept_tags: list[str], lesson_id: str | None, section_id: str | None, note: str = "", status: str = "needs_review") -> dict`
    - `list_mistakes(course_id: str | None = None, status: str | None = None, concept_tag: str | None = None, source_type: str | None = None) -> list[dict]`
    - `update_mistake(mistake_id: int, status: str | None = None, note: str | None = None) -> dict | None`
    - `export_weak_topics() -> dict` (writes `weak_topics_path` atomically via temp file + `os.replace` and returns the payload grouped by `courseId` and `conceptTag`)

- [ ] **Step 1: Write the failing tests in `tests/test_store.py`**

Write tests covering:
- `test_progress_and_active_recall_auto_upsert_and_deduplicate_mistake`: marking same Active Recall item `needs_review` twice creates only **1** mistake row (updates `note`), and subsequently marking it `understood` transitions that mistake to `mastered`.
- `test_exam_draft_autosave_and_submit_clears_draft_and_records_mistakes`: save draft → load draft → submit exam with 1 wrong MCQ + partial essay rubric → draft deleted, attempt saved with VNU grade, mistakes upserted without duplicates on second submit, `weak-topics.json` written and lists weak `conceptTags`.
- `test_state_survives_orphan_lesson_and_mistake_filters`: save mistake pointing to `lesson_id="deleted-lesson"` → `list_mistakes(course_id=..., status="needs_review", concept_tag=...)` and `export_weak_topics()` succeed cleanly without error.
- `test_update_mistake_status_and_note_refreshes_weak_topics`: transition mistake from `needs_review` → `mastered` removes it from active weak topics in `weak-topics.json`.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_store -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.store'`

- [ ] **Step 3: Implement `backend/store.py`**

Create normalized SQLite schema (`section_progress`, `active_recall_state`, `exam_drafts`, `exam_attempts`, `mistakes` with `UNIQUE(course_id, source_type, source_ref_id)` for deduplication). Use `sqlite3` with context managers and `row_factory = sqlite3.Row`. Implement atomic JSON export in `export_weak_topics()` grouping all non-`mastered` mistakes by `courseId` → `conceptTag` counts + sample mistake titles/notes so `uet-study-compiler` can read it directly.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests.test_store -v`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add backend/store.py tests/test_store.py
git commit -m "feat: add SQLite study state store and weak-topics exporter"
```

---

### Task 5: Local HTTP Server, JSON API & Windows Launcher

**Files:**
- Create: `backend/server.py`
- Create: `app.py`
- Create: `start.bat`
- Test: `tests/test_server.py`

**Interfaces:**
- Consumes: `backend.content_loader.ContentLoader`, `backend.store.StudyStore`
- Produces:
  - `create_server(host: str, port: int, static_dir: Path, courses_root: Path, db_path: Path, weak_topics_path: Path) -> ThreadingHTTPServer`
  - REST API endpoints:
    - `GET /api/courses` → courses with progress/best VNU grade/open mistakes + global warnings
    - `GET /api/courses/<courseId>` → full course detail, lesson/exam lists, coverageMap, progress, exam attempts, warnings
    - `GET /api/courses/<courseId>/lessons/<lessonId>` → full lesson JSON + section progress & Active Recall state
    - `GET /api/courses/<courseId>/exams/<examId>` → full exam JSON + saved draft + attempt history
    - `POST /api/progress` → toggle section completion
    - `POST /api/active-recall` → save Active Recall status (auto-sync mistakes & `weak-topics.json`)
    - `POST /api/exams/draft` → autosave exam draft
    - `POST /api/exams/submit` → grade & persist exam attempt + optional mistake saving
    - `GET /api/mistakes` (query params: `courseId`, `status`, `conceptTag`, `sourceType`)
    - `PATCH /api/mistakes/<id>` → update `status` / `note`
    - `POST /api/weak-topics/export` → force refresh & return `weak-topics.json` payload + ready-to-paste Antigravity prompt
    - `GET /assets/<courseId>/<relativePath>` → safe static file serving from `content/courses/<courseId>/assets/`
    - `GET /` and `GET /static/<path>` → SPA shell & frontend assets

- [ ] **Step 1: Write the failing tests in `tests/test_server.py`**

Spin up `create_server("127.0.0.1", 0, ...)` on an ephemeral port in a daemon thread with temp fixtures and test via `urllib.request`:
- `test_courses_and_lesson_and_exam_endpoints`: `GET /api/courses`, `GET /api/courses/<id>`, `GET /api/courses/<id>/lessons/<lid>`, `GET /api/courses/<id>/exams/<eid>` return 200 with expected JSON structure.
- `test_active_recall_exam_submit_and_mistakes_flow`: `POST /api/active-recall` (`needs_review`) → `GET /api/mistakes` has 1 item; `POST /api/exams/draft` → `POST /api/exams/submit` returns VNU grade + clears draft; `PATCH /api/mistakes/<id>` updates status; `POST /api/weak-topics/export` returns payload + prompt string.
- `test_asset_serving_and_path_traversal_blocked`: `GET /assets/int2210/fig.svg` returns 200 with `image/svg+xml`; `GET /assets/int2210/../../secret.txt` and URL-encoded `..%2F..%2Fsecret.txt` return 400/403; missing file returns 404.
- `test_corrupted_course_json_does_not_break_api`: broken JSON file alongside valid course returns 200 on `/api/courses` with populated `warnings`.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_server -v`
Expected: FAIL with `ModuleNotFoundError: No module named 'backend.server'`

- [ ] **Step 3: Implement `backend/server.py`, `app.py`, and `start.bat`**

- `backend/server.py`: `ThreadingHTTPServer` subclass holding `loader`, `store`, `static_dir`; clean JSON responses (`Content-Type: application/json; charset=utf-8`), proper `400/403/404/405` handling, `mimetypes.guess_type` for static/asset files, explicit `unquote` + `..` rejection before `resolve_asset_path`.
- `app.py`: parses `--host` (default `127.0.0.1`), `--port` (default `8765`), `--open` (optional flag to open browser), ensures `data/` exists, prints startup URL, handles `KeyboardInterrupt` cleanly.
- `start.bat`: runs `python app.py --open` from script directory (`%~dp0`) and pauses on error so Windows users see any message.

- [ ] **Step 4: Run test to verify it passes**

Run: `python -m unittest tests.test_server -v`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add backend/server.py app.py start.bat tests/test_server.py
git commit -m "feat: add local HTTP server, JSON API, and Windows launcher"
```

---

### Task 6: Interactive Frontend SPA (4 Screens + Academic Renderer)

**Files:**
- Create: `static/index.html`
- Create: `static/styles.css`
- Create: `static/js/api.js`
- Create: `static/js/renderer.js`
- Create: `static/js/dashboard.js`
- Create: `static/js/lesson_view.js`
- Create: `static/js/exam_view.js`
- Create: `static/js/mistakes_view.js`
- Create: `static/js/main.js`
- Modify: `tests/test_server.py` (add SPA asset & HTML smoke test)

**Interfaces:**
- Consumes: All `/api/*` and `/assets/*` endpoints from Task 5.
- Produces: Complete 4-screen browser UI served at `/`:
  - `#/` → Dashboard (`dashboard.js`)
  - `#/course/<courseId>/lesson/<lessonId>` (+ optional `?section=<sectionId>`) → Lesson Viewer (`lesson_view.js`)
  - `#/course/<courseId>/exams` and `#/course/<courseId>/exam/<examId>` → Exam Room (`exam_view.js`)
  - `#/mistakes` → Mistake Notebook (`mistakes_view.js`)

- [ ] **Step 1: Add smoke test for SPA static delivery in `tests/test_server.py`**

Add `test_spa_index_and_js_modules_served` asserting `GET /` returns 200 HTML containing `<div id="app">`, KaTeX/Mermaid script references, and `GET /static/js/main.js`, `/static/js/renderer.js`, `/static/styles.css` all return 200 with correct MIME types (`text/javascript` / `text/css`).

- [ ] **Step 2: Run smoke test to verify it fails**

Run: `python -m unittest tests.test_server.TestServer.test_spa_index_and_js_modules_served -v`
Expected: FAIL with 404 (static files not yet created)

- [ ] **Step 3: Implement `static/index.html`, `static/styles.css`, and `static/js/*.js`**

Implement each file cleanly with focused responsibilities:
- `static/index.html`: Loads Google Font (`Inter` + `JetBrains Mono`), pinned CDN bundles for `marked`, `katex` (+ `auto-render`), `highlight.js`, and `mermaid`, plus `<script type="module" src="/static/js/main.js"></script>`.
- `static/styles.css`: Clean academic Light & Dark theme (`[data-theme="dark"]` persisted in `localStorage`), clear badges for `[Trong slide lớp]` (blue) vs `[Mở rộng chuẩn ĐH]` (purple), distinct boxes for Dry-run / Exam Tips / Active Recall, responsive 2-column lesson layout, side-by-side essay grading & rubric checklist, image lightbox modal.
- `static/js/api.js`: Thin `fetch` helpers for all `/api/*` endpoints.
- `static/js/renderer.js`:
  - `renderMarkdown(md)` protects math expressions (`$$...$$`, `$...$`) before `marked.parse` (with HTML escaping fallback if offline/CDN missing), runs `renderMathInElement` (KaTeX) if loaded, runs `hljs.highlightElement` + copy-code buttons.
  - `renderMermaidDiagrams(container)` renders each `.mermaid-box` independently inside `try/catch`; on syntax error or offline CDN, displays a non-breaking error notice + raw Mermaid source block.
  - `openLightbox(src, caption)` opens zoomable modal for `.study-image`.
- `static/js/dashboard.js`: UET course cards (code badge, credits, PDF list, lesson completion bar, best/latest VNU grade badge, open mistakes count), **"Làm mới học liệu"** button, per-course warning banner if any, and copyable Antigravity prompt templates for adding PDFs or generating weak-topic exams.
- `static/js/lesson_view.js`: Left sidebar with **Lộ trình bài học** tab and **Bản đồ độ phủ PDF (Coverage Map)** tab; top source filter toggle (**Đầy đủ** vs **Chỉ kiến thức slide lớp** operating per `block.sourceType`); section completion checkbox; `diagrams[]` (Mermaid or `/assets/<courseId>/<assetPath>` image); `examTips[]`; `activeRecall[]` cards (thought box → reveal answer → *Đã hiểu* / *Cần ôn lại*); references footer; smooth scroll to `?section=<sectionId>`.
- `static/js/exam_view.js`: Exam picker per course (duration, closed/open book badge, difficulty breakdown, past attempts table); timed countdown (with pause or untimed mode), question navigator with flag markers, debounced draft autosave; submit flow showing auto-graded MCQ + side-by-side student answer vs `solutionMarkdown` + interactive **Rubric Checklist** computing live 10.0 score + VNU letter grade (`A+`..`F`) + mistake note inputs + save button.
- `static/js/mistakes_view.js`: Filters by course, status (`needs_review` / `reviewing` / `mastered`), conceptTag, sourceType; collapsible solution (default hidden for active recall); status selector & editable note; **"Mở bài lý thuyết"** jump link (gracefully disabled with badge if orphaned lesson); **"Xuất & Copy yêu cầu ôn điểm yếu"** button calling `POST /api/weak-topics/export` and copying the generated Antigravity prompt.
- `static/js/main.js`: Hash router, top nav (Dashboard, Sổ lỗi sai with live badge count, Light/Dark toggle), toast notifications.

- [ ] **Step 4: Run test suite to verify smoke test passes**

Run: `python -m unittest tests.test_server -v`
Expected: PASS

- [ ] **Step 5: Commit**

```powershell
git add static/ tests/test_server.py
git commit -m "feat: build 4-screen UET CS Study Hub frontend SPA"
```

---

### Task 7: Bundled UET `INT2210` Sample Course, `uet-study-compiler` Plugin, Sync Script & README

**Files:**
- Create: `content/courses/int2210-dsa/course.json`
- Create: `content/courses/int2210-dsa/lessons/01-complexity-and-linear.json`
- Create: `content/courses/int2210-dsa/lessons/02-trees-and-graphs.json`
- Create: `content/courses/int2210-dsa/exams/01-final-sample.json`
- Create: `content/courses/int2210-dsa/assets/bst-insertion-trace.svg`
- Create: `plugin/uet-study-compiler/plugin.json`
- Create: `plugin/uet-study-compiler/skills/uet-study-compiler/SKILL.md`
- Create: `plugin/uet-study-compiler/skills/uet-study-compiler/references/uet-cs-catalog.md`
- Create: `plugin/uet-study-compiler/skills/uet-study-compiler/references/content-schema.md`
- Create: `scripts/install_plugin.py`
- Create: `README.md`
- Test: `tests/test_install_plugin.py`

**Interfaces:**
- Consumes: `scripts/validate_content.py`, `backend.validator.validate_all_courses`
- Produces:
  - Validated `INT2210` sample course ready to browse immediately on first launch.
  - Installable Antigravity plugin `uet-study-compiler` synced to `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` via `install_plugin(source_dir: Path, target_dir: Path) -> Path`.

- [ ] **Step 1: Write the failing tests in `tests/test_install_plugin.py`**

Write tests covering:
- `test_install_plugin_copies_manifest_and_skills_and_is_idempotent`: runs `install_plugin(repo_plugin_dir, tmp_target)` twice → `plugin.json` parses cleanly with `"name": "uet-study-compiler"`, `skills/uet-study-compiler/SKILL.md` and `references/` exist, no extraneous files left behind.
- `test_bundled_sample_course_passes_validator`: runs `validate_all_courses(Path("content/courses"))` → contains `"int2210-dsa"` with `[]` (zero errors).

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest tests.test_install_plugin -v`
Expected: FAIL (plugin sync script and sample course not yet created)

- [ ] **Step 3: Create the bundled `INT2210` sample course (verified UET quality)**

Create rich, authentic VNU-UET `INT2210 - Cấu trúc dữ liệu và giải thuật` content (aligned with Sedgewick *Algorithms 4th Ed.* & CLRS):
- `course.json`: `code: "INT2210"`, `credits: 4`, `references[]` (Sedgewick & Wayne, CLRS, MIT 6.006 OCW), full `coverageMap[]` covering all sections.
- `lessons/01-complexity-and-linear.json`: Phân tích độ phức tạp thuật toán (Big-O, Master Theorem, đệ quy) & Danh sách liên kết / Stack / Queue (có LaTeX, ví dụ chạy tay chuyển trung tố → hậu tố, code C++/Java, Mermaid diagram, `[Trong slide lớp]` vs `[Mở rộng chuẩn ĐH]` blocks, examTips UET, Active Recall).
- `lessons/02-trees-and-graphs.json`: Cây tìm kiếm nhị phân (BST), Heap & Đồ thị (BFS, DFS, Dijkstra) (có Mermaid diagram đồ thị + custom SVG `assets/bst-insertion-trace.svg`, bảng chạy tay Dijkstra từng bước, code minh họa, Active Recall).
- `exams/01-final-sample.json`: Đề thi cuối kỳ mẫu chuẩn UET `INT2210` (120 phút, `"open_book"`, tổng đúng `10.0` điểm): 4 câu MCQ (`2.0đ`), 2 câu Đúng/Sai giải thích (`2.0đ`), và 3 câu Tự luận/Code chuẩn UET (`6.0đ`: tính độ phức tạp đệ quy, viết hàm BST/Linked List, chạy tay Dijkstra) với `solutionMarkdown` trình bày từng bước và `rubric[]` chi tiết từng ý (`0.25đ`/`0.5đ`/`1.0đ`).

- [ ] **Step 4: Create `plugin/uet-study-compiler/`, `scripts/install_plugin.py`, and `README.md`**

- `plugin/uet-study-compiler/plugin.json`: valid Antigravity manifest (`name`, `displayName`, `description`, `version`, `suggestedPrompts` — strictly allowed top-level fields only).
- `plugin/uet-study-compiler/skills/uet-study-compiler/SKILL.md`: clear 5-step workflow instructing Antigravity to (1) inspect PDF & build zero-omission Coverage Map, (2) verify against authoritative university CS sources, (3) author block-tagged lessons with LaTeX/code/Mermaid/generated images/dry-runs/Active Recall, (4) author 10.0-point UET exams with rubrics (and read `data/weak-topics.json` for weak-topic exam mode), (5) run `python scripts/validate_content.py` before finishing.
- `references/uet-cs-catalog.md`: VNU-UET CS course catalog (`INT1008`, `INT2204`, `INT2210`, `INT2211`, `INT2212`, `INT2213`, `INT2214`, `INT1050`, `MAT1041`, `MAT1093`, `MAT1101`, `INT3401`) with canonical textbooks & UET exam formats.
- `references/content-schema.md`: concise reference of the JSON Data Contract & validator rules.
- `scripts/install_plugin.py`: copies `plugin/uet-study-compiler/` cleanly to `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` (or `--target`), verifying `plugin.json` parses cleanly.
- `README.md`: short Vietnamese guide covering startup (`start.bat` / `python app.py`), compiling new UET PDFs via Antigravity, generating weak-topic exams, and running tests/validator.

- [ ] **Step 5: Run full verification & install plugin**

Run:
1. `python -m unittest discover -s tests -v` → Expected: ALL tests PASS.
2. `python scripts/validate_content.py` → Expected: exit 0, `int2210-dsa: OK`.
3. `python scripts/install_plugin.py` → Expected: plugin synced cleanly to `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\`.
4. Live server probe (single command starting `app.py`, checking `GET /`, `GET /api/courses`, `GET /assets/int2210-dsa/bst-insertion-trace.svg`, then stopping server) → Expected: all HTTP 200.

- [ ] **Step 6: Commit**

```powershell
git add content/ plugin/ scripts/install_plugin.py README.md tests/test_install_plugin.py
git commit -m "feat: add INT2210 UET sample course, uet-study-compiler plugin, and README"
```
