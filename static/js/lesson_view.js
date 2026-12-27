import { api } from "./api.js";
import { exportStudyData, importStudyDataFromFile } from "./backup.js";
import { icon } from "./icons.js";
import {
  applyClozeToAllBlocks,
  enhanceAcademicDom,
  escapeHtml,
  openLightbox,
  openSvgLightbox,
  renderMarkdownHtml,
  renderMermaidDiagrams,
} from "./renderer.js";
import { isSearchPaletteOpen } from "./search_palette.js";
import { celebrate, mountAmbientSound, mountPomodoro, recordVisit, touchStudyDay } from "./extras.js";
import { hasValidConceptGraph, openConceptGraphModal } from "./concept_graph.js";
import {
  resolveCheckpoint,
  resolveComparisonTable,
  resolveFlashcards,
} from "./content_hydrator.js";
import { initFloatingTextHighlighter } from "./highlighter.js";
import { cleanLessonTitle, normalizeInteractiveSpec } from "./schema.js";
import { getLearnOnly, setLearnOnly } from "./settings_modal.js";
import { formatNextReviewBadge, getCardState, makeSrsKey, reviewSrsCard } from "./srs.js";
import { getSubjectForCourse } from "./subjects.js";
import {
  attachSpecularBorders,
  getEffectsLock,
  getTactileSfx,
  hasHigherOverlayOpen,
  notifyStateChange,
  playTactileClick,
  trapFocusIn,
} from "./ui_engine.js";
import { pauseSmoothScroll, resizeSmoothScroll, resumeSmoothScroll } from "./motion_clock.js";
import { setWebGLScene, triggerPortalWarp } from "./webgl_engine.js";

const MASTERY_STORAGE_KEY = "uet_section_mastery";
const FOCUS_MODE_KEY = "la_focus_mode_v1";
const UNLOCKED_CP_KEY = "la_unlocked_checkpoints_v1";
const MASTERY_CYCLE = ["none", "urgent", "okay", "mastered"];
const MASTERY_META = {
  none: { label: "Chưa học", short: "Chưa học" },
  urgent: { label: "Cần ôn gấp", short: "Ôn gấp" },
  okay: { label: "Tạm ổn", short: "Tạm ổn" },
  mastered: { label: "Thành thạo", short: "Thành thạo" },
};

function renderInlineMarkdown(md) {
  const html = renderMarkdownHtml(md || "");
  return html.replace(/^\s*<p>([\s\S]*)<\/p>\s*$/i, "$1");
}

