/**
 * Learn Alone — Built-in Floating Scratchpad ("📝 Nháp nhanh")
 * Draggable, collapsible, persists automatically to localStorage, includes quick math symbols.
 */

import { icon } from "./icons.js";

const SCRATCHPAD_KEY = "learn_alone_scratchpad_v1";
const MATH_SYMBOLS = ["λ", "det", "⇒", "⇔", "≠", "≤", "≥", "±", "×", "→", "∈", "∞"];

let initialized = false;

export function initFloatingScratchpad() {
  if (initialized) return;
  initialized = true;

  const fab = document.createElement("button");
  fab.type = "button";
  fab.id = "scratchpad-fab";
  fab.className = "scratchpad-fab";
  fab.title = "Mở bảng nháp tính toán nhanh";
  fab.innerHTML = `${icon("edit3")} <span>Nháp nhanh</span>`;
  document.body.appendChild(fab);

  // The lesson reader replaces the main navigation and keeps the floating version.
  const shortcut = document.createElement("button");
  shortcut.type = "button";
  shortcut.className = "icon-btn scratchpad-shortcut";
  shortcut.title = "Nháp nhanh";
  shortcut.setAttribute("aria-label", "Nháp nhanh");
  shortcut.setAttribute("aria-expanded", "false");
  shortcut.setAttribute("aria-controls", "scratchpad-panel");
  shortcut.innerHTML = icon("edit3");
  document.querySelector(".topnav #btn-open-settings")?.before(shortcut);

  const panel = document.createElement("aside");
  panel.id = "scratchpad-panel";
  panel.setAttribute("data-lenis-prevent", "true");
  panel.className = "scratchpad-panel";
  panel.setAttribute("aria-label", "Bảng nháp nhanh");
  panel.setAttribute("aria-hidden", "true");
  panel.innerHTML = `
    <div class="spad-header" id="spad-drag-handle" title="Kéo để di chuyển bảng nháp">
      <div class="spad-title">${icon("edit3")} <span>Nháp nhanh</span></div>
      <div class="spad-header-actions">
        <button type="button" class="spad-icon-btn" id="spad-btn-min" title="Thu gọn / Mở rộng">${icon("chevronDown")}</button>
        <button type="button" class="spad-icon-btn" id="spad-btn-close" title="Đóng bảng nháp">${icon("x")}</button>
      </div>
    </div>
    <div class="spad-body">
      <div class="spad-symbols" aria-label="Chèn nhanh ký hiệu toán học">
        ${MATH_SYMBOLS.map((sym) => `<button type="button" class="spad-sym-btn" data-sym="${sym}">${sym}</button>`).join("")}
      </div>
      <textarea id="spad-textarea" class="spad-textarea" rows="8"
                placeholder="Gõ nháp định thức det(λI - A), biến đổi ma trận, bước giải... (tự động lưu)"></textarea>
      <div class="spad-footer">
        <span id="spad-status" class="spad-status">Tự động lưu</span>
        <button type="button" class="btn btn-ghost btn-xs" id="spad-btn-clear">Xóa nháp</button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const textarea = panel.querySelector("#spad-textarea");
  const statusEl = panel.querySelector("#spad-status");
  const minBtn = panel.querySelector("#spad-btn-min");
  const closeBtn = panel.querySelector("#spad-btn-close");
  const clearBtn = panel.querySelector("#spad-btn-clear");
  const dragHandle = panel.querySelector("#spad-drag-handle");

  // Load persisted scratchpad text
  try {
    const saved = localStorage.getItem(SCRATCHPAD_KEY);
    if (saved && textarea) textarea.value = saved;
  } catch {
    // ignore
  }

  let saveTimer = 0;
  textarea?.addEventListener("input", () => {
    if (statusEl) statusEl.textContent = "Đang lưu...";
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(SCRATCHPAD_KEY, textarea.value);
        if (statusEl) statusEl.textContent = "Đã lưu tự động";
      } catch {
        if (statusEl) statusEl.textContent = "Không lưu được";
      }
    }, 200);
  });

  // Insert math symbol at cursor position
  panel.querySelectorAll(".spad-sym-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!textarea) return;
      const sym = btn.dataset.sym || "";
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      textarea.value = textarea.value.slice(0, start) + sym + textarea.value.slice(end);
      const nextPos = start + sym.length;
      textarea.focus();
      textarea.setSelectionRange(nextPos, nextPos);
      textarea.dispatchEvent(new Event("input"));
    });
  });

  clearBtn?.addEventListener("click", () => {
    if (!textarea) return;
    textarea.value = "";
    try {
      localStorage.removeItem(SCRATCHPAD_KEY);
    } catch {
      // ignore
    }
    if (statusEl) statusEl.textContent = "Đã xóa nháp";
    textarea.focus();
  });

  const setOpen = (open) => {
    panel.classList.toggle("is-open", open);
    panel.setAttribute("aria-hidden", String(!open));
    fab.classList.toggle("is-active", open);
    shortcut.setAttribute("aria-expanded", String(open));
    if (open) {
      panel.classList.remove("is-minimized");
      setTimeout(() => textarea?.focus(), 90);
    }
  };

  const toggle = () => setOpen(!panel.classList.contains("is-open"));
  fab.addEventListener("click", toggle);
  shortcut.addEventListener("click", toggle);
  closeBtn?.addEventListener("click", () => setOpen(false));
  minBtn?.addEventListener("click", () => {
    panel.classList.toggle("is-minimized");
  });

  // Smooth drag support on desktop (attach move/up listeners only while dragging)
  dragHandle?.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    if (window.matchMedia("(max-width: 640px)").matches) return;
    const rect = panel.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    const panelW = panel.offsetWidth;
    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";
    dragHandle.setPointerCapture?.(e.pointerId);

    const onMove = (ev) => {
      const maxX = Math.max(8, window.innerWidth - panelW - 8);
      const maxY = Math.max(8, window.innerHeight - 48);
      const nextX = Math.max(8, Math.min(maxX, ev.clientX - offsetX));
      const nextY = Math.max(8, Math.min(maxY, ev.clientY - offsetY));
      panel.style.left = `${nextX}px`;
      panel.style.top = `${nextY}px`;
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  });
}
