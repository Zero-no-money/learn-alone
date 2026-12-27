import {
  evaluateQuickAnswer,
  generateExampleVariant,
  getHintForExample,
  getInitialQuickCheck,
  matchExampleGenerator,
} from "./example_generators.js";
import { resolveFeynmanIntuition } from "./content_hydrator.js";
import { icon } from "./icons.js";
import { initDotProductDiagrams, mountMathLabToolbar } from "./extras.js";
import { resizeSmoothScroll } from "./motion_clock.js";
import { enhanceScrubbableExample } from "./scrubbable.js";
import { getDefaultCloze } from "./settings_modal.js";
import { playTactileClick } from "./ui_engine.js";
import { setWebGLParam } from "./webgl_engine.js";

const PINNED_TRAPS_STORAGE_KEY = "uet_pinned_traps";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function loadPinnedTraps() {
  try {
    const raw = localStorage.getItem(PINNED_TRAPS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function savePinnedTraps(map) {
  try {
    localStorage.setItem(PINNED_TRAPS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota issues
  }
}

export function getCleanPlainText(el) {
  if (!el) return "";
  const clone = el.cloneNode(true);
  clone.querySelectorAll(".katex-mathml, annotation").forEach((n) => n.remove());
  return (clone.textContent || "").replace(/\s+/g, " ").trim();
}

function protectMath(markdown) {
  const tokens = [];
  const store = (match) => {
    const key = `@@MATH_TOKEN_${tokens.length}@@`;
    tokens.push(match);
    return key;
  };
  // Protect fenced code blocks first so $ inside code is untouched
  const codeTokens = [];
  let text = String(markdown ?? "").replace(/```[\s\S]*?```/g, (m) => {
    const key = `@@CODE_TOKEN_${codeTokens.length}@@`;
    codeTokens.push(m);
    return key;
  });
  text = text.replace(/\$\$[\s\S]+?\$\$/g, store);
  text = text.replace(/\\\[[\s\S]+?\\\]/g, store);
  text = text.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, store);
  text = text.replace(/\\\(([\s\S]+?)\\\)/g, store);
  codeTokens.forEach((raw, i) => {
    text = text.replace(`@@CODE_TOKEN_${i}@@`, () => raw);
  });
  return { text, tokens };
}

const MAX_KATEX_CACHE = 1600;
const katexHtmlCache = new Map();
let hasUnrenderedMathFallback = false;

export function renderKatexCached(latex, displayMode = false) {
  const src = String(latex ?? "").trim();
  if (!src || typeof window.katex?.renderToString !== "function") {
    return null;
  }
  const key = `${displayMode ? "D:" : "I:"}${src}`;
  const hit = katexHtmlCache.get(key);
  if (hit !== undefined) return hit;
  try {
    const html = window.katex.renderToString(src, {
      displayMode: Boolean(displayMode),
      throwOnError: false,
      strict: "ignore",
    });
    if (katexHtmlCache.size >= MAX_KATEX_CACHE) {
      const oldestKey = katexHtmlCache.keys().next().value;
      if (oldestKey !== undefined) katexHtmlCache.delete(oldestKey);
    }
    katexHtmlCache.set(key, html);
    return html;
  } catch {
    return null;
  }
}

function restoreMath(html, tokens) {
  let out = html;
  tokens.forEach((raw, i) => {
    out = out.replace(`@@MATH_TOKEN_${i}@@`, () => {
      if (typeof window.katex?.renderToString === "function") {
        if (
          (raw.startsWith("$$") && raw.endsWith("$$") && raw.length >= 4) ||
          (raw.startsWith("\\[") && raw.endsWith("\\]") && raw.length >= 4)
        ) {
          const rendered = renderKatexCached(raw.slice(2, -2), true);
          if (rendered !== null) return rendered;
        } else if (raw.startsWith("\\(") && raw.endsWith("\\)") && raw.length >= 4) {
          const rendered = renderKatexCached(raw.slice(2, -2), false);
          if (rendered !== null) return rendered;
        } else if (raw.startsWith("$") && raw.endsWith("$") && raw.length >= 2) {
          const rendered = renderKatexCached(raw.slice(1, -1), false);
          if (rendered !== null) return rendered;
        }
      }
      hasUnrenderedMathFallback = true;
      return escapeHtml(raw);
    });
  });
  return out;
}

export function renderMarkdownHtml(markdown) {
  try {
    const { text, tokens } = protectMath(markdown);
    let html;
    if (typeof window.marked?.parse === "function") {
      html = window.marked.parse(text, { gfm: true, breaks: false });
    } else {
      html = `<p>${escapeHtml(text).replace(/\n\n+/g, "</p><p>").replace(/\n/g, "<br/>")}</p>`;
    }
    return restoreMath(html, tokens);
  } catch {
    return `<div class="block-error-fallback"><strong>Không thể định dạng khối nội dung này:</strong><p>${escapeHtml(markdown)}</p></div>`;
  }
}

function classifyHeading(text) {
  const t = String(text || "").toLowerCase();
  if (/(mẹo|lưu ý|chú ý|trực giác|công cụ vàng|ý tưởng|nhận xét|cảnh báo)/.test(t)) {
    return { kind: "tip", iconName: "lightbulb" };
  }
  if (/(ví dụ|ứng dụng|bài toán|quy trình|mẫu cài đặt|duyệt đồ thị|so sánh|tại sao)/.test(t)) {
    return { kind: "example", iconName: "terminal" };
  }
  if (/(định nghĩa|khái niệm|ký hiệu|chuỗi markov|cây tìm kiếm|binary heap|ma trận của ánh xạ)/.test(t)) {
    return { kind: "definition", iconName: "book" };
  }
  if (
    /(định lý|hệ quả|mệnh đề|tính chất|chứng minh|công thức|phương trình|đồng dạng|lũy thừa|chéo hóa|nghiệm tổng quát|phân loại|giá trị riêng|phép quay|chuyển cơ sở)/.test(
      t
    )
  ) {
    return { kind: "theorem", iconName: "sparkles" };
  }
  return { kind: "concept", iconName: "bookmark" };
}

function getLeadStrong(li) {
  // Handle both <li><strong>...</strong>...</li> and <li><p><strong>...</strong>...</p>...</li>
  const firstEl = li.firstElementChild;
  if (!firstEl) return null;
  if (firstEl.tagName === "STRONG") return firstEl;
  if (firstEl.tagName === "P" && firstEl.firstElementChild?.tagName === "STRONG") {
    return firstEl.firstElementChild;
  }
  return null;
}

function buildAlgoBlock(li) {
  const nestedList = li.querySelector(":scope > ol, :scope > ul");
  const steps = nestedList ? Array.from(nestedList.querySelectorAll(":scope > li")) : [];
  if (!steps.length) return null;

  const card = document.createElement("div");
  card.className = "study-block block-algo";

  const header = document.createElement("div");
  header.className = "study-block-header";
  header.innerHTML = `<span class="study-block-title">${icon("listOrdered")} <span>Thuật toán giải nhanh</span></span>`;
  card.appendChild(header);

  const pipeline = document.createElement("div");
  pipeline.className = "algo-pipeline";

  steps.forEach((stepLi, idx) => {
    const row = document.createElement("div");
    row.className = "algo-step";

    const num = document.createElement("span");
    num.className = "algo-step-badge";
    num.textContent = `${idx + 1}`;
    num.setAttribute("aria-label", `Bước ${idx + 1}`);

    const content = document.createElement("div");
    content.className = "algo-step-content";
    while (stepLi.firstChild) content.appendChild(stepLi.firstChild);

    row.appendChild(num);
    row.appendChild(content);
    pipeline.appendChild(row);
  });

  card.appendChild(pipeline);
  return card;
}

function renderQuickCheckMarkup(qc) {
  if (!qc) return "";
  if (qc.type === "mcq") {
    return `
      <div class="qc-label">Kiểm tra nhanh đáp án của bạn: <span class="qc-prompt">${escapeHtml(qc.prompt || "")}</span></div>
      <div class="qc-mcq-row">
        ${(qc.options || [])
          .map(
            (opt) =>
              `<button type="button" class="qc-mcq-btn" data-qc-opt="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`
          )
          .join("")}
      </div>
      <div class="qc-feedback" aria-live="polite"></div>
    `;
  }
  return `
    <div class="qc-label">Kiểm tra nhanh đáp án của bạn: <span class="qc-prompt">${escapeHtml(qc.prompt || "")}</span></div>
    <div class="qc-input-row">
      <input type="text" class="qc-input" placeholder="${escapeHtml(qc.placeholder || "Nhập đáp án ngắn...")}" autocomplete="off" />
      <button type="button" class="btn btn-secondary btn-xs qc-check-btn">Kiểm tra</button>
    </div>
    <div class="qc-feedback" aria-live="polite"></div>
  `;
}

function buildExampleBlock(li, leadStrong, topicTitle = "") {
  const rawLabel = leadStrong?.textContent || "";
  const badgeMatch = rawLabel.match(/\[([^\]]+)\]/);
  const diffLabel = badgeMatch ? badgeMatch[1].trim() : "Mức 1: Vận dụng cơ bản";
  const levelClass = /mức\s*3/i.test(diffLabel)
    ? "diff-l3"
    : /mức\s*2/i.test(diffLabel)
    ? "diff-l2"
    : "diff-l1";

  // Remove the lead <strong> label itself so the prompt reads cleanly inside the Example Callout
  if (leadStrong) {
    const parent = leadStrong.parentElement;
    leadStrong.remove();
    if (parent && parent.tagName === "P" && !parent.textContent.trim() && !parent.children.length) {
      parent.remove();
    }
  }

  const nestedSolution = li.querySelector(":scope > ul, :scope > ol");
  const promptEl = document.createElement("div");
  promptEl.className = "example-prompt";

  Array.from(li.childNodes).forEach((node) => {
    if (node !== nestedSolution) {
      if (node.nodeType === 3) {
        const trimmed = node.textContent.replace(/^\s+/, "");
        if (trimmed) promptEl.appendChild(document.createTextNode(trimmed));
      } else {
        promptEl.appendChild(node);
      }
    }
  });

  const generatorKey = matchExampleGenerator(topicTitle, getCleanPlainText(promptEl));
  const hintMd = getHintForExample(generatorKey, topicTitle);
  const initialQc = getInitialQuickCheck(generatorKey);

  const card = document.createElement("div");
  card.className = "study-block block-example";
  if (generatorKey) {
    card.dataset.generatorKey = generatorKey;
    card.dataset.variantCount = "1";
  }
  if (initialQc) {
    card.dataset.quickCheck = JSON.stringify(initialQc);
  }

  const header = document.createElement("div");
  header.className = "study-block-header";
  header.innerHTML = `
    <span class="study-block-title">${icon("terminal")} <span>Ví dụ đặc trưng</span></span>
    <div class="example-header-right">
      <span class="diff-badge ${levelClass}">${escapeHtml(diffLabel)}</span>
      ${
        generatorKey
          ? `<button type="button" class="btn-regen-example" title="Sinh bài toán cùng dạng với số liệu mới">
               <span class="regen-icon">${icon("refresh")}</span> <span>Đổi số</span>
             </button>`
          : ""
      }
    </div>
  `;
  card.appendChild(header);
  card.appendChild(promptEl);

  // Quick Answer Check box (right above Hint & Solution buttons)
  const qcWrap = document.createElement("div");
  qcWrap.className = `example-quickcheck${initialQc ? "" : " hidden"}`;
  if (initialQc) {
    qcWrap.innerHTML = renderQuickCheckMarkup(initialQc);
  }
  card.appendChild(qcWrap);

  // Progressive Disclosure Controls (Hint + Detailed Solution — both hidden by default!)
  const actions = document.createElement("div");
  actions.className = "example-actions";
  actions.innerHTML = `
    <button type="button" class="btn-example-action btn-example-hint" aria-expanded="false">
      ${icon("lightbulb")} <span>Gợi ý</span>
    </button>
    ${
      nestedSolution
        ? `<button type="button" class="btn-example-action btn-example-sol" aria-expanded="false">
             ${icon("fileText")} <span>Lời giải</span>
           </button>`
        : ""
    }
  `;
  card.appendChild(actions);

  // Collapsible 1-line Hint Drawer (hidden by default)
  const hintCollapse = document.createElement("div");
  hintCollapse.className = "example-hint-collapse";
  hintCollapse.innerHTML = `
    <div class="example-hint-inner">
      <div class="example-hint-box">
        <span class="example-hint-label">Gợi ý hướng đi:</span>
        <span class="example-hint-text">${renderMarkdownHtml(hintMd).replace(/^<p>|<\/p>\s*$/g, "")}</span>
      </div>
    </div>
  `;
  card.appendChild(hintCollapse);

  // Collapsible Detailed Solution Drawer (hidden by default; animated smoothly on toggle)
  if (nestedSolution) {
    const solWrap = document.createElement("div");
    solWrap.className = "example-solution-wrap";

    const solCollapse = document.createElement("div");
    solCollapse.className = "example-solution-collapse";
    const solInner = document.createElement("div");
    solInner.className = "example-solution-inner";
    const solBody = document.createElement("div");
    solBody.className = "example-solution";

    const solLabel = document.createElement("div");
    solLabel.className = "example-solution-label";
    solLabel.textContent = "Lời giải chi tiết";
    solBody.appendChild(solLabel);

    const solContent = document.createElement("div");
    solContent.className = "example-solution-content";
    solContent.appendChild(nestedSolution);
    solBody.appendChild(solContent);

    solInner.appendChild(solBody);
    solCollapse.appendChild(solInner);
    solWrap.appendChild(solCollapse);

    const cramHint = document.createElement("div");
    cramHint.className = "cram-hidden-note";
    cramHint.textContent = "Đã ẩn lời giải chi tiết trong chế độ Learn Only";
    solWrap.appendChild(cramHint);

    card.appendChild(solWrap);
  }

  return card;
}

function buildWarningBlock(li, leadStrong, trapMeta) {
  const pinnedMap = loadPinnedTraps();
  const isPinned = Boolean(pinnedMap[trapMeta.key]);

  const card = document.createElement("div");
  card.className = "study-block block-warning";

  const header = document.createElement("div");
  header.className = "study-block-header";
  header.innerHTML = `
    <span class="study-block-title">${icon("alertTriangle")} <span>Bẫy hay gặp</span></span>
    <button type="button" class="btn-pin-trap ${isPinned ? "is-pinned" : ""}"
            data-trap-key="${escapeHtml(trapMeta.key)}"
            data-trap-title="${escapeHtml(trapMeta.title)}"
            data-sec-id="${escapeHtml(trapMeta.sectionId || "")}"
            aria-pressed="${isPinned}">
      ${icon(isPinned ? "check" : "pin")}
      <span>${isPinned ? "Đã ghim vào Sổ lỗi sai" : "+ Ghim vào Sổ lỗi sai"}</span>
    </button>
  `;
  card.appendChild(header);

  if (leadStrong) {
    const parent = leadStrong.parentElement;
    leadStrong.remove();
    if (parent && parent.tagName === "P" && !parent.textContent.trim() && !parent.children.length) {
      parent.remove();
    }
  }

  const body = document.createElement("div");
  body.className = "warning-body";
  const nestedUl = li.querySelector(":scope > ul, :scope > ol");
  if (nestedUl) {
    body.appendChild(nestedUl);
  } else {
    const p = document.createElement("p");
    Array.from(li.childNodes).forEach((n) => {
      if (n.nodeType === 3) {
        const t = n.textContent.replace(/^\s+/, "");
        if (t) p.appendChild(document.createTextNode(t));
      } else {
        p.appendChild(n);
      }
    });
    if (p.childNodes.length) body.appendChild(p);
  }

  card.appendChild(body);
  card.dataset.rawTrapText = getCleanPlainText(body);
  return card;
}

function transformAcademicBlocks(container) {
  const courseId = container.dataset.courseId || "";
  const lessonId = container.dataset.lessonId || "";

  container.querySelectorAll(".content-block .md-body").forEach((mdEl, blkIdx) => {
    if (mdEl.dataset.calloutsDone === "1") return;
    try {
    const secCard = mdEl.closest(".section-card");
    const secId = secCard?.dataset.secId || `sec-${blkIdx}`;
    let feynmanMap = {};
    try {
      feynmanMap = secCard?.dataset.feynmanMap ? JSON.parse(secCard.dataset.feynmanMap) : {};
    } catch {
      feynmanMap = {};
    }
    const secFeynmanSingle = secCard?.dataset.feynmanSingle || "";
    const pickFeynman = (topicKey) =>
      (topicKey && feynmanMap[topicKey]) || feynmanMap.default || secFeynmanSingle || "";

    const children = Array.from(mdEl.childNodes);
    const hasH3 = children.some((n) => n.nodeType === 1 && n.tagName === "H3");
    if (!hasH3) {
      const contentBlk = mdEl.closest(".content-block");
      const bType = contentBlk?.dataset.blockType || "";
      const bTitle = contentBlk?.dataset.blockTitle || "";
      if (bType === "definition" || bType === "theorem") {
        const coreCard = document.createElement("div");
        coreCard.className = `study-block block-core callout-${bType}`;
        const fText =
          pickFeynman(bTitle) ||
          resolveFeynmanIntuition({
            sec: { title: bTitle, feynmanIntuitions: feynmanMap, feynmanIntuition: secFeynmanSingle },
            topicTitle: bTitle,
            blockMarkdown: getCleanPlainText(mdEl),
          });
        if (fText) coreCard.dataset.feynman = fText;
        if (bTitle) coreCard.dataset.topicTitle = bTitle;

        const coreHeader = document.createElement("div");
        coreHeader.className = "study-block-header";
        coreHeader.innerHTML = `
          <div class="callout-header-left">
            <span class="callout-icon-badge">${icon(bType === "theorem" ? "sparkles" : "book")}</span>
            <h3 class="callout-title">${escapeHtml(bTitle || "Kiến thức cốt lõi")}</h3>
          </div>
        `;
        const coreBody = document.createElement("div");
        coreBody.className = "callout-body";
        while (mdEl.firstChild) coreBody.appendChild(mdEl.firstChild);

        coreCard.appendChild(coreHeader);
        coreCard.appendChild(coreBody);
        mdEl.appendChild(coreCard);
      } else if (bType === "algorithm") {
        const card = document.createElement("div");
        card.className = "study-block block-algo";
        const ol = mdEl.querySelector("ol, ul");
        card.innerHTML = `<div class="study-block-header"><span class="study-block-title">${icon("listOrdered")} <span>${escapeHtml(bTitle || "Thuật toán giải nhanh")}</span></span></div>`;
        if (ol) {
          const pipe = document.createElement("div");
          pipe.className = "algo-pipeline";
          Array.from(ol.querySelectorAll(":scope > li")).forEach((li, i) => {
            const row = document.createElement("div");
            row.className = "algo-step";
            row.innerHTML = `<span class="algo-step-badge">${i + 1}</span>`;
            const c = document.createElement("div");
            c.className = "algo-step-content";
            while (li.firstChild) c.appendChild(li.firstChild);
            row.appendChild(c);
            pipe.appendChild(row);
          });
          card.appendChild(pipe);
        } else {
          const body = document.createElement("div");
          body.className = "callout-body";
          while (mdEl.firstChild) body.appendChild(mdEl.firstChild);
          card.appendChild(body);
        }
        mdEl.innerHTML = "";
        mdEl.appendChild(card);
      } else if (bType === "example") {
        const card = document.createElement("div");
        card.className = "study-block block-example";
        const rawTxt = getCleanPlainText(mdEl);
        const mLevel = /vận dụng|biện luận|nâng cao|chứng minh/i.test(rawTxt) ? "Mức 2: Vận dụng" : "Mức 1: Cơ bản";
        card.innerHTML = `<div class="study-block-header"><span class="study-block-title">${icon("terminal")} <span>${escapeHtml(bTitle || "Ví dụ đặc trưng")}</span></span><div class="example-header-right"><span class="diff-badge ${mLevel.includes("2") ? "diff-l2" : "diff-l1"}">${mLevel}</span></div></div>`;
        const pEls = Array.from(mdEl.childNodes);
        const solIdx = pEls.findIndex((n) => n.textContent && /Lời giải chi tiết/i.test(n.textContent));
        const hintIdx = pEls.findIndex((n) => n.textContent && /Gợi ý hướng đi/i.test(n.textContent));

        const promptEl = document.createElement("div");
        promptEl.className = "example-prompt";
        const cut = hintIdx >= 0 ? hintIdx : solIdx >= 0 ? solIdx : pEls.length;
        pEls.slice(0, cut).forEach((n) => promptEl.appendChild(n));
        card.appendChild(promptEl);

        const qcWrap = document.createElement("div");
        qcWrap.className = "example-quickcheck hidden";
        card.appendChild(qcWrap);

        const actions = document.createElement("div");
        actions.className = "example-actions";
        actions.innerHTML = `<button type="button" class="btn-example-action btn-example-hint" aria-expanded="false">${icon("lightbulb")} <span>Gợi ý</span></button><button type="button" class="btn-example-action btn-example-sol" aria-expanded="false">${icon("fileText")} <span>Lời giải</span></button>`;
        card.appendChild(actions);

        const hintCollapse = document.createElement("div");
        hintCollapse.className = "example-hint-collapse";
        const hInner = document.createElement("div");
        hInner.className = "example-hint-inner";
        const hBox = document.createElement("div");
        hBox.className = "example-hint-box";
        hBox.innerHTML = `<span class="example-hint-label">Gợi ý hướng đi:</span> <span class="example-hint-text"></span>`;
        const hSpan = hBox.querySelector(".example-hint-text");
        if (hintIdx >= 0) {
          const endHint = solIdx > hintIdx ? solIdx : pEls.length;
          pEls.slice(hintIdx, endHint).forEach((n) => hSpan.appendChild(n));
        } else {
          hSpan.textContent = "Đọc kỹ giả thiết ở Khối 1 và áp dụng lần lượt các bước trong Khối 2.";
        }
        hInner.appendChild(hBox);
        hintCollapse.appendChild(hInner);
        card.appendChild(hintCollapse);

        const solWrap = document.createElement("div");
        solWrap.className = "example-solution-wrap";
        const solCollapse = document.createElement("div");
        solCollapse.className = "example-solution-collapse";
        const solInner = document.createElement("div");
        solInner.className = "example-solution-inner";
        const solBody = document.createElement("div");
        solBody.className = "example-solution";
        solBody.innerHTML = `<div class="example-solution-label">Lời giải chi tiết</div>`;
        const solContent = document.createElement("div");
        solContent.className = "example-solution-content";
        if (solIdx >= 0) {
          pEls.slice(solIdx).forEach((n) => solContent.appendChild(n));
        }
        solBody.appendChild(solContent);
        solInner.appendChild(solBody);
        solCollapse.appendChild(solInner);
        solWrap.appendChild(solCollapse);
        const cramNote = document.createElement("div");
        cramNote.className = "cram-hidden-note";
        cramNote.textContent = "Đã ẩn lời giải chi tiết trong chế độ Trước giờ G";
        solWrap.appendChild(cramNote);
        card.appendChild(solWrap);

        mdEl.innerHTML = "";
        mdEl.appendChild(card);
      } else if (bType === "pitfall") {
        const trapKey = `${courseId}::${lessonId}::${secId}::pit-${blkIdx}`;
        const pinnedMap = loadPinnedTraps();
        const isPinned = Boolean(pinnedMap[trapKey]);
        const card = document.createElement("div");
        card.className = "study-block block-warning";
        card.innerHTML = `<div class="study-block-header"><span class="study-block-title">${icon("alertTriangle")} <span>${escapeHtml(bTitle || "Bẫy hay gặp")}</span></span><button type="button" class="btn-pin-trap ${isPinned ? "is-pinned" : ""}" data-trap-key="${escapeHtml(trapKey)}" data-trap-title="${escapeHtml(bTitle || "Bẫy hay gặp")}" data-sec-id="${escapeHtml(secId)}" aria-pressed="${isPinned}">${icon(isPinned ? "check" : "pin")} <span>${isPinned ? "Đã ghim vào Sổ lỗi sai" : "+ Ghim vào Sổ lỗi sai"}</span></button></div>`;
        const body = document.createElement("div");
        body.className = "warning-body";
        while (mdEl.firstChild) body.appendChild(mdEl.firstChild);
        card.appendChild(body);
        card.dataset.rawTrapText = getCleanPlainText(body);
        mdEl.appendChild(card);
      }
      mdEl.dataset.calloutsDone = "1";
      return;
    }

    const frag = document.createDocumentFragment();
    let idx = 0;
    let topicCounter = 0;

    while (idx < children.length && !(children[idx].nodeType === 1 && children[idx].tagName === "H3")) {
      frag.appendChild(children[idx]);
      idx += 1;
    }

    while (idx < children.length) {
      const h3 = children[idx];
      idx += 1;
      topicCounter += 1;
      const topicTitleText = (h3.textContent || "").trim();
      const meta = classifyHeading(topicTitleText);

      const topicNodes = [];
      while (idx < children.length && !(children[idx].nodeType === 1 && children[idx].tagName === "H3")) {
        topicNodes.push(children[idx]);
        idx += 1;
      }

      // Extract structured Block 2 (Algo), Block 3 (Example), Block 4 (Warning) out of top-level ULs
      const algoCards = [];
      const exampleCards = [];
      const warningCards = [];
      const coreNodes = [];

      topicNodes.forEach((node) => {
        if (node.nodeType === 1 && node.tagName === "UL") {
          const remainingLis = [];
          Array.from(node.querySelectorAll(":scope > li")).forEach((li, liIdx) => {
            const lead = getLeadStrong(li);
            const leadTxt = (lead?.textContent || "").trim().toLowerCase();

            if (/^(thuật toán giải nhanh|quy trình)/.test(leadTxt) && li.querySelector(":scope > ol, :scope > ul")) {
              const built = buildAlgoBlock(li);
              if (built) {
                algoCards.push(built);
                return;
              }
            }
            if (/^ví dụ/.test(leadTxt)) {
              exampleCards.push(buildExampleBlock(li, lead, topicTitleText));
              return;
            }
            if (/^(bẫy hay gặp|lưu ý tránh nhầm|chú ý quan trọng)/.test(leadTxt)) {
              const trapKey = `${courseId}::${lessonId}::${secId}::t${topicCounter}-w${liIdx}`;
              warningCards.push(
                buildWarningBlock(li, lead, {
                  key: trapKey,
                  title: `Bẫy hay gặp — ${topicTitleText}`,
                  sectionId: secId,
                })
              );
              return;
            }
            remainingLis.push(li);
          });

          if (remainingLis.length) {
            const cleanUl = document.createElement("ul");
            remainingLis.forEach((li) => cleanUl.appendChild(li));
            coreNodes.push(cleanUl);
          }
        } else {
          coreNodes.push(node);
        }
      });

      const group = document.createElement("div");
      group.className = "topic-group";

      // Block 1: Cốt lõi & Công thức
      const coreCard = document.createElement("div");
      coreCard.className = `study-block block-core callout-${meta.kind}`;
      const fText =
        pickFeynman(topicTitleText) ||
        resolveFeynmanIntuition({
          sec: { title: topicTitleText, feynmanIntuitions: feynmanMap, feynmanIntuition: secFeynmanSingle },
          topicTitle: topicTitleText,
          blockMarkdown: topicNodes.map((n) => (n.nodeType === 1 ? getCleanPlainText(n) : n.textContent || "")).join(" "),
        });
      if (fText) coreCard.dataset.feynman = fText;
      if (topicTitleText) coreCard.dataset.topicTitle = topicTitleText;

      const coreHeader = document.createElement("div");
      coreHeader.className = "study-block-header";

      const titleWrap = document.createElement("div");
      titleWrap.className = "callout-header-left";

      const badge = document.createElement("span");
      badge.className = "callout-icon-badge";
      badge.innerHTML = icon(meta.iconName);

      const title = document.createElement("h3");
      title.className = "callout-title";
      while (h3.firstChild) title.appendChild(h3.firstChild);

      titleWrap.appendChild(badge);
      titleWrap.appendChild(title);

      coreHeader.appendChild(titleWrap);
      coreCard.appendChild(coreHeader);

      const coreBody = document.createElement("div");
      coreBody.className = "callout-body";
      coreNodes.forEach((n) => coreBody.appendChild(n));
      coreCard.appendChild(coreBody);

      group.appendChild(coreCard);
      algoCards.forEach((c) => group.appendChild(c));
      exampleCards.forEach((c) => group.appendChild(c));
      warningCards.forEach((c) => group.appendChild(c));

      frag.appendChild(group);
    }

    mdEl.innerHTML = "";
    mdEl.appendChild(frag);
    mdEl.dataset.calloutsDone = "1";
    } catch {
      const rawText = getCleanPlainText(mdEl);
      mdEl.innerHTML = `<div class="block-error-fallback"><strong>Không thể hiển thị khối bài học này (đã giữ văn bản gốc):</strong><p>${escapeHtml(rawText)}</p></div>`;
      mdEl.dataset.calloutsDone = "1";
    }
  });

  // Bind Active Recall Progressive Disclosure & Infinite Practice buttons on Example Callouts
  container.querySelectorAll(".block-example").forEach((card) => {
    if (card.dataset.exampleBound === "1") return;
    card.dataset.exampleBound = "1";

    const hintBtn = card.querySelector(".btn-example-hint");
    const solBtn = card.querySelector(".btn-example-sol");
    const regenBtn = card.querySelector(".btn-regen-example");

    const setHintOpen = (open) => {
      card.classList.toggle("is-hint-open", open);
      if (hintBtn) {
        hintBtn.setAttribute("aria-expanded", String(open));
        hintBtn.innerHTML = `${icon("lightbulb")} <span>${open ? "Ẩn gợi ý" : "Gợi ý"}</span>`;
      }
      resizeSmoothScroll();
    };

    const setSolOpen = (open) => {
      card.classList.toggle("is-sol-open", open);
      if (solBtn) {
        solBtn.setAttribute("aria-expanded", String(open));
        solBtn.innerHTML = `${icon("fileText")} <span>${open ? "Ẩn lời giải" : "Lời giải"}</span>`;
      }
      if (open) {
        requestAnimationFrame(() => fitKatexBoxesIn(card));
        setTimeout(() => fitKatexBoxesIn(card), 260);
      }
      resizeSmoothScroll();
    };

    hintBtn?.addEventListener("click", () => {
      setHintOpen(!card.classList.contains("is-hint-open"));
    });

    solBtn?.addEventListener("click", () => {
      setSolOpen(!card.classList.contains("is-sol-open"));
    });

    const bindQuickCheck = () => {
      const qcWrap = card.querySelector(".example-quickcheck");
      if (!qcWrap || !card.dataset.quickCheck) return;
      let spec = null;
      try {
        spec = JSON.parse(card.dataset.quickCheck);
      } catch {
        return;
      }
      const feedbackEl = qcWrap.querySelector(".qc-feedback");
      const showFeedback = (ok, empty = false) => {
        if (!feedbackEl) return;
        feedbackEl.classList.remove("is-ok", "is-err");
        if (empty) {
          feedbackEl.textContent = "Hãy nhập đáp án trước khi kiểm tra.";
          feedbackEl.classList.add("is-err");
          return;
        }
        if (ok) {
          feedbackEl.textContent = `✅ Chính xác! ${spec.answerDisplay ? `(${spec.answerDisplay})` : ""}`;
          feedbackEl.classList.add("is-ok");
        } else {
          feedbackEl.textContent = "❌ Chưa khớp — thử nháp lại hoặc bấm 💡 Xem gợi ý hướng đi bên dưới.";
          feedbackEl.classList.add("is-err");
        }
      };

      const checkInput = () => {
        const inp = qcWrap.querySelector(".qc-input");
        const res = evaluateQuickAnswer(spec, inp?.value || "");
        showFeedback(res.ok, res.empty);
      };

      qcWrap.querySelector(".qc-check-btn")?.addEventListener("click", checkInput);
      qcWrap.querySelector(".qc-input")?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          checkInput();
        }
      });
      qcWrap.querySelectorAll(".qc-mcq-btn").forEach((mbtn) => {
        mbtn.addEventListener("click", () => {
          const val = mbtn.dataset.qcOpt || "";
          const res = evaluateQuickAnswer(spec, val);
          qcWrap.querySelectorAll(".qc-mcq-btn").forEach((b) => {
            b.classList.remove("is-picked-ok", "is-picked-err");
          });
          mbtn.classList.add(res.ok ? "is-picked-ok" : "is-picked-err");
          showFeedback(res.ok);
        });
      });
    };
    bindQuickCheck();

    enhanceScrubbableExample(card, {
      renderMarkdownHtml,
      enhanceKatexBoxes,
      renderQuickCheckMarkup,
      bindQuickCheck,
    });

    regenBtn?.addEventListener("click", () => {
      delete card.dataset.scrubBound;
      card.querySelector(".scrub-helper-hint")?.remove();
      const genKey = card.dataset.generatorKey;
      if (!genKey) return;
      const variant = generateExampleVariant(genKey, card.dataset.lastPromptMd || "");
      if (!variant) return;

      card.dataset.lastPromptMd = variant.promptMd;
      const nextCount = (Number(card.dataset.variantCount) || 1) + 1;
      card.dataset.variantCount = String(nextCount);

      const promptEl = card.querySelector(".example-prompt");
      const hintTextEl = card.querySelector(".example-hint-text");
      const solContentEl = card.querySelector(".example-solution-content");
      const qcWrap = card.querySelector(".example-quickcheck");

      if (promptEl) {
        promptEl.innerHTML = renderMarkdownHtml(variant.promptMd);
      }
      if (hintTextEl) {
        hintTextEl.innerHTML = renderMarkdownHtml(variant.hintMd).replace(/^<p>|<\/p>\s*$/g, "");
      }
      if (solContentEl) {
        const listMd = (variant.solutionStepsMd || []).map((s) => `- ${s}`).join("\n");
        solContentEl.innerHTML = renderMarkdownHtml(listMd);
      }
      if (qcWrap) {
        if (variant.quickCheck) {
          card.dataset.quickCheck = JSON.stringify(variant.quickCheck);
          qcWrap.innerHTML = renderQuickCheckMarkup(variant.quickCheck);
          qcWrap.classList.remove("hidden");
          bindQuickCheck();
        } else {
          delete card.dataset.quickCheck;
          qcWrap.innerHTML = "";
          qcWrap.classList.add("hidden");
        }
      }

      // Reset Progressive Disclosure so student solves the new numbers fresh
      setHintOpen(false);
      setSolOpen(false);

      // Re-render KaTeX inside the regenerated Example Card
      if (typeof window.renderMathInElement === "function" && card.textContent?.includes("$")) {
        try {
          window.renderMathInElement(card, {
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
      enhanceKatexBoxes(card);

      // Visual refresh pulse + spin feedback
      card.classList.remove("example-refreshed");
      void card.offsetWidth;
      card.classList.add("example-refreshed");
      setTimeout(() => card.classList.remove("example-refreshed"), 420);

      const regenIcon = regenBtn.querySelector(".regen-icon");
      if (regenIcon) {
        regenIcon.classList.remove("spinning");
        void regenIcon.offsetWidth;
        regenIcon.classList.add("spinning");
        setTimeout(() => regenIcon.classList.remove("spinning"), 450);
      }
    });
  });

  // Bind "+ Ghim vào Sổ lỗi sai" buttons
  container.querySelectorAll(".btn-pin-trap").forEach((btn) => {
    if (btn.dataset.pinBound === "1") return;
    btn.dataset.pinBound = "1";
    btn.addEventListener("click", () => {
      const key = btn.dataset.trapKey || "";
      const title = btn.dataset.trapTitle || "Bẫy hay gặp";
      const sectionId = btn.dataset.secId || "";
      const card = btn.closest(".block-warning");
      const bodyText = card?.dataset.rawTrapText || card?.querySelector(".warning-body")?.textContent?.trim() || "";

      const pinnedMap = loadPinnedTraps();
      const nextPinned = !pinnedMap[key];
      if (nextPinned) {
        pinnedMap[key] = {
          key,
          title,
          body: bodyText,
          courseId,
          lessonId,
          sectionId,
          pinnedAt: new Date().toISOString(),
        };
      } else {
        delete pinnedMap[key];
      }
      savePinnedTraps(pinnedMap);

      btn.classList.toggle("is-pinned", nextPinned);
      btn.setAttribute("aria-pressed", String(nextPinned));
      btn.innerHTML = `${icon(nextPinned ? "check" : "pin")} <span>${
        nextPinned ? "Đã ghim vào Sổ lỗi sai" : "+ Ghim vào Sổ lỗi sai"
      }</span>`;

      window.dispatchEvent(
        new CustomEvent("uet:pintrap", {
          detail: { key, title, body: bodyText, sectionId, pinned: nextPinned },
        })
      );
    });
  });
}

export function enhanceAcademicDom(container) {
  if (!container) return;

  // Structure lesson topics into 4 blocks (Core, Algo, Example Callout, Warning Callout)
  transformAcademicBlocks(container);

  // Upgrade markdown <details> proof blocks into smooth physics accordions
  upgradeSmoothAccordions(container);

  // KaTeX math rendering — skip full-DOM scan unless restoreMath() fell back to raw text
  if (hasUnrenderedMathFallback && typeof window.renderMathInElement === "function") {
    try {
      window.renderMathInElement(container, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
        ],
        throwOnError: false,
      });
      hasUnrenderedMathFallback = false;
    } catch {
      // Fallback: leave math text visible
    }
  }

  // Wrap display formulas in framed KaTeX box with hover Copy LaTeX button
  enhanceKatexBoxes(container);

  // Add Formula Cloze/Blur mode ("👁️ Che công thức") on Core Formula cards
  initFormulaClozeControls(container);

  // Highlight.js + copy buttons on code blocks
  container.querySelectorAll("pre code").forEach((codeEl) => {
    if (window.hljs && typeof window.hljs.highlightElement === "function") {
      try {
        window.hljs.highlightElement(codeEl);
      } catch {
        // ignore highlighting errors
      }
    }
    const pre = codeEl.parentElement;
    if (pre && !pre.querySelector(".copy-code-btn")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-code-btn";
      btn.textContent = "Copy";
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(codeEl.textContent || "");
          btn.textContent = "Đã copy!";
          setTimeout(() => (btn.textContent = "Copy"), 1400);
        } catch {
          btn.textContent = "Lỗi copy";
        }
      });
      pre.appendChild(btn);
    }
  });

  // Image lightbox bindings
  container.querySelectorAll("img.study-image").forEach((img) => {
    if (img.dataset.boundLightbox) return;
    img.dataset.boundLightbox = "1";
    img.addEventListener("click", () => openLightbox(img.src, img.dataset.caption || img.alt || ""));
  });

  // Scroll-triggered SVG stroke-dashoffset draw animations
  initSvgDrawAnimations(container);

  // Interactive SVG controls (schema-driven states, ℝ² eigen slider, and draggable dot-product)
  initSchemaInteractiveDiagrams(container);
  initInteractiveEigenDiagrams(container);
  initDotProductDiagrams(container);
}

function initSchemaInteractiveDiagrams(container) {
  container.querySelectorAll('.svg-subcard[data-interactive="schema-states"]').forEach((card) => {
    if (card.dataset.schemaBound === "1") return;
    card.dataset.schemaBound = "1";

    let spec = null;
    try {
      spec = JSON.parse(card.dataset.schemaSpec || "null");
    } catch {
      spec = null;
    }
    if (!spec || !Array.isArray(spec.states) || !spec.states.length) return;

    const slider = card.querySelector(".schema-state-slider");
    const valEl = card.querySelector(".schema-state-val");
    const capEl = card.querySelector(".schema-state-caption");
    const badgeEl = card.querySelector(".svg-subcard-badge");
    const canvasEl = card.querySelector(".svg-canvas");
    const btns = Array.from(card.querySelectorAll(".schema-state-btn"));
    let applyStateRef = () => {};

    const labToolbar = mountMathLabToolbar(card, {
      badgeText: `${spec.label} ${spec.states[spec.defaultIndex]?.value ?? ""}`,
      resetLabel: "↺ Reset",
      onReset: () => applyStateRef(spec.defaultIndex ?? 0),
    });

    const applyState = (rawIdx) => {
      const idx = Math.max(0, Math.min(spec.states.length - 1, Number(rawIdx) || 0));
      const st = spec.states[idx];
      if (!st) return;
      if (canvasEl && canvasEl.innerHTML !== st.svg) {
        canvasEl.innerHTML = st.svg;
        initSvgDrawAnimations(canvasEl);
      }
      if (valEl) valEl.textContent = String(st.value ?? st.label);
      if (badgeEl && st.badge) badgeEl.textContent = st.badge;
      labToolbar.setBadge(`${spec.label} ${st.value ?? st.label}`, idx !== (spec.defaultIndex ?? 0));
      if (capEl) {
        capEl.textContent = st.caption || "";
        capEl.classList.toggle("hidden", !st.caption);
      }
      if (slider && Number(slider.value) !== idx) slider.value = String(idx);
      btns.forEach((b) => b.classList.toggle("is-active", Number(b.dataset.stateIdx) === idx));
    };
    applyStateRef = applyState;

    slider?.addEventListener("input", () => applyState(slider.value));
    slider?.addEventListener("change", () => applyState(slider.value));
    btns.forEach((btn) => {
      btn.addEventListener("click", () => applyState(btn.dataset.stateIdx));
    });
  });
}

let katexResizeBound = false;
let katexResizeTimer = null;

export function fitKatexBoxesIn(rootEl) {
  if (!rootEl) return;
  const boxes = rootEl.querySelectorAll(".katex-box");
  if (!boxes.length) return;
  boxes.forEach((box) => {
    const disp = box.querySelector(":scope > .katex-display");
    const katexEl = disp?.querySelector(":scope > .katex");
    if (!disp || !katexEl) return;
    if (box.clientWidth < 60) return;

    // Reset before measuring natural width
    katexEl.style.fontSize = "";
    disp.style.textAlign = "";
    box.classList.remove("is-overflow-scroll");

    const cs = window.getComputedStyle(box);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const avail = Math.max(40, box.clientWidth - padX - 4);
    const natural = katexEl.scrollWidth;

    if (natural > avail + 1) {
      const scale = Math.max(0.72, (avail - 2) / natural);
      katexEl.style.fontSize = `${(scale * 100).toFixed(1)}%`;
      if (katexEl.scrollWidth > avail + 1) {
        disp.style.textAlign = "left";
        box.classList.add("is-overflow-scroll");
      }
    }
  });
}

export function enhanceKatexBoxes(container) {
  container.querySelectorAll(".katex-display").forEach((disp) => {
    if (disp.parentElement?.classList.contains("katex-box")) return;
    const rawLatex = disp.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() || "";
    const box = document.createElement("div");
    box.className = "katex-box";
    box.setAttribute("data-lenis-prevent", "true");
    disp.parentNode?.insertBefore(box, disp);
    box.appendChild(disp);

    if (rawLatex) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "copy-latex-btn";
      btn.title = "Sao chép mã LaTeX";
      btn.innerHTML = `${icon("copy")} <span>Copy LaTeX</span>`;
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(rawLatex);
          btn.classList.add("copied");
          btn.innerHTML = `${icon("check")} <span>Đã copy</span>`;
          setTimeout(() => {
            btn.classList.remove("copied");
            btn.innerHTML = `${icon("copy")} <span>Copy LaTeX</span>`;
          }, 1500);
        } catch {
          btn.innerHTML = `${icon("alertCircle")} <span>Lỗi copy</span>`;
          setTimeout(() => {
            btn.innerHTML = `${icon("copy")} <span>Copy LaTeX</span>`;
          }, 1500);
        }
      });
      box.appendChild(btn);
    }
  });

  requestAnimationFrame(() => fitKatexBoxesIn(container));
  if (!katexResizeBound) {
    katexResizeBound = true;
    window.addEventListener("resize", () => {
      clearTimeout(katexResizeTimer);
      katexResizeTimer = setTimeout(() => {
        fitKatexBoxesIn(document.getElementById("app") || document.body);
      }, 120);
    });
  }
}

export function applyClozeToAllBlocks(container, enabled) {
  if (!container) return;
  container.querySelectorAll(".block-core").forEach((coreCard) => {
    const btn = coreCard.querySelector(".btn-formula-cloze");
    if (!btn) return;
    coreCard.classList.toggle("formula-cloze-on", enabled);
    btn.classList.toggle("is-active", enabled);
    btn.setAttribute("aria-pressed", String(enabled));
    btn.innerHTML = enabled ? `${icon("eye")} <span>Hiện công thức</span>` : `${icon("eyeOff")} <span>Che công thức</span>`;
    if (!enabled) {
      coreCard.querySelectorAll(".katex-box").forEach((b) => b.classList.remove("cloze-revealed"));
    }
  });
}

function initFormulaClozeControls(container) {
  const defaultCloze = getDefaultCloze();
  container.querySelectorAll(".block-core").forEach((coreCard) => {
    if (coreCard.dataset.clozeBound === "1") return;
    const formulaBoxes = coreCard.querySelectorAll(".katex-box");
    const feynmanMd = (coreCard.dataset.feynman || "").trim();
    if (!formulaBoxes.length && !feynmanMd) return;
    coreCard.dataset.clozeBound = "1";

    const header = coreCard.querySelector(":scope > .study-block-header");
    if (!header) return;

    const rightGroup = document.createElement("div");
    rightGroup.className = "core-header-right";
    const oldTag = header.querySelector(".study-block-tag");
    if (oldTag) rightGroup.appendChild(oldTag);

    if (feynmanMd) {
      const feynmanBtn = document.createElement("button");
      feynmanBtn.type = "button";
      feynmanBtn.className = "btn-feynman-toggle";
      feynmanBtn.setAttribute("aria-expanded", "false");
      feynmanBtn.title = "Giải thích bằng trực giác hình học & ứng dụng Khoa học Máy tính";
      feynmanBtn.innerHTML = `${icon("lightbulb")} <span>Trực quan</span>`;
      rightGroup.appendChild(feynmanBtn);

      const drawer = document.createElement("div");
      drawer.className = "feynman-collapse";
      drawer.innerHTML = `
        <div class="feynman-inner">
          <div class="feynman-box">
            <div class="feynman-badge">${icon("sparkles")} <span>Trực giác hình học &amp; Góc nhìn Khoa học Máy tính</span></div>
            <div class="feynman-text">${renderMarkdownHtml(feynmanMd)}</div>
          </div>
        </div>
      `;
      coreCard.appendChild(drawer);

      if (typeof window.renderMathInElement === "function" && drawer.textContent?.includes("$")) {
        try {
          window.renderMathInElement(drawer, {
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

      feynmanBtn.addEventListener("click", () => {
        const open = coreCard.classList.toggle("is-feynman-open");
        feynmanBtn.classList.toggle("is-active", open);
        feynmanBtn.setAttribute("aria-expanded", String(open));
        resizeSmoothScroll();
      });
    }

    if (formulaBoxes.length) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn-formula-cloze${defaultCloze ? " is-active" : ""}`;
      btn.setAttribute("aria-pressed", String(defaultCloze));
      btn.title = "Làm mờ công thức để tự nhẩm lại, bấm vào công thức để lật mở";
      btn.innerHTML = defaultCloze ? `${icon("eye")} <span>Hiện công thức</span>` : `${icon("eyeOff")} <span>Che công thức</span>`;
      if (defaultCloze) {
        coreCard.classList.add("formula-cloze-on");
      }
      rightGroup.appendChild(btn);

      btn.addEventListener("click", () => {
        const enabled = coreCard.classList.toggle("formula-cloze-on");
        btn.classList.toggle("is-active", enabled);
        btn.setAttribute("aria-pressed", String(enabled));
        btn.innerHTML = enabled ? `${icon("eye")} <span>Hiện công thức</span>` : `${icon("eyeOff")} <span>Che công thức</span>`;
        if (!enabled) {
          formulaBoxes.forEach((b) => b.classList.remove("cloze-revealed"));
        }
      });

      formulaBoxes.forEach((box) => {
        box.addEventListener("click", (e) => {
          if (!coreCard.classList.contains("formula-cloze-on")) return;
          if (e.target.closest(".copy-latex-btn")) return;
          box.classList.toggle("cloze-revealed");
        });
      });
    }

    header.appendChild(rightGroup);
  });
}

