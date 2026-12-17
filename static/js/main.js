import { api } from "./api.js";
import { renderDashboard } from "./dashboard.js";
import { renderExamListView, renderExamRoom } from "./exam_view.js";
import { icon } from "./icons.js";
import { renderLessonView } from "./lesson_view.js";
import { renderMistakesView } from "./mistakes_view.js";
import { initLightbox } from "./renderer.js";
import { initFloatingScratchpad } from "./scratchpad.js";
import { initGlobalSearchPalette } from "./search_palette.js";
import { mountPomodoro, recordVisit } from "./extras.js";

let currentCleanup = null;
let progressCleanup = null;

function showToast(message) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

async function refreshMistakeBadge() {
  try {
    const { mistakes } = await api.listMistakes();
    const openCount = mistakes.filter((m) => m.status !== "mastered").length;
    const badge = document.getElementById("nav-mistake-badge");
    if (!badge) return;
    badge.textContent = String(openCount);
    badge.classList.toggle("hidden", openCount === 0);
  } catch {
    // ignore badge refresh errors
  }
}

function initTheme() {
  const btn = document.getElementById("theme-toggle");
  const apply = (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("uet_study_theme_v2", theme);
    if (btn) {
      const isDark = theme === "dark";
      btn.innerHTML = icon(isDark ? "sun" : "moon");
      const label = isDark ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối";
      btn.title = label;
      btn.setAttribute("aria-label", label);
    }
  };
  const saved = localStorage.getItem("uet_study_theme_v2") || "dark";
  apply(saved);
  btn?.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(next);
    window.dispatchEvent(new CustomEvent("uet:themechange", { detail: { theme: next } }));
  });
}

function setReadingProgressEnabled(enabled) {
  if (typeof progressCleanup === "function") {
    progressCleanup();
    progressCleanup = null;
  }
  const bar = document.getElementById("reading-progress-bar");
  if (!bar) return;

  if (!enabled) {
    bar.classList.remove("active");
    bar.style.transform = "scaleX(0)";
    return;
  }

  let rafId = 0;
  let cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const applyBar = () => {
    rafId = 0;
    const ratio = cachedMaxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / cachedMaxScroll)) : 0;
    bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    bar.classList.toggle("active", cachedMaxScroll > 40);
  };

  const recalcBounds = () => {
    cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (!rafId) rafId = window.requestAnimationFrame(applyBar);
  };

  const onScroll = () => {
    if (!rafId) rafId = window.requestAnimationFrame(applyBar);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", recalcBounds, { passive: true });
  let ro = null;
  if ("ResizeObserver" in window) {
    ro = new ResizeObserver(recalcBounds);
    ro.observe(document.body);
  }
  applyBar();

  progressCleanup = () => {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", recalcBounds);
    ro?.disconnect();
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

function setActiveNav(key) {
  document.querySelectorAll(".nav-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.nav === key);
  });
}

async function route() {
  if (typeof currentCleanup === "function") {
    currentCleanup();
    currentCleanup = null;
  }

  const app = document.getElementById("app");
  const rawHash = (window.location.hash || "#/").slice(1);
  const [pathPart, queryPart = ""] = rawHash.split("?");
  const params = new URLSearchParams(queryPart);
  const parts = pathPart.split("/").filter(Boolean).map(decodeURIComponent);

  const shared = {
    showToast,
    refreshMistakeBadge,
    onCleanup: (fn) => {
      currentCleanup = fn;
    },
  };

  if (parts.length === 0) {
    setActiveNav("dashboard");
    setReadingProgressEnabled(false);
    await renderDashboard(app, shared);
    return;
  }

  if (parts[0] === "mistakes") {
    setActiveNav("mistakes");
    setReadingProgressEnabled(false);
    await renderMistakesView(app, { ...shared, initialCourseId: params.get("courseId") || "" });
    return;
  }

  if (parts[0] === "course" && parts[1] && parts[2] === "lesson" && parts[3]) {
    setActiveNav("dashboard");
    recordVisit({ courseId: parts[1], lessonId: parts[3], sectionId: params.get("section") || "" });
    await renderLessonView(app, {
      ...shared,
      courseId: parts[1],
      lessonId: parts[3],
      targetSectionId: params.get("section") || "",
    });
    setReadingProgressEnabled(true);
    return;
  }

  if (parts[0] === "course" && parts[1] && parts[2] === "exams") {
    setActiveNav("dashboard");
    setReadingProgressEnabled(false);
    await renderExamListView(app, { ...shared, courseId: parts[1] });
    return;
  }

  if (parts[0] === "course" && parts[1] && parts[2] === "exam" && parts[3]) {
    setActiveNav("dashboard");
    await renderExamRoom(app, {
      ...shared,
      courseId: parts[1],
      examId: parts[3],
      initialDurationMinutes: Number(params.get("duration")) || 0,
    });
    setReadingProgressEnabled(true);
    return;
  }

  window.location.hash = "#/";
}

window.addEventListener("hashchange", route);
window.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initLightbox();
  initGlobalSearchPalette();
  initFloatingScratchpad();
  mountPomodoro(document.querySelector(".topnav"), { position: "prepend" });
  refreshMistakeBadge();
  route();
});
