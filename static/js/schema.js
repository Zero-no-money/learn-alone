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
 * Strip redundant leading "Bước N:" prefix from a stepTitle since the UI renders
 * the numbered badge ("Bước 1", "Bước 2", ...) separately.
 * @param {string} title
 * @returns {string}
 */
function stripLeadingStepPrefix(title) {
  return String(title || "")
    .trim()
    .replace(/^\*{0,2}Bước\s+\d+\s*(?:[:.\-–—])?\s*/i, "")
    .replace(/^\*{1,2}|\*{1,2}$/g, "")
    .replace(/[:.\-–—]\s*$/, "")
    .trim();
}

/**
 * Verify that a math/markdown string has balanced $, { }, and \left/\right
 * before extracting it into a standalone finalAnswer block.
 * @param {string} text
 * @returns {boolean}
 */
function isBalancedMath(text) {
  const s = String(text || "");
  let singleDollars = 0;
  let displayPairs = 0;
  let braceDepth = 0;
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "$") {
      if (s[i + 1] === "$") {
        displayPairs += 1;
        i += 2;
        continue;
      }
      singleDollars += 1;
      i += 1;
      continue;
    }
    if (ch === "{") braceDepth += 1;
    else if (ch === "}") {
      braceDepth -= 1;
      if (braceDepth < 0) return false;
    }
    i += 1;
  }
  if (displayPairs % 2 !== 0 || singleDollars % 2 !== 0 || braceDepth !== 0) {
    return false;
  }
  const leftCount = (s.match(/\\left(?![a-zA-Z])/g) || []).length;
  const rightCount = (s.match(/\\right(?![a-zA-Z])/g) || []).length;
  return leftCount === rightCount;
}

/**
 * Split a markdown string on blank lines without splitting inside $$...$$ or \begin{...}...\end{...}.
 * @param {string} text
 * @returns {string[]}
 */
function splitParagraphsMathSafe(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const chunks = [];
  let buf = [];
  let inDisplay = false;
  let envDepth = 0;

  const flush = () => {
    const joined = buf.join("\n").trim();
    if (joined) chunks.push(joined);
    buf = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inDisplay && envDepth === 0 && trimmed === "") {
      flush();
      continue;
    }
    buf.push(line);

    // Track $$ toggles (ignore escaped \$)
    const clean = line.replace(/\\\$/g, "");
    const ddMatches = clean.match(/\$\$/g);
    if (ddMatches && ddMatches.length % 2 === 1) {
      inDisplay = !inDisplay;
    }
    const begins = (line.match(/\\begin\{[^}]+\}/g) || []).length;
    const ends = (line.match(/\\end\{[^}]+\}/g) || []).length;
    envDepth = Math.max(0, envDepth + begins - ends);
  }
  flush();
  return chunks;
}

/**
 * Split a chunk into individual step items if it contains top-level bullet items,
 * numbered steps, or explicit **Bước N** headers (keeping math blocks intact).
 * @param {string} chunk
 * @returns {string[]}
 */
function splitChunkIntoItems(chunk) {
  const lines = chunk.split("\n");
  const items = [];
  let buf = [];
  let inDisplay = false;
  let envDepth = 0;

  const flush = () => {
    const joined = buf.join("\n").trim();
    if (joined) items.push(joined);
    buf = [];
  };

  const isBoundaryLine = (line) => {
    if (/^\s*[-*]\s+/.test(line)) return true;
    if (/^\s*\d+[.)]\s+/.test(line)) return true;
    if (/^\s*\*\*Bước\s+\d+/i.test(line)) return true;
    return false;
  };

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (!inDisplay && envDepth === 0 && buf.length > 0 && isBoundaryLine(line)) {
      flush();
    }
    buf.push(line);

    const clean = line.replace(/\\\$/g, "");
    const ddMatches = clean.match(/\$\$/g);
    if (ddMatches && ddMatches.length % 2 === 1) {
      inDisplay = !inDisplay;
    }
    const begins = (line.match(/\\begin\{[^}]+\}/g) || []).length;
    const ends = (line.match(/\\end\{[^}]+\}/g) || []).length;
    envDepth = Math.max(0, envDepth + begins - ends);
  }
  flush();
  return items.map((it) => it.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").trim()).filter(Boolean);
}

