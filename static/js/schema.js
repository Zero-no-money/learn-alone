/**
 * Learn Alone — Canonical Data Schema Contracts & Normalizers (v2.0)
 * Keeps all UI components strictly decoupled from specific course/chapter data.
 */

export const SCHEMA_VERSION = "2.0";

export const THEME_KEYS = ["indigo", "cyan", "emerald", "amber", "rose", "violet"];
export const INTERACTIVE_MODES = ["slider-states", "toggle-states"];

/**
 * @typedef {Object} InteractiveState
 * @property {string} label - Short button/pill label (e.g. "j = -1", "Bước 2")
 * @property {string|number} [value] - Display readout value
 * @property {string} [badge] - Optional SVG subcard badge override
 * @property {string} [caption] - Dynamic state explanation shown below control bar
 * @property {string} svg - Dark Lab inline <svg> markup using var(--svg-*) tokens
 */

/**
 * @typedef {Object} InteractiveSpec
 * @property {"slider-states"|"toggle-states"} mode
 * @property {string} [label] - Control title (e.g. "Dịch thời gian j =")
 * @property {string} [unit] - Optional suffix unit
 * @property {number} [defaultIndex]
 * @property {InteractiveState[]} states
 */

/**
 * Normalize an SVG panel's declarative interactiveSpec (if present).
 * Returns null if the panel does not provide at least 2 valid states.
 * @param {Object} panel
 * @returns {InteractiveSpec|null}
 */
export function normalizeInteractiveSpec(panel) {
  const raw = panel?.interactiveSpec;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.states)) return null;
  const states = raw.states
    .filter((s) => s && typeof s === "object" && typeof s.svg === "string" && s.svg.trim() && typeof s.label === "string" && s.label.trim())
    .map((s) => ({
      label: s.label.trim(),
      value: s.value !== undefined && s.value !== null ? String(s.value) : s.label.trim(),
      badge: typeof s.badge === "string" ? s.badge.trim() : "",
      caption: typeof s.caption === "string" ? s.caption.trim() : "",
      svg: s.svg,
    }));
  if (states.length < 2) return null;
  const mode = INTERACTIVE_MODES.includes(raw.mode) ? raw.mode : "slider-states";
  const rawIdx = Number.isInteger(raw.defaultIndex) ? raw.defaultIndex : 0;
  const defaultIndex = Math.max(0, Math.min(states.length - 1, rawIdx));
  return {
    mode,
    label: typeof raw.label === "string" ? raw.label.trim() : "Trạng thái:",
    unit: typeof raw.unit === "string" ? raw.unit.trim() : "",
    defaultIndex,
    states,
  };
}

/**
 * Normalize a course/subject explicit themeKey if declared in schema.
 * @param {Object} item
 * @returns {string} Valid themeKey or ""
 */
export function normalizeCourseThemeKey(item) {
  const key = String(item?.themeKey || "").trim().toLowerCase();
  return THEME_KEYS.includes(key) ? key : "";
}

const TRAILING_SECTION_NUM_PAREN_RE =
  /\s*\(\s*(?:(?:mục|phần|chương|bài|tiết|sec\.?|section)\s*)?\d+(?:\.\d+)*(?:\s*(?:[&,/–—\-+]|và)\s*(?:(?:mục|phần|chương|bài|tiết|sec\.?|section)\s*)?\d+(?:\.\d+)*)*\s*\)\s*$/i;

/**
 * Strip trailing parenthetical textbook section numbers such as "(6.1 & 6.4)" or "(Mục 2.1)"
 * while keeping legitimate labels like "(Đề số 01)" or "(LTI)" intact.
 * @param {string} title
 * @returns {string}
 */
export function cleanLessonTitle(title) {
  let cleaned = String(title || "").trim();
  while (TRAILING_SECTION_NUM_PAREN_RE.test(cleaned)) {
    cleaned = cleaned.replace(TRAILING_SECTION_NUM_PAREN_RE, "").trim();
  }
  return cleaned;
}

/**
 * Normalize a standalone Exercise item per Learn Alone Schema.
 * @param {Object} ex
 * @param {{ subjectId?: string, chapterId?: string }} [fallback]
 */
export function normalizeExercise(ex, fallback = {}) {
  const obj = ex && typeof ex === "object" ? ex : {};
  return {
    id: String(obj.id || "").trim(),
    subjectId: String(obj.subjectId || fallback.subjectId || "").trim(),
    chapterId: String(obj.chapterId || fallback.chapterId || "").trim(),
    title: String(obj.title || "Bài tập").trim(),
    problem: String(obj.problem || ""),
    stem: String(obj.stem || ""),
    subQuestions: Array.isArray(obj.subQuestions)
      ? obj.subQuestions
          .filter((sq) => sq && typeof sq === "object")
          .map((sq, idx) => ({
            id: String(sq.id || `sub-${idx + 1}`).trim(),
            label: String(sq.label || `(${String.fromCharCode(97 + idx)})`).trim(),
            prompt: String(sq.prompt || "").trim(),
            hint: String(sq.hint || "").trim(),
            solution: String(sq.solution || "").trim(),
          }))
          .filter((sq) => sq.prompt && sq.solution)
      : [],
    hint: String(obj.hint || ""),
    solution: String(obj.solution || ""),
    isCompleted: Boolean(obj.isCompleted),
    difficulty: ["foundation", "application", "advanced"].includes(obj.difficulty)
      ? obj.difficulty
      : "application",
    part: String(obj.part || "").trim(),
    partTitle: String(obj.partTitle || "").trim(),
    conceptTags: Array.isArray(obj.conceptTags) ? obj.conceptTags.map(String) : [],
    relatedLessonId: String(obj.relatedLessonId || "").trim(),
    relatedSectionId: String(obj.relatedSectionId || "").trim(),
  };
}
