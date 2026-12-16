import { api } from "./api.js";
import {
  enhanceAcademicDom,
  escapeHtml,
  renderMarkdownHtml,
  renderMermaidDiagrams,
} from "./renderer.js";

export async function renderLessonView(
  root,
  { courseId, lessonId, targetSectionId, showToast, refreshMistakeBadge, onCleanup }
) {
  root.innerHTML = `<div class="loading-box">Đang tải bài học...</div>`;
  let slideOnly = false;
  let sidebarTab = "lessons";

  try {
    const data = await api.getLesson(courseId, lessonId);
    const { course, lesson, progress } = data;
    const completedSet = new Set(progress.completedSections || []);
    const recallStates = { ...(progress.activeRecallStates || {}) };
    const refsById = Object.fromEntries((course.references || []).map((r) => [r.id, r]));

    const paint = async () => {
      const sidebarLessonsHtml = (course.lessons || [])
        .map((l) => {
          const isCurrent = l.id === lesson.id;
          const secsDone = (l.sections || []).filter((s) => completedSet.has(`${l.id}::${s.id}`)).length;
          return `
            <a class="sidebar-lesson-link ${isCurrent ? "active" : ""}"
               href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}">
              <div>${escapeHtml(l.title)}</div>
              <div style="font-size:0.76rem;color:var(--text-muted);">${secsDone}/${l.sectionCount} mục • ~${l.estimatedMinutes || 20} phút</div>
            </a>
          `;
        })
        .join("");

      const coverageHtml = (course.coverageMap || []).length
        ? (course.coverageMap || [])
            .map(
              (c) => `
              <div class="coverage-item">
                <div><strong>${escapeHtml(c.topic)}</strong></div>
                <div style="color:var(--text-muted);">${escapeHtml(c.pdfFile)} • <span class="mono">${escapeHtml(c.pageRange)}</span></div>
                <a href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(c.lessonId)}?section=${encodeURIComponent(c.sectionId || "")}"
                   style="font-size:0.78rem;">→ Đi tới mục bài học</a>
              </div>
            `
            )
            .join("")
        : `<div style="font-size:0.84rem;color:var(--text-muted);">Chưa có bảng Coverage Map.</div>`;

      const sectionsHtml = (lesson.sections || [])
        .map((sec) => {
          const secKey = `${lesson.id}::${sec.id}`;
          const isDone = completedSet.has(secKey);

          const visibleBlocks = (sec.blocks || []).filter(
            (b) => !slideOnly || b.sourceType === "slide"
          );
          const blocksHtml = visibleBlocks.length
            ? visibleBlocks
                .map((blk) => {
                  const isSlide = blk.sourceType === "slide";
                  const badgeHtml = isSlide
                    ? `<span class="tag tag-slide">[Trong slide lớp] ${escapeHtml(blk.slidePages || "")}</span>`
                    : `<span class="tag tag-ref">[Mở rộng chuẩn ĐH]</span>`;
                  const refLinks = !isSlide
                    ? (blk.referenceIds || [])
                        .map((rid) => {
                          const r = refsById[rid];
                          if (!r) return `<code>${escapeHtml(rid)}</code>`;
                          return r.url
                            ? `<a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.title)}</a>`
                            : `<span>${escapeHtml(r.title)}</span>`;
                        })
                        .join(" • ")
                    : escapeHtml(blk.sourceFile || "");

                  return `
                    <div class="content-block ${escapeHtml(blk.sourceType)}">
                      <div class="block-meta">
                        ${badgeHtml}
                        <span style="color:var(--text-muted);">${refLinks}</span>
                      </div>
                      <div class="md-body">${renderMarkdownHtml(blk.markdown)}</div>
                    </div>
                  `;
                })
                .join("")
            : `<div class="empty-box" style="padding:14px;">Mục này chỉ có kiến thức mở rộng chuẩn ĐH (đang bật chế độ chỉ xem slide lớp).</div>`;

          const visibleDiagrams = (sec.diagrams || []).filter(
            (d) => !slideOnly || d.sourceType === "slide"
          );
          const diagramsHtml = visibleDiagrams
            .map((d) => {
              if (d.kind === "mermaid") {
                return `
                  <div class="diagram-card">
                    <div class="diagram-title">📐 ${escapeHtml(d.title || "Sơ đồ minh họa")}</div>
                    <div class="mermaid-box" data-mermaid-code="${escapeHtml(d.code || "")}">Đang vẽ sơ đồ...</div>
                    ${d.caption ? `<div class="diagram-caption">${escapeHtml(d.caption)}</div>` : ""}
                  </div>
                `;
              }
              if (typeof d.assetPath !== "string" || !d.assetPath.trim()) {
                return `
                  <div class="diagram-card">
                    <div class="warning-banner">Thiếu đường dẫn hình minh họa (<code>assetPath</code>) cho sơ đồ "${escapeHtml(d.title || "")}".</div>
                  </div>
                `;
              }
              const imgUrl = `/assets/${encodeURIComponent(courseId)}/${d.assetPath
                .split("/")
                .map(encodeURIComponent)
                .join("/")}`;
              return `
                <div class="diagram-card">
                  <div class="diagram-title">🖼️ ${escapeHtml(d.title || "Hình minh họa")}</div>
                  <img class="study-image" src="${imgUrl}" alt="${escapeHtml(d.title || "")}" data-caption="${escapeHtml(d.caption || d.title || "")}" />
                  ${d.caption ? `<div class="diagram-caption">${escapeHtml(d.caption)} (bấm ảnh để phóng to)</div>` : ""}
                </div>
              `;
            })
            .join("");

          const tipsHtml = (sec.examTips || []).length
            ? `<div class="tips-box">
                <strong>🎯 Lưu ý đi thi UET:</strong>
                <ul style="margin:6px 0 0;padding-left:20px;">
                  ${sec.examTips.map((t) => `<li class="md-body">${renderMarkdownHtml(t)}</li>`).join("")}
                </ul>
              </div>`
            : "";

          const recallHtml = (sec.activeRecall || [])
            .map((ar) => {
              const rKey = `${lesson.id}::${sec.id}::${ar.id}`;
              const curStatus = recallStates[rKey] || "";
              const statusTag =
                curStatus === "understood"
                  ? `<span class="tag tag-success">✓ Đã hiểu</span>`
                  : curStatus === "needs_review"
                  ? `<span class="tag tag-danger">⚠ Đã thêm vào Sổ lỗi sai</span>`
                  : `<span class="tag">Chưa kiểm tra</span>`;
              return `
                <div class="recall-card" data-sec-id="${escapeHtml(sec.id)}" data-recall-id="${escapeHtml(ar.id)}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                    <strong>🧠 Active Recall — Kiểm tra hiểu bản chất</strong>
                    <span class="recall-status-slot">${statusTag}</span>
                  </div>
                  <div class="md-body" style="margin-bottom:8px;">${renderMarkdownHtml(ar.question)}</div>
                  ${ar.hint ? `<details style="font-size:0.84rem;color:var(--text-muted);margin-bottom:8px;"><summary style="cursor:pointer;">Gợi ý nhỏ</summary><div>${renderMarkdownHtml(ar.hint)}</div></details>` : ""}
                  <textarea class="recall-thought" rows="2" placeholder="Tự thử trả lời hoặc ghi lại ý chính của bạn trước khi xem đáp án..."></textarea>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                    <button class="btn btn-secondary btn-sm btn-reveal-recall" type="button">Xem đáp án & giải thích</button>
                  </div>
                  <div class="recall-answer hidden" style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--recall-border);">
                    <div class="md-body">${renderMarkdownHtml(ar.answerMarkdown)}</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center;">
                      <button class="btn btn-success btn-sm btn-mark-recall" data-status="understood" type="button">✓ Đã hiểu vững</button>
                      <button class="btn btn-danger btn-sm btn-mark-recall" data-status="needs_review" type="button">⚠ Cần ôn lại (lưu Sổ lỗi sai)</button>
                    </div>
                  </div>
                </div>
              `;
            })
            .join("");

          return `
            <section class="card section-card" id="sec-${escapeHtml(sec.id)}">
              <div class="section-header">
                <div>
                  <h2>${escapeHtml(sec.title)}</h2>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                    ${(sec.conceptTags || []).map((t) => `<span class="tag mono">#${escapeHtml(t)}</span>`).join("")}
                  </div>
                </div>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.86rem;font-weight:600;cursor:pointer;">
                  <input type="checkbox" class="sec-complete-cb" data-sec-id="${escapeHtml(sec.id)}" ${isDone ? "checked" : ""} />
                  Hoàn thành mục
                </label>
              </div>
              ${blocksHtml}
              ${diagramsHtml}
              ${tipsHtml}
              ${recallHtml}
            </section>
          `;
        })
        .join("");

      const refsFooterHtml = (course.references || []).length
        ? `<section class="card">
            <h3 style="margin:0 0 10px;">📚 Nguồn tham khảo chuẩn đại học của môn</h3>
            <ul style="margin:0;padding-left:20px;font-size:0.9rem;">
              ${(course.references || [])
                .map(
                  (r) =>
                    `<li style="margin-bottom:6px;">
                      <strong>${escapeHtml(r.title)}</strong>${r.authorOrOrg ? ` — ${escapeHtml(r.authorOrOrg)}` : ""}
                      ${r.url ? ` (<a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">Mở nguồn</a>)` : ""}
                      ${r.note ? `<div style="color:var(--text-muted);font-size:0.84rem;">${escapeHtml(r.note)}</div>` : ""}
                    </li>`
                )
                .join("")}
            </ul>
          </section>`
        : "";

      root.innerHTML = `
        <div class="page-header">
          <div>
            <div style="font-size:0.86rem;color:var(--text-muted);margin-bottom:4px;">
              <a href="#/">← Môn học</a> / <span class="mono">${escapeHtml(course.code)}</span> ${escapeHtml(course.title)}
            </div>
            <h1>${escapeHtml(lesson.title)}</h1>
            <p>${escapeHtml(lesson.summary || "")}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn btn-primary btn-sm" href="#/course/${encodeURIComponent(courseId)}/exams">📝 Vào phòng thi thử</a>
          </div>
        </div>

        <div class="lesson-layout">
          <aside class="card sidebar">
            <div class="tabs">
              <button class="tab-btn ${sidebarTab === "lessons" ? "active" : ""}" data-tab="lessons" type="button">Bài học</button>
              <button class="tab-btn ${sidebarTab === "coverage" ? "active" : ""}" data-tab="coverage" type="button">Độ phủ PDF</button>
            </div>
            ${sidebarTab === "lessons" ? sidebarLessonsHtml : coverageHtml}
          </aside>

          <div>
            <div class="card filter-bar">
              <div style="font-size:0.88rem;">
                <strong>Chế độ hiển thị kiến thức:</strong>
                ${slideOnly ? "Đang lọc <strong>chỉ kiến thức trong slide lớp</strong> (ôn gấp)." : "Đang hiện <strong>đầy đủ (Slide lớp + Mở rộng chuẩn ĐH)</strong>."}
              </div>
              <div style="display:flex;gap:6px;">
                <button id="btn-filter-all" class="btn btn-sm ${!slideOnly ? "btn-primary" : "btn-secondary"}" type="button">Đầy đủ</button>
                <button id="btn-filter-slide" class="btn btn-sm ${slideOnly ? "btn-primary" : "btn-secondary"}" type="button">Chỉ kiến thức slide</button>
              </div>
            </div>

            ${
              (lesson.objectives || []).length
                ? `<div class="card" style="margin-bottom:18px;">
                    <strong>Mục tiêu sau bài học:</strong>
                    <ul style="margin:6px 0 0;padding-left:20px;font-size:0.9rem;">
                      ${lesson.objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join("")}
                    </ul>
                  </div>`
                : ""
            }

            ${sectionsHtml}
            ${refsFooterHtml}
          </div>
        </div>
      `;

      enhanceAcademicDom(root);
      await renderMermaidDiagrams(root);

      // Sidebar tab switch
      root.querySelectorAll(".tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          sidebarTab = btn.dataset.tab;
          paint();
        });
      });

      // Block-level source filter
      root.querySelector("#btn-filter-all")?.addEventListener("click", () => {
        slideOnly = false;
        paint();
      });
      root.querySelector("#btn-filter-slide")?.addEventListener("click", () => {
        slideOnly = true;
        paint();
      });

      // Section completion checkboxes
      root.querySelectorAll(".sec-complete-cb").forEach((cb) => {
        cb.addEventListener("change", async () => {
          const secId = cb.dataset.secId;
          const completed = cb.checked;
          try {
            await api.setProgress({ courseId, lessonId: lesson.id, sectionId: secId, completed });
            if (completed) completedSet.add(`${lesson.id}::${secId}`);
            else completedSet.delete(`${lesson.id}::${secId}`);
            showToast(completed ? "Đã đánh dấu hoàn thành mục." : "Đã bỏ đánh dấu hoàn thành.");
          } catch (e) {
            cb.checked = !completed;
            showToast(`Lỗi lưu tiến độ: ${e.message}`);
          }
        });
      });

      // Active Recall interactions
      const secById = Object.fromEntries((lesson.sections || []).map((s) => [s.id, s]));
      root.querySelectorAll(".recall-card").forEach((card) => {
        const revealBtn = card.querySelector(".btn-reveal-recall");
        const ansBox = card.querySelector(".recall-answer");
        revealBtn?.addEventListener("click", () => {
          ansBox?.classList.remove("hidden");
          revealBtn.classList.add("hidden");
        });

        card.querySelectorAll(".btn-mark-recall").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const secId = card.dataset.secId;
            const recallId = card.dataset.recallId;
            const status = btn.dataset.status;
            const sec = secById[secId];
            const ar = (sec?.activeRecall || []).find((x) => x.id === recallId);
            const thought = card.querySelector(".recall-thought")?.value?.trim() || "";
            const markBtns = card.querySelectorAll(".btn-mark-recall");
            markBtns.forEach((b) => (b.disabled = true));
            try {
              await api.recordActiveRecall({
                courseId,
                lessonId: lesson.id,
                sectionId: secId,
                recallId,
                status,
                questionText: ar?.question || "",
                answerMarkdown: ar?.answerMarkdown || "",
                conceptTags: ar?.conceptTags || sec?.conceptTags || [],
                note: thought ? `Ghi chú lúc tự kiểm tra: ${thought}` : "",
              });
              recallStates[`${lesson.id}::${secId}::${recallId}`] = status;
              const slot = card.querySelector(".recall-status-slot");
              if (slot) {
                slot.innerHTML =
                  status === "understood"
                    ? `<span class="tag tag-success">✓ Đã hiểu</span>`
                    : `<span class="tag tag-danger">⚠ Đã thêm vào Sổ lỗi sai</span>`;
              }
              await refreshMistakeBadge();
              showToast(
                status === "needs_review"
                  ? "Đã lưu vào Sổ lỗi sai & cập nhật weak-topics.json!"
                  : "Tuyệt vời! Đã ghi nhận bạn hiểu vững mục này."
              );
            } catch (e) {
              showToast(`Lỗi lưu Active Recall: ${e.message}`);
            } finally {
              markBtns.forEach((b) => (b.disabled = false));
            }
          });
        });
      });
    };

    const handleThemeChange = () => {
      renderMermaidDiagrams(root);
    };
    window.addEventListener("uet:themechange", handleThemeChange);
    onCleanup?.(() => window.removeEventListener("uet:themechange", handleThemeChange));

    await paint();

    if (targetSectionId) {
      const targetEl = document.getElementById(`sec-${targetSectionId}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        showToast("Mục lý thuyết cũ đã được gộp hoặc đổi vị trí trong bài học này.");
      }
    }
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Không tải được bài học: ${escapeHtml(err.message)}</div>`;
  }
}
