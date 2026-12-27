/**
 * Learn Alone — Unified Settings Modal
 * Default: Bright Minimalist Light (#F8F9FB / #FFFFFF / #E5E7EB) with optional Dark mode.
 * Tabs:
 *   1. Chế độ học (Learn Mode): Giao diện Sáng/Tối, Learn Only, Default Formula Cloze, Reduce motion
 *   2. Mở rộng: Future feature placeholders
 */

import { icon } from "./icons.js";
import { getEffectsLock, setEffectsLock } from "./ui_engine.js";

const THEME_KEY = "la_theme_v3";
const CRAM_KEY = "uet_cram_mode";
const DEFAULT_CLOZE_KEY = "la_default_cloze_v1";

export function getTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme) {
  const next = theme === "dark" || theme === "light" ? theme : getTheme();
  const isDark = next === "dark";
  const r = document.documentElement;
  r.setAttribute("data-theme", next);
  r.classList.toggle("dark", isDark);
  r.style.background = isDark ? "#0B0F17" : "#F8F9FB";
  r.style.colorScheme = isDark ? "dark" : "light";
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore storage errors
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", isDark ? "#0B0F17" : "#F8F9FB");
  }
  window.dispatchEvent(new CustomEvent("uet:themechange", { detail: { theme: next } }));
}

export function getLearnOnly() {
  try {
    return localStorage.getItem(CRAM_KEY) === "1";
  } catch {
    return false;
  }
}

export function setLearnOnly(enabled) {
  const val = Boolean(enabled);
  try {
    localStorage.setItem(CRAM_KEY, val ? "1" : "0");
  } catch {
    // ignore
  }
  window.dispatchEvent(
    new CustomEvent("uet:settingschange", { detail: { learnOnly: val, defaultCloze: getDefaultCloze() } })
  );
}

