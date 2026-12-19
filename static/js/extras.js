/**
 * Learn Alone — Engagement extras (static, localStorage only):
 * subject themes, study streak, "continue learning" memory, celebration toast,
 * Pomodoro timer and the draggable dot-product SVG.
 */

import { normalizeCourseThemeKey } from "./schema.js";
import { getEffectsLock } from "./ui_engine.js";

/* ---------- Subject colour themes (100% deterministic / schema-driven) ---------- */
const THEME_PALETTE = [
  {
    key: "indigo",
    accent: "#4f46e5",
    rgb: "79, 70, 229",
    mesh: "radial-gradient(circle at 15% 20%, rgba(129, 140, 248, 0.72), transparent 55%), radial-gradient(circle at 85% 75%, rgba(168, 85, 247, 0.65), transparent 55%), linear-gradient(135deg, #1e1b4b 0%, #3730a3 50%, #4f46e5 100%)",
  },
  {
    key: "cyan",
    accent: "#0891b2",
    rgb: "8, 145, 178",
    mesh: "radial-gradient(circle at 20% 25%, rgba(56, 189, 248, 0.7), transparent 55%), radial-gradient(circle at 85% 70%, rgba(99, 102, 241, 0.62), transparent 55%), linear-gradient(135deg, #0f172a 0%, #1d4ed8 48%, #06b6d4 100%)",
  },
  {
    key: "emerald",
    accent: "#10b981",
    rgb: "16, 185, 129",
    mesh: "radial-gradient(circle at 18% 20%, rgba(52, 211, 153, 0.65), transparent 55%), radial-gradient(circle at 82% 80%, rgba(20, 184, 166, 0.6), transparent 55%), linear-gradient(135deg, #064e3b 0%, #059669 52%, #14b8a6 100%)",
  },
  {
    key: "amber",
    accent: "#f59e0b",
    rgb: "245, 158, 11",
    mesh: "radial-gradient(circle at 20% 20%, rgba(251, 191, 36, 0.65), transparent 55%), radial-gradient(circle at 85% 80%, rgba(249, 115, 22, 0.6), transparent 55%), linear-gradient(135deg, #451a03 0%, #b45309 50%, #f59e0b 100%)",
  },
  {
    key: "rose",
    accent: "#f43f5e",
    rgb: "244, 63, 94",
    mesh: "radial-gradient(circle at 20% 20%, rgba(251, 113, 133, 0.65), transparent 55%), radial-gradient(circle at 85% 80%, rgba(236, 72, 153, 0.58), transparent 55%), linear-gradient(135deg, #4c0519 0%, #be123c 50%, #f43f5e 100%)",
  },
  {
    key: "violet",
    accent: "#a855f7",
    rgb: "168, 85, 247",
    mesh: "radial-gradient(circle at 20% 20%, rgba(192, 132, 252, 0.65), transparent 55%), radial-gradient(circle at 85% 80%, rgba(139, 92, 246, 0.6), transparent 55%), linear-gradient(135deg, #2e1065 0%, #6d28d9 50%, #a855f7 100%)",
  },
];

export function getCourseTheme(course, index = 0) {
  const explicit = normalizeCourseThemeKey(course);
  if (explicit) {
    const found = THEME_PALETTE.find((t) => t.key === explicit);
    if (found) return found;
  }
  const seed = String(course?.slug || course?.id || course?.title || "");
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return THEME_PALETTE[(hash + index) % THEME_PALETTE.length];
}

/* ---------- Streak & last visit ---------- */
const STREAK_KEY = "la_streak_days_v1";
const VISIT_KEY = "la_last_visit_v1";

const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function touchStudyDay() {
  const days = new Set(readJson(STREAK_KEY, []));
  days.add(dayKey());
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify([...days].sort().slice(-400)));
  } catch {
    // storage unavailable — streak is optional
  }
}

export function getStreakInfo() {
  const days = new Set(readJson(STREAK_KEY, []));
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1); // today not studied yet: streak still alive
  let current = 0;
  while (days.has(dayKey(cursor))) {
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  const week = [];
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateLabel = `${d.getDate()}/${d.getMonth() + 1}`;
    week.push({ label: labels[d.getDay()], dateLabel, done: days.has(dayKey(d)), today: i === 0 });
  }
  return { current, total: days.size, studiedToday: days.has(dayKey()), week };
}

export function recordVisit({ courseId, lessonId, sectionId = "" }) {
  if (!courseId || !lessonId) return;
  try {
    localStorage.setItem(VISIT_KEY, JSON.stringify({ courseId, lessonId, sectionId, ts: Date.now() }));
  } catch {
    // ignore
  }
  touchStudyDay();
}

