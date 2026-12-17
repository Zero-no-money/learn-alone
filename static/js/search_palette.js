/**
 * Learn Alone — Global Command Palette Search (Ctrl+K / Cmd+K)
 * Indexes all courses, lessons, sections, H3 topics, formulas, and comparison concepts
 * for sub-second accent-insensitive Vietnamese search and direct section navigation.
 */

import { api } from "./api.js";
import { icon } from "./icons.js";
import { escapeHtml } from "./renderer.js";

let indexEntries = null;
let indexPromise = null;
let paletteEl = null;
let activeIdx = 0;
let currentResults = [];

function normalizeVi(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

function prettifyInlineLatex(str) {
  return String(str || "")
    .replace(/\$([^$]+)\$/g, (_, inner) =>
      inner
        .replace(/\\mathbb\{R\}/g, "ℝ")
        .replace(/\\mathbb\{P\}/g, "ℙ")
        .replace(/\\mathbb\{C\}/g, "ℂ")
        .replace(/\\perp/g, "⊥")
        .replace(/\\lambda/g, "λ")
        .replace(/\\beta/g, "β")
        .replace(/\\varepsilon/g, "ε")
        .replace(/\\times/g, "×")
        .replace(/\\cdot/g, "·")
        .replace(/\\text\{([^}]*)\}/g, "$1")
        .replace(/\\mathbf\{([^}]*)\}/g, "$1")
        .replace(/\\hat\{([^}]*)\}/g, "$1̂")
        .replace(/\^n\b/g, "ⁿ")
        .replace(/\^2\b/g, "²")
        .replace(/\^3\b/g, "³")
        .replace(/\^T\b/g, "ᵀ")
        .replace(/_\{?(\d+)\}?/g, "$1")
        .replace(/[{}]/g, "")
    )
    .replace(/\s+/g, " ")
    .trim();
}

function stripMarkdownNoise(md) {
  return prettifyInlineLatex(md)
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\\(mathbf|text|mathbb|begin|end|left|right|cdot|times|implies|iff|ne|le|ge)\b/g, " ")
    .replace(/[{}$\\*`#_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function buildSearchIndex() {
  if (indexEntries) return indexEntries;
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    const entries = [];
    const { courses } = await api.listCourses();

    for (const course of courses || []) {
      const courseTitle = course.title || course.id;

      // Index exams too so users can search exam names
      for (const ex of course.exams || []) {
        entries.push({
          kind: "exam",
          title: ex.title,
          subtitle: `${courseTitle} · Phòng thi (${ex.durationMinutes}p)`,
          href: `#/course/${encodeURIComponent(course.id)}/exam/${encodeURIComponent(ex.id)}`,
          keywords: normalizeVi(`${ex.title} ${courseTitle} de thi luyen de`),
          snippet: `${ex.questionCount} câu · Thang ${ex.totalPoints} điểm`,
        });
      }

      // Fetch each lesson JSON in parallel per course
      const lessonPromises = (course.lessons || []).map((l) =>
        api
          .getLesson(course.id, l.id)
          .then((res) => res.lesson)
          .catch(() => null)
      );
      const lessons = await Promise.all(lessonPromises);

      for (const lesson of lessons) {
        if (!lesson) continue;
        const cleanLessonTitle = String(lesson.title || "")
          .replace(/\s*\(\s*\d+(?:\.\d+)?(?:\s*[–—-]\s*\d+(?:\.\d+)?)?\s*\)\s*$/g, "")
          .trim();

        for (const sec of lesson.sections || []) {
          const href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}?section=${encodeURIComponent(sec.id)}`;
          const tags = (sec.conceptTags || []).join(" ");
          const blockTexts = (sec.blocks || []).map((b) => b.markdown || "").join("\n");
          const h3Matches = Array.from(blockTexts.matchAll(/^###\s+(.+)$/gm)).map((m) => m[1].trim());
          const plainSnippet = stripMarkdownNoise(blockTexts).slice(0, 150);

          entries.push({
            kind: "section",
            title: prettifyInlineLatex(sec.title),
            subtitle: `${courseTitle} · ${cleanLessonTitle}`,
            href,
            keywords: normalizeVi(`${sec.title} ${tags} ${h3Matches.join(" ")} ${blockTexts} ${cleanLessonTitle} ${courseTitle}`),
            snippet: h3Matches.length ? h3Matches.slice(0, 3).map(prettifyInlineLatex).join(" · ") : plainSnippet,
          });

          // Index individual H3 concepts/theorems inside the section for pinpoint discovery
          for (const h3 of h3Matches) {
            entries.push({
              kind: "topic",
              title: prettifyInlineLatex(h3),
              subtitle: `${prettifyInlineLatex(sec.title)} · ${courseTitle}`,
              href,
              keywords: normalizeVi(`${h3} ${sec.title} ${tags} ${courseTitle}`),
              snippet: `Mục ${prettifyInlineLatex(sec.title)}`,
            });
          }
        }

        // Index Comparison Matrix rows
        if (lesson.comparisonTable && Array.isArray(lesson.comparisonTable.rows)) {
          const firstSecId = lesson.sections?.[0]?.id || "";
          const href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}${firstSecId ? `?section=${encodeURIComponent(firstSecId)}` : ""}`;
          for (const row of lesson.comparisonTable.rows) {
            const concept = stripMarkdownNoise(row[0] || "");
            const details = stripMarkdownNoise(row.slice(1).join(" · "));
            if (!concept) continue;
            entries.push({
              kind: "compare",
              title: concept,
              subtitle: `Bảng đối chiếu · ${cleanLessonTitle}`,
              href,
              keywords: normalizeVi(`${concept} ${details} doi chieu so sanh ${courseTitle}`),
              snippet: details.slice(0, 130),
            });
          }
        }
      }
    }

    indexEntries = entries;
    return entries;
  })();

  return indexPromise;
}

