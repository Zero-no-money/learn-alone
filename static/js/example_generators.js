// Verified Infinite Practice Problem Generators for Active Recall Examples
// Guarantees exact integer/rational math and valid LaTeX for every generated instance.

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickDistinct(arr, count) {
  const pool = [...arr];
  const out = [];
  while (out.length < count && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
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

function signedTerm(coeff, symbol, isFirst = false) {
  if (coeff === 0) return "";
  const absC = Math.abs(coeff);
  const sign = coeff < 0 ? (isFirst ? "-" : " - ") : isFirst ? "" : " + ";
  if (!symbol) return `${sign}${absC}`;
  if (absC === 1) return `${sign}${symbol}`;
  return `${sign}${absC}${symbol}`;
}

function factorBinomial(l) {
  if (l === 0) return "\\lambda";
  if (l > 0) return `(\\lambda - ${l})`;
  return `(\\lambda + ${Math.abs(l)})`;
}

function formatMatrix2x2(m) {
  return `\\begin{bmatrix} ${m[0][0]} & ${m[0][1]} \\\\ ${m[1][0]} & ${m[1][1]} \\end{bmatrix}`;
}

function formatVec2(v) {
  return `\\begin{bmatrix} ${v[0]} \\\\ ${v[1]} \\end{bmatrix}`;
}

// Construct exact integer 2x2 matrix A = P * diag(l1, l2) * P^{-1} using unimodular P (det P = ±1)
function buildExactEigenMatrix2x2() {
  const unimodularPairs = [
    [[1, 1], [1, 2]],
    [[1, 2], [1, 1]],
    [[2, 1], [1, 1]],
    [[1, 1], [-1, 0]],
    [[1, 3], [1, 2]],
    [[2, 3], [1, 2]],
    [[1, -1], [2, -1]],
    [[3, 1], [2, 1]],
  ];
  const P = pick(unimodularPairs);
  const detP = P[0][0] * P[1][1] - P[0][1] * P[1][0]; // +1 or -1
  const Pinv = [
    [P[1][1] / detP, -P[0][1] / detP],
    [-P[1][0] / detP, P[0][0] / detP],
  ];
  const [l1, l2] = pickDistinct([-5, -4, -3, -2, -1, 2, 3, 4, 5], 2);
  // A = P * diag(l1, l2) * Pinv
  const PD = [
    [P[0][0] * l1, P[0][1] * l2],
    [P[1][0] * l1, P[1][1] * l2],
  ];
  const A = [
    [PD[0][0] * Pinv[0][0] + PD[0][1] * Pinv[1][0], PD[0][0] * Pinv[0][1] + PD[0][1] * Pinv[1][1]],
    [PD[1][0] * Pinv[0][0] + PD[1][1] * Pinv[1][0], PD[1][0] * Pinv[0][1] + PD[1][1] * Pinv[1][1]],
  ];
  const v1 = [P[0][0], P[1][0]];
  const v2 = [P[0][1], P[1][1]];
  return { A, l1, l2, v1, v2 };
}

function matVec2(A, v) {
  return [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
}

const GENERATORS = {
  check_eigenvector: {
    hint: "Nhân trực tiếp ma trận $A$ với từng vector rồi kiểm tra xem $A\\mathbf{x}$ có tỉ lệ với $\\mathbf{x}$ không (không cần lập đa thức đặc trưng).",
    generate() {
      const { A, l1, v1, v2 } = buildExactEigenMatrix2x2();
      const scale = pick([1, 2, -1]);
      const u = [v1[0] * scale, v1[1] * scale];
      const Au = matVec2(A, u);
      const w = [v1[0] + v2[0], v1[1] + v2[1]];
      const Aw = matVec2(A, w);
      return {
        promptMd: `Cho $A = ${formatMatrix2x2(A)}$ và hai vector $\\mathbf{u} = ${formatVec2(u)},\\ \\mathbf{v} = ${formatVec2(w)}$. Kiểm tra xem $\\mathbf{u}, \\mathbf{v}$ có phải vector riêng của $A$ không.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "u là vector riêng ứng với giá trị riêng λ bằng bao nhiêu?",
          placeholder: "vd: -4",
          accepted: [String(l1), `lambda=${l1}`, `λ=${l1}`],
          answerDisplay: `λ = ${l1} (v không phải vector riêng)`,
        },
        solutionStepsMd: [
          `Tính $A\\mathbf{u} = ${formatMatrix2x2(A)}${formatVec2(u)} = ${formatVec2(Au)} = ${l1}${formatVec2(u)} = ${l1}\\mathbf{u} \\implies \\mathbf{u}$ **là vector riêng** ứng với giá trị riêng $\\lambda = ${l1}$.`,
          `Tính $A\\mathbf{v} = ${formatMatrix2x2(A)}${formatVec2(w)} = ${formatVec2(Aw)} \\ne \\lambda${formatVec2(w)} \\implies \\mathbf{v}$ **không phải** vector riêng (bị xoay lệch phương).`,
        ],
      };
    },
  },

  difference_equation: {
    hint: "Dùng Định lý 1 để khẳng định $\\{\\mathbf{u}, \\mathbf{v}\\}$ độc lập tuyến tính, giải $\\mathbf{x}_0 = c_1\\mathbf{u} + c_2\\mathbf{v}$ rồi nhân thêm $\\lambda_1^k$ và $\\lambda_2^k$.",
    generate() {
      const [l1, l2] = pickDistinct([-3, -2, 2, 3, 4, 5], 2);
      const u = [1, 1];
      const v = [1, -1];
      const c1 = pick([-4, -3, -2, 2, 3, 4, 5]);
      const c2 = pick([-3, -2, -1, 1, 2, 3, 4]);
      const x0 = [c1 * u[0] + c2 * v[0], c1 * u[1] + c2 * v[1]];
      const l1Pow = l1 < 0 ? `(${l1})^k` : `${l1}^k`;
      const l2Pow = l2 < 0 ? `(${l2})^k` : `${l2}^k`;
      const term2 = c2 >= 0 ? `+ ${c2} \\cdot ${l2Pow}\\mathbf{v}` : `- ${Math.abs(c2)} \\cdot ${l2Pow}\\mathbf{v}`;
      return {
        promptMd: `Biết $A$ có hai giá trị riêng $\\lambda_1 = ${l1}$ (vector riêng $\\mathbf{u} = (1, 1)^T$) và $\\lambda_2 = ${l2}$ (vector riêng $\\mathbf{v} = (1, -1)^T$). Cho $\\mathbf{x}_0 = (${x0[0]}, ${x0[1]})^T$, hãy tìm công thức tổng quát $\\mathbf{x}_k = A^k\\mathbf{x}_0$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập cặp hệ số (c₁, c₂) thỏa mãn x₀ = c₁u + c₂v:",
          placeholder: "vd: 3, 2",
          accepted: [`${c1},${c2}`, `(${c1},${c2})`, `${c1} ${c2}`],
          answerDisplay: `c₁ = ${c1}, c₂ = ${c2}`,
        },
        solutionStepsMd: [
          `Vì $\\lambda_1 = ${l1} \\ne \\lambda_2 = ${l2}$ ⇒ theo Định lý 1, $\\{\\mathbf{u}, \\mathbf{v}\\}$ độc lập tuyến tính (tạo cơ sở của $\\mathbb{R}^2$).`,
          `Giải $c_1(1, 1)^T + c_2(1, -1)^T = (${x0[0]}, ${x0[1]})^T \\implies c_1 = ${c1},\\ c_2 = ${c2}$.`,
          `Áp dụng công thức nghiệm sai phân: $\\mathbf{x}_k = ${c1} \\cdot ${l1Pow}\\mathbf{u} ${term2}$.`,
        ],
      };
    },
  },

  pagerank_2node: {
    hint: "Lập ma trận chuyển theo cột (tổng mỗi cột bằng $1$), giải hệ $(A - I)\\mathbf{p} = \\mathbf{0}$ ứng với $\\lambda = 1$ rồi chuẩn hóa $p_1 + p_2 = 1$.",
    generate() {
      const variants = [
        { qStr: "0.2", qPct: 20, sStr: "0.8", sPct: 80, num: 1, den: 5 },
        { qStr: "0.25", qPct: 25, sStr: "0.75", sPct: 75, num: 1, den: 4 },
        { qStr: "0.4", qPct: 40, sStr: "0.6", sPct: 60, num: 2, den: 5 },
        { qStr: "0.5", qPct: 50, sStr: "0.5", sPct: 50, num: 1, den: 2 },
        { qStr: "0.6", qPct: 60, sStr: "0.4", sPct: 40, num: 3, den: 5 },
        { qStr: "0.8", qPct: 80, sStr: "0.2", sPct: 20, num: 4, den: 5 },
      ];
      const v = pick(variants);
      const sumDen = v.num + v.den;
      const g1 = gcd(v.num, sumDen);
      const g2 = gcd(v.den, sumDen);
      const p1Frac = `${v.num / g1}/${sumDen / g1}`;
      const p2Frac = `${v.den / g2}/${sumDen / g2}`;
      return {
        promptMd: `Xét mạng 2 trang web: Trang 1 trỏ sang Trang 2 ($100\\%$), Trang 2 trỏ về Trang 1 ($${v.qPct}\\%$) và tự trỏ chính nó ($${v.sPct}\\%$). Tìm vector thứ hạng ổn định $\\mathbf{p}$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập vector p = (p₁, p₂) hoặc phân số p₁:",
          placeholder: "vd: 1/3, 2/3 hoặc 1/3",
          accepted: [p1Frac, `${p1Frac},${p2Frac}`, `(${p1Frac},${p2Frac})`, `${p1Frac} ${p2Frac}`],
          answerDisplay: `p = (${p1Frac}, ${p2Frac})ᵀ`,
        },
        solutionStepsMd: [
          `Lập ma trận chuyển theo cột (tổng mỗi cột bằng $1$): $A = \\begin{bmatrix} 0 & ${v.qStr} \\\\ 1 & ${v.sStr} \\end{bmatrix}$.`,
          `Giải $(A - I)\\mathbf{p} = \\mathbf{0} \\implies -p_1 + ${v.qStr}p_2 = 0 \\implies p_1 = \\frac{${v.num}}{${v.den}}p_2$.`,
          `Chuẩn hóa $p_1 + p_2 = 1 \\implies \\frac{${sumDen}}{${v.den}}p_2 = 1 \\implies \\mathbf{p} = (${p1Frac},\\ ${p2Frac})^T$.`,
        ],
      };
    },
  },

  poly_eigenvalue: {
    hint: "Dùng quy tắc ánh xạ đa thức giá trị riêng $p(\\lambda)$: thay trực tiếp $\\lambda$ vào biểu thức đa thức của ma trận và kiểm tra $p(\\lambda) = 0$.",
    generate() {
      const useCubic = Math.random() < 0.5;
      if (useCubic) {
        const lam = pick([-2, -1, 2, 3]);
        const b = pick([-3, -2, -1, 1, 2, 3]);
        const c = -(lam * lam * lam + b * lam);
        const polyA = `A^3${signedTerm(b, "A")}${signedTerm(c, "I")}`;
        const polyT = `t^3${signedTerm(b, "t")}${signedTerm(c, "")}`;
        const evalStr = `${lam < 0 ? `(${lam})^3` : `${lam}^3`}${signedTerm(b, `\\cdot ${lam < 0 ? `(${lam})` : lam}`)}${signedTerm(c, "")}`;
        return {
          promptMd: `Biết ma trận $A$ có một giá trị riêng $\\lambda = ${lam}$. Chứng minh ma trận $B = ${polyA}$ không khả nghịch.`,
          hintMd: this.hint,
          quickCheck: {
            type: "text",
            prompt: `Tính giá trị riêng p(${lam}) của ma trận B:`,
            placeholder: "Nhập số...",
            accepted: ["0"],
            answerDisplay: `p(${lam}) = 0 ⇒ det(B) = 0`,
          },
          solutionStepsMd: [
            `Áp dụng quy tắc ánh xạ đa thức với $p(t) = ${polyT}$: $B = p(A)$ có giá trị riêng là $p(${lam}) = ${evalStr} = 0$.`,
            `Vì $B$ có giá trị riêng bằng $0 \\implies \\det(B) = 0 \\implies B$ **không khả nghịch**.`,
          ],
        };
      }
      const lam = pick([-3, -2, -1, 2, 3, 4]);
      const b = pick([-4, -3, -2, -1, 1, 2, 3, 4]);
      const c = -(lam * lam + b * lam);
      const polyA = `A^2${signedTerm(b, "A")}${signedTerm(c, "I")}`;
      const polyT = `t^2${signedTerm(b, "t")}${signedTerm(c, "")}`;
      const evalStr = `${lam < 0 ? `(${lam})^2` : `${lam}^2`}${signedTerm(b, `\\cdot ${lam < 0 ? `(${lam})` : lam}`)}${signedTerm(c, "")}`;
      return {
        promptMd: `Biết ma trận $A$ có một giá trị riêng $\\lambda = ${lam}$. Chứng minh ma trận $B = ${polyA}$ không khả nghịch.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: `Tính giá trị riêng p(${lam}) của ma trận B:`,
          placeholder: "Nhập số...",
          accepted: ["0"],
          answerDisplay: `p(${lam}) = 0 ⇒ det(B) = 0`,
        },
        solutionStepsMd: [
          `Áp dụng quy tắc ánh xạ đa thức với $p(t) = ${polyT}$: $B = p(A)$ có giá trị riêng là $p(${lam}) = ${evalStr} = 0$.`,
          `Vì $B$ có giá trị riêng bằng $0 \\implies \\det(B) = 0 \\implies B$ **không khả nghịch**.`,
        ],
      };
    },
  },

  charpoly_2x2: {
    hint: "Lập phương trình đặc trưng $\\chi_A(\\lambda) = \\det(\\lambda I - A) = 0$ để tìm $\\lambda_1, \\lambda_2$, rồi thay $\\lambda_1$ vào giải hệ thuần nhất $(\\lambda_1 I - A)\\mathbf{x} = \\mathbf{0}$.",
    generate() {
      const { A, l1, l2, v1 } = buildExactEigenMatrix2x2();
      const tr = l1 + l2;
      const det = l1 * l2;
      const polyExpanded = `\\lambda^2${signedTerm(-tr, "\\lambda")}${signedTerm(det, "")}`;
      const M = [
        [l1 - A[0][0], -A[0][1]],
        [-A[1][0], l1 - A[1][1]],
      ];
      return {
        promptMd: `Cho ma trận $A = ${formatMatrix2x2(A)}$. Tìm tất cả giá trị riêng của $A$ và một cơ sở của không gian riêng $E_{${l1}}(A)$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập hai giá trị riêng λ₁, λ₂ của ma trận A:",
          placeholder: "vd: 3, -7",
          accepted: [`${l1},${l2}`, `${l2},${l1}`, `${l1} ${l2}`, `${l2} ${l1}`],
          answerDisplay: `λ₁ = ${l1}, λ₂ = ${l2}`,
        },
        solutionStepsMd: [
          `Lập đa thức đặc trưng: $\\chi_A(\\lambda) = \\det(\\lambda I - A) = ${polyExpanded} = ${factorBinomial(l1)}${factorBinomial(l2)} = 0 \\implies \\lambda_1 = ${l1},\\ \\lambda_2 = ${l2}$.`,
          `Với $\\lambda_1 = ${l1}$, giải hệ $(${l1}I - A)\\mathbf{x} = ${formatMatrix2x2(M)}\\mathbf{x} = \\mathbf{0} \\implies E_{${l1}}(A) = \\text{span}\\{(${v1[0]}, ${v1[1]})^T\\}$.`,
        ],
      };
    },
  },

  triangular_matrix: {
    hint: "Kiểm tra cấu trúc ma trận tam giác trên/dưới rồi đọc trực tiếp các phần tử trên đường chéo chính theo Định lý 3.",
    generate() {
      const [d1, d2] = pickDistinct([-4, -3, -2, -1, 1, 2, 3, 4, 5, 6], 2);
      const isUpper = Math.random() < 0.65;
      const u12 = randInt(-6, 6) || 3;
      const u13 = randInt(-6, 6) || -2;
      const u23 = randInt(-6, 6) || 4;
      const mat = isUpper
        ? `\\begin{bmatrix} ${d1} & ${u12} & ${u13} \\\\ 0 & ${d1} & ${u23} \\\\ 0 & 0 & ${d2} \\end{bmatrix}`
        : `\\begin{bmatrix} ${d1} & 0 & 0 \\\\ ${u12} & ${d2} & 0 \\\\ ${u13} & ${u23} & ${d1} \\end{bmatrix}`;
      const kindLabel = isUpper ? "tam giác trên" : "tam giác dưới";
      const diagList = isUpper ? `${d1},\\ ${d1},\\ ${d2}` : `${d1},\\ ${d2},\\ ${d1}`;
      return {
        promptMd: `Xác định tất cả giá trị riêng và bội đại số của ma trận $T = ${mat}$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập các giá trị riêng phân biệt của T:",
          placeholder: "vd: 3, -1",
          accepted: [`${d1},${d2}`, `${d2},${d1}`, `${d1} ${d2}`, `${d2} ${d1}`],
          answerDisplay: `λ₁ = ${d1} (bội 2), λ₂ = ${d2} (bội 1)`,
        },
        solutionStepsMd: [
          `$T$ là ma trận **${kindLabel}** ⇒ các phần tử trên đường chéo chính là $${diagList}$.`,
          `Kết luận: $\\lambda_1 = ${d1}$ (bội đại số $2$) và $\\lambda_2 = ${d2}$ (bội đại số $1$).`,
        ],
      };
    },
  },

  similarity_counterexample: {
    hint: "Nhận xét $B = cI$ nên $P^{-1}BP = cI$ với mọi ma trận khả nghịch $P$ — từ đó bác bỏ khả năng đồng dạng.",
    generate() {
      const c = pick([-5, -3, -2, 2, 3, 4, 5]);
      const k = pick([-3, -2, -1, 1, 2, 3, 4]);
      const A = [[c, k], [0, c]];
      const B = [[c, 0], [0, c]];
      return {
        promptMd: `Xét hai ma trận $A = ${formatMatrix2x2(A)}$ và $B = ${formatMatrix2x2(B)}$. Chúng có cùng đa thức đặc trưng không và có đồng dạng không?`,
        hintMd: this.hint,
        quickCheck: {
          type: "mcq",
          prompt: "Kết luận nhanh: A và B có đồng dạng không?",
          options: ["Có đồng dạng", "Không đồng dạng"],
          correctOption: "Không đồng dạng",
          answerDisplay: `Không đồng dạng (vì B = ${c}I)`,
        },
        solutionStepsMd: [
          `Cả hai đều là ma trận tam giác nên cùng có đa thức đặc trưng $\\chi(\\lambda) = ${factorBinomial(c)}^2$.`,
          `Tuy nhiên $B = ${c}I$, nên với mọi ma trận khả nghịch $P$ ta luôn có $P^{-1}BP = P^{-1}(${c}I)P = ${c}I \\ne A$ ⇒ **không đồng dạng**.`,
        ],
      };
    },
  },

  trace_det_companion: {
    hint: "Dùng Vieta cho ma trận: $\\text{tr}(A) = \\sum \\lambda_i$, $\\det(A) = \\prod \\lambda_i$; với ma trận đồng hành, hàng cuối $(a, b, c)$ ứng với $\\chi(\\lambda) = \\lambda^3 - c\\lambda^2 - b\\lambda - a$.",
    generate() {
      const { A, l1, l2 } = buildExactEigenMatrix2x2();
      const tr = l1 + l2;
      const det = l1 * l2;
      const a = pick([-5, -3, -2, 2, 3, 4, 6]);
      const b = pick([-6, -4, -1, 2, 3, 5]);
      const c = pick([-4, -2, 1, 3, 4, 5]);
      const chiComp = `\\lambda^3${signedTerm(-c, "\\lambda^2")}${signedTerm(-b, "\\lambda")}${signedTerm(-a, "")}`;
      return {
        promptMd: `Kiểm tra nhanh cặp nghiệm $\\lambda_1 = ${l1},\\ \\lambda_2 = ${l2}$ của $A = ${formatMatrix2x2(A)}$ và lập ma trận đồng hành bậc 3 có $\\chi(\\lambda) = ${chiComp}$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập hàng cuối (a, b, c) của ma trận đồng hành:",
          placeholder: "vd: 6, 5, 4",
          accepted: [`${a},${b},${c}`, `(${a},${b},${c})`, `${a} ${b} ${c}`],
          answerDisplay: `(a, b, c) = (${a}, ${b}, ${c})`,
        },
        solutionStepsMd: [
          `Phép thử 3 giây: $\\text{tr}(A) = ${A[0][0]} + (${A[1][1]}) = ${tr} = ${l1} + (${l2})$ và $\\det(A) = ${det} = ${l1} \\times (${l2})$ ⇒ **khớp tuyệt đối**.`,
          `So sánh $\\lambda^3 - c\\lambda^2 - b\\lambda - a$ với $${chiComp}$ ⇒ điền hàng cuối ma trận đồng hành là $(a, b, c) = (${a}, ${b}, ${c})$.`,
        ],
      };
    },
  },
  ch6_weighted_inner: {
    hint: "Tích trong có trọng số $\\sum c_i u_i v_i$ trên $\\mathbb{R}^3$ hợp lệ khi và chỉ khi mọi trọng số $c_i > 0$. Sau đó tính $\\|\\mathbf{u}\\| = \\sqrt{\\langle \\mathbf{u}, \\mathbf{u} \\rangle}$.",
    generate() {
      const c1 = pick([1, 2, 3]);
      const c3 = pick([2, 3, 4, 5]);
      const shift = pick([1, 2, 3, 4]);
      const kVal = shift + pick([2, 3, 4]);
      const c2 = kVal - shift;
      const u = [pick([1, -1, 2]), pick([1, -2, 2]), pick([1, -1])];
      const normSq = c1 * u[0] * u[0] + c2 * u[1] * u[1] + c3 * u[2] * u[2];
      return {
        promptMd: `Cho biểu thức $\\langle \\mathbf{u}, \\mathbf{v} \\rangle = ${c1}u_1v_1 + (k - ${shift})u_2v_2 + ${c3}u_3v_3$ trên $\\mathbb{R}^3$. Tìm điều kiện của $k$ để đây là một tích trong, và tính $\\|\\mathbf{u}\\|^2$ khi $k = ${kVal},\\ \\mathbf{u} = (${u[0]}, ${u[1]}, ${u[2]})^T$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: `Tính giá trị ‖u‖² khi k = ${kVal}:`,
          placeholder: "vd: 19",
          accepted: [String(normSq)],
          answerDisplay: `k > ${shift}, ‖u‖² = ${normSq} (‖u‖ = √${normSq})`,
        },
        solutionStepsMd: [
          `Điều kiện trọng số dương: $k - ${shift} > 0 \\iff k > ${shift}$.`,
          `Với $k = ${kVal}$ (trọng số $c_2 = ${c2}$): $\\|\\mathbf{u}\\|^2 = ${c1}(${u[0]})^2 + ${c2}(${u[1]})^2 + ${c3}(${u[2]})^2 = ${normSq} \\implies \\|\\mathbf{u}\\| = \\sqrt{${normSq}}$.`,
        ],
      };
    },
  },

  ch6_orth_proj_line: {
    hint: "Tính hệ số chiếu $k = \\frac{\\mathbf{y}\\cdot\\mathbf{u}}{\\mathbf{u}\\cdot\\mathbf{u}}$, suy ra $\\hat{\\mathbf{y}} = k\\mathbf{u}$ và $\\mathbf{z} = \\mathbf{y} - \\hat{\\mathbf{y}}$ (kiểm tra $\\mathbf{z}\\cdot\\mathbf{u} = 0$).",
    generate() {
      const u = pick([[2, 1], [3, 1], [1, 2], [4, 2], [2, -1]]);
      const perp = [-u[1], u[0]];
      const k = pick([1, 2, 3, -1, -2]);
      const t = pick([1, -1, 2]);
      const yhat = [k * u[0], k * u[1]];
      const z = [t * perp[0], t * perp[1]];
      const y = [yhat[0] + z[0], yhat[1] + z[1]];
      const uu = u[0] * u[0] + u[1] * u[1];
      const yu = y[0] * u[0] + y[1] * u[1];
      const distSq = z[0] * z[0] + z[1] * z[1];
      return {
        promptMd: `Cho $\\mathbf{y} = (${y[0]}, ${y[1]})^T$ và $\\mathbf{u} = (${u[0]}, ${u[1]})^T$. Tìm hình chiếu trực giao $\\hat{\\mathbf{y}}$ lên $L = \\text{Span}\\{\\mathbf{u}\\}$, thành phần vuông góc $\\mathbf{z} = \\mathbf{y} - \\hat{\\mathbf{y}}$ và khoảng cách $\\text{dist}(\\mathbf{y}, L)$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập tọa độ hình chiếu ŷ = (a, b):",
          placeholder: "vd: 8, 4",
          accepted: [`${yhat[0]},${yhat[1]}`, `(${yhat[0]},${yhat[1]})`, `${yhat[0]} ${yhat[1]}`],
          answerDisplay: `ŷ = (${yhat[0]}, ${yhat[1]})ᵀ, z = (${z[0]}, ${z[1]})ᵀ, dist = √${distSq}`,
        },
        solutionStepsMd: [
          `Tính $\\mathbf{y}\\cdot\\mathbf{u} = ${yu}$ và $\\mathbf{u}\\cdot\\mathbf{u} = ${uu} \\implies k = \\frac{${yu}}{${uu}} = ${k}$.`,
          `Hình chiếu: $\\hat{\\mathbf{y}} = ${k}(${u[0]}, ${u[1]})^T = (${yhat[0]}, ${yhat[1]})^T$; thành phần vuông góc: $\\mathbf{z} = (${z[0]}, ${z[1]})^T$.`,
          `Khoảng cách: $\\text{dist}(\\mathbf{y}, L) = \\|\\mathbf{z}\\| = \\sqrt{${distSq}}$.`,
        ],
      };
    },
  },

  ch6_gram_schmidt_2: {
    hint: "Giữ $\\mathbf{w}_1 = \\mathbf{v}_1$, sau đó trừ đi hình chiếu lên $\\mathbf{w}_1$: $\\mathbf{w}_2 = \\mathbf{v}_2 - \\frac{\\mathbf{v}_2\\cdot\\mathbf{w}_1}{\\mathbf{w}_1\\cdot\\mathbf{w}_1}\\mathbf{w}_1$.",
    generate() {
      const bases = [
        { w1: [1, 1, 1], w2: [0, -1, 1], c: pick([1, 2, -1]) },
        { w1: [1, 0, 1], w2: [1, 1, -1], c: pick([1, 2, -2]) },
        { w1: [1, -1, 0], w2: [1, 1, 1], c: pick([1, 2, -1]) },
        { w1: [1, 1, 0], w2: [1, -1, 2], c: pick([1, -1, 2]) },
      ];
      const { w1, w2, c } = pick(bases);
      const v2 = [w2[0] + c * w1[0], w2[1] + c * w1[1], w2[2] + c * w1[2]];
      const w1Sq = w1[0] * w1[0] + w1[1] * w1[1] + w1[2] * w1[2];
      const dot = v2[0] * w1[0] + v2[1] * w1[1] + v2[2] * w1[2];
      return {
        promptMd: `Áp dụng Gram-Schmidt cho hai vector $\\mathbf{v}_1 = (${w1.join(", ")})^T$ và $\\mathbf{v}_2 = (${v2.join(", ")})^T$ trong $\\mathbb{R}^3$. Tìm vector trực giao $\\mathbf{w}_2$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập tọa độ w₂ = (a, b, c):",
          placeholder: "vd: 0, -1, 1",
          accepted: [w2.join(","), `(${w2.join(",")})`, w2.join(" ")],
          answerDisplay: `w₂ = (${w2.join(", ")})ᵀ`,
        },
        solutionStepsMd: [
          `Chọn $\\mathbf{w}_1 = \\mathbf{v}_1 = (${w1.join(", ")})^T$ có $\\|\\mathbf{w}_1\\|^2 = ${w1Sq}$ và $\\mathbf{v}_2\\cdot\\mathbf{w}_1 = ${dot}$.`,
          `Tính $\\mathbf{w}_2 = \\mathbf{v}_2 - \\frac{${dot}}{${w1Sq}}\\mathbf{w}_1 = (${v2.join(", ")})^T - (${c})(${w1.join(", ")})^T = (${w2.join(", ")})^T$ (kiểm tra $\\mathbf{w}_2\\cdot\\mathbf{w}_1 = 0$).`,
        ],
      };
    },
  },

  ch6_regression_centered: {
    hint: "Vì $\\sum x_i = 0$ nên hai cột của ma trận thiết kế $X$ trực giao ⇒ $\\hat{\\beta}_0 = \\frac{\\sum y_i}{n}$ và $\\hat{\\beta}_1 = \\frac{\\sum x_i y_i}{\\sum x_i^2}$.",
    generate() {
      const xs = [-3, -1, 1, 3]; // sum x = 0, sum x^2 = 20
      const b0 = pick([2, 3, 4, 5]);
      const b1 = pick([0.5, 1, 1.5, -0.5, -1]);
      // Choose zero-sum residual orthogonal to both [1,1,1,1] and [-3,-1,1,3]: e = [1, -3, 3, -1] * 0.5
      const e = [1, -3, 3, -1];
      const ys = xs.map((x, idx) => b0 + b1 * x + e[idx] * 0.5);
      const sumY = ys.reduce((a, b) => a + b, 0);
      const sumXY = xs.reduce((acc, x, idx) => acc + x * ys[idx], 0);
      const pts = xs.map((x, idx) => `(${x}, ${ys[idx]})`).join(",\\ ");
      const b1FracMap = { "0.5": "1/2", "-0.5": "-1/2", "1.5": "3/2" };
      const b1Frac = b1FracMap[String(b1)];
      const accepted = [`${b0},${b1}`, `(${b0},${b1})`, `${b0} ${b1}`];
      if (b1Frac) {
        accepted.push(`${b0},${b1Frac}`, `(${b0},${b1Frac})`, `${b0} ${b1Frac}`);
      }
      return {
        promptMd: `Tìm đường thẳng hồi quy bình phương nhỏ nhất $y = \\beta_0 + \\beta_1 x$ khớp với $4$ điểm dữ liệu $${pts}$.`,
        hintMd: this.hint,
        quickCheck: {
          type: "text",
          prompt: "Nhập cặp hệ số (β̂₀, β̂₁):",
          placeholder: "vd: 3, 1",
          accepted,
          answerDisplay: `y = ${b0} ${b1 >= 0 ? "+" : "-"} ${Math.abs(b1)}x`,
        },
        solutionStepsMd: [
          `Vì $\\sum x_i = 0$ và $\\sum x_i^2 = 20$ nên $X^T X = \\begin{bmatrix} 4 & 0 \\\\ 0 & 20 \\end{bmatrix}$ là ma trận đường chéo.`,
          `Tính $X^T\\mathbf{y} = \\begin{bmatrix} ${sumY} \\\\ ${sumXY} \\end{bmatrix} \\implies \\hat{\\beta}_0 = \\frac{${sumY}}{4} = ${b0},\\ \\hat{\\beta}_1 = \\frac{${sumXY}}{20} = ${b1}$.`,
          `Phương trình đường thẳng hồi quy: **$y = ${b0} ${b1 >= 0 ? "+" : "-"} ${Math.abs(b1)}x$**.`,
        ],
      };
    },
  },
  ch4_span_param_h: {
    generate() {
      const c1 = pick([-2, -1, 1, 2]);
      const c2 = pick([-2, -1, 1, 2]);
      const y1 = c1 + 2 * c2;
      const y2 = -c1 + c2;
      const h = 2 * c1 + 5 * c2;
      return {
        promptMd: `Tìm tất cả giá trị thực của $h$ để vector $\\mathbf{y} = (${y1}, ${y2}, h)^T$ thuộc không gian bao tuyến tính $\\text{Span}\\{\\mathbf{v}_1, \\mathbf{v}_2, \\mathbf{v}_3\\}$ với $\\mathbf{v}_1 = (1, -1, 2)^T$, $\\mathbf{v}_2 = (2, 1, 5)^T$ và $\\mathbf{v}_3 = (-3, -3, -8)^T$.`,
        hint: "Lập ma trận mở rộng [v₁ v₂ v₃ | y] và khử Gauss; tìm điều kiện của h để hàng cuối toàn 0 ở vế trái có vế phải bằng 0.",
        quickCheck: {
          type: "text",
          prompt: "Nhập giá trị h để hệ nhất quán:",
          placeholder: "vd: 12",
          accepted: [String(h), `h=${h}`],
          answerDisplay: `h = ${h}`,
        },
        solutionStepsMd: [
          `Lập ma trận mở rộng $[\\mathbf{v}_1\\ \\mathbf{v}_2\\ \\mathbf{v}_3 \\mid \\mathbf{y}] = \\begin{bmatrix} 1 & 2 & -3 & ${y1} \\\\ -1 & 1 & -3 & ${y2} \\\\ 2 & 5 & -8 & h \\end{bmatrix}$.`,
          `Biến đổi dòng: $R_2 \\leftarrow R_2 + R_1 \\implies [0,\\ 3,\\ -6,\\ ${y1 + y2}]$, và $R_3 \\leftarrow R_3 - 2R_1 \\implies [0,\\ 1,\\ -2,\\ h - ${2 * y1}]$.`,
          `Khử tiếp $R_3 \\leftarrow 3R_3 - R_2 \\implies \\big[0,\\ 0,\\ 0,\\ 3h - ${3 * h}\\big]$. Hệ có nghiệm $\\iff 3h - ${3 * h} = 0 \\iff$ **$h = ${h}$** (với $\\mathbf{y} = ${c1}\\mathbf{v}_1 ${c2 >= 0 ? "+" : "-"} ${Math.abs(c2)}\\mathbf{v}_2$).`,
        ],
      };
    },
  },
  ch4_rank_nullity: {
    generate() {
      const m = pick([4, 5, 6]);
      const n = pick([7, 8, 9]);
      const r = m - randInt(0, 2);
      const nullity = n - r;
      const nulAT = m - r;
      return {
        promptMd: `Cho ma trận thực $A$ cỡ $${m} \\times ${n}$ có không gian hạch thỏa mãn $\\dim\\text{Nul}(A) = ${nullity}$. Hãy tính cặp số chiều $\\big(\\text{rank}(A),\\ \\dim\\text{Nul}(A^T)\\big)$.`,
        hint: "Áp dụng Định lý Hạng - Số khuyết: rank(A) + dim Nul(A) = n (số cột), và rank(A) + dim Nul(Aᵀ) = m (số hàng).",
        quickCheck: {
          type: "text",
          prompt: "Nhập cặp (rank(A), dim Nul(Aᵀ)):",
          placeholder: "vd: 4, 1",
          accepted: [`${r},${nulAT}`, `(${r},${nulAT})`, `${r} ${nulAT}`],
          answerDisplay: `(${r}, ${nulAT})`,
        },
        solutionStepsMd: [
          `Ma trận $A$ có $m = ${m}$ hàng và $n = ${n}$ cột.`,
          `Áp dụng Định lý Hạng - Số khuyết cho $A$: $\\text{rank}(A) = n - \\dim\\text{Nul}(A) = ${n} - ${nullity} = ${r}$.`,
          `Áp dụng cho ma trận chuyển vị $A^T$ (cỡ $${n} \\times ${m}$): $\\dim\\text{Nul}(A^T) = m - \\text{rank}(A) = ${m} - ${r} = ${nulAT}$. Vậy cặp cần tìm là **$(${r},\\ ${nulAT})$**.`,
        ],
      };
    },
  },
  ch4_coord_oblique: {
    generate() {
      const basis = pick([
        { b1: [2, 1], b2: [-1, 1], det: 3 },
        { b1: [1, 2], b2: [1, -1], det: -3 },
        { b1: [3, 1], b2: [2, 1], det: 1 },
      ]);
      const c1 = pick([-3, -2, -1, 1, 2, 3]);
      const c2 = pick([-3, -2, -1, 1, 2, 3]);
      const x1 = c1 * basis.b1[0] + c2 * basis.b2[0];
      const x2 = c1 * basis.b1[1] + c2 * basis.b2[1];
      return {
        promptMd: `Trong $\\mathbb{R}^2$, cho cơ sở có thứ tự $\\mathcal{B} = (\\mathbf{b}_1, \\mathbf{b}_2)$ với $\\mathbf{b}_1 = (${basis.b1[0]}, ${basis.b1[1]})^T$, $\\mathbf{b}_2 = (${basis.b2[0]}, ${basis.b2[1]})^T$ và vector $\\mathbf{x} = (${x1}, ${x2})^T$. Hãy tìm vector tọa độ $[\\mathbf{x}]_{\\mathcal{B}}$.`,
        hint: "Giải hệ phương trình P_B [x]_B = x, tức tìm c₁, c₂ sao cho c₁ b₁ + c₂ b₂ = x.",
        quickCheck: {
          type: "text",
          prompt: "Nhập vector tọa độ [x]_B (c₁, c₂):",
          placeholder: "vd: 3, 2",
          accepted: [`${c1},${c2}`, `(${c1},${c2})`, `${c1} ${c2}`],
          answerDisplay: `[x]_B = (${c1}, ${c2})ᵀ`,
        },
        solutionStepsMd: [
          `Lập ma trận chuyển tọa độ $P_{\\mathcal{B}} = \\begin{bmatrix} ${basis.b1[0]} & ${basis.b2[0]} \\\\ ${basis.b1[1]} & ${basis.b2[1]} \\end{bmatrix}$ ($\\det P_{\\mathcal{B}} = ${basis.det} \\ne 0$).`,
          `Giải hệ $c_1 \\begin{bmatrix} ${basis.b1[0]} \\\\ ${basis.b1[1]} \\end{bmatrix} + c_2 \\begin{bmatrix} ${basis.b2[0]} \\\\ ${basis.b2[1]} \\end{bmatrix} = \\begin{bmatrix} ${x1} \\\\ ${x2} \\end{bmatrix}$ thu được $c_1 = ${c1},\\ c_2 = ${c2}$.`,
          `Vậy **$[\\mathbf{x}]_{\\mathcal{B}} = (${c1},\\ ${c2})^T$** (kiểm tra lại: $${c1}\\mathbf{b}_1 ${c2 >= 0 ? "+" : "-"} ${Math.abs(c2)}\\mathbf{b}_2 = (${x1}, ${x2})^T$).`,
        ],
      };
    },
  },
  ch4_change_basis_2x2: {
    generate() {
      const C = pick([
        [1, 2, 1, 3],
        [2, 1, 1, 1],
        [1, 1, 1, 2],
        [3, 2, 1, 1],
      ]); // det(C) = +1
      const M = pick([
        [2, 1, 1, 2],
        [3, 2, -1, 1],
        [4, 3, -2, -1],
        [2, -1, 3, -1],
        [5, 2, -3, -1],
      ]);
      // B = C * M
      const b11 = C[0] * M[0] + C[1] * M[2];
      const b12 = C[0] * M[1] + C[1] * M[3];
      const b21 = C[2] * M[0] + C[3] * M[2];
      const b22 = C[2] * M[1] + C[3] * M[3];
      return {
        promptMd: `Tìm ma trận chuyển cơ sở $P_{\\mathcal{C} \\leftarrow \\mathcal{B}}$ trong $\\mathbb{R}^2$ với $\\mathcal{B} = \\big((${b11}, ${b21})^T,\\ (${b12}, ${b22})^T\\big)$ và $\\mathcal{C} = \\big((${C[0]}, ${C[2]})^T,\\ (${C[1]}, ${C[3]})^T\\big)$.`,
        hint: "Xếp đúng thứ tự cơ sở ĐÍCH bên trái: [P_C | P_B] và khử Gauss-Jordan về [I₂ | P_{C←B}] (hoặc tính P_C⁻¹ P_B).",
        quickCheck: {
          type: "text",
          prompt: "Nhập 4 phần tử P_{C←B} theo hàng (m₁₁, m₁₂, m₂₁, m₂₂):",
          placeholder: "vd: 2, 1, 1, 2",
          accepted: [
            `${M[0]},${M[1]},${M[2]},${M[3]}`,
            `${M[0]} ${M[1]} ${M[2]} ${M[3]}`,
            `[[${M[0]},${M[1]}],[${M[2]},${M[3]}]]`,
          ],
          answerDisplay: `[[${M[0]}, ${M[1]}], [${M[2]}, ${M[3]}]]`,
        },
        solutionStepsMd: [
          `Lập ma trận $P_{\\mathcal{C}} = ${formatMatrix2x2([[C[0], C[1]], [C[2], C[3]]])}$ (có $\\det P_{\\mathcal{C}} = 1$) và $P_{\\mathcal{B}} = ${formatMatrix2x2([[b11, b12], [b21, b22]])}$.`,
          `Nghịch đảo $P_{\\mathcal{C}}^{-1} = ${formatMatrix2x2([[C[3], -C[1]], [-C[2], C[0]]])}$, hoặc khử Gauss-Jordan $\\big[P_{\\mathcal{C}} \\mid P_{\\mathcal{B}}\\big] \\sim \\big[I_2 \\mid P_{\\mathcal{C} \\leftarrow \\mathcal{B}}\\big]$.`,
          `Tính $P_{\\mathcal{C} \\leftarrow \\mathcal{B}} = P_{\\mathcal{C}}^{-1} P_{\\mathcal{B}} = $ **$${formatMatrix2x2([[M[0], M[1]], [M[2], M[3]]])}$** (kiểm tra cột 1: $${M[0]}\\mathbf{c}_1 ${M[2] >= 0 ? "+" : "-"} ${Math.abs(M[2])}\\mathbf{c}_2 = (${b11}, ${b21})^T = \\mathbf{b}_1$).`,
        ],
      };
    },
  },
  ch4_dsp_filter: {
    generate() {
      const pair = pick([
        [3, 2],
        [4, 3],
        [5, 4],
        [5, 2],
        [5, 3],
        [7, 3],
        [6, 5],
      ]);
      const [a, b] = pair;
      return {
        promptMd: `Trên không gian tín hiệu hai phía $\\mathcal{S} = \\mathbb{R}^{\\mathbb{Z}}$, cho bộ lọc LTI $T = ${a}I - ${b}S$ (với $(Sx)_k = x_{k-1}$). Tìm hằng số $r \\ne 0$ sao cho tín hiệu hàm mũ $x_k = r^k$ thuộc $\\text{Ker}(T)$.`,
        hint: "Thay x_k = r^k và (Sx)_k = r^{k-1} vào phương trình a x_k - b x_{k-1} = 0 rồi rút r^{k-1} làm thừa số chung.",
        quickCheck: {
          type: "text",
          prompt: "Nhập cơ số r (dạng phân số a/b):",
          placeholder: "vd: 2/3",
          accepted: [`${b}/${a}`, `r=${b}/${a}`],
          answerDisplay: `r = ${b}/${a}`,
        },
        solutionStepsMd: [
          `Thay $x_k = r^k$ vào $(Tx)_k = ${a}x_k - ${b}x_{k-1} = 0$:`,
          `$${a}r^k - ${b}r^{k-1} = r^{k-1}(${a}r - ${b}) = 0 \\iff ${a}r - ${b} = 0$.`,
          `Vậy cơ số mũ bị triệt tiêu là **$r = \\frac{${b}}{${a}}$**, tức $\\text{Ker}(T) = \\text{Span}\\left\\{\\left(\\left(\\frac{${b}}{${a}}\\right)^k\\right)_{k\\in\\mathbb{Z}}\\right\\}$ trên $\\mathcal{S}$ (và $\\{\\mathbf{0}\\}$ trên $\\mathcal{S}_f$).`,
        ],
      };
    },
  },
};

