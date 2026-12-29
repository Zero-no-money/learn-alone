// Keep the working set in the URL so reloading a drill doesn't replace a solved question.
export function practiceLink(chapter) {
  const ids = chapter.exerciseIds || [];
  if (!ids.length) return null;
  const done = new Set(chapter.progress?.completedExercises || []);
  const pending = ids.filter((id) => !done.has(id));
  const picks = (pending.length ? pending : ids).slice(0, 5);
  const params = new URLSearchParams();
  picks.forEach((id) => params.append("practice", id));
  return {
    href: "#/exercises/course/" + encodeURIComponent(chapter.id) + "?" + params,
    label: (pending.length ? "Luyện " : "Ôn lại ") + picks.length + " câu",
  };
}

export function getPracticeItems(exercises, ids) {
  const byId = new Map(exercises.map((ex) => [ex.id, ex]));
  return [...new Set(ids)].map((id) => byId.get(id)).filter(Boolean).slice(0, 5);
}
