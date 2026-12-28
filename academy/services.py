"""Local service addresses shared by the academy preview."""
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from gateway.core import MAX_WAV_SIZE, VoiceCache, wav_is_valid

SERVICE_URLS = {
    "llm": os.environ.get("TIVES_LLM_URL", "http://localhost:8008").rstrip("/"),
    "tts": os.environ.get("TIVES_TTS_URL", "http://localhost:8009").rstrip("/"),
    "board": os.environ.get("TIVES_NAJM_URL", "http://localhost:8010").rstrip("/"),
    "tutor": os.environ.get("TIVES_TUTOR_URL", "http://localhost:8011").rstrip("/"),
    "voice-ar": os.environ.get("TIVES_ARABIC_TTS_URL","").rstrip("/"),
}
MODEL = os.environ.get("TIVES_LLM_MODEL", "Qwen3-8B-AWQ")
VOICE = os.environ.get("TIVES_TTS_VOICE", "af_heart")
FRENCH_VOICE = os.environ.get("TIVES_FRENCH_TTS_VOICE", "ff_siwis")
CACHE = VoiceCache(Path(__file__).resolve().parents[1] / "dist/voice", "kokoro-v1")
opener = build_opener(ProxyHandler({}))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


local_opener = build_opener(ProxyHandler({}), NoRedirect())


def require_local(address):
    url = urlsplit(address)
    if (url.scheme not in ("http", "https") or url.hostname not in ("127.0.0.1", "localhost", "::1")
            or url.username or url.password or url.query or url.fragment):
        raise OSError("Configure a loopback port or an SSH forward for local AI services.")
    return address


def fetch(service, path, payload=None, *, timeout=5, limit=1 << 20):
    address = SERVICE_URLS[service]
    if not address:
        raise OSError("Service is unconfigured")
    content = json.dumps(payload).encode() if payload is not None else None
    req = Request(require_local(address) + path, data=content, headers={"Content-Type": "application/json"})
    with local_opener.open(req, timeout=timeout) as response:
        data = response.read(limit+1)
    if len(data) > limit:
        raise OSError("Response is too large.")
    return data


def voice(text, *, language="en", voice_name=None):
    arabic = language == "ar"
    if arabic:
        voice_name = os.environ.get("TIVES_ARABIC_TTS_VOICE", "ar") if voice_name is None else voice_name
    elif voice_name is None:
        voice_name = FRENCH_VOICE if language == "fr" else VOICE
    service = "voice-ar" if arabic else "tts"
    path = CACHE.path(text, language+":"+voice_name, 1.0)
    try:
        cached = CACHE.read(path)
    except OSError:
        cached = None
    if cached:
        return cached
    data = fetch(service, "/tts", {"text": text, "voice": voice_name, "speed": 1}, timeout=8, limit=MAX_WAV_SIZE)
    if not wav_is_valid(data):
        raise OSError("The speech service did not return WAV audio.")
    try:
        CACHE.store(path, data)
    except OSError:
        pass
    return data


def status():
    result = {}
    for name, path in (("llm", "/v1/models"), ("tts", "/health"), ("board", "/health"), ("tutor", "/health")):
        try:
            fetch(name, path, timeout=.45)
            result[name] = "Ready"
        except (OSError, URLError, HTTPError, ValueError):
            result[name] = "Offline"
    return result
