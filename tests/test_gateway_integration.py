import json
import tempfile
import unittest
from importlib.util import find_spec
from pathlib import Path

from test_platform import wav_sample

AVAILABLE = find_spec("fastapi") is not None and find_spec("httpx") is not None
if AVAILABLE:
    import httpx
    from fastapi.testclient import TestClient
    from gateway.app import create_app
    from gateway.settings import Settings


@unittest.skipUnless(AVAILABLE, "Install gateway/requirements.txt for the FastAPI integration tests")
class GatewayIntegrationTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.calls = []
        self.cfg = Settings(
            lms_url="http://lms.test", lms_public_origin="https://tives.test",
            browser_origins=("https://tives.test",), llm_url="http://llm.test",
            tts_url="http://tts.test", cache_dir=Path(directory.name),
        )
        app = create_app(self.cfg, transport=httpx.MockTransport(self.upstream))
        self.client = self.enterContext(TestClient(app))
        self.client.cookies.set(self.cfg.jwt_header_cookie, "complete.payload")
        self.client.cookies.set(self.cfg.jwt_signature_cookie, "original_sig")

    def upstream(self, request):
        self.calls.append(request)
        if request.url.host == "lms.test":
            self.assertEqual(request.url.path, "/api/user/v1/me")
            self.assertNotIn("Cookie", request.headers)
            self.assertEqual(request.headers["Host"], "tives.test")
            if request.headers.get("authorization") == "JWT complete.payload.original_sig":
                return httpx.Response(200, json={"username": "test-learner"})
            return httpx.Response(401)
        if request.url.path == "/v1/models":
            return httpx.Response(200, json={"data": [{"id": self.cfg.llm_model}]})
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ready"})
        if request.url.path == "/v1/chat/completions":
            value = json.loads(request.content)
            self.assertEqual(value["model"], self.cfg.llm_model)
            self.assertTrue(value["stream"])
            self.assertFalse(value["chat_template_kwargs"]["enable_thinking"])
            parts = ["<thi", "nk>hidden</t", "hink>Fahim is ", "ready."]
            records = [
                "data: " + json.dumps({"choices": [{"delta": {"content": part}}]}) + "\n\n"
                for part in parts
            ]
            return httpx.Response(200, text="".join(records) + "data: [DONE]\n\n")
        if request.url.path == "/tts":
            if json.loads(request.content)["text"] == "Broken":
                return httpx.Response(503)
            return httpx.Response(200, content=wav_sample())
        raise AssertionError(request.url)

    def test_anonymous_and_forged_cookie_are_rejected(self):
        self.client.cookies.clear()
        self.assertEqual(self.client.get("/api/ai/status").status_code, 401)
        self.assertEqual(len(self.calls), 0)
        self.client.cookies.set(self.cfg.jwt_header_cookie, "complete.payload")
        self.client.cookies.set(self.cfg.jwt_signature_cookie, "forged")
        self.assertEqual(self.client.get("/api/ai/status").status_code, 401)
        self.assertEqual(len(self.calls), 1)

    def test_stream_voice_and_health_round_trip(self):
        health = self.client.get("/api/ai/status")
        self.assertEqual(health.json(), {
            "llm": "ready", "tts": "ready", "board": "unconfigured", "tutor": "unconfigured",
        })
        headers = {"Origin": "https://tives.test"}
        response = self.client.post("/api/llm/chat", json={"text": "Hello"}, headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("hidden", response.text)
        self.assertIn('{"text":"Fahim is "}', response.text)
        self.assertIn('{"text":"ready."}', response.text)
        self.assertIn("event: done", response.text)
        for _ in range(2):
            audio = self.client.post("/api/tts/speak", json={"text": "Fahim is ready."}, headers=headers)
            self.assertEqual(audio.headers["content-type"], "audio/wav")
            self.assertEqual(audio.content, wav_sample())
        self.assertEqual(sum(call.url.path == "/tts" for call in self.calls), 1)

    def test_processing_errors_and_cross_origin_posts(self):
        response = self.client.post("/api/tts/speak", json={"text": "Hello"}, headers={"Origin": "https://other.test"})
        self.assertEqual(response.status_code, 403)
        headers = {"Origin": "https://tives.test"}
        for _ in range(3):
            response = self.client.post("/api/tts/speak", json={"text": "Broken"}, headers=headers)
            self.assertEqual(response.status_code, 502)
