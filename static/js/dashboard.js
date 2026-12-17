import { api } from "./api.js";
import { getStreakInfo } from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { escapeHtml } from "./renderer.js";
import { getLastVisit } from "./extras.js";
import { groupCoursesBySubject } from "./subjects.js";

function cleanLessonLabel(title) {
  return String(title || "")
    .replace(/\s*\(\s*\d+(?:\.\d+)?(?:\s*[–—&-]\s*\d+(?:\.\d+)?)?\s*\)\s*$/, "")
    .trim();
}

async function buildHeroHtml(courses, subjects) {
  if (!courses.length) return "";
  const last = getLastVisit();
  let course = last ? courses.find((c) => c.id === last.courseId) : null;
  let lessonTitle = "";
  let href = "";
  let eyebrow = "Tiếp tục học ngay";
  let cta = "Tiếp tục";

  if (course && last) {
    href = `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(last.lessonId)}${last.sectionId ? `?section=${encodeURIComponent(last.sectionId)}` : ""}`;
    try {
      const data = await api.getLesson(course.id, last.lessonId);
      lessonTitle = cleanLessonLabel(data?.lesson?.title);
    } catch {
      course = null;
    }
  }
  if (!course) {
    course = courses.find((c) => c.firstLessonId) || courses[0];
    eyebrow = "Bắt đầu học";
    cta = "Học bài đầu tiên";
    href = course.firstLessonId
      ? `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(course.firstLessonId)}`
      : `#/course/${encodeURIComponent(course.id)}/exams`;
    if (course.firstLessonId) {
      try {
        const firstData = await api.getLesson(course.id, course.firstLessonId);
        lessonTitle = cleanLessonLabel(firstData?.lesson?.title);
      } catch {
        lessonTitle = "";
      }
    }
    if (!lessonTitle) {
      lessonTitle = cleanLessonLabel(course.lessons?.[0]?.title) || "Bài 1: Khởi động chương học";
    }
  }

  const ownerSubj = subjects.find((s) => s.chapters.some((ch) => ch.id === course.id));
  const theme = ownerSubj?.theme || { accent: "#4f46e5", rgb: "79, 70, 229" };
  const total = course.sectionCount || 0;
  const done = typeof course.completedActiveSectionsCount === "number" ? course.completedActiveSectionsCount : 0;
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const streak = getStreakInfo();

  return `
    <section class="home-hero" style="--accent:${theme.accent};--accent-rgb:${theme.rgb}">
      <a class="hero-continue" href="${href}">
        <span class="hero-eyebrow">${eyebrow}</span>
        <strong class="hero-title">${escapeHtml(lessonTitle)}</strong>
        <span class="hero-sub">${escapeHtml(course.title)}</span>
        <span class="hero-progress"><span class="hero-progress-fill" style="width:${pct}%"></span></span>
        <span class="hero-foot"><span>${done}/${total} mục · ${pct}%</span><span class="hero-cta">${cta} →</span></span>
      </a>
      <div class="streak-card" aria-label="Chuỗi ngày học">
        <div class="streak-top">
          <span class="streak-flame ${streak.current ? "is-lit" : ""}" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="la-flame-grad" x1="12" y1="22" x2="12" y2="2" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#ea580c" />
                  <stop offset="55%" stop-color="#f97316" />
                  <stop offset="100%" stop-color="#facc15" />
                </linearGradient>
              </defs>
              <path d="M12 2c.7 3.2-1.8 4.9-1.2 7.4.3 1.2 1.4 2 2.4 1.6 1-.4 1.3-1.8.8-3.4 2.7 1.8 4.5 4.7 4.5 7.9A6.5 6.5 0 0 1 12 22a6.5 6.5 0 0 1-6.5-6.5c0-3.4 2.1-6.7 6.5-13.5Z" fill="url(#la-flame-grad)"/>
              <path d="M12 13.5c1 1.4 2.2 2.6 2.2 4.3a2.2 2.2 0 1 1-4.4 0c0-1.6 1.1-2.9 2.2-4.3Z" fill="#fef08a"/>
            </svg>
          </span>
          <div><strong class="streak-count">${streak.current}</strong><span class="streak-unit"> ngày liên tiếp</span></div>
        </div>
        <div class="streak-week">
          ${streak.week.map((d) => `<span class="streak-day ${d.done ? "is-done" : ""} ${d.today ? "is-today" : ""}"><i></i>${d.label}</span>`).join("")}
        </div>
        <span class="streak-note">${streak.studiedToday ? "Hôm nay bạn đã học rồi 👏" : streak.current ? "Học 1 bài hôm nay để giữ chuỗi!" : "Mở một bài để bắt đầu chuỗi"}</span>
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
  root.innerHTML = `<div class="loading-box">Đang tải danh sách môn học...</div>`;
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

    const subjectsHtml = subjects.length
      ? `<div class="course-grid">
          ${subjects
            .map((subj, si) => {
              const subjectHref = `#/subject/${encodeURIComponent(subj.slug)}`;
              const examsHref = `#/subject/${encodeURIComponent(subj.slug)}?tab=exams`;

              return `
                <article class="card course-card subject-card" data-subject-href="${subjectHref}" style="--accent:${subj.theme.accent};--accent-rgb:${subj.theme.rgb}">
                  <div class="course-cover" style="background:${subj.theme.mesh}">
                    <svg class="course-cover-grid" viewBox="0 0 320 80" preserveAspectRatio="none" aria-hidden="true">
                      <defs>
                        <pattern id="cover-grid-${si}" width="20" height="20" patternUnits="userSpaceOnUse">
                          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="0.8"/>
                        </pattern>
                      </defs>
                      <rect width="320" height="80" fill="url(#cover-grid-${si})"/>
                      <path d="M 0 62 Q 95 18 190 48 T 320 22" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.6"/>
                      <circle cx="190" cy="48" r="3" fill="rgba(255,255,255,0.55)"/>
                    </svg>
                    <span class="course-cover-pill">${subj.chapters.length} chương</span>
                  </div>
                  <div class="course-card-body">
                    <h2 class="course-title">${escapeHtml(subj.title)}</h2>

                    <div>
                      <div class="progress-meta">
                        <span>Tiến độ toàn môn</span>
                        <strong>${subj.completedSections}/${subj.totalSections} mục (${subj.pct}%)</strong>
                      </div>
                      <div class="progress-track"><div class="progress-fill" style="width:${subj.pct}%"></div></div>
                    </div>

                    <div class="course-metrics">
                      <span style="font-size:0.78rem;color:var(--text-muted);">${subj.totalLessons} bài · ${subj.totalExams} đề</span>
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
                      <a class="btn btn-primary btn-sm" href="${subjectHref}">${icon("book")} Vào môn học →</a>
                      <a class="btn btn-secondary btn-sm" href="${examsHref}">${icon("clipboard")} Đề luyện (${subj.totalExams})</a>
                    </div>
                  </div>
                </article>`;
            })
            .join("")}
        </div>`
      : `<div class="empty-box">Chưa có môn học nào. Bấm <strong>+ New</strong> ở góc phải trên để tạo prompt thêm chương mới.</div>`;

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
           <div class="combined-empty-copy">
             <strong>Chưa có đề thi tổng hợp liên chương</strong>
             <p>Gộp nhiều chương thành 1 đề thi thử chuẩn UET để tổng ôn toàn diện trước kỳ thi.</p>
           </div>
           <button type="button" id="btn-quick-combined" class="btn btn-secondary btn-sm">
             ${icon("plus")} Tạo đề tổng hợp
           </button>
         </div>`;

    const heroHtml = await buildHeroHtml(courses, subjects).catch(() => "");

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

    root.querySelector("#btn-quick-combined")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "combined", showToast });
    });

    // Make whole subject card clickable (except internal buttons/links)
    root.querySelectorAll(".subject-card[data-subject-href]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) return;
        window.location.hash = card.dataset.subjectHref;
      });
    });
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải danh sách môn học: ${escapeHtml(err.message)}</div>`;
  }
}
