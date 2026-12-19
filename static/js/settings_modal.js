/**
 * Learn Alone — Extensible Settings System & Notebook Desk Ornament
 * Tabs:
 *   1. Giao diện (Theme): Light Mode, Dark Mode, Notebook Mode
 *   2. Chế độ học (Learn Mode): Learn Only switch, Default Formula Cloze switch
 *   3. Mở rộng: Future feature placeholders
 */

import { icon } from "./icons.js";

const THEME_KEY = "uet_study_theme_v2";
const CRAM_KEY = "uet_cram_mode";
const DEFAULT_CLOZE_KEY = "la_default_cloze_v1";

const VALID_THEMES = ["light", "dark", "notebook"];

export function getTheme() {
  try {
    if (!localStorage.getItem("la_webgl_v25_migrated")) {
      localStorage.setItem("la_webgl_v25_migrated", "1");
      localStorage.setItem(THEME_KEY, "dark");
      return "dark";
    }
    const saved = localStorage.getItem(THEME_KEY);
    if (VALID_THEMES.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return "dark";
}

export function applyTheme(theme) {
  const next = VALID_THEMES.includes(theme) ? theme : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      "content",
      next === "dark" ? "#04060c" : next === "notebook" ? "#efece6" : "#f6f8fa"
    );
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
    applyTheme(getTheme());
    document.getElementById("notebook-desk-ornament")?.remove();
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest('[data-open-settings="1"]');
      if (trigger) {
        e.preventDefault();
        openSettingsModal(trigger.dataset.settingsTab || "theme");
      }
    });
  }
}

export function openSettingsModal(initialTab = "theme") {
  document.getElementById("la-settings-modal")?.remove();
  let activeTab = ["theme", "learn", "extensions"].includes(initialTab) ? initialTab : "theme";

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

    if (activeTab === "theme") {
      const curTheme = getTheme();
      const themes = [
        {
          id: "light",
          title: "Light Mode",
          desc: "Phong cách Notion & Stripe — nền xám ngọc trai #F6F8FA, thẻ trắng tinh sắc nét",
          previewClass: "preview-light",
        },
        {
          id: "dark",
          title: "Dark Mode",
          desc: "Phong cách Linear — nền đen ánh than #0B0C0E, quầng sáng chàm, viền mảnh",
          previewClass: "preview-dark",
        },
        {
          id: "notebook",
          title: "Notebook Mode",
          desc: "Phong cách Bear & Craft — giấy ngà xếp lớp #FAF8F5, gáy sổ Moleskine tinh tế",
          previewClass: "preview-notebook",
        },
      ];

      pane.innerHTML = `
        <h3 class="settings-pane-title">Giao diện (Theme)</h3>
        <p class="settings-pane-desc">Chọn không gian học tập phù hợp với mắt và thói quen ôn thi của bạn.</p>
        <div class="theme-card-grid">
          ${themes
            .map(
              (t) => `
              <button type="button" class="theme-choice-card ${curTheme === t.id ? "is-selected" : ""}" data-pick-theme="${t.id}">
                <div class="theme-preview ${t.previewClass}" aria-hidden="true">
                  <span class="tp-bar"></span>
                  <span class="tp-box"></span>
                  <span class="tp-line"></span>
                </div>
                <div class="theme-choice-meta">
                  <span class="theme-choice-name">${t.title}</span>
                  <span class="theme-choice-desc">${t.desc}</span>
                </div>
                <span class="theme-choice-check">${icon("check")}</span>
              </button>`
            )
            .join("")}
        </div>`;

      pane.querySelectorAll("[data-pick-theme]").forEach((btn) => {
        btn.addEventListener("click", () => {
          applyTheme(btn.dataset.pickTheme);
          renderPane();
        });
      });
      return;
    }

    if (activeTab === "learn") {
      const cramOn = getLearnOnly();
      const clozeOn = getDefaultCloze();

      pane.innerHTML = `
        <h3 class="settings-pane-title">Chế độ học (Learn Mode)</h3>
        <p class="settings-pane-desc">Tùy biến mức độ hiển thị lời giải và công thức khi bước vào trang bài học.</p>
        <div class="settings-switch-list">
          <label class="settings-switch-row" for="set-learn-only">
            <div class="settings-switch-info">
              <strong>⚡ Learn Only</strong>
              <span>Ẩn lời giải chi tiết của ví dụ và khung minh họa hình học để ôn lướt nhanh công thức cốt lõi, thuật toán và bẫy hay gặp.</span>
            </div>
            <span class="la-toggle">
              <input type="checkbox" id="set-learn-only" ${cramOn ? "checked" : ""} />
              <span class="la-toggle-slider"></span>
            </span>
          </label>

          <label class="settings-switch-row" for="set-default-cloze">
            <div class="settings-switch-info">
              <strong>👁️ Mặc định che công thức khi mới mở bài</strong>
              <span>Tự động phủ lớp kính mờ lên các hộp công thức KaTeX khi mở bài học, bấm vào từng công thức để lật mở kiểm tra trí nhớ.</span>
            </div>
            <span class="la-toggle">
              <input type="checkbox" id="set-default-cloze" ${clozeOn ? "checked" : ""} />
              <span class="la-toggle-slider"></span>
            </span>
          </label>
        </div>`;

      pane.querySelector("#set-learn-only")?.addEventListener("change", (e) => {
        setLearnOnly(e.target.checked);
      });
      pane.querySelector("#set-default-cloze")?.addEventListener("change", (e) => {
        setDefaultCloze(e.target.checked);
      });
      return;
    }

    // Tab 3: Extensions placeholder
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
            <p class="la-modal-sub">Tùy biến giao diện & phương pháp học cá nhân</p>
          </div>
        </div>
        <button type="button" class="icon-btn la-modal-close" aria-label="Đóng">${icon("x")}</button>
      </div>

      <div class="settings-shell">
        <aside class="settings-nav" role="tablist" aria-label="Danh mục cài đặt">
          <button type="button" class="settings-nav-btn ${activeTab === "theme" ? "is-active" : ""}" data-stab="theme" role="tab">
            ${icon("palette")} <span>Giao diện (Theme)</span>
          </button>
          <button type="button" class="settings-nav-btn ${activeTab === "learn" ? "is-active" : ""}" data-stab="learn" role="tab">
            ${icon("sliders")} <span>Chế độ học (Learn Mode)</span>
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