function upgradeSmoothAccordions(container) {
  container.querySelectorAll(".md-body details").forEach((det) => {
    if (det.dataset.upgradedAccordion === "1") return;
    const summaryEl = det.querySelector(":scope > summary");
    const titleHtml = summaryEl ? summaryEl.innerHTML : "Xem chi tiết";
    const startOpen = det.hasAttribute("open");

    const acc = document.createElement("div");
    acc.className = `smooth-accordion ${startOpen ? "is-open" : ""}`;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "smooth-accordion-trigger";
    trigger.setAttribute("aria-expanded", String(startOpen));
    trigger.innerHTML = `<span>${titleHtml}</span>${icon("chevronDown")}`;

    const collapse = document.createElement("div");
    collapse.className = "smooth-accordion-collapse";
    const inner = document.createElement("div");
    inner.className = "smooth-accordion-inner";
    const body = document.createElement("div");
    body.className = "smooth-accordion-body";

    Array.from(det.childNodes).forEach((node) => {
      if (node !== summaryEl) body.appendChild(node);
    });

    inner.appendChild(body);
    collapse.appendChild(inner);
    acc.appendChild(trigger);
    acc.appendChild(collapse);

    det.parentNode?.replaceChild(acc, det);
  });

  // Bind every .smooth-accordion trigger exactly once
  container.querySelectorAll(".smooth-accordion").forEach((acc) => {
    const trigger = acc.querySelector(":scope > .smooth-accordion-trigger");
    if (!trigger || trigger.dataset.boundSmooth === "1") return;
    trigger.dataset.boundSmooth = "1";
    trigger.addEventListener("click", () => {
      const open = acc.classList.toggle("is-open");
      trigger.setAttribute("aria-expanded", String(open));
      resizeSmoothScroll();
    });
  });
}

