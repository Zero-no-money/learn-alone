// Bret Victor & Nicky Case style Scrubbable Numbers for Examples
// Integrates directly inside existing .block-example cards with zero heavy dependencies.

import { pauseSmoothScroll, resizeSmoothScroll, resumeSmoothScroll } from "./motion_clock.js";
import { playTactileClick } from "./ui_engine.js";
import { setWebGLParam } from "./webgl_engine.js";

const SCRUB_PREFS_KEY = "la_scrub_prefs_v1";
let scrubSaveTimer = 0;
let scrubPrefsMem = null;

function loadScrubPrefs() {
  if (scrubPrefsMem) return scrubPrefsMem;
  try {
    const raw = localStorage.getItem(SCRUB_PREFS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    scrubPrefsMem = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    scrubPrefsMem = {};
  }
  return scrubPrefsMem;
}

function saveScrubPrefDebounced(key, value) {
  const prefs = loadScrubPrefs();
  prefs[key] = value;
  if (scrubSaveTimer) clearTimeout(scrubSaveTimer);
  scrubSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(SCRUB_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore quota or blocked storage errors
    }
  }, 200);
}

function escapeHtmlLocal(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function signedTermLatex(coeff, symbol = "", isFirst = false) {
  if (coeff === 0) return "";
  const absC = Math.abs(coeff);
  const sign = coeff < 0 ? (isFirst ? "-" : " - ") : isFirst ? "" : " + ";
  if (!symbol) return `${sign}${absC}`;
  if (absC === 1) return `${sign}${symbol}`;
  return `${sign}${absC}${symbol}`;
}

function formatParamDisplay(param, val) {
  if (param.prefix) return `${param.prefix}${val}${param.unit || ""}`;
  return `${val}${param.unit || ""}`;
}

const SCRUB_TEMPLATES = {
  poly_eigenvalue: {
    params: [
      { key: "lam", label: "Giá trị riêng λ", prefix: "λ = ", min: -5, max: 5, step: 1, initial: 2 },
    ],
    buildParts(vals) {
      const lam = vals.lam;
      const c = -(lam * lam + lam);
      const polyA = `A^2 + A${signedTermLatex(c, "I")}`;
      const evalExpr = `${lam < 0 ? `(${lam})^2` : `${lam}^2`}${lam < 0 ? ` + (${lam})` : ` + ${lam}`}${signedTermLatex(c, "")}`;
      return {
        promptParts: [
          { type: "text", value: "Biết ma trận A có một giá trị riêng " },
          { type: "param", key: "lam" },
          { type: "text", value: ", chứng minh ma trận " },
          { type: "math", value: `$B = ${polyA}$` },
          { type: "text", value: " không khả nghịch." },
        ],
        hintMd: "Thay trực tiếp giá trị riêng $\\lambda$ vào đa thức $p(\\lambda)$ để kiểm tra xem $p(\\lambda) = 0$ hay không.",
        quickCheck: {
          type: "text",
          prompt: `Với λ = ${lam}, tính giá trị riêng p(λ) của B = ${polyA}:`,
          placeholder: "vd: 0",
          accepted: ["0"],
          answerDisplay: `p(${lam}) = 0 ⇒ không khả nghịch`,
        },
        solutionStepsMd: [
          `Xét đa thức $p(t) = t^2 + t${signedTermLatex(c, "")}$, khi đó $B = p(A) = ${polyA}$.`,
          `Theo quy tắc ánh xạ đa thức, ma trận $B$ có giá trị riêng $p(${lam}) = ${evalExpr} = 0$.`,
          `Vì $0$ là một giá trị riêng của $B \\implies \\det(B) = 0 \\implies B$ **không khả nghịch**.`,
        ],
      };
    },
  },

  difference_equation: {
    params: [
      { key: "l1", label: "λ₁", prefix: "λ₁ = ", min: -4, max: 5, step: 1, initial: 2 },
      { key: "l2", label: "λ₂", prefix: "λ₂ = ", min: -4, max: 5, step: 1, initial: -1 },
    ],
    normalize(vals, changedKey, dir) {
      if (vals.l1 === vals.l2) {
        const step = dir >= 0 ? 1 : -1;
        const p = SCRUB_TEMPLATES.difference_equation.params.find((x) => x.key === changedKey);
        if (p) {
          let next = vals[changedKey] + step;
          if (next > p.max || next < p.min) next = vals[changedKey] - step;
          vals[changedKey] = next;
        }
      }
      return vals;
    },
    buildParts(vals) {
      const { l1, l2 } = vals;
      const pow1 = l1 < 0 ? `(${l1})^k` : `${l1}^k`;
      const pow2 = l2 < 0 ? `(${l2})^k` : `${l2}^k`;
      const abs1 = Math.abs(l1);
      const abs2 = Math.abs(l2);
      const behavior =
        abs1 > abs2
          ? `Khi $k \\to \\infty$, thành phần $|\\lambda_1| = ${abs1} > ${abs2}$ **áp đảo** dài hạn.`
          : abs2 > abs1
          ? `Khi $k \\to \\infty$, thành phần $|\\lambda_2| = ${abs2} > ${abs1}$ **áp đảo** dài hạn.`
          : `Hai trị riêng có độ lớn bằng nhau ($${abs1} = ${abs2}$) nên đóng góp ngang nhau.`;
      return {
        promptParts: [
          { type: "text", value: "Biết A có hai giá trị riêng " },
          { type: "param", key: "l1" },
          { type: "text", value: " (vector riêng u = (1, 1)ᵀ) và " },
          { type: "param", key: "l2" },
          { type: "text", value: " (vector riêng v = (1, -1)ᵀ). Với " },
          { type: "math", value: "$\\mathbf{x}_0 = (5, 1)^T$" },
          { type: "text", value: ", tìm " },
          { type: "math", value: "$\\mathbf{x}_k = A^k\\mathbf{x}_0$" },
          { type: "text", value: "." },
        ],
        hintMd: "Vì $\\lambda_1 \\ne \\lambda_2$, giải $c_1\\mathbf{u} + c_2\\mathbf{v} = (5, 1)^T$ rồi thay vào $\\mathbf{x}_k = c_1\\lambda_1^k\\mathbf{u} + c_2\\lambda_2^k\\mathbf{v}$.",
        quickCheck: {
          type: "text",
          prompt: `Tại bước k = 1, tọa độ đầu tiên của x₁ = 3·(${l1})·1 + 2·(${l2})·1 bằng:`,
          placeholder: "nhập số nguyên",
          accepted: [String(3 * l1 + 2 * l2)],
          answerDisplay: `${3 * l1 + 2 * l2}`,
        },
        solutionStepsMd: [
          `Vì $\\lambda_1 = ${l1} \\ne \\lambda_2 = ${l2} \\implies \\{\\mathbf{u}, \\mathbf{v}\\}$ độc lập tuyến tính (tạo cơ sở $\\mathbb{R}^2$).`,
          `Giải $c_1(1, 1)^T + c_2(1, -1)^T = (5, 1)^T \\implies c_1 = 3,\\ c_2 = 2$.`,
          `Nghiệm đóng tại bước $k$: $\\mathbf{x}_k = 3 \\cdot ${pow1}\\mathbf{u} + 2 \\cdot ${pow2}\\mathbf{v}$.`,
          behavior,
        ],
      };
    },
  },

  pagerank_2node: {
    params: [
      { key: "q", label: "Tỉ lệ trỏ về", prefix: "q = ", unit: "%", min: 10, max: 90, step: 10, initial: 50 },
    ],
    buildParts(vals) {
      const q = vals.q;
      const selfLoop = 100 - q;
      const qDec = (q / 100).toFixed(1).replace(/\.0$/, "");
      const sDec = (selfLoop / 100).toFixed(1).replace(/\.0$/, "");
      const g = gcd(q, 100 + q);
      const p1Num = q / g;
      const p2Num = 100 / g;
      const den = (100 + q) / g;
      const p1Str = `${p1Num}/${den}`;
      const p2Str = `${p2Num}/${den}`;
      return {
        promptParts: [
          { type: "text", value: "Mạng 2 trang web: Trang 1 trỏ sang Trang 2 (100%), Trang 2 trỏ về Trang 1 với tỉ lệ " },
          { type: "param", key: "q" },
          { type: "text", value: " và tự trỏ chính nó (" },
          { type: "dynamic-text", value: `${selfLoop}%` },
          { type: "text", value: "). Tìm vector thứ hạng ổn định p." },
        ],
        hintMd: "Lập ma trận chuyển cột $A$ (tổng cột $= 1$), giải $(A - I)\\mathbf{p} = \\mathbf{0}$ và chuẩn hóa $p_1 + p_2 = 1$.",
        quickCheck: {
          type: "text",
          prompt: `Nhập thứ hạng dừng p₁ của Trang 1 (dạng phân số a/b):`,
          placeholder: "vd: 1/3",
          accepted: [p1Str, `${p1Str},${p2Str}`, `(${p1Str},${p2Str})`],
          answerDisplay: `p = (${p1Str}, ${p2Str})ᵀ`,
        },
        solutionStepsMd: [
          `Ma trận chuyển cột: $A = \\begin{bmatrix} 0 & ${qDec} \\\\ 1 & ${sDec} \\end{bmatrix}$.`,
          `Giải $(A - I)\\mathbf{p} = \\mathbf{0} \\implies -p_1 + ${qDec}p_2 = 0 \\implies p_1 = \\frac{${q}}{100}p_2$.`,
          `Chuẩn hóa $p_1 + p_2 = 1 \\implies \\mathbf{p} = \\left(\\frac{${p1Num}}{${den}},\\ \\frac{${p2Num}}{${den}}\\right)^T$.`,
        ],
      };
    },
  },

  triangular_eigen: {
    params: [
      { key: "d1", label: "a₁₁", prefix: "", min: -6, max: 6, step: 1, initial: 3 },
      { key: "d2", label: "a₂₂", prefix: "", min: -6, max: 6, step: 1, initial: 3 },
      { key: "d3", label: "a₃₃", prefix: "", min: -6, max: 6, step: 1, initial: -1 },
    ],
    buildParts(vals) {
      const arr = [vals.d1, vals.d2, vals.d3];
      const counts = new Map();
      arr.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
      const summary = Array.from(counts.entries())
        .map(([val, mul]) => `$\\lambda = ${val}$ (bội đại số $${mul}$)`)
        .join(", ");
      const trace = vals.d1 + vals.d2 + vals.d3;
      const det = vals.d1 * vals.d2 * vals.d3;
      return {
        promptParts: [
          { type: "text", value: "Xác định giá trị riêng, bội đại số và vết của ma trận tam giác trên có đường chéo: (" },
          { type: "param", key: "d1" },
          { type: "text", value: ", " },
          { type: "param", key: "d2" },
          { type: "text", value: ", " },
          { type: "param", key: "d3" },
          { type: "text", value: ") — phần tử trên đường chéo " },
          { type: "math", value: `$T = \\begin{bmatrix} ${vals.d1} & 7 & -2 \\\\ 0 & ${vals.d2} & 5 \\\\ 0 & 0 & ${vals.d3} \\end{bmatrix}$` },
          { type: "text", value: "." },
        ],
        hintMd: "Với ma trận tam giác, các giá trị riêng chính là các phần tử nằm ngay trên đường chéo chính.",
        quickCheck: {
          type: "text",
          prompt: `Tính nhanh định thức det(T) = (${vals.d1})·(${vals.d2})·(${vals.d3}):`,
          placeholder: "nhập số nguyên",
          accepted: [String(det)],
          answerDisplay: `det(T) = ${det}`,
        },
        solutionStepsMd: [
          `Vì $T$ là ma trận tam giác trên ⇒ các phần tử đường chéo chính là $${vals.d1},\\ ${vals.d2},\\ ${vals.d3}$.`,
          `Phân loại bội đại số: ${summary}.`,
          `Kiểm tra nhanh: $\\text{tr}(T) = ${trace}$ và $\\det(T) = ${det}$ (${det === 0 ? "không khả nghịch" : "khả nghịch"}).`,
        ],
      };
    },
  },
};

export function matchScrubbableExample(topicTitle = "", promptText = "") {
  const hay = `${topicTitle} ${promptText}`.toLowerCase();
  if (/một giá trị riêng/.test(hay) && (/không khả nghịch/.test(hay) || /a²\s*\+\s*a|a\^2\s*\+\s*a/.test(hay))) {
    return "poly_eigenvalue";
  }
  if (/hai giá trị riêng/.test(hay) && (/x_k|a\^k|sai phân/.test(hay) || /\(1,\s*1\)/.test(hay))) {
    return "difference_equation";
  }
  if (/trang 1 trỏ sang/.test(hay) || (/pagerank/.test(hay) && /trỏ/.test(hay))) {
    return "pagerank_2node";
  }
  if (/ma trận tam giác/.test(hay) && /bội đại số/.test(hay)) {
    return "triangular_eigen";
  }
  return null;
}

function renderKatexSubtree(el) {
  if (!el || typeof window.renderMathInElement !== "function") return;
  if (!el.textContent?.includes("$")) return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
      ],
      throwOnError: false,
    });
  } catch {
    // ignore KaTeX error offline
  }
}

