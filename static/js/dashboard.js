import { api } from "./api.js";
import {
  attachCardTiltSpotlight,
  captureBookMorph,
  getLastVisit,
  getStreakInfo,
  loadDeskGoals,
  saveDeskGoals,
} from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { escapeHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";
import { getSrsDueSummary } from "./srs.js";
import { groupCoursesBySubject } from "./subjects.js";
import { attachSpecularBorders } from "./ui_engine.js";

function buildCombinedEmptySvg() {
  return `
    <svg class="combined-empty-svg" viewBox="0 0 96 84" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="48" cy="42" r="32" stroke="var(--border-strong)" stroke-width="1.2" stroke-dasharray="4 4"/>
      <circle cx="48" cy="42" r="22" stroke="var(--accent)" stroke-opacity="0.35" stroke-width="1.2"/>
      <path d="M35 23H61V36C61 43.18 55.18 49 48 49C40.82 49 35 43.18 35 36V23Z"
            fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M35 27H28.5C27.1 27 26 28.1 26 29.5C26 34 29.2 37.2 34.8 37.6"
            stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M61 27H67.5C68.9 27 70 28.1 70 29.5C70 34 66.8 37.2 61.2 37.6"
            stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="48" y1="49" x2="48" y2="59" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
      <rect x="37" y="59" width="22" height="5.5" rx="2.75" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.4"/>
    </svg>`;
}

function buildHeroHtml(courses, subjects) {
  if (!courses.length) return "";
  const last = getLastVisit();
  let course = last ? courses.find((c) => c.id === last.courseId) : null;
  let lessonMeta = course && last
    ? (course.lessons || []).find((l) => l.id === last.lessonId) || null
    : null;
  let sectionMeta = null;
  let lessonTitle = "";
  let href = "";
  let eyebrow = "Tiếp tục bài học gần nhất";
  let cta = "Tiếp tục ngay";

  if (course && lessonMeta) {
    sectionMeta =
      (last?.sectionId && (lessonMeta.sections || []).find((s) => s.id === last.sectionId)) ||
      (lessonMeta.sections || [])[0] ||
      null;
    lessonTitle = cleanLessonTitle(lessonMeta.title) || "Bài học gần nhất";
    href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lessonMeta.id)}${sectionMeta ? `?section=${encodeURIComponent(sectionMeta.id)}` : ""}`;
  } else {
    course = courses.find((c) => c.firstLessonId) || courses[0];
    lessonMeta =
      (course.lessons || []).find((l) => l.id === course.firstLessonId) ||
      (course.lessons || [])[0] ||
      null;
    sectionMeta = (lessonMeta?.sections || [])[0] || null;
    eyebrow = "Bắt đầu học";
    cta = "Học bài đầu tiên";
    href = lessonMeta
      ? `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(lessonMeta.id)}`
      : `#/course/${encodeURIComponent(course.id)}/exams`;
    lessonTitle = cleanLessonTitle(lessonMeta?.title) || "Bài 1: Khởi động chương học";
  }

  const sectionPillHtml = sectionMeta?.title
    ? `<span class="hero-section-pill" title="${escapeHtml(sectionMeta.title)}">Mục đang xem: ${escapeHtml(sectionMeta.title)}</span>`
    : "";

  const ownerSubj = subjects.find((s) => s.chapters.some((ch) => ch.id === course.id));
  const theme = ownerSubj?.theme || { accent: "#4f46e5", rgb: "79, 70, 229" };
  const total = course.sectionCount || 0;
  const done = typeof course.completedActiveSectionsCount === "number" ? course.completedActiveSectionsCount : 0;
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const streak = getStreakInfo();
  const srs = getSrsDueSummary(courses);
  const srsBannerHtml = srs.totalTracked > 0
    ? srs.dueCount > 0 && srs.firstDue
      ? `<a class="srs-due-banner is-due" href="#/course/${encodeURIComponent(srs.firstDue.courseId)}/lesson/${encodeURIComponent(srs.firstDue.lessonId)}?section=${encodeURIComponent(srs.firstDue.sectionId || "")}">
           <span>${icon("sparkles")} <strong>${srs.dueCount} thẻ ghi nhớ</strong> cần ôn hôm nay</span>
           <span aria-hidden="true">→</span>
         </a>`
      : `<div class="srs-due-banner is-clear">✓ Đã ôn xong toàn bộ thẻ hôm nay (${srs.totalTracked} thẻ)</div>`
    : "";

  const initialGoals = loadDeskGoals();
  const doneGoalsCount = initialGoals.filter((g) => g.done).length;
  const initialStatusText = initialGoals.length ? `${doneGoalsCount}/${initialGoals.length} xong` : "Tự lưu";

  return `
    <section class="home-hero">
      <div class="hero-continue" role="link" tabindex="0" data-hero-href="${href}" aria-label="${escapeHtml(eyebrow)}: ${escapeHtml(lessonTitle)}">
        <div class="hero-grid-inner">
          <div class="hero-copy">
            <span class="hero-eyebrow">${eyebrow}</span>
            <span class="hero-title-wrap">
              <strong class="hero-title">${escapeHtml(lessonTitle)}</strong>
            </span>
            <span class="hero-sub">${escapeHtml(course.title)}</span>
            ${sectionPillHtml}
            <span class="hero-progress"><span class="hero-progress-fill" style="width:${pct}%"></span></span>
            <span class="hero-foot">
              <span>${done}/${total} mục · ${pct}%${srs.dueCount > 0 ? `<span class="hero-srs-chip">${srs.dueCount} thẻ cần ôn</span>` : ""}</span>
              <a class="hero-cta" href="${href}">${cta} →</a>
            </span>
          </div>
        </div>
      </div>
      <div class="hero-desk-col">
        <div class="streak-card" aria-label="Chuỗi ngày học">
          <div class="streak-top">
            <span class="streak-flame ${streak.current ? "is-lit" : ""}" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 2c.7 3.2-1.8 4.9-1.2 7.4.3 1.2 1.4 2 2.4 1.6 1-.4 1.3-1.8.8-3.4 2.7 1.8 4.5 4.7 4.5 7.9A6.5 6.5 0 0 1 12 22a6.5 6.5 0 0 1-6.5-6.5c0-3.4 2.1-6.7 6.5-13.5Z" fill="#F59E0B"/>
              </svg>
            </span>
            <div class="streak-heading-line">
              <span class="streak-count-wrap">
                <strong class="streak-count">${streak.current}</strong>
              </span>
              <span class="streak-unit"> ngày liên tiếp</span>
            </div>
          </div>
          <div class="streak-week">
            ${streak.week
              .map((d) => {
                const dayPrefix = d.today ? "Hôm nay" : d.label;
                const statusText = d.done ? "Đã học xong mục bài ✓" : d.today ? "Chưa học hôm nay" : "Ngày nghỉ học";
                const tooltipText = `${dayPrefix} (${d.dateLabel || ""}): ${statusText}`;
                return `<span class="streak-day ${d.done ? "is-done" : ""} ${d.today ? "is-today" : ""}" tabindex="0" aria-label="${escapeHtml(tooltipText)}">
                  <i></i>${d.label}
                  <span class="streak-tooltip" role="tooltip">${escapeHtml(tooltipText)}</span>
                </span>`;
              })
              .join("")}
          </div>
          <span class="streak-note">${streak.studiedToday ? "Hôm nay bạn đã học rồi" : streak.current ? "Học 1 bài hôm nay để giữ chuỗi." : "Mở một bài để bắt đầu chuỗi."}</span>
          ${srsBannerHtml}
        </div>

        <div class="desk-sticky-note" aria-label="Checklist mục tiêu hôm nay">
          <div class="desk-sticky-head">
            <span class="desk-sticky-title">Mục tiêu hôm nay</span>
            <span id="desk-sticky-status" class="desk-sticky-status ${initialGoals.length ? "is-saved" : ""}">${escapeHtml(initialStatusText)}</span>
          </div>
          <ul id="desk-goal-list" class="desk-goal-list" aria-live="polite">
            ${
              initialGoals.length
                ? initialGoals
                    .map(
                      (g) => `
                  <li class="desk-goal-item ${g.done ? "is-done" : ""}" data-goal-id="${escapeHtml(g.id)}">
                    <button type="button" class="desk-goal-check" role="checkbox" aria-checked="${g.done ? "true" : "false"}" title="Đánh dấu hoàn thành"></button>
                    <span class="desk-goal-text">${escapeHtml(g.text)}</span>
                    <button type="button" class="desk-goal-del" aria-label="Xóa mục tiêu" title="Xóa mục tiêu">×</button>
                  </li>`
                    )
                    .join("")
                : `<li class="desk-goal-empty">Chưa có mục tiêu nào — nhập dòng mới bên dưới.</li>`
            }
          </ul>
          <form id="desk-goal-form" class="desk-goal-form" autocomplete="off">
            <input id="desk-goal-input" class="desk-goal-input" type="text" maxlength="120" placeholder="Thêm mục tiêu rồi nhấn Enter..." aria-label="Thêm mục tiêu hôm nay" />
            <button type="submit" class="desk-goal-add-btn" aria-label="Thêm mục tiêu" title="Thêm mục tiêu">+</button>
          </form>
        </div>
      </div>
    </section>`;
}