function initSvgDrawAnimations(container) {
  const cards = container.querySelectorAll(".diagram-card");
  if (!cards.length) return;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  cards.forEach((card) => {
    const drawEls = card.querySelectorAll(".svg-draw");
    if (!drawEls.length || reduced) {
      card.classList.add("svg-animated");
      return;
    }

    drawEls.forEach((el) => {
      if (el.dataset.drawPrepared === "1") return;
      el.dataset.drawPrepared = "1";
      let length = 320;
      try {
        if (typeof el.getTotalLength === "function") {
          length = Math.ceil(el.getTotalLength()) + 2;
        }
      } catch {
        // keep fallback length
      }
      if (!el.getAttribute("stroke-dasharray")) {
        el.style.strokeDasharray = `${length}`;
      }
      el.style.strokeDashoffset = `${length}`;
    });

    if ("IntersectionObserver" in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              card.classList.add("svg-animated");
              obs.disconnect();
            }
          });
        },
        { threshold: 0.05 }
      );
      obs.observe(card);
      setTimeout(() => card.classList.add("svg-animated"), 250);
    } else {
      card.classList.add("svg-animated");
    }
  });
}

function initInteractiveEigenDiagrams(container) {
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const OX = 150;
  const OY = 140;
  const DX = 52;
  const DY = -26;
  const BASE_LEN = Math.hypot(DX, DY);
  const UX = DX / BASE_LEN;
  const UY = DY / BASE_LEN;
  const PX = -UY;
  const PY = UX;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fmtLambda = (val) => {
    const rounded = Math.round(val * 10) / 10;
    if (Math.abs(rounded) < 0.01) return "0";
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  container.querySelectorAll('.svg-subcard[data-interactive="eigen-r2"]').forEach((card) => {
    const slider = card.querySelector(".eigen-lambda-slider");
    if (!slider || slider.dataset.eigenBound === "1") return;
    slider.dataset.eigenBound = "1";

    const valEl = card.querySelector(".eigen-lambda-val");
    const auLine = card.querySelector(".eigen-au-line");
    const auHead = card.querySelector(".eigen-au-head");
    const auZero = card.querySelector(".eigen-au-zero");
    const auLabel = card.querySelector(".eigen-au-label");
    const auSub = card.querySelector(".eigen-au-sublabel");
    if (!auLine || !auHead || !auLabel) return;

    let currentLam = Number(slider.value);
    if (!Number.isFinite(currentLam)) currentLam = 2;
    let startLam = currentLam;
    let targetLam = currentLam;
    let animStartTime = 0;
    const ANIM_DURATION_MS = 180;
    let rafId = 0;

    const renderFrame = (lam, labelLam) => {
      const tx = OX + lam * DX;
      const ty = OY + lam * DY;
      const mag = Math.abs(lam);

      auLine.setAttribute("x2", tx.toFixed(2));
      auLine.setAttribute("y2", ty.toFixed(2));

      if (mag < 0.08) {
        auHead.style.display = "none";
        if (auZero) auZero.setAttribute("opacity", "1");
      } else {
        auHead.style.display = "";
        if (auZero) auZero.setAttribute("opacity", "0");
        const sign = lam >= 0 ? 1 : -1;
        const dirX = UX * sign;
        const dirY = UY * sign;
        const headLen = Math.min(10.5, mag * BASE_LEN * 0.55);
        const headHalfW = headLen * 0.44;
        const tipX = tx + dirX * 2.2;
        const tipY = ty + dirY * 2.2;
        const baseX = tipX - dirX * headLen;
        const baseY = tipY - dirY * headLen;
        const w1x = baseX - PX * headHalfW;
        const w1y = baseY - PY * headHalfW;
        const w2x = baseX + PX * headHalfW;
        const w2y = baseY + PY * headHalfW;
        auHead.setAttribute(
          "points",
          `${tipX.toFixed(1)},${tipY.toFixed(1)} ${w1x.toFixed(1)},${w1y.toFixed(1)} ${w2x.toFixed(1)},${w2y.toFixed(1)}`
        );
      }

      const displayLam = labelLam;
      const absDisplay = Math.abs(displayLam);
      if (absDisplay < 0.05) {
        auLabel.textContent = "Au = 0";
        auLabel.setAttribute("x", "98");
        auLabel.setAttribute("y", "120");
        if (auSub) {
          auSub.textContent = "(vector không)";
          auSub.setAttribute("x", "98");
          auSub.setAttribute("y", "133");
        }
      } else if (displayLam > 0) {
        const lx = clamp(tx + (displayLam <= 1.1 ? 26 : 6), 66, 294);
        const ly = clamp(ty - 24, 34, 118);
        auLabel.textContent = `Au = ${fmtLambda(displayLam)}u`;
        auLabel.setAttribute("x", lx.toFixed(1));
        auLabel.setAttribute("y", ly.toFixed(1));
        if (auSub) {
          auSub.textContent = "(cùng phương)";
          auSub.setAttribute("x", lx.toFixed(1));
          auSub.setAttribute("y", (ly + 13).toFixed(1));
        }
      } else {
        const lx = clamp(tx + 24, 72, 118);
        const ly = Math.min(208, ty + 20);
        auLabel.textContent = `Au = ${fmtLambda(displayLam)}u`;
        auLabel.setAttribute("x", lx.toFixed(1));
        auLabel.setAttribute("y", ly.toFixed(1));
        if (auSub) {
          auSub.textContent = "(ngược chiều, cùng phương)";
          auSub.setAttribute("x", clamp(lx + 10, 86, 130).toFixed(1));
          auSub.setAttribute("y", (ly + 13).toFixed(1));
        }
      }
    };

    const tick = (now) => {
      if (!document.body.contains(card)) {
        rafId = 0;
        return;
      }
      const elapsed = Math.max(0, now - animStartTime);
      const t = Math.min(1, elapsed / ANIM_DURATION_MS);
      // Smooth cubic-out easing — always completes in 180ms regardless of frame rate
      const eased = 1 - Math.pow(1 - t, 3);
      currentLam = startLam + (targetLam - startLam) * eased;
      renderFrame(currentLam, targetLam);
      if (t >= 1) {
        currentLam = targetLam;
        renderFrame(currentLam, targetLam);
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const presetBtns = Array.from(card.querySelectorAll(".eigen-preset-btn"));
    const syncPresets = (lam) => {
      presetBtns.forEach((btn) => {
        const val = Number(btn.dataset.lam);
        btn.classList.toggle("is-active", Number.isFinite(val) && Math.abs(val - lam) < 0.01);
      });
    };

    const formatEigenBadge = (lam) => {
      const mag = Math.abs(lam);
      if (mag < 0.05) return "λ = 0.0 · Au = 0 · suy biến";
      const dir = lam > 0 ? "cùng chiều" : "ngược chiều";
      return `λ = ${lam.toFixed(1)} · ‖Au‖ = ${mag.toFixed(1)}‖u‖ · ${dir}`;
    };

    let triggerSliderRef = () => {};
    const labToolbar = mountMathLabToolbar(card, {
      badgeText: formatEigenBadge(targetLam),
      resetLabel: "↺ Reset vector",
      onReset: () => {
        slider.value = "2";
        triggerSliderRef();
      },
    });

    const onSliderChange = () => {
      const next = Number(slider.value);
      if (!Number.isFinite(next)) return;
      startLam = currentLam;
      targetLam = next;
      animStartTime = performance.now();
      if (valEl) valEl.textContent = targetLam.toFixed(1);
      syncPresets(targetLam);
      labToolbar.setBadge(formatEigenBadge(targetLam), Math.abs(targetLam) < 0.05);
      setWebGLParam("lambda", targetLam);
      if (reduced || Math.abs(targetLam - currentLam) < 0.001) {
        currentLam = targetLam;
        renderFrame(currentLam, targetLam);
        return;
      }
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    triggerSliderRef = onSliderChange;

    slider.addEventListener("input", onSliderChange);
    slider.addEventListener("change", onSliderChange);
    presetBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        slider.value = String(btn.dataset.lam ?? "2");
        playTactileClick("tick");
        onSliderChange();
      });
    });

    // Live sync with Scrubbable Numbers (Bret Victor style) in the same section
    const parentSecId = card.closest(".section-card")?.dataset.secId || "";
    const handleScrubSync = (ev) => {
      if (!document.body.contains(card)) {
        window.removeEventListener("la:scrubchange", handleScrubSync);
        return;
      }
      const d = ev?.detail || {};
      if (d.sectionId && parentSecId && d.sectionId !== parentSecId) return;
      if (d.paramKey !== "lam" && d.paramKey !== "l1") return;
      const raw = Number(d.value);
      if (!Number.isFinite(raw)) return;
      const clamped = Math.max(-2, Math.min(3, Math.round(raw * 2) / 2));
      slider.value = String(clamped);
      onSliderChange();
    };
    window.addEventListener("la:scrubchange", handleScrubSync);

    // Sync initial visual state
    if (valEl) valEl.textContent = targetLam.toFixed(1);
    syncPresets(targetLam);
    labToolbar.setBadge(formatEigenBadge(targetLam), Math.abs(targetLam) < 0.05);
    renderFrame(currentLam, targetLam);
  });
}

