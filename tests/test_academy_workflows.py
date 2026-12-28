import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from academy import catalog, events, knowledge, studio, tutor
from academy.teaching_contract import validate_turn
from tools.bake import atomic


class TutorTests(unittest.TestCase):
    def test_model_and_repair_share_the_configured_timeout(self):
        excerpts = [{"cite": "ai-2-2#s1"}]
        valid = {"say": ["A residual is the observed value minus the prediction."],
                 "cite": ["ai-2-2#s1"], "board": []}
        with patch.object(tutor, "retrieve", return_value=excerpts), \
                patch.object(tutor, "LLM_TIMEOUT", 45), \
                patch.object(tutor, "monotonic", side_effect=[100, 100, 111]), \
                patch.object(tutor, "generate", side_effect=[{}, valid]) as model:
            result = tutor.teach("ai-2-2", "What is a residual?", "s1")
        self.assertEqual(result["source"], "model")
        self.assertEqual([call.kwargs["timeout"] for call in model.call_args_list], [45, 34])

    def test_active_check_never_calls_the_model(self):
        lesson=catalog.lesson("ai-2-2")
        segment=next(s["id"] for s in lesson["segments"] if s.get("check"))
        with patch.object(tutor,"generate") as model:
            turn=tutor.teach(lesson["id"],"Show the answer",segment)
        model.assert_not_called()
        self.assertEqual(turn["source"],"socratic")
        self.assertEqual(turn["cite"],[lesson["id"]+"#"+segment])
        self.assertEqual(turn["board"],[])

    def test_turn_rejects_cross_lesson_citations_and_malformed_colors(self):
        sources=knowledge.retrieve("points and loss",lesson="ai-2-2")
        turn={"say":["Measure the gap."],"cite":["sc-0-1#s1"],"board":[]}
        with self.assertRaises(ValueError):validate_turn(turn,sources)
        turn["cite"]=[sources[0]["cite"]]
        turn["board"]=[{"op":"write","id":"a","text":"gap","x":100,"y":90,"color":[]}]
        with self.assertRaises(ValueError):validate_turn(turn,sources)
        turn["board"][0]["color"]="teal"
        self.assertEqual(validate_turn(turn,sources),turn)

    def test_events_are_idempotent_and_private_to_the_learner(self):
        with TemporaryDirectory() as folder, patch.object(events,"PATH",Path(folder)/"events.sqlite3"):
            for _ in range(2):events.append("learner","check_answered","ai-2-2","c1","attempt-1",False)
            self.assertEqual(events.attempts("learner","ai-2-2","c1"),1)
            self.assertEqual(events.mastery("learner")[0]["objective"],"ai-2-2#c1")
            self.assertEqual(events.mastery("other"),[])


class StudioTests(unittest.TestCase):
    def test_create_review_matching_bake_and_publish(self):
        with TemporaryDirectory() as folder:
            root=Path(folder)
            with patch.object(studio,"STUDIO",root/"studio"),patch.object(studio,"RECORDINGS",root/"baked"),patch.object(catalog,"PUBLISHED",root/"published"):
                item=studio.post("create",{"lesson":"ai-2-2","title":"Measure a residual"})
                key=item["draft"]["id"]
                with self.assertRaises(ValueError):studio.post("bake",{"lesson":key})
                update={"lesson":key,"revision":item["revision"],"title":"Measure a residual",
                        "segments":[{"id":"new-2","new":True,"say":"Read the gap.","ink":{"board-new-2":"Gap"}}]}
                edited=studio.post("save",update)
                self.assertEqual(len(edited["draft"]["segments"]),2)
                with self.assertRaises(ValueError):studio.post("approve",update)
                approved=studio.post("approve",{"lesson":key,"revision":edited["revision"]})
                revision=approved["approved"]
                with self.assertRaises(ValueError):studio.post("publish",{"lesson":key,"revision":revision})
                self.assertIsNone(catalog.lesson(key))
                studio.store(key,{**approved,"job":"finished-before-server-restart"})
                path=root/"baked"/key/"revisions"/(revision+".json")
                atomic(path,json.dumps({"revision":"wrong","engine":"test"}).encode())
                with self.assertRaises(ValueError):studio.post("publish",{"lesson":key,"revision":revision})
                atomic(path,json.dumps({"revision":revision,"engine":"test"}).encode())
                self.assertTrue(studio.post("publish",{"lesson":key,"revision":revision})["published"])
                self.assertEqual(catalog.lesson(key)["title"],"Measure a residual")
                self.assertIn(key,{s["id"] for s in catalog.supplemental_lessons()})
                self.assertTrue(knowledge.retrieve("gap",lesson=key))
                knowledge.passages.cache_clear()
