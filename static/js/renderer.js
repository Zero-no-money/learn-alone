import { icon } from "./icons.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
  text = text.replace(/(?<!\\)\$(?!\s)([^\n$]+?)(?<!\s)\$/g, store);
  codeTokens.forEach((raw, i) => {
    text = text.replace(`@@CODE_TOKEN_${i}@@`, () => raw);
  });
  return { text, tokens };
}

function restoreMath(html, tokens) {
  let out = html;
  tokens.forEach((raw, i) => {
    out = out.replace(`@@MATH_TOKEN_${i}@@`, () => escapeHtml(raw));
  });
  return out;
}

export function renderMarkdownHtml(markdown) {
  const { text, tokens } = protectMath(markdown);
  let html;
  if (typeof window.marked?.parse === "function") {
    html = window.marked.parse(text, { gfm: true, breaks: false });
  } else {
    html = `<p>${escapeHtml(text).replace(/\n\n+/g, "</p><p>").replace(/\n/g, "<br/>")}</p>`;
  }
  return restoreMath(html, tokens);
}

function classifyHeading(text) {
  const t = String(text || "").toLowerCase();
  if (/(mẹo|lưu ý|chú ý|trực giác|công cụ vàng|ý tưởng|nhận xét|cảnh báo)/.test(t)) {
    return { kind: "tip", iconName: "lightbulb", label: "Lưu ý" };
  }
  if (/(ví dụ|ứng dụng|bài toán|quy trình|mẫu cài đặt|duyệt đồ thị|so sánh|tại sao)/.test(t)) {
    return { kind: "example", iconName: "terminal", label: "Ví dụ" };
  }
  if (/(định nghĩa|khái niệm|ký hiệu|chuỗi markov|cây tìm kiếm|binary heap|ma trận của ánh xạ)/.test(t)) {
    return { kind: "definition", iconName: "book", label: "Định nghĩa" };
  }
  if (
    /(định lý|hệ quả|mệnh đề|tính chất|chứng minh|công thức|phương trình|đồng dạng|lũy thừa|chéo hóa|nghiệm tổng quát|phân loại|giá trị riêng|phép quay|chuyển cơ sở)/.test(
      t
    )
  ) {
    return { kind: "theorem", iconName: "sparkles", label: "Định lý" };
  }
  return { kind: "concept", iconName: "bookmark", label: "Kiến thức" };
}

function transformAcademicCallouts(container) {
  container.querySelectorAll(".content-block .md-body").forEach((mdEl) => {
    if (mdEl.dataset.calloutsDone === "1") return;
    const children = Array.from(mdEl.childNodes);
    const hasH3 = children.some((n) => n.nodeType === 1 && n.tagName === "H3");
    if (!hasH3) {
      mdEl.dataset.calloutsDone = "1";
      return;
    }

    const frag = document.createDocumentFragment();
    let idx = 0;

    // Preserve any introductory nodes before the first H3
    while (idx < children.length && !(children[idx].nodeType === 1 && children[idx].tagName === "H3")) {
      frag.appendChild(children[idx]);
      idx += 1;
    }

    while (idx < children.length) {
      const h3 = children[idx];
      idx += 1;
      const meta = classifyHeading(h3.textContent || "");

      const card = document.createElement("div");
      card.className = `callout-card callout-${meta.kind}`;

      const header = document.createElement("div");
      header.className = "callout-header";

      const badge = document.createElement("span");
      badge.className = "callout-icon-badge";
      badge.innerHTML = icon(meta.iconName);

      const title = document.createElement("h3");
      title.className = "callout-title";
      while (h3.firstChild) title.appendChild(h3.firstChild);

      const pill = document.createElement("span");
      pill.className = "callout-kind-pill";
      pill.textContent = meta.label;

      header.appendChild(badge);
      header.appendChild(title);
      header.appendChild(pill);

      const body = document.createElement("div");
      body.className = "callout-body";
      while (idx < children.length && !(children[idx].nodeType === 1 && children[idx].tagName === "H3")) {
        body.appendChild(children[idx]);
        idx += 1;
      }

      card.appendChild(header);
      if (body.childNodes.length) card.appendChild(body);
      frag.appendChild(card);
    }

    mdEl.innerHTML = "";
    mdEl.appendChild(frag);
    mdEl.dataset.calloutsDone = "1";
  });
}

export function enhanceAcademicDom(container) {
  if (!container) return;

  // Group lesson headings into styled Callout Cards before math rendering
  transformAcademicCallouts(container);

  // Upgrade markdown <details> proof blocks into smooth physics accordions
  upgradeSmoothAccordions(container);

  // KaTeX math rendering (graceful no-op if offline)
  if (typeof window.renderMathInElement === "function") {
    try {
      window.renderMathInElement(container, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
        ],
        throwOnError: false,
      });
    } catch {
      // Fallback: leave math text visible
    }
  }

  // Wrap display formulas in cinematic #050507 box with hover Copy LaTeX button
  enhanceKatexBoxes(container);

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

  // Bind cursor-tracking spotlight on cards & formula boxes
  initCursorSpotlight(container);
}

export function initCursorSpotlight(container) {
  if (!container) return;
  const targets = container.querySelectorAll(".course-card, .callout-card, .diagram-card, .katex-box");
  targets.forEach((el) => {
    el.classList.add("spotlight-card");
    if (el.dataset.spotlightBound === "1") return;
    el.dataset.spotlightBound = "1";
    el.addEventListener("pointermove", (e) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--spot-x", `${(e.clientX - rect.left).toFixed(1)}px`);
      el.style.setProperty("--spot-y", `${(e.clientY - rect.top).toFixed(1)}px`);
    });
  });
}

function enhanceKatexBoxes(container) {
  container.querySelectorAll(".katex-display").forEach((disp) => {
    if (disp.parentElement?.classList.contains("katex-box")) return;
    const rawLatex = disp.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() || "";
    const box = document.createElement("div");
    box.className = "katex-box spotlight-card";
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
    });
  });
}

function initSvgDrawAnimations(container) {
  const cards = container.querySelectorAll(".diagram-card");
  if (!cards.length) return;
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  cards.forEach((card) => {
    const drawEls = card.querySelectorAll(".svg-draw");
    if (!drawEls.length) {
      card.classList.add("svg-animated");
      return;
    }
    if (reduced) {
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
        { threshold: 0.12 }
      );
      obs.observe(card);
    } else {
      card.classList.add("svg-animated");
    }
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
