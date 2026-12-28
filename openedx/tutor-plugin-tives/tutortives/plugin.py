"""Add the TIVES gateway and branding to a Tutor Verawood environment."""
from re import fullmatch

from tutor import hooks

SCHEME = """{% if ENABLE_HTTPS %}https{% else %}http{% endif %}"""
LMS_ORIGIN = SCHEME + "://{{ LMS_HOST }}"
MFE_ORIGIN = "{% if MFE_HOST is defined %}," + SCHEME + "://{{ MFE_HOST }}{% endif %}"

hooks.Filters.CONFIG_DEFAULTS.add_items([
    ("TIVES_GATEWAY_IMAGE", "tives-gateway:0.1.0"),
    ("TIVES_LLM_URL", ""),
    ("TIVES_LLM_MODEL", "Qwen3-8B-AWQ"),
    ("TIVES_TTS_URL", ""),
    ("TIVES_TTS_VOICE", "af_heart"),
    ("TIVES_TTS_REVISION", "kokoro-v1"),
    ("TIVES_ARABIC_TTS_URL", ""),
    ("TIVES_ARABIC_TTS_VOICE", "ar"),
    ("TIVES_NAJM_URL", ""),
    ("TIVES_TUTOR_URL", ""),
    ("TIVES_CLASSROOM_URL", ""),
    ("TIVES_LAB_ORIGIN", ""),
    ("TIVES_JWT_HEADER_COOKIE", "edx-jwt-cookie-header-payload"),
    ("TIVES_JWT_SIGNATURE_COOKIE", "edx-jwt-cookie-signature"),
    ("TIVES_BROWSER_ORIGINS", LMS_ORIGIN + MFE_ORIGIN),
    ("TIVES_MFE_FORKS", {}),
])
hooks.Filters.CONFIG_OVERRIDES.add_item(("PLATFORM_NAME", "TIVES Academy"))

active_forks = {}


@hooks.Actions.CONFIG_LOADED.add()
def load_forks(config):
    forks = config.get("TIVES_MFE_FORKS", {})
    if not isinstance(forks, dict):
        raise ValueError("TIVES_MFE_FORKS must be a mapping")
    for name, fork in forks.items():
        if name not in {"learning", "learner-dashboard", "authoring"} or not isinstance(fork, dict):
            raise ValueError(f"Unknown TIVES MFE fork {name!r}")
        repository = fork.get("repository", "")
        commit = fork.get("version", "")
        if (not isinstance(repository, str) or
                not fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9_./-]+\.git", repository) or
                not isinstance(commit, str) or not fullmatch(r"[0-9a-f]{40}", commit)):
            raise ValueError(f"{name} needs an HTTPS .git repository and a full commit SHA")
    active_forks.clear()
    active_forks.update(forks)


try:
    from tutormfe.hooks import MFE_APPS
except ModuleNotFoundError as exc:
    if exc.name != "tutormfe":
        raise
else:
    @MFE_APPS.add()
    def select_forks(apps):
        for name, fork in active_forks.items():
            if name not in apps:
                raise ValueError(f"Activate the {name} legacy MFE before configuring its TIVES fork")
            apps[name] = {**apps[name], "repository": fork["repository"], "version": fork["version"]}
        return apps

SERVICE = """
tives-gateway:
  image: {{ TIVES_GATEWAY_IMAGE | tojson }}
  restart: unless-stopped
  depends_on: [lms]
  volumes:
    - ../../data/tives-gateway:/var/cache/tives
  environment:
    TIVES_LMS_URL: "http://lms:8000"
    TIVES_LMS_PUBLIC_ORIGIN: "{{ scheme }}://{{ LMS_HOST }}"
    TIVES_BROWSER_ORIGINS: {{ TIVES_BROWSER_ORIGINS | tojson }}
    TIVES_JWT_HEADER_COOKIE: {{ TIVES_JWT_HEADER_COOKIE | tojson }}
    TIVES_JWT_SIGNATURE_COOKIE: {{ TIVES_JWT_SIGNATURE_COOKIE | tojson }}
    TIVES_LLM_URL: {{ TIVES_LLM_URL | tojson }}
    TIVES_LLM_MODEL: {{ TIVES_LLM_MODEL | tojson }}
    TIVES_TTS_URL: {{ TIVES_TTS_URL | tojson }}
    TIVES_TTS_VOICE: {{ TIVES_TTS_VOICE | tojson }}
    TIVES_TTS_REVISION: {{ TIVES_TTS_REVISION | tojson }}
    TIVES_ARABIC_TTS_URL: {{ TIVES_ARABIC_TTS_URL | tojson }}
    TIVES_ARABIC_TTS_VOICE: {{ TIVES_ARABIC_TTS_VOICE | tojson }}
    TIVES_NAJM_URL: {{ TIVES_NAJM_URL | tojson }}
    TIVES_TUTOR_URL: {{ TIVES_TUTOR_URL | tojson }}
    TIVES_CLASSROOM_URL: {{ TIVES_CLASSROOM_URL | tojson }}
""".replace("{{ scheme }}", SCHEME)

ROUTE = """
@tivesGateway path /api/health /api/ai/* /api/llm/* /api/tts /api/tts/* /api/tutor/teach /api/tutor/ask /api/tutor/react /api/academy/media/*
handle @tivesGateway {
    request_body {
        max_size 12KB
    }
    reverse_proxy tives-gateway:8080 {
        flush_interval -1
    }
}
"""

MFE_WORDMARK = """
if "MFE_CONFIG" in globals():
    _tives_image_base = "{{ scheme }}://{{ LMS_HOST }}/theming/asset/images/"
    MFE_CONFIG.update({
        "LOGO_URL": _tives_image_base + "tives-wordmark.svg",
        "LOGO_TRADEMARK_URL": _tives_image_base + "tives-wordmark.svg",
        "LOGO_WHITE_URL": _tives_image_base + "tives-wordmark-white.svg",
    })
""".replace("{{ scheme }}", SCHEME)

# Optional private deployment home. The native learner dashboard remains available after sign-in.
hooks.Filters.CONFIG_DEFAULTS.add_item(("TIVES_RAG_ENTRY_PATH", ""))
RAG_ENTRY = """
{% if TIVES_RAG_ENTRY_PATH %}
@tivesCourseHome path / /courses /courses/
redir @tivesCourseHome {{ TIVES_RAG_ENTRY_PATH | tojson }} 302
{% endif %}
"""

hooks.Filters.ENV_PATCHES.add_items([
    ("local-docker-compose-services", SERVICE.strip()),
    ("openedx-lms-common-settings", 'TIVES_TUTOR_URL = {{ TIVES_TUTOR_URL | tojson }}\nTIVES_LAB_ORIGIN = {{ TIVES_LAB_ORIGIN | tojson }}'),
    ("openedx-lms-production-settings", MFE_WORDMARK.strip()),
    ("openedx-lms-development-settings", MFE_WORDMARK.strip()),
    ("caddyfile-lms", (RAG_ENTRY + ROUTE).strip()),
    ("caddyfile-mfe-proxy", ROUTE.strip()),
])