/**
 * Extract an optional concise stepTitle from the start of a legacy step item.
 * @param {string} item
 * @returns {{ stepTitle: string, content: string }}
 */
function parseLegacyStepItem(item) {
  const text = String(item || "").trim();

  // Pattern 1: **Bước 1: ...** or **Lần 1:** or **Trường hợp 1:**
  let m = text.match(/^\*\*((?:Bước|Lần|Trường\s*hợp|Phần|Cách|Đặt|Tính|Tìm|Giải|Kiểm\s*tra|Kết\s*luận|Chiều)[^*]{0,70}?)\*\*\s*[:.\-–—]?\s*([\s\S]+)$/i);
  if (m && m[2].trim()) {
    const cleanedTitle = stripLeadingStepPrefix(m[1]);
    return { stepTitle: cleanedTitle, content: m[2].trim() };
  }

  // Pattern 2: Lead-in **Title:** content (only when title is short)
  m = text.match(/^\*\*([^*]{2,50}):\*\*\s*([\s\S]+)$/);
  if (m && m[2].trim() && !/^\([a-z0-9]+\)$/i.test(m[1].trim())) {
    return { stepTitle: stripLeadingStepPrefix(m[1]), content: m[2].trim() };
  }

  // Pattern 3: Inline math label like "$\lambda_1 = 0$: ..."
  m = text.match(/^(\$[^$\n]{1,36}\$)\s*:\s*([\s\S]+)$/);
  if (m && m[2].trim() && isBalancedMath(m[1]) && isBalancedMath(m[2])) {
    return { stepTitle: m[1].trim(), content: m[2].trim() };
  }

  return { stepTitle: "", content: text };
}

/**
 * Split a step whose body ends with a standalone $$...$$ equation so the transformation
 * line sits cleanly on its own step or keeps tight readability.
 * @param {Array<{ stepTitle: string, content: string }>} rawSteps
 * @returns {Array<{ stepTitle: string, content: string }>}
 */
function splitTrailingDisplayEquations(rawSteps) {
  const out = [];
  for (const st of rawSteps) {
    const lines = st.content.split("\n");
    // Only split if there is a clear prose lead line followed by a standalone $$...$$ block
    const firstDd = lines.findIndex((l) => l.trim().startsWith("$$"));
    if (firstDd > 0) {
      const head = lines.slice(0, firstDd).join("\n").trim();
      const tail = lines.slice(firstDd).join("\n").trim();
      if (head && tail && isBalancedMath(head) && isBalancedMath(tail)) {
        out.push({ stepTitle: st.stepTitle, content: head.replace(/:\s*$/, ".") });
        out.push({ stepTitle: "", content: tail });
        continue;
      }
    }
    out.push(st);
  }
  return out;
}

/**
 * Find the last top-level occurrence of '=' (outside braces, \left...\right, and environments).
 * @param {string} expr
 * @returns {number}
 */
function findLastTopLevelEquals(expr) {
  let depth = 0;
  let lastIdx = -1;
  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);
    else if (ch === "=" && depth === 0) {
      const prev = expr[i - 1] || "";
      const next = expr[i + 1] || "";
      if (prev !== "<" && prev !== ">" && prev !== "!" && next !== "=") {
        lastIdx = i;
      }
    }
  }
  return lastIdx;
}

/**
 * Safely extract a finalAnswer from a legacy markdown solution string.
 * @param {Array<{ stepTitle: string, content: string }>} steps
 * @returns {{ steps: Array<{ stepTitle: string, content: string }>, finalAnswer: string }}
 */