export function getLastVisit() {
  const v = readJson(VISIT_KEY, null);
  return v && v.courseId && v.lessonId ? v : null;
}

/* ---------- Celebration toast ---------- */
export function celebrate(message) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const el = document.createElement("div");
  el.className = "toast toast-celebrate";
  const colors = ["#6366f1", "#10b981", "#06b6d4", "#f59e0b", "#f43f5e", "#a855f7"];
  const confetti = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const dist = 26 + (i % 3) * 12;
    return `<i style="--dx:${Math.round(Math.cos(angle) * dist)}px;--dy:${Math.round(Math.sin(angle) * dist) - 10}px;background:${colors[i % colors.length]};animation-delay:${(i % 4) * 25}ms"></i>`;
  }).join("");
  el.innerHTML = `<span class="celebrate-burst" aria-hidden="true">${confetti}</span><span class="celebrate-emoji">🎉</span><span></span>`;
  el.lastElementChild.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

/* ---------- Pomodoro ---------- */
const POMO_KEY = "la_pomodoro_v1";
const POMO_MODES = {
  focus: { label: "Tập trung", minutes: 25 },
  rest: { label: "Nghỉ", minutes: 5 },
};
const pomo = Object.assign({ mode: "focus", running: false, endAt: 0, remainingMs: 25 * 60 * 1000, sessions: 0, day: dayKey() }, readJson(POMO_KEY, {}));
if (pomo.day !== dayKey()) {
  pomo.sessions = 0;
  pomo.day = dayKey();
}
const pomoMounts = new Set();
let pomoTimer = 0;
let pomoDocClickBound = false;
let pomoVisBound = false;

/* ---------- Focus Ambient Sound (Web Audio API, zero external files) ---------- */
const FOCUS_SOUND_KEY = "la_focus_sound_v1";
const FOCUS_VOL_KEY = "la_focus_sound_vol_v1";
const VALID_SOUNDS = ["off", "rain", "brown", "paper"];
let currentSoundMode = "off";
let currentVolumePct = 55;
try {
  const saved = localStorage.getItem(FOCUS_SOUND_KEY) || "off";
  if (VALID_SOUNDS.includes(saved)) currentSoundMode = saved;
  const savedVol = Number(localStorage.getItem(FOCUS_VOL_KEY));
  if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 100) {
    currentVolumePct = Math.round(savedVol);
  }
} catch {
  currentSoundMode = "off";
}
const SOUND_BASE_GAIN = { rain: 0.14, brown: 0.19, paper: 0.16 };
const SOUND_META = {
  off: { label: "Tắt" },
  rain: { label: "Mưa nhẹ" },
  brown: { label: "Brown Noise" },
  paper: { label: "Lật giấy" },
};
let ambientAudio = null; // { ctx, source, gain, mode, paperTimer }
const ambientMounts = new Set();

function computeMasterGain(mode, volPct = currentVolumePct) {
  const base = SOUND_BASE_GAIN[mode] || 0.14;
  return base * Math.max(0, Math.min(1, volPct / 100));
}

function stopAmbientAudio() {
  if (!ambientAudio) return;
  if (ambientAudio.paperTimer) {
    window.clearTimeout(ambientAudio.paperTimer);
  }
  try {
    ambientAudio.source?.stop?.();
    ambientAudio.ctx?.close?.();
  } catch {
    // ignore cleanup errors
  }
  ambientAudio = null;
}

function syncAmbientMounts(force = false) {
  ambientMounts.forEach((m) => (m.isConnected ? m.__render?.(force) : ambientMounts.delete(m)));
}

function setFocusVolume(pct) {
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  currentVolumePct = clamped;
  try {
    localStorage.setItem(FOCUS_VOL_KEY, String(clamped));
  } catch {
    // ignore
  }
  if (ambientAudio?.gain && ambientAudio?.ctx) {
    try {
      const target = computeMasterGain(ambientAudio.mode, clamped);
      ambientAudio.gain.gain.setTargetAtTime(target, ambientAudio.ctx.currentTime, 0.04);
    } catch {
      ambientAudio.gain.gain.value = computeMasterGain(ambientAudio.mode, clamped);
    }
  }
  syncAmbientMounts(true);
}

function triggerPaperRustle(ctx, masterGain) {
  if (!ctx || ctx.state !== "running") return;
  const dur = 0.24;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    const t = i / len;
    const env = Math.sin(Math.PI * t) * Math.pow(1 - t * 0.45, 1.3);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.4;
  bp.frequency.setValueAtTime(1100, ctx.currentTime);
  bp.frequency.exponentialRampToValueAtTime(2500, ctx.currentTime + dur * 0.85);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.65, ctx.currentTime + 0.04);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

  src.connect(bp).connect(g).connect(masterGain);
  src.start(ctx.currentTime);
  src.stop(ctx.currentTime + dur + 0.02);
}

