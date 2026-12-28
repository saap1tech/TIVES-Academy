"""End-to-end local simulation tests for SADL-RAG, RockSceneSpec, and the Ubuntu/Workstation pipeline.

Simulates the full AI Workstation HTTP wire protocol (Dify, Qwen3-8B-AWQ, BGE-M3,
and Reranker) hermetically in-process — zero external APIs or sockets required.
"""
from email.message import Message
import importlib.util
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import urlsplit

import numpy as np

from academy import agents, catalog, choreographer, knowledge, pdf_rag, rock, sadl_rag, scene_spec, services, studio
from academy.teaching_contract import validate_turn

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("pdf_course_sim", ROOT / "tools/pdf-course.py")
PDF_COURSE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PDF_COURSE)

DATASET = "00000000-0000-0000-0000-000000000042"


class _FakeHTTPResponse:
    def __init__(self, body: bytes):
        self._buf = BytesIO(body)

    def read(self, n=-1):
        return self._buf.read(n)

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        return False


class SadlMathTests(unittest.TestCase):
    def test_collapsed_vs_isotropic_excitation_and_taxonomy(self):
        rng = np.random.default_rng(7)
        shared = np.ones((1, 64), dtype=np.float32) * 10.0
        H_collapsed = shared + rng.normal(0, 0.01, size=(12, 64)).astype(np.float32)
        k_exc, f_h, _ = sadl_rag.excitation(H_collapsed)
        self.assertLess(f_h, 0.05)
        self.assertLess(k_exc, 0.15)
        self.assertEqual(sadl_rag.classify_pool(f_h, True), "collapsed")

        Q, _ = np.linalg.qr(rng.normal(size=(64, 12)).astype(np.float32))
        H_iso = Q.T
        H_iso = H_iso - H_iso.mean(axis=0, keepdims=True)
        k_exc_iso, f_h_iso, erank_iso = sadl_rag.excitation(H_iso)
        self.assertGreater(f_h_iso, 0.99)
        self.assertGreater(k_exc_iso, 0.85)
        self.assertGreater(erank_iso, 10.0)
        self.assertEqual(sadl_rag.classify_pool(f_h_iso, True), "normal")

    def test_transmission_detects_dropped_multimodal_channel(self):
        rng = np.random.default_rng(11)
        H = rng.normal(size=(12, 32)).astype(np.float32)
        W = rng.normal(size=(32, 32)).astype(np.float32)
        Z_good = H @ W
        self.assertGreater(sadl_rag.transmission(H, Z_good), 0.80)

        Z_leak = np.zeros_like(H)
        Z_leak[:, 0] = H[:, 0]
        self.assertLess(sadl_rag.transmission(H, Z_leak), 0.20)
        report = sadl_rag.audit_pool(H, Z_leak, q_exc=0.75)
        self.assertTrue(report["transmission_leak"])
        self.assertEqual(report["branch"], "transmission")
        self.assertGreater(report["S"], 0.0)

    def test_one_sided_gate_and_pedagogical_demand(self):
        ok = sadl_rag.demand_and_deficit(d_loss=0.4, d_zero=1.0, q_exc=0.5, k_exc=0.8, k_tr=0.8)
        self.assertEqual(ok["S"], 0.0)
        self.assertEqual(ok["branch"], "none")

        q_novice = sadl_rag.pedagogical_demand(
            stage="confront", bkt_mastery=0.25, attempts=2, sketch_error=0.18, has_misconception=True
        )
        q_proficient = sadl_rag.pedagogical_demand(stage="lookup", bkt_mastery=0.92, attempts=0)
        self.assertGreater(q_novice, 0.80)
        self.assertLess(q_proficient, 0.30)

    def test_spectral_select_and_orthogonal_residual_query(self):
        d = 16
        H = np.zeros((6, d), dtype=np.float32)
        for i in range(4):
            H[i, 0] = 1.0
            H[i, 1] = 0.01 * i
        H[4, 2] = 1.0
        H[5, 3] = 1.0
        rel = np.array([0.99, 0.98, 0.97, 0.96, 0.80, 0.78], dtype=np.float32)

        # Low demand stops early at 2 orthogonal chunks (one-sided gate S=0)
        chosen_fast = sadl_rag.spectral_select(H, rel, k_max=3, q_target=0.70)
        self.assertEqual(chosen_fast, [0, 4])

        # High demand (q_target=1.0) pulls all 3 orthogonal modes instead of duplicates 1,2!
        chosen_full = sadl_rag.spectral_select(H, rel, k_max=3, q_target=1.0)
        self.assertEqual(chosen_full[0], 0)
        self.assertIn(4, chosen_full)
        self.assertIn(5, chosen_full)

        # Orthogonal residual query reduces alignment with selected subspace and corpus mean
        q = np.array([1.0, 0.2, 0.8, 0.0] + [0.0] * 12, dtype=np.float32)
        q_res = np.array(sadl_rag.orthogonal_residual_query(q, H[[0]], mu_corpus=H[0]), dtype=np.float32)
        self.assertLess(abs(float(np.dot(q_res, H[0]))), abs(float(np.dot(q / np.linalg.norm(q), H[0]))))


