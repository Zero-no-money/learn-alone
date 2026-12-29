/**
 * Learn Alone — Hierarchical Exercises Hub ("Bài tập")
 * Mirrors Subject -> Chapter -> Exercise Cards structure cleanly:
 *   1. Hub (#/exercises): Subject cards listing all chapters & exercise progress
 *   2. Subject (#/exercises/subject/:slug): Chapters inside a Subject
 *   3. Chapter (#/exercises/course/:courseId): Exercises inside a Chapter (or clean Empty State)
 */

import { getPracticeItems } from "./practice.js";
import { api } from "./api.js";
import { celebrate, touchStudyDay } from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { enhanceKatexBoxes, escapeHtml, fitKatexBoxesIn, openSvgLightbox, renderMarkdownHtml } from "./renderer.js";
import { normalizeSolution } from "./schema.js";
import { groupCoursesBySubject } from "./subjects.js";

const DIFF_META = {
  foundation: { label: "Nền tảng", cls: "tag-success" },
  application: { label: "Vận dụng", cls: "tag-primary" },
  advanced: { label: "Nâng cao", cls: "tag-warning" },
};

const EXERCISE_IMPORT_NOTE =
  "Chỉ bóc tách file bài tập đính kèm và tự biên soạn lời giải chi tiết từng bước ({ steps: [{ stepTitle, content }], finalAnswer }) vào exercises.json của chương này, không làm tắt phép biến đổi trung gian, giữ nguyên Bài học và Đề luyện hiện có.";

function renderInlineMarkdown(md) {
  const html = renderMarkdownHtml(md || "");
  return html.replace(/^\s*<p>([\s\S]*)<\/p>\s*$/i, "$1");
}

function renderExerciseDiagramHtml(diag, fallbackTitle = "Minh họa hình học") {
  if (!diag || typeof diag !== "object") return "";
  const hasSvg = typeof diag.svg === "string" && diag.svg.trim().includes("<svg");
  if (!hasSvg) return "";
  const title = diag.title || fallbackTitle || "Minh họa hình học";
  const caption = diag.caption || "";
  return `
    <div class="ex-diagram-card" data-caption="${escapeHtml(caption || title)}">
      <div class="ex-diagram-head">
        <span class="ex-diagram-title">${icon("layers")} <span>${escapeHtml(title)}</span></span>
        <button type="button" class="diagram-zoom-btn ex-diagram-zoom" title="Phóng to hình minh họa" aria-label="Phóng to hình minh họa">
          ${icon("maximize2")}
        </button>
      </div>
      <div class="svg-canvas" title="Bấm để phóng to">${diag.svg}</div>
      ${caption ? `<div class="diagram-footer">${icon("info")} <span>${escapeHtml(caption)}</span></div>` : ""}
    </div>`;
}

function renderStepHtml(step, idx) {
  return `
    <li class="ex-sol-step">
      <div class="ex-sol-step-head">
        <span class="ex-sol-step-num">Bước ${idx + 1}.</span>
        ${step.stepTitle ? `<span class="ex-sol-step-title">${renderInlineMarkdown(step.stepTitle)}</span>` : ""}
      </div>
      <div class="ex-sol-step-body md-body">${renderMarkdownHtml(step.content)}</div>
    </li>`;
}

// A page is one step or the final answer. Only typeset the page in view.
export function renderStructuredSolutionHtml({ steps, finalAnswer }, page) {
  const full = page === "full";
  if (page === undefined || (!steps.length && !finalAnswer)) return "";
  const stepsHtml = full
    ? steps.map(renderStepHtml).join("")
    : steps[page] ? renderStepHtml(steps[page], page) : "";

  const finalHtml = finalAnswer && (full || page === steps.length)
    ? `
      <div class="ex-final-answer-box">
        <div class="ex-final-answer-label">${icon("checkCircle")} <span>Đáp số</span></div>
        <div class="ex-final-answer-body md-body">${renderMarkdownHtml(finalAnswer)}</div>
      </div>`
    : "";

  const content = `<div class="ex-sol-structured">
    ${stepsHtml ? `<ol class="ex-sol-steps">${stepsHtml}</ol>` : ""}
    ${finalHtml}
  </div>`;
  if (full) return content;

  const count = steps.length + Number(Boolean(finalAnswer));
  const last = page === count - 1;
  const nextLabel = last ? "Làm lại" : page + 1 === steps.length ? "Đáp số" : "Tiếp";
  return `
    <div class="ex-guide">
      <div class="ex-guide-bar">
        <div class="ex-guide-meter">
          <span>${page === steps.length ? "Đáp số" : `Bước ${page + 1}/${steps.length}`}</span>
          <span class="ex-guide-track" aria-hidden="true">
            ${steps.map((_, i) => `<i class="${i <= page ? "is-revealed" : ""}"></i>`).join("")}
          </span>
        </div>
        <button type="button" class="btn btn-secondary btn-xs" data-guide-back title="Bước trước (←)" ${page === 0 ? "disabled" : ""}>
          ${icon("arrowLeft")} Trước
        </button>
        <button type="button" class="btn btn-primary btn-xs" data-guide-next title="${last ? "Làm lại từ đầu" : "Xem tiếp (→)"}">
          ${nextLabel} ${icon(last ? "refresh" : "chevronRight")}
        </button>
      </div>
      ${content}
    </div>`;
}

