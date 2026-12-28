import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from academy import catalog, pdf_rag, tutor
from academy.teaching_contract import validate_turn

spec = importlib.util.spec_from_file_location("pdf_course", Path(__file__).resolve().parents[1] / "tools/pdf-course.py")
course = importlib.util.module_from_spec(spec)
spec.loader.exec_module(course)

DATASET = "00000000-0000-0000-0000-000000000001"


class PdfRagTests(unittest.TestCase):
    def test_citations_come_from_dify_metadata(self):
        excerpts = pdf_rag.pdf_excerpts([{"segment": {
            "content": "The difference is the observed value minus the prediction.",
            "position": 3, "document": {"name": "Regression.pdf"},
        }}])
        turn = {"say": ["Subtract the prediction from the observed value."], "board": [], "cite": ["pdf-1"]}
        response = {"choices": [{"message": {"content": json.dumps(turn)}}]}
        with patch.object(pdf_rag, "retrieve_pdf", return_value=excerpts), \
                patch.object(pdf_rag, "fetch", return_value=json.dumps(response)):
            answer = pdf_rag.teach_pdf(DATASET, "Regression", "What is a residual?")
        self.assertEqual(answer["cite"], ["pdf:Regression.pdf (chunk 3)"])
        with self.assertRaises(ValueError):
            validate_turn({**turn, "cite": ["fake.pdf"]}, excerpts)

    def test_draft_review_najm_publish_and_open_edx_export(self):
        turn = {"say": ["A residual is a gap."], "board": [
            {"op": "write", "id": "gap", "x": 55, "y": 60, "text": "Gap"}],
            "cite": ["pdf:Regression.pdf (chunk 3)"]}
        check = {"id": "concept-check", "type": "mcq", "prompt": "What is a residual?",
                 "options": ["A gap", "A slope", "An axis label"], "answer": 0,
                 "feedback": ["Correct.", "Recheck the gap.", "Recheck the observed value."],
                 "source": "Regression.pdf (chunk 3)"}
        with TemporaryDirectory() as temp:
            root = Path(temp)
            with patch.object(course, "DRAFTS", root / "drafts"), \
                    patch.object(course, "PDF_COURSES", root / "published"), \
                    patch.object(catalog, "PDF_COURSES", root / "published"), \
                    patch.object(course, "ARCHIVES", root / "archives"), \
                    patch.object(course, "teach_pdf", return_value=turn), \
                    patch.object(course, "checkpoint_pdf", return_value=check), \
                    patch.object(pdf_rag, "teach_pdf", return_value=turn), \
                    patch.dict("os.environ", {"TIVES_DIFY_DATASETS": DATASET}), \
                    patch.object(course, "bake", return_value={
                        "engine": "tives-najm-1", "segments": [{"audio": "s1.wav"}]}):
                self.addCleanup(catalog.courses.cache_clear)
                course.new_draft(SimpleNamespace(course="pdf-smoke", title="A PDF course",
                                                 dataset=DATASET, topic=["Residuals"]))
                _, lessons, digest = course.reviewed(root / "drafts" / "pdf-smoke")
                self.assertEqual(lessons["pdf-pdf-smoke-1"]["segments"][-1]["check"], check["id"])
                with self.assertRaises(ValueError):
                    course.publish(SimpleNamespace(course="pdf-smoke", approve="wrong", run="pdf1"))
                course.publish(SimpleNamespace(course="pdf-smoke", approve=digest, run="pdf1"))
                catalog.courses.cache_clear()
                self.assertTrue((root / "archives" / "pdf-smoke.tar.gz").is_file())
                answer = tutor.teach("pdf-pdf-smoke-1", "What is a residual?", "s1")
                self.assertEqual(answer["source"], "pdf-rag")
                self.assertEqual(answer["cite"], turn["cite"])
