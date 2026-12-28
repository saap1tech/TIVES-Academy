"""Deployment settings for the fixed set of TIVES upstreams."""
import os
from ipaddress import ip_address
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit


def url(name, default=""):
    value = os.getenv(name, default).strip().rstrip("/")
    if not value:
        return ""
    parsed = urlsplit(value)
    if (parsed.scheme not in ("http", "https") or not parsed.hostname or
            parsed.username or parsed.password or parsed.query or parsed.fragment):
        raise ValueError(f"{name} must be an HTTP(S) upstream URL")
    return value


def local_url(name):
    value = url(name)
    if not value:
        return value
    host = urlsplit(value).hostname
    if host in ("localhost", "tives-host"):
        return value
    try:
        address = ip_address(host)
    except ValueError as error:
        raise ValueError(f"{name} must use tives-host or a private IP address") from error
    if not (address.is_private or address.is_loopback) or address.is_unspecified or address.is_multicast:
        raise ValueError(f"{name} must use tives-host or a private IP address")
    return value


@dataclass(frozen=True)
class Settings:
    lms_url: str = "http://lms:8000"
    lms_public_origin: str = ""
    browser_origins: tuple[str, ...] = ()
    jwt_header_cookie: str = "edx-jwt-cookie-header-payload"
    jwt_signature_cookie: str = "edx-jwt-cookie-signature"
    llm_url: str = ""
    llm_model: str = "Qwen3-8B-AWQ"
    tts_url: str = ""
    tts_voice: str = "af_heart"
    tts_revision: str = "kokoro-v1"
    arabic_tts_url: str = ""
    arabic_tts_voice: str = "ar"
    najm_url: str = ""
    tutor_url: str = ""
    classroom_url: str = ""
    cache_dir: Path = Path("/var/cache/tives")

    @classmethod
    def from_environment(cls):
        public_origin = url("TIVES_LMS_PUBLIC_ORIGIN")
        origins = os.getenv("TIVES_BROWSER_ORIGINS", public_origin)
        return cls(
            lms_url=url("TIVES_LMS_URL", cls.lms_url),
            lms_public_origin=public_origin,
            browser_origins=tuple(origin.strip().rstrip("/") for origin in origins.split(",") if origin.strip()),
            jwt_header_cookie=os.getenv("TIVES_JWT_HEADER_COOKIE", cls.jwt_header_cookie),
            jwt_signature_cookie=os.getenv("TIVES_JWT_SIGNATURE_COOKIE", cls.jwt_signature_cookie),
            llm_url=local_url("TIVES_LLM_URL"),
            llm_model=os.getenv("TIVES_LLM_MODEL", cls.llm_model),
            tts_url=local_url("TIVES_TTS_URL"),
            tts_voice=os.getenv("TIVES_TTS_VOICE", cls.tts_voice),
            tts_revision=os.getenv("TIVES_TTS_REVISION", cls.tts_revision),
            arabic_tts_url=local_url("TIVES_ARABIC_TTS_URL"),
            arabic_tts_voice=os.getenv("TIVES_ARABIC_TTS_VOICE",cls.arabic_tts_voice),
            najm_url=url("TIVES_NAJM_URL"),
            tutor_url=local_url("TIVES_TUTOR_URL"),
            classroom_url=url("TIVES_CLASSROOM_URL"),
            cache_dir=Path(os.getenv("TIVES_CACHE_DIR", cls.cache_dir)),
        )