export function matchExampleGenerator(topicTitle, promptText = "") {
  const title = (topicTitle || "").toLowerCase();
  const combined = `${title} ${(promptText || "").toLowerCase()}`;

  // Chapter 4 specific generators (matched purely on non-KaTeX text so DOM spans never interfere)
  if (/(định lý 1: không gian bao tuyến tính|thuộc không gian bao tuyến tính)/.test(combined)) return "ch4_span_param_h";
  if (/(hạng - số khuyết.*ma trận cỡ|tính số chiều từ dạng tham số)/.test(combined)) return "ch4_rank_nullity";
  if (/(định nghĩa 9 & định lý 6–7: vector tọa độ)/.test(combined)) return "ch4_coord_oblique";
  if (/(tìm ma trận chuyển cơ sở)/.test(combined)) return "ch4_change_basis_2x2";
  if (/(bộ lọc sai phân & cách tìm)/.test(combined)) return "ch4_dsp_filter";

  // Chapter 5 specific generators (strictly scoped so they never leak into other chapters)
  if (/(ánh xạ đa thức|p\(a\)|không khả nghịch.*a\^)/.test(combined)) return "poly_eigenvalue";
  if (/(pagerank|trang web)/.test(combined)) return "pagerank_2node";
  if (/(phương trình sai phân|x_k = a\^k)/.test(combined)) return "difference_equation";
  if (/(giá trị riêng.*vector riêng.*không gian riêng|kiểm tra.*vector riêng)/.test(combined)) return "check_eigenvector";
  if (/(ma trận tam giác)/.test(combined)) return "triangular_matrix";
  if (/(ma trận đồng dạng|đồng dạng.*định lý 4)/.test(combined)) return "similarity_counterexample";
  if (/(vết|trace|đồng hành|phép thử 3 giây)/.test(combined)) return "trace_det_companion";
  if (/(phương trình đặc trưng)/.test(combined)) return "charpoly_2x2";

  // Chapter 6 specific generators
  if (/(không gian tích trong tổng quát|tìm tham số trọng số)/.test(combined)) return "ch6_weighted_inner";
  if (/(hình chiếu trực giao lên đường thẳng|chiếu trực giao lên đường thẳng)/.test(combined)) return "ch6_orth_proj_line";
  if (/(quá trình trực giao hóa & trực chuẩn hóa gram-schmidt|gram-schmidt trên)/.test(combined)) return "ch6_gram_schmidt_2";
  if (/(đường thẳng hồi quy|đường thẳng bình phương nhỏ nhất)/.test(combined)) return "ch6_regression_centered";

  return null;
}

