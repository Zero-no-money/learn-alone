/**
 * Learn Alone — Subject Workspace ("Bài học" & "Đề luyện" Tabs)
 * Groups chapters of a Subject cleanly:
 *   - Subject Header with overall progress & quick lesson status filter
 *   - Tab 1 ("Bài học"): Smoothly collapsible Chapter cards, status pills, quick "Đề luyện chương" CTA
 *   - Tab 2 ("Đề luyện"): Practice exams grouped by Chương + Combined exams
 */

import { api } from "./api.js";
import { playBookMorph } from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { escapeHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";
import { groupCoursesBySubject } from "./subjects.js";
import { triggerPortalWarp } from "./webgl_engine.js";

function gradeTagClass(letter) {
  if (!letter) return "tag";
  if (letter.startsWith("A")) return "tag tag-success";
  if (letter.startsWith("B")) return "tag tag-primary";
  if (letter.startsWith("C") || letter.startsWith("D")) return "tag tag-warning";
  return "tag tag-danger";
}

export async function renderSubjectView(
  root,
  { subjectSlug, initialTab = "lessons", showToast, refreshMistakeBadge }
) {
  root.innerHTML = `<div class="loading-box">Đang tải không gian môn học...</div>`;
  try {
    const { courses } = await api.listCourses();
    await refreshMistakeBadge?.();

    const subjects = groupCoursesBySubject(courses);
    const subject = subjects.find((s) => s.slug === subjectSlug);
    if (!subject) {
      root.innerHTML = `
        <div class="page-enter">
          <div class="breadcrumb"><a href="#/">${icon("arrowLeft")} Trang chủ</a></div>
          <div class="warning-banner">Không tìm thấy môn học này. Có thể học liệu đã thay đổi hoặc được xóa.</div>
        </div>`;
      return;
    }

    let activeTab = initialTab === "exams" ? "exams" : "lessons";
    let activeFilter = "all";
    const statusCounts = { all: 0, completed: 0, in_progress: 0, unstarted: 0 };

    // Build Bài học Tab HTML (collapsible Chapter accordions + status pills + quick Exam CTA)
    const chaptersHtml = subject.chapters.length
      ? subject.chapters
          .map((ch) => {
            const prog = ch.progress || {};
            const completedSet = new Set(prog.completedSections || []);
            const lessons = ch.lessons || [];
            const chExams = subject.chapterExams.filter((e) => e.courseId === ch.id);
            const quickExamHref =
              chExams.length === 1
                ? `#/course/${encodeURIComponent(ch.id)}/exam/${encodeURIComponent(chExams[0].id)}`
                : `#/course/${encodeURIComponent(ch.id)}/exams`;

            const lessonsHtml = lessons.length
              ? lessons
                  .map((l) => {
                    const secs = l.sections || [];
                    const doneSecs = secs.filter((s) => completedSet.has(`${l.id}::${s.id}`)).length;
                    const secTotal = secs.length;
                    const status =
                      secTotal > 0 && doneSecs === secTotal
                        ? "completed"
                        : doneSecs > 0
                        ? "in_progress"
                        : "unstarted";
                    const statusLabel =
                      status === "completed"
                        ? "Hoàn thành"
                        : status === "in_progress"
                        ? "Đang học"
                        : "Chưa học";

                    statusCounts.all += 1;
                    statusCounts[status] += 1;

                    return `
                      <a class="chapter-lesson-row ${status === "completed" ? "is-complete" : ""}"
                         data-lesson-status="${status}"
                         href="#/course/${encodeURIComponent(ch.id)}/lesson/${encodeURIComponent(l.id)}">
                        <span class="chapter-lesson-icon">${icon(status === "completed" ? "checkCircle" : "book")}</span>
                        <div class="chapter-lesson-meta">
                          <span class="chapter-lesson-title">${escapeHtml(cleanLessonTitle(l.title))}</span>
                          <span class="chapter-lesson-sub">${secTotal} mục · ~${l.estimatedMinutes || 25} phút</span>
                        </div>
                        <span class="lesson-status-pill status-${status}">
                          <i class="status-dot" aria-hidden="true"></i>
                          <span>${statusLabel}</span>
                        </span>
                        <span class="chapter-lesson-prog ${status === "completed" ? "is-done" : ""}">${doneSecs}/${secTotal} mục</span>
                        <span class="chapter-lesson-arrow">${icon("chevronRight")}</span>
                      </a>`;
                  })
                  .join("")
              : `<div class="chapter-empty">Chương này chưa có bài học nào.</div>`;

            return `
              <section class="chapter-group-card is-open ${ch.pct >= 100 ? "is-chapter-done" : ""}" data-chapter-id="${escapeHtml(ch.id)}">
                ${
                  ch.pct >= 100
                    ? `<div class="chapter-ink-stamp" aria-label="Đã hoàn thành chương"><span>HOÀN THÀNH ★</span></div>`
                    : ""
                }
                <div class="chapter-group-head">
                  <button type="button" class="chapter-accordion-trigger" aria-expanded="true">
                    <span class="chapter-chev" aria-hidden="true">${icon("chevronDown")}</span>
                    <span class="chapter-head-text">
                      <h2 class="chapter-group-title">${escapeHtml(ch.chapterTitle)}</h2>
                      <span class="chapter-group-sub">${lessons.length} bài học · ${ch.doneSections}/${ch.totalSections} mục (${ch.pct}%)</span>
                    </span>
                  </button>
                  <div class="chapter-group-actions">
                    <div class="progress-track chapter-mini-track" aria-hidden="true">
                      <div class="progress-fill" style="width:${ch.pct}%;background:${subject.theme.accent}"></div>
                    </div>
                    <a class="btn btn-secondary btn-xs chapter-exam-quick-btn" href="${quickExamHref}" title="Mở đề luyện của chương này">
                      ${icon("clipboard")} <span>Đề luyện (${chExams.length})</span>
                    </a>
                  </div>
                </div>
                <div class="chapter-collapse">
                  <div class="chapter-collapse-inner">
                    <div class="chapter-lesson-list">${lessonsHtml}</div>
                  </div>
                </div>
              </section>`;
          })
          .join("")
      : `<div class="empty-box">Chưa có chương nào trong môn học này.</div>`;

    // Build Đề luyện Tab HTML (Combined exams if any + Exams grouped by Chapter)
    const renderExamRow = (ex) => {
      const diff = ex.difficultyBreakdown || {};
      const best = ex.attempts?.length
        ? ex.attempts.reduce((a, b) => (b.score10 > a.score10 ? b : a), ex.attempts[0])
        : null;
      return `
        <article class="subject-exam-card">
          <div class="subject-exam-top">
            <span class="tag tag-primary">${icon("clock")} ${ex.durationMinutes} phút · ${ex.totalPoints}đ</span>
            <span class="tag ${ex.examStyle === "open_book" ? "tag-success" : "tag-warning"}">
              ${ex.examStyle === "open_book" ? "Đề mở" : "Đề đóng"}
            </span>
            ${
              best
                ? `<span class="${gradeTagClass(best.letter)}">Cao nhất: ${best.score10}/10 (${escapeHtml(best.letter)})</span>`
                : ""
            }
          </div>
          <h3 class="subject-exam-title">${escapeHtml(cleanLessonTitle(ex.title))}</h3>
          <p class="subject-exam-meta">${ex.questionCount} câu · Nền tảng ${diff.foundation || 0} · Vận dụng ${diff.application || 0} · Nâng cao ${diff.advanced || 0}</p>
          <div class="subject-exam-foot">
            <a class="btn btn-primary btn-sm" href="#/course/${encodeURIComponent(ex.courseId)}/exam/${encodeURIComponent(ex.id)}">
              ${icon("clipboard")} Làm đề thi →
            </a>
          </div>
        </article>`;
    };

    const combinedBlockHtml = subject.combinedExams.length
      ? `<section class="chapter-group-card is-open combined-exam-block">
           <div class="chapter-group-head">
             <div>
               <h2 class="chapter-group-title">${icon("award")} Đề thi tổng hợp (${subject.combinedExams.length})</h2>
               <span class="chapter-group-sub">Tổng hợp kiến thức nhiều chương</span>
             </div>
           </div>
           <div class="subject-exam-grid">${subject.combinedExams.map(renderExamRow).join("")}</div>
         </section>`
      : "";

    const chapterExamsHtml = subject.chapters
      .map((ch) => {
        const chExams = subject.chapterExams.filter((e) => e.courseId === ch.id);
        return `
          <section class="chapter-group-card is-open">
            <div class="chapter-group-head">
              <div>
                <h2 class="chapter-group-title">${escapeHtml(ch.chapterTitle)}</h2>
                <span class="chapter-group-sub">${chExams.length} đề luyện tập theo chương</span>
              </div>
              <a class="btn btn-ghost btn-xs" href="#/course/${encodeURIComponent(ch.id)}/exams">Phòng thi đầy đủ →</a>
            </div>
            ${
              chExams.length
                ? `<div class="subject-exam-grid">${chExams.map(renderExamRow).join("")}</div>`
                : `<div class="chapter-empty">Chưa có đề luyện riêng cho chương này.</div>`
            }
          </section>`;
      })
      .join("");

    root.innerHTML = `<div class="page-enter" style="--accent:${subject.theme.accent};--accent-rgb:${subject.theme.rgb}">
      <div class="breadcrumb">
        <a href="#/">${icon("arrowLeft")} Trang chủ</a>
        <span>/</span>
        <span>${escapeHtml(subject.title)}</span>
      </div>

      <section class="subject-hero-banner">
        <div class="subject-hero-left">
          <span class="subject-hero-kicker">${subject.chapters.length} chương · ${subject.totalLessons} bài học · ${subject.totalExams} đề luyện</span>
          <h1 class="subject-hero-title">${escapeHtml(subject.title)}</h1>
          <div class="subject-hero-progress">
            <div class="progress-track" style="height:7px;flex:1;max-width:360px;">
              <div class="progress-fill" style="width:${subject.pct}%;background:${subject.theme.accent}"></div>
            </div>
            <span class="subject-hero-pct">${subject.completedSections}/${subject.totalSections} mục (${subject.pct}%)</span>
          </div>
        </div>
        <div class="subject-hero-actions">
          ${
            subject.openMistakesCount > 0
              ? `<a class="btn btn-secondary btn-sm" href="#/mistakes">${icon("alertCircle")} Ôn ${subject.openMistakesCount} lỗi sai</a>`
              : ""
          }
          <button type="button" id="btn-subject-new" class="btn btn-primary btn-sm">
            ${icon("plus")} New
          </button>
        </div>
      </section>

      <div class="portal-ring-strip" aria-label="Cổng dịch chuyển bài học 3D">
        ${subject.chapters
          .flatMap((ch) =>
            (ch.lessons || []).map(
              (l) =>
                `<a class="portal-ring-btn" data-portal-launch="1" href="#/course/${encodeURIComponent(ch.id)}/lesson/${encodeURIComponent(l.id)}">
                   <span class="portal-ring-orb" aria-hidden="true"></span>
                   <span>${escapeHtml(cleanLessonTitle(l.title))}</span>
                 </a>`
            )
          )
          .slice(0, 8)
          .join("")}
      </div>

      <div class="subject-toolbar-row">
        <div class="subject-tabs" role="tablist" aria-label="Phân khu môn học">
          <button type="button" class="subject-tab-btn ${activeTab === "lessons" ? "is-active" : ""}" data-stab="lessons" role="tab" aria-selected="${activeTab === "lessons"}">
            ${icon("book")} <span>Bài học (${subject.chapters.length} chương)</span>
          </button>
          <button type="button" class="subject-tab-btn ${activeTab === "exams" ? "is-active" : ""}" data-stab="exams" role="tab" aria-selected="${activeTab === "exams"}">
            ${icon("clipboard")} <span>Đề luyện (${subject.totalExams} đề)</span>
          </button>
        </div>

        <div id="subject-filter-bar" class="subject-filter-bar ${activeTab === "lessons" ? "" : "hidden"}" role="group" aria-label="Lọc trạng thái bài học">
          <button type="button" class="subject-filter-pill is-active" data-lfilter="all">
            <span>Tất cả</span> <strong class="filter-count">${statusCounts.all}</strong>
          </button>
          <button type="button" class="subject-filter-pill" data-lfilter="unstarted">
            <i class="status-dot s-unstarted" aria-hidden="true"></i>
            <span>Chưa học</span> <strong class="filter-count">${statusCounts.unstarted}</strong>
          </button>
          <button type="button" class="subject-filter-pill" data-lfilter="in_progress">
            <i class="status-dot s-in_progress" aria-hidden="true"></i>
            <span>Đang học</span> <strong class="filter-count">${statusCounts.in_progress}</strong>
          </button>
          <button type="button" class="subject-filter-pill" data-lfilter="completed">
            <i class="status-dot s-completed" aria-hidden="true"></i>
            <span>Hoàn thành</span> <strong class="filter-count">${statusCounts.completed}</strong>
          </button>
        </div>
      </div>

      <div id="subject-pane-lessons" class="subject-tab-pane ${activeTab === "lessons" ? "" : "hidden"}">
        <div class="chapter-stack">${chaptersHtml}</div>
        <div id="subject-filter-empty" class="empty-box hidden" style="margin-top:14px;">
          <span>Không có bài học nào ở trạng thái đã chọn.</span>
          <button type="button" id="btn-reset-subject-filter" class="btn btn-secondary btn-xs" style="margin-left:10px;">Hiện tất cả</button>
        </div>
      </div>

      <div id="subject-pane-exams" class="subject-tab-pane ${activeTab === "exams" ? "" : "hidden"}">
        <div class="chapter-stack">
          ${combinedBlockHtml}
          ${chapterExamsHtml}
        </div>
      </div>
    </div>`;

    playBookMorph(root.querySelector(".subject-hero-banner"), subject.slug);
    root.querySelectorAll(".chapter-group-card").forEach((card, idx) => {
      card.style.setProperty("--stagger", String(idx));
      card.classList.add("chapter-stagger-in");
    });

    const applyLessonFilter = (nextFilter) => {
      activeFilter = nextFilter;
      root.querySelectorAll(".subject-filter-pill").forEach((pill) => {
        pill.classList.toggle("is-active", pill.dataset.lfilter === activeFilter);
      });

      let visibleLessons = 0;
      root.querySelectorAll("#subject-pane-lessons .chapter-group-card").forEach((card) => {
        const rows = Array.from(card.querySelectorAll(".chapter-lesson-row"));
        let matchesInChapter = 0;
        rows.forEach((row) => {
          const match = activeFilter === "all" || row.dataset.lessonStatus === activeFilter;
          row.classList.toggle("hidden", !match);
          if (match) matchesInChapter += 1;
        });
        const hideCard = activeFilter !== "all" && matchesInChapter === 0;
        card.classList.toggle("hidden", hideCard);
        if (!hideCard && activeFilter !== "all") {
          card.classList.add("is-open");
          card.querySelector(".chapter-accordion-trigger")?.setAttribute("aria-expanded", "true");
        }
        visibleLessons += matchesInChapter;
      });

      const emptyEl = root.querySelector("#subject-filter-empty");
      if (emptyEl) {
        emptyEl.classList.toggle("hidden", !(activeFilter !== "all" && visibleLessons === 0));
      }
    };

    root.querySelectorAll(".subject-filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => applyLessonFilter(pill.dataset.lfilter || "all"));
    });

    root.querySelector("#btn-reset-subject-filter")?.addEventListener("click", () => {
      applyLessonFilter("all");
    });

    root.querySelectorAll(".chapter-accordion-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".chapter-group-card");
        if (!card) return;
        const willOpen = !card.classList.contains("is-open");
        card.classList.toggle("is-open", willOpen);
        btn.setAttribute("aria-expanded", String(willOpen));
      });
    });

    root.querySelectorAll(".subject-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.stab;
        root.querySelectorAll(".subject-tab-btn").forEach((b) => {
          const on = b.dataset.stab === activeTab;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", String(on));
        });
        root.querySelector("#subject-pane-lessons")?.classList.toggle("hidden", activeTab !== "lessons");
        root.querySelector("#subject-pane-exams")?.classList.toggle("hidden", activeTab !== "exams");
        root.querySelector("#subject-filter-bar")?.classList.toggle("hidden", activeTab !== "lessons");
      });
    });

    root.querySelectorAll("[data-portal-launch], .chapter-lesson-row").forEach((link) => {
      link.addEventListener("click", () => triggerPortalWarp());
    });

    root.querySelector("#btn-subject-new")?.addEventListener("click", () => {
      openNewPromptModal({
        courses,
        defaultTab: activeTab === "exams" ? "combined" : "add",
        defaultSubjectSlug: subject.slug,
        showToast,
      });
    });
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải môn học: ${escapeHtml(err.message)}</div>`;
  }
}
