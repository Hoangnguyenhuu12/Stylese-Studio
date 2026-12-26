"""Start the website with the AI on this computer. Ctrl+C switches everything off again.

Usage (from the project root), or double-click ``start-ai.cmd``:
    .venv/Scripts/python.exe scripts/serve_local_ai.py
    .venv/Scripts/python.exe scripts/serve_local_ai.py --no-web

Runs the model server (Ollama), the API and the website, all reachable from this computer only.
No paid AI service is used: for this run the chat may only talk to the local model as well.
Parts that are already running are used as they are and left running at the end.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from http.client import HTTPException
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MODEL = "qwen3-vl:8b-instruct-q4_K_M"
OLLAMA_PORT, API_PORT, WEB_PORT = 11434, 8000, 3000
OLLAMA_URL = f"http://127.0.0.1:{OLLAMA_PORT}"


def is_listening(port: int) -> bool:
    """Whether something on this computer already answers on the port."""
    with socket.socket() as probe:
        probe.settimeout(0.5)
        return probe.connect_ex(("127.0.0.1", port)) == 0


def find_ollama() -> str | None:
    """The command-line program. The desktop app is avoided: it downloads updates by itself."""
    installed = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Ollama" / "ollama.exe"
    return str(installed) if installed.is_file() else shutil.which("ollama")


def installed_models(seconds: float = 45) -> list[str] | None:
    """Names of the models Ollama can use. None if it gives no answer in time.

    It opens its port some seconds before it answers, so one failed try means nothing.
    """
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        try:
            with opener.open(f"{OLLAMA_URL}/api/tags", timeout=10) as reply:
                return [entry["name"] for entry in json.load(reply)["models"]]
        except (OSError, HTTPException, KeyError, TypeError, ValueError):
            time.sleep(0.5)
    return None


def load_model(model: str) -> None:
    """Load the model now, so that the first question does not wait for the disk."""
    body = json.dumps({"model": model}).encode()
    # If this fails, the first question loads it instead.
    with contextlib.suppress(OSError, HTTPException):
        urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
            f"{OLLAMA_URL}/api/generate", body, timeout=180
        ).close()


def local_environment(model: str) -> dict[str, str]:
    """This process's settings, with every AI feature pointed at the local model only."""
    return {
        **os.environ,
        "LOCAL_AI_MODEL": model,
        "LOCAL_AI_URL": OLLAMA_URL,
        "STYLIST_PROVIDER": "openai",  # The chat's name for any OpenAI-style server.
        "STYLIST_API_BASE": f"{OLLAMA_URL}/v1",
        "OPENAI_MODEL": model,
        "STYLIST_FALLBACK": "false",
        "STYLIST_TIMEOUT_S": "180",
        # Empty, so that no key from the environment or .env is ever sent along.
        "STYLIST_API_KEY": "",
        "OPENAI_API_KEY": "",
        "GEMINI_API_KEY": "",
        "GOOGLE_API_KEY": "",
    }


def wait_for(port: int, process: subprocess.Popen[bytes], seconds: float) -> bool:
    """Wait until the process answers on the port. False if it stops or takes too long."""
    until = time.monotonic() + seconds
    while time.monotonic() < until and process.poll() is None:
        if is_listening(port):
            return True
        time.sleep(0.3)
    return False


def stop(process: subprocess.Popen[bytes]) -> None:
    """Stop a process we started, together with the ones it started."""
    if process.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True, check=False
        )
    else:
        process.terminate()
    process.wait(timeout=15)


def main() -> int:
    """Start the parts that are missing and wait for Ctrl+C."""
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--model", default=MODEL)
    parser.add_argument("--no-web", action="store_true", help="only the model and the API")
    args = parser.parse_args()

    if is_listening(API_PORT):
        print(f"Cổng {API_PORT} đang có máy chủ khác chạy. Tắt nó rồi chạy lại lệnh này.")
        return 1
    environment = local_environment(args.model)
    started: list[subprocess.Popen[bytes]] = []

    def start(command: list[str], port: int, seconds: float, **options: object) -> bool:
        process = subprocess.Popen(command, env=environment, **options)  # type: ignore[call-overload]
        started.append(process)
        return wait_for(port, process, seconds)

    try:
        if not is_listening(OLLAMA_PORT):
            ollama = find_ollama()
            if not ollama:
                print("Chưa cài Ollama trên máy này.")
                return 1
            environment.setdefault("OLLAMA_MODELS", "D:/Models/ollama")
            environment.update(
                OLLAMA_HOST=f"127.0.0.1:{OLLAMA_PORT}",
                OLLAMA_CONTEXT_LENGTH="8192",
                OLLAMA_NUM_PARALLEL="1",
                OLLAMA_NO_CLOUD="1",
            )
            print("Đang bật AI trên máy…")
            if not start(
                [ollama, "serve"],
                OLLAMA_PORT,
                30,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            ):
                print("Ollama không khởi động được.")
                return 1
        models = installed_models()
        if models is None:
            print(f"Ollama ở cổng {OLLAMA_PORT} không trả lời.")
            return 1
        if args.model not in models:
            print(f"Chưa có mô hình {args.model}. Đang có: {', '.join(models) or 'không có'}.")
            return 1

        threading.Thread(target=load_model, args=(args.model,), daemon=True).start()
        print("Đang bật máy chủ…")
        serve = [sys.executable, str(REPO / "scripts" / "serve.py"), "--host", "127.0.0.1"]
        if not start([*serve, "--port", str(API_PORT)], API_PORT, 90, cwd=REPO):
            print("Máy chủ không khởi động được. Xem lỗi ở trên.")
            return 1
        if not args.no_web and not is_listening(WEB_PORT):
            npm = shutil.which("npm")
            web = [npm or "npm", "run", "dev", "--", "-H", "127.0.0.1", "-p", str(WEB_PORT)]
            if not npm or not start(web, WEB_PORT, 90, cwd=REPO / "web"):
                print("Trang web không khởi động được. Xem lỗi ở trên.")
                return 1

        print(f"\nĐã bật AI. Mở http://localhost:{WEB_PORT} · Nhấn Ctrl+C để tắt.\n", flush=True)
        while started[-1].poll() is None:
            time.sleep(1)
        print("Một phần đã dừng, nên mình tắt phần còn lại.")
        return 1
    except KeyboardInterrupt:
        print("Đang tắt…")
        return 0
    finally:
        # A second Ctrl+C must not leave the model behind in memory.
        signal.signal(signal.SIGINT, signal.SIG_IGN)
        for process in reversed(started):
            stop(process)


if __name__ == "__main__":
    raise SystemExit(main())