function setFocusSound(mode, userInitiated = false) {
  const next = VALID_SOUNDS.includes(mode) ? mode : "off";
  currentSoundMode = next;
  try {
    localStorage.setItem(FOCUS_SOUND_KEY, next);
  } catch {
    // ignore
  }
  stopAmbientAudio();
  if (next !== "off" && userInitiated) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const out = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < bufferSize; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + (next === "brown" ? 0.025 : 0.04) * white) / (next === "brown" ? 1.025 : 1.04);
          if (next === "rain") {
            out[i] = white * 0.16 + last * 0.85;
          } else if (next === "brown") {
            out[i] = last * 1.55;
          } else {
            // Subtle quiet study room floor underneath periodic paper turns
            out[i] = last * 0.35;
          }
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = next === "rain" ? 1500 : next === "brown" ? 360 : 520;

        const gain = ctx.createGain();
        gain.gain.value = computeMasterGain(next, currentVolumePct);

        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(0);

        const engine = { ctx, source, gain, mode: next, paperTimer: 0 };
        ambientAudio = engine;

        if (next === "paper") {
          triggerPaperRustle(ctx, gain);
          const scheduleNext = () => {
            if (ambientAudio !== engine) return;
            const delay = 3600 + Math.random() * 3200;
            engine.paperTimer = window.setTimeout(() => {
              if (ambientAudio !== engine) return;
              triggerPaperRustle(ctx, gain);
              scheduleNext();
            }, delay);
          };
          scheduleNext();
        }
      }
    } catch {
      // audio API unavailable or blocked
    }
  }
  syncAmbientMounts(true);
  pomoMounts.forEach((m) => (m.isConnected ? m.__render?.(true) : pomoMounts.delete(m)));
}

function syncPomoTimer() {
  if (pomo.running && pomoMounts.size > 0) {
    if (!pomoTimer) pomoTimer = setInterval(pomoTick, 1000);
  } else if (pomoTimer) {
    clearInterval(pomoTimer);
    pomoTimer = 0;
  }
}

function closeAllPomoPopovers() {
  pomoMounts.forEach((m) => {
    m.querySelector(".pomo-pop")?.classList.add("hidden");
    m.querySelector(".pomo-btn")?.setAttribute("aria-expanded", "false");
  });
  ambientMounts.forEach((m) => {
    if (!m.isConnected) {
      ambientMounts.delete(m);
      return;
    }
    m.querySelector(".ambient-pop")?.classList.add("hidden");
    m.querySelector(".ambient-btn")?.setAttribute("aria-expanded", "false");
  });
}

function savePomo() {
  try {
    localStorage.setItem(POMO_KEY, JSON.stringify(pomo));
  } catch {
    // ignore
  }
}

const fmtClock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.22].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    // audio is optional
  }
}

function currentRemaining() {
  return pomo.running ? Math.max(0, pomo.endAt - Date.now()) : pomo.remainingMs;
}

function switchMode(mode) {
  pomo.mode = mode;
  pomo.running = false;
  pomo.remainingMs = POMO_MODES[mode].minutes * 60 * 1000;
  savePomo();
}

function pomoTick() {
  if (pomo.running && currentRemaining() <= 0) {
    const wasFocus = pomo.mode === "focus";
    if (wasFocus) pomo.sessions += 1;
    beep();
    celebrate(wasFocus ? "Xong 1 phiên tập trung! Nghỉ 5 phút nhé." : "Hết giờ nghỉ — vào phiên mới thôi!");
    switchMode(wasFocus ? "rest" : "focus");
  }
  pomoMounts.forEach((m) => (m.isConnected ? m.__render() : pomoMounts.delete(m)));
  syncPomoTimer();
}

function pomoToggleRun() {
  if (pomo.running) {
    pomo.remainingMs = currentRemaining();
    pomo.running = false;
  } else {
    pomo.endAt = Date.now() + pomo.remainingMs;
    pomo.running = true;
  }
  savePomo();
  pomoTick();
}

