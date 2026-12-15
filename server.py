"""Optional local companion server for SpeakPolish.

Serves the mobile PWA over LAN Wi-Fi and optionally provides:
1. Microsoft Edge Neural TTS via `/api/tts` (if `edge-tts` is installed).
2. Server-side AI polishing via `/api/polish` using keys in `.env`.
"""

from __future__ import annotations

import asyncio
import io
import json
import os
import re
import socket
from pathlib import Path

import requests
from flask import Flask, Response, jsonify, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_dotenv(BASE_DIR / ".env")

try:
    import edge_tts  # type: ignore

    HAS_EDGE_TTS = True
except ImportError:
    edge_tts = None
    HAS_EDGE_TTS = False


app = Flask(__name__, static_folder=str(BASE_DIR), static_url_path="")


def get_server_ai_provider() -> str:
    if os.environ.get("GEMINI_API_KEY"):
        return "Gemini"
    if os.environ.get("OPENAI_API_KEY"):
        return "OpenAI"
    return ""


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/api/capabilities")
def capabilities():
    provider = get_server_ai_provider()
    return jsonify(
        {
            "edge_tts": HAS_EDGE_TTS,
            "server_polish": bool(provider),
            "server_provider": provider,
        }
    )


@app.route("/api/tts", methods=["POST"])
def api_tts():
    if not HAS_EDGE_TTS:
        return jsonify({"error": "edge-tts 尚未安裝，請執行 pip install edge-tts"}), 501

    payload = request.get_json(silent=True) or {}
    text = (payload.get("text") or "").strip()
    voice = (payload.get("voice") or "en-US-AriaNeural").strip()
    if not text:
        return jsonify({"error": "缺少要播放的英文內容"}), 400

    async def synthesize() -> bytes:
        communicate = edge_tts.Communicate(text, voice)
        buf = io.BytesIO()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                buf.write(chunk["data"])
        return buf.getvalue()

    try:
        audio_bytes = asyncio.run(synthesize())
        return Response(audio_bytes, mimetype="audio/mpeg")
    except Exception as exc:
        return jsonify({"error": f"Edge TTS 失敗: {exc}"}), 500


TONE_INSTRUCTIONS = {
    "natural": "Natural, idiomatic, fluent everyday English as a native speaker would say it.",
    "casual": "Warm, relaxed, conversational English suitable for friends or chat.",
    "professional": "Polite, clear, polished business English suitable for work emails or meetings.",
    "concise": "Crisp, direct, and concise English with unnecessary wordiness removed.",
    "academic": "Formal, precise, well-structured academic English.",
}


def build_prompt(text: str, tone: str) -> str:
    tone_desc = TONE_INSTRUCTIONS.get(tone, TONE_INSTRUCTIONS["natural"])
    return (
        "You are an expert English writing coach helping a Traditional Chinese speaker improve their English.\n"
        f"Target style/tone: {tone_desc}\n"
        "Fix all grammar, spelling, and punctuation mistakes, and upgrade awkward wording into natural English.\n"
        "Explain the improvements in Traditional Chinese.\n"
        "Return ONLY valid JSON with keys: polished (string), overall_feedback (string), "
        "changes (array of {original, improved, type, reason}), "
        "vocabulary_upgrades (array of {basic, upgraded, meaning}).\n\n"
        f'User English text:\n"""{text}"""'
    )


def extract_json(raw: str) -> dict:
    trimmed = raw.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", trimmed, re.IGNORECASE)
    candidate = fence.group(1).strip() if fence else trimmed
    try:
        return json.loads(candidate)
    except json.JSONDecodeError:
        start = candidate.find("{")
        end = candidate.rfind("}")
        if start != -1 and end > start:
            return json.loads(candidate[start : end + 1])
        raise


@app.route("/api/polish", methods=["POST"])
def api_polish():
    payload = request.get_json(silent=True) or {}
    text = (payload.get("text") or "").strip()
    tone = (payload.get("tone") or "natural").strip()
    if not text:
        return jsonify({"error": "缺少英文內容"}), 400

    prompt = build_prompt(text, tone)

    gemini_key = os.environ.get("GEMINI_API_KEY")
    if gemini_key:
        model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}"
        resp = requests.post(
            url,
            json={
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.3, "responseMimeType": "application/json"},
            },
            timeout=30,
        )
        data = resp.json()
        if not resp.ok:
            return jsonify({"error": data.get("error", {}).get("message", "Gemini API 錯誤")}), resp.status_code
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        return jsonify(extract_json(raw_text))

    openai_key = os.environ.get("OPENAI_API_KEY")
    if openai_key:
        base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        resp = requests.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {openai_key}"},
            json={
                "model": model,
                "temperature": 0.3,
                "messages": [
                    {"role": "system", "content": "Return valid JSON only."},
                    {"role": "user", "content": prompt},
                ],
                "response_format": {"type": "json_object"},
            },
            timeout=30,
        )
        data = resp.json()
        if not resp.ok:
            return jsonify({"error": data.get("error", {}).get("message", "OpenAI API 錯誤")}), resp.status_code
        raw_text = data["choices"][0]["message"]["content"]
        return jsonify(extract_json(raw_text))

    return jsonify({"error": "伺服器尚未設定 GEMINI_API_KEY 或 OPENAI_API_KEY"}), 400


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5050"))
    lan_ip = get_lan_ip()
    print("\n" + "=" * 56)
    print("  SpeakPolish 本機伺服器已啟動")
    print(f"  電腦開啟:   http://127.0.0.1:{port}")
    print(f"  手機同WiFi: http://{lan_ip}:{port}")
    print(f"  Edge TTS:   {'已啟用' if HAS_EDGE_TTS else '未安裝 (可執行 pip install edge-tts 啟用)'}")
    print(f"  伺服器 AI:  {get_server_ai_provider() or '未設定 .env (由手機端設定 API Key)'}")
    print("=" * 56 + "\n")
    app.run(host="0.0.0.0", port=port, debug=False)