class SceneSpecAndContractTests(unittest.TestCase):
    def test_math_comparisons_allowed_but_html_tags_blocked(self):
        excerpts = [{"cite": "pdf-1", "document": "AI.pdf", "text": "ReLU outputs 0 when x < 0 and x when x > 0."}]
        valid_math = {
            "say": ["ReLU outputs zero when x < 0 and keeps x when x > 0."],
            "board": [{"op": "math", "id": "relu", "tex": "f(x) = 0 \\text{ if } x < 0", "x": 120, "y": 200}],
            "cite": ["pdf-1"],
        }
        self.assertEqual(validate_turn(valid_math, excerpts)["cite"], ["pdf-1"])

        xss_attempt = {
            "say": ["Click <script>alert(1)</script> now."],
            "board": [],
            "cite": ["pdf-1"],
        }
        with self.assertRaises(ValueError):
            validate_turn(xss_attempt, excerpts)

    def test_rock_scene_spec_validation_and_stage_surface(self):
        raw = {
            "archetype": "activation-space-fold",
            "title": "Why Hidden Layers Bend Space",
            "goal": "Switch between Linear and ReLU to separate the inner cluster.",
            "holdForCheckpoint": True,
            "cues": [
                {"at": "#bend", "action": "fold_space", "target": "hidden-grid", "label": "Fold hidden grid"},
            ],
            "config": {
                "xLabel": "Temperature",
                "yLabel": "Rainfall",
                "formulaTex": "h = \\text{ReLU}(Wx + b)",
                "pointsA": [[1, 2], [2, 3]],
                "pointsB": [[6, 1], [7, 2]],
                "initialParams": {"activation": "relu", "foldStrength": 0.75},
            },
        }
        clean = scene_spec.validate_scene_spec(raw)
        self.assertEqual(clean["schemaVersion"], "rock-scene-1")
        surface = scene_spec.stage_surface_from_scene(clean)
        self.assertIn("hidden-grid", surface["targets"])
        self.assertIn("activation", surface["params"])
        self.assertIn("fold-space", surface["demos"])


