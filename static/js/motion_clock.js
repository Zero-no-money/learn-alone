/**
 * Learn Alone — Single Motion Clock & Lenis-Compatible Smooth Scroll Controller
 *
 * Uses one shared requestAnimationFrame loop driving both smooth scrolling and
 * WebGL/3D camera synchronization so two rAF loops never drift or jitter.
 * If window.Lenis is loaded, instantiates a single Lenis instance (lerp: 0.09,
 * smoothWheel: true, autoRaf: false) and calls lenis.raf(ts) inside this clock.
 */

import { getEffectsLock } from "./ui_engine.js";

export const motionConfig = {
  ease: [0.22, 1, 0.36, 1],
  easeCss: "cubic-bezier(0.22, 1, 0.36, 1)",
  spring: { stiffness: 280, damping: 30, mass: 0.9 },
  reducedMotion: "user",
};

const tasks = new Map();
let rafId = 0;
let lastTs = 0;
let hiddenPaused = false;
let clockBound = false;

// Smooth scroll state
let scrollBound = false;
let lenisInstance = null;
const pauseReasons = new Set();
let targetY = 0;
let currentY = 0;
let scrollVelocity = 0;
let scrollProgress = 0;
let smoothingActive = false;

function hasReducedMotion() {
  try {
    return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
  } catch {
    return false;
  }
}

function isCoarseTouch() {
  try {
    return Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
  } catch {
    return false;
  }
}

function isOverlayOpen() {
  if (document.getElementById("concept-graph-modal")) return true;
  if (document.querySelector(".modal-backdrop:not(.hidden)")) return true;
  const sp = document.getElementById("search-palette");
  if (sp && !sp.classList.contains("hidden")) return true;
  const lb = document.getElementById("lightbox");
  if (lb && !lb.classList.contains("hidden")) return true;
  if (document.querySelector(".lesson-workspace.mobile-drawer-open")) return true;
  return false;
}

function updateScrollMetrics() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  scrollProgress = Math.max(0, Math.min(1, y / maxScroll));
}

function isSmoothPaused() {
  return pauseReasons.size > 0 || hasReducedMotion() || getEffectsLock() || isOverlayOpen();
}

