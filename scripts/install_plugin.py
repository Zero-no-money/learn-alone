from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = ROOT_DIR / "plugin" / "uet-study-compiler"
DEFAULT_TARGET = Path.home() / ".gemini" / "config" / "plugins" / "uet-study-compiler"


def install_plugin(source_dir: Path, target_dir: Path) -> Path:
    source_dir = Path(source_dir).resolve()
    target_dir = Path(target_dir).resolve()
    manifest_src = source_dir / "plugin.json"
    if not manifest_src.is_file():
        raise FileNotFoundError(f"Missing plugin.json in {source_dir}")

    # Validate JSON before syncing
    manifest = json.loads(manifest_src.read_text(encoding="utf-8"))
    if not manifest.get("name"):
        raise ValueError("plugin.json missing required 'name' field")

    if target_dir.exists():
        shutil.rmtree(target_dir)
    target_dir.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(source_dir, target_dir)

    # Verify copied manifest parses cleanly
    json.loads((target_dir / "plugin.json").read_text(encoding="utf-8"))
    return target_dir


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Install/sync uet-study-compiler Antigravity plugin.")
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE, help="Source plugin directory")
    parser.add_argument("--target", type=Path, default=DEFAULT_TARGET, help="Target plugin directory")
    args = parser.parse_args(argv)

    installed = install_plugin(args.source, args.target)
    print(f"[OK] Installed uet-study-compiler plugin to: {installed}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