function buildUniversalScrubTemplate(promptText) {
  const raw = String(promptText || "").trim();
  if (!raw) return null;
  const m = raw.match(/(λ|lambda|x|a|k|n|t|m)\s*=\s*(-?\d+(?:\.\d+)?)/i);
  const paramLabel = m ? m[1].replace(/lambda/i, "λ") : "λ";
  const initialVal = m ? Math.max(-4, Math.min(5, Math.round(Number(m[2])))) : 2;
  return {
    params: [
      { key: "lam", label: paramLabel, prefix: `${paramLabel} = `, min: -4, max: 5, step: 0.5, initial: initialVal },
    ],
    buildParts(vals) {
      const v = Number(vals.lam);
      const disp = Number.isInteger(v) ? String(v) : v.toFixed(1);
      const scaleTxt = v === 0 ? "suy biến về 0" : v > 0 ? `co giãn cùng chiều ${Math.abs(v)}×` : `đảo chiều và co giãn ${Math.abs(v)}×`;
      return {
        promptParts: [
          { type: "text", value: raw.length > 180 ? `${raw.slice(0, 180)}… ` : `${raw} ` },
          { type: "text", value: "· Thử tham số động: " },
          { type: "param", key: "lam" },
          { type: "dynamic-text", value: ` (${scaleTxt})` },
        ],
        hintMd: `Kéo ngang tham số $${paramLabel} = ${disp}$ để quan sát mô hình 3D nền biến đổi theo thời gian thực (**${scaleTxt}**).`,
        quickCheck: null,
        solutionStepsMd: [
          `Với giá trị hiện tại $${paramLabel} = ${disp}$: hiệu ứng hình học tương ứng là **${scaleTxt}** (cập nhật đồng bộ trên sân khấu WebGL 3D nền).`,
          `Áp dụng quy tắc ở Khối 2 (Thuật toán) và thay $${paramLabel} = ${disp}$ vào công thức gốc để đối chiếu kết quả.`,
        ],
      };
    },
  };
}

