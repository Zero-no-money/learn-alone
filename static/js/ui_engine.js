/**
 * Learn Alone — Spatial UI Engine (Single Source of Truth)
 * Manages Effects Lock (Key L), subtle Web Audio mechanical clicks (default OFF),
 * reactive state bus (`la:statechange`), rAF Specular Borders, and PWA Service Worker.
 */

const EFFECTS_LOCK_KEY = "la_effects_lock_v1";
const TACTILE_SFX_KEY = "la_tactile_sfx_v1";

let audioCtx = null;
let engineInitialized = false;

function safeGet(key, fallback = "0") {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage quota errors
  }
}

export function notifyStateChange(detail = {}) {
  try {
    window.dispatchEvent(new CustomEvent("la:statechange", { detail }));
  } catch {
    // ignore
  }
}

export function getEffectsLock() {
  return safeGet(EFFECTS_LOCK_KEY, "0") === "1";
}

export function setEffectsLock(enabled) {
  const on = Boolean(enabled);
  safeSet(EFFECTS_LOCK_KEY, on ? "1" : "0");
  document.documentElement.classList.toggle("effects-locked", on);
  document.body?.classList.toggle("effects-locked", on);
  notifyStateChange({ type: "effectsLock", effectsLock: on });
  return on;
}

export function getTactileSfx() {
  return safeGet(TACTILE_SFX_KEY, "0") === "1";
}

export function setTactileSfx(enabled) {
  const on = Boolean(enabled);
  safeSet(TACTILE_SFX_KEY, on ? "1" : "0");
  notifyStateChange({ type: "tactileSfx", tactileSfx: on });
  if (on) {
    playTactileClick("tick", true);
  }
  return on;
}

function ensureAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTactileClick(kind = "tick", force = false) {
  if (!force && !getTactileSfx()) return;
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === "unlock") {
      // Subtle emerald dual-tone chime
      [523.25, 659.25].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
        gain.gain.exponentialRampToValueAtTime(0.035, now + idx * 0.055 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.15);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === "flip" ? "triangle" : "sine";
    const fStart = kind === "flip" ? 310 : 760;
    const fEnd = kind === "flip" ? 190 : 320;
    const dur = kind === "flip" ? 0.045 : 0.024;
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(kind === "flip" ? 0.028 : 0.022, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.006);
  } catch {
    // ignore Web Audio autoplay restrictions
  }
}

export function attachSpecularBorders(root) {
  if (!root || typeof window === "undefined") return;
  const finePointer = window.matchMedia?.("(pointer: fine)")?.matches;
  if (!finePointer) return;

  const targets = root.querySelectorAll(".specular-card, .tilt-card, .study-block, .srs-deck");
  targets.forEach((el) => {
    if (el.dataset.specularBound === "1") return;
    el.dataset.specularBound = "1";
    let rafId = 0;
    let cx = 0;
    let cy = 0;

    const flush = () => {
      rafId = 0;
      if (getEffectsLock()) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      el.style.setProperty("--mx", `${(cx - rect.left).toFixed(1)}px`);
      el.style.setProperty("--my", `${(cy - rect.top).toFixed(1)}px`);
    };

    el.addEventListener("pointermove", (e) => {
      if (getEffectsLock()) return;
      cx = e.clientX;
      cy = e.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    });
  });
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const okProtocol =
    window.location.protocol === "https:" ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1";
  if (!okProtocol) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {
      // ignore SW registration failure in restricted environments
    });
  });
}

function isShortcutBlockedTarget() {
  const active = document.activeElement;
  const tag = (active?.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable) {
    return true;
  }
  const sp = document.getElementById("search-palette");
  if (sp && !sp.classList.contains("hidden")) return true;
  const cg = document.getElementById("concept-graph-modal");
  if (cg) return true;
  const spad = document.getElementById("scratchpad-panel");
  if (spad && spad.classList.contains("open") && spad.contains(active)) return true;
  return false;
}

