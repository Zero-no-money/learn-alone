import { api } from "./api.js";
import { icon } from "./icons.js";
import {
  enhanceAcademicDom,
  escapeHtml,
  openLightbox,
  openSvgLightbox,
  renderMarkdownHtml,
  renderMermaidDiagrams,
} from "./renderer.js";

// Persist horizontal active underline position across lesson switches for smooth sliding
let lastTaskbarIndicator = { left: null, width: null };

function shortTabTitle(title, idx) {
  const clean = String(title || "").trim();
  if (!clean) return `Bài ${idx + 1}`;
  // Trim trailing parenthetical like "(5.1 – 5.2)" so horizontal tabs stay super crisp
  return clean.replace(/\s*\([^)]*\)\s*$/, "");
}

export async function renderLessonView(
  root,
  { courseId, lessonId, targetSectionId, showToast, refreshMistakeBadge, onCleanup }
) {
  root.innerHTML = `<div class="loading-box">Đang tải bài học...</div>`;

  let sectionObserver = null;
  let taskbarCollapsed = localStorage.getItem("uet_taskbar_collapsed") === "1";

  try {
    const data = await api.getLesson(courseId, lessonId);
    const { course, lesson, progress } = data;
    const completedSet = new Set(progress.completedSections || []);
    const recallStates = { ...(progress.activeRecallStates || {}) };
    const refsById = Object.fromEntries((course.references || []).map((r) => [r.id, r]));

    const lessonsList = course.lessons || [];
    const currentIdx = lessonsList.findIndex((l) => l.id === lesson.id);
    const prevLesson = currentIdx > 0 ? lessonsList[currentIdx - 1] : null;
    const nextLesson = currentIdx >= 0 && currentIdx < lessonsList.length - 1 ? lessonsList[currentIdx + 1] : null;

    let activeSectionId = targetSectionId || lesson.sections?.[0]?.id || "";

    const teardownObservers = () => {
      if (sectionObserver) {
        sectionObserver.disconnect();
        sectionObserver = null;
      }
    };

    const syncTaskbarBar = (animateFromPrevious = false) => {
      const strip = root.querySelector(".taskbar-lessons");
      const bar = root.querySelector(".taskbar-active-bar");
      const activeTab = strip?.querySelector(".taskbar-lesson-tab.active");
      if (!strip || !bar || !activeTab) return;

      const nextLeft = activeTab.offsetLeft + 8;
      const nextWidth = Math.max(24, activeTab.offsetWidth - 16);

      if (animateFromPrevious && lastTaskbarIndicator.left !== null && lastTaskbarIndicator.width !== null) {
        bar.style.transition = "none";
        bar.style.transform = `translateX(${lastTaskbarIndicator.left}px)`;
        bar.style.width = `${lastTaskbarIndicator.width}px`;
        bar.classList.add("visible");
        void bar.offsetWidth;
        bar.style.transition = "";
      }

      bar.style.transform = `translateX(${nextLeft}px)`;
      bar.style.width = `${nextWidth}px`;
      bar.classList.add("visible");
      lastTaskbarIndicator = { left: nextLeft, width: nextWidth };

      // Ensure active tab is visible inside horizontal scroll container
      if (typeof activeTab.scrollIntoView === "function") {
        activeTab.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
      }
    };

    const secTitleById = Object.fromEntries((lesson.sections || []).map((s) => [s.id, s.title]));

    const setActiveSectionPill = (secId) => {
      if (!secId) return;
      activeSectionId = secId;
      root.querySelectorAll(".taskbar-sec-pill").forEach((pill) => {
        pill.classList.toggle("active", pill.dataset.secId === secId);
      });
      const compactSec = root.querySelector("#taskbar-compact-sec");
      if (compactSec && secTitleById[secId]) {
        compactSec.textContent = secTitleById[secId];
      }
    };

    const lessonTabsHtml = lessonsList
      .map((l, idx) => {
        const isCurrent = l.id === lesson.id;
        const secs = l.sections || [];
        const secsDone = secs.filter((s) => completedSet.has(`${l.id}::${s.id}`)).length;
        return `
          <a class="taskbar-lesson-tab ${isCurrent ? "active" : ""}"
             href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}"
             title="${escapeHtml(l.title)}">
            <span class="taskbar-lesson-label">${escapeHtml(shortTabTitle(l.title, idx))}</span>
            <span class="taskbar-lesson-count" data-count-lid="${escapeHtml(l.id)}">${secsDone}/${l.sectionCount}</span>
          </a>
        `;
      })
      .join("");

    const sectionPillsHtml = (lesson.sections || []).length
      ? `<div class="taskbar-secondary">
           <span class="taskbar-sec-heading">Trong bài:</span>
           ${(lesson.sections || [])
             .map((s) => {
               const done = completedSet.has(`${lesson.id}::${s.id}`);
               const isAct = s.id === activeSectionId;
               return `
                 <a class="taskbar-sec-pill ${isAct ? "active" : ""}"
                    data-sec-id="${escapeHtml(s.id)}"
                    data-sub-key="${escapeHtml(lesson.id)}::${escapeHtml(s.id)}"
                    href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(lesson.id)}?section=${encodeURIComponent(s.id)}">
                   <span class="status-dot ${done ? "done" : ""}"></span>
                   <span>${escapeHtml(s.title)}</span>
                 </a>
               `;
             })
             .join("")}
         </div>`
      : "";

    const sectionsHtml = (lesson.sections || [])
      .map((sec) => {
        const secKey = `${lesson.id}::${sec.id}`;
        const isDone = completedSet.has(secKey);

        const blocksHtml = (sec.blocks || [])
          .map((blk) => {
            const isSlide = blk.sourceType === "slide";
            if (isSlide) {
              return `
                <div class="content-block slide">
                  <div class="block-content-wrap md-body">${renderMarkdownHtml(blk.markdown)}</div>
                </div>
              `;
            }

            const refSummary = (blk.referenceIds || [])
              .map((rid) => refsById[rid]?.title || rid)
              .join(" · ");

            return `
              <div class="content-block university_reference">
                <div class="block-meta">
                  <div class="block-meta-left">
                    <span class="ref-cap-badge">${icon("graduationCap")} <span>Mở rộng chuẩn đại học</span></span>
                    ${refSummary ? `<span class="ref-source-summary">${escapeHtml(refSummary)}</span>` : ""}
                  </div>
                  <button class="btn btn-ghost btn-xs btn-toggle-block" type="button" aria-expanded="true">
                    <span>Thu gọn</span>
                    ${icon("chevronDown")}
                  </button>
                </div>
                <div class="block-collapse">
                  <div class="block-collapse-inner">
                    <div class="ref-inner-divider"></div>
                    <div class="block-content-wrap md-body">${renderMarkdownHtml(blk.markdown)}</div>
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        const diagramsHtml = (sec.diagrams || [])
          .map((d) => {
            const footerHtml = d.caption
              ? `<div class="diagram-footer">${icon("info")} <span>${escapeHtml(d.caption)}</span></div>`
              : "";

            if (d.kind === "mermaid") {
              return `
                <div class="diagram-card">
                  <div class="diagram-header">
                    <div class="diagram-title">${icon("layers")} <span>${escapeHtml(d.title || "Sơ đồ minh họa")}</span></div>
                  </div>
                  <div class="diagram-body">
                    <div class="mermaid-box" data-mermaid-code="${escapeHtml(d.code || "")}">Đang vẽ sơ đồ...</div>
                  </div>
                  ${footerHtml}
                </div>
              `;
            }

            if (d.kind === "svg") {
              const panels = Array.isArray(d.panels) && d.panels.length ? d.panels : null;
              const innerMarkup = panels
                ? `<div class="svg-subgrid cols-${Math.min(3, panels.length)}">
                    ${panels
                      .map(
                        (p) => `
                        <div class="svg-subcard">
                          <div class="svg-subcard-title">
                            <span>${escapeHtml(p.title || "")}</span>
                            ${p.badge ? `<span class="svg-subcard-badge">${escapeHtml(p.badge)}</span>` : ""}
                          </div>
                          <div class="svg-canvas">${p.svg || ""}</div>
                        </div>
                      `
                      )
                      .join("")}
                  </div>`
                : `<div class="svg-subcard">
                     <div class="svg-canvas">${d.svg || ""}</div>
                   </div>`;

              return `
                <div class="diagram-card" data-diagram-kind="svg" data-caption="${escapeHtml(d.caption || d.title || "")}">
                  <div class="diagram-header">
                    <div class="diagram-title">${icon("layers")} <span>${escapeHtml(d.title || "Minh họa hình học")}</span></div>
                    <button class="diagram-zoom-btn" type="button" title="Phóng to sơ đồ" aria-label="Phóng to sơ đồ">
                      ${icon("maximize2")}
                    </button>
                  </div>
                  <div class="diagram-body">${innerMarkup}</div>
                  ${footerHtml}
                </div>
              `;
            }

            if (typeof d.assetPath !== "string" || !d.assetPath.trim()) {
              return `<div class="warning-banner">Thiếu đường dẫn ảnh cho "${escapeHtml(d.title || "")}".</div>`;
            }
            const imgUrl = `/assets/${encodeURIComponent(courseId)}/${d.assetPath
              .split("/")
              .map(encodeURIComponent)
              .join("/")}`;
            return `
              <div class="diagram-card" data-diagram-kind="image" data-img-src="${imgUrl}" data-caption="${escapeHtml(d.caption || d.title || "")}">
                <div class="diagram-header">
                  <div class="diagram-title">${icon("image")} <span>${escapeHtml(d.title || "Hình minh họa")}</span></div>
                  <button class="diagram-zoom-btn" type="button" title="Phóng to hình" aria-label="Phóng to hình">
                    ${icon("maximize2")}
                  </button>
                </div>
                <div class="diagram-body">
                  <div class="svg-subcard">
                    <img class="study-image" src="${imgUrl}" alt="${escapeHtml(d.title || "")}" data-caption="${escapeHtml(d.caption || d.title || "")}" />
                  </div>
                </div>
                ${footerHtml}
              </div>
            `;
          })
          .join("");

        const tipsHtml = (sec.examTips || []).length
          ? `<div class="tips-box">
              <div class="tips-header">${icon("lightbulb")} <span>Lưu ý đi thi</span></div>
              <ul>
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
                ? `<span class="tag tag-success">${icon("check")} Đã hiểu</span>`
                : curStatus === "needs_review"
                ? `<span class="tag tag-danger">${icon("alertCircle")} Đã lưu lỗi sai</span>`
                : `<span class="tag">Kiểm tra nhanh</span>`;

            return `
              <div class="recall-card" data-sec-id="${escapeHtml(sec.id)}" data-recall-id="${escapeHtml(ar.id)}">
                <div class="recall-header">
                  <span style="display:inline-flex;align-items:center;gap:6px;">${icon("sparkles")} Kiểm tra hiểu bài</span>
                  <span class="recall-status-slot">${statusTag}</span>
                </div>
                <div class="md-body" style="margin-bottom:10px;">${renderMarkdownHtml(ar.question)}</div>
                <div class="recall-actions-bar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <button class="btn btn-secondary btn-xs btn-open-recall" type="button">Tự trả lời &amp; xem đáp án</button>
                  ${ar.hint ? `<button class="btn btn-ghost btn-xs btn-show-hint" type="button">Gợi ý</button>` : ""}
                </div>
                ${ar.hint ? `<div class="recall-hint hidden" style="margin-top:8px;font-size:0.84rem;color:var(--text-muted);">${renderMarkdownHtml(ar.hint)}</div>` : ""}
                <div class="recall-work hidden" style="margin-top:10px;">
                  <textarea class="recall-thought" rows="2" placeholder="Ghi nhanh ý chính của bạn trước khi mở đáp án..."></textarea>
                  <div style="margin-top:8px;">
                    <button class="btn btn-primary btn-xs btn-reveal-recall" type="button">Hiện đáp án chuẩn</button>
                  </div>
                </div>
                <div class="recall-answer hidden" style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--border-strong);">
                  <div class="md-body">${renderMarkdownHtml(ar.answerMarkdown)}</div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                    <button class="btn btn-success btn-xs btn-mark-recall" data-status="understood" type="button">${icon("check")} Đã hiểu vững</button>
                    <button class="btn btn-danger btn-xs btn-mark-recall" data-status="needs_review" type="button">${icon("alertCircle")} Lưu Sổ lỗi sai</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <section class="section-card" id="sec-${escapeHtml(sec.id)}" data-sec-id="${escapeHtml(sec.id)}">
            <div class="section-header">
              <h2>${escapeHtml(sec.title)}</h2>
              <button type="button" class="complete-btn ${isDone ? "is-done" : ""}" data-sec-id="${escapeHtml(sec.id)}" aria-pressed="${isDone}">
                <span class="complete-icon-ring">${icon("check")}</span>
                <span class="complete-label">${isDone ? "Đã học" : "Đánh dấu xong"}</span>
              </button>
            </div>
            ${blocksHtml}
            ${diagramsHtml}
            ${tipsHtml}
            ${recallHtml}
          </section>
        `;
      })
      .join("");

    const objectivesHtml = (lesson.objectives || []).length
      ? `<div class="smooth-accordion">
          <button type="button" class="smooth-accordion-trigger" aria-expanded="false">
            <span>Mục tiêu bài học (${lesson.objectives.length})</span>
            ${icon("chevronDown")}
          </button>
          <div class="smooth-accordion-collapse">
            <div class="smooth-accordion-inner">
              <div class="smooth-accordion-body">
                <ul style="margin:0;padding-left:18px;">
                  ${lesson.objectives.map((o) => `<li class="md-body" style="margin-bottom:5px;">${renderMarkdownHtml(o)}</li>`).join("")}
                </ul>
              </div>
            </div>
          </div>
        </div>`
      : "";

    const refsFooterHtml = (course.references || []).length
      ? `<div class="smooth-accordion">
          <button type="button" class="smooth-accordion-trigger" aria-expanded="false">
            <span>Tài liệu tham khảo chuẩn đại học (${course.references.length})</span>
            ${icon("chevronDown")}
          </button>
          <div class="smooth-accordion-collapse">
            <div class="smooth-accordion-inner">
              <div class="smooth-accordion-body">
                <ul style="margin:0;padding-left:18px;">
                  ${(course.references || [])
                    .map(
                      (r) =>
                        `<li style="margin-bottom:6px;">
                          <strong>${escapeHtml(r.title)}</strong>${r.authorOrOrg ? ` — ${escapeHtml(r.authorOrOrg)}` : ""}
                          ${r.url ? ` · <a href="${escapeHtml(r.url)}" target="_blank" rel="noopener">Mở nguồn ${icon("externalLink")}</a>` : ""}
                        </li>`
                    )
                    .join("")}
                </ul>
              </div>
            </div>
          </div>
        </div>`
      : "";

    const pagerHtml =
      prevLesson || nextLesson
        ? `<nav class="lesson-pager" aria-label="Chuyển bài học">
            ${
              prevLesson
                ? `<a class="pager-card prev" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(prevLesson.id)}">
                     <span class="pager-kicker">← Bài trước</span>
                     <span class="pager-title">${escapeHtml(prevLesson.title)}</span>
                   </a>`
                : `<div></div>`
            }
            ${
              nextLesson
                ? `<a class="pager-card next" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(nextLesson.id)}">
                     <span class="pager-kicker">Bài tiếp theo →</span>
                     <span class="pager-title">${escapeHtml(nextLesson.title)}</span>
                   </a>`
                : `<div></div>`
            }
          </nav>`
        : "";

    const curShortTitle = shortTabTitle(lesson.title, Math.max(0, currentIdx));
    const curSecTitle = secTitleById[activeSectionId] || "";

    root.innerHTML = `
      <div class="lesson-page">
        <nav id="lesson-taskbar" class="lesson-taskbar ${taskbarCollapsed ? "is-collapsed" : ""}" aria-label="Thanh tác vụ bài học">
          <div class="taskbar-compact">
            <div class="taskbar-compact-left">
              <a class="taskbar-back" href="#/" title="Quay lại danh sách môn học">
                ${icon("arrowLeft")} <span>Môn học</span>
              </a>
              <span class="taskbar-divider" aria-hidden="true"></span>
              <span class="taskbar-compact-title">${escapeHtml(curShortTitle)}</span>
              ${curSecTitle ? `<span style="color:var(--text-muted);">·</span><span id="taskbar-compact-sec" class="taskbar-compact-sec">${escapeHtml(curSecTitle)}</span>` : ""}
            </div>
            <div class="taskbar-actions">
              <a class="btn btn-secondary btn-xs" href="#/course/${encodeURIComponent(courseId)}/exams">
                ${icon("clipboard")} Thi thử
              </a>
              <button id="btn-expand-taskbar" class="taskbar-toggle-btn" type="button" aria-expanded="false" title="Mở thanh bài học">
                ${icon("chevronDown")} <span>Mở thanh bài học</span>
              </button>
            </div>
          </div>

          <div class="taskbar-expanded-wrap">
            <div class="taskbar-expanded-inner">
              <div class="taskbar-primary">
                <a class="taskbar-back" href="#/" title="Quay lại danh sách môn học">
                  ${icon("arrowLeft")} <span>Môn học</span>
                </a>
                <span class="taskbar-divider" aria-hidden="true"></span>
                <div class="taskbar-lessons">
                  <div class="taskbar-active-bar" aria-hidden="true"></div>
                  ${lessonTabsHtml}
                </div>
                <div class="taskbar-actions">
                  <a class="btn btn-primary btn-xs" href="#/course/${encodeURIComponent(courseId)}/exams">
                    ${icon("clipboard")} Luyện đề thi
                  </a>
                  <button id="btn-collapse-taskbar" class="taskbar-toggle-btn" type="button" aria-expanded="true" title="Thu gọn thanh tác vụ">
                    ${icon("chevronUp")} <span>Thu gọn</span>
                  </button>
                </div>
              </div>
              ${sectionPillsHtml}
            </div>
          </div>
        </nav>

        <div class="lesson-main page-enter">
          <div class="lesson-hero">
            <div class="lesson-course-kicker">${escapeHtml(course.title)}</div>
            <h1 class="lesson-header-title">${escapeHtml(lesson.title)}</h1>
          </div>

          ${objectivesHtml}
          ${sectionsHtml}
          ${refsFooterHtml}
          ${pagerHtml}
        </div>
      </div>
    `;

    enhanceAcademicDom(root);
    await renderMermaidDiagrams(root);

    // Position sliding horizontal active bar under current lesson tab
    if (!taskbarCollapsed) {
      window.requestAnimationFrame(() => syncTaskbarBar(true));
    }

    // Collapse / Expand Top Taskbar (persisted in localStorage)
    const taskbarEl = root.querySelector("#lesson-taskbar");
    root.querySelector("#btn-collapse-taskbar")?.addEventListener("click", () => {
      taskbarCollapsed = true;
      localStorage.setItem("uet_taskbar_collapsed", "1");
      taskbarEl?.classList.add("is-collapsed");
    });
    root.querySelector("#btn-expand-taskbar")?.addEventListener("click", () => {
      taskbarCollapsed = false;
      localStorage.setItem("uet_taskbar_collapsed", "0");
      taskbarEl?.classList.remove("is-collapsed");
      window.requestAnimationFrame(() => syncTaskbarBar(false));
    });

    const handleResize = () => syncTaskbarBar(false);
    window.addEventListener("resize", handleResize);

    // Scroll-spy sections so top taskbar section pills track reading position
    if ("IntersectionObserver" in window) {
      sectionObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible.length) {
            const sid = visible[0].target.dataset.secId;
            if (sid && sid !== activeSectionId) {
              setActiveSectionPill(sid);
            }
          }
        },
        { rootMargin: "-170px 0px -55% 0px", threshold: 0.05 }
      );
      root.querySelectorAll(".section-card[data-sec-id]").forEach((el) => sectionObserver.observe(el));
    }

    // Smooth jump when clicking a section quick-jump pill
    root.querySelectorAll(".taskbar-sec-pill").forEach((pill) => {
      pill.addEventListener("click", (e) => {
        const sid = pill.dataset.secId;
        if (sid) {
          e.preventDefault();
          setActiveSectionPill(sid);
          document.getElementById(`sec-${sid}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });

    // Diagram Maximize2 zoom buttons (supports both inline SVG sub-cards and images)
    root.querySelectorAll(".diagram-card .diagram-zoom-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".diagram-card");
        if (!card) return;
        const caption = card.dataset.caption || "";
        if (card.dataset.diagramKind === "svg") {
          const body = card.querySelector(".diagram-body");
          if (body) openSvgLightbox(body.innerHTML, caption);
        } else if (card.dataset.imgSrc) {
          openLightbox(card.dataset.imgSrc, caption);
        }
      });
    });

    // Smooth height expand/collapse for "Mở rộng chuẩn đại học" blocks
    root.querySelectorAll(".content-block.university_reference").forEach((blk) => {
      const meta = blk.querySelector(".block-meta");
      const btn = blk.querySelector(".btn-toggle-block");
      const labelSpan = btn?.querySelector("span");
      const toggleBlock = () => {
        const collapsed = blk.classList.toggle("block-collapsed");
        if (labelSpan) labelSpan.textContent = collapsed ? "Mở xem chi tiết" : "Thu gọn";
        btn?.setAttribute("aria-expanded", String(!collapsed));
      };
      meta?.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        toggleBlock();
      });
    });

    // Interactive bouncy "Đánh dấu xong" button + live top taskbar sync
    root.querySelectorAll(".complete-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        const secId = btn.dataset.secId;
        const nextCompleted = !btn.classList.contains("is-done");
        const labelSpan = btn.querySelector(".complete-label");

        btn.disabled = true;
        btn.classList.toggle("is-done", nextCompleted);
        btn.setAttribute("aria-pressed", String(nextCompleted));
        if (labelSpan) labelSpan.textContent = nextCompleted ? "Đã học" : "Đánh dấu xong";
        if (nextCompleted) {
          btn.classList.remove("just-checked");
          void btn.offsetWidth;
          btn.classList.add("just-checked");
          setTimeout(() => btn.classList.remove("just-checked"), 460);
        }

        try {
          await api.setProgress({ courseId, lessonId: lesson.id, sectionId: secId, completed: nextCompleted });
          if (nextCompleted) completedSet.add(`${lesson.id}::${secId}`);
          else completedSet.delete(`${lesson.id}::${secId}`);

          // Sync top taskbar section dot & lesson tab progress counter
          const secPill = root.querySelector(
            `.taskbar-sec-pill[data-sub-key="${CSS.escape(`${lesson.id}::${secId}`)}"]`
          );
          secPill?.querySelector(".status-dot")?.classList.toggle("done", nextCompleted);
          const curLessonSummary = lessonsList.find((x) => x.id === lesson.id);
          if (curLessonSummary) {
            const doneCnt = (curLessonSummary.sections || []).filter((s) =>
              completedSet.has(`${lesson.id}::${s.id}`)
            ).length;
            const cntEl = root.querySelector(`[data-count-lid="${CSS.escape(lesson.id)}"]`);
            if (cntEl) cntEl.textContent = `${doneCnt}/${curLessonSummary.sectionCount}`;
          }
        } catch (e) {
          btn.classList.toggle("is-done", !nextCompleted);
          btn.setAttribute("aria-pressed", String(!nextCompleted));
          if (labelSpan) labelSpan.textContent = !nextCompleted ? "Đã học" : "Đánh dấu xong";
          showToast(`Lỗi lưu tiến độ: ${e.message}`);
        } finally {
          btn.disabled = false;
        }
      });
    });

    // Active Recall progressive reveal
    const secById = Object.fromEntries((lesson.sections || []).map((s) => [s.id, s]));
    root.querySelectorAll(".recall-card").forEach((card) => {
      card.querySelector(".btn-show-hint")?.addEventListener("click", () => {
        card.querySelector(".recall-hint")?.classList.toggle("hidden");
      });
      card.querySelector(".btn-open-recall")?.addEventListener("click", (e) => {
        e.currentTarget.classList.add("hidden");
        card.querySelector(".recall-work")?.classList.remove("hidden");
      });
      card.querySelector(".btn-reveal-recall")?.addEventListener("click", (e) => {
        e.currentTarget.classList.add("hidden");
        card.querySelector(".recall-answer")?.classList.remove("hidden");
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
                  ? `<span class="tag tag-success">${icon("check")} Đã hiểu</span>`
                  : `<span class="tag tag-danger">${icon("alertCircle")} Đã lưu lỗi sai</span>`;
            }
            await refreshMistakeBadge();
            showToast(
              status === "needs_review"
                ? "Đã lưu vào Sổ lỗi sai & cập nhật weak-topics.json"
                : "Đã ghi nhận hiểu vững mục này"
            );
          } catch (e) {
            showToast(`Lỗi lưu Active Recall: ${e.message}`);
          } finally {
            markBtns.forEach((b) => (b.disabled = false));
          }
        });
      });
    });

    const handleThemeChange = () => {
      renderMermaidDiagrams(root);
    };
    window.addEventListener("uet:themechange", handleThemeChange);
    onCleanup?.(() => {
      teardownObservers();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("uet:themechange", handleThemeChange);
    });

    if (targetSectionId) {
      const targetEl = document.getElementById(`sec-${targetSectionId}`);
      if (targetEl) {
        setActiveSectionPill(targetSectionId);
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        showToast("Mục lý thuyết cũ đã được gộp hoặc đổi vị trí trong bài học này.");
      }
    }
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Không tải được bài học: ${escapeHtml(err.message)}</div>`;
  }
}