export function mountPomodoro(host, { position = "append" } = {}) {
  if (!host) return;
  if (!pomoDocClickBound) {
    pomoDocClickBound = true;
    document.addEventListener("click", closeAllPomoPopovers);
  }
  if (!pomoVisBound) {
    pomoVisBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && pomo.running) pomoTick();
    });
  }
  pomoMounts.forEach((m) => { if (!m.isConnected) pomoMounts.delete(m); });
  const wrap = document.createElement("div");
  wrap.className = "pomo-widget";
  wrap.innerHTML = `
    <button type="button" class="pomo-btn" aria-haspopup="true" aria-expanded="false" title="Đồng hồ Pomodoro">
      <svg class="ui-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M9 2h6"/></svg>
      <span class="pomo-time">25:00</span>
    </button>
    <div class="pomo-pop hidden" role="dialog" aria-label="Pomodoro">
      <div class="pomo-modes">
        <button type="button" data-mode="focus">Tập trung 25′</button>
        <button type="button" data-mode="rest">Nghỉ 5′</button>
      </div>
      <div class="pomo-big">25:00</div>
      <div class="pomo-actions">
        <button type="button" class="pomo-start btn btn-primary btn-sm">Bắt đầu</button>
        <button type="button" class="pomo-reset btn btn-secondary btn-sm">Đặt lại</button>
      </div>
      <div class="pomo-sessions"></div>
    </div>`;
  position === "prepend" ? host.prepend(wrap) : host.appendChild(wrap);

  const btn = wrap.querySelector(".pomo-btn");
  const pop = wrap.querySelector(".pomo-pop");
  const timeEl = wrap.querySelector(".pomo-time");
  const bigEl = wrap.querySelector(".pomo-big");
  const startEl = wrap.querySelector(".pomo-start");
  const sessionsEl = wrap.querySelector(".pomo-sessions");
  const modeBtns = wrap.querySelectorAll("[data-mode]");
  let lastSnap = "";

  wrap.__render = (force = false) => {
    const rem = currentRemaining();
    const t = fmtClock(rem);
    const total = POMO_MODES[pomo.mode].minutes * 60 * 1000;
    const pct = Math.round((1 - rem / total) * 100);
    const snap = `${t}|${pomo.running}|${pomo.mode}|${pomo.sessions}|${pct}`;
    if (!force && snap === lastSnap) return;
    lastSnap = snap;

    timeEl.textContent = t;
    bigEl.textContent = t;
    startEl.textContent = pomo.running ? "Tạm dừng" : "Bắt đầu";
    btn.classList.toggle("is-running", pomo.running);
    btn.classList.toggle("is-rest", pomo.mode === "rest");
    modeBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.mode === pomo.mode));
    sessionsEl.textContent = `Hôm nay: ${pomo.sessions} phiên tập trung`;
    wrap.style.setProperty("--pomo-pct", `${pct}%`);
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const wasHidden = pop.classList.contains("hidden");
    closeAllPomoPopovers();
    if (wasHidden) {
      pop.classList.remove("hidden");
      btn.setAttribute("aria-expanded", "true");
    }
  });
  pop.addEventListener("click", (e) => e.stopPropagation());
  startEl.addEventListener("click", pomoToggleRun);
  wrap.querySelector(".pomo-reset").addEventListener("click", () => {
    switchMode(pomo.mode);
    pomoTick();
  });
  modeBtns.forEach((b) =>
    b.addEventListener("click", () => {
      switchMode(b.dataset.mode);
      pomoTick();
    })
  );

  pomoMounts.add(wrap);
  wrap.__render();
  syncPomoTimer();
}

