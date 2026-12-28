from contextlib import contextmanager
from http.client import HTTPResponse
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from academy import catalog, pdf_rag, rock
from serve import LabServer
from test_platform import wav_sample


DATASET = "00000000-0000-0000-0000-000000000001"
INPUT = {"courseId": "intro-ai-rag", "lessonId": "intro-ai-rag-1", "beatId": "s1"}
SCRIPT = {"id": INPUT["lessonId"], "title": "What is AI?", "pdf_dataset": DATASET, "checks": [],
          "segments": [{"id": "s1", "say": "Compare inputs and outputs.",
                        "board": [{"op": "write", "id": "input", "text": "Input", "x": 185, "y": 290}],
                        "checkpoint": {"goalDescription": "Recognize an input."}},
                       {"id": "s2", "say": "Now consider the output.", "board": []}]}


@contextmanager
def published():
    with TemporaryDirectory() as directory:
        root = Path(directory)
        course = root / INPUT["courseId"]
        (course / "lessons").mkdir(parents=True)
        name = "lessons/intro.json"
        (course / name).write_text(json.dumps(SCRIPT))
        (course / "course.json").write_text(json.dumps({"id": course.name, "title": "Intro to AI",
            "modules": [{"id": "foundations", "title": "Foundations", "lessons": [{"id": SCRIPT["id"], "file": name, "title":SCRIPT["title"], "minutes":1}]}]}))
        with patch.object(catalog, "PDF_COURSES", root), patch.dict("os.environ", {
            "TIVES_DIFY_DATASETS": DATASET, "TIVES_RAG_COURSES": course.name,
        }):
            yield


class RockTests(unittest.TestCase):
    def test_scope_citations_and_actions(self):
        evidence = [{"cite": "pdf-1", "document": "AI.pdf", "text": "A model learns from data."}]
        model = {"replyText": "A model learns from data.", "spokenText": "It learns from data.",
                 "cite": ["pdf-1"], "actions": [
                     {"type": "highlight", "target": "unknown"}, {"type": "highlight", "target": "input"}]}
        with published(), patch.object(pdf_rag, "retrieve_pdf", return_value=evidence) as retrieval, \
                patch.object(pdf_rag, "complete_json", return_value=model):
            payload = {**INPUT, "question": "What does the model do?", "dataset": "untrusted",
                       "beatTitle": "Untrusted", "sceneState": {"attempts": 2, "binary": {"data": [2]}}}
            answer = rock.ask(payload)
            self.assertEqual(retrieval.call_args.args[0], DATASET)
            self.assertEqual(answer["citations"][0]["title"], "AI.pdf")
            self.assertEqual(answer["actions"], [{"type": "highlight", "target": "input", "durationMs": 4000}])
            self.assertEqual([item["id"] for item in catalog.pdf_browse()], [INPUT["courseId"]])
            with self.assertRaises(rock.MissingBeat):
                rock.ask({**payload, "courseId": "wrong-course"})
            with self.assertRaises(rock.MissingBeat):
                rock.ask({**payload, "beatId": "wrong-beat"})
            model["cite"] = []
            self.assertIn("evidence", rock.ask(payload)["replyText"])
            model["cite"] = ["made-up-sources"]
            with self.assertRaises(OSError):
                rock.ask(payload)

    def test_spoken_reaction_uses_local_stage_without_inference(self):
        with published(), patch.object(pdf_rag, "complete_json") as model:
            result = rock.react({**INPUT, "trigger": "milestone"})
            self.assertEqual(result["actions"][0]["target"], "input")
            self.assertTrue(result["spokenText"])
            model.assert_not_called()

    def test_http_catalog_routes_and_voice(self):
        class RequestConnection:
            def __init__(self, incoming):
                self.incoming = incoming
                self.outgoing = BytesIO()

            def makefile(self, *_):
                return BytesIO(self.incoming)

            def sendall(self, packet):
                self.outgoing.write(packet)

        def send(path, data=None):
            base = "127.0.0.1:8784"
            method = "GET" if data is None else "POST"
            payload = b"" if data is None else json.dumps(data).encode()
            headers = (f"{method} {path} HTTP/1.1\r\nHost: {base}\r\nOrigin: http://{base}\r\n"
                       f"Content-Type: application/json\r\nContent-Length: {len(payload)}\r\n"
                       "Connection: close\r\n\r\n")
            conn = RequestConnection(headers.encode() + payload)
            LabServer(conn, ("127.0.0.1", 0), SimpleNamespace(server_port=8784))
            with HTTPResponse(RequestConnection(conn.outgoing.getvalue()), method=method) as response:
                response.begin()
                return response.status, response.headers.get_content_type(), response.read()

        def get(path):
            status, _, body = send(path)
            self.assertEqual(status, 200)
            return body

        def post(path, data):
            status, kind, body = send(path, data)
            self.assertEqual(status, 200)
            return kind, body
        with published(), patch("academy.services.voice", return_value=wav_sample()) as voice, \
                patch.object(rock, "health", return_value={"status": "ok", "llm": True, "rag": True, "tts": True}):
            self.assertIn(b"academy-content", get("/"))
            self.assertIn(b"studio.js", get("/?embed=1"))
            self.assertIn(b"studio.js", get("/lab.html"))
            self.assertEqual(json.loads(get("/api/academy/courses"))[0]["id"], INPUT["courseId"])
            self.assertEqual(send("/api/academy/lesson/ai-2-2")[0], 404)
            self.assertTrue(json.loads(get("/api/health"))["rag"])
            self.assertEqual(post("/api/tts", {"text": "Hello", "voice": "narrator"})[0], "audio/wav")
            voice.assert_called_once_with("Hello")
            self.assertIn(b"spokenText", post("/api/tutor/react", {**INPUT, "trigger": "milestone"})[1])
            evidence = [{"cite": "pdf-1", "document": "AI.pdf", "text": "Learn from examples."}]
            reply = {"replyText": "Learn from examples.", "spokenText": "Learn from examples.",
                     "cite": ["pdf-1"], "actions": []}
            with patch.object(pdf_rag, "retrieve_pdf", return_value=evidence), \
                    patch.object(pdf_rag, "complete_json", return_value=reply):
                result = post("/api/tutor/ask", {**INPUT, "question": "How does it learn?"})
            self.assertEqual(json.loads(result[1])["source"], "pdf-rag")
