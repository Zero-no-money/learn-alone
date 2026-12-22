import { api } from "./api.js";
import { icon } from "./icons.js";
import { resizeSmoothScroll } from "./motion_clock.js";
import { enhanceAcademicDom, escapeHtml, renderMarkdownHtml } from "./renderer.js";
import { cleanLessonTitle, normalizeInteractiveSpec } from "./schema.js";
import { hasHigherOverlayOpen } from "./ui_engine.js";

let initialized = false;
let currentState = { courseId: "", lessonId: "", sectionId: "" };

function getEls() {
  return {
    layout: document.getElementById("app-split-layout"),
    panel: document.getElementById("theory-panel"),
    backdrop: document.getElementById("theory-panel-backdrop"),
  };
}

export function isTheoryPanelOpen() {
  const { panel } = getEls();
  return Boolean(panel && !panel.classList.contains("hidden"));
}

export function closeTheoryPanel() {
  const { layout, panel, backdrop } = getEls();
  if (!panel) return;
  panel.classList.add("hidden");
  backdrop?.classList.add("hidden");
  layout?.classList.remove("is-theory-open");
  document.body.classList.remove("has-theory-panel");
  resizeSmoothScroll();
}

function parseLessonHref(href) {
  if (!href || typeof href !== "string") return null;
  const m = href.match(/^#\/course\/([^/?#]+)\/lesson\/([^/?#]+)(?:\?([^#]*))?/);
  if (!m) return null;
  const safeDecode = (s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  const params = new URLSearchParams(m[3] || "");
  return {
    courseId: safeDecode(m[1]),
    lessonId: safeDecode(m[2]),
    sectionId: params.get("section") || "",
  };
}

function renderPanelDiagrams(sec) {
  return (sec.diagrams || [])
    .map((d) => {
      const footerHtml = d.caption
        ? `<div class="diagram-footer">${icon("info")} <span>${escapeHtml(d.caption)}</span></div>`
        : "";
      if (d.kind === "mermaid") {
        return `
          <div class="diagram-card">
            <div class="diagram-header">
              <div class="diagram-title">${icon("layers")} <span>${escapeHtml(d.title || "Sơ đồ minh họa")}</span></div>
            </div>
            <div class="diagram-body">
              <div class="mermaid-box" data-mermaid-code="${escapeHtml(d.code || "")}">Sơ đồ Mermaid</div>
            </div>
            ${footerHtml}
          </div>`;
      }
      if (d.kind !== "svg") return "";
      const panels = Array.isArray(d.panels) && d.panels.length ? d.panels : null;
      const innerMarkup = panels
        ? `<div class="svg-subgrid cols-1">
            ${panels
              .map((p) => {
                const spec = normalizeInteractiveSpec(p);
                if (spec) {
                  const defIdx = spec.defaultIndex;
                  const defState = spec.states[defIdx];
                  const badgeText = defState.badge || p.badge || "";
                  const sliderHtml =
                    spec.mode === "slider-states"
                      ? `<div class="eigen-slider-control">
                           <span class="eigen-slider-bound">${escapeHtml(spec.states[0].label)}</span>
                           <input type="range" class="eigen-lambda-slider schema-state-slider" min="0" max="${spec.states.length - 1}" step="1" value="${defIdx}" aria-label="${escapeHtml(spec.label)}" />
                           <span class="eigen-slider-bound">${escapeHtml(spec.states[spec.states.length - 1].label)}</span>
                         </div>`
                      : "";
                  const presetBtnsHtml = spec.states
                    .map(
                      (st, idx) =>
                        `<button type="button" class="schema-state-btn ${idx === defIdx ? "is-active" : ""}" data-state-idx="${idx}">${escapeHtml(st.label)}</button>`
                    )
                    .join("");
                  return `
                    <div class="svg-subcard" data-interactive="schema-states" data-schema-spec="${escapeHtml(JSON.stringify(spec))}">
                      <div class="svg-subcard-title">
                        <div class="svg-subcard-title-row">
                          <span>${escapeHtml(p.title || "")}</span>
                          ${badgeText ? `<span class="svg-subcard-badge">${escapeHtml(badgeText)}</span>` : ""}
                        </div>
                        <div class="schema-control-bar">
                          <span class="eigen-slider-label">${escapeHtml(spec.label)} <strong class="eigen-lambda-val schema-state-val">${escapeHtml(defState.value)}</strong>${spec.unit ? ` ${escapeHtml(spec.unit)}` : ""}</span>
                          ${sliderHtml}
                          <div class="eigen-preset-bar" role="group" aria-label="${escapeHtml(spec.label)}">${presetBtnsHtml}</div>
                          ${defState.caption ? `<span class="schema-state-caption">${escapeHtml(defState.caption)}</span>` : `<span class="schema-state-caption hidden"></span>`}
                        </div>
                      </div>
                      <div class="svg-canvas">${defState.svg}</div>
                    </div>`;
                }
                const legacySliderHtml =
                  p.interactive === "eigen-r2"
                    ? `<div class="eigen-slider-bar">
                         <span class="eigen-slider-label">Hệ số trị riêng λ = <strong class="eigen-lambda-val">2.0</strong></span>
                         <div class="eigen-slider-control">
                           <span class="eigen-slider-bound">-2</span>
                           <input type="range" class="eigen-lambda-slider" min="-2" max="3" step="0.5" value="2" aria-label="Hệ số trị riêng lambda" />
                           <span class="eigen-slider-bound">3</span>
                         </div>
                         <div class="eigen-preset-bar" role="group" aria-label="Chọn nhanh giá trị λ">
                           <button type="button" class="eigen-preset-btn" data-lam="-1">λ = -1</button>
                           <button type="button" class="eigen-preset-btn" data-lam="0">λ = 0</button>
                           <button type="button" class="eigen-preset-btn" data-lam="1">λ = 1</button>
                           <button type="button" class="eigen-preset-btn is-active" data-lam="2">λ = 2</button>
                         </div>
                       </div>`
                    : "";
                return `
                  <div class="svg-subcard"${p.interactive ? ` data-interactive="${escapeHtml(p.interactive)}"` : ""}>
                    <div class="svg-subcard-title">
                      <div class="svg-subcard-title-row">
                        <span>${escapeHtml(p.title || "")}</span>
                        ${p.badge ? `<span class="svg-subcard-badge">${escapeHtml(p.badge)}</span>` : ""}
                      </div>
                      ${legacySliderHtml}
                    </div>
                    <div class="svg-canvas">${p.svg || ""}</div>
                  </div>`;
              })
              .join("")}
          </div>`
        : `<div class="svg-subcard"><div class="svg-canvas">${d.svg || ""}</div></div>`;

      return `
        <div class="diagram-card" data-diagram-kind="svg" data-caption="${escapeHtml(d.caption || d.title || "")}">
          <div class="diagram-header">
            <div class="diagram-title">${icon("layers")} <span>${escapeHtml(d.title || "Minh họa hình học")}</span></div>
            <button class="diagram-zoom-btn" type="button" title="Phóng to sơ đồ" aria-label="Phóng to sơ đồ">
              ${icon("maximize2")}
            </button>
          </div>
          <div class="diagram-body">${innerMarkup}</div>
          ${footerHtml}
        </div>`;
    })
    .join("");
}

function renderSectionBody(panel, course, lesson, sec) {
  const body = panel.querySelector(".theory-panel-body");
  if (!body || !sec) return;

  const secSwitcherHtml =
    (lesson.sections || []).length > 1
      ? `<div class="theory-panel-sections" role="tablist" aria-label="Chuyển mục trong bài">
           ${(lesson.sections || [])
             .map(
               (s) =>
                 `<button type="button" class="theory-sec-pill ${s.id === sec.id ? "is-active" : ""}" data-tp-sec="${escapeHtml(s.id)}">${escapeHtml(s.title)}</button>`
             )
             .join("")}
         </div>`
      : "";

  const slideBlocks = (sec.blocks || []).filter((b) => b.sourceType === "slide");
  const blocksHtml = slideBlocks
    .map(
      (blk) => `
        <div class="content-block slide" data-block-type="${escapeHtml(blk.type || "")}" data-block-title="${escapeHtml(blk.title || "")}">
          <div class="block-content-wrap md-body">${renderMarkdownHtml(blk.markdown)}</div>
        </div>`
    )
    .join("");

  const diagramsHtml = renderPanelDiagrams(sec);
  const tipsHtml =
    Array.isArray(sec.examTips) && sec.examTips.length
      ? `<div class="study-block block-warning theory-tips-card">
           <div class="study-block-header">
             <span class="study-block-title">${icon("lightbulb")} <span>Mẹo thi nhanh</span></span>
           </div>
           <ul class="theory-tips-list">
             ${sec.examTips.map((t) => `<li class="md-body">${renderMarkdownHtml(t)}</li>`).join("")}
           </ul>
         </div>`
      : "";

  body.dataset.courseId = course.id;
  body.dataset.lessonId = lesson.id;
  body.innerHTML = `
    ${secSwitcherHtml}
    <div class="theory-sec-heading">${escapeHtml(sec.title)}</div>
    <div class="theory-sec-blocks">
      ${blocksHtml}
      ${diagramsHtml}
      ${tipsHtml}
    </div>
  `;

  body.scrollTop = 0;
  enhanceAcademicDom(body);

  // Sync full-page link in header to active section
  const fullLink = panel.querySelector(".theory-panel-full-link");
  if (fullLink) {
    fullLink.href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lesson.id)}?section=${encodeURIComponent(sec.id)}`;
  }

  body.querySelectorAll(".theory-sec-pill[data-tp-sec]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextId = btn.dataset.tpSec;
      const nextSec = (lesson.sections || []).find((s) => s.id === nextId);
      if (!nextSec) return;
      currentState = { courseId: course.id, lessonId: lesson.id, sectionId: nextSec.id };
      renderSectionBody(panel, course, lesson, nextSec);
    });
  });
}

export async function openTheoryPanel({ courseId, lessonId, sectionId = "" }) {
  const { layout, panel, backdrop } = getEls();
  if (!panel || !courseId || !lessonId) return;

  currentState = { courseId, lessonId, sectionId };
  panel.classList.remove("hidden");
  backdrop?.classList.remove("hidden");
  layout?.classList.add("is-theory-open");
  document.body.classList.add("has-theory-panel");
  resizeSmoothScroll();

  panel.innerHTML = `
    <div class="theory-panel-header">
      <div class="theory-panel-heading">
        <span class="theory-panel-eyebrow">${icon("book")} Tham chiếu lý thuyết</span>
        <strong class="theory-panel-title">Đang mở nội dung…</strong>
      </div>
      <div class="theory-panel-actions">
        <button type="button" class="theory-panel-close" aria-label="Đóng bảng lý thuyết" title="Đóng (Esc)">×</button>
      </div>
    </div>
    <div class="theory-panel-body" data-lenis-prevent="true"></div>
  `;

  panel.querySelector(".theory-panel-close")?.addEventListener("click", closeTheoryPanel);

  try {
    const data = await api.getLesson(courseId, lessonId);
    // Guard against rapid switch race condition
    if (currentState.courseId !== courseId || currentState.lessonId !== lessonId) return;
    const { course, lesson, resolvedCourseId, resolvedLessonId } = data;
    const sections = lesson.sections || [];
    const targetSec =
      (sectionId && sections.find((s) => s.id === sectionId)) || sections[0] || null;
    if (!targetSec) throw new Error("Bài học chưa có mục lý thuyết.");

    const fullHref = `#/course/${encodeURIComponent(resolvedCourseId)}/lesson/${encodeURIComponent(resolvedLessonId)}?section=${encodeURIComponent(targetSec.id)}`;

    panel.innerHTML = `
      <div class="theory-panel-header">
        <div class="theory-panel-heading">
          <span class="theory-panel-eyebrow">${icon("book")} Tham chiếu lý thuyết</span>
          <strong class="theory-panel-title" title="${escapeHtml(cleanLessonTitle(lesson.title))}">${escapeHtml(cleanLessonTitle(lesson.title))}</strong>
        </div>
        <div class="theory-panel-actions">
          <a class="theory-panel-full-link" href="${fullHref}" data-full-lesson-nav="1" title="Mở toàn trang bài học">
            <span>Mở trang bài học</span>
            <span aria-hidden="true">↗</span>
          </a>
          <button type="button" class="theory-panel-close" aria-label="Đóng bảng lý thuyết" title="Đóng (Esc)">×</button>
        </div>
      </div>
      <div class="theory-panel-body" data-lenis-prevent="true"></div>
    `;

    panel.querySelector(".theory-panel-close")?.addEventListener("click", closeTheoryPanel);
    renderSectionBody(panel, course, lesson, targetSec);
    resizeSmoothScroll();
  } catch (err) {
    const body = panel.querySelector(".theory-panel-body");
    if (body) {
      body.innerHTML = `<div class="warning-banner">Không thể tải mục lý thuyết: ${escapeHtml(err?.message || "Lỗi không xác định")}</div>`;
    }
  }
}

