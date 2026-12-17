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
      next === "dark" ? "#09090b" : next === "notebook" ? "#fcf9f2" : "#f8fafc"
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

function ensureNotebookDeskOrnament() {
  if (document.getElementById("notebook-desk-ornament")) return;
  const el = document.createElement("div");
  el.id = "notebook-desk-ornament";
  el.className = "notebook-desk-ornament";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <svg class="nb-ruler" width="210" height="34" viewBox="0 0 210 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="208" height="32" rx="4" fill="#fde68a" fill-opacity="0.72" stroke="#d97706" stroke-width="1.2"/>
      <path d="M14 1v10 M24 1v6 M34 1v10 M44 1v6 M54 1v10 M64 1v6 M74 1v10 M84 1v6 M94 1v10 M104 1v6 M114 1v10 M124 1v6 M134 1v10 M144 1v6 M154 1v10 M164 1v6 M174 1v10 M184 1v6 M194 1v10" stroke="#92400e" stroke-width="1.1"/>
      <text x="12" y="25" font-family="JetBrains Mono, monospace" font-size="8" font-weight="700" fill="#78350f">0    1    2    3    4    5    6    7    8    9</text>
    </svg>
    <svg class="nb-pencil" width="176" height="22" viewBox="0 0 176 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="16" height="14" rx="3" fill="#fda4af" stroke="#be123c" stroke-width="1"/>
      <rect x="18" y="4" width="9" height="14" fill="#cbd5e1" stroke="#64748b" stroke-width="1"/>
      <rect x="27" y="4" width="118" height="14" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>
      <line x1="27" y1="9" x2="145" y2="9" stroke="#fcd34d" stroke-width="1.4"/>
      <line x1="27" y1="13" x2="145" y2="13" stroke="#d97706" stroke-width="1.2"/>
      <polygon points="145,4 172,11 145,18" fill="#fde68a" stroke="#b45309" stroke-width="1"/>
      <polygon points="164,8.9 172,11 164,13.1" fill="#1e293b"/>
    </svg>
  `;
  document.body.appendChild(el);
}

let settingsInitialized = false;

export function initSettingsSystem() {
  if (!settingsInitialized) {
    settingsInitialized = true;
    applyTheme(getTheme());
    ensureNotebookDeskOrnament();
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
          desc: "Nền ngọc trai #F8FAFC lưới chấm mịn dịu mắt",
          previewClass: "preview-light",
        },
        {
          id: "dark",
          title: "Dark Mode",
          desc: "Nền tối sâu #09090B chuẩn Linear, dịu mắt ban đêm",
          previewClass: "preview-dark",
        },
        {
          id: "notebook",
          title: "Notebook Mode",
          desc: "Cuốn sổ kẻ ô ly kèm bút chì, thước kẻ sinh động",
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
