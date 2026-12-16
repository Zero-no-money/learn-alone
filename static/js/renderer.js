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

export function enhanceAcademicDom(container) {
  if (!container) return;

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
}

let mermaidCounter = 0;

export async function renderMermaidDiagrams(container) {
  if (!container) return;
  const boxes = container.querySelectorAll(".mermaid-box[data-mermaid-code]");
  if (!boxes.length) return;

  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  if (window.mermaid && typeof window.mermaid.initialize === "function") {
    window.mermaid.initialize({
      startOnLoad: false,
      theme: isDark ? "dark" : "default",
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
  const cap = document.getElementById("lightbox-caption");
  if (!lb || !img) return;
  img.src = src;
  img.alt = caption;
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
