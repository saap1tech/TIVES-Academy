import asyncio
import io
import json
import tarfile
import tempfile
import unittest
import wave
from pathlib import Path
from xml.etree import ElementTree as ET

from gateway.core import PerLearnerLimits, ThinkFilter, VoiceCache, cookie_token, sse_data, wav_is_valid
from tools.json2olx import COURSE_ROOT, course_files, load_lesson, write_archive


def wav_sample():
    stream = io.BytesIO()
    with wave.open(stream, "wb") as audio:
        audio.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        audio.writeframes(b"\0\0" * 480)
    return stream.getvalue()


class CourseArchiveTests(unittest.TestCase):
    def test_both_archives_resolve_all_studio_components_in_source_order(self):
        for folder in sorted(COURSE_ROOT.iterdir()):
            if not folder.is_dir():
                continue
            with self.subTest(course=folder.name), tempfile.TemporaryDirectory() as directory:
                source = json.loads((folder / "course.json").read_text())
                files = course_files(folder, "TIVES", "test-run")
                first = Path(directory) / "first.tar.gz"
                second = Path(directory) / "second.tar.gz"
                write_archive(first, files)
                write_archive(second, files)
                self.assertEqual(first.read_bytes(), second.read_bytes())
                with tarfile.open(first, "r:gz") as archive:
                    def read(name):
                        return archive.extractfile(f"course/{name}").read()

                    root = ET.fromstring(read("course.xml"))
                    self.assertEqual(root.attrib, {
                        "org": "TIVES", "course": folder.name, "url_name": "test-run",
                    })
                    course = ET.fromstring(read("course/test-run.xml"))
                    self.assertEqual(course.get("display_name"), source["title"])
                    sections = [chapter.get("url_name") for chapter in course]
                    self.assertEqual(sections, [module["id"] for module in source["modules"]])
                    for module in source["modules"]:
                        chapter = ET.fromstring(read(f"chapter/{module['id']}.xml"))
                        self.assertEqual(chapter.get("display_name"), module["title"])
                        sequence = ET.fromstring(read(f"sequential/{chapter[0].get('url_name')}.xml"))
                        self.assertEqual(
                            [unit.get("url_name") for unit in sequence],
                            [lesson["id"] for lesson in module["lessons"]],
                        )
                        for lesson in module["lessons"]:
                            unit = ET.fromstring(read(f"vertical/{lesson['id']}.xml"))
                            component = ET.fromstring(read(f"html/{unit[0].get('url_name')}.xml"))
                            html = read(f"html/{component.get('filename')}.html").decode()
                            self.assertNotIn("[#", html)
                            marker = "Lesson transcript" if "file" in lesson else "Lesson outline"
                            self.assertIn(marker, html)
                            if lesson["id"] == "sc-0-1":
                                self.assertIn("Put on gloves at the PPE hook", html)
                            if lesson["id"] == "sc-4-1":
                                self.assertIn("cvd-raman-01", html)

    def test_lesson_file_cannot_escape_course_lessons(self):
        folder = COURSE_ROOT / "intro-to-ai"
        with self.assertRaisesRegex(ValueError, "must be under"):
            load_lesson(folder, {"file": "../README.md"})


class GatewayCoreTests(unittest.TestCase):
    def test_split_cookie_requires_both_fragments_with_jwt_shape(self):
        cookies = {"header": "original.payload", "signature": "valid_sig"}
        self.assertEqual(cookie_token(cookies, "header", "signature"), "original.payload.valid_sig")
        self.assertIsNone(cookie_token(cookies, "header", "missing"))
        self.assertIsNone(cookie_token({**cookies, "signature": "one.two"}, "header", "signature"))

    def test_think_filter_handles_every_two_part_chunk_boundary(self):
        sample = "Before <THINK>Reasoning</THINK>after <think>more</think>!"
        for split in range(len(sample) + 1):
            filter_ = ThinkFilter()
            visible = filter_.feed(sample[:split]) + filter_.feed(sample[split:]) + filter_.finish()
            self.assertEqual(visible, "Before after !")
        filter_ = ThinkFilter()
        self.assertEqual("".join(filter_.feed(letter) for letter in "Hi<think>hidden") + filter_.finish(), "Hi")

    def test_wav_validation_and_cache_key(self):
        sample = wav_sample()
        self.assertTrue(wav_is_valid(sample))
        self.assertFalse(wav_is_valid(sample[:-8]))
        self.assertFalse(wav_is_valid(b"HTTP error page"))
        with tempfile.TemporaryDirectory() as directory:
            cache = VoiceCache(directory, "model-1")
            path = cache.path("Reply", "voice", 1.0)
            self.assertIsNone(cache.read(path))
            cache.store(path, sample)
            self.assertEqual(cache.read(path), sample)
            self.assertNotEqual(path, cache.path("Reply", "voice", 1.2))
            self.assertNotEqual(path, VoiceCache(directory, "model-2").path("Reply", "voice", 1.0))

    def test_per_learner_limits_reset_and_keep_services_separate(self):
        now = 0
        limits = PerLearnerLimits(clock=lambda: now)
        self.assertTrue(limits.allowed("a", "chat", 1))
        self.assertFalse(limits.allowed("a", "chat", 1))
        self.assertTrue(limits.allowed("b", "chat", 1))
        self.assertTrue(limits.allowed("a", "voice", 1))
        now = 60
        self.assertTrue(limits.allowed("a", "chat", 1))
        self.assertTrue(limits.start_speech("a"))
        self.assertTrue(limits.start_speech("a"))
        self.assertFalse(limits.start_speech("a"))
        self.assertTrue(limits.start_speech("b"))
        limits.finish_speech("a")
        self.assertTrue(limits.start_speech("a"))


class SSEReaderTests(unittest.IsolatedAsyncioTestCase):
    async def test_sse_supports_comments_and_multiline_data(self):
        async def lines():
            for line in [":ping", "id: 1", "data: first", "data: second", "", "data:[DONE]"]:
                await asyncio.sleep(0)
                yield line

        self.assertEqual([record async for record in sse_data(lines())], ["first\nsecond", "[DONE]"])


if __name__ == "__main__":
    unittest.main()