export function mountAmbientSound(host, { position = "prepend" } = {}) {
  if (!host) return;
  if (!pomoDocClickBound) {
    pomoDocClickBound = true;
    document.addEventListener("click", closeAllPomoPopovers);
  }
  const wrap = document.createElement("div");
  wrap.className = "ambient-widget";
  wrap.innerHTML = `
    <button type="button" class="ambient-btn" aria-haspopup="true" aria-expanded="false" title="Âm thanh tập trung">
      <span class="ambient-waves" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <span class="ambient-btn-label">Âm thanh</span>
    </button>
    <div class="ambient-pop hidden" role="dialog" aria-label="Âm thanh tập trung">
      <div class="ambient-pop-head">
        <strong>Âm thanh tập trung</strong>
        <span class="ambient-state-pill">Đang tắt</span>
      </div>
      <div class="ambient-mode-grid" role="group" aria-label="Chọn âm thanh nền">
        <button type="button" class="ambient-mode-btn" data-sound="off">🔇 Tắt</button>
        <button type="button" class="ambient-mode-btn" data-sound="rain">🌧️ Mưa nhẹ</button>
        <button type="button" class="ambient-mode-btn" data-sound="brown">🌊 Brown Noise</button>
        <button type="button" class="ambient-mode-btn" data-sound="paper">📄 Lật giấy</button>
      </div>
      <label class="ambient-vol-row">
        <span>Âm lượng</span>
        <input type="range" class="ambient-vol-slider" min="0" max="100" step="1" value="${currentVolumePct}" aria-label="Âm lượng âm thanh nền" />
        <strong class="ambient-vol-val">${currentVolumePct}%</strong>
      </label>
    </div>`;

  if (position === "after-pomo") {
    const pomoEl = host.querySelector(".pomo-widget");
    if (pomoEl) pomoEl.after(wrap);
    else host.prepend(wrap);
  } else if (position === "prepend") {
    host.prepend(wrap);
  } else {
    host.appendChild(wrap);
  }

  const btn = wrap.querySelector(".ambient-btn");
  const pop = wrap.querySelector(".ambient-pop");
  const btnLabel = wrap.querySelector(".ambient-btn-label");
  const statePill = wrap.querySelector(".ambient-state-pill");
  const modeBtns = wrap.querySelectorAll(".ambient-mode-btn");
  const volSlider = wrap.querySelector(".ambient-vol-slider");
  const volVal = wrap.querySelector(".ambient-vol-val");

  wrap.__render = () => {
    const active = ambientAudio ? currentSoundMode : "off";
    const isPlaying = active !== "off";
    btn.classList.toggle("is-playing", isPlaying);
    btnLabel.textContent = isPlaying ? SOUND_META[active]?.label || "Đang phát" : "Âm thanh";
    statePill.textContent = isPlaying ? SOUND_META[active]?.label || "Đang phát" : "Đang tắt";
    statePill.classList.toggle("is-on", isPlaying);
    modeBtns.forEach((b) => b.classList.toggle("is-active", b.dataset.sound === active));
    if (volSlider && Number(volSlider.value) !== currentVolumePct) {
      volSlider.value = String(currentVolumePct);
    }
    if (volVal) volVal.textContent = `${currentVolumePct}%`;
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const wasHidden = pop.classList.contains("hidden");
    closeAllPomoPopovers();
    if (wasHidden) {
      pop.classList.remove("hidden");
      btn.setAttribute("aria-expanded", "true");
    }
  });
  pop.addEventListener("click", (e) => e.stopPropagation());
  modeBtns.forEach((b) =>
    b.addEventListener("click", () => {
      setFocusSound(b.dataset.sound, true);
    })
  );
  volSlider?.addEventListener("input", () => {
    setFocusVolume(volSlider.value);
  });

  ambientMounts.forEach((m) => { if (!m.isConnected) ambientMounts.delete(m); });
  ambientMounts.add(wrap);
  wrap.__render(true);
}

/* ---------- Interactive Math Lab Toolbar & Draggable dot-product diagram ---------- */
export function mountMathLabToolbar(card, { badgeText = "", resetLabel = "↺ Reset vector", onReset } = {}) {
  const titleBox = card?.querySelector(".svg-subcard-title");
  if (!titleBox) return { setBadge() {} };

  const old = titleBox.querySelector(".math-lab-toolbar");
  if (old) old.remove();

  const bar = document.createElement("div");
  bar.className = "math-lab-toolbar";
  bar.innerHTML = `
    <span class="math-lab-badge"></span>
    <div class="math-lab-actions">
      <button type="button" class="math-lab-btn math-lab-labels-btn is-active" aria-pressed="true" title="Bật hoặc tắt hiển thị số đo góc & tọa độ">Số đo</button>
      <button type="button" class="math-lab-btn math-lab-reset-btn" title="Khôi phục trạng thái ban đầu"></button>
    </div>`;

  const badgeEl = bar.querySelector(".math-lab-badge");
  const labelsBtn = bar.querySelector(".math-lab-labels-btn");
  const resetBtn = bar.querySelector(".math-lab-reset-btn");
  badgeEl.textContent = badgeText;
  resetBtn.textContent = resetLabel;

  labelsBtn.addEventListener("click", () => {
    const hidden = card.classList.toggle("lab-labels-hidden");
    labelsBtn.classList.toggle("is-active", !hidden);
    labelsBtn.setAttribute("aria-pressed", String(!hidden));
  });

  resetBtn.addEventListener("click", () => {
    if (typeof onReset === "function") onReset();
  });

  titleBox.appendChild(bar);
  return {
    setBadge(text, isAccent = false) {
      badgeEl.textContent = text;
      badgeEl.classList.toggle("is-accent", Boolean(isAccent));
    },
  };
}

