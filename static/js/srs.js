// Quantum Country style Inline Spaced Repetition (SM-2 lite)
// Persists card review schedules cleanly in localStorage["la_srs_cards_v1"]

const SRS_STORAGE_KEY = "la_srs_cards_v1";
const DAY_MS = 24 * 60 * 60 * 1000;

export function loadSrsStore() {
  try {
    const raw = localStorage.getItem(SRS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSrsStore(store) {
  try {
    localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

export function makeSrsKey(courseId, lessonId, sectionId, cardId) {
  return `${courseId}::${lessonId}::${sectionId}::${cardId}`;
}

export function getCardState(key) {
  const store = loadSrsStore();
  return store[key] || null;
}

export function formatNextReviewBadge(cardState) {
  if (!cardState) return "Chưa ôn tập";
  const now = Date.now();
  if (cardState.lastRating === "forgot" || cardState.dueAt <= now) {
    return "Cần ôn ngay hôm nay";
  }
  const diffDays = Math.max(1, Math.round((cardState.dueAt - now) / DAY_MS));
  return `Ôn lại sau ${diffDays} ngày`;
}

export function reviewSrsCard({
  courseId,
  lessonId,
  sectionId,
  cardId,
  title = "",
  question = "",
  rating,
}) {
  const store = loadSrsStore();
  const key = makeSrsKey(courseId, lessonId, sectionId, cardId);
  const prev = store[key] || { reps: 0, intervalDays: 0, ease: 2.5 };
  const now = Date.now();

  let reps = Number(prev.reps) || 0;
  let intervalDays = Number(prev.intervalDays) || 0;
  let ease = Number(prev.ease) || 2.5;
  let dueAt = now;

  if (rating === "forgot") {
    reps = 0;
    intervalDays = 0;
    ease = Math.max(1.3, Math.round((ease - 0.2) * 100) / 100);
    dueAt = now + 10 * 60 * 1000;
  } else if (rating === "hard") {
    reps += 1;
    intervalDays = reps === 1 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    ease = Math.max(1.3, Math.round((ease - 0.1) * 100) / 100);
    dueAt = now + intervalDays * DAY_MS;
  } else {
    reps += 1;
    if (reps === 1) intervalDays = 3;
    else if (reps === 2) intervalDays = 7;
    else intervalDays = Math.max(7, Math.round(intervalDays * ease));
    ease = Math.min(3.0, Math.round((ease + 0.1) * 100) / 100);
    dueAt = now + intervalDays * DAY_MS;
  }

  const nextState = {
    key,
    courseId,
    lessonId,
    sectionId,
    cardId,
    title: String(title || question || "Thẻ ghi nhớ").slice(0, 120),
    reps,
    intervalDays,
    ease,
    lastRating: rating,
    dueAt,
    updatedAt: now,
  };
  store[key] = nextState;
  saveSrsStore(store);
  return {
    state: nextState,
    badgeLabel: formatNextReviewBadge(nextState),
  };
}

export function getSrsDueSummary(courses = []) {
  const store = loadSrsStore();
  const validCourses = new Set((courses || []).map((c) => c.id));
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const cutoff = endOfToday.getTime();

  const tracked = Object.values(store).filter(
    (entry) => entry && entry.courseId && (!validCourses.size || validCourses.has(entry.courseId))
  );
  const dueCards = tracked
    .filter((entry) => Number(entry.dueAt || 0) <= cutoff)
    .sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));

  const dueByCourse = {};
  dueCards.forEach((c) => {
    dueByCourse[c.courseId] = (dueByCourse[c.courseId] || 0) + 1;
  });

  return {
    totalTracked: tracked.length,
    dueCount: dueCards.length,
    firstDue: dueCards[0] || null,
    dueByCourse,
  };
}
