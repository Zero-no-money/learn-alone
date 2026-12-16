from __future__ import annotations

import argparse
import webbrowser
from pathlib import Path

from backend.server import create_server

ROOT_DIR = Path(__file__).resolve().parent


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run UET CS Study Hub local web server.")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Port number (default: 8765)")
    parser.add_argument("--open", action="store_true", help="Open default browser on startup")
    args = parser.parse_args(argv)

    data_dir = ROOT_DIR / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "content" / "courses").mkdir(parents=True, exist_ok=True)

    server = create_server(
        host=args.host,
        port=args.port,
        static_dir=ROOT_DIR / "static",
        courses_root=ROOT_DIR / "content" / "courses",
        db_path=data_dir / "study_state.db",
        weak_topics_path=data_dir / "weak-topics.json",
    )
    url = f"http://{args.host}:{server.server_address[1]}"
    print(f"UET CS Study Hub dang chay tai: {url}")
    print("Nhan Ctrl+C de dung server.")
    if args.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nDa dung UET CS Study Hub.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
