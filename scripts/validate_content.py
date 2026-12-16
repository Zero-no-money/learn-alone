from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.validator import validate_all_courses


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate UET CS Study Hub course content JSON files.")
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT_DIR / "content" / "courses",
        help="Path to courses root directory (default: content/courses)",
    )
    args = parser.parse_args(argv)

    results = validate_all_courses(args.root)
    if not results:
        print(f"No course directories found in {args.root}")
        return 0

    total_errors = 0
    for course_name, errors in results.items():
        if not errors:
            print(f"[OK] {course_name}")
        else:
            total_errors += len(errors)
            print(f"[FAIL] {course_name} ({len(errors)} error(s)):")
            for err in errors:
                print(f"  - {err['file']} @ {err['path']}: {err['message']}")

    return 0 if total_errors == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
