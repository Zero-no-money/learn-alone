/**
 * Learn Alone — Backup & Restore (100% Static localStorage Export/Import)
 */

const BACKUP_KEYS = [
  "learn_alone_state_v1",
  "uet_section_mastery",
  "uet_pinned_traps",
  "learn_alone_scratchpad_v1",
  "uet_exam_duration_pref",
  "uet_cram_mode",
  "la_default_cloze_v1",
  "uet_study_theme_v2",
  "la_desk_goals_v1",
  "la_text_highlights_v1",
  "la_lesson_highlights_v1",
  "la_focus_sound_v1",
  "la_focus_sound_vol_v1",
  "la_srs_cards_v1",
  "la_last_visit_v1",
  "la_streak_days_v1",
  "la_focus_mode_v1",
  "la_unlocked_checkpoints_v1",
  "la_effects_lock_v1",
  "la_tactile_sfx_v1",
];

export function exportStudyData() {
  const payload = {
    app: "Learn Alone",
    version: 1,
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
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Tệp không đúng định dạng JSON hợp lệ.");
  }

  const storageObj = parsed?.storage && typeof parsed.storage === "object" ? parsed.storage : null;
  if (!storageObj) {
    throw new Error("Tệp JSON không phải bản sao lưu hợp lệ của Learn Alone.");
  }

  let restoredCount = 0;
  for (const key of BACKUP_KEYS) {
    if (Object.prototype.hasOwnProperty.call(storageObj, key) && typeof storageObj[key] === "string") {
      localStorage.setItem(key, storageObj[key]);
      restoredCount += 1;
    }
  }

  if (restoredCount === 0) {
    throw new Error("Không tìm thấy dữ liệu học tập nào trong tệp sao lưu.");
  }
  return restoredCount;
}