function gradeTagClass(letter) {
  if (!letter) return "tag";
  if (letter.startsWith("A")) return "tag tag-success";
  if (letter.startsWith("B")) return "tag tag-primary";
  if (letter.startsWith("C") || letter.startsWith("D")) return "tag tag-warning";
  return "tag tag-danger";
}

export async function renderDashboard(root, { showToast, refreshMistakeBadge }) {
  try {
    const { courses, warnings } = await api.listCourses();
    await refreshMistakeBadge();

    const subjects = groupCoursesBySubject(courses);
    const warningsHtml = warnings.length
      ? `<div class="warning-banner">
          <strong>Cảnh báo học liệu (${warnings.length} lỗi cục bộ):</strong>
          <ul style="margin:6px 0 0;padding-left:18px;">${warnings
            .slice(0, 8)
            .map(
              (w) =>
                `<li><code>${escapeHtml(w.courseDir || "")}/${escapeHtml(w.file)}</code> (${escapeHtml(w.path)}): ${escapeHtml(w.message)}</li>`
            )
            .join("")}</ul>
        </div>`
      : "";

    const subjectCardsHtml = subjects
      .map((subj, si) => {
        const subjectHref = `#/subject/${encodeURIComponent(subj.slug)}`;
        const examsHref = `#/subject/${encodeURIComponent(subj.slug)}?tab=exams`;
        const segments = subj.chapters.length
          ? subj.chapters
              .map(
                (ch) =>
                  `<span class="segmented-bar-slot" title="${escapeHtml(ch.chapterTitle)}: ${ch.doneSections}/${ch.totalSections} mục (${ch.pct}%)"><span class="segmented-bar-fill" style="width:${ch.pct}%"></span></span>`
              )
              .join("")
          : `<span class="segmented-bar-slot"><span class="segmented-bar-fill" style="width:${subj.pct}%"></span></span>`;

        const visibleChapters = subj.chapters.slice(0, 4);
        const hiddenCount = Math.max(0, subj.chapters.length - visibleChapters.length);
        const chapterListHtml = subj.chapters.length
          ? `<div class="subject-chapter-list chapter-roadmap" aria-label="Tóm tắt các chương">
              ${visibleChapters
                .map((ch) => {
                  const chapHref = ch.firstLessonId
                    ? `#/course/${encodeURIComponent(ch.id)}/lesson/${encodeURIComponent(ch.firstLessonId)}`
                    : `#/subject/${encodeURIComponent(subj.slug)}`;
                  const dotCls = ch.pct >= 100 ? "is-done" : ch.pct > 0 ? "is-active" : "";
                  return `
                    <a class="subject-chapter-row ${ch.pct >= 100 ? "is-chapter-done" : ""}" href="${chapHref}">
                      <span class="chap-dot ${dotCls}" aria-hidden="true"></span>
                      <span class="chap-name">${escapeHtml(ch.chapterTitle)}</span>
                      ${ch.pct >= 100 ? `<span class="chap-done-stamp" aria-label="Hoàn thành chương">HOÀN THÀNH</span>` : ""}
                      <span class="chap-pct">${ch.pct}%</span>
                    </a>`;
                })
                .join("")}
              ${
                hiddenCount > 0
                  ? `<div class="subject-chapter-more">+ ${hiddenCount} chương khác bên trong</div>`
                  : ""
              }
            </div>`
          : "";

        return `
          <div class="subject-book-wrap">
            <article class="card course-card subject-card" data-subject-href="${subjectHref}" data-subject-slug="${escapeHtml(subj.slug)}">
              <div class="course-card-body">
                <div class="subject-title-plate">
                  <h2 class="course-title">${escapeHtml(subj.title)}</h2>
                  <div class="subject-title-badges">
                    <span class="tag tag-primary">${subj.chapters.length} chương</span>
                    ${
                      subj.pct >= 100
                        ? `<span class="tag tag-success" aria-label="Hoàn thành toàn môn">Hoàn thành</span>`
                        : ""
                    }
                  </div>
                </div>

                ${chapterListHtml}

                <div>
                  <div class="progress-meta">
                    <span>Thành thạo (${subj.chapters.length} chương)</span>
                    <strong>${subj.completedSections}/${subj.totalSections} mục (${subj.pct}%)</strong>
                  </div>
                  <div class="segmented-progress-track progress-shimmer-track" aria-label="Tiến độ từng chương">${segments}</div>
                </div>

                <div class="course-metrics">
                  <span class="subject-stat-text">${subj.totalLessons} bài · ${subj.totalExams} đề</span>
                  <span class="meta-duration-badge">${icon("clock")} ~${subj.avgMinutesPerLesson} phút/bài</span>
                  ${
                    subj.bestAttempt
                      ? `<span class="${gradeTagClass(subj.bestAttempt.letter)}">Cao nhất: ${subj.bestAttempt.score10}/10</span>`
                      : ""
                  }
                  ${
                    subj.openMistakesCount > 0
                      ? `<span class="tag tag-danger">${subj.openMistakesCount} lỗi cần ôn</span>`
                      : ""
                  }
                </div>

                <div class="card-actions">
                  <a class="btn btn-primary btn-sm subject-enter-btn" href="${subjectHref}">${icon("book")} Vào học →</a>
                  <a class="btn btn-secondary btn-sm subject-exams-btn" href="${examsHref}">${icon("clipboard")} Luyện đề thi (${subj.totalExams})</a>
                </div>
              </div>
            </article>
          </div>`;
      })
      .join("");

    const addSubjectCardHtml = `
      <button type="button" id="btn-add-subject-card" class="card add-subject-card">
        <span class="add-subject-plus" aria-hidden="true">${icon("plus")}</span>
        <strong class="add-subject-title">Thêm môn học mới</strong>
        <span class="add-subject-sub">Tạo nhanh prompt để biên soạn môn hoặc chương PDF mới vào Learn Alone</span>
      </button>`;

    const subjectsHtml = `<div class="course-grid">${subjectCardsHtml}${addSubjectCardHtml}</div>`;

    const totalExercisesAll = subjects.reduce((acc, s) => acc + (s.totalExercises || 0), 0);
    const doneExercisesAll = subjects.reduce((acc, s) => acc + (s.completedExercises || 0), 0);
    const exHubCardsHtml = subjects
      .map((subj) => {
        const chapRows = subj.chapters
          .map((ch) => {
            const chapStatHtml =
              (ch.exerciseCount || 0) > 0
                ? `<span class="ex-hub-chap-stat">${ch.completedExercisesCount}/${ch.exerciseCount} câu</span>
                   <span class="ex-hub-chap-pct">${ch.exercisePct}%</span>`
                : `<span class="ex-empty-pill">Chưa có</span>`;
            return `
              <a class="ex-hub-chap-row" href="#/exercises/course/${encodeURIComponent(ch.id)}">
                <span class="ex-hub-chap-name">${escapeHtml(ch.chapterTitle)}</span>
                ${chapStatHtml}
              </a>`;
          })
          .join("");
        const subjStatBadge =
          (subj.totalExercises || 0) > 0
            ? `<span class="tag tag-primary">${subj.completedExercises}/${subj.totalExercises} bài (${subj.exercisePct}%)</span>`
            : `<span class="tag ex-empty-pill">Chưa có bài tập</span>`;
        return `
          <article class="card ex-hub-card">
            <div class="ex-hub-head">
              <div class="ex-hub-title-row">
                <h3 class="ex-hub-subj-title">${escapeHtml(subj.title)}</h3>
              </div>
              ${subjStatBadge}
            </div>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" style="width:${subj.exercisePct}%"></div>
            </div>
            <div class="ex-hub-chap-list">${chapRows}</div>
            <div class="ex-hub-foot">
              <a class="btn btn-secondary btn-xs" href="#/exercises/subject/${encodeURIComponent(subj.slug)}">
                ${icon("checkSquare")} Vào kho bài tập →
              </a>
            </div>
          </article>`;
      })
      .join("");

    const exercisesSectionSub =
      totalExercisesAll === 0
        ? "Kho bài tập tách riêng theo từng môn & chương — hiện đang trống, hãy gửi file PDF bài tập kèm + New để tự động nạp kèm lời giải chi tiết."
        : `Ngân hàng bài tập tách riêng theo từng môn & chương, có gợi ý, lời giải chi tiết (${doneExercisesAll}/${totalExercisesAll} hoàn thành)`;

    const exercisesSectionHtml = `
      <section class="exercises-hub-section" aria-label="Bài tập">
        <div class="dashboard-section-header">
          <div>
            <h2 class="dashboard-section-title">Bài tập</h2>
            <p class="dashboard-section-sub">${exercisesSectionSub}</p>
          </div>
          <a class="btn btn-secondary btn-xs" href="#/exercises">
            ${icon("checkSquare")} <span>Mở kho bài tập →</span>
          </a>
        </div>
        ${
          exHubCardsHtml
            ? `<div class="ex-hub-grid">${exHubCardsHtml}</div>`
            : `<div class="combined-empty-card">
                 <div class="combined-empty-copy">
                   <strong>Chưa có môn học nào</strong>
                   <p>Bấm <strong>+ New</strong> để tạo môn học đầu tiên và nạp file bài tập riêng theo từng Chương.</p>
                 </div>
               </div>`
        }
      </section>`;

    const combinedExams = subjects.flatMap((s) => s.combinedExams);
    const combinedHtml = combinedExams.length
      ? `<div class="exam-hub-grid">
          ${combinedExams
            .map((ex) => {
              const best = ex.attempts?.length
                ? ex.attempts.reduce((a, b) => (b.score10 > a.score10 ? b : a), ex.attempts[0])
                : null;
              return `
                <article class="card exam-hub-card">
                  <div class="exam-hub-top">
                    <span class="tag tag-primary">${escapeHtml(ex.subjectTitle)}</span>
                    <span class="tag">${icon("clock")} ${ex.durationMinutes}p · ${ex.totalPoints}đ</span>
                    ${best ? `<span class="${gradeTagClass(best.letter)}">${best.score10}/10</span>` : ""}
                  </div>
                  <h3 class="exam-hub-title">${escapeHtml(ex.title)}</h3>
                  <div class="exam-hub-foot">
                    <span>${ex.questionCount} câu hỏi tổng hợp</span>
                    <a class="btn btn-primary btn-xs" href="#/course/${encodeURIComponent(ex.courseId)}/exam/${encodeURIComponent(ex.id)}">
                      ${icon("clipboard")} Làm đề →
                    </a>
                  </div>
                </article>`;
            })
            .join("")}
        </div>`
      : `<div class="combined-empty-card">
           <div class="combined-empty-visual">${buildCombinedEmptySvg()}</div>
           <div class="combined-empty-copy">
             <strong>Chưa có đề thi tổng hợp liên chương</strong>
             <p>Gộp nhiều chương thành một bộ đề thử chuẩn UET thang 10.0 để tổng ôn và bấm giờ như phòng thi thật.</p>
           </div>
           <button type="button" id="btn-quick-combined" class="btn btn-primary btn-sm">
             ${icon("plus")} Tạo đề tổng hợp đầu tiên
           </button>
         </div>`;

    const heroHtml = buildHeroHtml(courses, subjects);

    root.innerHTML = `<div class="page-enter">
      ${heroHtml}

      <div class="dashboard-section-header">
        <div>
          <h1 class="dashboard-section-title">Môn học</h1>
          <p class="dashboard-section-sub">Chọn môn học để xem lộ trình từng chương, bài học chi tiết và đề luyện tập</p>
        </div>
        <button id="btn-open-new-modal" class="btn btn-primary btn-sm btn-new-action" type="button">
          ${icon("plus")} <span>New</span>
        </button>
      </div>

      ${warningsHtml}
      ${subjectsHtml}
      ${exercisesSectionHtml}

      <section class="combined-section" aria-label="Luyện thi tổng hợp">
        <div class="dashboard-section-header combined-section-head">
          <div>
            <h2 class="dashboard-section-title">Luyện thi tổng hợp</h2>
            <p class="dashboard-section-sub">Các bộ đề tổng hợp nhiều chương & mô phỏng áp lực phòng thi</p>
          </div>
          ${
            combinedExams.length
              ? `<button type="button" id="btn-quick-combined" class="btn btn-secondary btn-xs">${icon("plus")} Tạo đề mới</button>`
              : ""
          }
        </div>
        ${combinedHtml}
      </section>
    </div>`;

    root.querySelector("#btn-open-new-modal")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "add", showToast });
    });

    root.querySelector("#btn-add-subject-card")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "add", defaultAddNewSubject: true, showToast });
    });

    root.querySelector("#btn-quick-combined")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "combined", showToast });
    });

    const heroCard = root.querySelector(".hero-continue[data-hero-href]");
    if (heroCard) {
      const goHero = () => {
        const target = heroCard.dataset.heroHref;
        if (target) window.location.hash = target;
      };
      heroCard.querySelector(".hero-cta")?.addEventListener("click", (e) => {
        e.stopPropagation();
      });
      heroCard.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) return;
        goHero();
      });
      heroCard.addEventListener("keydown", (e) => {
        if (e.target !== heroCard) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goHero();
        }
      });
    }

    // Make whole subject card clickable + capture book morph before navigation
    root.querySelectorAll(".subject-card[data-subject-href]").forEach((card) => {
      const slug = card.dataset.subjectSlug || "";
      card.querySelectorAll(".subject-enter-btn, .subject-exams-btn").forEach((link) => {
        link.addEventListener("click", () => captureBookMorph(card, slug));
      });
      card.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) return;
        captureBookMorph(card, slug);
        window.location.hash = card.dataset.subjectHref;
      });
    });

    // Inline Desk Sticky Note Interactive Checklist
    const goalListEl = root.querySelector("#desk-goal-list");
    const goalForm = root.querySelector("#desk-goal-form");
    const goalInput = root.querySelector("#desk-goal-input");
    const stickyStatus = root.querySelector("#desk-sticky-status");
    if (goalListEl && goalForm && goalInput) {
      let goals = loadDeskGoals();

      const renderGoals = () => {
        saveDeskGoals(goals);
        if (stickyStatus) {
          const doneCnt = goals.filter((g) => g.done).length;
          stickyStatus.textContent = goals.length ? `${doneCnt}/${goals.length} xong` : "Tự lưu";
          stickyStatus.classList.toggle("is-saved", goals.length > 0);
        }
        goalListEl.innerHTML = goals.length
          ? goals
              .map(
                (g) => `
              <li class="desk-goal-item ${g.done ? "is-done" : ""}" data-goal-id="${escapeHtml(g.id)}">
                <button type="button" class="desk-goal-check" role="checkbox" aria-checked="${g.done ? "true" : "false"}" title="Đánh dấu hoàn thành"></button>
                <span class="desk-goal-text">${escapeHtml(g.text)}</span>
                <button type="button" class="desk-goal-del" aria-label="Xóa mục tiêu" title="Xóa mục tiêu">×</button>
              </li>`
              )
              .join("")
          : `<li class="desk-goal-empty">Chưa có mục tiêu nào — nhập dòng mới bên dưới.</li>`;
      };

      goalForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = goalInput.value.trim();
        if (!text) return;
        goals.push({ id: `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text, done: false });
        goalInput.value = "";
        renderGoals();
      });

      goalListEl.addEventListener("click", (e) => {
        const row = e.target.closest(".desk-goal-item[data-goal-id]");
        if (!row) return;
        const gid = row.dataset.goalId;
        if (e.target.closest(".desk-goal-del")) {
          goals = goals.filter((g) => g.id !== gid);
          renderGoals();
          return;
        }
        if (e.target.closest(".desk-goal-check") || e.target.closest(".desk-goal-text")) {
          const item = goals.find((g) => g.id === gid);
          if (!item) return;
          item.done = !item.done;
          saveDeskGoals(goals);
          row.classList.toggle("is-done", item.done);
          row.querySelector(".desk-goal-check")?.setAttribute("aria-checked", item.done ? "true" : "false");
          if (stickyStatus) {
            const doneCnt = goals.filter((g) => g.done).length;
            stickyStatus.textContent = goals.length ? `${doneCnt}/${goals.length} xong` : "Tự lưu";
            stickyStatus.classList.toggle("is-saved", goals.length > 0);
          }
        }
      });
    }

    attachCardTiltSpotlight(root);
    attachSpecularBorders(root);
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải danh sách môn học: ${escapeHtml(err.message)}</div>`;
  }
}
