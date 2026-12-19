// Obsidian-style Pure-SVG Mini Concept Graph Modal (zero external libraries)

import { resolveConceptGraph } from "./content_hydrator.js";
import { escapeHtml } from "./renderer.js";
import { icon } from "./icons.js";
import { trapFocusIn } from "./ui_engine.js";

const GROUP_PALETTE = [
  "#818cf8", // indigo
  "#22d3ee", // cyan
  "#34d399", // emerald
  "#fbbf24", // amber
  "#f472b6", // pink
];

export function hasValidConceptGraph(course) {
  const g = resolveConceptGraph(course);
  return Boolean(g && Array.isArray(g.nodes) && g.nodes.length >= 2 && Array.isArray(g.edges));
}

function layoutNodes(nodes) {
  const W = 900;
  const H = 560;
  const hasExplicit = nodes.every(
    (n) => typeof n.x === "number" && Number.isFinite(n.x) && typeof n.y === "number" && Number.isFinite(n.y)
  );
  let pts;
  if (hasExplicit) {
    pts = nodes.map((n) => ({
      ...n,
      px: Math.max(96, Math.min(W - 96, n.x <= 1 ? n.x * W : n.x)),
      py: Math.max(46, Math.min(H - 46, n.y <= 1 ? n.y * H : n.y)),
    }));
  } else {
    const cx = W / 2;
    const cy = H / 2;
    const rx = 310;
    const ry = 205;
    pts = nodes.map((n, i) => {
      const angle = (i / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
      return {
        ...n,
        px: Math.round(cx + rx * Math.cos(angle)),
        py: Math.round(cy + ry * Math.sin(angle)),
      };
    });
  }

  // Deterministic axis-aligned box repulsion pass so dense graphs never overlap
  const minDx = 186;
  const minDy = 56;
  for (let iter = 0; iter < 28; iter++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i];
        const b = pts[j];
        const dx = b.px - a.px;
        const dy = b.py - a.py;
        const overlapX = minDx - Math.abs(dx);
        const overlapY = minDy - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY <= overlapX * 0.6) {
            const signY = dy === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = (overlapY + 1) * 0.52;
            a.py -= signY * push;
            b.py += signY * push;
          } else {
            const signX = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = (overlapX + 1) * 0.52;
            a.px -= signX * push;
            b.px += signX * push;
          }
          a.px = Math.max(96, Math.min(W - 96, a.px));
          a.py = Math.max(46, Math.min(H - 46, a.py));
          b.px = Math.max(96, Math.min(W - 96, b.px));
          b.py = Math.max(46, Math.min(H - 46, b.py));
        }
      }
    }
  }
  return pts.map((n) => ({ ...n, px: Math.round(n.px), py: Math.round(n.py) }));
}

