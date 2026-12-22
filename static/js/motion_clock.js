/**
 * Learn Alone — Lightweight Native-Scroll Motion Clock
 *
 * Uses 100% native hardware-compositor scrolling (zero non-passive wheel listeners,
 * zero getComputedStyle/scrollHeight walks during scroll, zero idle rAF loops).
 */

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
let scrollBound = false;
let cachedMaxScroll = 1;
let scrollProgress = 0;

function recomputeMaxScroll() {
  cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const y = window.scrollY || 0;
  scrollProgress = Math.max(0, Math.min(1, y / cachedMaxScroll));
}

function stepLoop(ts) {
  rafId = 0;
  if (hiddenPaused || tasks.size === 0) return;

  const dt = Math.min(0.05, Math.max(0.001, (ts - (lastTs || ts)) / 1000));
  lastTs = ts;

  tasks.forEach((fn) => {
    try {
      fn(ts, dt);
    } catch {
      // isolate task errors so clock stays healthy
    }
  });

  if (tasks.size > 0) {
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
      } else if (!hiddenPaused && tasks.size > 0) {
        lastTs = 0;
        ensureClockRunning();
      }
    });
  }
  if (!hiddenPaused && !rafId && tasks.size > 0) {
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
  if (tasks.size === 0 && rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

export function pauseSmoothScroll() {
  // No-op: native compositor scrolling never hijacks wheel events
}

export function resumeSmoothScroll() {
  // No-op: native compositor scrolling never hijacks wheel events
}

export function resizeSmoothScroll() {
  recomputeMaxScroll();
}

export function getScrollProgress() {
  return scrollProgress;
}

export function getScrollVelocity() {
  return 0;
}

export function initSmoothScroll() {
  if (scrollBound) return { mode: "native" };
  scrollBound = true;
  recomputeMaxScroll();

  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY || 0;
      scrollProgress = Math.max(0, Math.min(1, y / cachedMaxScroll));
    },
    { passive: true }
  );

  window.addEventListener("resize", recomputeMaxScroll, { passive: true });
  window.addEventListener("hashchange", recomputeMaxScroll);
  return { mode: "native" };
}
