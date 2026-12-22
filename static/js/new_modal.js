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
  defaultCourseId = "",
  defaultNote = "",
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
  let addHasSeparateExercises = true;

  let updSubjectSlug = initialSubject ? initialSubject.slug : "";
  let updCourseId =
    (initialSubject?.chapters?.some((c) => c.id === defaultCourseId)
      ? defaultCourseId
      : initialSubject?.chapters?.[0]?.id) || "";
  let updNote = defaultNote || "";
  let updHasSeparateExercises = true;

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
    const FILE_CLASSIFY_DIRECTIVE =
      `   - PHÂN LOẠI FILE & TỰ ĐỘNG GIẢI BÀI TẬP: Trong các file tôi đính kèm, hãy tự động phân biệt dựa trên nội dung/tên file:\n` +
      `     (1) File chứa kiến thức/slide bài giảng → dùng để soạn mục Bài học (\`lessons/*.json\`) và Đề luyện (\`exams/*.json\`).\n` +
      `     (2) File chỉ chứa bài tập (phiếu bài tập / đề bài, kể cả khi chưa có lời giải sẵn) → TUYỆT ĐỐI KHÔNG trộn vào phần lý thuyết; phải tự động bóc tách toàn bộ câu hỏi và tự biên soạn lời giải vào \`content/courses/<courseId>/exercises.json\` theo đúng Schema (\`subjectId\`, \`chapterId\` khớp \`courseId\`, và mảng \`exercises[]\` gồm \`id\`, \`subjectId\`, \`chapterId\`, \`title\`, \`problem\`, \`solution\`, \`isCompleted: false\`; với bài nhiều ý \`(a), (b)...\` thì tách \`stem\` + \`subQuestions[]\` để mỗi ý có \`solution\` riêng). Cấu trúc \`solution\` BẮT BUỘC là object \`{ "steps": [{ "stepTitle": "...", "content": "..." }], "finalAnswer": "..." }\` (mọi công thức chuẩn KaTeX double-escape \\\\ trong JSON; không cần sinh \`hint\`). Với mỗi bài tập, chỉ cần trình bày trực tiếp Lời giải chi tiết theo từng bước (Bước 1, Bước 2, Bước 3...) và Đáp số cuối cùng. Tuyệt đối KHÔNG làm tắt hoặc nhảy cóc các phép biến đổi trung gian (như biến đổi ma trận, tính định thức, giải hệ phương trình...); nếu file gốc viết tắt thì AI phải tự triển khai đầy đủ từng bước tính toán trung gian để người học dễ hiểu nhất. Mỗi bước BẮT BUỘC phải giải thích rõ **tại sao** chọn phương pháp/phép biến đổi đó (vd: lý do chọn $u, dv$ theo LIATE, kiểm tra dạng vô định trước L'Hôpital, chỉ rõ từng phép biến đổi sơ cấp hàng $R_i \\leftarrow \\dots$, nêu ẩn tự do rồi thế ngược) — tuyệt đối không chỉ chặt một lời giải ngắn thành nhiều khung.\n` +
      `     (3) Nếu không có file bài tập đính kèm thì để trống kho bài tập của chương (KHÔNG tự tạo hoặc bịa \`exercises.json\`); nếu chỉ đính kèm file bài tập cho chương đã có thì giữ nguyên \`lessons/*.json\` và \`exams/*.json\`, chỉ tạo/cập nhật \`exercises.json\`.\n`;

    if (activeTab === "add") {
      const subjName =
        addSubjectVal === "__new__"
          ? addNewSubjectName.trim() || "[TÊN MÔN HỌC MỚI, vd: Giải tích 2]"
          : addSubjectVal;
      const chapName = addChapterName.trim() || "[TÊN CHƯƠNG MỚI, vd: Chương 7: Ma trận đối xứng & Dạng toàn phương]";
      const exClause = addHasSeparateExercises ? FILE_CLASSIFY_DIRECTIVE : "";
      return (
        `Dùng skill uet-study-compiler biên soạn Môn [${subjName}] — [${chapName}] từ tài liệu đính kèm vào Learn Alone (tuân thủ 100% schema tại content/schema/learn-alone.schema.json, tuyệt đối không hardcode vào JS giao diện):\n` +
        `1. Tạo \`course.json\` (có \`themeKey\`, \`coverageMap\`, \`lessonOrder\`) và các file \`lessons/*.json\` với đầy đủ 4 khối chuẩn cho mỗi mục:\n` +
        `   - Tên bài học phải đặt ngắn gọn, tự nhiên; TUYỆT ĐỐI KHÔNG gắn kèm số mục giáo trình trong ngoặc đơn ở cuối tên bài (ví dụ cấm ghi kiểu (6.1 & 6.4) hay (2.1)). Áp dụng tương tự cho tiêu đề \`comparisonTable.title\`.\n` +
        `   - Định nghĩa & Công thức: viết chuẩn KaTeX (double-escape \\\\ trong JSON), tách chứng minh dài vào \`<details>\`, không viết tắt và không ghi số trang slide trong nội dung.\n` +
        `   - Thuật toán giải nhanh: đánh số từng bước \`1. 2. 3.\` để UI tự dựng Timeline dọc.\n` +
        `   - Ví dụ đặc trưng: kèm mức độ, gợi ý hướng đi và lời giải từng bước.\n` +
        `   - Bẫy hay gặp: chỉ ra lỗi sai kinh điển để UI tự render thành thẻ giấy note + nút ghim Sổ lỗi sai.\n` +
        `   - Bắt buộc có ít nhất 1 khối Minh họa trực quan tương tác dùng chuẩn \`diagrams[].panels[].interactiveSpec\` (\`mode: "slider-states"\` hoặc \`"toggle-states"\`, tối thiểu 2 trạng thái SVG Dark Lab dùng \`var(--svg-*)\` kèm thanh trượt/nút chọn phù hợp bài học), cộng \`comparisonTable\` 3 cột và \`activeRecall\`.\n` +
        exClause +
        `2. Đồng thời tạo bộ ĐỀ LUYỆN chuẩn UET (\`exams/01-*-exam.json\`, \`courseId\` trùng khớp đúng chương, thang 10.0, đủ MCQ + Đúng/Sai + Tự luận có \`solutionMarkdown\` & \`rubric[]\` cộng đúng tổng điểm).\n` +
        `3. Chạy \`python scripts/build_static_manifest.py\`, \`python scripts/validate_content.py\`, \`python -m unittest discover -s tests\` rồi đồng bộ lên GitHub Pages.`
      );
    }

    if (activeTab === "update") {
      const subj = subjects.find((s) => s.slug === updSubjectSlug) || subjects[0];
      const chap = subj?.chapters?.find((c) => c.id === updCourseId) || subj?.chapters?.[0];
      const subjName = subj?.title || "[TÊN MÔN HỌC]";
      const chapName = chap?.chapterTitle || "[CHƯƠNG CẦN CẬP NHẬT]";
      const cid = chap?.id || "";
      const extraNote = updNote.trim() ? `\n- Yêu cầu bổ sung / chỉnh sửa cụ thể: ${updNote.trim()}` : "";
      const exClause = updHasSeparateExercises ? `\n${FILE_CLASSIFY_DIRECTIVE.trimEnd()}` : "";
      return (
        `Dùng skill uet-study-compiler cập nhật lại Môn [${subjName}] — [${chapName}] (thư mục content/courses/${cid}/) theo đúng schema content/schema/learn-alone.schema.json:\n` +
        `1. Giữ nguyên toàn bộ id cũ (\`lesson.id\`, \`section.id\`, \`question.id\`, \`exercise.id\`) để bảo toàn tiến độ học, điểm thành thạo, highlight và Sổ lỗi sai.\n` +
        `2. Cập nhật đầy đủ cả BÀI HỌC (4 khối: Định nghĩa & Công thức KaTeX double-escaped, Thuật toán các bước, Ví dụ đặc trưng, Bẫy hay gặp; ít nhất 1 panel tương tác chuẩn \`interactiveSpec\` với SVG Dark Lab \`var(--svg-*)\`; \`comparisonTable\` 3 cột; \`activeRecall\`) LẪN ĐỀ LUYỆN (\`exams/*.json\`, \`courseId: "${cid}"\`, thang 10.0, rubric khớp tổng điểm). Tên bài học phải đặt ngắn gọn, tự nhiên; TUYỆT ĐỐI KHÔNG gắn kèm số mục giáo trình trong ngoặc đơn ở cuối tên bài (ví dụ cấm ghi kiểu (6.1 & 6.4) hay (2.1)).${exClause}${extraNote}\n` +
        `3. Chạy \`python scripts/build_static_manifest.py\`, \`python scripts/validate_content.py\`, \`python -m unittest discover -s tests\` rồi đồng bộ lên GitHub Pages.`
      );
    }

    // Tab 3: Combined Exam
    const subj = subjects.find((s) => s.slug === combSubjectSlug) || subjects[0];
    const subjName = subj?.title || "[TÊN MÔN HỌC]";
    const chosenChaps = (subj?.chapters || []).filter((c) => combSelectedIds.has(c.id));
    const chapLabels = chosenChaps.length
      ? chosenChaps.map((c) => `${c.chapterTitle} (${c.id})`).join("; ")
      : "[CHỌN ÍT NHẤT 1 CHƯƠNG]";
    const targetCourseId = chosenChaps[0]?.id || subj?.firstCourseId || "[COURSE_ID]";
    const qCount = Math.max(4, Math.min(30, Number(combQuestionCount) || 10));
    const mistakeClause = combFocusMistakes
      ? `\n- Ưu tiên phân bổ 50–70% câu hỏi đánh trúng các \`conceptTags\` đang có trong Sổ lỗi sai / điểm yếu.`
      : "";
    return (
      `Dùng skill uet-study-compiler tạo 1 ĐỀ THI TỔNG HỢP mới cho Môn [${subjName}] theo chuẩn Exam trong \`content/schema/learn-alone.schema.json\`:\n` +
      `- Lưu trong \`content/courses/${targetCourseId}/exams/tong-hop-*.json\` với \`"courseId": "${targetCourseId}"\`, \`"isCombined": true\` (để tự động hiện vào mục "Luyện thi tổng hợp" trên Dashboard và tab "Đề luyện" của môn). Đặt tiêu đề ngắn gọn, tự nhiên; KHÔNG gắn kèm cụm số mục giáo trình trong ngoặc đơn ở cuối tiêu đề.\n` +
      `- Gộp kiến thức từ các chương: ${chapLabels} (tổng ${qCount} câu hỏi, kết hợp trắc nghiệm, Đúng/Sai giải thích và tự luận chuẩn UET thang \`totalPoints: 10.0\`).\n` +
      `- Mọi câu hỏi bắt buộc có \`solutionMarkdown\` chuẩn KaTeX (double-escape \\\\ trong JSON), \`relatedLessonId\`, \`relatedSectionId\`, \`conceptTags\`, và \`rubric[]\` có tổng điểm khớp chính xác \`question.points\`.${mistakeClause}\n` +
      `- Chạy \`python scripts/build_static_manifest.py\`, \`python scripts/validate_content.py\`, \`python -m unittest discover -s tests\` rồi đồng bộ lên GitHub Pages.`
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
          <div class="modal-field full-span">
            <label class="modal-checkbox-row" for="new-add-separate-ex">
              <input id="new-add-separate-ex" type="checkbox" ${addHasSeparateExercises ? "checked" : ""} />
              <span>Có đính kèm file Bài tập riêng (tách vào mục Bài tập theo từng Chương)</span>
            </label>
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
      bodyEl.querySelector("#new-add-separate-ex")?.addEventListener("change", (e) => {
        addHasSeparateExercises = Boolean(e.target.checked);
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
          <div class="modal-field full-span">
            <label class="modal-checkbox-row" for="new-upd-separate-ex">
              <input id="new-upd-separate-ex" type="checkbox" ${updHasSeparateExercises ? "checked" : ""} />
              <span>Có đính kèm file Bài tập riêng (tách vào mục Bài tập theo từng Chương)</span>
            </label>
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
      bodyEl.querySelector("#new-upd-separate-ex")?.addEventListener("change", (e) => {
        updHasSeparateExercises = Boolean(e.target.checked);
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