let mermaidCounter = 0;

export async function renderMermaidDiagrams(container) {
  if (!container) return;
  const boxes = container.querySelectorAll(".mermaid-box[data-mermaid-code]");
  if (!boxes.length) return;

  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  if (window.mermaid && typeof window.mermaid.initialize === "function") {
    window.mermaid.initialize({
      startOnLoad: false,
      theme: isLight ? "default" : "dark",
      securityLevel: "loose",
    });
  }

  for (const box of boxes) {
    const code = box.dataset.mermaidCode || "";
    if (!window.mermaid || typeof window.mermaid.render !== "function") {
      box.innerHTML = `<div class="warning-banner"><strong>Chế độ offline:</strong> Không tải được thư viện Mermaid. Mã sơ đồ gốc:<pre><code>${escapeHtml(code)}</code></pre></div>`;
      continue;
    }
    try {
      const id = `mmd_${Date.now()}_${++mermaidCounter}`;
      const { svg } = await window.mermaid.render(id, code);
      box.innerHTML = svg;
    } catch (err) {
      box.innerHTML = `<div class="warning-banner"><strong>Không vẽ được sơ đồ Mermaid:</strong> ${escapeHtml(err?.message || "Lỗi cú pháp")}<pre><code>${escapeHtml(code)}</code></pre></div>`;
    }
  }
}