export function enhanceScrubbableExample(
  card,
  { renderMarkdownHtml, enhanceKatexBoxes, renderQuickCheckMarkup, bindQuickCheck }
) {
  if (!card || card.dataset.scrubBound === "1") return;
  const promptEl = card.querySelector(".example-prompt");
  if (!promptEl) return;

  const topicTitle = card.closest(".topic-group")?.querySelector(".callout-title")?.textContent || "";
  const templateKey = matchScrubbableExample(topicTitle, promptEl.textContent || "");
  const tmpl = templateKey && SCRUB_TEMPLATES[templateKey]
    ? SCRUB_TEMPLATES[templateKey]
    : buildUniversalScrubTemplate(promptEl.textContent || "");
  if (!tmpl) return;

  card.dataset.scrubBound = "1";
  card.dataset.scrubTemplate = templateKey || "universal";

  const values = {};
  tmpl.params.forEach((p) => {
    values[p.key] = p.initial;
  });

  // Build persistent DOM inside .example-prompt so active .scrub-param nodes survive pointer dragging
  const initialParts = tmpl.buildParts(values);
  const dynamicNodes = [];
  const paramEls = new Map();

  promptEl.innerHTML = "";
  const pWrap = document.createElement("p");
  pWrap.className = "scrub-prompt-line";

  initialParts.promptParts.forEach((part) => {
    if (part.type === "text") {
      pWrap.appendChild(document.createTextNode(part.value));
    } else if (part.type === "param") {
      const pMeta = tmpl.params.find((x) => x.key === part.key);
      const wrap = document.createElement("span");
      wrap.className = "scrub-param";
      wrap.dataset.paramKey = pMeta.key;
      wrap.tabIndex = 0;
      wrap.setAttribute("role", "spinbutton");
      wrap.setAttribute("aria-label", pMeta.label);
      wrap.setAttribute("aria-valuemin", String(pMeta.min));
      wrap.setAttribute("aria-valuemax", String(pMeta.max));
      wrap.setAttribute("aria-valuenow", String(values[pMeta.key]));
      wrap.title = "Kéo sang trái/phải hoặc bấm −/+ để thay đổi tham số trực tiếp";

      const decBtn = document.createElement("button");
      decBtn.type = "button";
      decBtn.className = "scrub-step-btn scrub-dec";
      decBtn.setAttribute("aria-label", `Giảm ${pMeta.label}`);
      decBtn.textContent = "−";

      const valSpan = document.createElement("span");
      valSpan.className = "scrub-value";
      valSpan.textContent = formatParamDisplay(pMeta, values[pMeta.key]);

      const incBtn = document.createElement("button");
      incBtn.type = "button";
      incBtn.className = "scrub-step-btn scrub-inc";
      incBtn.setAttribute("aria-label", `Tăng ${pMeta.label}`);
      incBtn.textContent = "+";

      const ruler = document.createElement("span");
      ruler.className = "scrub-ruler";
      ruler.setAttribute("aria-hidden", "true");
      ruler.textContent = `${pMeta.min} · ${values[pMeta.key]} · ${pMeta.max}`;

      wrap.appendChild(ruler);
      wrap.appendChild(decBtn);
      wrap.appendChild(valSpan);
      wrap.appendChild(incBtn);
      pWrap.appendChild(wrap);
      paramEls.set(pMeta.key, { wrap, valSpan, ruler, pMeta, decBtn, incBtn });
    } else if (part.type === "math" || part.type === "dynamic-text") {
      const span = document.createElement("span");
      span.className = "scrub-dynamic-slot";
      span.dataset.slotType = part.type;
      span.textContent = part.value;
      pWrap.appendChild(span);
      dynamicNodes.push(span);
    }
  });

  const hintBadge = document.createElement("div");
  hintBadge.className = "scrub-helper-hint";
  hintBadge.textContent = "↔ Kéo ngang con số gạch chân xanh (hoặc bấm − / +) để thử trực tiếp";

  promptEl.appendChild(pWrap);
  promptEl.appendChild(hintBadge);

  const applyPartsUpdate = (parts) => {
    const dynValues = parts.promptParts.filter((pt) => pt.type === "math" || pt.type === "dynamic-text");
    dynamicNodes.forEach((node, idx) => {
      const src = dynValues[idx];
      if (!src) return;
      if (src.type === "math") {
        node.innerHTML = renderMarkdownHtml(src.value).replace(/^<p>|<\/p>\s*$/g, "");
        renderKatexSubtree(node);
      } else {
        node.textContent = src.value;
      }
    });

    tmpl.params.forEach((pMeta) => {
      const entry = paramEls.get(pMeta.key);
      if (!entry) return;
      entry.valSpan.textContent = formatParamDisplay(pMeta, values[pMeta.key]);
      entry.wrap.setAttribute("aria-valuenow", String(values[pMeta.key]));
      if (entry.ruler) {
        entry.ruler.textContent = `${pMeta.min} · ${values[pMeta.key]}${pMeta.unit || ""} · ${pMeta.max}`;
      }
    });

    const hintTextEl = card.querySelector(".example-hint-text");
    if (hintTextEl) {
      hintTextEl.innerHTML = renderMarkdownHtml(parts.hintMd).replace(/^<p>|<\/p>\s*$/g, "");
      renderKatexSubtree(hintTextEl);
    }

    const solContentEl = card.querySelector(".example-solution-content");
    if (solContentEl) {
      const listMd = (parts.solutionStepsMd || []).map((s) => `- ${s}`).join("\n");
      solContentEl.innerHTML = renderMarkdownHtml(listMd);
      renderKatexSubtree(solContentEl);
      enhanceKatexBoxes(solContentEl);
    }

    const qcWrap = card.querySelector(".example-quickcheck");
    if (qcWrap && parts.quickCheck) {
      card.dataset.quickCheck = JSON.stringify(parts.quickCheck);
      qcWrap.innerHTML = renderQuickCheckMarkup(parts.quickCheck);
      qcWrap.classList.remove("hidden");
      if (typeof bindQuickCheck === "function") bindQuickCheck();
    }
  };

  // Render initial KaTeX in prompt dynamic slots cleanly
  applyPartsUpdate(initialParts);

  const emitScrubChange = (key) => {
    playTactileClick("tick");
    if (key === "lam" || key === "l1") {
      setWebGLParam("lambda", values[key]);
    }
    const secId = card.closest(".section-card")?.dataset.secId || "";
    saveScrubPrefDebounced(`${templateKey || "universal"}::${secId}::${key}`, values[key]);
    window.dispatchEvent(
      new CustomEvent("la:scrubchange", {
        detail: {
          templateKey: templateKey || "universal",
          paramKey: key,
          value: values[key],
          values: { ...values },
          sectionId: card.closest(".section-card")?.dataset.secId || "",
        },
      })
    );
  };

  const stepParam = (key, deltaSteps) => {
    const pMeta = tmpl.params.find((x) => x.key === key);
    if (!pMeta) return;
    const nextRaw = values[key] + deltaSteps * pMeta.step;
    const clamped = Math.max(pMeta.min, Math.min(pMeta.max, nextRaw));
    if (clamped === values[key]) return;
    values[key] = clamped;
    if (typeof tmpl.normalize === "function") {
      tmpl.normalize(values, key, deltaSteps);
    }
    applyPartsUpdate(tmpl.buildParts(values));
    emitScrubChange(key);
  };

  paramEls.forEach(({ wrap, valSpan, pMeta, decBtn, incBtn }) => {
    decBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      stepParam(pMeta.key, -1);
    });
    incBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      stepParam(pMeta.key, 1);
    });

    wrap.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        stepParam(pMeta.key, -1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        stepParam(pMeta.key, 1);
      }
    });

    let startX = 0;
    let startVal = 0;
    let activePointerId = null;
    let dragRafId = 0;
    let pendingTargetVal = values[pMeta.key];
    let pendingPreviewVal = values[pMeta.key];
    let lastCommittedVal = values[pMeta.key];

    const flushDragFrame = () => {
      dragRafId = 0;
      if (pMeta.key === "lam" || pMeta.key === "l1") {
        setWebGLParam("lambda", pendingPreviewVal);
      }
      if (pendingTargetVal !== lastCommittedVal) {
        const dir = pendingTargetVal > lastCommittedVal ? 1 : -1;
        lastCommittedVal = pendingTargetVal;
        values[pMeta.key] = pendingTargetVal;
        if (typeof tmpl.normalize === "function") {
          tmpl.normalize(values, pMeta.key, dir);
        }
        applyPartsUpdate(tmpl.buildParts(values));
        emitScrubChange(pMeta.key);
      }
    };

    valSpan.addEventListener("pointerdown", (e) => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      startX = e.clientX;
      startVal = values[pMeta.key];
      pendingTargetVal = startVal;
      pendingPreviewVal = startVal;
      lastCommittedVal = startVal;
      activePointerId = e.pointerId;
      wrap.classList.add("is-scrubbing");
      pauseSmoothScroll("scrub");
      try {
        valSpan.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failure
      }
    });

    valSpan.addEventListener("pointermove", (e) => {
      if (activePointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const rawSteps = dx / 18;
      const deltaSteps = Math.trunc(rawSteps);
      pendingPreviewVal = Math.max(pMeta.min, Math.min(pMeta.max, startVal + rawSteps * pMeta.step));
      pendingTargetVal = Math.max(pMeta.min, Math.min(pMeta.max, startVal + deltaSteps * pMeta.step));
      if (!dragRafId) {
        dragRafId = window.requestAnimationFrame(flushDragFrame);
      }
    });

    const endDrag = (e) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      if (dragRafId) {
        window.cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      wrap.classList.remove("is-scrubbing");
      resumeSmoothScroll("scrub");
      resizeSmoothScroll();
      try {
        if (valSpan.hasPointerCapture(e.pointerId)) {
          valSpan.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    };

    valSpan.addEventListener("pointerup", endDrag);
    valSpan.addEventListener("pointercancel", endDrag);
    valSpan.addEventListener("lostpointercapture", endDrag);
  });
}
