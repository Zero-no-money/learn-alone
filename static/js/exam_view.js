import { api } from "./api.js";
import { enhanceAcademicDom, escapeHtml, renderMarkdownHtml } from "./renderer.js";

function formatTime(totalSec) {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function vnuGradeFromScore(score10) {
  const s = Math.round(Math.max(0, Math.min(10, score10)) * 100) / 100;
  if (s >= 9.0) return { score10: s, letter: "A+", gpa4: 4.0 };
  if (s >= 8.5) return { score10: s, letter: "A", gpa4: 3.7 };
  if (s >= 8.0) return { score10: s, letter: "B+", gpa4: 3.5 };
  if (s >= 7.0) return { score10: s, letter: "B", gpa4: 3.0 };
  if (s >= 6.5) return { score10: s, letter: "C+", gpa4: 2.5 };
  if (s >= 5.5) return { score10: s, letter: "C", gpa4: 2.0 };
  if (s >= 5.0) return { score10: s, letter: "D+", gpa4: 1.5 };
  if (s >= 4.0) return { score10: s, letter: "D", gpa4: 1.0 };
  return { score10: s, letter: "F", gpa4: 0.0 };
}

export async function renderExamListView(root, { courseId }) {
  root.innerHTML = `<div class="loading-box">Đang tải danh sách đề thi...</div>`;
  try {
    const course = await api.getCourse(courseId);
    const attemptsByExam = {};
    (course.attempts || []).forEach((a) => {
      attemptsByExam[a.examId] = attemptsByExam[a.examId] || [];
      attemptsByExam[a.examId].push(a);
    });

    const cards = (course.exams || []).length
      ? course.exams
          .map((e) => {
            const hist = attemptsByExam[e.id] || [];
            const diff = e.difficultyBreakdown || {};
            return `
              <article class="card course-card">
                <div class="course-code-row">
                  <span class="tag tag-primary">${e.durationMinutes} phút • Thang ${e.totalPoints}</span>
                  <span class="tag ${e.examStyle === "open_book" ? "tag-success" : "tag-warning"}">
                    ${e.examStyle === "open_book" ? "Được dùng tài liệu giấy" : "Đề đóng (không tài liệu)"}
                  </span>
                </div>
                <div>
                  <h2 style="margin:0 0 4px;font-size:1.15rem;">${escapeHtml(e.title)}</h2>
                  <p style="margin:0;color:var(--text-muted);font-size:0.88rem;">${escapeHtml(e.description || "")}</p>
                </div>
                <div class="stats-row">
                  <span class="tag">${e.questionCount} câu</span>
                  <span class="tag">Nền tảng: ${diff.foundation || 0}</span>
                  <span class="tag">Vận dụng: ${diff.application || 0}</span>
                  <span class="tag">Nâng cao: ${diff.advanced || 0}</span>
                </div>
                ${
                  hist.length
                    ? `<div style="font-size:0.84rem;color:var(--text-muted);">Lần gần nhất: <strong>${hist[0].score10}/10 (${escapeHtml(hist[0].letter)})</strong> • Đã làm ${hist.length} lần</div>`
                    : `<div style="font-size:0.84rem;color:var(--text-muted);">Chưa làm đề này</div>`
                }
                <div class="card-actions">
                  <a class="btn btn-primary btn-sm" href="#/course/${encodeURIComponent(courseId)}/exam/${encodeURIComponent(e.id)}">Bắt đầu làm đề</a>
                </div>
              </article>
            `;
          })
          .join("")
      : `<div class="empty-box">Chưa có đề thi nào cho môn này.</div>`;

    const firstLesson = course.lessons?.[0]?.id;
    root.innerHTML = `
      <div class="page-header">
        <div>
          <div style="font-size:0.86rem;color:var(--text-muted);margin-bottom:4px;">
            <a href="#/">← Môn học</a> / <span class="mono">${escapeHtml(course.code)}</span> ${escapeHtml(course.title)}
          </div>
          <h1>Phòng Thi thử chuẩn UET</h1>
          <p>Ẩn đáp án khi làm bài, tự lưu nháp, tự động chấm trắc nghiệm và chấm tự luận theo biểu điểm từng ý thang 10 VNU.</p>
        </div>
        ${
          firstLesson
            ? `<a class="btn btn-secondary btn-sm" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(firstLesson)}">📖 Quay lại bài học</a>`
            : ""
        }
      </div>
      <div class="course-grid">${cards}</div>
    `;
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Lỗi tải phòng thi: ${escapeHtml(err.message)}</div>`;
  }
}