export function initDotProductDiagrams(container) {
  container.querySelectorAll('.svg-subcard[data-interactive="dot-drag"]').forEach((card) => {
    if (card.dataset.dotBound === "1") return;
    const svg = card.querySelector("svg");
    if (!svg) return;
    card.dataset.dotBound = "1";

    const W = 360;
    const H = 235;
    const OX = 180;
    const OY = 124;
    const S = 30; // px per unit
    const LIM_X = 5.4;
    const LIM_Y = 3.4;
    const DEFAULT_U = [3, 1];
    const DEFAULT_V = [1, 2.5];
    const state = { u: [...DEFAULT_U], v: [...DEFAULT_V] };

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.style.touchAction = "none";
    svg.innerHTML = `
      <defs><pattern id="dot-grid" width="${S}" height="${S}" patternUnits="userSpaceOnUse" x="${OX % S}" y="${OY % S}"><path d="M ${S} 0 L 0 0 0 ${S}" fill="none" stroke="var(--svg-grid)" stroke-width="1"/></pattern></defs>
      <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="8" fill="url(#dot-grid)"/>
      <line x1="10" y1="${OY}" x2="${W - 10}" y2="${OY}" stroke="var(--svg-axis)"/>
      <line x1="${OX}" y1="10" x2="${OX}" y2="${H - 10}" stroke="var(--svg-axis)"/>
      <path class="dd-arc" fill="var(--svg-plane-fill-a)" stroke="var(--svg-plane-stroke)" stroke-width="1.2"/>
      <text class="dd-ang lab-annot" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10.5" font-weight="700" fill="var(--svg-text)"></text>
      <line class="dd-proj lab-annot" stroke="var(--svg-text-muted)" stroke-width="1.4" stroke-dasharray="4 3"/>
      <line class="dd-u" stroke="var(--svg-u)" stroke-width="3" stroke-linecap="round"/>
      <line class="dd-v" stroke="var(--svg-v)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${OX}" cy="${OY}" r="3.2" fill="var(--svg-origin)"/>
      <circle class="dd-hu" r="9" fill="var(--svg-u)" fill-opacity="0.9" stroke="var(--svg-origin)" stroke-width="1.4" style="cursor:grab"/>
      <circle class="dd-hv" r="9" fill="var(--svg-v)" fill-opacity="0.9" stroke="var(--svg-origin)" stroke-width="1.4" style="cursor:grab"/>
      <text class="dd-lu" font-family="JetBrains Mono, monospace" font-size="11.5" font-weight="700" fill="var(--svg-u)">u</text>
      <text class="dd-lv" font-family="JetBrains Mono, monospace" font-size="11.5" font-weight="700" fill="var(--svg-v)">v</text>
      <text class="dd-readout lab-annot" x="${W / 2}" y="${H - 12}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="600" fill="var(--svg-text)"></text>`;

    const $ = (c) => svg.querySelector(c);
    const px = ([x, y]) => [OX + x * S, OY - y * S];
    const fmt = (n) => (Math.abs(n) < 0.005 ? "0" : n.toFixed(2).replace(/\.?0+$/, ""));

    // Angle slider (rotates v around the origin, keeping |v|)
    const titleBox = card.querySelector(".svg-subcard-title");
    const bar = document.createElement("div");
    bar.className = "eigen-slider-bar";
    bar.innerHTML = `<span class="eigen-slider-label">Góc giữa u và v: <strong class="dd-angle-val">0°</strong></span>
      <div class="eigen-slider-control"><span class="eigen-slider-bound">0°</span>
      <input type="range" class="eigen-lambda-slider dd-angle" min="0" max="180" step="5" value="0" aria-label="Góc giữa hai vector" />
      <span class="eigen-slider-bound">180°</span></div>`;
    titleBox?.appendChild(bar);
    const slider = bar.querySelector(".dd-angle");
    const angleVal = bar.querySelector(".dd-angle-val");

    const labToolbar = mountMathLabToolbar(card, {
      badgeText: "u·v = 5.5 · θ = 50°",
      resetLabel: "↺ Reset vector",
      onReset: () => {
        state.u = [...DEFAULT_U];
        state.v = [...DEFAULT_V];
        draw();
      },
    });

    const angleOf = (a) => Math.atan2(a[1], a[0]);
    const clampPt = (p) => [Math.max(-LIM_X, Math.min(LIM_X, p[0])), Math.max(-LIM_Y, Math.min(LIM_Y, p[1]))];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    function draw() {
      const [ux, uy] = px(state.u);
      const [vx, vy] = px(state.v);
      const lu = Math.hypot(...state.u);
      const lv = Math.hypot(...state.v);
      const dot = state.u[0] * state.v[0] + state.u[1] * state.v[1];
      const cos = lu && lv ? Math.max(-1, Math.min(1, dot / (lu * lv))) : 0;
      const deg = (Math.acos(cos) * 180) / Math.PI;
      const showCoords = !card.classList.contains("lab-labels-hidden");

      ["u", "v"].forEach((k) => {
        const [x, y] = k === "u" ? [ux, uy] : [vx, vy];
        const vec = state[k];
        const line = $(`.dd-${k}`);
        line.setAttribute("x1", OX);
        line.setAttribute("y1", OY);
        line.setAttribute("x2", x);
        line.setAttribute("y2", y);
        const h = $(`.dd-h${k}`);
        h.setAttribute("cx", x);
        h.setAttribute("cy", y);
        const lab = $(`.dd-l${k}`);
        lab.textContent = showCoords ? `${k}(${fmt(vec[0])}, ${fmt(vec[1])})` : k;
        lab.setAttribute("x", clamp(x + (x >= OX ? 12 : -72), 14, W - 78));
        lab.setAttribute("y", clamp(y + (y <= OY ? -10 : 18), 20, H - 24));
      });

      // angle arc
      const r = 26;
      const a1 = Math.atan2(OY - uy, ux - OX);
      const a2 = Math.atan2(OY - vy, vx - OX);
      let diff = a2 - a1;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      const p1 = [OX + r * Math.cos(a1), OY - r * Math.sin(a1)];
      const p2 = [OX + r * Math.cos(a2), OY - r * Math.sin(a2)];
      $(".dd-arc").setAttribute("d", `M ${OX} ${OY} L ${p1[0]} ${p1[1]} A ${r} ${r} 0 0 ${diff > 0 ? 0 : 1} ${p2[0]} ${p2[1]} Z`);
      const midA = a1 + diff / 2;
      const angLabel = $(".dd-ang");
      if (angLabel) {
        angLabel.textContent = `${Math.round(deg)}°`;
        angLabel.setAttribute("x", (OX + (r + 14) * Math.cos(midA)).toFixed(1));
        angLabel.setAttribute("y", (OY - (r + 14) * Math.sin(midA) + 4).toFixed(1));
      }

      // projection of v on u
      const k = lu ? dot / (lu * lu) : 0;
      const [qx, qy] = px([state.u[0] * k, state.u[1] * k]);
      const proj = $(".dd-proj");
      proj.setAttribute("x1", vx);
      proj.setAttribute("y1", vy);
      proj.setAttribute("x2", qx);
      proj.setAttribute("y2", qy);

      const perp = Math.abs(dot) < 0.35;
      $(".dd-readout").textContent = `u·v = ${fmt(dot)}   θ ≈ ${Math.round(deg)}°${perp ? "   ⟂ vuông góc!" : dot < 0 ? "   (góc tù)" : ""}`;
      $(".dd-readout").setAttribute("fill", perp ? "var(--svg-u)" : "var(--svg-text)");
      angleVal.textContent = `${Math.round(deg)}°`;
      labToolbar.setBadge(`u·v = ${fmt(dot)} · θ = ${Math.round(deg)}° · ‖u‖ = ${fmt(lu)}${perp ? " · ⟂" : ""}`, perp);
      if (document.activeElement !== slider) slider.value = String(Math.round(deg / 5) * 5);
    }

    card.querySelector(".math-lab-labels-btn")?.addEventListener("click", () => {
      // Refresh u/v text between u(x,y) and bare u right after toggle runs
      window.requestAnimationFrame(draw);
    });

    function toUnits(evt) {
      const pt = svg.createSVGPoint();
      pt.x = evt.clientX;
      pt.y = evt.clientY;
      const loc = pt.matrixTransform(svg.getScreenCTM().inverse());
      const raw = [(loc.x - OX) / S, (OY - loc.y) / S];
      const snapped = [Math.round(raw[0] * 4) / 4, Math.round(raw[1] * 4) / 4];
      return clampPt(snapped);
    }

    ["u", "v"].forEach((k) => {
      const handle = $(`.dd-h${k}`);
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        handle.style.cursor = "grabbing";
        const move = (ev) => {
          state[k] = toUnits(ev);
          draw();
        };
        const up = () => {
          handle.style.cursor = "grab";
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      });
    });

    slider.addEventListener("input", () => {
      const target = (Number(slider.value) * Math.PI) / 180;
      const lv = Math.hypot(...state.v) || 2;
      const base = angleOf(state.u);
      const sign = state.v[0] * state.u[1] - state.v[1] * state.u[0] > 0 ? -1 : 1; // keep v on its current side
      const ang = base + sign * target;
      state.v = clampPt([lv * Math.cos(ang), lv * Math.sin(ang)]);
      draw();
    });

    draw();
  });
}