function scoreEntry(entry, normQuery, tokens) {
  const normTitle = normalizeVi(entry.title);
  if (normTitle === normQuery) return 120;
  if (normTitle.startsWith(normQuery)) return 95;
  if (normTitle.includes(normQuery)) return 80;
  if (entry.keywords.includes(normQuery)) return 55;
  if (tokens.length > 1 && tokens.every((t) => entry.keywords.includes(t))) {
    const titleHits = tokens.filter((t) => normTitle.includes(t)).length;
    return 35 + titleHits * 12;
  }
  return 0;
}

function renderResultsList() {
  if (!paletteEl) return;
  const listEl = paletteEl.querySelector("#search-palette-list");
  if (!listEl) return;

  if (!currentResults.length) {
    listEl.innerHTML = `<div class="sp-empty">Không tìm thấy mục nào khớp từ khóa. Thử: <strong>trị riêng</strong>, <strong>PageRank</strong>, <strong>đồng dạng</strong>, <strong>Markov</strong>, <strong>Dijkstra</strong>...</div>`;
    return;
  }

  const kindMeta = {
    section: { label: "Mục học", cls: "sp-kind-sec" },
    topic: { label: "Khái niệm / Định lý", cls: "sp-kind-topic" },
    compare: { label: "Đối chiếu", cls: "sp-kind-cmp" },
    exam: { label: "Đề thi", cls: "sp-kind-exam" },
  };

  listEl.innerHTML = currentResults
    .map((item, idx) => {
      const km = kindMeta[item.kind] || kindMeta.section;
      return `
        <button type="button" class="sp-item ${idx === activeIdx ? "is-active" : ""}" data-sp-idx="${idx}">
          <div class="sp-item-top">
            <span class="sp-item-title">${escapeHtml(item.title)}</span>
            <span class="sp-kind-badge ${km.cls}">${km.label}</span>
          </div>
          <div class="sp-item-sub">${escapeHtml(item.subtitle)}</div>
          ${item.snippet ? `<div class="sp-item-snippet">${escapeHtml(item.snippet)}</div>` : ""}
        </button>
      `;
    })
    .join("");

  listEl.querySelectorAll(".sp-item").forEach((btn) => {
    btn.addEventListener("mouseenter", () => {
      activeIdx = Number(btn.dataset.spIdx) || 0;
      syncActiveClass();
    });
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.spIdx) || 0;
      selectResult(idx);
    });
  });
}