export function openConceptGraphModal({ course, currentLessonId = "", currentSectionId = "", onNavigate }) {
  if (!hasValidConceptGraph(course)) return;
  document.getElementById("concept-graph-modal")?.remove();

  const graph = resolveConceptGraph(course);
  if (!graph) return;
  const positioned = layoutNodes(graph.nodes);
  const nodeById = Object.fromEntries(positioned.map((n) => [n.id, n]));
  const lessonIds = Array.from(new Set(positioned.map((n) => n.lessonId || "")));
  const lessonColor = (lid) => {
    const idx = Math.max(0, lessonIds.indexOf(lid || ""));
    return GROUP_PALETTE[idx % GROUP_PALETTE.length];
  };

  const neighbors = {};
  positioned.forEach((n) => {
    neighbors[n.id] = new Set([n.id]);
  });
  (graph.edges || []).forEach((e) => {
    if (nodeById[e.from] && nodeById[e.to]) {
      neighbors[e.from].add(e.to);
      neighbors[e.to].add(e.from);
    }
  });

  const edgesSvg = (graph.edges || [])
    .map((e, idx) => {
      const a = nodeById[e.from];
      const b = nodeById[e.to];
      if (!a || !b) return "";
      const mx = (a.px + b.px) / 2;
      const my = (a.py + b.py) / 2;
      const dx = b.px - a.px;
      const dy = b.py - a.py;
      const len = Math.hypot(dx, dy) || 1;
      const bend = ((idx % 2 === 0 ? 1 : -1) * Math.min(28, len * 0.12));
      const cx = mx - (dy / len) * bend;
      const cy = my + (dx / len) * bend;
      const lx = (a.px + 2 * cx + b.px) / 4;
      const ly = (a.py + 2 * cy + b.py) / 4;
      return `
        <g class="cg-edge-group" data-from="${escapeHtml(e.from)}" data-to="${escapeHtml(e.to)}">
          <path class="cg-edge" d="M ${a.px} ${a.py} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.px} ${b.py}"
                marker-end="url(#cg-arrow)" />
          ${
            e.label
              ? `<g class="cg-edge-label" transform="translate(${lx.toFixed(1)}, ${ly.toFixed(1)})">
                   <rect x="-42" y="-10" width="84" height="19" rx="9.5" fill="rgba(15, 23, 42, 0.9)" stroke="rgba(148, 163, 184, 0.28)" stroke-width="0.9"/>
                   <text x="0" y="3" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-weight="600">${escapeHtml(e.label)}</text>
                 </g>`
              : ""
          }
        </g>`;
    })
    .join("");

  const nodesSvg = positioned
    .map((n) => {
      const color = lessonColor(n.lessonId);
      const isCur = n.lessonId === currentLessonId && (!n.sectionId || n.sectionId === currentSectionId);
      const isLesson = n.lessonId === currentLessonId;
      const label = String(n.label || n.id);
      const boxW = Math.max(108, Math.min(182, label.length * 7.2 + 24));
      return `
        <g class="cg-node ${isCur ? "is-current" : isLesson ? "is-same-lesson" : ""}"
           data-node-id="${escapeHtml(n.id)}"
           data-lesson-id="${escapeHtml(n.lessonId || "")}"
           data-section-id="${escapeHtml(n.sectionId || "")}"
           tabindex="0"
           role="button"
           aria-label="Đi tới ${escapeHtml(label)}"
           transform="translate(${n.px}, ${n.py})">
          ${
            isCur
              ? `<rect class="cg-pulse-ring" x="${-boxW / 2 - 5}" y="-23" width="${boxW + 10}" height="46" rx="14" fill="none" stroke="${color}" stroke-width="1.8" />`
              : ""
          }
          <rect class="cg-node-box" x="${-boxW / 2}" y="-18" width="${boxW}" height="36" rx="11"
                fill="rgba(15, 23, 42, 0.94)" stroke="${color}" stroke-width="${isCur ? 2.2 : 1.5}" />
          <circle cx="${-boxW / 2 + 12}" cy="0" r="4" fill="${color}" />
          <text x="6" y="4" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="600">${escapeHtml(label)}</text>
        </g>`;
    })
    .join("");

  const modal = document.createElement("div");
  modal.id = "concept-graph-modal";
  modal.className = "cg-modal-backdrop";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Bản đồ liên kết kiến thức");
  modal.innerHTML = `
    <div class="cg-modal-card" data-lenis-prevent="true">
      <div class="cg-modal-header">
        <div>
          <h2 class="cg-modal-title">🕸️ Bản đồ liên kết kiến thức</h2>
          <p class="cg-modal-sub">${escapeHtml(course.title || "")} · Bấm vào bất kỳ khái niệm nào để nhảy thẳng tới mục bài học</p>
        </div>
        <button type="button" class="icon-btn cg-close-btn" aria-label="Đóng bản đồ">${icon("x")}</button>
      </div>
      <div class="cg-stage">
        <svg class="cg-svg" viewBox="0 0 900 560" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, sans-serif">
          <defs>
            <pattern id="cg-dot-grid" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="rgba(148, 163, 184, 0.18)" />
            </pattern>
            <marker id="cg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="rgba(148, 163, 184, 0.72)" />
            </marker>
          </defs>
          <rect width="900" height="560" fill="#0f172a" rx="14" />
          <rect width="900" height="560" fill="url(#cg-dot-grid)" rx="14" />
          <g class="cg-edges-layer">${edgesSvg}</g>
          <g class="cg-nodes-layer">${nodesSvg}</g>
        </svg>
      </div>
      <div class="cg-modal-footer">
        <span class="cg-legend"><i class="cg-legend-pulse"></i> Vòng sáng là mục bài học hiện tại · Di chuột qua nút để soi các liên kết trực tiếp</span>
        <span class="cg-hint" id="cg-hover-hint">Chọn một nút để mở ngay</span>
      </div>
    </div>`;

  document.body.appendChild(modal);

  let releaseTrap = null;
  const close = () => {
    if (releaseTrap) {
      const rel = releaseTrap;
      releaseTrap = null;
      rel();
    }
    modal.remove();
  };
  releaseTrap = trapFocusIn(modal.querySelector(".cg-modal-card"), {
    initialFocus: modal.querySelector(".cg-close-btn"),
    onEscape: close,
  });
  modal.querySelector(".cg-close-btn")?.addEventListener("click", close);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });

  const hintEl = modal.querySelector("#cg-hover-hint");
  const allNodeEls = Array.from(modal.querySelectorAll(".cg-node"));
  const allEdgeEls = Array.from(modal.querySelectorAll(".cg-edge-group"));

  const applyFocus = (activeId) => {
    if (!activeId) {
      allNodeEls.forEach((el) => el.classList.remove("cg-dimmed", "cg-active"));
      allEdgeEls.forEach((el) => el.classList.remove("cg-dimmed", "cg-edge-active"));
      if (hintEl) hintEl.textContent = "Chọn một nút để mở ngay";
      return;
    }
    const nbrs = neighbors[activeId] || new Set([activeId]);
    const info = nodeById[activeId];
    if (hintEl && info) {
      hintEl.textContent = info.note ? `${info.label}: ${info.note}` : `Nhấn để mở "${info.label}"`;
    }
    allNodeEls.forEach((el) => {
      const nid = el.dataset.nodeId;
      el.classList.toggle("cg-active", nid === activeId);
      el.classList.toggle("cg-dimmed", !nbrs.has(nid));
    });
    allEdgeEls.forEach((el) => {
      const connected = el.dataset.from === activeId || el.dataset.to === activeId;
      el.classList.toggle("cg-edge-active", connected);
      el.classList.toggle("cg-dimmed", !connected);
    });
  };

  allNodeEls.forEach((el) => {
    const nid = el.dataset.nodeId;
    el.addEventListener("mouseenter", () => applyFocus(nid));
    el.addEventListener("mouseleave", () => applyFocus(null));
    el.addEventListener("focus", () => applyFocus(nid));
    el.addEventListener("blur", () => applyFocus(null));
    const triggerNav = () => {
      const lid = el.dataset.lessonId || "";
      const sid = el.dataset.sectionId || "";
      close();
      if (typeof onNavigate === "function" && lid) {
        onNavigate(lid, sid);
      }
    };
    el.addEventListener("click", triggerNav);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        triggerNav();
      }
    });
  });
}