function extractLegacyFinalAnswer(steps) {
  if (!steps.length) return { steps: [], finalAnswer: "" };

  const working = steps.map((s) => ({ ...s }));
  const last = working[working.length - 1];
  const lastContent = last.content.trim();

  // Case A: Explicit standalone conclusion step (Đáp số / Kết luận / Vậy)
  const explicitFull = lastContent.match(
    /^(?:⇒|⟹|\\implies)?\s*\*{0,2}(?:Đáp\s*số|Kết\s*luận|Vậy)\s*:?\*{0,2}\s*([\s\S]+)$/i
  );
  if (explicitFull && explicitFull[1].trim() && isBalancedMath(explicitFull[1])) {
    const ans = explicitFull[1].trim().replace(/^\*{1,2}|\*{1,2}$/g, "").trim();
    if (working.length > 1) {
      working.pop();
      return { steps: working, finalAnswer: ans };
    }
  }

  // Case B: Trailing explicit conclusion inside the last step (e.g. "...\nVậy $I = ...$")
  const explicitLine = lastContent.match(
    /^([\s\S]+?)\n\s*(?:⇒|⟹|\\implies)?\s*\*{0,2}(?:Đáp\s*số|Kết\s*luận|Vậy)\s*:?\*{0,2}\s*([\s\S]+)$/i
  );
  if (
    explicitLine &&
    explicitLine[1].trim() &&
    explicitLine[2].trim() &&
    isBalancedMath(explicitLine[1]) &&
    isBalancedMath(explicitLine[2])
  ) {
    last.content = explicitLine[1].trim();
    return { steps: working, finalAnswer: explicitLine[2].trim() };
  }

  // Case C: Standalone trailing display equation $$...$$ containing \implies or =
  const ddMatches = Array.from(lastContent.matchAll(/\$\$([\s\S]+?)\$\$/g));
  if (ddMatches.length > 0) {
    const m = ddMatches[ddMatches.length - 1];
    const inner = m[1].trim();
    const isAtEnd = lastContent.slice(m.index + m[0].length).replace(/[.\s]+$/, "") === "";
    if (isAtEnd && inner && !/\\begin\{(cases|align|aligned|array|gather)/.test(inner)) {
      let candidate = "";
      const impliesParts = inner.split(/\\implies|\\Longrightarrow|\\Rightarrow|⇒|⟹/);
      if (impliesParts.length > 1) {
        candidate = impliesParts[impliesParts.length - 1].trim().replace(/\.$/, "").trim();
      } else if (working.length >= 1) {
        const eqIdx = findLastTopLevelEquals(inner);
        if (eqIdx > 0) {
          const rhs = inner.slice(eqIdx + 1).trim().replace(/\.$/, "").trim();
          const lhsHead = inner.slice(0, inner.indexOf("=")).trim();
          if (rhs && rhs.length <= 160 && lhsHead && lhsHead.length <= 80 && !lhsHead.includes("\\int")) {
            candidate = `${lhsHead} = ${rhs}`;
          } else if (rhs && rhs.length <= 160) {
            candidate = rhs;
          }
        }
      }
      if (candidate) {
        const wrapped = `$$${candidate}$$`;
        if (isBalancedMath(wrapped)) {
          return { steps: working, finalAnswer: wrapped };
        }
      }
    }
  }

  return { steps: working, finalAnswer: "" };
}

/**
 * Check whether a raw solution field (string or { steps, finalAnswer }) contains content.
 * @param {*} raw
 * @returns {boolean}
 */
export function hasSolutionContent(raw) {
  if (typeof raw === "string") return raw.trim().length > 0;
  if (raw && typeof raw === "object") {
    const hasSteps = Array.isArray(raw.steps) && raw.steps.some((s) => s && String(s.content || "").trim());
    const hasFinal = String(raw.finalAnswer || "").trim().length > 0;
    return hasSteps || hasFinal;
  }
  return false;
}

/**
 * Normalize an exercise or sub-question solution (structured object OR legacy markdown string)
 * into canonical { steps: [{ stepTitle, content }], finalAnswer }.
 * @param {*} raw
 * @returns {{ steps: Array<{ stepTitle: string, content: string }>, finalAnswer: string }}
 */
export function normalizeSolution(raw) {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const steps = (Array.isArray(raw.steps) ? raw.steps : [])
      .filter((s) => s && typeof s === "object" && String(s.content || "").trim())
      .map((s) => ({
        stepTitle: stripLeadingStepPrefix(s.stepTitle || ""),
        content: String(s.content || "").trim(),
      }));
    const finalAnswer = String(raw.finalAnswer || "").trim();
    if (steps.length === 0 && finalAnswer) {
      return { steps: [{ stepTitle: "", content: finalAnswer }], finalAnswer: "" };
    }
    return { steps, finalAnswer };
  }

  const text = String(raw || "").replace(/\r\n/g, "\n").trim();
  if (!text) return { steps: [], finalAnswer: "" };

  const chunks = splitParagraphsMathSafe(text);
  const rawItems = [];
  for (const ch of chunks) {
    const items = splitChunkIntoItems(ch);
    rawItems.push(...items);
  }

  let steps = rawItems.map(parseLegacyStepItem).filter((s) => s.content.trim());
  steps = splitTrailingDisplayEquations(steps);

  // Final safety check: if any split produced unbalanced math, fall back to keeping raw text in 1 step
  const anyUnbalanced = steps.some((s) => !isBalancedMath(s.content) || !isBalancedMath(s.stepTitle));
  if (anyUnbalanced || steps.length === 0) {
    steps = [{ stepTitle: "", content: text }];
  }

  return extractLegacyFinalAnswer(steps);
}