export async function renderExamRoom(root, { courseId, examId, showToast, refreshMistakeBadge, onCleanup }) {
  root.innerHTML = `<div class="loading-box">Đang mở đề thi...</div>`;
  let timerHandle = null;
  let draftTimeout = null;
  const clearTimers = () => {
    if (timerHandle) clearInterval(timerHandle);
    if (draftTimeout) clearTimeout(draftTimeout);
  };
  onCleanup(clearTimers);

  try {
    const { course, exam, draft, attempts } = await api.getExam(courseId, examId);
    const totalSeconds = (exam.durationMinutes || 90) * 60;

    let phase = "taking"; // "taking" | "grading" | "done"
    let timedMode = true;
    let paused = false;
    let remainingSeconds = draft?.remainingSeconds ?? totalSeconds;
    const answers = { ...(draft?.answers || {}) };
    const flagged = new Set(draft?.flagged || []);
    const checkedRubric = {};
    const mistakeNotes = {};
    let savedAttempt = null;

    const scheduleDraftSave = () => {
      if (phase !== "taking") return;
      if (draftTimeout) clearTimeout(draftTimeout);
      draftTimeout = setTimeout(() => {
        api
          .saveExamDraft({
            courseId,
            examId,
            answers,
            flagged: Array.from(flagged),
            remainingSeconds: timedMode ? remainingSeconds : null,
          })
          .catch(() => {});
      }, 600);
    };

    const startTimer = () => {
      if (timerHandle) clearInterval(timerHandle);
      timerHandle = setInterval(() => {
        if (phase !== "taking" || !timedMode || paused) return;
        remainingSeconds = Math.max(0, remainingSeconds - 1);
        const el = document.getElementById("exam-timer-val");
        if (el) {
          el.textContent = formatTime(remainingSeconds);
          el.classList.toggle("urgent", remainingSeconds <= 300);
        }
        if (remainingSeconds === 0) {
          clearTimers();
          showToast("Hết giờ làm bài! Chuyển sang bước chấm điểm & đối chiếu lời giải.");
          enterGradingPhase();
        }
      }, 1000);
    };

    const computeLiveGrading = () => {
      let earned = 0;
      const perQuestion = {};
      for (const q of exam.questions || []) {
        if (q.type === "mcq") {
          const ok = answers[q.id] && answers[q.id] === q.correctOptionId;
          const pts = ok ? Number(q.points) : 0;
          earned += pts;
          perQuestion[q.id] = { earned: pts, max: Number(q.points), full: ok };
        } else {
          const checkedSet = new Set(checkedRubric[q.id] || []);
          let pts = 0;
          for (const r of q.rubric || []) {
            if (checkedSet.has(r.id)) pts += Number(r.points);
          }
          pts = Math.min(Number(q.points), Math.round(pts * 100) / 100);
          earned += pts;
          perQuestion[q.id] = { earned: pts, max: Number(q.points), full: pts >= Number(q.points) - 1e-6 };
        }
      }
      const totalPts = Number(exam.totalPoints || 10);
      const score10 = totalPts > 0 ? (earned / totalPts) * 10 : 0;
      return { earned: Math.round(earned * 100) / 100, totalPts, vnu: vnuGradeFromScore(score10), perQuestion };
    };

    const enterGradingPhase = () => {
      phase = "grading";
      clearTimers();
      paint();
    };

    const paint = () => {
      const diffLabel = { foundation: "Nền tảng", application: "Vận dụng", advanced: "Nâng cao (9–10đ)" };
      const typeLabel = { mcq: "Trắc nghiệm", true_false_explain: "Đúng/Sai + Giải thích", essay: "Tự luận / Code" };

      if (phase === "taking") {
        const navBtns = (exam.questions || [])
          .map((q) => {
            const isAns = Boolean(answers[q.id] && String(answers[q.id]).trim());
            const isFlag = flagged.has(q.id);
            return `<button class="q-nav-btn ${isAns ? "answered" : ""} ${isFlag ? "flagged" : ""}" data-nav-qid="${escapeHtml(q.id)}" data-qnum="${escapeHtml(q.number)}" data-jump="q-${escapeHtml(q.id)}" type="button">${q.number}${isFlag ? "⚑" : ""}</button>`;
          })
          .join("");

        const qHtml = (exam.questions || [])
          .map((q) => {
            const inputBlock =
              q.type === "mcq"
                ? (q.options || [])
                    .map(
                      (opt) => `
                        <label class="mcq-option ${answers[q.id] === opt.id ? "selected" : ""}">
                          <input type="radio" name="mcq-${escapeHtml(q.id)}" value="${escapeHtml(opt.id)}" data-qid="${escapeHtml(q.id)}" ${answers[q.id] === opt.id ? "checked" : ""} />
                          <div class="md-body"><strong>${escapeHtml(opt.id.toUpperCase())}.</strong> ${renderMarkdownHtml(opt.text)}</div>
                        </label>
                      `
                    )
                    .join("")
                : `<textarea class="answer-textarea essay-input" data-qid="${escapeHtml(q.id)}" placeholder="Nhập lời giải, bước tính toán, chứng minh hoặc giả mã/code của bạn...">${escapeHtml(answers[q.id] || "")}</textarea>`;

            return `
              <article class="card section-card" id="q-${escapeHtml(q.id)}">
                <div class="section-header">
                  <div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                      <span class="tag tag-primary">Câu ${q.number} • ${q.points} điểm</span>
                      <span class="tag">${typeLabel[q.type] || q.type}</span>
                      <span class="tag">${diffLabel[q.difficulty] || q.difficulty}</span>
                    </div>
                  </div>
                  <button class="btn btn-ghost btn-sm btn-flag-q" data-qid="${escapeHtml(q.id)}" type="button">
                    ${flagged.has(q.id) ? "⚑ Bỏ gắn cờ" : "⚐ Gắn cờ xem lại"}
                  </button>
                </div>
                <div class="md-body" style="margin-bottom:14px;">${renderMarkdownHtml(q.promptMarkdown)}</div>
                ${inputBlock}
              </article>
            `;
          })
          .join("");

        root.innerHTML = `
          <div class="page-header">
            <div>
              <div style="font-size:0.86rem;color:var(--text-muted);margin-bottom:4px;">
                <a href="#/course/${encodeURIComponent(courseId)}/exams">← Phòng thi ${escapeHtml(course.code)}</a>
              </div>
              <h1>${escapeHtml(exam.title)}</h1>
              <p>${exam.examStyle === "open_book" ? "Quy chế UET: Được dùng tài liệu giấy" : "Quy chế UET: Đề đóng (không dùng tài liệu)"} • Thang ${exam.totalPoints} điểm</p>
            </div>
          </div>

          <div class="exam-sticky-bar">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <div>
                <div style="font-size:0.75rem;color:var(--text-muted);">Thời gian còn lại</div>
                <div id="exam-timer-val" class="timer-display ${remainingSeconds <= 300 ? "urgent" : ""}">
                  ${timedMode ? formatTime(remainingSeconds) : "Không bấm giờ"}
                </div>
              </div>
              <button id="btn-toggle-pause" class="btn btn-secondary btn-sm" type="button">${paused ? "▶ Tiếp tục" : "⏸ Tạm dừng"}</button>
              <button id="btn-toggle-mode" class="btn btn-ghost btn-sm" type="button">${timedMode ? "Đổi sang không bấm giờ" : "Bật bấm giờ"}</button>
            </div>
            <button id="btn-finish-exam" class="btn btn-primary" type="button">Nộp bài & Mở biểu điểm chấm</button>
          </div>

          <div class="q-nav-grid">${navBtns}</div>
          ${qHtml}
        `;

        enhanceAcademicDom(root);

        const syncNavBtn = (qid) => {
          const btn = root.querySelector(`.q-nav-btn[data-nav-qid="${CSS.escape(qid)}"]`);
          if (!btn) return;
          const isAns = Boolean(answers[qid] && String(answers[qid]).trim());
          const isFlag = flagged.has(qid);
          btn.classList.toggle("answered", isAns);
          btn.classList.toggle("flagged", isFlag);
          btn.textContent = `${btn.dataset.qnum}${isFlag ? "⚑" : ""}`;
        };

        root.querySelectorAll(".q-nav-btn").forEach((b) =>
          b.addEventListener("click", () => {
            document.getElementById(b.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" });
          })
        );
        root.querySelectorAll("input[type='radio'][data-qid]").forEach((radio) => {
          radio.addEventListener("change", () => {
            const qid = radio.dataset.qid;
            answers[qid] = radio.value;
            const qCard = document.getElementById(`q-${qid}`);
            qCard?.querySelectorAll(".mcq-option").forEach((lbl) => {
              const inp = lbl.querySelector("input[type='radio']");
              lbl.classList.toggle("selected", Boolean(inp?.checked));
            });
            syncNavBtn(qid);
            scheduleDraftSave();
          });
        });
        root.querySelectorAll(".essay-input").forEach((ta) => {
          ta.addEventListener("input", () => {
            answers[ta.dataset.qid] = ta.value;
            syncNavBtn(ta.dataset.qid);
            scheduleDraftSave();
          });
        });
        root.querySelectorAll(".btn-flag-q").forEach((btn) => {
          btn.addEventListener("click", () => {
            const qid = btn.dataset.qid;
            if (flagged.has(qid)) flagged.delete(qid);
            else flagged.add(qid);
            btn.textContent = flagged.has(qid) ? "⚑ Bỏ gắn cờ" : "⚐ Gắn cờ xem lại";
            syncNavBtn(qid);
            scheduleDraftSave();
          });
        });
        root.querySelector("#btn-toggle-pause")?.addEventListener("click", (e) => {
          paused = !paused;
          e.currentTarget.textContent = paused ? "▶ Tiếp tục" : "⏸ Tạm dừng";
        });
        root.querySelector("#btn-toggle-mode")?.addEventListener("click", (e) => {
          timedMode = !timedMode;
          e.currentTarget.textContent = timedMode ? "Đổi sang không bấm giờ" : "Bật bấm giờ";
          const timerEl = document.getElementById("exam-timer-val");
          if (timerEl) {
            timerEl.textContent = timedMode ? formatTime(remainingSeconds) : "Không bấm giờ";
            timerEl.classList.toggle("urgent", timedMode && remainingSeconds <= 300);
          }
        });
        root.querySelector("#btn-finish-exam")?.addEventListener("click", enterGradingPhase);
        return;
      }

      // Grading / Done phase
      const live = computeLiveGrading();
      const isDone = phase === "done";

      const reviewCards = (exam.questions || [])
        .map((q) => {
          const qr = live.perQuestion[q.id];
          const isMcq = q.type === "mcq";
          const rubricHtml = isMcq
            ? `<div class="rubric-box">
                <strong>Chấm tự động trắc nghiệm:</strong>
                Bạn chọn <code>${escapeHtml((answers[q.id] || "chưa chọn").toUpperCase())}</code> •
                Đáp án đúng: <code>${escapeHtml((q.correctOptionId || "").toUpperCase())}</code> →
                <strong>${qr.earned}/${qr.max} điểm</strong>
              </div>`
            : `<div class="rubric-box">
                <strong>📋 Biểu điểm chi tiết từng ý (tích vào ý bài làm của bạn đạt được):</strong>
                ${(q.rubric || [])
                  .map((r) => {
                    const checked = (checkedRubric[q.id] || []).includes(r.id);
                    return `
                      <label class="rubric-item">
                        <input type="checkbox" class="rubric-cb" data-qid="${escapeHtml(q.id)}" data-rid="${escapeHtml(r.id)}" ${checked ? "checked" : ""} ${isDone ? "disabled" : ""} />
                        <span><strong>+${r.points}đ</strong> — ${escapeHtml(r.criterion)}</span>
                      </label>
                    `;
                  })
                  .join("")}
              </div>`;

          const noteBox =
            !isDone
              ? `<div class="mistake-note-wrap ${qr.full ? "hidden" : ""}" data-note-wrap="${escapeHtml(q.id)}" style="margin-top:10px;">
                  <label style="font-size:0.84rem;color:var(--text-muted);display:block;margin-bottom:4px;">Ghi chú nguyên nhân sai / mất điểm (sẽ lưu vào Sổ lỗi sai):</label>
                  <input type="text" class="text-input mistake-note-input" data-qid="${escapeHtml(q.id)}" value="${escapeHtml(mistakeNotes[q.id] || "")}" placeholder="vd: Nhầm công thức Master Theorem, thiếu trường hợp biên..." />
                </div>`
              : "";

          return `
            <article class="card section-card">
              <div class="section-header">
                <div>
                  <span class="tag tag-primary">Câu ${q.number}</span>
                  <span class="tag ${qr.full ? "tag-success" : "tag-danger"}" data-score-badge="${escapeHtml(q.id)}">${qr.earned} / ${qr.max} điểm</span>
                </div>
                ${
                  q.relatedLessonId
                    ? `<a class="btn btn-ghost btn-sm" href="#/course/${encodeURIComponent(courseId)}/lesson/${encodeURIComponent(q.relatedLessonId)}?section=${encodeURIComponent(q.relatedSectionId || "")}">Xem lại lý thuyết</a>`
                    : ""
                }
              </div>
              <div class="md-body">${renderMarkdownHtml(q.promptMarkdown)}</div>
              <div class="grading-split">
                <div class="card" style="box-shadow:none;background:var(--surface-alt);">
                  <strong>Bài làm của bạn</strong>
                  <pre style="white-space:pre-wrap;margin:8px 0 0;font-size:0.85rem;">${escapeHtml(answers[q.id] || "(Bỏ trống)")}</pre>
                </div>
                <div class="card" style="box-shadow:none;">
                  <strong>Lời giải chuẩn đại học</strong>
                  <div class="md-body" style="margin-top:8px;">${renderMarkdownHtml(q.solutionMarkdown)}</div>
                </div>
              </div>
              ${rubricHtml}
              ${noteBox}
            </article>
          `;
        })
        .join("");

      root.innerHTML = `
        <div class="page-header">
          <div>
            <div style="font-size:0.86rem;color:var(--text-muted);margin-bottom:4px;">
              <a href="#/course/${encodeURIComponent(courseId)}/exams">← Phòng thi ${escapeHtml(course.code)}</a>
            </div>
            <h1>${isDone ? "Kết quả bài thi" : "Chấm điểm theo biểu điểm UET"} — ${escapeHtml(exam.title)}</h1>
          </div>
        </div>

        <div class="score-summary-banner">
          <div>
            <div style="font-size:0.86rem;color:var(--text-muted);">Tổng điểm quy đổi chuẩn VNU (ĐHQGHN)</div>
            <div id="live-score-big" class="score-big">${live.vnu.score10.toFixed(2)} / 10.0 • ${escapeHtml(live.vnu.letter)} <span style="font-size:1rem;font-weight:600;">(GPA ${live.vnu.gpa4.toFixed(1)})</span></div>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
            ${
              !isDone
                ? `<label style="font-size:0.88rem;display:inline-flex;align-items:center;gap:6px;">
                    <input id="cb-save-mistakes" type="checkbox" checked /> Tự lưu các câu mất điểm vào Sổ lỗi sai
                  </label>
                  <button id="btn-save-attempt" class="btn btn-primary" type="button">💾 Lưu kết quả & Cập nhật Sổ lỗi sai</button>`
                : `<a class="btn btn-primary" href="#/mistakes?courseId=${encodeURIComponent(courseId)}">Mở Sổ lỗi sai để ôn ngay</a>
                   <a class="btn btn-secondary" href="#/course/${encodeURIComponent(courseId)}/exams">Về phòng thi</a>`
            }
          </div>
        </div>

        ${reviewCards}
      `;

      enhanceAcademicDom(root);

      root.querySelectorAll(".rubric-cb").forEach((cb) => {
        cb.addEventListener("change", () => {
          const qid = cb.dataset.qid;
          const rid = cb.dataset.rid;
          const arr = new Set(checkedRubric[qid] || []);
          if (cb.checked) arr.add(rid);
          else arr.delete(rid);
          checkedRubric[qid] = Array.from(arr);

          const updated = computeLiveGrading();
          const scoreEl = document.getElementById("live-score-big");
          if (scoreEl) {
            scoreEl.innerHTML = `${updated.vnu.score10.toFixed(2)} / 10.0 • ${escapeHtml(updated.vnu.letter)} <span style="font-size:1rem;font-weight:600;">(GPA ${updated.vnu.gpa4.toFixed(1)})</span>`;
          }
          const qRes = updated.perQuestion[qid];
          const badge = root.querySelector(`[data-score-badge="${CSS.escape(qid)}"]`);
          if (badge && qRes) {
            badge.textContent = `${qRes.earned} / ${qRes.max} điểm`;
            badge.className = `tag ${qRes.full ? "tag-success" : "tag-danger"}`;
          }
          const noteWrap = root.querySelector(`[data-note-wrap="${CSS.escape(qid)}"]`);
          if (noteWrap && qRes) {
            noteWrap.classList.toggle("hidden", qRes.full);
          }
        });
      });

      root.querySelectorAll(".mistake-note-input").forEach((inp) => {
        inp.addEventListener("input", () => {
          mistakeNotes[inp.dataset.qid] = inp.value;
        });
      });

      root.querySelector("#btn-save-attempt")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = "Đang lưu kết quả...";
        const saveMistakes = Boolean(root.querySelector("#cb-save-mistakes")?.checked);
        const usedSec = Math.max(0, totalSeconds - remainingSeconds);
        try {
          const res = await api.submitExam({
            courseId,
            examId,
            answers,
            checkedRubricIds: checkedRubric,
            durationUsedSeconds: usedSec,
            saveMistakes,
            mistakeNotes,
          });
          savedAttempt = res.attempt;
          phase = "done";
          await refreshMistakeBadge();
          showToast(`Đã lưu kết quả ${savedAttempt.score10}/10 (${savedAttempt.letter})!`);
          paint();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "💾 Lưu kết quả & Cập nhật Sổ lỗi sai";
          showToast(`Lỗi lưu kết quả: ${err.message}`);
        }
      });
    };

    paint();
    startTimer();
  } catch (err) {
    root.innerHTML = `<div class="warning-banner">Không mở được đề thi: ${escapeHtml(err.message)}</div>`;
  }
}