export function initTheoryPanel() {
  if (initialized) return;
  initialized = true;

  const { backdrop } = getEls();
  backdrop?.addEventListener("click", closeTheoryPanel);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isTheoryPanelOpen() && !hasHigherOverlayOpen("drawer")) {
      e.preventDefault();
      closeTheoryPanel();
    }
  });

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    const targetEl = e.target.closest("a, button[data-theory-ref]");
    if (!targetEl) return;
    if (targetEl.dataset.fullLessonNav === "1") return;

    const appRoot = document.getElementById("app");
    if (!appRoot || !appRoot.contains(targetEl)) return;

    const isExplicitRef = targetEl.dataset.theoryRef === "1";
    const hash = window.location.hash || "#/";
    const inPracticeView =
      hash.startsWith("#/exercises") ||
      hash.startsWith("#/mistakes") ||
      /^#\/course\/[^/]+\/exam\//.test(hash);

    const href = targetEl.getAttribute("href") || "";
    const parsedFromHref = parseLessonHref(href);

    if (!isExplicitRef && !(inPracticeView && parsedFromHref)) return;

    const courseId = targetEl.dataset.courseId || parsedFromHref?.courseId || "";
    const lessonId = targetEl.dataset.lessonId || parsedFromHref?.lessonId || "";
    const sectionId = targetEl.dataset.sectionId || parsedFromHref?.sectionId || "";
    if (!courseId || !lessonId) return;

    e.preventDefault();
    e.stopPropagation();
    openTheoryPanel({ courseId, lessonId, sectionId });
  });
}