export function getDefaultCloze() {
  try {
    return localStorage.getItem(DEFAULT_CLOZE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDefaultCloze(enabled) {
  const val = Boolean(enabled);
  try {
    localStorage.setItem(DEFAULT_CLOZE_KEY, val ? "1" : "0");
  } catch {
    // ignore
  }
  window.dispatchEvent(
    new CustomEvent("uet:settingschange", { detail: { learnOnly: getLearnOnly(), defaultCloze: val } })
  );
}

let settingsInitialized = false;

export function initSettingsSystem() {
  if (!settingsInitialized) {
    settingsInitialized = true;
    applyTheme();
    document.getElementById("notebook-desk-ornament")?.remove();
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest('[data-open-settings="1"]');
      if (trigger) {
        e.preventDefault();
        openSettingsModal(trigger.dataset.settingsTab || "learn");
      }
    });
  }
}

export function openSettingsModal(initialTab = "learn") {
  document.getElementById("la-settings-modal")?.remove();
  let activeTab = ["learn", "extensions"].includes(initialTab) ? initialTab : "learn";

  const overlay = document.createElement("div");
  overlay.id = "la-settings-modal";
  overlay.className = "la-modal-backdrop";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "la-settings-title");

  const close = () => {
    overlay.classList.remove("is-open");
    setTimeout(() => overlay.remove(), 220);
  };

  function renderPane() {
    const pane = overlay.querySelector("#settings-pane-body");
    if (!pane) return;

    if (activeTab === "learn") {
      const cramOn = getLearnOnly();
      const clozeOn = getDefaultCloze();
      const lockOn = getEffectsLock();

      const curTheme = getTheme();

      pane.innerHTML = `
        <h3 class="settings-pane-title">Chế độ học (Learn Mode)</h3>
        <p class="settings-pane-desc">Chọn nền sáng tối giản để đọc lâu như trang sách, hoặc chuyển nền tối khi học ban đêm.</p>
        <div class="settings-theme-row" role="group" aria-label="Chọn giao diện sáng hoặc tối">
          <button type="button" class="settings-theme-btn ${curTheme === "light" ? "is-active" : ""}" data-theme-choice="light">
            ${icon("sun")} <span>Sáng tối giản</span>
          </button>
          <button type="button" class="settings-theme-btn ${curTheme === "dark" ? "is-active" : ""}" data-theme-choice="dark">
            ${icon("moon")} <span>Tối dịu mắt</span>
          </button>
        </div>
        <div class="settings-switch-list">
          <label class="settings-switch-row" for="set-learn-only">
            <div class="settings-switch-info">
              <strong>Learn Only</strong>
              <span>Ẩn lời giải chi tiết của ví dụ và khung minh họa hình học để ôn lướt nhanh công thức cốt lõi, thuật toán và bẫy hay gặp.</span>
            </div>
            <span class="la-toggle">
              <input type="checkbox" id="set-learn-only" ${cramOn ? "checked" : ""} />
              <span class="la-toggle-slider"></span>
            </span>
          </label>

          <label class="settings-switch-row" for="set-default-cloze">
            <div class="settings-switch-info">
              <strong>Mặc định che công thức khi mới mở bài</strong>
              <span>Tự động phủ lớp kính mờ lên các hộp công thức KaTeX khi mở bài học, bấm vào từng công thức để lật mở kiểm tra trí nhớ.</span>
            </div>
            <span class="la-toggle">
              <input type="checkbox" id="set-default-cloze" ${clozeOn ? "checked" : ""} />
              <span class="la-toggle-slider"></span>
            </span>
          </label>

          <label class="settings-switch-row" for="set-effects-lock">
            <div class="settings-switch-info">
              <strong>Giảm hiệu ứng chuyển động (Phím L)</strong>
              <span>Tắt hiệu ứng chuyển cảnh để tập trung đọc và sao chép công thức nhanh nhất.</span>
            </div>
            <span class="la-toggle">
              <input type="checkbox" id="set-effects-lock" ${lockOn ? "checked" : ""} />
              <span class="la-toggle-slider"></span>
            </span>
          </label>
        </div>`;

      pane.querySelectorAll("[data-theme-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.dataset.themeChoice;
          applyTheme(next);
          pane.querySelectorAll("[data-theme-choice]").forEach((b) => {
            b.classList.toggle("is-active", b.dataset.themeChoice === next);
          });
        });
      });
      pane.querySelector("#set-learn-only")?.addEventListener("change", (e) => {
        setLearnOnly(e.target.checked);
      });
      pane.querySelector("#set-default-cloze")?.addEventListener("change", (e) => {
        setDefaultCloze(e.target.checked);
      });
      pane.querySelector("#set-effects-lock")?.addEventListener("change", (e) => {
        setEffectsLock(e.target.checked);
      });
      return;
    }

    pane.innerHTML = `
      <h3 class="settings-pane-title">Mở rộng</h3>
      <p class="settings-pane-desc">Các mô-đun nâng cao đang được chuẩn bị để bạn cắm thêm tính năng mới về sau.</p>
      <div class="settings-coming-grid">
        <div class="settings-coming-card">
          <span class="tag tag-primary">Sắp ra mắt</span>
          <strong>Ôn tập ngắt quãng (Spaced Repetition)</strong>
          <p>Tự động nhắc lịch ôn các mục có trạng thái Đỏ/Vàng dựa trên đường cong quên lãng.</p>
        </div>
        <div class="settings-coming-card">
          <span class="tag tag-primary">Sắp ra mắt</span>
          <strong>Tùy chỉnh Pomodoro & Âm thanh nền</strong>
          <p>Chỉnh thời lượng phiên tập trung/nghỉ ngơi và bật tiếng mưa/tiếng ồn trắng nhẹ khi học.</p>
        </div>
        <div class="settings-coming-card">
          <span class="tag tag-primary">Sắp ra mắt</span>
          <strong>Xuất tờ Cheat-sheet in PDF</strong>
          <p>Đóng gói công thức cốt lõi & Sổ lỗi sai của cả chương thành bản tóm tắt 2 trang A4.</p>
        </div>
      </div>`;
  }

  overlay.innerHTML = `
    <div class="la-modal-dialog la-settings-dialog">
      <div class="la-modal-head">
        <div class="la-modal-title-wrap">
          <span class="la-modal-badge">${icon("settings")}</span>
          <div>
            <h2 id="la-settings-title">Cài đặt Learn Alone</h2>
            <p class="la-modal-sub">Tùy biến chế độ học & mở rộng cá nhân</p>
          </div>
        </div>
        <button type="button" class="icon-btn la-modal-close" aria-label="Đóng">${icon("x")}</button>
      </div>

      <div class="settings-shell">
        <aside class="settings-nav" role="tablist" aria-label="Danh mục cài đặt">
          <button type="button" class="settings-nav-btn ${activeTab === "learn" ? "is-active" : ""}" data-stab="learn" role="tab">
            ${icon("sliders")} <span>Chế độ học</span>
          </button>
          <button type="button" class="settings-nav-btn ${activeTab === "extensions" ? "is-active" : ""}" data-stab="extensions" role="tab">
            ${icon("puzzle")} <span>Mở rộng</span>
          </button>
        </aside>
        <div id="settings-pane-body" class="settings-pane"></div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("is-open"));
  renderPane();

  overlay.querySelectorAll(".settings-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.stab;
      overlay.querySelectorAll(".settings-nav-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.stab === activeTab);
      });
      renderPane();
    });
  });

  const handleKey = (e) => {
    if (e.key === "Escape") {
      window.removeEventListener("keydown", handleKey);
      close();
    }
  };
  window.addEventListener("keydown", handleKey);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target.closest(".la-modal-close")) {
      window.removeEventListener("keydown", handleKey);
      close();
    }
  });
}