/**
 * Convert a structured or legacy solution into clean Markdown (for Sổ lỗi sai, copy, etc.).
 * @param {*} raw
 * @returns {string}
 */
export function solutionToMarkdown(raw) {
  if (typeof raw === "string") return raw.trim();
  const norm = normalizeSolution(raw);
  const parts = norm.steps.map((s, idx) => {
    const head = s.stepTitle ? `**Bước ${idx + 1} — ${s.stepTitle}:**` : `**Bước ${idx + 1}:**`;
    return `${head}\n${s.content}`;
  });
  if (norm.finalAnswer) {
    parts.push(`**Đáp số:**\n${norm.finalAnswer}`);
  }
  return parts.join("\n\n");
}

/**
 * Normalize a standalone Exercise item per Learn Alone Schema.
 * @param {Object} ex
 * @param {{ subjectId?: string, chapterId?: string }} [fallback]
 */
function normalizeExerciseDiagram(diag) {
  if (!diag || typeof diag !== "object" || Array.isArray(diag)) return null;
  const svg = typeof diag.svg === "string" && diag.svg.trim().includes("<svg") ? diag.svg : "";
  const assetPath = typeof diag.assetPath === "string" ? diag.assetPath.trim() : "";
  if (!svg && !assetPath) return null;
  return {
    title: String(diag.title || "").trim(),
    svg,
    assetPath,
    caption: String(diag.caption || "").trim(),
  };
}

export function normalizeExercise(ex, fallback = {}) {
  const obj = ex && typeof ex === "object" ? ex : {};
  const normRawSol = (sol) =>
    sol && typeof sol === "object" && !Array.isArray(sol)
      ? normalizeSolution(sol)
      : String(sol || "");
  return {
    id: String(obj.id || "").trim(),
    subjectId: String(obj.subjectId || fallback.subjectId || "").trim(),
    chapterId: String(obj.chapterId || fallback.chapterId || "").trim(),
    title: String(obj.title || "Bài tập").trim(),
    problem: String(obj.problem || ""),
    stem: String(obj.stem || ""),
    diagram: normalizeExerciseDiagram(obj.diagram),
    subQuestions: Array.isArray(obj.subQuestions)
      ? obj.subQuestions
          .filter((sq) => sq && typeof sq === "object")
          .map((sq, idx) => ({
            id: String(sq.id || `sub-${idx + 1}`).trim(),
            label: String(sq.label || `(${String.fromCharCode(97 + idx)})`).trim(),
            prompt: String(sq.prompt || "").trim(),
            diagram: normalizeExerciseDiagram(sq.diagram),
            hint: String(sq.hint || "").trim(),
            solution: normRawSol(sq.solution),
          }))
          .filter((sq) => sq.prompt && hasSolutionContent(sq.solution))
      : [],
    hint: String(obj.hint || ""),
    solution: normRawSol(obj.solution),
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
