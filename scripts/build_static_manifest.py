"""Generate content/manifest.json so Learn Alone runs 100% static on GitHub Pages."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend.validator import validate_course_dir


def build_manifest(content_dir: Path) -> dict:
    courses_dir = content_dir / "courses"
    courses_out: list[dict] = []
    warnings: list[dict] = []

    if courses_dir.is_dir():
        for cdir in sorted(p for p in courses_dir.iterdir() if p.is_dir()):
            errs = validate_course_dir(cdir)
            if errs:
                for e in errs:
                    warnings.append({"courseDir": cdir.name, **e})

            cjson_path = cdir / "course.json"
            if not cjson_path.is_file():
                continue
            try:
                meta = json.loads(cjson_path.read_text(encoding="utf-8"))
            except Exception:
                continue

            cid = meta.get("id") or cdir.name
            lessons_raw: list[tuple[str, dict]] = []
            total_sections = 0
            lessons_dir = cdir / "lessons"
            if lessons_dir.is_dir():
                for lf in sorted(lessons_dir.glob("*.json")):
                    try:
                        ldata = json.loads(lf.read_text(encoding="utf-8"))
                    except Exception:
                        continue
                    secs = [
                        {"id": s.get("id", ""), "title": s.get("title", "")}
                        for s in (ldata.get("sections") or [])
                        if isinstance(s, dict) and s.get("id")
                    ]
                    total_sections += len(secs)
                    lid = ldata.get("id") or lf.stem
                    lessons_raw.append((
                        lid,
                        {
                            "id": lid,
                            "title": ldata.get("title") or lf.stem,
                            "summary": ldata.get("summary") or "",
                            "estimatedMinutes": ldata.get("estimatedMinutes") or 20,
                            "sectionCount": len(secs),
                            "sections": secs,
                            "file": f"content/courses/{cdir.name}/lessons/{lf.name}",
                        },
                    ))
            order_map = {lid: i for i, lid in enumerate(meta.get("lessonOrder") or []) if isinstance(lid, str)}
            lessons_raw.sort(key=lambda pair: (order_map.get(pair[0], 10_000), pair[1]["file"]))
            lessons_out = [item for _, item in lessons_raw]

            exams_out: list[dict] = []
            exams_dir = cdir / "exams"
            if exams_dir.is_dir():
                for ef in sorted(exams_dir.glob("*.json")):
                    try:
                        edata = json.loads(ef.read_text(encoding="utf-8"))
                    except Exception:
                        continue
                    qs = edata.get("questions") or []
                    diff = {"foundation": 0, "application": 0, "advanced": 0}
                    for q in qs:
                        if isinstance(q, dict):
                            d = q.get("difficulty")
                            if d in diff:
                                diff[d] += 1
                    exams_out.append(
                        {
                            "id": edata.get("id") or ef.stem,
                            "title": edata.get("title") or ef.stem,
                            "isCombined": bool(edata.get("isCombined", False)),
                            "durationMinutes": edata.get("durationMinutes") or 60,
                            "totalPoints": edata.get("totalPoints") or 10,
                            "examStyle": edata.get("examStyle") or "closed_book",
                            "questionCount": len(qs),
                            "difficultyBreakdown": diff,
                            "file": f"content/courses/{cdir.name}/exams/{ef.name}",
                        }
                    )

            ex_ids: list[str] = []
            ex_file = cdir / "exercises.json"
            ex_rel: str | None = None
            if ex_file.is_file():
                try:
                    ex_data = json.loads(ex_file.read_text(encoding="utf-8"))
                    if isinstance(ex_data, dict) and isinstance(ex_data.get("exercises"), list):
                        ex_rel = f"content/courses/{cdir.name}/exercises.json"
                        for ex in ex_data["exercises"]:
                            if isinstance(ex, dict) and isinstance(ex.get("id"), str) and ex["id"].strip():
                                ex_ids.append(ex["id"].strip())
                except Exception:
                    ex_ids = []
                    ex_rel = None

            courses_out.append(
                {
                    "id": cid,
                    "dirName": cdir.name,
                    "code": meta.get("code") or "",
                    "title": meta.get("title") or cid,
                    "themeKey": meta.get("themeKey") or "",
                    "credits": meta.get("credits") or 0,
                    "semester": meta.get("semester") or "",
                    "description": meta.get("description") or "",
                    "references": meta.get("references") or [],
                    "sourcePdfs": meta.get("sourcePdfs") or [],
                    "coverageMap": meta.get("coverageMap") or [],
                    "conceptGraph": meta.get("conceptGraph") or None,
                    "lessonCount": len(lessons_out),
                    "examCount": len(exams_out),
                    "exerciseCount": len(ex_ids),
                    "exerciseIds": ex_ids,
                    "exercisesFile": ex_rel,
                    "sectionCount": total_sections,
                    "firstLessonId": lessons_out[0]["id"] if lessons_out else None,
                    "lessons": lessons_out,
                    "exams": exams_out,
                }
            )

    return {"version": 1, "courses": courses_out, "warnings": warnings}


def main() -> int:
    content_dir = ROOT / "content"
    manifest = build_manifest(content_dir)
    out_path = content_dir / "manifest.json"
    out_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    js_out_path = content_dir / "manifest.js"
    js_out_path.write_text(
        "// Auto-generated by scripts/build_static_manifest.py — do not edit manually\n"
        "window.__LEARN_ALONE_MANIFEST__ = "
        + json.dumps(manifest, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    print(f"[OK] Generated {out_path} and {js_out_path} ({len(manifest['courses'])} courses)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
