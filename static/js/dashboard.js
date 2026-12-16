import { api } from "./api.js";
import { icon } from "./icons.js";
import { escapeHtml, initCursorSpotlight } from "./renderer.js";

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
            .map((c) => {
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
                <article class="card course-card">
                  <div class="course-code-row">
                    <span class="tag tag-primary mono">${escapeHtml(c.code)}</span>
                    <span style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(c.credits)} TC${c.semester ? ` · ${escapeHtml(c.semester)}` : ""}</span>
                  </div>

                  <div>
                    <h2 class="course-title">${escapeHtml(c.title)}</h2>
                    ${c.description ? `<p class="course-desc">${escapeHtml(c.description)}</p>` : ""}
                  </div>

                  <div>
                    <div class="progress-meta">
                      <span>Tiến độ học</span>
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
      : `<div class="empty-box">Chưa có môn học nào trong <code>content/courses/</code>. Bấm <strong>Nạp PDF mới</strong> để lấy câu lệnh biên soạn.</div>`;

    const promptCompile = `Dùng skill uet-study-compiler biên soạn môn [MÃ MÔN, vd: INT2214 - Nguyên lý hệ điều hành] từ file PDF tại [ĐƯỜNG DẪN FILE PDF] vào dự án uet-cs-study-hub (đủ Coverage Map, trích dẫn trang slide, nguồn chuẩn ĐH, minh họa và đề thi UET thang 10.0).`;
    const promptWeak = `Dùng skill uet-study-compiler đọc file data/weak-topics.json trong dự án uet-cs-study-hub và tạo 1 đề luyện tập chuẩn UET (thang 10.0) xoáy sâu vào các lỗi mình hay sai.`;

    root.innerHTML = `<div class="page-enter">
      <div class="page-header">
        <div>
          <h1>Môn học UET</h1>
          <p>Học tập cô đọng, minh họa trực quan và luyện đề chuẩn thang điểm 10 đại học.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button id="btn-toggle-helper" class="btn btn-secondary btn-sm" type="button">${icon("plus")} Nạp PDF mới</button>
          <button id="btn-refresh-courses" class="btn btn-ghost btn-sm" type="button" title="Quét lại thư mục học liệu">${icon("refresh")} Làm mới</button>
        </div>
      </div>

      <section id="pdf-helper-drawer" class="helper-drawer hidden">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <strong style="font-size:0.94rem;">Biên soạn thêm học liệu từ PDF bằng Antigravity</strong>
          <button id="btn-close-helper" class="btn btn-ghost btn-xs" type="button">Đóng</button>
        </div>
        <div class="helper-grid">
          <div class="prompt-box">
            <strong style="font-size:0.82rem;">1. Biên soạn PDF môn học / chương mới</strong>
            <pre id="tpl-compile">${escapeHtml(promptCompile)}</pre>
            <button class="btn btn-secondary btn-xs copy-tpl-btn" data-target="tpl-compile" type="button">${icon("copy")} Copy câu lệnh</button>
          </div>
          <div class="prompt-box">
            <strong style="font-size:0.82rem;">2. Sinh đề thi xoáy sâu vào Sổ lỗi sai</strong>
            <pre id="tpl-weak">${escapeHtml(promptWeak)}</pre>
            <button class="btn btn-secondary btn-xs copy-tpl-btn" data-target="tpl-weak" type="button">${icon("copy")} Copy câu lệnh</button>
          </div>
        </div>
      </section>

      ${warningsHtml}
      ${cardsHtml}
    </div>`;

    const drawer = root.querySelector("#pdf-helper-drawer");
    initCursorSpotlight(root);
    root.querySelector("#btn-toggle-helper")?.addEventListener("click", () => {
      drawer?.classList.toggle("hidden");
    });
    root.querySelector("#btn-close-helper")?.addEventListener("click", () => {
      drawer?.classList.add("hidden");
    });

    root.querySelector("#btn-refresh-courses")?.addEventListener("click", () => {
      showToast("Đã quét lại thư mục content/courses/");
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
