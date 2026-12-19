/**
 * Learn Alone — Global Command Palette Search (Ctrl+K / Cmd+K)
 * Indexes all courses, lessons, sections, H3 topics, formulas, and comparison concepts
 * for sub-second accent-insensitive Vietnamese search and direct section navigation.
 */

import { api } from "./api.js";
import { exportStudyData, importStudyDataFromFile } from "./backup.js";
import { icon } from "./icons.js";
import { escapeHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";
import { getLearnOnly, setLearnOnly } from "./settings_modal.js";
import {
  getEffectsLock,
  getTactileSfx,
  notifyStateChange,
  setEffectsLock,
  setTactileSfx,
  trapFocusIn,
} from "./ui_engine.js";

let indexEntries = null;
let indexPromise = null;
let paletteEl = null;
let activeIdx = 0;
let currentResults = [];
let queryDebounceTimer = 0;
let releaseFocusTrap = null;

function safeGetFocusMode() {
  try {
    return localStorage.getItem("la_focus_mode_v1") === "1";
  } catch {
    return false;
  }
}

function expandMathAliases(str) {
  return String(str || "")
    .replace(/λ/g, " lambda tri rieng gia tri rien ")
    .replace(/∫/g, " tich phan integral ")
    .replace(/∂/g, " dao ham rieng ")
    .replace(/∞/g, " vo cuc infinity ")
    .replace(/⊥/g, " truc giao vuong goc ")
    .replace(/∑/g, " tong sigma ")
    .replace(/√/g, " can bac hai ")
    .replace(/≠/g, " khac ")
    .replace(/≤|≥/g, " bat dang thuc ")
    .replace(/\\det\b/g, " det dinh thuc ");
}

function normalizeVi(str) {
  return expandMathAliases(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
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
        const cleanedLessonTitle = cleanLessonTitle(lesson.title);

        for (const sec of lesson.sections || []) {
          const href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}?section=${encodeURIComponent(sec.id)}`;
          const tags = (sec.conceptTags || []).join(" ");
          const blockTexts = (sec.blocks || []).map((b) => b.markdown || "").join("\n");
          const examTips = Array.isArray(sec.examTips) ? sec.examTips : [];
          const recallText = Array.isArray(sec.activeRecall)
            ? sec.activeRecall.map((r) => `${r.question || ""} ${r.hint || ""}`).join(" ")
            : "";
          const h3Matches = Array.from(blockTexts.matchAll(/^###\s+(.+)$/gm)).map((m) => m[1].trim());
          const plainSnippet = stripMarkdownNoise(blockTexts).slice(0, 150);

          entries.push({
            kind: "section",
            title: prettifyInlineLatex(sec.title),
            subtitle: `${courseTitle} · ${cleanedLessonTitle}`,
            href,
            keywords: normalizeVi(`${sec.title} ${tags} ${h3Matches.join(" ")} ${blockTexts} ${examTips.join(" ")} ${recallText} ${cleanedLessonTitle} ${courseTitle}`),
            snippet: h3Matches.length ? h3Matches.slice(0, 3).map(prettifyInlineLatex).join(" · ") : plainSnippet,
          });

          // Index exam traps (bẫy đi thi) individually for instant lookup
          for (const tip of examTips) {
            const cleanTip = stripMarkdownNoise(tip);
            if (!cleanTip) continue;
            entries.push({
              kind: "trap",
              title: cleanTip.length > 72 ? `${cleanTip.slice(0, 72)}…` : cleanTip,
              subtitle: `Bẫy đi thi · ${prettifyInlineLatex(sec.title)}`,
              href,
              keywords: normalizeVi(`${tip} bay di thi loi sai ${sec.title} ${courseTitle}`),
              snippet: cleanTip.slice(0, 140),
            });
          }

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
              subtitle: `Bảng đối chiếu · ${cleanedLessonTitle}`,
              href,
              keywords: normalizeVi(`${concept} ${details} doi chieu so sanh ${courseTitle}`),
              snippet: details.slice(0, 130),
            });
          }
        }
      }
    }

    indexEntries = entries.map((e) => ({
      ...e,
      normTitle: normalizeVi(e.title),
    }));
    return indexEntries;
  })();

  return indexPromise;
}

function scoreEntry(entry, normQuery, tokens) {
  const normTitle = entry.normTitle || normalizeVi(entry.title);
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
    command: { label: "Lệnh nhanh", cls: "sp-kind-cmd" },
    section: { label: "Mục học", cls: "sp-kind-sec" },
    topic: { label: "Khái niệm / Định lý", cls: "sp-kind-topic" },
    trap: { label: "Bẫy đi thi", cls: "sp-kind-trap" },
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
  if (item.kind === "command" && typeof item.action === "function") {
    item.action();
    return;
  }
  window.location.hash = item.href;
}

function getQuickCommands() {
  const toast = (msg) => window.dispatchEvent(new CustomEvent("la:toast", { detail: msg }));
  return [
    {
      kind: "command",
      title: `⚡ ${getLearnOnly() ? "Tắt" : "Bật"} chế độ Trước giờ G (bảng 3 cột)`,
      subtitle: "Ẩn lời giải & thẻ lật để ôn lướt nhanh trước khi thi",
      keywords: normalizeVi("truoc gio g cram mode on nhanh learn only"),
      action: () => {
        const next = !getLearnOnly();
        setLearnOnly(next);
        notifyStateChange({ type: "cramMode", cramMode: next });
        toast(next ? "⚡ Đã bật chế độ Trước giờ G" : "Đã tắt chế độ Trước giờ G");
      },
    },
    {
      kind: "command",
      title: `🎯 ${safeGetFocusMode() ? "Tắt" : "Bật"} Chế độ Tập trung (Checkpoints)`,
      subtitle: "Mở khóa từng nhịp Khối 2–4 sau khi trả lời câu kiểm tra nhanh",
      keywords: normalizeVi("tap trung focus mode checkpoint mo khoa"),
      action: () => {
        const next = !safeGetFocusMode();
        try { localStorage.setItem("la_focus_mode_v1", next ? "1" : "0"); } catch {}
        notifyStateChange({ type: "focusMode", focusMode: next });
        toast(next ? "🎯 Đã bật Chế độ Tập trung" : "Đã tắt Chế độ Tập trung");
      },
    },
    {
      kind: "command",
      title: `📖 ${getEffectsLock() ? "Tắt" : "Bật"} Khóa hiệu ứng (Phím L)`,
      subtitle: "Giữ tĩnh nền, tắt nghiêng 3D để bôi đen & copy LaTeX êm tuyệt đối",
      keywords: normalizeVi("khoa hieu ung effects lock doc em tat chuyen dong"),
      action: () => {
        const next = setEffectsLock(!getEffectsLock());
        toast(next ? "📖 Đã khóa hiệu ứng (Phím L)" : "✨ Đã bật lại hiệu ứng không gian");
      },
    },
    {
      kind: "command",
      title: `${getTactileSfx() ? "🔇 Tắt" : "🔊 Bật"} Âm thanh cơ học`,
      subtitle: "Tiếng click siêu khẽ bằng Web Audio API khi kéo số / lật thẻ",
      keywords: normalizeVi("am thanh co hoc sfx click web audio"),
      action: () => {
        const next = setTactileSfx(!getTactileSfx());
        toast(next ? "🔊 Đã bật âm thanh cơ học" : "🔇 Đã tắt âm thanh cơ học");
      },
    },
    {
      kind: "command",
      title: "📝 Mở / Đóng Bảng nháp nhanh",
      subtitle: "Cửa sổ nháp tính định thức & ma trận (tự động lưu)",
      keywords: normalizeVi("nhap nhanh scratchpad bang nhap"),
      action: () => {
        document.getElementById("scratchpad-fab")?.click();
      },
    },
    {
      kind: "command",
      title: "⬇️ Xuất dữ liệu học (JSON Backup)",
      subtitle: "Tải về toàn bộ tiến độ, Sổ lỗi sai, lịch SRS & ghi chú nháp",
      keywords: normalizeVi("xuat du lieu backup export json sao luu"),
      action: () => {
        const count = exportStudyData();
        toast(`⬇️ Đã xuất ${count} mục dữ liệu học ra tệp JSON`);
      },
    },
    {
      kind: "command",
      title: "⬆️ Khôi phục dữ liệu học (JSON Restore)",
      subtitle: "Nhập tệp sao lưu .json để đồng bộ toàn bộ tiến độ",
      keywords: normalizeVi("khoi phuc du lieu import restore json nhap"),
      action: () => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.addEventListener("change", async () => {
          const f = input.files?.[0];
          if (!f) return;
          try {
            await importStudyDataFromFile(f);
            toast("⬆️ Khôi phục thành công — đang làm mới trang...");
            setTimeout(() => window.location.reload(), 650);
          } catch (err) {
            toast(`Lỗi khôi phục: ${err?.message || err}`);
          }
        });
        input.click();
      },
    },
  ];
}

async function runQuery(rawQuery) {
  const entries = await buildSearchIndex();
  const commands = getQuickCommands();
  const q = normalizeVi(rawQuery).trim();
  if (!q) {
    currentResults = [
      ...commands.slice(0, 4),
      ...entries.filter((e) => e.kind === "section").slice(0, 6),
    ];
  } else {
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const entry of [...commands, ...entries]) {
      const s = scoreEntry(entry, q, tokens);
      if (s > 0) scored.push({ entry, s });
    }
    scored.sort((a, b) => b.s - a.s);
    const seen = new Set();
    currentResults = [];
    for (const x of scored) {
      const key = `${x.entry.href || "cmd"}::${x.entry.title}`;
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
      <div id="search-palette-list" class="sp-list" data-lenis-prevent="true"></div>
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
    if (queryDebounceTimer) clearTimeout(queryDebounceTimer);
    queryDebounceTimer = setTimeout(() => runQuery(input.value), 80);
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
  }
  if (releaseFocusTrap) releaseFocusTrap();
  releaseFocusTrap = trapFocusIn(el.querySelector(".sp-modal"), {
    initialFocus: input,
    onEscape: closeSearchPalette,
  });
  await runQuery("");
}

export function closeSearchPalette() {
  if (!paletteEl) return;
  if (queryDebounceTimer) {
    clearTimeout(queryDebounceTimer);
    queryDebounceTimer = 0;
  }
  paletteEl.classList.add("hidden");
  if (releaseFocusTrap) {
    const rel = releaseFocusTrap;
    releaseFocusTrap = null;
    rel();
  }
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
