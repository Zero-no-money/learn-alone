/**
 * Learn Alone — Unified "+ New" Prompt Builder Modal
 * Consolidates 3 workflows:
 *   1. Thêm chương mới (both Bài học + Đề luyện)
 *   2. Cập nhật chương cũ (both Bài học + Đề luyện, preserving IDs)
 *   3. Tạo đề tổng hợp (multi-chapter exam added to Luyện thi tổng hợp)
 */

import { icon } from "./icons.js";
import { escapeHtml } from "./renderer.js";
import { groupCoursesBySubject } from "./subjects.js";

function closeModal(overlay) {
  if (!overlay) return;
  overlay.classList.remove("is-open");
  setTimeout(() => overlay.remove(), 220);
}

export function openNewPromptModal({
  courses = [],
  defaultTab = "add",
  defaultSubjectSlug = "",
  defaultAddNewSubject = false,
  showToast,
} = {}) {
  document.getElementById("la-new-modal")?.remove();

  const subjects = groupCoursesBySubject(courses);
  const initialSubject =
    subjects.find((s) => s.slug === defaultSubjectSlug) || subjects[0] || null;

  let activeTab = ["add", "update", "combined"].includes(defaultTab) ? defaultTab : "add";
  let addSubjectVal = defaultAddNewSubject ? "__new__" : (initialSubject ? initialSubject.title : "__new__");
  let addNewSubjectName = "";
  let addChapterName = "";

  let updSubjectSlug = initialSubject ? initialSubject.slug : "";
  let updCourseId = initialSubject?.chapters?.[0]?.id || "";
  let updNote = "";

  let combSubjectSlug = initialSubject ? initialSubject.slug : "";
  let combSelectedIds = new Set((initialSubject?.chapters || []).map((c) => c.id));
  let combQuestionCount = 10;
  let combFocusMistakes = false;

  const overlay = document.createElement("div");
  overlay.id = "la-new-modal";
  overlay.className = "la-modal-backdrop";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "la-new-modal-title");

  function buildPromptText() {
    if (activeTab === "add") {
      const subjName =
        addSubjectVal === "__new__"
          ? addNewSubjectName.trim() || "[TÊN MÔN HỌC MỚI, vd: Giải tích 2]"
          : addSubjectVal;
      const chapName = addChapterName.trim() || "[TÊN CHƯƠNG MỚI, vd: Chương 7: Ma trận đối xứng & Dạng toàn phương]";
      return (
        `Dùng skill uet-study-compiler biên soạn Môn [${subjName}] — [${chapName}] từ tài liệu đính kèm vào Learn Alone:\n` +
        `1. Đồng thời tạo đầy đủ cả dữ liệu BÀI HỌC (cô đọng 4 khối, minh họa SVG Dark Lab dùng var(--svg-*), bảng đối chiếu nhanh 3 cột, ví dụ tương tác) LẪN ĐỀ LUYỆN (thang 10.0 chuẩn UET, có lời giải chi tiết & rubric) cho đúng chương này.\n` +
        `2. Chạy build_static_manifest.py, validate_content.py, unittest rồi đồng bộ lên GitHub Pages.`
      );
    }

    if (activeTab === "update") {
      const subj = subjects.find((s) => s.slug === updSubjectSlug) || subjects[0];
      const chap = subj?.chapters?.find((c) => c.id === updCourseId) || subj?.chapters?.[0];
      const subjName = subj?.title || "[TÊN MÔN HỌC]";
      const chapName = chap?.chapterTitle || "[CHƯƠNG CẦN CẬP NHẬT]";
      const cid = chap?.id || "";
      const extraNote = updNote.trim() ? `\n- Yêu cầu bổ sung / chỉnh sửa cụ thể: ${updNote.trim()}` : "";
      return (
        `Dùng skill uet-study-compiler cập nhật lại Môn [${subjName}] — [${chapName}] (thư mục content/courses/${cid}/) từ tài liệu đính kèm vào Learn Alone:\n` +
        `1. Giữ nguyên các id cũ (lesson.id, section.id, question.id) để bảo toàn tiến độ học và Sổ lỗi sai của sinh viên.\n` +
        `2. Đồng thời cập nhật đầy đủ cả BÀI HỌC (chuẩn cô đọng, SVG var(--svg-*), bảng đối chiếu nhanh) LẪN ĐỀ LUYỆN (thang 10.0) của đúng chương này.${extraNote}\n` +
        `3. Chạy build_static_manifest.py, validate_content.py, unittest rồi đồng bộ lên GitHub Pages.`
      );
    }

    // Tab 3: Combined Exam
    const subj = subjects.find((s) => s.slug === combSubjectSlug) || subjects[0];
    const subjName = subj?.title || "[TÊN MÔN HỌC]";
    const chosenChaps = (subj?.chapters || []).filter((c) => combSelectedIds.has(c.id));
    const chapLabels = chosenChaps.length
      ? chosenChaps.map((c) => `${c.chapterTitle} (${c.id})`).join("; ")
      : "[CHỌN ÍT NHẤT 1 CHƯƠNG]";
    const qCount = Math.max(4, Math.min(30, Number(combQuestionCount) || 10));
    const mistakeClause = combFocusMistakes
      ? `\n- Ưu tiên phân bổ 50–70% câu hỏi đánh trúng các conceptTags đang có trong Sổ lỗi sai / điểm yếu.`
      : "";
    return (
      `Dùng skill uet-study-compiler tạo 1 ĐỀ THI TỔNG HỢP mới (thang 10.0 chuẩn UET, gồm ${qCount} câu hỏi, kết hợp trắc nghiệm & tự luận/chứng minh có lời giải và rubric chi tiết) cho Môn [${subjName}] trong Learn Alone:\n` +
      `- Gộp kiến thức từ các chương: ${chapLabels}.\n` +
      `- Đặt \`"isCombined": true\` (hoặc id bắt đầu bằng \`tong-hop-\`) để đề tự động hiển thị vào mục "Luyện thi tổng hợp" và tab "Đề luyện" của môn.${mistakeClause}\n` +
      `- Chạy build_static_manifest.py, validate_content.py, unittest rồi đồng bộ lên GitHub Pages.`
    );
  }

  function renderFormFields() {
    const bodyEl = overlay.querySelector("#new-modal-fields");
    if (!bodyEl) return;

    if (activeTab === "add") {
      const subjectOpts = [
        ...subjects.map(
          (s) =>
            `<option value="${escapeHtml(s.title)}" ${addSubjectVal === s.title ? "selected" : ""}>${escapeHtml(s.title)}</option>`
        ),
        `<option value="__new__" ${addSubjectVal === "__new__" ? "selected" : ""}>+ Nhập tên môn học mới...</option>`,
      ].join("");

      bodyEl.innerHTML = `
        <div class="modal-form-grid">
          <div class="modal-field">
            <label for="new-add-subject">Môn học</label>
            <select id="new-add-subject" class="modal-control">${subjectOpts}</select>
          </div>
          <div class="modal-field ${addSubjectVal === "__new__" ? "" : "hidden"}" id="new-add-subject-custom-wrap">
            <label for="new-add-subject-custom">Tên môn học mới</label>
            <input id="new-add-subject-custom" type="text" class="modal-control"
                   placeholder="vd: Giải tích 2, Hệ điều hành..." value="${escapeHtml(addNewSubjectName)}" />
          </div>
          <div class="modal-field ${addSubjectVal === "__new__" ? "full-span" : ""}">
            <label for="new-add-chapter">Tên chương mới</label>
            <input id="new-add-chapter" type="text" class="modal-control"
                   placeholder="vd: Chương 7: Ma trận đối xứng & Dạng toàn phương" value="${escapeHtml(addChapterName)}" />
          </div>
        </div>`;

      bodyEl.querySelector("#new-add-subject")?.addEventListener("change", (e) => {
        addSubjectVal = e.target.value;
        renderFormFields();
        syncPromptPreview();
      });
      bodyEl.querySelector("#new-add-subject-custom")?.addEventListener("input", (e) => {
        addNewSubjectName = e.target.value;
        syncPromptPreview();
      });
      bodyEl.querySelector("#new-add-chapter")?.addEventListener("input", (e) => {
        addChapterName = e.target.value;
        syncPromptPreview();
      });
      return;
    }

    if (activeTab === "update") {
      if (!subjects.length) {
        bodyEl.innerHTML = `<div class="empty-box">Chưa có chương nào để cập nhật. Hãy chuyển sang tab "Thêm chương mới".</div>`;
        return;
      }
      const subj = subjects.find((s) => s.slug === updSubjectSlug) || subjects[0];
      updSubjectSlug = subj.slug;
      const chapters = subj.chapters || [];
      if (!chapters.some((c) => c.id === updCourseId)) {
        updCourseId = chapters[0]?.id || "";
      }

      bodyEl.innerHTML = `
        <div class="modal-form-grid">
          <div class="modal-field">
            <label for="new-upd-subject">Chọn Môn học</label>
            <select id="new-upd-subject" class="modal-control">
              ${subjects
                .map(
                  (s) =>
                    `<option value="${escapeHtml(s.slug)}" ${s.slug === updSubjectSlug ? "selected" : ""}>${escapeHtml(s.title)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="modal-field">
            <label for="new-upd-chapter">Chọn Chương cần cập nhật</label>
            <select id="new-upd-chapter" class="modal-control">
              ${chapters
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.id)}" ${c.id === updCourseId ? "selected" : ""}>${escapeHtml(c.chapterTitle)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="modal-field full-span">
            <label for="new-upd-note">Ghi chú bổ sung (tùy chọn)</label>
            <input id="new-upd-note" type="text" class="modal-control"
                   placeholder="vd: Bổ sung thêm ví dụ QR và câu chứng minh nâng cao..." value="${escapeHtml(updNote)}" />
          </div>
        </div>`;

      bodyEl.querySelector("#new-upd-subject")?.addEventListener("change", (e) => {
        updSubjectSlug = e.target.value;
        updCourseId = "";
        renderFormFields();
        syncPromptPreview();
      });
      bodyEl.querySelector("#new-upd-chapter")?.addEventListener("change", (e) => {
        updCourseId = e.target.value;
        syncPromptPreview();
      });
      bodyEl.querySelector("#new-upd-note")?.addEventListener("input", (e) => {
        updNote = e.target.value;
        syncPromptPreview();
      });
      return;
    }

    // Tab 3: Combined Exam
    if (!subjects.length) {
      bodyEl.innerHTML = `<div class="empty-box">Chưa có môn học nào. Hãy thêm chương mới trước.</div>`;
      return;
    }
    const subj = subjects.find((s) => s.slug === combSubjectSlug) || subjects[0];
    if (combSubjectSlug !== subj.slug) {
      combSubjectSlug = subj.slug;
      combSelectedIds = new Set(subj.chapters.map((c) => c.id));
    }

    bodyEl.innerHTML = `
      <div class="modal-form-grid">
        <div class="modal-field">
          <label for="new-comb-subject">Chọn Môn học</label>
          <select id="new-comb-subject" class="modal-control">
            ${subjects
              .map(
                (s) =>
                  `<option value="${escapeHtml(s.slug)}" ${s.slug === combSubjectSlug ? "selected" : ""}>${escapeHtml(s.title)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="modal-field">
          <label for="new-comb-count">Số lượng câu hỏi</label>
          <input id="new-comb-count" type="number" min="4" max="30" step="1" class="modal-control" value="${combQuestionCount}" />
        </div>
        <div class="modal-field full-span">
          <label>Tick chọn các chương muốn gộp</label>
          <div class="modal-checkbox-list">
            ${subj.chapters
              .map(
                (c) => `
                <label class="modal-check-item">
                  <input type="checkbox" value="${escapeHtml(c.id)}" ${combSelectedIds.has(c.id) ? "checked" : ""} />
                  <span>${escapeHtml(c.chapterTitle)}</span>
                </label>`
              )
              .join("")}
          </div>
          <label class="modal-check-item modal-check-inline">
            <input type="checkbox" id="new-comb-mistakes" ${combFocusMistakes ? "checked" : ""} />
            <span>Ưu tiên xoáy vào câu hỏi thuộc Sổ lỗi sai</span>
          </label>
        </div>
      </div>`;

    bodyEl.querySelector("#new-comb-subject")?.addEventListener("change", (e) => {
      combSubjectSlug = e.target.value;
      const nextSubj = subjects.find((s) => s.slug === combSubjectSlug);
      combSelectedIds = new Set((nextSubj?.chapters || []).map((c) => c.id));
      renderFormFields();
      syncPromptPreview();
    });
    bodyEl.querySelector("#new-comb-count")?.addEventListener("input", (e) => {
      combQuestionCount = Number(e.target.value) || 10;
      syncPromptPreview();
    });
    bodyEl.querySelectorAll(".modal-checkbox-list input[type=checkbox]").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) combSelectedIds.add(cb.value);
        else combSelectedIds.delete(cb.value);
        syncPromptPreview();
      });
    });
    bodyEl.querySelector("#new-comb-mistakes")?.addEventListener("change", (e) => {
      combFocusMistakes = e.target.checked;
      syncPromptPreview();
    });
  }

  function syncPromptPreview() {
    const pre = overlay.querySelector("#new-prompt-preview");
    if (pre) pre.textContent = buildPromptText();
  }

  overlay.innerHTML = `
    <div class="la-modal-dialog la-new-dialog">
      <div class="la-modal-head">
        <div class="la-modal-title-wrap">
          <span class="la-modal-badge">${icon("sparkles")}</span>
          <div>
            <h2 id="la-new-modal-title">Tạo & Cập nhật học liệu</h2>
            <p class="la-modal-sub">Chọn chế độ rồi sao chép Prompt gửi kèm tài liệu PDF cho Antigravity</p>
          </div>
        </div>
        <button type="button" class="icon-btn la-modal-close" aria-label="Đóng">${icon("x")}</button>
      </div>

      <div class="modal-seg-tabs" role="tablist" aria-label="Chế độ tạo prompt">
        <button type="button" class="modal-seg-tab ${activeTab === "add" ? "is-active" : ""}" data-tab="add" role="tab" aria-selected="${activeTab === "add"}">Thêm chương mới</button>
        <button type="button" class="modal-seg-tab ${activeTab === "update" ? "is-active" : ""}" data-tab="update" role="tab" aria-selected="${activeTab === "update"}">Cập nhật chương cũ</button>
        <button type="button" class="modal-seg-tab ${activeTab === "combined" ? "is-active" : ""}" data-tab="combined" role="tab" aria-selected="${activeTab === "combined"}">Tạo đề tổng hợp</button>
      </div>

      <div id="new-modal-fields" class="la-modal-body"></div>

      <div class="prompt-preview-card">
        <div class="prompt-preview-head">
          <span>Prompt mẫu sẵn sàng gửi Antigravity</span>
          <button type="button" id="btn-copy-new-prompt" class="btn btn-primary btn-xs">
            ${icon("copy")} <span>Copy Prompt</span>
          </button>
        </div>
        <pre id="new-prompt-preview" class="prompt-preview-code"></pre>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("is-open"));

  renderFormFields();
  syncPromptPreview();
  if (defaultAddNewSubject && activeTab === "add") {
    setTimeout(() => overlay.querySelector("#new-add-subject-custom")?.focus(), 40);
  }

  overlay.querySelectorAll(".modal-seg-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      activeTab = tabBtn.dataset.tab;
      overlay.querySelectorAll(".modal-seg-tab").forEach((b) => {
        const on = b.dataset.tab === activeTab;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      renderFormFields();
      syncPromptPreview();
    });
  });

  overlay.querySelector("#btn-copy-new-prompt")?.addEventListener("click", async () => {
    const text = overlay.querySelector("#new-prompt-preview")?.textContent || "";
    const copyBtn = overlay.querySelector("#btn-copy-new-prompt");
    try {
      await navigator.clipboard.writeText(text);
      if (copyBtn) copyBtn.innerHTML = `${icon("check")} <span>Đã Copy!</span>`;
      showToast?.("Đã sao chép Prompt! Dán vào chat kèm tài liệu PDF để biên soạn.");
      setTimeout(() => {
        if (copyBtn && copyBtn.isConnected) copyBtn.innerHTML = `${icon("copy")} <span>Copy Prompt</span>`;
      }, 1800);
    } catch {
      showToast?.("Không sao chép tự động được — hãy bôi đen khung Prompt và nhấn Ctrl+C.");
    }
  });

  const handleKey = (e) => {
    if (e.key === "Escape") {
      window.removeEventListener("keydown", handleKey);
      closeModal(overlay);
    }
  };
  window.addEventListener("keydown", handleKey);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest(".la-modal-close")) {
      window.removeEventListener("keydown", handleKey);
      closeModal(overlay);
    }
  });
}
