import { api } from "./api.js";
import { icon } from "./icons.js";
import { enhanceAcademicDom, escapeHtml, renderMarkdownHtml } from "./renderer.js";
import { cleanLessonTitle } from "./schema.js";

const STATUS_LABELS = {
  needs_review: { text: "Chưa khắc phục", cls: "tag-danger" },
  reviewing: { text: "Đang ôn", cls: "tag-warning" },
  mastered: { text: "Đã vững", cls: "tag-success" },
};

export async function renderMistakesView(root, { initialCourseId, showToast, refreshMistakeBadge }) {
  const filters = {
    courseId: initialCourseId || "",
    status: "",
    conceptTag: "",
    sourceType: "",
  };

  try {
    const { courses } = await api.listCourses();
    const courseById = Object.fromEntries(courses.map((c) => [c.id, c]));

    const paint = async () => {
      const { mistakes } = await api.listMistakes(filters);
      const allTags = Array.from(
        new Set(mistakes.flatMap((m) => m.conceptTags || []))
      ).sort();

      const cardsHtml = mistakes.length
        ? mistakes
            .map((m) => {
              const st = STATUS_LABELS[m.status] || { text: m.status, cls: "" };
              const c = courseById[m.courseId];
              const canJump = Boolean(c && m.lessonId && m.lessonExists !== false);
              return `
                <article class="section-card" data-mid="${m.id}">
                  <div class="section-header">
                    <div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                        <span class="tag tag-primary">${escapeHtml(c?.title || m.courseId)}</span>
                        <span class="tag ${st.cls}">${escapeHtml(st.text)}</span>
                        <span class="tag">${m.sourceType === "exam" ? "Đề thi" : m.sourceType === "exercise" ? "Bài tập" : "Active Recall"}</span>
                        ${(m.conceptTags || []).map((t) => `<span class="tag mono">#${escapeHtml(t)}</span>`).join("")}
                      </div>
                      <h3 style="margin:0;font-size:1.02rem;">${escapeHtml(cleanLessonTitle(m.title))}</h3>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      ${
                        canJump
                          ? `<a class="btn btn-secondary btn-xs" data-theory-ref="1" data-course-id="${escapeHtml(m.courseId)}" data-lesson-id="${escapeHtml(m.lessonId)}" data-section-id="${escapeHtml(m.sectionId || "")}" href="#/course/${encodeURIComponent(m.courseId)}/lesson/${encodeURIComponent(m.lessonId)}?section=${encodeURIComponent(m.sectionId || "")}">${icon("book")} Xem lý thuyết</a>`
                          : `<span class="tag" title="Bài học gốc không còn tồn tại">Không tìm thấy bài gốc</span>`
                      }
                      <select class="select-input mistake-status-sel" data-mid="${m.id}" style="width:auto;padding:5px 10px;font-size:0.8rem;">
                        <option value="needs_review" ${m.status === "needs_review" ? "selected" : ""}>Chưa khắc phục</option>
                        <option value="reviewing" ${m.status === "reviewing" ? "selected" : ""}>Đang ôn</option>
                        <option value="mastered" ${m.status === "mastered" ? "selected" : ""}>Đã vững</option>
                      </select>
                    </div>
                  </div>

                  <div class="md-body">${renderMarkdownHtml(m.promptMarkdown)}</div>

                  <div style="margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    <input type="text" class="text-input mistake-note-edit" data-mid="${m.id}" value="${escapeHtml(m.note || "")}" placeholder="Ghi chú lỗi hay mắc..." style="flex:1;min-width:220px;" />
                    <button class="btn btn-ghost btn-xs btn-save-note" data-mid="${m.id}" type="button">Lưu ghi chú</button>
                  </div>

                  <details class="quiet-details" style="margin-top:12px;margin-bottom:0;">
                    <summary>
                      <span>Mở lời giải chuẩn</span>
                      ${icon("chevronDown")}
                    </summary>
                    <div class="quiet-details-body md-body" style="padding-top:8px;border-top:1px solid var(--border);">
                      ${renderMarkdownHtml(m.solutionMarkdown)}
                    </div>
                  </details>
                </article>
              `;
            })
            .join("")
        : `<div class="empty-box">Không có mục lỗi sai nào khớp bộ lọc.</div>`;

      root.innerHTML = `<div class="page-enter">
        <div class="page-header">
          <div>
            <h1>Sổ lỗi sai</h1>
          </div>
          <button id="btn-export-weak" class="btn btn-primary btn-sm" type="button">${icon("sparkles")} Xuất đề ôn điểm yếu</button>
        </div>

        <div class="card" style="margin-bottom:18px;padding:14px;">
          <div class="filters-row">
            <select id="f-course" class="select-input">
              <option value="">Tất cả môn học</option>
              ${courses
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.id)}" ${filters.courseId === c.id ? "selected" : ""}>${escapeHtml(c.title)}</option>`
                )
                .join("")}
            </select>
            <select id="f-status" class="select-input">
              <option value="">Tất cả trạng thái</option>
              <option value="needs_review" ${filters.status === "needs_review" ? "selected" : ""}>Chưa khắc phục</option>
              <option value="reviewing" ${filters.status === "reviewing" ? "selected" : ""}>Đang ôn</option>
              <option value="mastered" ${filters.status === "mastered" ? "selected" : ""}>Đã vững</option>
            </select>
            <select id="f-source" class="select-input">
              <option value="">Tất cả nguồn</option>
              <option value="exam" ${filters.sourceType === "exam" ? "selected" : ""}>Đề thi</option>
              <option value="exercise" ${filters.sourceType === "exercise" ? "selected" : ""}>Bài tập</option>
              <option value="active_recall" ${filters.sourceType === "active_recall" ? "selected" : ""}>Active Recall</option>
            </select>
            <select id="f-tag" class="select-input">
              <option value="">Tất cả khái niệm</option>
              ${allTags
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t)}" ${filters.conceptTag === t ? "selected" : ""}>#${escapeHtml(t)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        ${cardsHtml}
      </div>`;

      enhanceAcademicDom(root);

      root.querySelector("#f-course")?.addEventListener("change", (e) => {
        filters.courseId = e.target.value;
        paint();
      });
      root.querySelector("#f-status")?.addEventListener("change", (e) => {
        filters.status = e.target.value;
        paint();
      });
      root.querySelector("#f-source")?.addEventListener("change", (e) => {
        filters.sourceType = e.target.value;
        paint();
      });
      root.querySelector("#f-tag")?.addEventListener("change", (e) => {
        filters.conceptTag = e.target.value;
        paint();
      });

      root.querySelectorAll(".mistake-status-sel").forEach((sel) => {
        sel.addEventListener("change", async () => {
          try {
            await api.updateMistake(Number(sel.dataset.mid), { status: sel.value });
            await refreshMistakeBadge();
            showToast("Đã cập nhật trạng thái lỗi sai.");
            paint();
          } catch (e) {
            showToast(`Lỗi cập nhật: ${e.message}`);
          }
        });
      });

      root.querySelectorAll(".btn-save-note").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const mid = Number(btn.dataset.mid);
          const note = root.querySelector(`.mistake-note-edit[data-mid="${mid}"]`)?.value || "";
          try {
            await api.updateMistake(mid, { note });
            showToast("Đã lưu ghi chú!");
          } catch (e) {
            showToast(`Lỗi lưu ghi chú: ${e.message}`);
          }
        });
      });

      root.querySelector("#btn-export-weak")?.addEventListener("click", async () => {
        try {
          const res = await api.exportWeakTopics(filters.courseId || null);
          try {
            await navigator.clipboard.writeText(res.prompt);
            showToast("Đã sao chép yêu cầu ôn tập điểm yếu từ Learn Alone!");
          } catch {
            showToast("Đã tổng hợp danh sách điểm yếu thành công!");
            window.prompt("Copy yêu cầu ôn tập điểm yếu này:", res.prompt);
          }
        } catch (e) {
          showToast(`Lỗi xuất điểm yếu: ${e.message}`);
        }
      });
    };

    await paint();
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải Sổ lỗi sai: ${escapeHtml(err.message)}</div>`;
  }
}