export function getHintForExample(generatorKey, topicTitle = "") {
  if (generatorKey && GENERATORS[generatorKey]) {
    return GENERATORS[generatorKey].hint;
  }
  const cleanTitle = String(topicTitle || "").trim();
  return cleanTitle
    ? `Áp dụng trực tiếp định nghĩa, công thức cốt lõi và các bước trong mục "${cleanTitle}".`
    : "Áp dụng trực tiếp công thức cốt lõi và quy trình giải ở hai khối phía trên.";
}

export function generateExampleVariant(generatorKey, previousPrompt = "") {
  const gen = GENERATORS[generatorKey];
  if (!gen) return null;
  let result = gen.generate();
  for (let tries = 0; tries < 5 && result.promptMd === previousPrompt; tries += 1) {
    result = gen.generate();
  }
  return result;
}

export function getInitialQuickCheck(generatorKey) {
  const defaults = {
    check_eigenvector: {
      type: "text",
      prompt: "u là vector riêng ứng với giá trị riêng λ bằng bao nhiêu?",
      placeholder: "vd: -4",
      accepted: ["-4", "lambda=-4", "λ=-4"],
      answerDisplay: "λ = -4 (v không phải vector riêng)",
    },
    difference_equation: {
      type: "text",
      prompt: "Nhập cặp hệ số (c₁, c₂) thỏa mãn x₀ = c₁u + c₂v:",
      placeholder: "vd: 3, 2",
      accepted: ["3,2", "(3,2)", "3 2"],
      answerDisplay: "c₁ = 3, c₂ = 2",
    },
    pagerank_2node: {
      type: "text",
      prompt: "Nhập vector p = (p₁, p₂) hoặc phân số p₁:",
      placeholder: "vd: 1/3, 2/3 hoặc 1/3",
      accepted: ["1/3", "1/3,2/3", "(1/3,2/3)", "1/3 2/3"],
      answerDisplay: "p = (1/3, 2/3)ᵀ",
    },
    poly_eigenvalue: {
      type: "text",
      prompt: "Tính giá trị riêng p(2) của ma trận B:",
      placeholder: "Nhập số...",
      accepted: ["0"],
      answerDisplay: "p(2) = 0 ⇒ det(B) = 0",
    },
    charpoly_2x2: {
      type: "text",
      prompt: "Nhập hai giá trị riêng λ₁, λ₂ của ma trận A:",
      placeholder: "vd: 3, -7",
      accepted: ["3,-7", "-7,3", "3 -7", "-7 3"],
      answerDisplay: "λ₁ = 3, λ₂ = -7",
    },
    triangular_matrix: {
      type: "text",
      prompt: "Nhập các giá trị riêng phân biệt của T:",
      placeholder: "vd: 3, -1",
      accepted: ["3,-1", "-1,3", "3 -1", "-1 3"],
      answerDisplay: "λ₁ = 3 (bội 2), λ₂ = -1 (bội 1)",
    },
    similarity_counterexample: {
      type: "mcq",
      prompt: "Kết luận nhanh: A và B có đồng dạng không?",
      options: ["Có đồng dạng", "Không đồng dạng"],
      correctOption: "Không đồng dạng",
      answerDisplay: "Không đồng dạng (vì B = 2I)",
    },
    trace_det_companion: {
      type: "text",
      prompt: "Nhập hàng cuối (a, b, c) của ma trận đồng hành:",
      placeholder: "vd: 6, 5, 4",
      accepted: ["6,5,4", "(6,5,4)", "6 5 4"],
      answerDisplay: "(a, b, c) = (6, 5, 4)",
    },
    ch6_weighted_inner: {
      type: "text",
      prompt: "Tính giá trị ‖u‖² khi k = 4, u = (1, -2, 1)ᵀ:",
      placeholder: "vd: 19",
      accepted: ["19"],
      answerDisplay: "k > 1, ‖u‖² = 19 (‖u‖ = √19)",
    },
    ch6_orth_proj_line: {
      type: "text",
      prompt: "Nhập tọa độ hình chiếu trực giao ŷ = (a, b):",
      placeholder: "vd: 8, 4",
      accepted: ["8,4", "(8,4)", "8 4"],
      answerDisplay: "ŷ = (8, 4)ᵀ, z = (-1, 2)ᵀ, dist = √5",
    },
    ch6_gram_schmidt_2: {
      type: "text",
      prompt: "Nhập tọa độ vector trực giao thứ hai w₂ = (a, b, c):",
      placeholder: "vd: 0, -1, 1",
      accepted: ["0,-1,1", "(0,-1,1)", "0 -1 1"],
      answerDisplay: "w₂ = (0, -1, 1)ᵀ",
    },
    ch6_regression_centered: {
      type: "text",
      prompt: "Nhập cặp hệ số hồi quy (β̂₀, β̂₁):",
      placeholder: "vd: 3, 0.7",
      accepted: ["3,0.7", "(3,0.7)", "3 0.7", "3,7/10"],
      answerDisplay: "y = 3 + 0.7x",
    },
    ch4_span_param_h: {
      type: "text",
      prompt: "Nhập giá trị h để y ∈ Span:",
      placeholder: "vd: 5",
      accepted: ["5", "h=5"],
      answerDisplay: "h = 5",
    },
    ch4_rank_nullity: {
      type: "text",
      prompt: "Nhập cặp (rank(A), dim Nul(Aᵀ)):",
      placeholder: "vd: 5, 0",
      accepted: ["5,0", "(5,0)", "5 0"],
      answerDisplay: "(5, 0)",
    },
    ch4_coord_oblique: {
      type: "text",
      prompt: "Nhập vector tọa độ [x]_B (c₁, c₂):",
      placeholder: "vd: 3, 2",
      accepted: ["3,2", "(3,2)", "3 2"],
      answerDisplay: "[x]_B = (3, 2)ᵀ",
    },
    ch4_change_basis_2x2: {
      type: "text",
      prompt: "Nhập 4 phần tử P_{C←B} theo hàng (m₁₁, m₁₂, m₂₁, m₂₂):",
      placeholder: "vd: 6, 4, -5, -3",
      accepted: ["6,4,-5,-3", "6 4 -5 -3", "[[6,4],[-5,-3]]"],
      answerDisplay: "[[6, 4], [-5, -3]]",
    },
    ch4_dsp_filter: {
      type: "text",
      prompt: "Với T = 3I - 2S trên S, tín hiệu x_k = r^k thuộc Ker(T) khi r bằng:",
      placeholder: "vd: 2/3",
      accepted: ["2/3", "r=2/3"],
      answerDisplay: "r = 2/3",
    },
  };
  return (generatorKey && defaults[generatorKey]) || null;
}

