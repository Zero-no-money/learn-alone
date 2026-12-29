import { api, preloadAdjacentContentIdle } from "./api.js";
import { renderDashboard } from "./dashboard.js";
import { renderExamListView, renderExamRoom } from "./exam_view.js";
import { renderExercisesView } from "./exercises_view.js";
import { icon } from "./icons.js";
import { renderLessonView } from "./lesson_view.js";
import { renderMistakesView } from "./mistakes_view.js";
import { escapeHtml, initLightbox } from "./renderer.js";
import { initFloatingScratchpad } from "./scratchpad.js";
import { initGlobalSearchPalette } from "./search_palette.js";
import { mountAmbientSound, mountPomodoro, recordVisit } from "./extras.js";
import { initSettingsSystem } from "./settings_modal.js";
import { renderSubjectView } from "./subject_view.js";
import { closeTheoryPanel, initTheoryPanel } from "./theory_panel.js";
import { initUiEngine } from "./ui_engine.js";
import { initSmoothScroll } from "./motion_clock.js";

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
    if (el.dataset.nav === key) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
}

async function route() {
  closeTheoryPanel();
  if (typeof currentCleanup === "function") {
    currentCleanup();
    currentCleanup = null;
  }

  const app = document.getElementById("app");
  if (!app) return;

  // Always start a new route at the top instead of keeping the previous page's scroll offset
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });

  try {
    const safeDecodeSegment = (seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    };
    const rawHash = (window.location.hash || "#/").slice(1);
    const [rawPathPart, queryPart = ""] = rawHash.split("?");
    const pathPart = (rawPathPart || "").replace(/\/+$/, "");
    const params = new URLSearchParams(queryPart);
    const parts = pathPart.split("/").filter(Boolean).map(safeDecodeSegment);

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
      preloadAdjacentContentIdle({});
      return;
    }

    if (parts[0] === "subject" && parts[1]) {
      setActiveNav("dashboard");
      setReadingProgressEnabled(false);
      const slug = parts[1];
      await renderSubjectView(app, {
        ...shared,
        subjectSlug: slug,
        initialTab: params.get("tab") || "lessons",
      });
      preloadAdjacentContentIdle({ currentSubjectSlug: slug });
      return;
    }

    if (parts[0] === "exercises") {
      setActiveNav("exercises");
      setReadingProgressEnabled(false);
      let viewMode = "hub";
      let subjectSlug = params.get("subject") || "";
      let courseId = params.get("course") || "";

      if (parts[1] === "course" && parts[2]) {
        viewMode = "chapter";
        courseId = parts[2];
      } else if (parts[1] === "subject" && parts[2]) {
        viewMode = "subject";
        subjectSlug = parts[2];
      } else if (courseId) {
        viewMode = "chapter";
      } else if (subjectSlug) {
        viewMode = "subject";
      }

      await renderExercisesView(app, {
        ...shared,
        viewMode,
        practiceIds: params.getAll("practice"),
        subjectSlug,
        courseId,
      });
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
      preloadAdjacentContentIdle({ currentCourseId: parts[1] });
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
  } catch (err) {
    console.error("[Learn Alone] Route error:", err);
    setReadingProgressEnabled(false);
    app.innerHTML = `
      <div class="card warning-banner" style="margin:28px auto;max-width:680px;padding:24px;">
        <h2 style="margin:0 0 8px;font-size:1.1rem;">Không thể tải nội dung trang</h2>
        <p style="margin:0 0 16px;opacity:0.9;">${escapeHtml(err?.message || "Đã xảy ra lỗi kết nối hoặc dữ liệu chưa sẵn sàng.")}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" id="btn-route-retry" class="btn btn-primary btn-sm">Thử tải lại</button>
          <a href="#/" class="btn btn-secondary btn-sm">Về trang chủ</a>
        </div>
      </div>`;
    app.querySelector("#btn-route-retry")?.addEventListener("click", () => route());
  }
}

let booted = false;

function safeInit(label, fn) {
  try {
    fn();
  } catch (err) {
    console.warn(`[Learn Alone] ${label} init skipped:`, err);
  }
}

function boot() {
  if (booted) return;
  booted = true;
  window.__LEARN_ALONE_BOOTED__ = true;

  safeInit("settings", () => initSettingsSystem());
  safeInit("ui-engine", () => initUiEngine());
  safeInit("motion-clock", () => initSmoothScroll());
  window.addEventListener("la:toast", (ev) => {
    if (ev?.detail) showToast(String(ev.detail));
  });
  safeInit("lightbox", () => initLightbox());
  safeInit("search", () => initGlobalSearchPalette());
  safeInit("scratchpad", () => initFloatingScratchpad());
  safeInit("theory-panel", () => initTheoryPanel());
  safeInit("pomodoro", () => mountPomodoro(document.querySelector(".topnav"), { position: "prepend" }));
  safeInit("ambient", () => mountAmbientSound(document.querySelector(".topnav"), { position: "after-pomo" }));
  refreshMistakeBadge();
  route();
}

if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}
window.addEventListener("hashchange", route);
if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
