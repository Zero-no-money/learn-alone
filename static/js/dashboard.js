import { api } from "./api.js";
import { attachCardTiltSpotlight, getLastVisit, getStreakInfo } from "./extras.js";
import { icon } from "./icons.js";
import { openNewPromptModal } from "./new_modal.js";
import { escapeHtml } from "./renderer.js";
import { groupCoursesBySubject } from "./subjects.js";

function cleanLessonLabel(title) {
  return String(title || "")
    .replace(/\s*\(\s*\d+(?:\.\d+)?(?:\s*[–—&-]\s*\d+(?:\.\d+)?)?\s*\)\s*$/, "")
    .trim();
}

function buildHeroVectorSvg() {
  return `
    <svg class="hero-vector-svg" viewBox="0 0 180 140" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="la-hero-plane" x1="28" y1="24" x2="148" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="#06b6d4" stop-opacity="0.06"/>
        </linearGradient>
        <linearGradient id="la-hero-vec-a" x1="88" y1="84" x2="148" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="var(--accent)"/>
          <stop offset="100%" stop-color="#38bdf8"/>
        </linearGradient>
      </defs>
      <!-- Subtle orbital reference ring -->
      <ellipse class="hero-vec-orbit" cx="88" cy="76" rx="58" ry="26" transform="rotate(-14 88 76)"
               stroke="currentColor" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="3 4"/>
      <!-- Translucent subspace plane -->
      <polygon points="34,92 80,50 150,62 104,104" fill="url(#la-hero-plane)"
               stroke="var(--accent)" stroke-opacity="0.42" stroke-width="1.1"/>
      <!-- 3D Isometric Axes (x, y, z) -->
      <line x1="88" y1="84" x2="88" y2="14" stroke="currentColor" stroke-opacity="0.32" stroke-width="1.2"/>
      <polygon points="88,10 85,17 91,17" fill="currentColor" fill-opacity="0.4"/>
      <line x1="88" y1="84" x2="160" y2="96" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2"/>
      <polygon points="164,97 157,92.5 156,98.5" fill="currentColor" fill-opacity="0.36"/>
      <line x1="88" y1="84" x2="26" y2="118" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.2"/>
      <polygon points="22,120 30,119.5 27,114.2" fill="currentColor" fill-opacity="0.36"/>
      <!-- Axis labels -->
      <text x="93" y="18" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor" fill-opacity="0.52">z</text>
      <text x="163" y="106" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor" fill-opacity="0.52">y</text>
      <text x="18" y="129" font-family="JetBrains Mono, monospace" font-size="8.5" fill="currentColor" fill-opacity="0.52">x</text>
      <!-- Vector v (amber) -->
      <g class="hero-vec-v">
        <line x1="88" y1="84" x2="48" y2="54" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round"/>
        <polygon points="44,51 47.6,59 52.6,53.2" fill="#f59e0b"/>
        <circle cx="44" cy="51" r="2.2" fill="#fde68a"/>
      </g>
      <!-- Transformed vector Au (emerald/cyan) -->
      <g class="hero-vec-au">
        <line x1="88" y1="84" x2="144" y2="39" stroke="url(#la-hero-vec-a)" stroke-width="2.5" stroke-linecap="round"/>
        <polygon points="148,36 139.2,37.8 144,44.2" fill="#38bdf8"/>
        <circle cx="148" cy="36" r="2.6" fill="#7dd3fc"/>
      </g>
      <!-- Vector u inside plane (emerald) -->
      <g class="hero-vec-u">
        <line x1="88" y1="84" x2="124" y2="75" stroke="#10b981" stroke-width="2.1" stroke-linecap="round"/>
        <polygon points="129,74 120.5,72 122.4,79" fill="#10b981"/>
      </g>
      <!-- Origin -->
      <circle cx="88" cy="84" r="3.6" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5"/>
    </svg>`;
}

function buildPaperclipSvg() {
  return `
    <svg width="24" height="38" viewBox="0 0 24 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M16.5 10.5V26.5C16.5 29.8137 13.8137 32.5 10.5 32.5C7.18629 32.5 4.5 29.8137 4.5 26.5V8.5C4.5 4.63401 7.63401 1.5 11.5 1.5C15.366 1.5 18.5 4.63401 18.5 8.5V24.5C18.5 26.7091 16.7091 28.5 14.5 28.5C12.2909 28.5 10.5 26.7091 10.5 24.5V10.5"
            stroke="#57534e" stroke-opacity="0.32" stroke-width="2.6" stroke-linecap="round" transform="translate(1, 1.5)"/>
      <path d="M16.5 10.5V26.5C16.5 29.8137 13.8137 32.5 10.5 32.5C7.18629 32.5 4.5 29.8137 4.5 26.5V8.5C4.5 4.63401 7.63401 1.5 11.5 1.5C15.366 1.5 18.5 4.63401 18.5 8.5V24.5C18.5 26.7091 16.7091 28.5 14.5 28.5C12.2909 28.5 10.5 26.7091 10.5 24.5V10.5"
            stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <path d="M16.5 10.5V26.5C16.5 29.8137 13.8137 32.5 10.5 32.5C7.18629 32.5 4.5 29.8137 4.5 26.5V8.5"
            stroke="#e2e8f0" stroke-width="0.8" stroke-linecap="round"/>
    </svg>`;
}