export function openLightbox(src, caption = "") {
  const lb = document.getElementById("lightbox");
  const img = document.getElementById("lightbox-img");
  const svgStage = document.getElementById("lightbox-svg-stage");
  const cap = document.getElementById("lightbox-caption");
  if (!lb || !img) return;
  if (svgStage) {
    svgStage.innerHTML = "";
    svgStage.classList.add("hidden");
  }
  img.classList.remove("hidden");
  img.src = src;
  img.alt = caption;
  if (cap) cap.textContent = caption;
  lb.classList.remove("hidden");
}

export function openSvgLightbox(markupHtml, caption = "") {
  const lb = document.getElementById("lightbox");
  const img = document.getElementById("lightbox-img");
  const svgStage = document.getElementById("lightbox-svg-stage");
  const cap = document.getElementById("lightbox-caption");
  if (!lb || !svgStage) return;
  if (img) img.classList.add("hidden");
  svgStage.innerHTML = markupHtml;
  svgStage.querySelectorAll(".eigen-slider-bar, .schema-control-bar").forEach((bar) => bar.remove());
  svgStage.querySelectorAll(".svg-draw").forEach((el) => {
    el.style.strokeDashoffset = "0";
  });
  svgStage.querySelectorAll(".svg-fade").forEach((el) => {
    el.style.opacity = "1";
  });
  svgStage.classList.remove("hidden");
  if (cap) cap.textContent = caption;
  lb.classList.remove("hidden");
}

export function initLightbox() {
  const lb = document.getElementById("lightbox");
  const closeBtn = document.getElementById("lightbox-close");
  const backdrop = lb?.querySelector(".lightbox-backdrop");
  const close = () => lb?.classList.add("hidden");
  closeBtn?.addEventListener("click", close);
  backdrop?.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}