function syncActiveClass() {
  if (!paletteEl) return;
  paletteEl.querySelectorAll(".sp-item").forEach((el, idx) => {
    const isAct = idx === activeIdx;
    el.classList.toggle("is-active", isAct);
    if (isAct) el.scrollIntoView({ block: "nearest" });
  });
}

function selectResult(idx) {
  const item = currentResults[idx];
  if (!item) return;
  closeSearchPalette();
  window.location.hash = item.href;
}

async function runQuery(rawQuery) {
  const entries = await buildSearchIndex();
  const q = normalizeVi(rawQuery).trim();
  if (!q) {
    // Show quick featured sections by default
    currentResults = entries.filter((e) => e.kind === "section").slice(0, 8);
  } else {
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const entry of entries) {
      const s = scoreEntry(entry, q, tokens);
      if (s > 0) scored.push({ entry, s });
    }
    scored.sort((a, b) => b.s - a.s);
    // Deduplicate identical href+title
    const seen = new Set();
    currentResults = [];
    for (const x of scored) {
      const key = `${x.entry.href}::${x.entry.title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      currentResults.push(x.entry);
      if (currentResults.length >= 12) break;
    }
  }
  activeIdx = 0;
  renderResultsList();
}

function ensurePaletteDom() {
  if (paletteEl) return paletteEl;
  const wrap = document.createElement("div");
  wrap.id = "search-palette";
  wrap.className = "search-palette hidden";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-modal", "true");
  wrap.setAttribute("aria-label", "Tìm kiếm nhanh kiến thức");
  wrap.innerHTML = `
    <div class="sp-backdrop"></div>
    <div class="sp-modal">
      <div class="sp-input-row">
        ${icon("search")}
        <input id="search-palette-input" class="sp-input" type="text" autocomplete="off"
               placeholder="Tìm khái niệm, định lý, công thức (vd: trị riêng, PageRank, đồng dạng, Markov)..." />
        <kbd class="sp-esc-kbd">Esc</kbd>
      </div>
      <div id="search-palette-list" class="sp-list">
        <div class="sp-empty">Đang lập chỉ mục bài học...</div>
      </div>
      <div class="sp-footer">
        <span><kbd>↑</kbd> <kbd>↓</kbd> Di chuyển</span>
        <span><kbd>Enter</kbd> Nhảy tới bài</span>
        <span><kbd>Esc</kbd> Đóng</span>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);

  wrap.querySelector(".sp-backdrop")?.addEventListener("click", closeSearchPalette);

  const input = wrap.querySelector("#search-palette-input");
  input?.addEventListener("input", () => {
    runQuery(input.value);
  });
  input?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (currentResults.length) {
        activeIdx = (activeIdx + 1) % currentResults.length;
        syncActiveClass();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (currentResults.length) {
        activeIdx = (activeIdx - 1 + currentResults.length) % currentResults.length;
        syncActiveClass();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      selectResult(activeIdx);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeSearchPalette();
    }
  });

  paletteEl = wrap;
  return wrap;
}

export function isSearchPaletteOpen() {
  return Boolean(paletteEl && !paletteEl.classList.contains("hidden"));
}

export async function openSearchPalette() {
  const el = ensurePaletteDom();
  el.classList.remove("hidden");
  const input = el.querySelector("#search-palette-input");
  if (input) {
    input.value = "";
    input.focus();
  }
  await runQuery("");
}

export function closeSearchPalette() {
  if (!paletteEl) return;
  paletteEl.classList.add("hidden");
}

export function initGlobalSearchPalette() {
  ensurePaletteDom();

  // Global Ctrl+K / Cmd+K shortcut
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (isSearchPaletteOpen()) closeSearchPalette();
      else openSearchPalette();
    } else if (e.key === "Escape" && isSearchPaletteOpen()) {
      closeSearchPalette();
    }
  });

  // Delegated click listener for any search trigger button on Header
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-search]")) {
      e.preventDefault();
      openSearchPalette();
    }
  });
}