/* ---------- 3D Tilt & Cursor Spotlight on Cards ---------- */
export function attachCardTiltSpotlight(root) {
  if (!root || typeof window === "undefined") return;
  const finePointer = window.matchMedia?.("(pointer: fine)")?.matches;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!finePointer) return;

  root.querySelectorAll(".tilt-card").forEach((card) => {
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    const update = () => {
      rafId = 0;
      if (getEffectsLock()) return;
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.min(1, Math.max(0, (lastX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (lastY - rect.top) / rect.height));
      card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      const isNotebook = document.documentElement.getAttribute("data-theme") === "notebook";
      if (!reduceMotion && !(isNotebook && card.classList.contains("subject-card"))) {
        const rx = (0.5 - py) * 7.2; // subtle +-3.6deg (<= +-4deg)
        const ry = (px - 0.5) * 7.6; // subtle +-3.8deg (<= +-4deg)
        card.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
        card.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
        if (card.classList.contains("hero-continue")) {
          const hvRx = (0.5 - py) * 18;
          const hvRy = (px - 0.5) * 24;
          const hvRz = (px - 0.5) * 6;
          const hvTx = (px - 0.5) * 10;
          const hvTy = (py - 0.5) * 7;
          card.style.setProperty("--hv-rx", `${hvRx.toFixed(2)}deg`);
          card.style.setProperty("--hv-ry", `${hvRy.toFixed(2)}deg`);
          card.style.setProperty("--hv-rz", `${hvRz.toFixed(2)}deg`);
          card.style.setProperty("--hv-tx", `${hvTx.toFixed(1)}px`);
          card.style.setProperty("--hv-ty", `${hvTy.toFixed(1)}px`);
        }
      }
    };

    card.addEventListener("pointermove", (e) => {
      if (getEffectsLock()) return;
      lastX = e.clientX;
      lastY = e.clientY;
      card.classList.add("is-tilting");
      if (!rafId) rafId = window.requestAnimationFrame(update);
    });

    card.addEventListener("pointerleave", () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.classList.remove("is-tilting");
      card.style.removeProperty("--rx");
      card.style.removeProperty("--ry");
      card.style.removeProperty("--hv-rx");
      card.style.removeProperty("--hv-ry");
      card.style.removeProperty("--hv-rz");
      card.style.removeProperty("--hv-tx");
      card.style.removeProperty("--hv-ty");
    });
  });
}