function isInsidePreventedScroll(target, deltaY) {
  if (!target || typeof target.closest !== "function") return false;
  if (target.closest("[data-lenis-prevent]")) return true;
  if (target.closest("input[type='range'], .is-scrubbing, #scratchpad-panel.open")) return true;
  if (target.closest(".cg-modal-card, .sp-results, .settings-dialog, .new-modal-dialog, #lesson-sidebar")) return true;

  // Respect any nested vertically scrollable container
  let el = target;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollHeight > el.clientHeight + 2) {
      const style = window.getComputedStyle(el);
      if (style.overflowY === "auto" || style.overflowY === "scroll") {
        const atTop = el.scrollTop <= 0 && deltaY < 0;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && deltaY > 0;
        if (!atTop && !atBottom) return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

function stepLoop(ts) {
  rafId = 0;
  if (hiddenPaused) return;

  const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
  lastTs = ts;

  // Drive Lenis instance inside the single motion clock if available
  if (lenisInstance) {
    if (isSmoothPaused()) {
      lenisInstance.stop?.();
    } else {
      lenisInstance.start?.();
      lenisInstance.raf?.(ts);
    }
  } else if (smoothingActive) {
    if (isSmoothPaused()) {
      smoothingActive = false;
      scrollVelocity = 0;
    } else {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      targetY = Math.max(0, Math.min(maxScroll, targetY));
      const lerpAlpha = 1 - Math.pow(1 - 0.09, dt * 60);
      const nextY = currentY + (targetY - currentY) * lerpAlpha;
      scrollVelocity = (nextY - currentY) / Math.max(dt, 0.001);
      if (Math.abs(targetY - nextY) < 0.35) {
        currentY = targetY;
        scrollVelocity = 0;
        smoothingActive = false;
      } else {
        currentY = nextY;
      }
      window.scrollTo(0, currentY);
    }
  }

  updateScrollMetrics();

  tasks.forEach((fn) => {
    try {
      fn(ts, dt);
    } catch {
      // isolate task errors so clock stays healthy
    }
  });

  if (tasks.size > 0 || lenisInstance || smoothingActive) {
    rafId = window.requestAnimationFrame(stepLoop);
  }
}

function ensureClockRunning() {
  if (!clockBound) {
    clockBound = true;
    document.addEventListener("visibilitychange", () => {
      hiddenPaused = Boolean(document.hidden);
      if (hiddenPaused && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!hiddenPaused) {
        lastTs = 0;
        ensureClockRunning();
      }
    });
  }
  if (!hiddenPaused && !rafId && (tasks.size > 0 || lenisInstance || smoothingActive)) {
    rafId = window.requestAnimationFrame(stepLoop);
  }
}

export function registerMotionTask(id, fn) {
  if (!id || typeof fn !== "function") return;
  tasks.set(id, fn);
  ensureClockRunning();
}

export function unregisterMotionTask(id) {
  tasks.delete(id);
}

export function pauseSmoothScroll(reason = "modal") {
  pauseReasons.add(reason);
  if (lenisInstance) lenisInstance.stop?.();
  smoothingActive = false;
  scrollVelocity = 0;
}

export function resumeSmoothScroll(reason = "modal") {
  pauseReasons.delete(reason);
  if (lenisInstance && !isSmoothPaused()) {
    lenisInstance.start?.();
  }
}

export function resizeSmoothScroll() {
  if (lenisInstance && typeof lenisInstance.resize === "function") {
    try {
      lenisInstance.resize();
    } catch {
      // ignore
    }
  }
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  targetY = Math.max(0, Math.min(maxScroll, targetY));
  currentY = Math.max(0, Math.min(maxScroll, currentY));
  updateScrollMetrics();
}

export function getScrollProgress() {
  return scrollProgress;
}

export function getScrollVelocity() {
  return scrollVelocity;
}

export function initSmoothScroll() {
  if (scrollBound) return { mode: lenisInstance ? "lenis" : "native-lerp" };
  scrollBound = true;
  updateScrollMetrics();

  // If external Lenis runtime is present, mount a single Lenis instance without its own rAF
  if (typeof window.Lenis === "function" && !isCoarseTouch()) {
    try {
      lenisInstance = new window.Lenis({
        lerp: 0.09,
        smoothWheel: true,
        autoRaf: false,
      });
      ensureClockRunning();
      return { mode: "lenis" };
    } catch {
      lenisInstance = null;
    }
  }

  // Sync baseline when native scroll / hash jump happens
  window.addEventListener(
    "scroll",
    () => {
      updateScrollMetrics();
      if (!smoothingActive) {
        currentY = window.scrollY || 0;
        targetY = currentY;
      }
    },
    { passive: true }
  );

  // Zero-dependency Lenis-style damped wheel smoothing on desktop pointers only
  window.addEventListener(
    "wheel",
    (e) => {
      if (isCoarseTouch() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isSmoothPaused()) return;
      if (isInsidePreventedScroll(e.target, e.deltaY)) return;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (maxScroll <= 0) return;

      e.preventDefault();
      if (!smoothingActive) {
        currentY = window.scrollY || 0;
        targetY = currentY;
      }
      targetY = Math.max(0, Math.min(maxScroll, targetY + e.deltaY));
      smoothingActive = true;
      ensureClockRunning();
    },
    { passive: false }
  );

  window.addEventListener("hashchange", () => {
    smoothingActive = false;
    scrollVelocity = 0;
    currentY = window.scrollY || 0;
    targetY = currentY;
    updateScrollMetrics();
  });

  ensureClockRunning();
  return { mode: "native-lerp" };
}