export function hasHigherOverlayOpen(layer = "drawer") {
  const popoverOpen = Boolean(
    document.querySelector("#modes-popover-panel:not(.hidden), .pomo-pop:not(.hidden), .ambient-pop:not(.hidden)")
  );
  if (layer === "modal") return popoverOpen;
  const modalOpen = Boolean(
    document.getElementById("concept-graph-modal") ||
      document.querySelector(".modal-backdrop:not(.hidden)") ||
      document.querySelector("#search-palette:not(.hidden)") ||
      document.querySelector("#lightbox:not(.hidden)")
  );
  return popoverOpen || modalOpen;
}

export function trapFocusIn(container, { initialFocus = null, onEscape = null } = {}) {
  if (!container) return () => {};
  const previousFocus = document.activeElement;
  const focusableSelector =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const getFocusable = () =>
    Array.from(container.querySelectorAll(focusableSelector)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement
    );

  const onKeyDown = (e) => {
    if (e.key === "Escape" && typeof onEscape === "function") {
      e.preventDefault();
      e.stopImmediatePropagation();
      onEscape();
      return;
    }
    if (e.key !== "Tab") return;
    const items = getFocusable();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  };

  document.addEventListener("keydown", onKeyDown, true);
  const target = initialFocus && typeof initialFocus.focus === "function" ? initialFocus : getFocusable()[0];
  if (target) {
    setTimeout(() => {
      try { target.focus(); } catch {}
    }, 0);
  }

  return () => {
    document.removeEventListener("keydown", onKeyDown, true);
    if (previousFocus && previousFocus.isConnected && typeof previousFocus.focus === "function") {
      try { previousFocus.focus(); } catch {}
    }
  };
}

export function initUiEngine() {
  if (engineInitialized) return;
  engineInitialized = true;

  // Apply persisted Effects Lock immediately on boot
  const locked = getEffectsLock();
  document.documentElement.classList.toggle("effects-locked", locked);
  document.body?.classList.toggle("effects-locked", locked);

  // Sync topbar Effects Lock button(s)
  const syncButtons = () => {
    const isLocked = getEffectsLock();
    const sfxOn = getTactileSfx();
    document.querySelectorAll("[data-toggle-effects-lock]").forEach((btn) => {
      btn.classList.toggle("is-active", isLocked);
      btn.setAttribute("aria-pressed", String(isLocked));
      btn.title = isLocked
        ? "Đang khóa hiệu ứng (Phím L) — Bấm để bật lại chuyển động"
        : "Khóa hiệu ứng để đọc & copy êm tuyệt đối (Phím L)";
    });
    document.querySelectorAll("[data-toggle-tactile-sfx]").forEach((btn) => {
      btn.classList.toggle("is-active", sfxOn);
      btn.setAttribute("aria-pressed", String(sfxOn));
      btn.title = sfxOn ? "Âm thanh cơ học đang BẬT — Bấm để tắt" : "Bật âm thanh cơ học siêu khẽ khi thao tác";
    });
  };
  window.addEventListener("la:statechange", syncButtons);
  syncButtons();

  // Delegated click for global Effects Lock / Tactile SFX triggers
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-toggle-effects-lock]")) {
      e.preventDefault();
      const next = setEffectsLock(!getEffectsLock());
      window.dispatchEvent(new CustomEvent("la:toast", { detail: next ? "📖 Đã khóa hiệu ứng (phím L)" : "✨ Đã bật lại hiệu ứng không gian" }));
      return;
    }
    if (e.target.closest("[data-toggle-tactile-sfx]")) {
      e.preventDefault();
      const next = setTactileSfx(!getTactileSfx());
      window.dispatchEvent(new CustomEvent("la:toast", { detail: next ? "🔊 Đã bật âm thanh cơ học" : "🔇 Đã tắt âm thanh cơ học" }));
    }
  });

  // Global shortcut: L toggles Effects Lock (guarded)
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isShortcutBlockedTarget()) return;
    if (e.key.toLowerCase() === "l") {
      e.preventDefault();
      const next = setEffectsLock(!getEffectsLock());
      window.dispatchEvent(new CustomEvent("la:toast", { detail: next ? "📖 Đã khóa hiệu ứng (phím L)" : "✨ Đã bật lại hiệu ứng không gian" }));
    }
  });

  registerServiceWorker();
}
