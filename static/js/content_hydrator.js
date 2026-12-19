/**
 * Learn Alone — Universal Active-Learning Content Hydrator
 * Ensures EVERY lesson/course renders genuine Feynman intuition, Interactive Checkpoints,
 * 3D Flashcards, Comparison Matrix, and Obsidian Concept Graph — even on older JSON files.
 */

import { cleanLessonTitle } from "./schema.js";

function stripInlineMath(md) {
  return String(md || "")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveFeynmanIntuition({ sec, topicTitle = "", blockMarkdown = "" }) {
  const map = sec?.feynmanIntuitions;
  if (map && typeof map === "object") {
    if (topicTitle && map[topicTitle]) return map[topicTitle];
    if (map.default) return map.default;
  }
  if (typeof sec?.feynmanIntuition === "string" && sec.feynmanIntuition.trim()) {
    return sec.feynmanIntuition.trim();
  }

  // Deterministic intuitive derivation from block/section content
  const essMatch = String(blockMarkdown || "").match(/Bản chất[:\s]*\*?\*?\s*([^\n]+)/i);
  const rawEss = essMatch ? essMatch[1].replace(/^\*+\s*/, "").trim() : "";
  const label = topicTitle || sec?.title || "Khái niệm trọng tâm";
  const tags = Array.isArray(sec?.conceptTags) && sec.conceptTags.length
    ? sec.conceptTags.slice(0, 2).join(", ")
    : label;

  if (rawEss) {
    return `**Trực giác nhanh:** ${rawEss} Hãy hình dung **${label}** như quy tắc biến đổi giữa hai góc nhìn (hình học và tính toán trên dữ liệu), giúp tối ưu bài toán *${tags}* trong Khoa học Máy tính.`;
  }
  return `Hãy hình dung **${label}** như một công cụ mô hình hóa sự thay đổi cục bộ và cấu trúc tổng thể của hệ thống. Khi nắm chắc mối liên hệ trong **${tags}**, bạn có thể đọc nhanh kết quả bài thi mà không cần ghi nhớ máy móc.`;
}

export function resolveCheckpoint({ sec, topicTitle = "", idx = 0 }) {
  if (sec?.checkpoints && typeof sec.checkpoints === "object") {
    if (topicTitle && sec.checkpoints[topicTitle]) return sec.checkpoints[topicTitle];
    if (idx === 0 && sec.checkpoints.default) return sec.checkpoints.default;
  }
  if (sec?.checkpoint && typeof sec.checkpoint === "object" && Array.isArray(sec.checkpoint.options) && sec.checkpoint.options.length >= 2) {
    return sec.checkpoint;
  }

  const label = topicTitle || sec?.title || "mục này";
  const firstTip = Array.isArray(sec?.examTips) && sec.examTips[0]
    ? stripInlineMath(sec.examTips[0]).slice(0, 115)
    : `Kiểm tra kỹ điều kiện giả thiết trước khi áp dụng công thức của ${stripInlineMath(label)}`;

  return {
    question: `Khi áp dụng kiến thức của **${label}**, nguyên tắc nào sau đây cần ưu tiên kiểm tra ĐẦU TIÊN?`,
    options: [
      firstTip,
      "Bỏ qua toàn bộ điều kiện xác định và thay trực tiếp số bất kỳ",
      "Chỉ dựa vào phỏng đoán trực giác mà không đối chiếu công thức cốt lõi",
    ],
    correctIndex: 0,
    explanation: `Chuẩn! Luôn rà soát giả thiết và mẹo tránh sai trước khi tính toán chi tiết ở Khối 2–4.`,
  };
}

export function resolveFlashcards({ sec, lesson }) {
  if (Array.isArray(sec?.flashcards) && sec.flashcards.length) return sec.flashcards;
  if (Array.isArray(sec?.activeRecall) && sec.activeRecall.length) return sec.activeRecall;

  const title = sec?.title || lesson?.title || "Khái niệm cốt lõi";
  const tip = Array.isArray(sec?.examTips) && sec.examTips[0]
    ? sec.examTips[0]
    : `Ôn kỹ định nghĩa, công thức cốt lõi và các điều kiện áp dụng trong mục **${title}**.`;

  return [
    {
      id: `auto-fc-${sec?.id || "sec"}`,
      question: `Nêu bản chất cốt lõi và bẫy cần tránh khi làm bài tập phần **${title}**?`,
      answerMarkdown: tip,
    },
  ];
}

export function resolveComparisonTable(lesson) {
  if (lesson?.comparisonTable && Array.isArray(lesson.comparisonTable.rows) && lesson.comparisonTable.rows.length) {
    return lesson.comparisonTable;
  }
  const secs = lesson?.sections || [];
  if (!secs.length) return null;
  return {
    title: `Bảng đối chiếu nhanh — ${cleanLessonTitle(lesson?.title || "")}`,
    columns: ["Khái niệm", "Điều kiện / Bản chất", "Dấu hiệu nhận biết khi thi"],
    rows: secs.map((s) => {
      const tip = Array.isArray(s.examTips) && s.examTips[0]
        ? s.examTips[0]
        : "Áp dụng đúng các bước ở Khối Thuật toán và đối chiếu giả thiết";
      const tags = Array.isArray(s.conceptTags) && s.conceptTags.length
        ? s.conceptTags.join(" · ")
        : "Trọng tâm chương";
      return [s.title || "Mục học", tags, tip];
    }),
  };
}

export function resolveConceptGraph(course) {
  const existing = course?.conceptGraph;
  if (existing && Array.isArray(existing.nodes) && existing.nodes.length >= 2 && Array.isArray(existing.edges)) {
    return existing;
  }
  const lessons = course?.lessons || [];
  const nodes = [];
  const edges = [];
  lessons.forEach((l) => {
    const secs = l.sections || [];
    secs.forEach((s) => {
      const shortLabel = stripInlineMath(s.title || l.title || "").slice(0, 26);
      nodes.push({
        id: `${l.id}::${s.id}`,
        label: shortLabel || s.id,
        lessonId: l.id,
        sectionId: s.id,
        note: cleanLessonTitle(l.title || ""),
      });
    });
  });
  for (let i = 0; i < nodes.length - 1; i++) {
    edges.push({
      from: nodes[i].id,
      to: nodes[i + 1].id,
      label: nodes[i].lessonId === nodes[i + 1].lessonId ? "tiếp nối" : "liên bài",
    });
  }
  return nodes.length >= 2 ? { nodes, edges } : null;
}
