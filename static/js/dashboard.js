import { api } from "./api.js";
import { escapeHtml } from "./renderer.js";

function gradeTagClass(letter) {
  if (!letter) return "tag";
  if (letter.startsWith("A")) return "tag tag-success";
  if (letter.startsWith("B")) return "tag tag-primary";
  if (letter.startsWith("C") || letter.startsWith("D")) return "tag tag-warning";
  return "tag tag-danger";
}

export async function renderDashboard(root, { showToast, refreshMistakeBadge }) {
  root.innerHTML = `<div class="loading-box">Đang tải danh sách môn học UET...</div>`;
  try {
    const { courses, warnings } = await api.listCourses();
    await refreshMistakeBadge();

    const warningsHtml = warnings.length
      ? `<div class="warning-banner">
          <strong>Cảnh báo học liệu (${warnings.length} lỗi cục bộ — các môn hợp lệ vẫn hiển thị bình thường):</strong>
          <ul>${warnings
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
              const done = typeof c.completedActiveSectionsCount === "number"
                ? c.completedActiveSectionsCount
                : (prog.completedSections || []).length;
              const total = c.sectionCount || 0;
              const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
              const best = prog.bestAttempt;
              const openMistakes = prog.openMistakesCount || 0;
              const pdfList = Array.isArray(c.sourcePdfs) ? c.sourcePdfs : [];
              const pdfText = pdfList.map((p) => p?.filename).filter(Boolean).join(", ") || "Chưa gắn PDF";

              const studyHref = c.firstLessonId
                ? `#/course/${encodeURIComponent(c.id)}/lesson/${encodeURIComponent(c.firstLessonId)}`
                : `#/course/${encodeURIComponent(c.id)}/exams`;

              return `
                <article class="card course-card">
                  <div class="course-code-row">
                    <span class="tag tag-primary mono">${escapeHtml(c.code)}</span>
                    <span class="tag">${escapeHtml(c.credits)} tín chỉ${c.semester ? ` • ${escapeHtml(c.semester)}` : ""}</span>
                  </div>
                  <div>
                    <h2 style="margin:0 0 4px;font-size:1.15rem;">${escapeHtml(c.title)}</h2>
                    <p style="margin:0;color:var(--text-muted);font-size:0.88rem;">${escapeHtml(c.description || "")}</p>
                  </div>
                  <div class="stats-row">
                    <span>📄 ${escapeHtml(pdfText)}</span>
                  </div>
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
                      <span>Tiến độ bài học</span>
                      <strong>${done}/${total} mục (${pct}%)</strong>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
                  </div>
                  <div class="stats-row">
                    <span class="tag">${c.lessonCount} bài học</span>
                    <span class="tag">${c.examCount} đề thi</span>
                    ${
                      best
                        ? `<span class="${gradeTagClass(best.letter)}">Cao nhất: ${best.score10}/10 (${escapeHtml(best.letter)})</span>`
                        : `<span class="tag">Chưa thi thử</span>`
                    }
                    ${
                      openMistakes > 0
                        ? `<span class="tag tag-danger">${openMistakes} lỗi cần ôn</span>`
                        : `<span class="tag tag-success">0 lỗi tồn</span>`
                    }
                  </div>
                  <div class="card-actions">
                    <a class="btn btn-primary btn-sm" href="${studyHref}">Vào học bài</a>
                    <a class="btn btn-secondary btn-sm" href="#/course/${encodeURIComponent(c.id)}/exams">Phòng thi thử</a>
                    ${
                      openMistakes > 0
                        ? `<a class="btn btn-ghost btn-sm" href="#/mistakes?courseId=${encodeURIComponent(c.id)}">Ôn lỗi sai</a>`
                        : ""
                    }
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>`
      : `<div class="empty-box">Chưa có môn học nào trong <code>content/courses/</code>. Hãy gửi PDF môn học cho Antigravity biên soạn!</div>`;

    const promptCompile = `Dùng skill uet-study-compiler biên soạn môn [MÃ MÔN, vd: INT2214 - Nguyên lý hệ điều hành] từ file PDF tại [ĐƯỜNG DẪN FILE PDF] vào dự án uet-cs-study-hub (đủ Coverage Map, trích dẫn trang slide, nguồn chuẩn ĐH, minh họa và đề thi UET thang 10.0).`;
    const promptWeak = `Dùng skill uet-study-compiler đọc file data/weak-topics.json trong dự án uet-cs-study-hub và tạo 1 đề luyện tập chuẩn UET (thang 10.0) xoáy sâu vào các lỗi mình hay sai.`;

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Môn học KHMT — UET (ĐHQGHN)</h1>
          <p>Học tập có trích dẫn trang slide + nguồn chuẩn đại học, Active Recall và luyện thi chuẩn thang điểm 10 VNU.</p>
        </div>
        <button id="btn-refresh-courses" class="btn btn-secondary" type="button">↻ Làm mới học liệu</button>
      </div>

      ${warningsHtml}
      ${cardsHtml}

      <section class="card">
        <h2 style="margin:0 0 6px;font-size:1.1rem;">Biên soạn thêm môn mới từ PDF bằng Antigravity</h2>
        <p style="margin:0;color:var(--text-muted);font-size:0.88rem;">
          Gửi file PDF slide/giáo trình của bạn vào Antigravity cùng câu lệnh mẫu bên dưới, sau đó bấm <strong>Làm mới học liệu</strong> ở trên để xem ngay mà không cần khởi động lại app.
        </p>
        <div class="helper-grid">
          <div class="prompt-box">
            <strong>1. Biên soạn PDF môn học mới / bổ sung chương mới</strong>
            <pre id="tpl-compile">${escapeHtml(promptCompile)}</pre>
            <button class="btn btn-secondary btn-sm copy-tpl-btn" data-target="tpl-compile" type="button">Copy câu lệnh</button>
          </div>
          <div class="prompt-box">
            <strong>2. Sinh đề thi xoáy sâu vào Sổ lỗi sai</strong>
            <pre id="tpl-weak">${escapeHtml(promptWeak)}</pre>
            <button class="btn btn-secondary btn-sm copy-tpl-btn" data-target="tpl-weak" type="button">Copy câu lệnh</button>
          </div>
        </div>
      </section>
    `;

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
