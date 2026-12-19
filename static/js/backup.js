/**
 * Learn Alone — Backup & Restore (100% Static localStorage Export/Import)
 * Includes schemaVersion validation, type-checked dry run, and rollback on quota errors.
 */

export const BACKUP_SCHEMA_VERSION = 2;
const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB

const BACKUP_KEY_SPECS = {
  learn_alone_state_v1: "json-object",
  uet_section_mastery: "json-object",
  uet_pinned_traps: "json-object",
  learn_alone_scratchpad_v1: "string",
  uet_exam_duration_pref: "number-str",
  uet_cram_mode: "bool-flag",
  la_default_cloze_v1: "bool-flag",
  uet_study_theme: "theme",
  uet_study_theme_v2: "theme",
  la_desk_goals_v1: "json-array",
  la_text_highlights_v1: "json-object",
  la_lesson_highlights_v1: "json-object",
  la_focus_sound_v1: "string",
  la_focus_sound_vol_v1: "number-str",
  la_srs_cards_v1: "json-object",
  la_last_visit_v1: "json-object",
  la_streak_days_v1: "json-object",
  la_focus_mode_v1: "bool-flag",
  la_unlocked_checkpoints_v1: "json-object",
  la_effects_lock_v1: "bool-flag",
  la_tactile_sfx_v1: "bool-flag",
  la_scrub_prefs_v1: "json-object",
};

const BACKUP_KEYS = Object.keys(BACKUP_KEY_SPECS);
const VALID_THEMES = new Set(["dark", "light", "notebook"]);

function isPlainObject(v) {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

function validateValueBySpec(key, value, spec) {
  if (typeof value !== "string") {
    return `Khóa "${key}" phải có kiểu chuỗi (string).`;
  }
  if (spec === "string") return null;
  if (spec === "bool-flag") {
    return value === "0" || value === "1" || value === "true" || value === "false"
      ? null
      : `Khóa "${key}" không phải giá trị bật/tắt hợp lệ.`;
  }
  if (spec === "theme") {
    return VALID_THEMES.has(value) ? null : `Khóa "${key}" chứa giao diện không hợp lệ.`;
  }
  if (spec === "number-str") {
    const n = Number(value);
    return Number.isFinite(n) ? null : `Khóa "${key}" không phải giá trị số hợp lệ.`;
  }
  if (spec === "json-object" || spec === "json-array") {
    let inner;
    try {
      inner = JSON.parse(value);
    } catch {
      return `Khóa "${key}" chứa dữ liệu JSON bị hỏng.`;
    }
    if (spec === "json-object" && !isPlainObject(inner)) {
      return `Khóa "${key}" phải là đối tượng JSON hợp lệ.`;
    }
    if (spec === "json-array" && !Array.isArray(inner)) {
      return `Khóa "${key}" phải là mảng JSON hợp lệ.`;
    }
  }
  return null;
}

export function exportStudyData() {
  const payload = {
    app: "Learn Alone",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    storage: {},
  };

  for (const key of BACKUP_KEYS) {
    try {
      const val = localStorage.getItem(key);
      if (val !== null) payload.storage[key] = val;
    } catch {
      // ignore storage read error
    }
  }

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const dateTag = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `learn-alone-backup-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return Object.keys(payload.storage).length;
}

export async function importStudyDataFromFile(file) {
  if (!file) throw new Error("Chưa chọn tệp JSON.");
  if (file.size > MAX_BACKUP_BYTES) {
    throw new Error("Tệp sao lưu quá lớn (tối đa 5 MB).");
  }

  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Tệp không đúng định dạng JSON hợp lệ.");
  }

  if (!isPlainObject(parsed)) {
    throw new Error("Cấu trúc tệp JSON không hợp lệ.");
  }
  if (parsed.app !== undefined && parsed.app !== "Learn Alone") {
    throw new Error("Tệp JSON không thuộc ứng dụng Learn Alone.");
  }

  const fileVersion = Number(parsed.schemaVersion ?? parsed.version ?? 1);
  if (!Number.isFinite(fileVersion) || fileVersion < 1 || fileVersion > BACKUP_SCHEMA_VERSION) {
    throw new Error(`Phiên bản schema sao lưu không được hỗ trợ (v${String(parsed.schemaVersion ?? parsed.version)}).`);
  }

  const storageObj = isPlainObject(parsed.storage) ? parsed.storage : null;
  if (!storageObj) {
    throw new Error("Tệp JSON thiếu mục 'storage' hợp lệ của Learn Alone.");
  }

  // Dry-run validation before writing a single byte to localStorage
  const validatedEntries = [];
  for (const key of BACKUP_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(storageObj, key)) continue;
    const rawVal = storageObj[key];
    const errMsg = validateValueBySpec(key, rawVal, BACKUP_KEY_SPECS[key]);
    if (errMsg) throw new Error(errMsg);
    validatedEntries.push([key, rawVal]);
  }

  if (validatedEntries.length === 0) {
    throw new Error("Không tìm thấy khóa dữ liệu học tập hợp lệ nào trong tệp sao lưu.");
  }

  // Snapshot previous values so quota/block failure rolls back atomically
  const snapshot = [];
  for (const [key] of validatedEntries) {
    try {
      snapshot.push([key, localStorage.getItem(key)]);
    } catch {
      throw new Error("Trình duyệt đang chặn quyền truy cập bộ nhớ cục bộ (localStorage).");
    }
  }

  try {
    for (const [key, val] of validatedEntries) {
      localStorage.setItem(key, val);
    }
  } catch {
    for (const [key, prev] of snapshot) {
      try {
        if (prev === null) localStorage.removeItem(key);
        else localStorage.setItem(key, prev);
      } catch {
        // best-effort rollback
      }
    }
    throw new Error("Không thể ghi dữ liệu (bộ nhớ cục bộ đầy hoặc bị chặn). Dữ liệu cũ được giữ nguyên.");
  }

  return validatedEntries.length;
}