function normalizeQuickText(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/;/g, ",")
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ");
}

function parseNumToken(tok) {
  const clean = tok.trim();
  if (/^[+-]?\d+(?:\.\d+)?$/.test(clean)) return Number(clean);
  const m = clean.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);
  return null;
}

function parseNumericTuple(str) {
  const inner = String(str || "").trim().replace(/^[([]|[)\]]$/g, "");
  if (!inner) return null;
  const parts = inner.includes(",") ? inner.split(",") : inner.split(/\s+/);
  const nums = parts.map(parseNumToken);
  if (!nums.length || nums.some((n) => n === null || !Number.isFinite(n))) return null;
  return nums;
}

export function evaluateQuickAnswer(spec, rawInput) {
  if (!spec) return { ok: false };
  if (spec.type === "mcq") {
    return { ok: String(rawInput || "").trim() === spec.correctOption };
  }
  const norm = normalizeQuickText(rawInput);
  if (!norm) return { ok: false, empty: true };
  const stripped = norm.replace(/^[([]|[)\]]$/g, "").replace(/\s+/g, "");
  const accepted = (spec.accepted || []).map((a) => normalizeQuickText(a));
  const acceptedCompact = accepted.map((a) => a.replace(/^[([]|[)\]]$/g, "").replace(/\s+/g, ""));
  if (accepted.includes(norm) || acceptedCompact.includes(stripped)) {
    return { ok: true };
  }
  // Numeric tuple equivalence (e.g. "2, 1/2" matches "2, 0.5" or "2 0.5")
  const userTuple = parseNumericTuple(norm);
  if (userTuple) {
    for (const acc of accepted) {
      const accTuple = parseNumericTuple(acc);
      if (
        accTuple &&
        accTuple.length === userTuple.length &&
        accTuple.every((v, i) => Math.abs(v - userTuple[i]) < 1e-6)
      ) {
        return { ok: true };
      }
    }
  }
  return { ok: false };
}