function loadMasteryMap() {
  try {
    const raw = localStorage.getItem(MASTERY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveMasteryMap(map) {
  try {
    localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function loadFocusMode() {
  try {
    return localStorage.getItem(FOCUS_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveFocusMode(enabled) {
  try {
    localStorage.setItem(FOCUS_MODE_KEY, enabled ? "1" : "0");
  } catch {
    // ignore
  }
}

function loadUnlockedMap() {
  try {
    const raw = localStorage.getItem(UNLOCKED_CP_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveUnlockedMap(map) {
  try {
    localStorage.setItem(UNLOCKED_CP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function safeStorageGet(key, fallback = "") {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage quota/blocked errors
  }
}

/**
 * Jump reliably to a lesson section. Section cards use `content-visibility: auto`, so their
 * placeholder heights change as they render; a single smooth scroll often lands far below
 * the target (near the page bottom). We jump instantly, then re-align after layout settles.
 */
function jumpToSection(el) {
  if (!el) return;
  const align = () => el.scrollIntoView({ behavior: "auto", block: "start" });
  align();
  requestAnimationFrame(() => {
    align();
    setTimeout(align, 120);
    setTimeout(align, 320);
  });
}

export async function renderLessonView(
  root,
  { courseId, lessonId, targetSectionId, showToast, refreshMistakeBadge, onCleanup }
) {
  let sidebarCollapsed = safeStorageGet("uet_sidebar_collapsed", "0") === "1";
  let mobileDrawerOpen = false;
  let cramMode = safeStorageGet("uet_cram_mode", "0") === "1";
  let focusMode = loadFocusMode();
  const unlockedCpMap = loadUnlockedMap();
  const isMobileViewport = () => window.matchMedia("(max-width: 960px)").matches;
  let sectionObserver = null;

  try {
    const data = await api.getLesson(courseId, lessonId);
    const { course, lesson, progress } = data;
    if (data.fellBack) {
      courseId = data.resolvedCourseId || course.id || courseId;
      lessonId = data.resolvedLessonId || lesson.id || lessonId;
      const safeHash = `#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(lessonId)}`;
      try {
        window.history.replaceState(null, "", safeHash);
      } catch {
        // ignore replaceState errors
      }
      showToast("Đường dẫn cũ đã thay đổi — đã chuyển sang bài học hợp lệ gần nhất.");
    }
    const { courses: allCourses = [] } = await api.listCourses().catch(() => ({ courses: [] }));
    const parentSubject = getSubjectForCourse(allCourses, courseId);
    const backHref = parentSubject ? `#/subject/${encodeURIComponent(parentSubject.slug)}` : "#/";
    const backTitle = parentSubject ? parentSubject.title : "Môn học";
    const { mistakes: courseMistakes = [] } = await api.listMistakes({ courseId }).catch(() => ({ mistakes: [] }));
    let openCourseMistakesCount = courseMistakes.filter((m) => m.status !== "mastered").length;
    const completedSet = new Set(progress.completedSections || []);
    const recallStates = { ...(progress.activeRecallStates || {}) };
    const refsById = Object.fromEntries((course.references || []).map((r) => [r.id, r]));

    const lessonsList = course.lessons || [];
    const currentIdx = lessonsList.findIndex((l) => l.id === lesson.id);
    const prevLesson = currentIdx > 0 ? lessonsList[currentIdx - 1] : null;
    const nextLesson = currentIdx >= 0 && currentIdx < lessonsList.length - 1 ? lessonsList[currentIdx + 1] : null;

    const expandedLessons = new Set([lesson.id]);
    let activeSectionId = targetSectionId || lesson.sections?.[0]?.id || "";
    const masteryMap = loadMasteryMap();

    const getMastery = (lid, sid) => {
      const fullKey = `${courseId}::${lid}::${sid}`;
      const saved = masteryMap[fullKey];
      if (MASTERY_CYCLE.includes(saved)) return saved;
      return completedSet.has(`${lid}::${sid}`) ? "mastered" : "none";
    };

    const computeCourseMasteryStats = () => {
      let total = 0;
      let mastered = 0;
      for (const l of lessonsList) {
        for (const s of l.sections || []) {
          total += 1;
          if (getMastery(l.id, s.id) === "mastered") mastered += 1;
        }
      }
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
      return { total, mastered, pct };
    };

    document.body.classList.add("in-lesson-view");
    root.dataset.courseId = courseId;
    root.dataset.lessonId = lesson.id;
    if (activeSectionId) {
      recordVisit({ courseId, lessonId: lesson.id, sectionId: activeSectionId });
    }
    const lowerTitle = `${course.title || ""} ${lesson.title || ""}`.toLowerCase();
    const glMode = /(giới hạn|liên tục|limit|epsilon|tiệm cận)/.test(lowerTitle)
      ? "lesson-limit"
      : /(trị riêng|vector riêng|chéo hóa|eigen|pagerank|markov|không gian|trực giao)/.test(lowerTitle)
      ? "lesson-eigen"
      : "lesson-calculus";
    setWebGLScene({
      mode: glMode,
      subjectSlug: parentSubject?.slug || "",
      courseId,
      lessonId: lesson.id,
      sectionId: activeSectionId,
      title: lesson.title,
    });

    const initialMasteryStats = computeCourseMasteryStats();

    const sidebarLessonsHtml = lessonsList
      .map((l) => {
        const isCurrent = l.id === lesson.id;
        const isOpen = expandedLessons.has(l.id);
        const secs = l.sections || [];
        const secsMastered = secs.filter((s) => getMastery(l.id, s.id) === "mastered").length;
        const lessonEnergyRatio = secs.length ? Math.min(1, secsMastered / secs.length).toFixed(3) : "0";
        const subLinks = secs
          .map((s) => {
            const key = `${l.id}::${s.id}`;
            const fullKey = `${courseId}::${l.id}::${s.id}`;
            const state = getMastery(l.id, s.id);
            const meta = MASTERY_META[state] || MASTERY_META.none;
            const nextState = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(state) + 1) % MASTERY_CYCLE.length];
            const nextMeta = MASTERY_META[nextState];
            const isSubActive = isCurrent && s.id === activeSectionId;
            return `
              <div class="sb-subitem ${isSubActive ? "active" : ""}" data-sub-key="${escapeHtml(key)}">
                <button type="button"
                        class="mastery-dot-btn mastery-${state}"
                        data-mastery-key="${escapeHtml(fullKey)}"
                        data-lid="${escapeHtml(l.id)}"
                        data-sec-id="${escapeHtml(s.id)}"
                        title="${escapeHtml(meta.label)} — Bấm để chuyển sang: ${escapeHtml(nextMeta.label)}"
                        aria-label="Mức độ ${escapeHtml(s.title)}: ${escapeHtml(meta.label)}">
                  <span class="mastery-dot"></span>
                </button>
                <a class="sb-sublink ${isSubActive ? "active" : ""}"
                   data-sub-key="${escapeHtml(key)}"
                   data-sec-id="${escapeHtml(s.id)}"
                   data-lid="${escapeHtml(l.id)}"
                   href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}?section=${encodeURIComponent(s.id)}">
                  <span class="sb-sublink-text">${renderInlineMarkdown(s.title)}</span>
                </a>
              </div>
            `;
          })
          .join("");

        return `
          <div class="sb-group ${isCurrent ? "current" : ""} ${isOpen ? "" : "collapsed"}" data-group-lid="${escapeHtml(l.id)}">
            <div class="sb-group-header">
              <button class="sb-group-toggle" type="button" data-toggle-lid="${escapeHtml(l.id)}"
                      aria-label="${isOpen ? "Thu gọn" : "Mở rộng"}" aria-expanded="${isOpen}">
                ${icon("chevronRight")}
              </button>
              <a class="sb-group-link" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(l.id)}">
                ${escapeHtml(cleanLessonTitle(l.title))}
              </a>
              <span class="sb-group-count" data-count-lid="${escapeHtml(l.id)}">${secsMastered}/${l.sectionCount}</span>
            </div>
            <div class="sb-sublist-collapse">
              <div class="sb-sublist-inner">
                <div class="sb-sublist" data-energy-lid="${escapeHtml(l.id)}" style="--lesson-energy-ratio:${lessonEnergyRatio}">${subLinks}</div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const sectionsHtml = (lesson.sections || [])
      .map((sec) => {
        const secKey = `${lesson.id}::${sec.id}`;
        const isDone = completedSet.has(secKey);

        const blocksHtml = (sec.blocks || [])
          .map((blk) => {
            const isSlide = blk.sourceType === "slide";
            if (isSlide) {
              return `
                <div class="content-block slide" data-block-type="${escapeHtml(blk.type || "")}" data-block-title="${escapeHtml(blk.title || "")}">
                  <div class="block-content-wrap md-body">${renderMarkdownHtml(blk.markdown)}</div>
                </div>
              `;
            }

            const refSummary = (blk.referenceIds || [])
              .map((rid) => refsById[rid]?.title || rid)
              .join(" · ");

            return `
              <div class="content-block university_reference block-collapsed">
                <div class="block-meta">
                  <div class="block-meta-left">
                    <span class="ref-cap-badge">${icon("graduationCap")} <span>Mở rộng</span></span>
                    ${refSummary ? `<span class="ref-source-summary">${escapeHtml(refSummary)}</span>` : ""}
                  </div>
                  <button class="btn btn-ghost btn-xs btn-toggle-block" type="button" aria-expanded="false">
                    <span>Mở rộng</span>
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
                      .map((p) => {
                        const spec = normalizeInteractiveSpec(p);
                        if (spec) {
                          const defIdx = spec.defaultIndex;
                          const defState = spec.states[defIdx];
                          const badgeText = defState.badge || p.badge || "";
                          const sliderHtml =
                            spec.mode === "slider-states"
                              ? `<div class="eigen-slider-control">
                                   <span class="eigen-slider-bound">${escapeHtml(spec.states[0].label)}</span>
                                   <input type="range" class="eigen-lambda-slider schema-state-slider" min="0" max="${spec.states.length - 1}" step="1" value="${defIdx}" aria-label="${escapeHtml(spec.label)}" />
                                   <span class="eigen-slider-bound">${escapeHtml(spec.states[spec.states.length - 1].label)}</span>
                                 </div>`
                              : "";
                          const presetBtnsHtml = spec.states
                            .map(
                              (st, idx) =>
                                `<button type="button" class="schema-state-btn ${idx === defIdx ? "is-active" : ""}" data-state-idx="${idx}">${escapeHtml(st.label)}</button>`
                            )
                            .join("");
                          return `
                          <div class="svg-subcard" data-interactive="schema-states" data-schema-spec="${escapeHtml(JSON.stringify(spec))}">
                            <div class="svg-subcard-title">
                              <div class="svg-subcard-title-row">
                                <span>${escapeHtml(p.title || "")}</span>
                                ${badgeText ? `<span class="svg-subcard-badge">${escapeHtml(badgeText)}</span>` : ""}
                              </div>
                              <div class="schema-control-bar">
                                <span class="eigen-slider-label">${escapeHtml(spec.label)} <strong class="eigen-lambda-val schema-state-val">${escapeHtml(defState.value)}</strong>${spec.unit ? ` ${escapeHtml(spec.unit)}` : ""}</span>
                                ${sliderHtml}
                                <div class="eigen-preset-bar" role="group" aria-label="${escapeHtml(spec.label)}">${presetBtnsHtml}</div>
                                ${defState.caption ? `<span class="schema-state-caption">${escapeHtml(defState.caption)}</span>` : `<span class="schema-state-caption hidden"></span>`}
                              </div>
                            </div>
                            <div class="svg-canvas">${defState.svg}</div>
                          </div>`;
                        }

                        const sliderHtml =
                          p.interactive === "eigen-r2"
                            ? `<div class="eigen-slider-bar">
                                 <span class="eigen-slider-label">Hệ số trị riêng λ = <strong class="eigen-lambda-val">2.0</strong></span>
                                 <div class="eigen-slider-control">
                                   <span class="eigen-slider-bound">-2</span>
                                   <input type="range" class="eigen-lambda-slider" min="-2" max="3" step="0.5" value="2" aria-label="Hệ số trị riêng lambda" />
                                   <span class="eigen-slider-bound">3</span>
                                 </div>
                                 <div class="eigen-preset-bar" role="group" aria-label="Chọn nhanh giá trị λ">
                                   <button type="button" class="eigen-preset-btn" data-lam="-1">λ = -1</button>
                                   <button type="button" class="eigen-preset-btn" data-lam="0">λ = 0</button>
                                   <button type="button" class="eigen-preset-btn" data-lam="1">λ = 1</button>
                                   <button type="button" class="eigen-preset-btn is-active" data-lam="2">λ = 2</button>
                                 </div>
                               </div>`
                            : "";
                        return `
                        <div class="svg-subcard"${p.interactive ? ` data-interactive="${escapeHtml(p.interactive)}"` : ""}>
                          <div class="svg-subcard-title">
                            <div class="svg-subcard-title-row">
                              <span>${escapeHtml(p.title || "")}</span>
                              ${p.badge ? `<span class="svg-subcard-badge">${escapeHtml(p.badge)}</span>` : ""}
                            </div>
                            ${sliderHtml}
                          </div>
                          <div class="svg-canvas">${p.svg || ""}</div>
                        </div>
                      `;
                      })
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
            const imgUrl = `./content/courses/${encodeURIComponent(courseId)}/assets/${d.assetPath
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

        const rawCards = resolveFlashcards({ sec, lesson });

        const recallHtml = rawCards.length
          ? `<div class="srs-deck" data-sec-id="${escapeHtml(sec.id)}">
              <div class="srs-deck-head">
                <span class="srs-deck-title">${icon("sparkles")} <span>Thẻ ghi nhớ cuối mục (Ôn tập ngắt quãng)</span></span>
                <span class="srs-deck-count">${rawCards.length} thẻ lật</span>
              </div>
              <div class="srs-cards-grid">
                ${rawCards
                  .map((ar, cardIdx) => {
                    const cardId = ar.id || `fc-${cardIdx}`;
                    const srsKey = makeSrsKey(courseId, lesson.id, sec.id, cardId);
                    const srsState = getCardState(srsKey);
                    const rKey = `${lesson.id}::${sec.id}::${cardId}`;
                    const legacyStatus = recallStates[rKey] || "";
                    const badgeText = srsState
                      ? formatNextReviewBadge(srsState)
                      : legacyStatus === "understood"
                      ? "Đã hiểu"
                      : legacyStatus === "needs_review"
                      ? "Cần ôn lại"
                      : "Chưa ôn tập";
                    const badgeCls =
                      srsState?.lastRating === "easy" || (!srsState && legacyStatus === "understood")
                        ? "is-easy"
                        : srsState?.lastRating === "forgot" || (!srsState && legacyStatus === "needs_review")
                        ? "is-forgot"
                        : srsState?.lastRating === "hard"
                        ? "is-hard"
                        : "";
                    const answerMd = ar.answerMarkdown || ar.answer || "";
                    return `
                      <div class="srs-flip-card"
                           data-sec-id="${escapeHtml(sec.id)}"
                           data-recall-id="${escapeHtml(cardId)}"
                           data-srs-key="${escapeHtml(srsKey)}">
                        <div class="srs-flip-inner">
                          <div class="srs-card-face srs-front">
                            <div class="srs-card-top">
                              <span class="srs-badge ${badgeCls}">${escapeHtml(badgeText)}</span>
                              ${ar.hint ? `<button type="button" class="btn btn-ghost btn-xs srs-hint-btn">Gợi ý</button>` : ""}
                            </div>
                            <div class="srs-question md-body">${renderMarkdownHtml(ar.question || "")}</div>
                            ${ar.hint ? `<div class="srs-hint-box hidden md-body">${renderMarkdownHtml(ar.hint)}</div>` : ""}
                            <div class="srs-front-foot">
                              <button type="button" class="btn btn-secondary btn-xs srs-flip-btn">${icon("refresh")} Lật xem đáp án</button>
                            </div>
                          </div>
                          <div class="srs-card-face srs-back">
                            <div class="srs-card-top">
                              <span class="srs-answer-kicker">Đáp án cốt lõi</span>
                              <button type="button" class="btn btn-ghost btn-xs srs-flip-back-btn">Mặt trước</button>
                            </div>
                            <div class="srs-answer md-body">${renderMarkdownHtml(answerMd)}</div>
                            <div class="srs-rate-prompt">Bạn nhớ kiến thức này ở mức nào?</div>
                            <div class="srs-rate-bar">
                              <button type="button" class="srs-rate-btn rate-forgot" data-rating="forgot">Quên</button>
                              <button type="button" class="srs-rate-btn rate-hard" data-rating="hard">Nhớ mang máng</button>
                              <button type="button" class="srs-rate-btn rate-easy" data-rating="easy">Thuộc lòng</button>
                            </div>
                          </div>
                        </div>
                      </div>`;
                  })
                  .join("")}
              </div>
            </div>`
          : "";

        const feynmanMapAttr = sec.feynmanIntuitions ? escapeHtml(JSON.stringify(sec.feynmanIntuitions)) : "";
        const feynmanSingleAttr = sec.feynmanIntuition ? escapeHtml(sec.feynmanIntuition) : "";

        return `
          <section class="section-card" id="sec-${escapeHtml(sec.id)}" data-sec-id="${escapeHtml(sec.id)}" data-feynman-map="${feynmanMapAttr}" data-feynman-single="${feynmanSingleAttr}">
            <div class="section-header">
              <button type="button" class="section-collapse-btn" data-sec-toggle="${escapeHtml(sec.id)}" aria-expanded="true" title="Thu gọn / mở rộng mục này">
                ${icon("chevronDown")}
                <h2>${renderInlineMarkdown(sec.title)}</h2>
              </button>
              <button type="button" class="complete-btn ${isDone ? "is-done" : ""}" data-sec-id="${escapeHtml(sec.id)}" aria-pressed="${isDone}">
                <span class="complete-icon-ring">${icon("check")}</span>
                <span class="complete-label">${isDone ? "Đã học" : "Đánh dấu xong"}</span>
              </button>
            </div>
            <div class="section-card-body">
              ${blocksHtml}
              ${diagramsHtml}
              ${tipsHtml}
              ${recallHtml}
            </div>
          </section>
        `;
      })
      .join("");

    const objectivesHtml = (lesson.objectives || []).length
      ? `<div class="smooth-accordion cram-hide-soft">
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

    const compTable = resolveComparisonTable(lesson);
    const comparisonTableHtml =
      compTable && Array.isArray(compTable.rows) && compTable.rows.length
        ? `<section class="comparison-card" aria-label="${escapeHtml(cleanLessonTitle(compTable.title) || "Bảng đối chiếu nhanh")}">
            <div class="comparison-header">
              <div class="comparison-title">${icon("layers")} <span>${escapeHtml(cleanLessonTitle(compTable.title) || "Bảng đối chiếu nhanh")}</span></div>
            </div>
            <div class="comparison-table-wrap">
              <table class="comparison-table">
                <thead>
                  <tr>
                    ${(compTable.columns || ["Khái niệm", "Điều kiện / Bản chất", "Dấu hiệu nhận biết khi thi"])
                      .map((col) => `<th>${escapeHtml(col)}</th>`)
                      .join("")}
                  </tr>
                </thead>
                <tbody>
                  ${compTable.rows
                    .map(
                      (row) => `<tr>
                        ${row
                          .map(
                            (cell, cIdx) =>
                              `<td class="${cIdx === 0 ? "comp-col-concept" : ""}"><div class="md-body comp-cell">${renderMarkdownHtml(cell)}</div></td>`
                          )
                          .join("")}
                      </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </section>`
        : "";

    const refsFooterHtml = (course.references || []).length
      ? `<div class="smooth-accordion cram-hide-soft">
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
                          ${r.url ? ` · <a class="prose-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">Mở nguồn ${icon("externalLink")}</a>` : ""}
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
                     <span class="pager-title">${escapeHtml(cleanLessonTitle(prevLesson.title))}</span>
                   </a>`
                : `<div></div>`
            }
            ${
              nextLesson
                ? `<a class="pager-card next" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(nextLesson.id)}">
                     <span class="pager-kicker">Bài tiếp theo →</span>
                     <span class="pager-title">${escapeHtml(cleanLessonTitle(nextLesson.title))}</span>
                   </a>`
                : `<div></div>`
            }
          </nav>`
        : "";

    const isDarkTheme = document.documentElement.getAttribute("data-theme") !== "light";

    root.innerHTML = `
      <div id="lesson-workspace" class="lesson-workspace ${sidebarCollapsed ? "sidebar-collapsed" : ""} ${cramMode ? "cram-mode" : ""} ${focusMode ? "focus-mode-on" : ""}">
        <header class="lesson-topbar">
          <div class="lesson-topbar-inner">
            <div class="lesson-topbar-left">
              <button id="btn-toggle-sidebar" class="sidebar-toggle-btn" type="button"
                      title="${sidebarCollapsed ? "Mở danh sách bài học" : "Thu gọn thanh bên trái"}"
                      aria-label="Thu gọn hoặc mở danh sách bài học"
                      aria-expanded="${!sidebarCollapsed}">
                <span class="sb-toggle-icon-desktop">${icon(sidebarCollapsed ? "panelLeftOpen" : "panelLeftClose")}</span>
                <span class="sb-toggle-icon-mobile">${icon("menu")}</span>
                <span class="sb-toggle-label">${sidebarCollapsed ? "Mở mục lục" : "Thu gọn"}</span>
              </button>
              <a class="lesson-back-btn" href="${backHref}" title="Quay lại ${escapeHtml(backTitle)}">
                ${icon("arrowLeft")} <span class="back-label-text">${escapeHtml(backTitle)}</span>
              </a>
              <span class="topbar-sep" aria-hidden="true">/</span>
              <span class="lesson-topbar-title" title="${escapeHtml(cleanLessonTitle(lesson.title))}">${escapeHtml(cleanLessonTitle(lesson.title))}</span>
            </div>

            <div class="lesson-topbar-right">
              <button type="button" class="search-trigger-btn lesson-search-btn" data-open-search="1" title="Tìm kiếm nhanh (Ctrl+K)">
                ${icon("search")} <span class="search-btn-text">Tìm kiếm</span> <kbd>Ctrl K</kbd>
              </button>

              <div class="hud-modes-wrap">
                <button type="button" id="btn-modes-popover" class="hud-modes-btn" aria-haspopup="true" aria-expanded="false">
                  ${icon("sliders")} <span>Chế độ ▾</span>
                </button>
                <div id="modes-popover-panel" class="hud-modes-popover hidden" role="menu">
                  <div class="hud-modes-title">Chế độ học tập</div>
                  <button type="button" id="btn-focus-mode" class="hud-mode-row ${focusMode ? "is-active" : ""}" aria-pressed="${focusMode}">
                    <span class="hud-mode-meta"><span>🎯 Tập trung</span><small>Khóa Khối 2–4 tới khi qua Checkpoint</small></span>
                    <span class="hud-switch" aria-hidden="true"></span>
                  </button>
                  <button type="button" id="btn-cram-mode" class="hud-mode-row ${cramMode ? "is-active" : ""}" aria-pressed="${cramMode}">
                    <span class="hud-mode-meta"><span>⚡ Trước giờ G</span><small>Bảng chiến thuật 3 cột ôn nhanh</small></span>
                    <span class="hud-switch" aria-hidden="true"></span>
                  </button>
                  <button type="button" id="btn-toggle-highlighter" class="hud-mode-row" aria-pressed="false">
                    <span class="hud-mode-meta"><span>🖍️ Dạ quang</span><small>Bấm tô sáng đoạn văn bản</small></span>
                    <span class="hud-switch" aria-hidden="true"></span>
                  </button>
                  <button type="button" id="btn-tactile-sfx" class="hud-mode-row ${getTactileSfx() ? "is-active" : ""}" data-toggle-tactile-sfx="1" aria-pressed="${getTactileSfx()}">
                    <span class="hud-mode-meta"><span>${getTactileSfx() ? "🔊" : "🔇"} Âm thanh cơ học</span><small>Tiếng click siêu khẽ Web Audio API</small></span>
                    <span class="hud-switch" aria-hidden="true"></span>
                  </button>
                  <button type="button" id="btn-effects-lock" class="hud-mode-row ${getEffectsLock() ? "is-active" : ""}" data-toggle-effects-lock="1" aria-pressed="${getEffectsLock()}">
                    <span class="hud-mode-meta"><span>📖 Khóa camera (Phím L)</span><small>Tĩnh nền để bôi đen &amp; copy KaTeX</small></span>
                    <span class="hud-switch" aria-hidden="true"></span>
                  </button>
                </div>
              </div>

              <a class="btn btn-primary btn-sm btn-topbar-exam" href="#/course/${encodeURIComponent(courseId)}/exams">
                ${icon("clipboard")} <span>Luyện đề thi</span>
              </a>

              <button id="lesson-settings-btn" class="icon-btn" type="button" data-open-settings="1"
                      title="Cài đặt (Giao diện & Chế độ học)"
                      aria-label="Mở Cài đặt">
                <svg class="ui-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
              </button>
            </div>
          </div>
        </header>

        <div class="lesson-body-grid">
          <div id="mobile-sidebar-backdrop" class="mobile-sidebar-backdrop" aria-hidden="true"></div>
          <aside class="lesson-sidebar" id="lesson-sidebar" data-lenis-prevent="true" aria-label="Danh sách bài học">
            <div class="lesson-sidebar-inner">
              <div class="sb-header">
                <span class="sb-course-name">${escapeHtml(course.title)}</span>
                <button id="btn-close-mobile-sidebar" class="icon-btn sb-mobile-close-btn" type="button" aria-label="Đóng mục lục">
                  ${icon("x")}
                </button>
              </div>
              <div class="sb-mastery-box" aria-label="Tiến độ thành thạo môn học">
                <div class="sb-mastery-row">
                  <span class="sb-mastery-title">Thành thạo</span>
                  <span class="sb-mastery-pct" id="sb-mastery-pct">${initialMasteryStats.pct}% (${initialMasteryStats.mastered}/${initialMasteryStats.total})</span>
                </div>
                <div class="sb-mastery-track" id="sb-mastery-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${initialMasteryStats.pct}">
                  <div class="sb-mastery-fill" id="sb-mastery-fill" style="width:${initialMasteryStats.pct}%"></div>
                </div>
                <div class="sb-mastery-legend" role="group" aria-label="Lọc bài học theo mức độ thành thạo" title="Bấm vào mức độ để lọc nhanh danh sách bài học">
                  <button type="button" class="sb-filter-chip" data-filter-state="none"><i class="m-dot m-none"></i>Chưa</button>
                  <button type="button" class="sb-filter-chip" data-filter-state="urgent"><i class="m-dot m-urgent"></i>Gấp</button>
                  <button type="button" class="sb-filter-chip" data-filter-state="okay"><i class="m-dot m-okay"></i>Ổn</button>
                  <button type="button" class="sb-filter-chip" data-filter-state="mastered"><i class="m-dot m-mastered"></i>Vững</button>
                </div>
              </div>
              <div class="sb-tools-row">
                <a class="sb-mistakes-btn" href="#/mistakes?courseId=${encodeURIComponent(courseId)}" title="Mở Sổ lỗi sai của môn học">
                  <span class="sb-mistakes-btn-left">${icon("alertCircle")} <span>Sổ lỗi sai</span></span>
                  <span id="sb-mistakes-badge" class="sb-mistakes-badge ${openCourseMistakesCount > 0 ? "" : "hidden"}">${openCourseMistakesCount}</span>
                </a>
                ${
                  hasValidConceptGraph(course)
                    ? `<button type="button" id="btn-open-concept-graph" class="sb-graph-btn" title="Mở bản đồ liên kết kiến thức giữa các bài">
                         ${icon("network")} <span>🕸️ Bản đồ liên kết</span>
                       </button>`
                    : ""
                }
              </div>
              <div class="sb-list">${sidebarLessonsHtml}</div>
              <div id="sb-filter-empty" class="sb-filter-empty hidden">
                <span>Không có mục nào ở mức này.</span>
                <button type="button" id="sb-filter-reset" class="sb-filter-reset">Hiện tất cả</button>
              </div>
              <div class="sb-backup-bar">
                <button type="button" id="btn-export-backup" class="sb-backup-btn" title="Tải về file JSON sao lưu toàn bộ tiến độ & Sổ lỗi sai">
                  ${icon("download")} <span>Xuất dữ liệu học</span>
                </button>
                <button type="button" id="btn-import-backup" class="sb-backup-btn" title="Khôi phục tiến độ từ file JSON đã sao lưu">
                  ${icon("upload")} <span>Khôi phục dữ liệu</span>
                </button>
                <input type="file" id="input-import-backup" accept=".json,application/json" class="hidden" />
              </div>
            </div>
          </aside>

          <main class="lesson-canvas page-enter">
            <div class="lesson-canvas-inner lesson-canvas-animate">
              <div id="cram-status-banner" class="cram-status-banner ${cramMode ? "" : "hidden"}">
                <span><strong>Learn Only đang bật:</strong> Đang ẩn lời giải chi tiết của Ví dụ và khung Minh họa hình học — tập trung vào Công thức cốt lõi, Thuật toán giải và Bẫy hay gặp.</span>
                <button id="btn-exit-cram" class="btn btn-ghost btn-xs" type="button">Tắt</button>
              </div>

              <div class="lesson-hero">
                <div class="lesson-course-kicker">${escapeHtml(course.title)}</div>
                <h1 class="lesson-header-title">${escapeHtml(cleanLessonTitle(lesson.title))}</h1>
              </div>

              ${objectivesHtml}
              ${sectionsHtml}
              ${comparisonTableHtml}
              ${refsFooterHtml}
              ${pagerHtml}
              <div class="kbd-shortcuts-footer" aria-label="Phím tắt học tập">
                <span><kbd>H</kbd> Gợi ý</span>
                <span><kbd>S</kbd> Lời giải</span>
                <span><kbd>R</kbd> Đổi số luyện thêm</span>
                <span><kbd>←</kbd> <kbd>→</kbd> Chuyển mục</span>
                <span><kbd>Ctrl</kbd>+<kbd>K</kbd> Tìm kiếm</span>
              </div>
            </div>
          </main>
        </div>
      </div>
    `;

    enhanceAcademicDom(root);
    attachSpecularBorders(root);
    await renderMermaidDiagrams(root);
    resizeSmoothScroll();
    document.fonts?.ready?.then(() => resizeSmoothScroll()).catch(() => {});

    const workspace = root.querySelector("#lesson-workspace");
    const sidebarToggleBtn = root.querySelector("#btn-toggle-sidebar");
    const cramBanner = root.querySelector("#cram-status-banner");

    const cleanupFloatingHighlighter = initFloatingTextHighlighter({
      root,
      courseId,
      lessonId: lesson.id,
      showToast,
    });

    // Generic Lesson Text Highlighter (schema-independent, persisted per courseId::lessonId)
    const HIGHLIGHT_STORAGE_KEY = "la_lesson_highlights_v1";
    const hlLessonKey = `${courseId}::${lesson.id}`;
    const loadAllHighlights = () => {
      try {
        const raw = localStorage.getItem(HIGHLIGHT_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch {
        return {};
      }
    };
    const highlightTargets = Array.from(
      root.querySelectorAll(
        ".lesson-canvas .study-block p, .lesson-canvas .study-block li, .lesson-canvas .algo-step-content, .lesson-canvas .md-body > p, .lesson-canvas .md-body > ul > li, .lesson-canvas .md-body > ol > li"
      )
    );
    const savedSet = new Set(Array.isArray(loadAllHighlights()[hlLessonKey]) ? loadAllHighlights()[hlLessonKey] : []);
    highlightTargets.forEach((el, idx) => {
      el.dataset.hlIndex = String(idx);
      if (savedSet.has(idx)) el.classList.add("la-user-highlight");
    });

    const saveLessonHighlights = () => {
      try {
        const all = loadAllHighlights();
        const activeIndices = highlightTargets
          .filter((el) => el.classList.contains("la-user-highlight"))
          .map((el) => Number(el.dataset.hlIndex));
        if (activeIndices.length) {
          all[hlLessonKey] = activeIndices;
        } else {
          delete all[hlLessonKey];
        }
        localStorage.setItem(HIGHLIGHT_STORAGE_KEY, JSON.stringify(all));
      } catch {
        // ignore quota errors
      }
    };

    let highlighterOn = false;
    const hlBtn = root.querySelector("#btn-toggle-highlighter");
    hlBtn?.addEventListener("click", () => {
      highlighterOn = !highlighterOn;
      hlBtn.classList.toggle("is-active", highlighterOn);
      hlBtn.setAttribute("aria-pressed", String(highlighterOn));
      workspace?.classList.toggle("highlighter-active", highlighterOn);
      if (highlighterOn) {
        showToast("Đã bật tô cả đoạn — hoặc bôi đen chữ bất kỳ để chọn 3 màu dạ quang.");
      }
    });

    const lessonCanvasEl = root.querySelector(".lesson-canvas");
    lessonCanvasEl?.addEventListener("click", (e) => {
      if (!highlighterOn) return;
      if (e.target.closest("a, button, input, textarea, summary, .katex-copy-btn")) return;
      const target = e.target.closest("[data-hl-index]");
      if (!target) return;
      target.classList.toggle("la-user-highlight");
      saveLessonHighlights();
    });

    // Collapsible Left Sidebar (Desktop) & Slide-out Drawer (Mobile <= 960px)
    const mobileBackdrop = root.querySelector("#mobile-sidebar-backdrop");
    const mobileCloseBtn = root.querySelector("#btn-close-mobile-sidebar");

    const syncSidebarToggleUi = () => {
      if (!sidebarToggleBtn) return;
      const mobile = isMobileViewport();
      const isOpen = mobile ? mobileDrawerOpen : !sidebarCollapsed;
      sidebarToggleBtn.setAttribute("aria-expanded", String(isOpen));
      sidebarToggleBtn.title = mobile
        ? isOpen
          ? "Đóng mục lục"
          : "Mở mục lục bài học"
        : sidebarCollapsed
        ? "Mở danh sách bài học"
        : "Thu gọn thanh bên trái";
      const deskIcon = sidebarToggleBtn.querySelector(".sb-toggle-icon-desktop");
      const labelEl = sidebarToggleBtn.querySelector(".sb-toggle-label");
      if (deskIcon) deskIcon.innerHTML = icon(sidebarCollapsed ? "panelLeftOpen" : "panelLeftClose");
      if (labelEl) labelEl.textContent = sidebarCollapsed ? "Mở mục lục" : "Thu gọn";
    };

    const setMobileDrawerOpen = (open) => {
      mobileDrawerOpen = Boolean(open);
      workspace?.classList.toggle("mobile-drawer-open", mobileDrawerOpen);
      document.body.classList.toggle("mobile-drawer-locked", mobileDrawerOpen);
      if (mobileDrawerOpen) pauseSmoothScroll("drawer");
      else resumeSmoothScroll("drawer");
      syncSidebarToggleUi();
    };

    sidebarToggleBtn?.addEventListener("click", () => {
      if (isMobileViewport()) {
        setMobileDrawerOpen(!mobileDrawerOpen);
        return;
      }
      sidebarCollapsed = !sidebarCollapsed;
      safeStorageSet("uet_sidebar_collapsed", sidebarCollapsed ? "1" : "0");
      workspace?.classList.toggle("sidebar-collapsed", sidebarCollapsed);
      syncSidebarToggleUi();
    });

    mobileBackdrop?.addEventListener("click", () => setMobileDrawerOpen(false));
    mobileCloseBtn?.addEventListener("click", () => setMobileDrawerOpen(false));

    const handleDrawerKeydown = (e) => {
      if (e.key === "Escape" && mobileDrawerOpen && !hasHigherOverlayOpen("drawer")) {
        e.preventDefault();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleDrawerKeydown);

    const handleViewportResize = () => {
      if (!isMobileViewport() && mobileDrawerOpen) {
        setMobileDrawerOpen(false);
      } else {
        syncSidebarToggleUi();
      }
    };
    window.addEventListener("resize", handleViewportResize, { passive: true });
    syncSidebarToggleUi();

    // "Learn Only" status sync (toggled via Settings modal or banner "Tắt Learn Only")
    const applyCramMode = (enabled, persist = true) => {
      cramMode = enabled;
      if (persist) setLearnOnly(enabled);
      workspace?.classList.toggle("cram-mode", enabled);
      cramBanner?.classList.toggle("hidden", !enabled);
      const cramBtn = root.querySelector("#btn-cram-mode");
      if (cramBtn) {
        cramBtn.classList.toggle("is-active", enabled);
        cramBtn.setAttribute("aria-pressed", String(enabled));
      }
      notifyStateChange({ type: "cramMode", cramMode: enabled });
      resizeSmoothScroll();
    };

    root.querySelector("#btn-cram-mode")?.addEventListener("click", () => {
      applyCramMode(!cramMode);
    });

    root.querySelector("#btn-exit-cram")?.addEventListener("click", () => {
      applyCramMode(false);
    });

    mountPomodoro(root.querySelector(".lesson-topbar-right"), { position: "prepend" });
    mountAmbientSound(root.querySelector(".lesson-topbar-right"), { position: "after-pomo" });

    // Sidebar lesson group accordion toggle
    root.querySelectorAll(".sb-group-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lid = btn.dataset.toggleLid;
        const group = root.querySelector(`.sb-group[data-group-lid="${CSS.escape(lid)}"]`);
        if (!group) return;
        const nowOpen = group.classList.toggle("collapsed") === false;
        if (nowOpen) expandedLessons.add(lid);
        else expandedLessons.delete(lid);
        btn.setAttribute("aria-expanded", String(nowOpen));
        btn.setAttribute("aria-label", nowOpen ? "Thu gọn" : "Mở rộng");
        resizeSmoothScroll();
      });
    });

    const setActiveSublink = (secId) => {
      if (!secId) return;
      activeSectionId = secId;
      recordVisit({ courseId, lessonId: lesson.id, sectionId: secId });
      const activeKey = `${lesson.id}::${secId}`;
      root.querySelectorAll(".sb-subitem").forEach((row) => {
        row.classList.toggle("active", row.dataset.subKey === activeKey);
      });
      root.querySelectorAll(".sb-sublink").forEach((a) => {
        a.classList.toggle("active", a.dataset.subKey === activeKey);
      });
    };

    const refreshMasteryProgressUi = (changedLid = "") => {
      const stats = computeCourseMasteryStats();
      const pctEl = root.querySelector("#sb-mastery-pct");
      const fillEl = root.querySelector("#sb-mastery-fill");
      const trackEl = root.querySelector("#sb-mastery-track");
      if (pctEl) pctEl.textContent = `${stats.pct}% (${stats.mastered}/${stats.total})`;
      if (fillEl) {
        fillEl.style.width = `${stats.pct}%`;
        fillEl.classList.remove("progress-pulse");
        void fillEl.offsetWidth;
        fillEl.classList.add("progress-pulse");
      }
      [fillEl, pctEl].forEach((el) => {
        if (!el) return;
        el.classList.remove("mastery-bump");
        void el.offsetWidth;
        el.classList.add("mastery-bump");
      });
      if (trackEl) trackEl.setAttribute("aria-valuenow", String(stats.pct));

      const targetLessons = changedLid
        ? lessonsList.filter((x) => x.id === changedLid)
        : lessonsList;
      targetLessons.forEach((l) => {
        const secs = l.sections || [];
        const masteredCnt = secs.filter((s) => getMastery(l.id, s.id) === "mastered").length;
        const cntEl = root.querySelector(`[data-count-lid="${CSS.escape(l.id)}"]`);
        if (cntEl) cntEl.textContent = `${masteredCnt}/${l.sectionCount}`;
        const sublistEl = root.querySelector(`.sb-sublist[data-energy-lid="${CSS.escape(l.id)}"]`);
        if (sublistEl) {
          sublistEl.style.setProperty(
            "--lesson-energy-ratio",
            secs.length ? Math.min(1, masteredCnt / secs.length).toFixed(3) : "0"
          );
        }
      });
      return stats;
    };

    const applyMasteryStateToDot = (btn, nextState) => {
      MASTERY_CYCLE.forEach((st) => btn.classList.remove(`mastery-${st}`));
      btn.classList.add(`mastery-${nextState}`);
      const meta = MASTERY_META[nextState] || MASTERY_META.none;
      const afterState = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(nextState) + 1) % MASTERY_CYCLE.length];
      const afterMeta = MASTERY_META[afterState];
      btn.title = `${meta.label} — Bấm để chuyển sang: ${afterMeta.label}`;
      btn.setAttribute("aria-label", `Mức độ thành thạo: ${meta.label}`);
      btn.classList.remove("just-cycled");
      void btn.offsetWidth;
      btn.classList.add("just-cycled");
      setTimeout(() => btn.classList.remove("just-cycled"), 320);
    };

    // Smart Mastery Filter on Sidebar (click Chưa / Gấp / Ổn / Vững)
    let activeMasteryFilter = "";
    const applySidebarMasteryFilter = () => {
      root.querySelectorAll(".sb-filter-chip").forEach((chip) => {
        chip.classList.toggle("is-active", chip.dataset.filterState === activeMasteryFilter);
      });

      let visibleItems = 0;
      root.querySelectorAll(".sb-group").forEach((group) => {
        const lid = group.dataset.groupLid || "";
        const items = Array.from(group.querySelectorAll(".sb-subitem"));
        let groupVisible = 0;
        items.forEach((item) => {
          const dot = item.querySelector(".mastery-dot-btn");
          const sid = dot?.dataset.secId || "";
          const state = getMastery(lid, sid);
          const show = !activeMasteryFilter || state === activeMasteryFilter;
          item.classList.toggle("hidden", !show);
          if (show) {
            groupVisible += 1;
            visibleItems += 1;
          }
        });
        group.classList.toggle("hidden", Boolean(activeMasteryFilter && groupVisible === 0));
        if (activeMasteryFilter && groupVisible > 0) {
          group.classList.remove("collapsed");
        } else if (!activeMasteryFilter) {
          group.classList.toggle("collapsed", !expandedLessons.has(lid));
        }
      });

      const emptyEl = root.querySelector("#sb-filter-empty");
      if (emptyEl) emptyEl.classList.toggle("hidden", !activeMasteryFilter || visibleItems > 0);
    };

    root.querySelectorAll(".sb-filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const st = chip.dataset.filterState || "";
        activeMasteryFilter = activeMasteryFilter === st ? "" : st;
        applySidebarMasteryFilter();
      });
    });
    root.querySelector("#sb-filter-reset")?.addEventListener("click", () => {
      activeMasteryFilter = "";
      applySidebarMasteryFilter();
    });

    // Backup & Restore buttons at bottom of Sidebar
    const importInput = root.querySelector("#input-import-backup");
    root.querySelector("#btn-export-backup")?.addEventListener("click", () => {
      try {
        exportStudyData();
        showToast("Đã tải về bản sao lưu tiến độ học (.json)!");
      } catch (err) {
        showToast(`Lỗi xuất dữ liệu: ${err.message}`);
      }
    });
    root.querySelector("#btn-import-backup")?.addEventListener("click", () => {
      importInput?.click();
    });
    importInput?.addEventListener("change", async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const count = await importStudyDataFromFile(file);
        showToast(`Đã khôi phục thành công (${count} nhóm dữ liệu)! Đang tải lại...`);
        await refreshMistakeBadge();
        setTimeout(() => window.location.reload(), 450);
      } catch (err) {
        showToast(`Lỗi khôi phục: ${err.message}`);
      } finally {
        importInput.value = "";
      }
    });

    // Click mastery dot to cycle: Xám (none) -> Đỏ (urgent) -> Vàng (okay) -> Xanh lá (mastered)
    root.querySelectorAll(".mastery-dot-btn").forEach((dotBtn) => {
      dotBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const lid = dotBtn.dataset.lid || "";
        const sid = dotBtn.dataset.secId || "";
        const fullKey = dotBtn.dataset.masteryKey || `${courseId}::${lid}::${sid}`;
        const curState = getMastery(lid, sid);
        const nextState = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(curState) + 1) % MASTERY_CYCLE.length];
        masteryMap[fullKey] = nextState;
        saveMasteryMap(masteryMap);
        applyMasteryStateToDot(dotBtn, nextState);
        refreshMasteryProgressUi(lid);
        if (activeMasteryFilter) applySidebarMasteryFilter();
      });
    });

    // Collapsible lesson sections
    root.querySelectorAll(".section-collapse-btn[data-sec-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".section-card");
        if (!card) return;
        const collapsed = card.classList.toggle("is-section-collapsed");
        btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
        resizeSmoothScroll();
      });
    });

    // Smooth jump when clicking a sub-section in the current lesson
    root.querySelectorAll(".sb-sublink").forEach((a) => {
      a.addEventListener("click", (e) => {
        if (mobileDrawerOpen) setMobileDrawerOpen(false);
        if (a.dataset.lid === lesson.id && a.dataset.secId) {
          e.preventDefault();
          const secCard = document.getElementById(`sec-${a.dataset.secId}`);
          if (secCard && secCard.classList.contains("is-section-collapsed")) {
            secCard.classList.remove("is-section-collapsed");
            secCard.querySelector(".section-collapse-btn")?.setAttribute("aria-expanded", "true");
          }
          setActiveSublink(a.dataset.secId);
          jumpToSection(secCard);
        }
      });
    });

    // Scroll-spy for sidebar sub-sections
    if ("IntersectionObserver" in window) {
      sectionObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible.length) {
            const sid = visible[0].target.dataset.secId;
            if (sid && sid !== activeSectionId) setActiveSublink(sid);
          }
        },
        { rootMargin: "-80px 0px -60% 0px", threshold: 0.05 }
      );
      root.querySelectorAll(".section-card[data-sec-id]").forEach((el) => sectionObserver.observe(el));
    }

    // Diagram Maximize2 zoom buttons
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
      meta?.addEventListener("click", (e) => {
        if (e.target.closest("a")) return;
        const collapsed = blk.classList.toggle("block-collapsed");
        if (labelSpan) labelSpan.textContent = collapsed ? "Mở rộng" : "Thu gọn";
        btn?.setAttribute("aria-expanded", String(!collapsed));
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

          const fullKey = `${courseId}::${lesson.id}::${secId}`;
          const dotBtn = root.querySelector(`.mastery-dot-btn[data-mastery-key="${CSS.escape(fullKey)}"]`);
          if (nextCompleted) {
            masteryMap[fullKey] = "mastered";
            saveMasteryMap(masteryMap);
            if (dotBtn) applyMasteryStateToDot(dotBtn, "mastered");
          } else if (getMastery(lesson.id, secId) === "mastered") {
            masteryMap[fullKey] = "none";
            saveMasteryMap(masteryMap);
            if (dotBtn) applyMasteryStateToDot(dotBtn, "none");
          }
          const stats = refreshMasteryProgressUi(lesson.id);
          if (nextCompleted) {
            touchStudyDay();
            celebrate(
              stats.total && stats.mastered >= stats.total
                ? "Tuyệt vời! Bạn đã thành thạo toàn bộ chương này (100%)"
                : `Hoàn thành mục này! Thành thạo ${stats.pct}% (${stats.mastered}/${stats.total})`
            );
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

    const refreshSidebarMistakeCount = async () => {
      try {
        const { mistakes = [] } = await api.listMistakes({ courseId });
        openCourseMistakesCount = mistakes.filter((m) => m.status !== "mastered").length;
        const badgeEl = root.querySelector("#sb-mistakes-badge");
        if (badgeEl) {
          badgeEl.textContent = String(openCourseMistakesCount);
          badgeEl.classList.toggle("hidden", openCourseMistakesCount === 0);
        }
      } catch {
        // ignore
      }
    };

    // Listen for "+ Ghim vào Sổ lỗi sai" from Warning Callout Cards (localStorage + backend Sổ lỗi sai sync)
    const handlePinTrap = async (ev) => {
      const { key, title, body, sectionId, pinned } = ev.detail || {};
      showToast(pinned ? "Đã ghim bẫy hay gặp vào Sổ lỗi sai!" : "Đã bỏ ghim khỏi Sổ lỗi sai.");
      if (pinned && key) {
        try {
          const sec = (lesson.sections || []).find((s) => s.id === sectionId);
          await api.recordActiveRecall({
            courseId,
            lessonId: lesson.id,
            sectionId: sectionId || lesson.sections?.[0]?.id || "sec",
            recallId: `pin-${key.slice(-24)}`,
            status: "needs_review",
            questionText: title || "Bẫy hay gặp cần tránh",
            answerMarkdown: body || "",
            conceptTags: sec?.conceptTags || [],
            note: "Ghim từ khung Bẫy hay gặp trong bài học",
          });
          await refreshMistakeBadge();
          await refreshSidebarMistakeCount();
        } catch {
          // localStorage state is already saved; ignore offline API sync errors
        }
      }
    };
    window.addEventListener("uet:pintrap", handlePinTrap);

    // Cockpit "Chế độ ▾" popover toggle, focus trap & layered Esc close
    const modesBtn = root.querySelector("#btn-modes-popover");
    const modesPanel = root.querySelector("#modes-popover-panel");
    let releaseModesTrap = null;
    const setModesOpen = (open) => {
      modesPanel?.classList.toggle("hidden", !open);
      modesBtn?.classList.toggle("is-open", open);
      modesBtn?.setAttribute("aria-expanded", String(open));
      if (open && modesPanel) {
        if (releaseModesTrap) releaseModesTrap();
        releaseModesTrap = trapFocusIn(modesPanel, {
          onEscape: () => setModesOpen(false),
        });
      } else if (releaseModesTrap) {
        const rel = releaseModesTrap;
        releaseModesTrap = null;
        rel();
      }
    };
    modesBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      setModesOpen(Boolean(modesPanel?.classList.contains("hidden")));
    });
    const handleModesOutsideClick = (e) => {
      if (!modesPanel || modesPanel.classList.contains("hidden")) return;
      if (!e.target.closest(".hud-modes-wrap")) setModesOpen(false);
    };
    document.addEventListener("click", handleModesOutsideClick);

    // Concept Graph Modal (Obsidian style)
    root.querySelector("#btn-open-concept-graph")?.addEventListener("click", () => {
      if (mobileDrawerOpen) setMobileDrawerOpen(false);
      openConceptGraphModal({
        course,
        currentLessonId: lesson.id,
        currentSectionId: activeSectionId,
        onNavigate: (lid, sid) => {
          triggerPortalWarp();
          window.location.hash = `#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(lid)}${
            sid ? `?section=${encodeURIComponent(sid)}` : ""
          }`;
        },
      });
    });

    // Mathigon Interactive Checkpoints & Focus Mode
    const secById = Object.fromEntries((lesson.sections || []).map((s) => [s.id, s]));
    const checkpointControllers = [];

    const setupCheckpointGate = (coreCard, cp, cpKey, targets) => {
      if (!coreCard || !cp || !Array.isArray(cp.options) || cp.options.length < 2) return;
      const gate = document.createElement("div");
      gate.className = "checkpoint-gate";
      const isAlreadyUnlocked = Boolean(unlockedCpMap[cpKey]);
      if (isAlreadyUnlocked) gate.classList.add("is-unlocked");

      gate.innerHTML = `
        <div class="checkpoint-head">
          <span class="checkpoint-kicker">🎯 Điểm kiểm tra mở khóa kiến thức</span>
          <span class="checkpoint-status">${isAlreadyUnlocked ? "Đã mở khóa ✓" : "Chọn đáp án đúng để mở Khối 2–4"}</span>
        </div>
        <div class="checkpoint-question md-body">${renderMarkdownHtml(cp.question || "")}</div>
        <div class="checkpoint-options">
          ${cp.options
            .map(
              (opt, idx) =>
                `<button type="button" class="checkpoint-opt${isAlreadyUnlocked && idx === cp.correctIndex ? " is-correct" : ""}" data-cp-idx="${idx}">
                   <span class="cp-opt-letter">${String.fromCharCode(65 + idx)}</span>
                   <span class="cp-opt-text">${renderMarkdownHtml(opt).replace(/^<p>|<\/p>\s*$/g, "")}</span>
                 </button>`
            )
            .join("")}
        </div>
        <div class="checkpoint-feedback${isAlreadyUnlocked && cp.explanation ? " is-ok" : " hidden"}">
          ${isAlreadyUnlocked && cp.explanation ? renderMarkdownHtml(cp.explanation).replace(/^<p>|<\/p>\s*$/g, "") : ""}
        </div>
      `;
      coreCard.appendChild(gate);

      if (typeof window.renderMathInElement === "function") {
        try {
          window.renderMathInElement(gate, {
            delimiters: [
              { left: "$$", right: "$$", display: true },
              { left: "$", right: "$", display: false },
            ],
            throwOnError: false,
          });
        } catch {
          // ignore KaTeX error
        }
      }

      const applyLockState = () => {
        const unlocked = Boolean(unlockedCpMap[cpKey]);
        const shouldLock = focusMode && !unlocked;
        targets.forEach((el) => el.classList.toggle("focus-locked", shouldLock));
        gate.classList.toggle("hidden", !focusMode);
        gate.classList.toggle("is-unlocked", unlocked);
      };
      applyLockState();
      checkpointControllers.push(applyLockState);

      const fbEl = gate.querySelector(".checkpoint-feedback");
      const statusEl = gate.querySelector(".checkpoint-status");
      gate.querySelectorAll(".checkpoint-opt").forEach((btn) => {
        btn.addEventListener("click", () => {
          const picked = Number(btn.dataset.cpIdx);
          const isOk = picked === Number(cp.correctIndex);
          gate.querySelectorAll(".checkpoint-opt").forEach((b) => b.classList.remove("is-wrong"));
          if (isOk) {
            btn.classList.add("is-correct");
            unlockedCpMap[cpKey] = true;
            saveUnlockedMap(unlockedCpMap);
            if (statusEl) statusEl.textContent = "Đã mở khóa ✓";
            if (fbEl) {
              fbEl.classList.remove("hidden", "is-err");
              fbEl.classList.add("is-ok");
              fbEl.innerHTML = cp.explanation
                ? renderMarkdownHtml(cp.explanation).replace(/^<p>|<\/p>\s*$/g, "")
                : "Chính xác! Các khối bên dưới đã được mở khóa.";
              if (typeof window.renderMathInElement === "function") {
                try {
                  window.renderMathInElement(fbEl, {
                    delimiters: [
                      { left: "$$", right: "$$", display: true },
                      { left: "$", right: "$", display: false },
                    ],
                    throwOnError: false,
                  });
                } catch {
                  // ignore
                }
              }
            }
            applyLockState();
            playTactileClick("unlock");
            targets.forEach((el) => {
              el.classList.remove("unlock-pulse");
              void el.offsetWidth;
              el.classList.add("unlock-pulse");
              setTimeout(() => el.classList.remove("unlock-pulse"), 900);
            });
            notifyStateChange({ type: "checkpoint" });
            showToast("Đã mở khóa kiến thức tiếp theo!");
          } else {
            btn.classList.add("is-wrong");
            if (fbEl) {
              fbEl.classList.remove("hidden", "is-ok");
              fbEl.classList.add("is-err");
              fbEl.textContent = "Chưa đúng rồi — đọc lại Khối 1 rồi chọn lại nhé!";
            }
          }
        });
      });
    };

    root.querySelectorAll(".section-card[data-sec-id]").forEach((secEl) => {
      const secId = secEl.dataset.secId;
      const sec = secById[secId];
      if (!sec) return;
      const topicGroups = Array.from(secEl.querySelectorAll(".topic-group"));
      if (topicGroups.length) {
        topicGroups.forEach((grp, gIdx) => {
          const core = grp.querySelector(":scope > .block-core");
          const tTitle = core?.dataset.topicTitle || "";
          const cp = resolveCheckpoint({ sec, topicTitle: tTitle, idx: gIdx });
          if (!core || !cp) return;
          const targets = Array.from(grp.querySelectorAll(":scope > .block-algo, :scope > .block-example, :scope > .block-warning"));
          const cpKey = `${courseId}::${lesson.id}::${secId}::${tTitle || gIdx}`;
          setupCheckpointGate(core, cp, cpKey, targets);
        });
      } else {
        const firstCore = secEl.querySelector(".block-core");
        if (firstCore) {
          const cp = resolveCheckpoint({ sec, topicTitle: firstCore.dataset.topicTitle || "", idx: 0 });
          const targets = Array.from(
            secEl.querySelectorAll(".content-block[data-block-type='algorithm'], .content-block[data-block-type='example'], .content-block[data-block-type='pitfall'], .diagram-card")
          );
          const cpKey = `${courseId}::${lesson.id}::${secId}::main`;
          setupCheckpointGate(firstCore, cp, cpKey, targets);
        }
      }
    });

    const focusBtn = root.querySelector("#btn-focus-mode");
    focusBtn?.addEventListener("click", () => {
      focusMode = !focusMode;
      saveFocusMode(focusMode);
      focusBtn.classList.toggle("is-active", focusMode);
      focusBtn.setAttribute("aria-pressed", String(focusMode));
      workspace?.classList.toggle("focus-mode-on", focusMode);
      checkpointControllers.forEach((fn) => fn());
      if (focusMode && !checkpointControllers.length) {
        showToast("Mục này chưa có điểm kiểm tra khóa — bạn vẫn có thể đọc liền mạch bình thường.");
      } else if (focusMode) {
        showToast("Đã bật Chế độ Tập trung — trả lời câu kiểm tra ở Khối 1 để mở khóa Khối 2–4.");
      }
    });

    // Inline Spaced Repetition True 3D Flip Cards (Quantum Country style)
    root.querySelectorAll(".srs-flip-card").forEach((card) => {
      const front = card.querySelector(".srs-front");
      const flipToBack = () => {
        card.classList.add("is-flipped");
        playTactileClick("flip");
        resizeSmoothScroll();
      };
      const flipToFront = () => {
        card.classList.remove("is-flipped");
        playTactileClick("flip");
        resizeSmoothScroll();
      };

      card.querySelector(".srs-hint-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        card.querySelector(".srs-hint-box")?.classList.toggle("hidden");
        resizeSmoothScroll();
      });
      card.querySelector(".srs-flip-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        flipToBack();
      });
      card.querySelector(".srs-flip-back-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        flipToFront();
      });
      front?.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        flipToBack();
      });

      card.querySelectorAll(".srs-rate-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const rating = btn.dataset.rating;
          const secId = card.dataset.secId;
          const recallId = card.dataset.recallId;
          const sec = secById[secId];
          const ar =
            (sec?.flashcards || []).find((x, i) => (x.id || `fc-${i}`) === recallId) ||
            (sec?.activeRecall || []).find((x, i) => (x.id || `fc-${i}`) === recallId);

          const res = reviewSrsCard({
            courseId,
            lessonId: lesson.id,
            sectionId: secId,
            cardId: recallId,
            title: sec?.title || lesson.title,
            question: ar?.question || "",
            rating,
          });

          const badge = card.querySelector(".srs-badge");
          if (badge) {
            badge.textContent = res.badgeLabel;
            badge.classList.remove("is-forgot", "is-hard", "is-easy");
            badge.classList.add(`is-${rating}`);
          }

          if (rating === "forgot" || rating === "easy") {
            try {
              await api.recordActiveRecall({
                courseId,
                lessonId: lesson.id,
                sectionId: secId,
                recallId,
                status: rating === "forgot" ? "needs_review" : "understood",
                questionText: ar?.question || "",
                answerMarkdown: ar?.answerMarkdown || ar?.answer || "",
                conceptTags: ar?.conceptTags || sec?.conceptTags || [],
                note: rating === "forgot" ? "Đánh dấu Quên trên thẻ ghi nhớ" : "",
              });
              await refreshMistakeBadge();
              await refreshSidebarMistakeCount();
            } catch {
              // ignore offline sync errors
            }
          }

          flipToFront();
          notifyStateChange({ type: "srs", rating });
          showToast(
            rating === "forgot"
              ? "Đã đặt lịch ôn lại ngay hôm nay & lưu vào Sổ lỗi sai"
              : `Đã lưu lịch ôn: ${res.badgeLabel}`
          );
        });
      });
    });

    // Keyboard Shortcuts during study: H (Hint), S (Solution), R (Regenerate), ArrowLeft/ArrowRight (Prev/Next section)
    const findFocusedExampleCard = () => {
      const cards = Array.from(root.querySelectorAll(".block-example"));
      if (!cards.length) return null;
      const targetY = window.innerHeight * 0.4;
      let best = cards[0];
      let bestDist = Infinity;
      for (const c of cards) {
        const rect = c.getBoundingClientRect();
        const mid = (rect.top + rect.bottom) / 2;
        const dist = Math.abs(mid - targetY);
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      }
      return best;
    };

    const handleStudyShortcuts = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isSearchPaletteOpen()) return;
      if (document.getElementById("concept-graph-modal")) return;
      const lb = document.getElementById("lightbox");
      if (lb && !lb.classList.contains("hidden")) return;
      const spad = document.getElementById("scratchpad-panel");
      if (spad && spad.classList.contains("open") && spad.contains(document.activeElement)) return;
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "h" || key === "s" || key === "r") {
        const card = findFocusedExampleCard();
        if (!card) return;
        const selector =
          key === "h" ? ".btn-example-hint" : key === "s" ? ".btn-example-sol" : ".btn-regen-example";
        const btn = card.querySelector(selector);
        if (btn) {
          e.preventDefault();
          btn.click();
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
        return;
      }

      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const secs = lesson.sections || [];
        if (!secs.length) return;
        const curIdx = Math.max(0, secs.findIndex((s) => s.id === activeSectionId));
        const delta = e.key === "ArrowRight" ? 1 : -1;
        const nextIdx = curIdx + delta;
        if (nextIdx >= 0 && nextIdx < secs.length) {
          e.preventDefault();
          const nextSec = secs[nextIdx];
          setActiveSublink(nextSec.id);
          jumpToSection(document.getElementById(`sec-${nextSec.id}`));
        } else if (delta > 0 && nextLesson) {
          e.preventDefault();
          window.location.hash = `#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(nextLesson.id)}`;
        } else if (delta < 0 && prevLesson) {
          e.preventDefault();
          window.location.hash = `#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(prevLesson.id)}`;
        }
      }
    };
    window.addEventListener("keydown", handleStudyShortcuts);

    const handleThemeChange = () => {
      renderMermaidDiagrams(root);
    };
    window.addEventListener("uet:themechange", handleThemeChange);

    const handleSettingsChange = (e) => {
      const nextLearn = typeof e?.detail?.learnOnly === "boolean" ? e.detail.learnOnly : getLearnOnly();
      if (nextLearn !== cramMode) {
        applyCramMode(nextLearn, false);
      }
      if (typeof e?.detail?.defaultCloze === "boolean") {
        applyClozeToAllBlocks(root, e.detail.defaultCloze);
      }
    };
    window.addEventListener("uet:settingschange", handleSettingsChange);

    const handleUiStateSync = (e) => {
      const sfxBtn = root.querySelector("#btn-tactile-sfx");
      if (sfxBtn) {
        const sfxOn = getTactileSfx();
        sfxBtn.classList.toggle("is-active", sfxOn);
        sfxBtn.setAttribute("aria-pressed", String(sfxOn));
        const labelSpan = sfxBtn.querySelector(".hud-mode-meta > span");
        if (labelSpan) labelSpan.textContent = `${sfxOn ? "🔊" : "🔇"} Âm thanh cơ học`;
      }
      if (e?.detail?.type === "focusMode") {
        focusMode = loadFocusMode();
        const fBtn = root.querySelector("#btn-focus-mode");
        fBtn?.classList.toggle("is-active", focusMode);
        fBtn?.setAttribute("aria-pressed", String(focusMode));
        workspace?.classList.toggle("focus-mode-on", focusMode);
        checkpointControllers.forEach((fn) => fn());
      }
      if (e?.detail?.type === "cramMode" && typeof e.detail.cramMode === "boolean" && e.detail.cramMode !== cramMode) {
        applyCramMode(e.detail.cramMode, false);
      }
    };
    window.addEventListener("la:statechange", handleUiStateSync);

    onCleanup?.(() => {
      cleanupFloatingHighlighter?.();
      if (releaseModesTrap) {
        const rel = releaseModesTrap;
        releaseModesTrap = null;
        rel();
      }
      document.removeEventListener("click", handleModesOutsideClick);
      document.body.classList.remove("in-lesson-view");
      document.body.classList.remove("mobile-drawer-locked");
      resumeSmoothScroll("drawer");
      if (sectionObserver) sectionObserver.disconnect();
      window.removeEventListener("resize", handleViewportResize);
      window.removeEventListener("keydown", handleDrawerKeydown);
      window.removeEventListener("keydown", handleStudyShortcuts);
      window.removeEventListener("uet:pintrap", handlePinTrap);
      window.removeEventListener("uet:themechange", handleThemeChange);
      window.removeEventListener("uet:settingschange", handleSettingsChange);
      window.removeEventListener("la:statechange", handleUiStateSync);
    });

    if (targetSectionId) {
      const targetEl = document.getElementById(`sec-${targetSectionId}`);
      if (targetEl) {
        if (targetEl.classList.contains("is-section-collapsed")) {
          targetEl.classList.remove("is-section-collapsed");
          targetEl.querySelector(".section-collapse-btn")?.setAttribute("aria-expanded", "true");
        }
        setActiveSublink(targetSectionId);
        jumpToSection(targetEl);
      } else {
        const firstSecId = lesson.sections?.[0]?.id || "";
        console.error(
          `[Learn Alone] Missing sectionId "${targetSectionId}" in "${courseId}/${lesson.id}", falling back to "${firstSecId}".`
        );
        if (firstSecId) setActiveSublink(firstSecId);
        showToast("Mục lý thuyết cũ đã được gộp hoặc đổi vị trí — đã mở mục đầu tiên.");
      }
    }
  } catch (err) {
    document.body.classList.remove("in-lesson-view");
    root.innerHTML = `<div class="warning-banner" style="margin:28px auto;max-width:680px;">Không tải được bài học: ${escapeHtml(err.message)}</div>`;
  }
}
