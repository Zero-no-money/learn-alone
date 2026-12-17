import { api } from "./api.js";
import { icon } from "./icons.js";
import { escapeHtml } from "./renderer.js";
import { getCourseTheme, getLastVisit, getStreakInfo } from "./extras.js";

function cleanLessonLabel(title) {
  return String(title || "")
    .replace(/\s*\(\s*\d+(?:\.\d+)?(?:\s*[–—&-]\s*\d+(?:\.\d+)?)?\s*\)\s*$/, "")
    .trim();
}

async function buildHeroHtml(courses) {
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
    lessonTitle = course.title;
    href = course.firstLessonId
      ? `#/course/${encodeURIComponent(course.id)}/lesson/${encodeURIComponent(course.firstLessonId)}`
      : `#/course/${encodeURIComponent(course.id)}/exams`;
  }

  const theme = getCourseTheme(course, courses.indexOf(course));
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
          <span class="streak-flame ${streak.current ? "is-lit" : ""}" aria-hidden="true">🔥</span>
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

    const cardsHtml = courses.length
      ? `<div class="course-grid">
          ${courses
            .map((c, ci) => {
              const theme = getCourseTheme(c, ci);
              const prog = c.progress || {};
              const done =
                typeof c.completedActiveSectionsCount === "number"
                  ? c.completedActiveSectionsCount
                  : (prog.completedSections || []).length;
              const total = c.sectionCount || 0;
              const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
              const best = prog.bestAttempt;
              const openMistakes = prog.openMistakesCount || 0;

              const studyHref = c.firstLessonId
                ? `#/course/${encodeURIComponent(c.id)}/lesson/${encodeURIComponent(c.firstLessonId)}`
                : `#/course/${encodeURIComponent(c.id)}/exams`;

              return `
                <article class="card course-card" style="--accent:${theme.accent};--accent-rgb:${theme.rgb}">
                  <h2 class="course-title">${escapeHtml(c.title)}</h2>

                  <div>
                    <div class="progress-meta">
                      <span>Tiến độ</span>
                      <strong>${done}/${total} mục (${pct}%)</strong>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                  </div>

                  <div class="course-metrics">
                    <span style="font-size:0.78rem;color:var(--text-muted);">${c.lessonCount} bài · ${c.examCount} đề</span>
                    ${
                      best
                        ? `<span class="${gradeTagClass(best.letter)}">${best.score10}/10 (${escapeHtml(best.letter)})</span>`
                        : ""
                    }
                    ${
                      openMistakes > 0
                        ? `<span class="tag tag-danger">${openMistakes} lỗi cần ôn</span>`
                        : ""
                    }
                  </div>

                  <div class="card-actions">
                    <a class="btn btn-primary btn-sm" href="${studyHref}">${icon("book")} Học bài</a>
                    <a class="btn btn-secondary btn-sm" href="#/course/${encodeURIComponent(c.id)}/exams">${icon("clipboard")} Thi thử</a>
                    ${
                      openMistakes > 0
                        ? `<a class="btn btn-ghost btn-sm" href="#/mistakes?courseId=${encodeURIComponent(c.id)}">Ôn lỗi</a>`
                        : ""
                    }
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>`
      : `<div class="empty-box">Chưa có môn học nào. Bấm <strong>Thêm tài liệu</strong> để lấy câu lệnh biên soạn.</div>`;

    const heroHtml = await buildHeroHtml(courses).catch(() => "");

    const promptCompile = `Biên soạn Môn [TÊN MÔN, vd: Đại Số / Tư Duy Tính Toán] từ tài liệu đính kèm vào Learn Alone (chuẩn cô đọng, có ví dụ đặc trưng, bảng đối chiếu nhanh, minh họa SVG và đề luyện tập thang 10).`;
    const promptWeak = `Tạo 1 đề luyện tập thang 10 trong Learn Alone tập trung vào các lỗi mình hay sai trong Sổ lỗi sai.`;

    root.innerHTML = `<div class="page-enter">
      ${heroHtml}
      <div class="page-header">
        <div>
          <h1>Môn học</h1>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button id="btn-toggle-helper" class="btn btn-secondary btn-sm" type="button">${icon("plus")} Thêm tài liệu</button>
          <button id="btn-refresh-courses" class="btn btn-ghost btn-sm" type="button" title="Quét lại thư mục học liệu">${icon("refresh")} Làm mới</button>
        </div>
      </div>

      <section id="pdf-helper-drawer" class="helper-drawer hidden">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <strong style="font-size:0.92rem;">Thêm môn học hoặc chương mới từ tài liệu</strong>
          <button id="btn-close-helper" class="btn btn-ghost btn-xs" type="button">Đóng</button>
        </div>
        <div class="helper-grid">
          <div class="prompt-box">
            <strong style="font-size:0.82rem;">1. Thêm tài liệu môn mới / chương mới</strong>
            <pre id="tpl-compile">${escapeHtml(promptCompile)}</pre>
            <button class="btn btn-secondary btn-xs copy-tpl-btn" data-target="tpl-compile" type="button">${icon("copy")} Copy câu lệnh</button>
          </div>
          <div class="prompt-box">
            <strong style="font-size:0.82rem;">2. Tạo đề ôn tập từ Sổ lỗi sai</strong>
            <pre id="tpl-weak">${escapeHtml(promptWeak)}</pre>
            <button class="btn btn-secondary btn-xs copy-tpl-btn" data-target="tpl-weak" type="button">${icon("copy")} Copy câu lệnh</button>
          </div>
        </div>
      </section>

      ${warningsHtml}
      ${cardsHtml}
    </div>`;

    const drawer = root.querySelector("#pdf-helper-drawer");
    root.querySelector("#btn-toggle-helper")?.addEventListener("click", () => {
      drawer?.classList.toggle("hidden");
    });
    root.querySelector("#btn-close-helper")?.addEventListener("click", () => {
      drawer?.classList.add("hidden");
    });

    root.querySelector("#btn-refresh-courses")?.addEventListener("click", async () => {
      await api.listCourses(true);
      showToast("Đã cập nhật danh sách môn học");
      renderDashboard(root, { showToast, refreshMistakeBadge });
    });

    root.querySelectorAll(".copy-tpl-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = root.querySelector(`#${btn.dataset.target}`)?.textContent || "";
        try {
          await navigator.clipboard.writeText(text);
          showToast("Đã sao chép câu lệnh mẫu!");
        } catch {
          showToast("Không sao chép được tự động — hãy bôi đen và Ctrl+C.");
        }
      });
    });
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải danh sách môn học: ${escapeHtml(err.message)}</div>`;
  }
}