class _SimulatedWorkstationRouter:
    """In-memory HTTP router simulating Dify (:8180), Qwen3-8B (:8008), BGE-M3 & Reranker."""

    def __init__(self):
        self.state = {
            "uploads": [],
            "retrieve_queries": [],
            "rerank_docs": [],
            "qwen_calls": 0,
            "fail_first_indexing_technique": True,
            "fail_next_upload_status": False,
            "inject_first_qwen_orphan_marker": True,
            "batch_statuses": {},
        }

    def open(self, request, timeout=10):
        url = request.full_url
        path = urlsplit(url).path
        body = request.data or b""
        st = self.state

        def ok(payload):
            return _FakeHTTPResponse(json.dumps(payload).encode("utf-8"))

        def err(code, payload):
            raise HTTPError(url, code, "SimulatedError", Message(), BytesIO(json.dumps(payload).encode("utf-8")))

        if "/indexing-status" in path:
            batch = path.split("/documents/")[1].split("/")[0]
            return ok({"data": [{"indexing_status": st["batch_statuses"].get(batch, "completed")}]})

        if path == "/v1/models":
            return ok({"data": [{"id": services.MODEL}]})

        if path.endswith("/document/create-by-file"):
            text = body.decode("latin1")
            if st["fail_first_indexing_technique"] and '"indexing_technique"' in text:
                st["fail_first_indexing_technique"] = False
                err(400, {"code": "invalid_param", "message": "Dataset indexing_technique already locked"})
            marker = 'filename="'
            pos = text.find(marker)
            fname = text[pos + len(marker):text.find('"', pos + len(marker))] if pos >= 0 else ""
            if not fname.lower().endswith((".pdf", ".txt", ".md", ".docx")):
                err(400, {"code": "unsupported_file_type", "message": f"Missing extension: {fname}"})
            batch = f"batch_{len(st['uploads']) + 1}"
            status = "error" if st["fail_next_upload_status"] else "completed"
            st["fail_next_upload_status"] = False
            st["batch_statuses"][batch] = status
            st["uploads"].append({"filename": fname, "batch": batch, "status": status})
            return ok({"batch": batch, "document": {"id": f"doc_{batch}", "indexing_status": status}})

        if path.endswith("/retrieve"):
            req = json.loads(body)
            st["retrieve_queries"].append(req.get("query", ""))
            return ok({"records": [
                {"score": 0.92, "segment": {"position": 1, "document": {"name": "IntroAI.pdf"},
                 "content": "Gradient descent updates weights by subtracting learning rate times slope."}},
                {"score": 0.91, "segment": {"position": 2, "document": {"name": "IntroAI.pdf"},
                 "content": "Gradient descent moves parameters downhill using the derivative of loss."}},
                {"score": 0.85, "segment": {"position": 3, "document": {"name": "IntroAI.pdf"},
                 "content": "Loss equation: L(w) = (y - w*x)^2, update rule w <- w - lr * dL/dw."}},
                {"score": 0.82, "segment": {"position": 4, "document": {"name": "IntroAI.pdf"},
                 "content": "Failure limit: if learning rate > 2/L_max, gradient descent overshoots and diverges."}},
                {"score": 0.78, "segment": {"position": 5, "document": {"name": "IntroAI.pdf"},
                 "content": "Local minima and saddle points can stall optimization in non-convex landscapes."}},
            ]})

        if path == "/v1/embeddings":
            req = json.loads(body)
            data = []
            for idx, txt in enumerate(req.get("input", [])):
                low = txt.lower()
                vec = np.zeros(16, dtype=np.float32)
                vec[0] = 1.0
                if "equation" in low or "l(w)" in low or "\\hat" in low:
                    vec[1] = 2.5
                if "limit" in low or "diverges" in low or "overshoot" in low:
                    vec[2] = 2.5
                if "saddle" in low or "minima" in low:
                    vec[3] = 2.5
                if "downhill" in low or "updates weights" in low:
                    vec[4] = 1.2 + 0.05 * idx
                vec[5 + (idx % 10)] += 0.4
                data.append({"index": idx, "embedding": vec.tolist()})
            return ok({"data": data})

        if path == "/v1/rerank":
            req = json.loads(body)
            docs = req.get("documents", [])
            st["rerank_docs"].append(docs)
            results = [{"index": i, "relevance_score": 1.0 - 0.05 * i} for i in range(min(req.get("top_n", 4), len(docs)))]
            return ok({"results": results})

        if path == "/v1/chat/completions":
            st["qwen_calls"] += 1
            req = json.loads(body)
            schema_name = ((req.get("response_format") or {}).get("json_schema") or {}).get("name", "")
            if schema_name == "tives_pdf_checkpoint":
                content = {
                    "prompt": "What happens when the learning rate is too large?",
                    "options": ["Updates overshoot and diverge", "Loss reaches zero instantly", "Weights stay frozen"],
                    "answer": 0,
                    "feedback": ["Correct: large steps climb the opposite wall.", "Overshooting increases loss.", "Zero learning rate freezes weights."],
                    "cite": "pdf-1",
                }
                return ok({"choices": [{"message": {"content": json.dumps(content)}}]})
            if schema_name == "tives_rock_ask":
                content = {
                    "replyText": "When lr > 2/L_max, the update step overshoots the valley.",
                    "spokenText": "When the learning rate is too high, each step overshoots the valley.",
                    "cite": ["pdf-1"],
                    "actions": [{"type": "highlight", "target": "loss-curve", "durationMs": 3000}],
                }
                return ok({"choices": [{"message": {"content": json.dumps(content)}}]})
            if schema_name == "tives_socratic_lesson":
                content = {
                    "visualType": "plot_and_equation",
                    "heading": "Gradient Descent & Learning Rate",
                    "problemContext": "Five training steps measure how MSE loss changes as weight w moves toward the valley.",
                    "predictionPrompt": "If we double the learning rate on a steep slope, what happens next?",
                    "predictionOptions": ["Steps can overshoot the valley", "Loss instantly hits zero", "Weights stop updating"],
                    "predictionAnswer": 0,
                    "predictionHint": "Compare step size eta * slope against the width of the valley.",
                    "misconception": "Bigger learning rate always means faster convergence",
                    "confrontExplanation": "Many learners assume larger steps always reach the bottom faster, but on steep curves a large step jumps right over the minimum.",
                    "equationTex": "w_{t+1} = w_t - \\eta \\nabla L(w_t)",
                    "symbolDefinitions": ["\\eta = learning rate", "\\nabla L = slope of loss"],
                    "workedExampleSteps": "Starting at w=4 with slope 6 and eta=0.25, w moves to 4 - 1.5 = 2.5, cutting the loss sharply.",
                    "numericalResult": "w: 4.0 -> 2.5 (loss drops 9.0 -> 2.25)",
                    "interactivePrompt": "Drag the line handles on the board to minimize MSE. Which slope gives the lowest error?",
                    "failureBoundary": "When eta exceeds 2 / L_max, each update lands higher on the opposite wall and diverges.",
                    "synthesisTakeaway": "Stability requires 0 < eta < 2 / L_max",
                    "transferPrompt": "Your training loss oscillates wildly upward after epoch 1. What should you adjust first?",
                    "transferOptions": ["Lower the learning rate eta", "Multiply eta by 10", "Delete the loss function"],
                    "transferAnswer": 0,
                    "transferFeedback": ["Correct: lowering eta prevents overshooting.", "Larger eta worsens divergence.", "The loss defines the objective."],
                    "xLabel": "Weight w",
                    "yLabel": "Loss L(w)",
                    "points": [[1, 8], [2, 3], [3, 1], [4, 3], [5, 8]],
                    "curve": [[1, 8], [2, 3], [3, 1], [4, 3], [5, 8]],
                    "cite": ["pdf-1", "pdf-3"],
                }
                return ok({"choices": [{"message": {"content": json.dumps(content)}}]})
            if schema_name == "tives_curriculum_plan":
                content = {
                    "lessons": [
                        {"chapter": "Chapter 1: Foundations", "title": "What is a Loss Function?"},
                        {"chapter": "Chapter 1: Foundations", "title": "Gradient Descent & Learning Rate"},
                        {"chapter": "Chapter 2: Neural Layers", "title": "Hidden Space & Non-Linearity"},
                    ]
                }
                return ok({"choices": [{"message": {"content": json.dumps(content)}}]})
            if schema_name == "tives_visual_plan":
                content = {
                    "say": [
                        "Look at how loss drops as weights approach the valley.",
                        "Fahim writes the update equation on the board.",
                        "Notice what happens when the learning rate is too large?",
                    ],
                    "cite": ["pdf-1"],
                    "visualType": "plot_and_equation",
                    "heading": "Gradient Descent & Learning Rate",
                    "equationTex": "w_{t+1} = w_t - \\eta \\nabla L",
                    "keyTakeaway": "Too large lr causes overshooting",
                    "xLabel": "Weight w",
                    "yLabel": "Loss L(w)",
                    "points": [[1, 8], [2, 3], [3, 1], [4, 3], [5, 8]],
                    "curve": [[1, 8], [2, 3], [3, 1], [4, 3], [5, 8]],
                    "widgetKind": "fit-line",
                }
                return ok({"choices": [{"message": {"content": json.dumps(content)}}]})
            if st["inject_first_qwen_orphan_marker"]:
                st["inject_first_qwen_orphan_marker"] = False
                board = [{"op": "math", "id": "eq1", "tex": "lr > 0", "x": 140, "y": 200, "at": "#missing"}]
            else:
                board = [{"op": "math", "id": "eq1", "tex": "w \\leftarrow w - \\eta \\nabla L", "x": 140, "y": 200, "at": "#step"}]
            content = {
                "say": ["Watch the ball roll [#step] downhill when lr > 0."],
                "board": board,
                "cite": ["pdf-1"],
                "interactiveScene": {
                    "archetype": "gradient-descent-landscape",
                    "title": "Rolling Down the Loss Curve",
                    "goal": "Adjust the learning rate slider and observe convergence vs divergence.",
                    "holdForCheckpoint": True,
                    "cues": [{"at": "#step", "action": "step_descent", "target": "ball", "label": "Take gradient step"}],
                    "config": {"xLabel": "Weight w", "yLabel": "Loss L(w)", "formulaTex": "w_{t+1} = w_t - \\eta \\nabla L"},
                },
            }
            return ok({"choices": [{"message": {"content": json.dumps(content)}}]})

        err(404, {"error": f"unknown route {path}"})


