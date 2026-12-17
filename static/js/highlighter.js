/**
 * Learn Alone — Floating 3-Color Text Highlighter (Yellow, Green, Pink)
 * Persists user inline text highlights in localStorage per courseId::lessonId
 * without ever mutating KaTeX formulas or SVG nodes.
 */

const TEXT_HL_STORAGE_KEY = "la_text_highlights_v1";
const HL_COLORS = [
  { key: "yellow", label: "Vàng", hex: "#fde047" },
  { key: "green", label: "Xanh lá", hex: "#86efac" },
  { key: "pink", label: "Hồng", hex: "#f9a8d4" },
];
const VALID_COLORS = new Set(HL_COLORS.map((c) => c.key));
const FORBIDDEN_ANCESTOR_SEL =
  ".katex, .katex-display, .katex-box, .copy-latex-btn, .mermaid-box, svg, button, input, textarea, select, script, style, #la-hl-toolbar";

function readAllTextHighlights() {
  try {
    const raw = localStorage.getItem(TEXT_HL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLessonTextHighlights(lessonKey, items) {
  try {
    const all = readAllTextHighlights();
    if (Array.isArray(items) && items.length) {
      all[lessonKey] = items;
    } else {
      delete all[lessonKey];
    }
    localStorage.setItem(TEXT_HL_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota errors
  }
}

function isSafeTextNode(node) {
  if (!node || node.nodeType !== Node.TEXT_NODE || !node.nodeValue) return false;
  const el = node.parentElement;
  if (!el) return false;
  return !el.closest(FORBIDDEN_ANCESTOR_SEL);
}

function collectScopeSegments(scopeEl) {
  const segments = [];
  let cursor = 0;
  let fullText = "";
  const walker = document.createTreeWalker(scopeEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return isSafeTextNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  let cur = walker.nextNode();
  while (cur) {
    const len = cur.nodeValue.length;
    segments.push({ node: cur, start: cursor, end: cursor + len });
    fullText += cur.nodeValue;
    cursor += len;
    cur = walker.nextNode();
  }
  return { segments, fullText };
}

function computeRangeOffsets(scopeEl, range) {
  const { segments } = collectScopeSegments(scopeEl);
  let startOffset = -1;
  let endOffset = -1;

  for (const seg of segments) {
    if (seg.node === range.startContainer) {
      startOffset = seg.start + range.startOffset;
    }
    if (seg.node === range.endContainer) {
      endOffset = seg.start + range.endOffset;
    }
  }

  // Fallback if selection starts/ends on an element boundary instead of text node
  if (startOffset < 0 || endOffset < 0) {
    try {
      const pre = document.createRange();
      pre.selectNodeContents(scopeEl);
      pre.setEnd(range.startContainer, range.startOffset);
      const selLen = range.toString().length;
      const fallbackStart = pre.toString().length;
      if (startOffset < 0) startOffset = fallbackStart;
      if (endOffset < 0) endOffset = fallbackStart + selLen;
    } catch {
      return null;
    }
  }

  if (endOffset <= startOffset) return null;
  return { startOffset, endOffset };
}

function wrapOffsetSlice(scopeEl, item) {
  const color = VALID_COLORS.has(item.color) ? item.color : "yellow";
  const { segments, fullText } = collectScopeSegments(scopeEl);
  if (!segments.length) return false;

  let sOff = Number(item.startOffset);
  let eOff = Number(item.endOffset);
  const quote = typeof item.quote === "string" ? item.quote : "";

  if (quote) {
    const slice = fullText.slice(sOff, eOff);
    if (slice !== quote) {
      const idx = fullText.indexOf(quote);
      if (idx >= 0) {
        sOff = idx;
        eOff = idx + quote.length;
      } else {
        return false;
      }
    }
  }
  if (!Number.isFinite(sOff) || !Number.isFinite(eOff) || eOff <= sOff) return false;

  const hits = [];
  for (const seg of segments) {
    const overlapStart = Math.max(sOff, seg.start);
    const overlapEnd = Math.min(eOff, seg.end);
    if (overlapEnd > overlapStart) {
      hits.push({
        node: seg.node,
        localStart: overlapStart - seg.start,
        localEnd: overlapEnd - seg.start,
      });
    }
  }
  if (!hits.length) return false;

  for (const h of hits) {
    if (h.node.parentElement?.closest("mark.la-text-hl")) continue;
    let targetNode = h.node;
    if (h.localEnd < targetNode.nodeValue.length) {
      targetNode.splitText(h.localEnd);
    }
    if (h.localStart > 0) {
      targetNode = targetNode.splitText(h.localStart);
    }
    if (!targetNode.nodeValue) continue;
    const mark = document.createElement("mark");
    mark.className = `la-text-hl hl-${color}`;
    mark.dataset.hlId = item.id;
    mark.dataset.hlColor = color;
    mark.title = "Bấm để đổi màu hoặc xóa dạ quang";
    targetNode.parentNode?.insertBefore(mark, targetNode);
    mark.appendChild(targetNode);
  }
  return true;
}

function unwrapHighlightId(root, hlId) {
  const marks = Array.from(root.querySelectorAll(`mark.la-text-hl[data-hl-id="${CSS.escape(hlId)}"]`));
  const parents = new Set();
  marks.forEach((mark) => {
    const p = mark.parentNode;
    if (!p) return;
    parents.add(p);
    while (mark.firstChild) {
      p.insertBefore(mark.firstChild, mark);
    }
    mark.remove();
  });
  parents.forEach((p) => p.normalize());
}

function recolorHighlightId(root, hlId, nextColor) {
  const color = VALID_COLORS.has(nextColor) ? nextColor : "yellow";
  root.querySelectorAll(`mark.la-text-hl[data-hl-id="${CSS.escape(hlId)}"]`).forEach((mark) => {
    mark.classList.remove("hl-yellow", "hl-green", "hl-pink");
    mark.classList.add(`hl-${color}`);
    mark.dataset.hlColor = color;
  });
}

/**
 * Mounts floating 3-color highlighter tooltip for a lesson canvas.
 * @returns {() => void} cleanup function
 */
export function initFloatingTextHighlighter({ root, courseId, lessonId, showToast }) {
  const canvas = root?.querySelector(".lesson-canvas");
  if (!canvas || !courseId || !lessonId) return () => {};

  const lessonKey = `${courseId}::${lessonId}`;
  const scopes = Array.from(
    canvas.querySelectorAll(".study-block, .comparison-card, .tips-box, .active-recall-card")
  );
  scopes.forEach((el, idx) => {
    el.dataset.hlScope = String(idx);
  });

  let savedItems = Array.isArray(readAllTextHighlights()[lessonKey])
    ? readAllTextHighlights()[lessonKey]
    : [];

  // Restore saved highlights
  for (const item of savedItems) {
    const scopeEl = scopes[Number(item.scopeIdx)];
    if (!scopeEl) continue;
    wrapOffsetSlice(scopeEl, item);
  }

  // Remove any leftover floating toolbar before creating fresh one
  document.getElementById("la-hl-toolbar")?.remove();
  const toolbar = document.createElement("div");
  toolbar.id = "la-hl-toolbar";
  toolbar.className = "la-hl-toolbar hidden";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "Bút dạ quang 3 màu");
  toolbar.innerHTML = `
    <div class="la-hl-colors">
      ${HL_COLORS.map(
        (c) =>
          `<button type="button" class="la-hl-swatch hl-${c.key}" data-color="${c.key}" aria-label="Tô màu ${c.label}" title="Tô màu ${c.label}"></button>`
      ).join("")}
    </div>
    <button type="button" class="la-hl-clear-btn hidden" title="Xóa đoạn tô sáng này">✕ Bỏ tô</button>`;
  document.body.appendChild(toolbar);

  const clearBtn = toolbar.querySelector(".la-hl-clear-btn");
  const swatchBtns = Array.from(toolbar.querySelectorAll(".la-hl-swatch"));

  let pendingSelection = null; // { range, scopeIdx, startOffset, endOffset, quote }
  let activeMarkId = "";

  const hideToolbar = () => {
    toolbar.classList.add("hidden");
    pendingSelection = null;
    activeMarkId = "";
  };

  const positionToolbarForRect = (rect, { editMark = false, activeColor = "" } = {}) => {
    clearBtn.classList.toggle("hidden", !editMark);
    swatchBtns.forEach((b) => b.classList.toggle("is-current", editMark && b.dataset.color === activeColor));
    toolbar.classList.remove("hidden");

    const tbRect = toolbar.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - tbRect.width - 12, center - tbRect.width / 2));
    let top = rect.top - tbRect.height - 10;
    if (top < 64) {
      top = Math.min(window.innerHeight - tbRect.height - 12, rect.bottom + 10);
    }
    toolbar.style.left = `${Math.round(clampedLeft)}px`;
    toolbar.style.top = `${Math.round(top)}px`;
  };

  const inspectCurrentSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const quote = sel.toString();
    if (!quote || !quote.trim()) return;

    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
    const endEl =
      range.endContainer.nodeType === Node.ELEMENT_NODE ? range.endContainer : range.endContainer.parentElement;
    if (!startEl || !endEl) return;
    if (startEl.closest(FORBIDDEN_ANCESTOR_SEL) || endEl.closest(FORBIDDEN_ANCESTOR_SEL)) return;

    const scopeA = startEl.closest("[data-hl-scope]");
    const scopeB = endEl.closest("[data-hl-scope]");
    if (!scopeA || scopeA !== scopeB) return;

    // Abort if selection crosses into a nested KaTeX element
    if (range.cloneContents().querySelector?.(".katex, .katex-display, svg")) return;

    const offsets = computeRangeOffsets(scopeA, range);
    if (!offsets) return;

    const rect = range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;

    activeMarkId = "";
    pendingSelection = {
      scopeIdx: Number(scopeA.dataset.hlScope),
      startOffset: offsets.startOffset,
      endOffset: offsets.endOffset,
      quote,
    };
    positionToolbarForRect(rect, { editMark: false });
  };

  const onMouseUp = (e) => {
    if (e.target.closest("#la-hl-toolbar")) return;
    window.setTimeout(() => {
      inspectCurrentSelection();
    }, 10);
  };

  const onKeyUp = (e) => {
    if (e.key === "Escape") {
      hideToolbar();
      return;
    }
    if (e.shiftKey) {
      inspectCurrentSelection();
    }
  };

  const onCanvasClick = (e) => {
    const mark = e.target.closest("mark.la-text-hl[data-hl-id]");
    if (!mark) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    e.stopPropagation();
    activeMarkId = mark.dataset.hlId || "";
    pendingSelection = null;
    positionToolbarForRect(mark.getBoundingClientRect(), {
      editMark: true,
      activeColor: mark.dataset.hlColor || "yellow",
    });
  };

  const onDocMouseDown = (e) => {
    if (e.target.closest("#la-hl-toolbar") || e.target.closest("mark.la-text-hl")) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      hideToolbar();
    }
  };

  const onSwatchClick = (color) => {
    if (activeMarkId) {
      recolorHighlightId(canvas, activeMarkId, color);
      savedItems = savedItems.map((it) => (it.id === activeMarkId ? { ...it, color } : it));
      writeLessonTextHighlights(lessonKey, savedItems);
      hideToolbar();
      return;
    }
    if (!pendingSelection) return;
    const scopeEl = scopes[pendingSelection.scopeIdx];
    if (!scopeEl) return;

    const newItem = {
      id: `hl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      scopeIdx: pendingSelection.scopeIdx,
      startOffset: pendingSelection.startOffset,
      endOffset: pendingSelection.endOffset,
      quote: pendingSelection.quote,
      color,
    };
    const ok = wrapOffsetSlice(scopeEl, newItem);
    if (ok) {
      savedItems.push(newItem);
      writeLessonTextHighlights(lessonKey, savedItems);
      window.getSelection()?.removeAllRanges();
    } else {
      showToast?.("Không thể tô sáng qua ranh giới công thức toán.");
    }
    hideToolbar();
  };

  swatchBtns.forEach((btn) => {
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", () => onSwatchClick(btn.dataset.color || "yellow"));
  });

  clearBtn.addEventListener("mousedown", (e) => e.preventDefault());
  clearBtn.addEventListener("click", () => {
    if (!activeMarkId) return;
    unwrapHighlightId(canvas, activeMarkId);
    savedItems = savedItems.filter((it) => it.id !== activeMarkId);
    writeLessonTextHighlights(lessonKey, savedItems);
    hideToolbar();
  });

  const onScrollHide = () => {
    if (!toolbar.classList.contains("hidden")) hideToolbar();
  };

  canvas.addEventListener("mouseup", onMouseUp);
  canvas.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("click", onCanvasClick);
  document.addEventListener("mousedown", onDocMouseDown);
  window.addEventListener("scroll", onScrollHide, { passive: true });
  window.addEventListener("resize", onScrollHide, { passive: true });

  return () => {
    canvas.removeEventListener("mouseup", onMouseUp);
    canvas.removeEventListener("keyup", onKeyUp);
    canvas.removeEventListener("click", onCanvasClick);
    document.removeEventListener("mousedown", onDocMouseDown);
    window.removeEventListener("scroll", onScrollHide);
    window.removeEventListener("resize", onScrollHide);
    toolbar.remove();
  };
}
