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

// Persist last active indicator position across lesson switches so it glides smoothly
let lastSidebarPill = { top: null, height: null };

export async function renderLessonView(
  root,
  { courseId, lessonId, targetSectionId, showToast, refreshMistakeBadge, onCleanup }
) {
  root.innerHTML = `<div class="loading-box">Đang tải bài học...</div>`;

  // "full" | "compact" (collapse university_reference blocks by default) | "slide" (hide university_reference)
  let viewMode = localStorage.getItem("uet_lesson_mode") || "compact";
  let sidebarTab = "lessons";
  let sidebarCollapsed = localStorage.getItem("uet_sidebar_collapsed") === "1";

  let sectionObserver = null;
  let pillSyncTimer = null;

  try {
    const data = await api.getLesson(courseId, lessonId);
    const { course, lesson, progress } = data;
    const completedSet = new Set(progress.completedSections || []);
    const recallStates = { ...(progress.activeRecallStates || {}) };
    const refsById = Object.fromEntries((course.references || []).map((r) => [r.id, r]));

    // Track which lesson groups in left sidebar are expanded (only current lesson expanded initially)
    const expandedLessons = new Set([lesson.id]);
    let activeSectionId = targetSectionId || lesson.sections?.[0]?.id || "";

    const teardownObservers = () => {
      if (sectionObserver) {
        sectionObserver.disconnect();
        sectionObserver = null;
      }
      if (pillSyncTimer) {
        clearTimeout(pillSyncTimer);
        pillSyncTimer = null;
      }
    };

    const syncActivePill = (animateFromPrevious = false) => {
      const navList = root.querySelector(".sidebar-nav-list");
      const pill = root.querySelector(".sidebar-active-pill");
      if (!navList || !pill) return;

      // Prefer active sublink inside current expanded lesson, otherwise current lesson header
      const curGroup = root.querySelector(`.nav-group[data-group-lid="${CSS.escape(lesson.id)}"]`);
      let target = null;
      if (curGroup && !curGroup.classList.contains("collapsed") && activeSectionId) {
        target = navList.querySelector(
          `.nav-sublink[data-sub-key="${CSS.escape(`${lesson.id}::${activeSectionId}`)}"]`
        );
      }
      if (!target) {
        target = curGroup?.querySelector(".nav-group-header") || null;
      }
      if (!target) {
        pill.classList.remove("visible");
        return;
      }

      const listRect = navList.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const nextTop = Math.max(0, targetRect.top - listRect.top + 3);
      const nextHeight = Math.max(18, targetRect.height - 6);

      if (animateFromPrevious && lastSidebarPill.top !== null && lastSidebarPill.height !== null) {
        pill.style.transition = "none";
        pill.style.transform = `translateY(${lastSidebarPill.top}px)`;
        pill.style.height = `${lastSidebarPill.height}px`;
        pill.classList.add("visible");
        void pill.offsetHeight; // force reflow so transition glides from previous lesson position
        pill.style.transition = "";
      }

      pill.style.transform = `translateY(${nextTop}px)`;
      pill.style.height = `${nextHeight}px`;
      pill.classList.add("visible");
      lastSidebarPill = { top: nextTop, height: nextHeight };
    };

    const setActiveSublink = (secId) => {
      if (!secId) return;
      activeSectionId = secId;
      const activeKey = `${lesson.id}::${secId}`;
      root.querySelectorAll(".nav-sublink").forEach((a) => {
        a.classList.toggle("active", a.dataset.subKey === activeKey);
      });
      syncActivePill(false);
    };

    const paint = async (isInitialRender = false) => {
      teardownObservers();

      const sidebarLessonsHtml = (course.lessons || [])
        .map((l) => {
          const isCurrent = l.id === lesson.id;
          const isOpen = expandedLessons.has(l.id);
          const secs = l.sections || [];
          const secsDone = secs.filter((s) => completedSet.has(`${l.id}::${s.id}`)).length;
          const subLinks = secs
            .map((s) => {
              const key = `${l.id}::${s.id}`;
              const done = completedSet.has(key);
              const isSubActive = isCurrent && s.id === activeSectionId;
              return `
                <a class="nav-sublink ${isSubActive ? "active" : ""}" data-sub-key="${escapeHtml(key)}"
                   data-sec-id="${escapeHtml(s.id)}" data-lid="${escapeHtml(l.id)}"
                   href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}?section=${encodeURIComponent(s.id)}">
                  <span class="status-dot ${done ? "done" : ""}"></span>
                  <span>${escapeHtml(s.title)}</span>
                </a>
              `;
            })
            .join("");

          return `
            <div class="nav-group ${isCurrent ? "current" : ""} ${isOpen ? "" : "collapsed"}" data-group-lid="${escapeHtml(l.id)}">
              <div class="nav-group-header">
                <button class="nav-group-toggle" type="button" data-toggle-lid="${escapeHtml(l.id)}"
                        aria-label="${isOpen ? "Thu gọn" : "Mở rộng"}" aria-expanded="${isOpen}">
                  ${icon("chevronRight")}
                </button>
                <a class="nav-group-link" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}">
                  ${escapeHtml(l.title)}
                </a>
                <span class="nav-group-count" data-count-lid="${escapeHtml(l.id)}">${secsDone}/${l.sectionCount}</span>
              </div>
              <div class="nav-sublist-collapse">
                <div class="nav-sublist-inner">
                  <div class="nav-sublist">${subLinks}</div>
                </div>
              </div>
            </div>
          `;
        })
        .join("");

      // Group Coverage Map by PDF file inside collapsible <details>
      const covByPdf = new Map();
      (course.coverageMap || []).forEach((c) => {
        const key = c.pdfFile || "Tài liệu PDF";
        if (!covByPdf.has(key)) covByPdf.set(key, []);
        covByPdf.get(key).push(c);
      });

      const coverageHtml = covByPdf.size
        ? Array.from(covByPdf.entries())
            .map(
              ([pdfName, items], idx) => `
              <details class="cov-group" ${idx === 0 ? "open" : ""}>
                <summary>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(pdfName)}">${escapeHtml(pdfName)}</span>
                  <span class="tag">${items.length}</span>
                </summary>
                <div class="cov-list">
                  ${items
                    .map(
                      (c) => `
                      <a class="cov-row"
                         href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(c.lessonId)}?section=${encodeURIComponent(c.sectionId || "")}">
                        <span class="cov-pages">${escapeHtml(c.pageRange)}</span>
                        <span>${escapeHtml(c.topic)}</span>
                      </a>
                    `
                    )
                    .join("")}
                </div>
              </details>
            `
            )
            .join("")
        : `<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">Chưa có bảng Coverage Map.</div>`;

      const sectionsHtml = (lesson.sections || [])
        .map((sec) => {
          const secKey = `${lesson.id}::${sec.id}`;
          const isDone = completedSet.has(secKey);

          const visibleBlocks = (sec.blocks || []).filter(
            (b) => viewMode !== "slide" || b.sourceType === "slide"
          );

          const blocksHtml = visibleBlocks.length
            ? visibleBlocks
                .map((blk) => {
                  const isSlide = blk.sourceType === "slide";
                  const startCollapsed = !isSlide && viewMode === "compact";
                  const metaLeft = isSlide
                    ? `<span class="source-dot slide"></span>
                       <span class="tag tag-slide">Slide lớp · ${escapeHtml(blk.slidePages || "")}</span>`
                    : `<span class="ref-cap-badge">${icon("graduationCap")} <span>Mở rộng chuẩn ĐH</span></span>`;

                  const refSummary = !isSlide
                    ? (blk.referenceIds || [])
                        .map((rid) => refsById[rid]?.title || rid)
                        .join(" · ")
                    : "";

                  const toggleBtn = !isSlide
                    ? `<button class="btn btn-ghost btn-xs btn-toggle-block" type="button" aria-expanded="${!startCollapsed}">
                         <span>${startCollapsed ? "Mở xem chi tiết" : "Thu gọn"}</span>
                         ${icon("chevronDown")}
                       </button>`
                    : "";

                  return `
                    <div class="content-block ${escapeHtml(blk.sourceType)} ${startCollapsed ? "block-collapsed" : ""}">
                      <div class="block-meta">
                        <div class="block-meta-left">
                          ${metaLeft}
                          ${refSummary ? `<span class="ref-source-summary">${escapeHtml(refSummary)}</span>` : ""}
                        </div>
                        ${toggleBtn}
                      </div>
                      <div class="block-collapse">
                        <div class="block-collapse-inner">
                          ${!isSlide ? `<div class="ref-inner-divider"></div>` : ""}
                          <div class="block-content-wrap md-body">${renderMarkdownHtml(blk.markdown)}</div>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join("")
            : `<div class="empty-box" style="padding:16px;">Mục này chỉ có phần mở rộng chuẩn ĐH (đang bật chế độ Chỉ Slide).</div>`;

          const visibleDiagrams = (sec.diagrams || []).filter(
            (d) => viewMode !== "slide" || d.sourceType === "slide"
          );
          const diagramsHtml = visibleDiagrams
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
                <div class="tips-header">${icon("lightbulb")} <span>Lưu ý đi thi UET</span></div>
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
                    <span style="display:inline-flex;align-items:center;gap:6px;">${icon("sparkles")} Active Recall</span>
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
        ? `<details class="quiet-details">
            <summary>
              <span>Mục tiêu bài học (${lesson.objectives.length})</span>
              ${icon("chevronDown")}
            </summary>
            <div class="quiet-details-body">
              <ul style="margin:0;padding-left:18px;">
                ${lesson.objectives.map((o) => `<li class="md-body" style="margin-bottom:4px;">${renderMarkdownHtml(o)}</li>`).join("")}
              </ul>
            </div>
          </details>`
        : "";

      const refsFooterHtml = (course.references || []).length
        ? `<details class="quiet-details">
            <summary>
              <span>Nguồn tham khảo chuẩn đại học (${course.references.length})</span>
              ${icon("chevronDown")}
            </summary>
            <div class="quiet-details-body">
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
          </details>`
        : "";

      root.innerHTML = `
        <div class="lesson-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}">
          <aside class="sidebar-wrap">
            <button id="btn-expand-sidebar" class="icon-btn sidebar-rail-btn" type="button" title="Mở mục lục" aria-label="Mở mục lục">
              ${icon("panelLeftOpen")}
            </button>
            <div class="sidebar-panel">
              <div class="sidebar-top">
                <div class="sidebar-tabs">
                  <button class="sidebar-tab ${sidebarTab === "lessons" ? "active" : ""}" data-tab="lessons" type="button">Mục lục</button>
                  <button class="sidebar-tab ${sidebarTab === "coverage" ? "active" : ""}" data-tab="coverage" type="button">Độ phủ PDF</button>
                </div>
                <button id="btn-collapse-sidebar" class="icon-btn" type="button" title="Thu gọn thanh bên" aria-label="Thu gọn thanh bên">
                  ${icon("panelLeftClose")}
                </button>
              </div>
              ${
                sidebarTab === "lessons"
                  ? `<div class="sidebar-nav-list">
                       <div class="sidebar-active-pill" aria-hidden="true"></div>
                       ${sidebarLessonsHtml}
                     </div>`
                  : coverageHtml
              }
            </div>
          </aside>

          <div class="lesson-main ${isInitialRender ? "page-enter" : ""}">
            <div class="breadcrumb">
              <a href="#/">${icon("arrowLeft")} Môn học</a>
              <span>/</span>
              <span class="mono">${escapeHtml(course.code)}</span>
            </div>

            <div class="lesson-toolbar">
              <div>
                <h1 class="lesson-header-title">${escapeHtml(lesson.title)}</h1>
                ${lesson.summary ? `<p class="lesson-header-summary">${escapeHtml(lesson.summary)}</p>` : ""}
              </div>
            </div>

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:18px;">
              <div class="segmented" role="group" aria-label="Chế độ xem bài học">
                <button class="seg-btn ${viewMode === "compact" ? "active" : ""}" data-mode="compact" type="button">Gọn (Thu mở rộng)</button>
                <button class="seg-btn ${viewMode === "full" ? "active" : ""}" data-mode="full" type="button">Đầy đủ</button>
                <button class="seg-btn ${viewMode === "slide" ? "active" : ""}" data-mode="slide" type="button">Chỉ Slide</button>
              </div>
              <a class="btn btn-primary btn-sm" href="#/course/${encodeURIComponent(courseId)}/exams">
                ${icon("clipboard")} Luyện đề thi
              </a>
            </div>

            ${objectivesHtml}
            ${sectionsHtml}
            ${refsFooterHtml}
          </div>
        </div>
      `;

      enhanceAcademicDom(root);
      await renderMermaidDiagrams(root);

      // Position sliding sidebar indicator
      if (sidebarTab === "lessons" && !sidebarCollapsed) {
        window.requestAnimationFrame(() => syncActivePill(isInitialRender));
      }

      // Scroll-spy sections so sliding sidebar bar tracks current reading section
      if ("IntersectionObserver" in window && sidebarTab === "lessons") {
        sectionObserver = new IntersectionObserver(
          (entries) => {
            const visible = entries
              .filter((e) => e.isIntersecting)
              .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
            if (visible.length) {
              const sid = visible[0].target.dataset.secId;
              if (sid && sid !== activeSectionId) {
                setActiveSublink(sid);
              }
            }
          },
          { rootMargin: "-90px 0px -65% 0px", threshold: 0.05 }
        );
        root.querySelectorAll(".section-card[data-sec-id]").forEach((el) => sectionObserver.observe(el));
      }

      // Collapse / expand entire sidebar
      const shell = root.querySelector(".lesson-shell");
      root.querySelector("#btn-collapse-sidebar")?.addEventListener("click", () => {
        sidebarCollapsed = true;
        localStorage.setItem("uet_sidebar_collapsed", "1");
        shell?.classList.add("sidebar-collapsed");
      });
      root.querySelector("#btn-expand-sidebar")?.addEventListener("click", () => {
        sidebarCollapsed = false;
        localStorage.setItem("uet_sidebar_collapsed", "0");
        shell?.classList.remove("sidebar-collapsed");
        window.requestAnimationFrame(() => syncActivePill(false));
      });

      // Sidebar tab switch
      root.querySelectorAll(".sidebar-tab").forEach((btn) => {
        btn.addEventListener("click", () => {
          sidebarTab = btn.dataset.tab;
          paint(false);
        });
      });

      // Smooth accordion toggle per lesson group in sidebar (CSS Grid height transition + sliding pill sync)
      root.querySelectorAll(".nav-group-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
          const lid = btn.dataset.toggleLid;
          const group = root.querySelector(`.nav-group[data-group-lid="${CSS.escape(lid)}"]`);
          if (!group) return;
          const nowOpen = group.classList.toggle("collapsed") === false;
          if (nowOpen) expandedLessons.add(lid);
          else expandedLessons.delete(lid);
          btn.setAttribute("aria-expanded", String(nowOpen));
          btn.setAttribute("aria-label", nowOpen ? "Thu gọn" : "Mở rộng");
          syncActivePill(false);
          if (pillSyncTimer) clearTimeout(pillSyncTimer);
          pillSyncTimer = setTimeout(() => syncActivePill(false), 300);
        });
      });

      // Smooth in-lesson jump when clicking a sublink of the current lesson
      root.querySelectorAll(".nav-sublink").forEach((a) => {
        a.addEventListener("click", (e) => {
          if (a.dataset.lid === lesson.id && a.dataset.secId) {
            e.preventDefault();
            setActiveSublink(a.dataset.secId);
            document
              .getElementById(`sec-${a.dataset.secId}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      });

      // 3-mode reading control
      root.querySelectorAll(".seg-btn[data-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          viewMode = btn.dataset.mode;
          localStorage.setItem("uet_lesson_mode", viewMode);
          paint(false);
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

      // Smooth height expand/collapse for "Mở rộng chuẩn ĐH" blocks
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

      // Interactive bouncy "Đánh dấu xong" button + live sidebar sync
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

            // Sync sidebar dot & count
            const subLink = root.querySelector(
              `.nav-sublink[data-sub-key="${CSS.escape(`${lesson.id}::${secId}`)}"]`
            );
            subLink?.querySelector(".status-dot")?.classList.toggle("done", nextCompleted);
            const curLessonSummary = (course.lessons || []).find((x) => x.id === lesson.id);
            if (curLessonSummary) {
              const doneCnt = (curLessonSummary.sections || []).filter((s) =>
                completedSet.has(`${lesson.id}::${s.id}`)
              ).length;
              const cntEl = root.querySelector(`[data-count-lid="${CSS.escape(lesson.id)}"]`);
              if (cntEl) cntEl.textContent = `${doneCnt}/${curLessonSummary.sectionCount}`;
            }
          } catch (e) {
            // Revert optimistic UI on error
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
    };

    const handleThemeChange = () => {
      renderMermaidDiagrams(root);
    };
    window.addEventListener("uet:themechange", handleThemeChange);
    onCleanup?.(() => {
      teardownObservers();
      window.removeEventListener("uet:themechange", handleThemeChange);
    });

    await paint(true);

    if (targetSectionId) {
      const targetEl = document.getElementById(`sec-${targetSectionId}`);
      if (targetEl) {
        setActiveSublink(targetSectionId);
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        showToast("Mục lý thuyết cũ đã được gộp hoặc đổi vị trí trong bài học này.");
      }
    }
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Không tải được bài học: ${escapeHtml(err.message)}</div>`;
  }
}