class FullUbuntuWorkstationSimulationTests(unittest.TestCase):
    def test_end_to_end_author_upload_error_recovery_sadl_generation_and_live_ask(self):
        router = _SimulatedWorkstationRouter()
        base = "http://127.0.0.1:8180"
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            key_file = root / "dify.key"
            key_file.write_text("sim-secret-key", encoding="utf-8")

            env = {
                "TIVES_DIFY_DATASETS": DATASET,
                "TIVES_DIFY_URL": f"{base}/v1",
                "TIVES_DIFY_KEY_FILE": str(key_file),
                "TIVES_EMBEDDING_URL": base,
                "TIVES_RERANK_URL": base,
                "TIVES_LLM_URL": "http://127.0.0.1:8008",
            }
            with patch.dict("os.environ", env), \
                    patch.dict(services.SERVICE_URLS, {"llm": "http://127.0.0.1:8008"}), \
                    patch.object(services, "local_opener", router), \
                    patch.object(pdf_rag, "local_opener", router), \
                    patch.object(knowledge, "opener", router), \
                    patch.object(studio, "IMPORTS", root / "imports"), \
                    patch.object(studio, "PDF_DRAFTS", root / "drafts"), \
                    patch.object(PDF_COURSE, "DRAFTS", root / "drafts"), \
                    patch.object(PDF_COURSE, "PDF_COURSES", root / "published"), \
                    patch.object(catalog, "PDF_COURSES", root / "published"), \
                    patch.object(PDF_COURSE, "ARCHIVES", root / "archives"):

                # 1. Messy real-world filename (>180 chars with parentheses, ampersand, commas)
                long_chapter = "Module 2: Optimization & Gradient Descent in Modern Deep Learning"
                long_item = "Lesson 2.3 (Learning Rate, Overshooting, Divergence & Stability)"
                messy_name = "Lecture 02 (Gradient Descent & Loss — Final, v3).pdf"
                router.state["fail_next_upload_status"] = True
                res1 = pdf_rag.upload_document(DATASET, messy_name, b"%PDF-1.4 fake content", chapter=long_chapter, item=long_item)
                self.assertTrue(res1["name"].endswith(".pdf"))
                self.assertLessEqual(len(res1["name"]), 180)
                self.assertEqual(res1["indexing_status"], "error")

                # Save manifest with failed item, then remove via studio import-remove!
                (root / "imports").mkdir(parents=True, exist_ok=True)
                manifest_file = root / "imports" / "intro-ai-full.json"
                manifest_file.write_text(json.dumps({
                    "course": "intro-ai-full", "title": "Intro to AI", "dataset": DATASET,
                    "items": [{"chapter": long_chapter, "item": long_item, "source": res1["name"], "batch": res1["batch"]}],
                }), encoding="utf-8")
                removed = studio.post("import-remove", {"course": "intro-ai-full", "index": 0})
                self.assertTrue(removed["removed"])
                self.assertEqual(removed["manifest"]["items"], [])

                # 2. Clean re-upload succeeds with status=completed
                res2 = pdf_rag.upload_document(DATASET, messy_name, b"%PDF-1.4 clean content", chapter="Optimization", item="Gradient Descent")
                self.assertEqual(res2["indexing_status"], "completed")
                manifest_file.write_text(json.dumps({
                    "course": "intro-ai-full", "title": "Intro to AI", "dataset": DATASET,
                    "items": [{"chapter": "Optimization", "item": "Gradient Descent", "source": res2["name"], "batch": res2["batch"]}],
                }), encoding="utf-8")

                # 3. Draft generation with SADL-RAG + RockSceneSpec + orphan-marker recovery + --replace
                PDF_COURSE.new_draft(SimpleNamespace(
                    course="intro-ai-full", title="Intro to AI", dataset=DATASET,
                    outline=str(manifest_file), topic=[], replace=True,
                ))
                PDF_COURSE.new_draft(SimpleNamespace(
                    course="intro-ai-full", title="Intro to AI", dataset=DATASET,
                    outline=str(manifest_file), topic=[], replace=True,
                ))
                draft_lesson = json.loads((root / "drafts" / "intro-ai-full" / "lessons" / "pdf-intro-ai-full-1.json").read_text())
                # Now generates the full 6-segment progressive Socratic lesson!
                self.assertEqual(len(draft_lesson["segments"]), 6)
                self.assertEqual(len(draft_lesson["checks"]), 2)
                self.assertEqual(draft_lesson["segments"][0]["check"], "predict-check")
                self.assertEqual(draft_lesson["segments"][5]["check"], "concept-check")
                self.assertIn("ax", draft_lesson["segments"][1]["keep"])
                seg0_ops = {op["op"] for op in draft_lesson["segments"][0]["board"]}
                self.assertTrue({"axes", "plot", "point"}.issubset(seg0_ops))
                seg2_ops = {op["op"] for op in draft_lesson["segments"][2]["board"]}
                self.assertIn("math", seg2_ops)
                seg4_ops = {op["op"] for op in draft_lesson["segments"][4]["board"]}
                self.assertIn("widget", seg4_ops)

                # 4. Studio Collapse Radar (/api/academy/studio/rag-health/intro-ai-full)
                replies = []
                fake_handler = SimpleNamespace(reply=lambda code, data: replies.append((code, data)))
                handled = studio.get(fake_handler, "/api/academy/studio/rag-health/intro-ai-full")
                self.assertTrue(handled)
                self.assertEqual(replies[0][0], 200)
                self.assertIn(replies[0][1]["status"], ("normal", "degraded", "collapsed", "over_regularized"))
                self.assertIn("k_exc", replies[0][1])
                self.assertIn("f_H", replies[0][1])

                # 5. Live rock.ask NEVER truncates the learner's question even with 500-char beatContext (on derivation beat s3)
                with patch.object(catalog, "pdf_lesson", return_value={**draft_lesson, "courseId": "intro-ai-full"}):
                    long_scene = "X" * 500
                    unique_q = "WHY_DOES_LEARNING_RATE_DIVERGE_OVER_2_OVER_LMAX?"
                    reply = rock.ask({
                        "unitId": "intro-ai-full", "partId": "pdf-intro-ai-full-1", "beatId": "s3",
                        "locale": "en", "beatContext": long_scene, "question": unique_q,
                    })
                    self.assertEqual(reply["source"], "pdf-rag")
                    self.assertIn(unique_q, router.state["retrieve_queries"][-1])

                    # 5b. Asking during Socratic prediction beat s1 returns the Socratic hint (never spoils answer!)
                    s1_probe = rock.ask({
                        "unitId": "intro-ai-full", "partId": "pdf-intro-ai-full-1", "beatId": "s1",
                        "locale": "en", "question": "Just tell me the answer!",
                    })
                    self.assertEqual(s1_probe["source"], "socratic")

                    # 6. French Socratic check gate is enforced on checkpoint beat s6!
                    fr_probe = rock.ask({
                        "unitId": "intro-ai-full", "partId": "pdf-intro-ai-full-1", "beatId": "s6",
                        "locale": "fr", "question": "Donne moi la réponse!",
                    })
                    self.assertEqual(fr_probe["source"], "socratic")
                    self.assertEqual(fr_probe["locale"], "fr")

                # 7. knowledge.retrieve passes BOTH text AND ink (LaTeX) to bge-reranker
                knowledge.retrieve("slope intercept equation", lesson="ai-2-2")
                self.assertTrue(router.state["rerank_docs"])
                joined = " ".join(router.state["rerank_docs"][-1])
                self.assertIn("\\hat{y}", joined)

    def test_truncated_qwen_json_recovers_automatically(self):
        excerpts = [{"cite": "pdf-1", "document": "IntroAI.pdf (chunk 1)", "text": "Gradient descent minimizes loss."}]
        truncated = json.dumps({"choices": [{"finish_reason": "length", "message": {
            "content": '{"say": ["Line 1."], "board": [{"op": "write", "id": "a", "text": "x", "x": 100'
        }}]})
        valid = json.dumps({"choices": [{"finish_reason": "stop", "message": {
            "content": json.dumps({
                "say": ["Gradient descent lowers loss."], "cite": ["pdf-1"],
                "visualType": "plot_and_equation", "heading": "Gradient Descent",
            })
        }}]})
        with patch.object(pdf_rag, "retrieve_pdf", return_value=excerpts), \
                patch.object(pdf_rag, "fetch", side_effect=[truncated, valid]) as llm:
            turn = pdf_rag.teach_pdf(DATASET, "Optimization", "Explain loss", course_stage="hook", include_scene=True)
        self.assertEqual(llm.call_count, 2)
        self.assertEqual(turn["cite"], ["pdf:IntroAI.pdf (chunk 1)"])

    def test_one_click_multifile_chapter_pipeline_auto_publishes(self):
        router = _SimulatedWorkstationRouter()
        router.state["fail_first_indexing_technique"] = False
        base = "http://127.0.0.1:8180"
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            key_file = root / "dify.key"
            key_file.write_text("sim-secret-key", encoding="utf-8")
            env = {
                "TIVES_DIFY_DATASETS": DATASET,
                "TIVES_DIFY_URL": f"{base}/v1",
                "TIVES_DIFY_KEY_FILE": str(key_file),
                "TIVES_EMBEDDING_URL": base,
            }
            boundary = "----TivesForgeTestBoundary"
            meta = json.dumps({
                "course": "ai-ch2-forge",
                "title": "Introduction to AI",
                "dataset": DATASET,
                "chapter": "Chapter 2: Optimization",
                "items": ["Loss Functions", "Gradient Descent"],
                "autoPublish": True,
            })
            parts = [
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"meta\"\r\nContent-Type: application/json\r\n\r\n{meta}\r\n".encode(),
            ]
            for name in ("slides-part1.pdf", "notes (extra).pdf", "exercises.md"):
                parts.append(
                    f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4 {name}\r\n".encode()
                )
            parts.append(f"--{boundary}--\r\n".encode())
            body = b"".join(parts)

            fake_handler = SimpleNamespace(
                headers={"Content-Length": str(len(body)), "Content-Type": f"multipart/form-data; boundary={boundary}"},
                rfile=BytesIO(body),
            )

            def fake_subprocess(cmd, **_kwargs):
                if "review" in cmd:
                    return SimpleNamespace(returncode=0, stdout="Approval digest: " + "a" * 64 + "\n", stderr="")
                return SimpleNamespace(returncode=0, stdout="OK\n", stderr="")

            with patch.dict("os.environ", env), \
                    patch.object(pdf_rag, "local_opener", router), \
                    patch.object(knowledge, "opener", router), \
                    patch.object(studio, "IMPORTS", root / "imports"), \
                    patch.object(studio, "subprocess") as subp:
                subp.run.side_effect = fake_subprocess
                started = studio.pipeline_start(fake_handler)
                self.assertIn(started["stage"], ("queued", "uploading"))
                self.assertEqual(len(started["files"]), 3)
                final = studio.IMPORT_WORK["ai-ch2-forge"].result(timeout=15)
                self.assertEqual(final["stage"], "completed")
                self.assertEqual(final["progress"], 100)
                self.assertTrue(final["published"])
                self.assertEqual(final["radar"]["chunks_probed"], 5)
                self.assertEqual(len(router.state["uploads"]), 3)

    def test_pipeline_survives_dify_queuepool_error_and_continues_animation(self):
        router = _SimulatedWorkstationRouter()
        router.state["fail_first_indexing_technique"] = False
        orig_open = router.open
        fail_file_seen = {"count": 0}

        def flaky_open(request, timeout=10):
            if request.full_url.endswith("/document/create-by-file") and b"bad_pool.pdf" in (request.data or b""):
                fail_file_seen["count"] += 1
                router.state["fail_next_upload_status"] = True
            return orig_open(request, timeout=timeout)

        router.open = flaky_open
        base = "http://127.0.0.1:8180"
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            key_file = root / "dify.key"
            key_file.write_text("sim-secret-key", encoding="utf-8")
            env = {
                "TIVES_DIFY_DATASETS": DATASET,
                "TIVES_DIFY_URL": f"{base}/v1",
                "TIVES_DIFY_KEY_FILE": str(key_file),
            }
            boundary = "----TivesQueuePoolTest"
            meta = json.dumps({
                "course": "ai-pool-resilient",
                "title": "Intro to AI",
                "dataset": DATASET,
                "chapter": "Chapter 1",
                "items": [],  # empty -> defaults cleanly to filenames!
                "autoPublish": True,
            })
            parts = [f"--{boundary}\r\nContent-Disposition: form-data; name=\"meta\"\r\n\r\n{meta}\r\n".encode()]
            for name in ("good1.pdf", "bad_pool.pdf", "good2.pdf"):
                parts.append(
                    f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4 {name}\r\n".encode()
                )
            parts.append(f"--{boundary}--\r\n".encode())
            body = b"".join(parts)
            fake_handler = SimpleNamespace(
                headers={"Content-Length": str(len(body)), "Content-Type": f"multipart/form-data; boundary={boundary}"},
                rfile=BytesIO(body),
            )

            def fake_subprocess(cmd, **_kwargs):
                if "review" in cmd:
                    return SimpleNamespace(returncode=0, stdout="Approval digest: " + "b" * 64 + "\n", stderr="")
                return SimpleNamespace(returncode=0, stdout="OK\n", stderr="")

            with patch.dict("os.environ", env), \
                    patch.object(pdf_rag, "local_opener", router), \
                    patch.object(studio, "IMPORTS", root / "imports"), \
                    patch.object(studio.time, "sleep", lambda _s: None), \
                    patch.object(studio, "subprocess") as subp:
                subp.run.side_effect = fake_subprocess
                studio.pipeline_start(fake_handler)
                final = studio.IMPORT_WORK["ai-pool-resilient"].result(timeout=15)
                self.assertEqual(final["stage"], "completed")
                self.assertTrue(final["published"])
                self.assertEqual(fail_file_seen["count"], 2)  # retried once!
                statuses = {f["name"]: f["status"] for f in final["files"]}
                self.assertEqual(statuses["good1.pdf"], "completed")
                self.assertEqual(statuses["bad_pool.pdf"], "skipped")
                self.assertEqual(statuses["good2.pdf"], "completed")

    def test_animation_fallback_and_quiz_exam_agents_via_sadl_dify(self):
        router = _SimulatedWorkstationRouter()
        base = "http://127.0.0.1:8180"
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            key_file = root / "dify.key"
            key_file.write_text("sim-secret-key", encoding="utf-8")
            env = {
                "TIVES_DIFY_DATASETS": DATASET,
                "TIVES_DIFY_URL": f"{base}/v1",
                "TIVES_DIFY_KEY_FILE": str(key_file),
                "TIVES_EMBEDDING_URL": base,
            }
            with patch.dict("os.environ", env), \
                    patch.object(pdf_rag, "local_opener", router), \
                    patch.object(knowledge, "opener", router):
                # 1. Even if LLM fails completely, course generation still produces a valid animated diagram beat!
                with patch.object(pdf_rag, "fetch", side_effect=OSError("LLM hiccup")):
                    turn = pdf_rag.teach_pdf(DATASET, "Gradient Descent", "Explain it", course_stage="hook", include_scene=True)
                    self.assertTrue(turn["board"])
                    self.assertEqual(turn["visualType"], "concept_diagram")

                # 2. All 4 visual choreography archetypes pass real Node render-board.mjs validation!
                for vtype in choreographer.VISUAL_TYPES:
                    say, ops = choreographer.compile_visual_beat(
                        {"visualType": vtype, "heading": f"Demo {vtype}", "equationTex": "\\hat{y} = w x + b",
                         "keyTakeaway": "Observe how parameters shape the output",
                         "say": ["Look at this visual.", "Here is the equation.", "What changes?"],
                         "nodes": ["Input", "Hidden 1", "Hidden 2", "Output"], "activation": "relu"},
                        stage="practice-transfer", topic=vtype,
                    )
                    script = {"id": "sim-test", "title": vtype, "language": "en", "checks": [],
                              "segments": [{"id": "s1", "say": " ".join(say), "board": ops}]}
                    studio.validate(script)

                # 3. Full-course Curriculum Architect extracts ordered multi-chapter lessons across uploaded PDFs!
                with patch.object(services, "local_opener", router), \
                        patch.dict(services.SERVICE_URLS, {"llm": "http://127.0.0.1:8008"}):
                    plan = choreographer.plan_curriculum(DATASET, "Intro to AI", file_names=["p1.pdf", "p2.pdf", "p3.pdf"])
                    self.assertEqual(len(plan), 3)
                    self.assertEqual(plan[0][0], "Chapter 1: Foundations")
                    self.assertEqual(plan[2][0], "Chapter 2: Neural Layers")

                # 2. Course Ask, Quiz Agent, and Practical Exam Agent + Grader work via SADL-RAG + Dify
                with patch.object(pdf_rag, "fetch", side_effect=OSError("offline fallback test")):
                    ans = agents.ask_course("Why does gradient descent diverge?", course_id="intro-to-ai")
                    self.assertTrue(ans["answer"])
                    self.assertTrue(ans["citations"])

                    quiz = agents.generate_quiz("intro-to-ai", chapter="Optimization", count=3)
                    self.assertGreaterEqual(len(quiz["questions"]), 2)
                    self.assertTrue(quiz["questions"][0]["source"])

                    exam = agents.generate_exam("intro-to-ai", chapter="Optimization")
                    self.assertGreaterEqual(len(exam["tasks"]), 2)
                    self.assertGreaterEqual(len(exam["rubric"]), 2)

                    grade = agents.grade_exam(
                        exam,
                        "The core mechanism is gradient descent updating weights with learning rate. "
                        "Changing learning rate changes step size and a failure limit is overshooting when learning rate is too high.",
                    )
                    self.assertIn("score", grade)
                    self.assertEqual(len(grade["criteria"]), len(exam["rubric"]))


if __name__ == "__main__":
    unittest.main()