/* ---------- Desk Sticky Note Checklist Persistence ---------- */
const DESK_NOTE_KEY = "la_desk_sticky_note_v1";
const DESK_GOALS_KEY = "la_desk_goals_v1";

export function loadDeskStickyNote() {
  try {
    return localStorage.getItem(DESK_NOTE_KEY) || "";
  } catch {
    return "";
  }
}

export function saveDeskStickyNote(text) {
  try {
    localStorage.setItem(DESK_NOTE_KEY, String(text || ""));
  } catch {
    // ignore storage errors
  }
}

export function loadDeskGoals() {
  try {
    const raw = localStorage.getItem(DESK_GOALS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((g) => g && typeof g.text === "string" && g.text.trim())
          .map((g, i) => ({
            id: String(g.id || `g-${Date.now()}-${i}`),
            text: g.text.trim(),
            done: Boolean(g.done),
          }));
      }
    }
    const legacy = localStorage.getItem(DESK_NOTE_KEY);
    if (legacy && legacy.trim()) {
      const migrated = legacy
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text, idx) => ({ id: `g-mig-${idx}`, text, done: false }));
      saveDeskGoals(migrated);
      return migrated;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveDeskGoals(goals) {
  try {
    const clean = Array.isArray(goals)
      ? goals
          .filter((g) => g && typeof g.text === "string" && g.text.trim())
          .map((g) => ({ id: String(g.id), text: g.text.trim(), done: Boolean(g.done) }))
      : [];
    localStorage.setItem(DESK_GOALS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

/* ---------- Shared-Element Book-Opening Morph (FLIP) ---------- */
let pendingBookMorph = null;

export function captureBookMorph(el, slug) {
  if (!el || !slug) {
    pendingBookMorph = null;
    return;
  }
  const rect = el.getBoundingClientRect();
  pendingBookMorph = {
    slug,
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    ts: Date.now(),
  };
}

export function playBookMorph(targetEl, slug) {
  if (!pendingBookMorph || !targetEl || pendingBookMorph.slug !== slug) {
    pendingBookMorph = null;
    return;
  }
  const src = pendingBookMorph;
  pendingBookMorph = null;

  if (Date.now() - src.ts > 1600) return;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (reduceMotion || typeof targetEl.animate !== "function") return;

  const dst = targetEl.getBoundingClientRect();
  if (!dst.width || !dst.height) return;

  const dx = src.left - dst.left;
  const dy = src.top - dst.top;
  const sx = Math.max(0.25, src.width / dst.width);
  const sy = Math.max(0.25, src.height / dst.height);

  targetEl.style.transformOrigin = "left center";
  const anim = targetEl.animate(
    [
      {
        opacity: 0.72,
        transform: `perspective(1200px) translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotateY(-12deg)`,
      },
      {
        opacity: 1,
        transform: "perspective(1200px) translate3d(0, 0, 0) scale(1, 1) rotateY(0deg)",
      },
    ],
    {
      duration: 440,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "none",
    }
  );
  anim.onfinish = () => {
    targetEl.style.transformOrigin = "";
  };
}