export async function renderExercisesView(
  root,
  { viewMode = "hub", practiceIds = [], subjectSlug = "", courseId = "", showToast, refreshMistakeBadge }
) {
  try {
    const { courses } = await api.listCourses();
    const subjects = groupCoursesBySubject(courses);

    // ------------------------------------------------------------------
    // TIER 1: HUB (#/exercises) — All Subjects -> All Chapters
    // ------------------------------------------------------------------
    if (viewMode === "hub") {
      const totalEx = subjects.reduce((acc, s) => acc + (s.totalExercises || 0), 0);
      const doneEx = subjects.reduce((acc, s) => acc + (s.completedExercises || 0), 0);
      const pctEx = totalEx > 0 ? Math.round((doneEx / totalEx) * 100) : 0;

      const cardsHtml = subjects.length
        ? subjects
            .map((subj) => {
              const badgeHtml =
                subj.totalExercises > 0
                  ? `<span class="tag tag-primary">${subj.completedExercises}/${subj.totalExercises} bài (${subj.exercisePct}%)</span>`
                  : `<span class="tag ex-empty-pill">Chưa có bài tập</span>`;

              const chapRows = subj.chapters
                .map((ch) => {
                  const statusHtml =
                    ch.exerciseCount > 0
                      ? `<span class="ex-hub-chap-stat">${ch.completedExercisesCount}/${ch.exerciseCount} câu</span>
                         <span class="ex-hub-chap-pct">${ch.exercisePct}%</span>`
                      : `<span class="ex-empty-pill">Chưa có bài tập</span>`;
                  return `
                    <a class="ex-hub-chap-row" href="#/exercises/course/${encodeURIComponent(ch.id)}">
                      <span class="ex-hub-chap-name">${escapeHtml(ch.chapterTitle)}</span>
                      ${statusHtml}
                    </a>`;
                })
                .join("");

              return `
                <article class="card ex-hub-card">
                  <div class="ex-hub-head">
                    <div class="ex-hub-title-row">
                      <h2 class="ex-hub-subj-title">${escapeHtml(subj.title)}</h2>
                    </div>
                    ${badgeHtml}
                  </div>
                  <div class="progress-track" aria-hidden="true">
                    <div class="progress-fill" style="width:${subj.exercisePct}%"></div>
                  </div>
                  <div class="ex-hub-chap-list">${chapRows}</div>
                  <div class="ex-hub-foot">
                    <a class="btn btn-primary btn-xs" href="#/exercises/subject/${encodeURIComponent(subj.slug)}">
                      ${icon("checkSquare")} <span>Vào kho bài tập môn này →</span>
                    </a>
                  </div>
                </article>`;
            })
            .join("")
        : `<div class="empty-box">Chưa có môn học nào trong hệ thống.</div>`;

      root.innerHTML = `<div class="page-enter">
        <div class="ex-hero-card">
          <div class="ex-hero-top">
            <div>
              <a class="subject-back-link" href="#/">${icon("arrowLeft")} Trang chủ</a>
              <h1 class="ex-hero-title">${icon("checkSquare")} Kho Bài tập theo Môn &amp; Chương</h1>
              <p class="ex-hero-sub">Bài tập tách riêng theo môn và chương, kèm lời giải chi tiết từng bước và đáp số.</p>
            </div>
            <div class="ex-hero-stat">
              <span class="ex-stat-big">${totalEx > 0 ? `${doneEx}/${totalEx} bài (${pctEx}%)` : "Kho đang trống"}</span>
              <div class="progress-track" style="width:170px;">
                <div class="progress-fill" style="width:${pctEx}%"></div>
              </div>
              <button type="button" id="ex-hub-import-btn" class="btn btn-primary btn-xs">
                ${icon("plus")} <span>Nạp file bài tập</span>
              </button>
            </div>
          </div>
        </div>

        <div class="ex-hub-grid">${cardsHtml}</div>
      </div>`;

      root.querySelector("#ex-hub-import-btn")?.addEventListener("click", () => {
        openNewPromptModal({ courses, defaultTab: "update", showToast });
      });
      return;
    }

    // ------------------------------------------------------------------
    // TIER 2: SUBJECT (#/exercises/subject/:slug) — Chapters of Subject
    // ------------------------------------------------------------------
    if (viewMode === "subject") {
      const subject = subjects.find((s) => s.slug === subjectSlug);
      if (!subject) {
        root.innerHTML = `
          <div class="page-enter">
            <div class="breadcrumb"><a href="#/exercises">${icon("arrowLeft")} Kho Bài tập</a></div>
            <div class="warning-banner">Không tìm thấy kho bài tập của môn học này.</div>
          </div>`;
        return;
      }

      const chaptersHtml = subject.chapters.length
        ? subject.chapters
            .map((ch) => {
              const hasEx = (ch.exerciseCount || 0) > 0;
              const done = ch.completedExercisesCount || 0;
              const total = ch.exerciseCount || 0;
              const pct = ch.exercisePct || 0;
              const isFullDone = hasEx && pct >= 100;

              return `
                <section class="ex-chap-card ${isFullDone ? "is-chapter-done" : ""}" data-chapter-id="${escapeHtml(ch.id)}">
                  ${
                    isFullDone
                      ? `<div class="chapter-ink-stamp" aria-label="Hoàn thành bài tập chương"><span>HOÀN THÀNH ★</span></div>`
                      : ""
                  }
                  <div class="ex-chap-card-head">
                    <div>
                      <h2 class="ex-chapter-title">${escapeHtml(ch.chapterTitle)}</h2>
                      <span class="ex-chapter-sub">
                        ${hasEx ? `${done}/${total} bài tập đã làm (${pct}%)` : "Chưa có bài tập nào"}
                      </span>
                    </div>
                    <div class="ex-chap-card-actions">
                      <div class="progress-track ex-chap-track" aria-hidden="true">
                        <div class="progress-fill" style="width:${pct}%"></div>
                      </div>
                      ${
                        hasEx
                          ? `<a class="btn btn-primary btn-xs" href="#/exercises/course/${encodeURIComponent(ch.id)}">
                               ${icon("checkSquare")} <span>Làm bài tập chương này →</span>
                             </a>`
                          : `<button type="button"
                                     class="btn btn-primary btn-xs btn-chap-import-ex"
                                     data-course-id="${escapeHtml(ch.id)}">
                               ${icon("plus")} <span>Nạp file bài tập</span>
                             </button>
                             <a class="btn btn-secondary btn-xs" href="#/exercises/course/${encodeURIComponent(ch.id)}">
                               <span>Mở trang chương</span>
                             </a>`
                      }
                    </div>
                  </div>
                  ${
                    hasEx
                      ? ""
                      : `<p class="ex-chap-card-empty">Chương này chưa có bài tập. Đính kèm file PDF bài tập để AI tự động bóc tách và biên soạn lời giải chi tiết.</p>`
                  }
                </section>`;
            })
            .join("")
        : `<div class="empty-box">Môn học này chưa có chương nào.</div>`;

      root.innerHTML = `<div class="page-enter">
        <div class="subject-hero-card">
          <div class="subject-hero-top">
            <div>
              <a class="subject-back-link" href="#/exercises">${icon("arrowLeft")} Kho Bài tập</a>
              <h1 class="subject-hero-title">${escapeHtml(subject.title)} — Bài tập</h1>
              <p class="subject-hero-sub">
                ${subject.chapters.length} chương · ${
                  subject.totalExercises > 0
                    ? `${subject.completedExercises}/${subject.totalExercises} bài tập hoàn thành (${subject.exercisePct}%)`
                    : "Chưa có bài tập được nạp"
                }
              </p>
            </div>
            <div class="subject-hero-actions">
              <div class="subject-progress-box">
                <span>Tiến độ bài tập</span>
                <strong>${subject.exercisePct}%</strong>
                <div class="progress-track" style="width:160px;">
                  <div class="progress-fill" style="width:${subject.exercisePct}%"></div>
                </div>
              </div>
              <a class="btn btn-secondary btn-sm" href="#/subject/${encodeURIComponent(subject.slug)}">
                ${icon("book")} <span>Xem bài học môn này</span>
              </a>
            </div>
          </div>
        </div>

        <div class="ex-chapters-list">${chaptersHtml}</div>
      </div>`;

      root.querySelectorAll(".btn-chap-import-ex").forEach((btn) => {
        btn.addEventListener("click", () => {
          openNewPromptModal({
            courses,
            defaultTab: "update",
            defaultSubjectSlug: subject.slug,
            defaultCourseId: btn.dataset.courseId || "",
            defaultNote: EXERCISE_IMPORT_NOTE,
            showToast,
          });
        });
      });
      return;
    }

    // ------------------------------------------------------------------
    // TIER 3: CHAPTER (#/exercises/course/:courseId) — Exercises in Chapter
    // ------------------------------------------------------------------
    const ownerSubject = subjects.find((s) => s.chapters.some((c) => c.id === courseId));
    const chapter = ownerSubject?.chapters.find((c) => c.id === courseId);

    if (!ownerSubject || !chapter) {
      root.innerHTML = `
        <div class="page-enter">
          <div class="breadcrumb"><a href="#/exercises">${icon("arrowLeft")} Kho Bài tập</a></div>
          <div class="warning-banner">Không tìm thấy chương bài tập này.</div>
        </div>`;
      return;
    }

    let pkg = { subjectId: ownerSubject.slug, chapterId: chapter.id, exercises: [], pinnedIds: [] };
    if ((chapter.exerciseCount || 0) > 0 || chapter.exercisesFile) {
      pkg = await api
        .getExercises(chapter.id)
        .catch(() => ({ subjectId: ownerSubject.slug, chapterId: chapter.id, exercises: [], pinnedIds: [] }));
    }

    // Preserve each question's view across filters, completion and chapter repaints.
    const practice = getPracticeItems(pkg.exercises, practiceIds);
    let current = Math.max(0, practice.findIndex(ex => !ex.isCompleted));
    const solutionPages = new Map(); // key → "full" | zero-based page, absent when closed
    const collapsedParts = new Set();
    const collapsedCards = new Set();
    let partsInitialized = false;
    let statusFilter = "all"; // all | pending | done
    let partFilter = "all"; // all | "7.1" | "7.2" | "Phần 1" | ...

    const resolveExercisePart = (ex) => {
      if (ex.part) {
        return { key: ex.part, title: ex.partTitle || `Phần ${ex.part}` };
      }
      const m = String(ex.title || "").match(/^(Phần\s+\d+)/i);
      if (m) {
        return { key: m[1], title: m[1] };
      }
      return { key: "", title: "" };
    };

    const paintChapter = () => {
      const allEx = pkg.exercises || [];
      const total = allEx.length;
      const done = allEx.filter((e) => e.isCompleted).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;

      const solutions = new Map();

      const partMap = new Map();
      allEx.forEach((ex) => {
        const rp = resolveExercisePart(ex);
        if (!rp.key) return;
        if (!partMap.has(rp.key)) {
          partMap.set(rp.key, {
            key: rp.key,
            title: rp.title,
            total: 0,
            done: 0,
          });
        }
        const entry = partMap.get(rp.key);
        entry.total += 1;
        if (ex.isCompleted) entry.done += 1;
      });
      const parts = Array.from(partMap.values());
      const hasMultipleParts = parts.length >= 2;
      if (!partsInitialized && hasMultipleParts) {
        partsInitialized = true;
        if (parts.length >= 3 && total >= 25) {
          parts.slice(1).forEach((p) => collapsedParts.add(p.key));
        }
      }
      if (hasMultipleParts && partFilter !== "all" && !partMap.has(partFilter)) {
        partFilter = "all";
      }
      const allPartsCollapsed =
        hasMultipleParts && parts.every((p) => collapsedParts.has(p.key));

      const breadcrumbHtml = `
        <nav class="ex-breadcrumb" aria-label="Đường dẫn">
          <a href="#/exercises">${icon("checkSquare")} Kho Bài tập</a>
          <span aria-hidden="true">/</span>
          <a href="#/exercises/subject/${encodeURIComponent(ownerSubject.slug)}">${escapeHtml(ownerSubject.title)}</a>
          <span aria-hidden="true">/</span>
          <span>${escapeHtml(chapter.chapterTitle)}</span>
        </nav>`;

      const theoryHref = chapter.firstLessonId
        ? `#/course/${encodeURIComponent(chapter.id)}/lesson/${encodeURIComponent(chapter.firstLessonId)}`
        : `#/subject/${encodeURIComponent(ownerSubject.slug)}`;

      const headerHtml = `
        <div class="ex-hero-card">
          ${breadcrumbHtml}
          <div class="ex-hero-top">
            <div>
              <h1 class="ex-hero-title">${escapeHtml(chapter.chapterTitle)}</h1>
              <p class="ex-hero-sub">${escapeHtml(ownerSubject.title)} · ${
                total > 0 ? `${done}/${total} bài tập đã hoàn thành (${pct}%)` : "Chưa có bài tập nào được nạp"
              }</p>
            </div>
            <div class="ex-hero-stat">
              ${
                total > 0 && pct >= 100
                  ? `<span class="chapter-complete-stamp" aria-label="Hoàn thành bài tập chương">HOÀN THÀNH ★</span>`
                  : ""
              }
              <span class="ex-stat-big">${total > 0 ? `${done}/${total} bài (${pct}%)` : "0 bài tập"}</span>
              <div class="progress-track" style="width:170px;">
                <div class="progress-fill" style="width:${pct}%"></div>
              </div>
              <a class="btn btn-secondary btn-xs"
                 ${chapter.firstLessonId ? `data-theory-ref="1" data-course-id="${escapeHtml(chapter.id)}" data-lesson-id="${escapeHtml(chapter.firstLessonId)}"` : ""}
                 href="${theoryHref}">
                ${icon("book")} <span>Xem lý thuyết chương này</span>
              </a>
            </div>
          </div>
          ${
            total > 0
              ? `<div class="ex-controls-bar">
                   ${
                     hasMultipleParts
                       ? `<div class="ex-part-pills" role="group" aria-label="Lọc theo phần bài tập">
                            <button type="button" class="ex-part-pill ${partFilter === "all" ? "is-active" : ""}" data-part="all">Tất cả phần (${total})</button>
                            ${parts
                              .map(
                                (p) =>
                                  `<button type="button" class="ex-part-pill ${partFilter === p.key ? "is-active" : ""}" data-part="${escapeHtml(p.key)}" title="${escapeHtml(p.title)}">${escapeHtml(p.key)} (${p.done}/${p.total})</button>`
                              )
                              .join("")}
                          </div>`
                       : ""
                   }
                   <div class="ex-status-pills" role="group" aria-label="Lọc theo trạng thái">
                     <button type="button" class="ex-status-pill ${statusFilter === "all" ? "is-active" : ""}" data-status="all">Tất cả (${total})</button>
                     <button type="button" class="ex-status-pill ${statusFilter === "pending" ? "is-active" : ""}" data-status="pending">Chưa làm (${total - done})</button>
                     <button type="button" class="ex-status-pill ${statusFilter === "done" ? "is-active" : ""}" data-status="done">Đã xong (${done})</button>
                     ${
                       hasMultipleParts && partFilter === "all"
                         ? `<button type="button" class="btn btn-ghost btn-xs ex-collapse-all-parts-btn" data-all-collapsed="${allPartsCollapsed ? "1" : "0"}">
                              ${icon("chevronDown")} <span>${allPartsCollapsed ? "Mở rộng tất cả" : "Thu gọn tất cả"}</span>
                            </button>`
                         : ""
                     }
                   </div>
                 </div>`
              : ""
          }
        </div>`;

      if (total === 0) {
        root.innerHTML = `<div class="page-enter">
          ${headerHtml}
          <div class="ex-chapter-empty-box">
            <div class="ex-chapter-empty-icon" aria-hidden="true">${icon("checkSquare")}</div>
            <h2>Chương này chưa có bài tập nào</h2>
            <p>Gửi file PDF chỉ chứa bài tập cho chương này qua nút <strong>+ Thêm học liệu</strong>; AI sẽ tự động bóc tách toàn bộ câu hỏi, tự giải chi tiết từng bước chuẩn KaTeX và nạp vào đúng chương này (không trộn vào bài học lý thuyết).</p>
            <div class="ex-chapter-empty-actions">
              <button type="button" id="ex-empty-import-btn" class="btn btn-primary btn-sm">
                ${icon("plus")} <span>Nạp file bài tập cho chương này</span>
              </button>
              <a class="btn btn-secondary btn-sm" href="#/exercises/subject/${encodeURIComponent(ownerSubject.slug)}">
                ${icon("arrowLeft")} <span>Quay lại ${escapeHtml(ownerSubject.title)}</span>
              </a>
            </div>
          </div>
        </div>`;

        root.querySelector("#ex-empty-import-btn")?.addEventListener("click", () => {
          openNewPromptModal({
            courses,
            defaultTab: "update",
            defaultSubjectSlug: ownerSubject.slug,
            defaultCourseId: chapter.id,
            defaultNote: EXERCISE_IMPORT_NOTE,
            showToast,
          });
        });
        return;
      }

      const filteredEx = allEx.filter((ex) => {
        const rp = resolveExercisePart(ex);
        if (hasMultipleParts && partFilter !== "all" && rp.key !== partFilter) return false;
        if (statusFilter === "done") return ex.isCompleted;
        if (statusFilter === "pending") return !ex.isCompleted;
        return true;
      });

      const solutionLabel = (label, full) =>
        `${full ? "Ẩn" : "Xem"} lời giải ${label ? `ý ${label}` : "chi tiết"}`;

      const renderSolution = (key, raw, parentKey = "", label = "") => {
        const sol = normalizeSolution(raw);
        solutions.set(key, sol);
        const page = solutionPages.get(key);
        const full = page === "full";
        const guided = Number.isInteger(page);
        const open = full || guided;
        const canGuide = sol.steps.length + Number(Boolean(sol.finalAnswer)) > 1;
        const attrs = parentKey
          ? `data-subq-key="${escapeHtml(key)}" data-subq-label="${escapeHtml(label)}" data-parent-key="${escapeHtml(parentKey)}"`
          : `data-key="${escapeHtml(key)}"`;
        const buttons = `
          <button type="button" data-solution-full ${attrs}
                  class="btn btn-xs ${parentKey ? "btn-ghost btn-subq-sol" : "btn-primary btn-ex-solution"} ${full ? "is-open" : ""}"
                  aria-expanded="${full}">
            ${icon("fileText")} <span>${escapeHtml(solutionLabel(label, full))}</span>
          </button>
          ${canGuide ? `
            <button type="button" class="btn btn-xs btn-guide" aria-expanded="${guided}"
                    title="Mở từng bước, dùng ← → để chuyển bước và Esc để ẩn">
              ${icon("listOrdered")} <span>${guided ? "Ẩn từng bước" : "Từng bước"}</span>
            </button>` : ""}`;
        const panel = `
          <div class="ex-collapse ${open ? "is-open" : ""}" ${open ? "" : "inert"}
               ${parentKey ? "data-subq-panel" : "data-sol-panel"}="${escapeHtml(key)}">
            <div class="ex-collapse-inner">
              <div class="ex-solution-box ${parentKey ? "ex-subq-solution-box" : ""}">
                <div class="ex-lazy-slot" aria-live="polite">${renderStructuredSolutionHtml(sol, page)}</div>
              </div>
            </div>
          </div>`;
        return { buttons, panel };
      };

      const renderExerciseCard = (ex) => {
        const key = `${chapter.id}::${ex.id}`;
        const rp = resolveExercisePart(ex);
        const isCardCollapsed = collapsedCards.has(key);
        const dMeta = DIFF_META[ex.difficulty] || DIFF_META.application;

        const subQs = Array.isArray(ex.subQuestions) ? ex.subQuestions : [];
        const hasSubQs = subQs.length > 0;
        const allSubsOpen = hasSubQs && subQs.every((sq) => solutionPages.get(`${key}::${sq.id}`) === "full");
        const single = hasSubQs ? null : renderSolution(key, ex.solution);

        const bodyHtml = hasSubQs
          ? `
            ${ex.stem ? `<div class="ex-card-stem md-body">${renderMarkdownHtml(ex.stem)}</div>` : ""}
            ${renderExerciseDiagramHtml(ex.diagram, ex.title)}
            <div class="ex-subq-list">
              ${subQs
                .map((sq) => {
                  const subKey = `${key}::${sq.id}`;
                  const sub = renderSolution(subKey, sq.solution, key, sq.label);
                  return `
                    <div class="ex-subq-item" data-subq-key="${escapeHtml(subKey)}">
                      <div class="ex-subq-head">
                        <span class="ex-subq-badge mono">${escapeHtml(sq.label)}</span>
                        <div class="ex-subq-prompt md-body">${renderMarkdownHtml(sq.prompt)}</div>
                      </div>
                      ${renderExerciseDiagramHtml(sq.diagram, `${ex.title} ${sq.label}`)}
                      <div class="ex-subq-actions">${sub.buttons}</div>
                      ${sub.panel}
                    </div>`;
                })
                .join("")}
            </div>`
          : `<div class="ex-card-problem md-body">${renderMarkdownHtml(ex.problem)}</div>${renderExerciseDiagramHtml(ex.diagram, ex.title)}`;

        const solToggleBtnHtml = hasSubQs
          ? `<button type="button"
                     class="btn btn-primary btn-xs btn-ex-solution-all ${allSubsOpen ? "is-open" : ""}"
                     data-key="${escapeHtml(key)}"
                     data-sub-count="${subQs.length}"
                     aria-expanded="${allSubsOpen ? "true" : "false"}">
               ${icon("fileText")} <span>${allSubsOpen ? "Ẩn tất cả lời giải" : `Xem tất cả lời giải (${subQs.length} ý)`}</span>
             </button>`
          : single.buttons;

        return `
          <article class="card exercise-card ${ex.isCompleted ? "is-completed" : ""} ${isCardCollapsed ? "is-card-collapsed" : ""}"
                   data-course-id="${escapeHtml(chapter.id)}" data-ex-id="${escapeHtml(ex.id)}" data-card-key="${escapeHtml(key)}">
            <div class="ex-card-top">
              <div class="ex-card-badges">
                ${rp.key ? `<span class="tag tag-primary mono">${escapeHtml(rp.key)}</span>` : ""}
                <span class="tag ${dMeta.cls}">${escapeHtml(dMeta.label)}</span>
                ${
                  ex.isCompleted
                    ? `<span class="tag tag-success">${icon("checkCircle")} Hoàn thành</span>`
                    : ""
                }
              </div>
              <div class="ex-card-top-actions">
                <button type="button"
                        class="btn btn-xs ${ex.isCompleted ? "btn-success" : "btn-secondary"} btn-ex-done"
                        data-course-id="${escapeHtml(chapter.id)}"
                        data-ex-id="${escapeHtml(ex.id)}"
                        aria-pressed="${ex.isCompleted ? "true" : "false"}">
                  ${icon(ex.isCompleted ? "checkCircle" : "checkSquare")}
                  <span>${ex.isCompleted ? "Đã làm xong ✓" : "Đã làm xong"}</span>
                </button>
                <button type="button"
                        class="btn btn-ghost btn-xs btn-ex-card-toggle"
                        data-card-key="${escapeHtml(key)}"
                        aria-expanded="${isCardCollapsed ? "false" : "true"}"
                        title="${isCardCollapsed ? "Mở rộng bài tập" : "Thu gọn bài tập"}">
                  ${icon("chevronDown")}
                </button>
              </div>
            </div>

            <h3 class="ex-card-title">${renderInlineMarkdown(ex.title)}</h3>
            <div class="ex-card-collapsible">
              ${bodyHtml}

              <div class="ex-card-actions">
                ${solToggleBtnHtml}
                <button type="button"
                        class="btn btn-xs ${ex.isPinned ? "btn-warning" : "btn-ghost"} btn-ex-pin"
                        data-course-id="${escapeHtml(chapter.id)}"
                        data-ex-id="${escapeHtml(ex.id)}">
                  ${icon("pin")} <span>${ex.isPinned ? "Đã ghim lỗi sai ✓" : "+ Ghim vào Sổ lỗi sai"}</span>
                </button>
                ${
                  ex.relatedLessonId
                    ? `<a class="btn btn-ghost btn-xs ex-theory-link"
                          data-theory-ref="1"
                          data-course-id="${escapeHtml(chapter.id)}"
                          data-lesson-id="${escapeHtml(ex.relatedLessonId)}"
                          data-section-id="${escapeHtml(ex.relatedSectionId || "")}"
                          href="#/course/${encodeURIComponent(chapter.id)}/lesson/${encodeURIComponent(ex.relatedLessonId)}${ex.relatedSectionId ? `?section=${encodeURIComponent(ex.relatedSectionId)}` : ""}">
                         ${icon("book")} <span>Xem lý thuyết</span>
                       </a>`
                    : ""
                }
              </div>

              ${single?.panel || ""}
            </div>
          </article>`;
      };

      let cardsHtml = "";
      if (practice.length) {
        cardsHtml = renderExerciseCard(practice[current]);
      } else if (!filteredEx.length) {
        cardsHtml = `<div class="empty-box">Không có bài tập nào khớp bộ lọc trạng thái trong chương này.</div>`;
      } else if (hasMultipleParts && partFilter === "all") {
        const grouped = new Map();
        filteredEx.forEach((ex) => {
          const rp = resolveExercisePart(ex);
          const gKey = rp.key || "__other";
          if (!grouped.has(gKey)) grouped.set(gKey, { key: rp.key, title: rp.title || "Bài tập khác", items: [] });
          grouped.get(gKey).items.push(ex);
        });
        cardsHtml = Array.from(grouped.values())
          .map((grp) => {
            const pMeta = partMap.get(grp.key);
            const isCollapsed = grp.key ? collapsedParts.has(grp.key) : false;
            return `
              <section class="ex-part-group ${isCollapsed ? "is-collapsed" : ""}" data-part-group="${escapeHtml(grp.key)}">
                <button type="button"
                        class="ex-part-heading"
                        data-toggle-part="${escapeHtml(grp.key)}"
                        aria-expanded="${isCollapsed ? "false" : "true"}">
                  <span class="ex-part-heading-left">
                    <span class="ex-part-chev" aria-hidden="true">${icon("chevronDown")}</span>
                    <span class="ex-part-heading-title">${escapeHtml(grp.title)}</span>
                  </span>
                  <span class="ex-part-heading-meta mono">${pMeta ? `${pMeta.done}/${pMeta.total}` : `${grp.items.length}`} bài</span>
                </button>
                <div class="ex-part-body">
                  ${grp.items.map(renderExerciseCard).join("")}
                </div>
              </section>`;
          })
          .join("");
      } else {
        cardsHtml = filteredEx.map(renderExerciseCard).join("");
      }

      const quickDone = practice.filter(ex => ex.isCompleted).length;
      const quickHeader = practice.length ? `
        <section class="practice-header">
          <a href="#/exercises/course/${encodeURIComponent(chapter.id)}">${icon("arrowLeft")} Tất cả bài tập chương này</a>
          <div class="practice-title">
            <h1>Luyện nhanh</h1>
            <span>${escapeHtml(ownerSubject.title)} · ${escapeHtml(chapter.chapterTitle)}</span>
          </div>
          <div class="practice-controls">
            <nav aria-label="Chọn câu luyện tập">
              ${practice.map((ex, i) => `<button type="button" data-question="${i}"
                aria-label="Câu ${i+1}${ex.isCompleted ? ", đã làm" : ""}"
                ${i === current ? 'aria-current="step"' : ""} class="${ex.isCompleted ? "solved" : ""}">
                  ${i+1}${ex.isCompleted ? icon("check") : ""}
                </button>`).join("")}
            </nav>
            <span role="status">Đã làm ${quickDone}/${practice.length} câu</span>
          </div>
        </section>` : "";
      const destination = current + 1 < practice.length ? current + 1 : practice.findIndex(ex => !ex.isCompleted);
      const quickFooter = practice.length ? `<div class="practice-footer">
          ${current > 0 ? `<button type="button" class="btn btn-secondary" data-question="${current-1}">${icon("arrowLeft")} Câu trước</button>` : ""}
          ${destination >= 0 && destination !== current
            ? `<button type="button" class="btn btn-primary" data-question="${destination}">${destination > current ? "Câu tiếp" : "Câu chưa làm"} ${icon("arrowRight")}</button>`
            : `<a class="btn btn-primary" href="#/">Về trang chủ ${icon("arrowRight")}</a>`}
        </div>` : "";
      root.innerHTML = `<div class="page-enter">
        ${quickHeader || headerHtml}
        <div class="ex-cards-stack">${cardsHtml}</div>
        ${quickFooter}
      </div>`;
      root.querySelectorAll("[data-question]").forEach(button => {
        button.addEventListener("click", () => {
          current = Number(button.dataset.question);
          paintChapter();
          root.querySelector('[aria-current="step"]')?.focus({ preventScroll: true });
          window.scrollTo(0, 0);
        });
      });

      enhanceKatexBoxes(root);

      root.querySelectorAll(".ex-diagram-card").forEach((card) => {
        const trigger = () => {
          const canvas = card.querySelector(".svg-canvas");
          if (canvas) openSvgLightbox(canvas.innerHTML, card.dataset.caption || "");
        };
        card.querySelector(".ex-diagram-zoom")?.addEventListener("click", (e) => {
          e.stopPropagation();
          trigger();
        });
        card.querySelector(".svg-canvas")?.addEventListener("click", trigger);
      });

      const syncCollapseAllBtn = () => {
        const allBtn = root.querySelector(".ex-collapse-all-parts-btn");
        if (!allBtn) return;
        const collapsedAll = hasMultipleParts && parts.every((p) => collapsedParts.has(p.key));
        allBtn.dataset.allCollapsed = collapsedAll ? "1" : "0";
        const span = allBtn.querySelector("span");
        if (span) span.textContent = collapsedAll ? "Mở rộng tất cả" : "Thu gọn tất cả";
      };

      root.querySelectorAll(".ex-part-heading[data-toggle-part]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const pKey = btn.dataset.togglePart || "";
          if (!pKey) return;
          const group = btn.closest(".ex-part-group");
          const nextCollapsed = !collapsedParts.has(pKey);
          if (nextCollapsed) collapsedParts.add(pKey);
          else collapsedParts.delete(pKey);
          group?.classList.toggle("is-collapsed", nextCollapsed);
          btn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
          syncCollapseAllBtn();
        });
      });

      root.querySelector(".ex-collapse-all-parts-btn")?.addEventListener("click", (e) => {
        const btn = e.currentTarget;
        const currentlyAllCollapsed = btn.dataset.allCollapsed === "1";
        const nextCollapsed = !currentlyAllCollapsed;
        parts.forEach((p) => {
          if (nextCollapsed) collapsedParts.add(p.key);
          else collapsedParts.delete(p.key);
        });
        root.querySelectorAll(".ex-part-group").forEach((grp) => {
          grp.classList.toggle("is-collapsed", nextCollapsed);
          const trigger = grp.querySelector(".ex-part-heading");
          trigger?.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
        });
        syncCollapseAllBtn();
      });

      root.querySelectorAll(".btn-ex-card-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cKey = btn.dataset.cardKey || "";
          const card = btn.closest(".exercise-card");
          const nextCollapsed = !collapsedCards.has(cKey);
          if (nextCollapsed) collapsedCards.add(cKey);
          else collapsedCards.delete(cKey);
          card?.classList.toggle("is-card-collapsed", nextCollapsed);
          btn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
          btn.title = nextCollapsed ? "Mở rộng bài tập" : "Thu gọn bài tập";
        });
      });

      root.querySelectorAll(".ex-part-pill[data-part]").forEach((btn) => {
        btn.addEventListener("click", () => {
          partFilter = btn.dataset.part || "all";
          if (partFilter !== "all") collapsedParts.delete(partFilter);
          paintChapter();
        });
      });

      root.querySelectorAll(".ex-status-pill[data-status]").forEach((btn) => {
        btn.addEventListener("click", () => {
          statusFilter = btn.dataset.status || "all";
          paintChapter();
        });
      });

      const setSolution = (fullBtn, page, back = false) => {
        const key = fullBtn.dataset.subqKey || fullBtn.dataset.key;
        const item = fullBtn.closest(".ex-subq-item, .exercise-card");
        const guideBtn = item.querySelector(".btn-guide");
        const panel = item.querySelector(".ex-collapse");
        const slot = panel.querySelector(".ex-lazy-slot");
        const full = page === "full";
        const guided = Number.isInteger(page);
        const open = full || guided;
        if (open) solutionPages.set(key, page);
        else solutionPages.delete(key);

        fullBtn.classList.toggle("is-open", full);
        fullBtn.setAttribute("aria-expanded", String(full));
        fullBtn.querySelector("span").textContent = solutionLabel(fullBtn.dataset.subqLabel, full);
        if (guideBtn) {
          guideBtn.setAttribute("aria-expanded", String(guided));
          guideBtn.querySelector("span").textContent = guided ? "Ẩn từng bước" : "Từng bước";
        }

        panel.classList.toggle("is-open", open);
        panel.inert = !open;
        if (!open) return;
        // Reuse the full solution on reopen. Never insert future pages in guided mode.
        if (!full || !slot.querySelector(".ex-sol-structured") || slot.querySelector(".ex-guide")) {
          slot.innerHTML = renderStructuredSolutionHtml(solutions.get(key), page);
          enhanceKatexBoxes(slot);
        } else {
          requestAnimationFrame(() => fitKatexBoxesIn(panel));
        }
        if (guided) {
          const focus = back && page > 0 ? "[data-guide-back]" : "[data-guide-next]";
          slot.querySelector(focus).focus({ preventScroll: true });
        }
      };

      const syncAllToggle = (btn, allOpen) => {
        btn.classList.toggle("is-open", allOpen);
        btn.setAttribute("aria-expanded", String(allOpen));
        btn.querySelector("span").textContent = allOpen ? "Ẩn tất cả lời giải" : `Xem tất cả lời giải (${btn.dataset.subCount} ý)`;
      };

      const stack = root.querySelector(".ex-cards-stack");
      stack.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-solution-full], .btn-ex-solution-all, .btn-guide, [data-guide-next], [data-guide-back]");
        if (!btn) return;
        const card = btn.closest(".exercise-card");
        const allBtn = card.querySelector(".btn-ex-solution-all");
        if (btn === allBtn) {
          const open = btn.getAttribute("aria-expanded") !== "true";
          card.querySelectorAll(".btn-subq-sol").forEach((sub) => setSolution(sub, open ? "full" : undefined));
          syncAllToggle(btn, open);
          return;
        }

        const item = btn.closest(".ex-subq-item, .exercise-card");
        const fullBtn = item.querySelector("[data-solution-full]");
        const key = fullBtn.dataset.subqKey || fullBtn.dataset.key;
        const page = solutionPages.get(key);
        if (btn === fullBtn) {
          setSolution(fullBtn, page === "full" ? undefined : "full");
        } else if (btn.matches(".btn-guide")) {
          setSolution(fullBtn, Number.isInteger(page) ? undefined : 0);
        } else {
          const { steps, finalAnswer } = solutions.get(key);
          const count = steps.length + Number(Boolean(finalAnswer));
          const back = btn.matches("[data-guide-back]");
          setSolution(fullBtn, back ? Math.max(0, page - 1) : (page + 1) % count, back);
          return;
        }
        if (allBtn) syncAllToggle(allBtn, !card.querySelector('.btn-subq-sol[aria-expanded="false"]'));
      });

      stack.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const bar = event.target.closest(".ex-guide-bar");
        if (!bar) return;
        if (event.key === "Escape") {
          event.preventDefault();
          const toggle = bar.closest(".ex-subq-item, .exercise-card").querySelector(".btn-guide");
          toggle.click();
          toggle.focus({ preventScroll: true });
        } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          bar.querySelector(event.key === "ArrowRight" ? "[data-guide-next]" : "[data-guide-back]").click();
        }
      });

      root.querySelectorAll(".btn-ex-done").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const cid = btn.dataset.courseId;
          const eid = btn.dataset.exId;
          const item = pkg.exercises.find((x) => x.id === eid);
          if (!item) return;

          const nextDone = !item.isCompleted;
          item.isCompleted = nextDone;
          await api.toggleExerciseComplete({ courseId: cid, exerciseId: eid, completed: nextDone });
          if (nextDone) touchStudyDay();

          const doneCnt = pkg.exercises.filter((x) => x.isCompleted).length;
          if (nextDone && pkg.exercises.length > 0 && doneCnt === pkg.exercises.length) {
            celebrate("Xuất sắc! Bạn đã hoàn thành 100% bài tập của chương này!");
          } else if (nextDone) {
            const finished = practice.length && practice.every(ex => ex.isCompleted);
            showToast(finished ? "Đã hoàn thành lượt luyện nhanh!" : "Đã lưu hoàn thành bài tập.");
          }
          paintChapter();
          if (practice.length) root.querySelector(".btn-ex-done")?.focus({ preventScroll: true });
        });
      });

      root.querySelectorAll(".btn-ex-pin").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const cid = btn.dataset.courseId;
          const eid = btn.dataset.exId;
          const item = pkg.exercises.find((x) => x.id === eid);
          if (!item) return;

          await api.pinExerciseMistake({ courseId: cid, exercise: item });
          item.isPinned = true;
          btn.className = "btn btn-xs btn-warning btn-ex-pin";
          const span = btn.querySelector("span");
          if (span) span.textContent = "Đã ghim lỗi sai ✓";
          await refreshMistakeBadge();
          showToast("Đã ghim bài tập vào Sổ lỗi sai.");
        });
      });
    };

    paintChapter();
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải kho bài tập: ${escapeHtml(err.message)}</div>`;
  }
}