function buildCombinedEmptySvg() {
  return `
    <svg class="combined-empty-svg" viewBox="0 0 96 84" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="la-trophy-grad" x1="32" y1="18" x2="64" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#4f46e5"/>
        </linearGradient>
      </defs>
      <!-- Concentric target halo -->
      <circle cx="48" cy="42" r="34" stroke="var(--primary)" stroke-opacity="0.16" stroke-width="1.2" stroke-dasharray="4 4"/>
      <circle cx="48" cy="42" r="24" stroke="#f59e0b" stroke-opacity="0.24" stroke-width="1.2"/>
      <!-- Radiant rays -->
      <line x1="48" y1="3" x2="48" y2="11" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="16" y1="22" x2="22" y2="26" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="80" y1="22" x2="74" y2="26" stroke="#38bdf8" stroke-width="1.6" stroke-linecap="round"/>
      <!-- Trophy cup -->
      <path d="M35 23H61V36C61 43.18 55.18 49 48 49C40.82 49 35 43.18 35 36V23Z"
            fill="url(#la-trophy-grad)" fill-opacity="0.18" stroke="url(#la-trophy-grad)" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M35 27H28.5C27.1 27 26 28.1 26 29.5C26 34 29.2 37.2 34.8 37.6"
            stroke="url(#la-trophy-grad)" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M61 27H67.5C68.9 27 70 28.1 70 29.5C70 34 66.8 37.2 61.2 37.6"
            stroke="url(#la-trophy-grad)" stroke-width="1.6" stroke-linecap="round"/>
      <line x1="48" y1="49" x2="48" y2="59" stroke="url(#la-trophy-grad)" stroke-width="2" stroke-linecap="round"/>
      <rect x="37" y="59" width="22" height="5.5" rx="2.75" fill="var(--primary)" fill-opacity="0.24" stroke="url(#la-trophy-grad)" stroke-width="1.4"/>
      <!-- Sparkles -->
      <circle cx="76" cy="56" r="2" fill="#f59e0b" fill-opacity="0.8"/>
      <circle cx="19" cy="53" r="1.6" fill="#38bdf8" fill-opacity="0.85"/>
    </svg>`;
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
      <a class="hero-continue tilt-card" href="${href}">
        <span class="card-spotlight-wrap" aria-hidden="true"><span class="card-spotlight"></span></span>
        <span class="hero-bookmark-ribbon" aria-hidden="true"></span>
        <span class="hero-hud-corners" aria-hidden="true">
          <i class="hud-tl">+</i><i class="hud-tr">+</i><i class="hud-bl">+</i><i class="hud-br">+</i>
        </span>
        <div class="hero-grid-inner">
          <div class="hero-copy">
            <span class="hero-eyebrow">${eyebrow}</span>
            <strong class="hero-title">${escapeHtml(lessonTitle)}</strong>
            <span class="hero-sub">${escapeHtml(course.title)}</span>
            <span class="hero-progress"><span class="hero-progress-fill" style="width:${pct}%"></span></span>
            <span class="hero-foot">
              <span>${done}/${total} mục · ${pct}%</span>
              <span class="hero-cta hero-cta-shimmer">${cta} →</span>
            </span>
          </div>
          <div class="hero-visual" aria-hidden="true">${buildHeroVectorSvg()}</div>
        </div>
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
              <path class="flame-core" d="M12 13.5c1 1.4 2.2 2.6 2.2 4.3a2.2 2.2 0 1 1-4.4 0c0-1.6 1.1-2.9 2.2-4.3Z" fill="#fef08a"/>
            </svg>
          </span>
          <div><strong class="streak-count">${streak.current}</strong><span class="streak-unit"> ngày liên tiếp</span></div>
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

        return `
          <article class="card course-card subject-card tilt-card" data-subject-href="${subjectHref}" style="--accent:${subj.theme.accent};--accent-rgb:${subj.theme.rgb}">
            <span class="card-spotlight-wrap" aria-hidden="true"><span class="card-spotlight"></span></span>
            <span class="subject-paperclip" aria-hidden="true">${buildPaperclipSvg()}</span>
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
                  <span>Tiến độ theo chương (${subj.chapters.length} phần)</span>
                  <strong>${subj.completedSections}/${subj.totalSections} mục (${subj.pct}%)</strong>
                </div>
                <div class="segmented-progress-track" aria-label="Tiến độ từng chương">${segments}</div>
              </div>

              <div class="course-metrics">
                <span style="font-size:0.78rem;color:var(--text-muted);">${subj.totalLessons} bài · ${subj.totalExams} đề</span>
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
                <a class="btn btn-primary btn-sm" href="${subjectHref}">${icon("book")} Vào môn học →</a>
                <a class="btn btn-secondary btn-sm" href="${examsHref}">${icon("clipboard")} Đề luyện (${subj.totalExams})</a>
              </div>
            </div>
          </article>`;
      })
      .join("");

    const addSubjectCardHtml = `
      <button type="button" id="btn-add-subject-card" class="card add-subject-card tilt-card">
        <span class="card-spotlight-wrap" aria-hidden="true"><span class="card-spotlight"></span></span>
        <span class="add-subject-plus" aria-hidden="true">${icon("plus")}</span>
        <strong class="add-subject-title">Thêm môn học mới</strong>
        <span class="add-subject-sub">Tạo nhanh prompt để biên soạn môn hoặc chương PDF mới vào Learn Alone</span>
      </button>`;

    const subjectsHtml = `<div class="course-grid">${subjectCardsHtml}${addSubjectCardHtml}</div>`;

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

    root.querySelector("#btn-add-subject-card")?.addEventListener("click", () => {
      openNewPromptModal({ courses, defaultTab: "add", defaultAddNewSubject: true, showToast });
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

    attachCardTiltSpotlight(root);
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải danh sách môn học: ${escapeHtml(err.message)}</div>`;
  }
}
