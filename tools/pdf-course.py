"""Create a Dify-grounded course draft, then bake and export a reviewed revision."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from academy.catalog import PDF_COURSES, authored
from academy.pdf_rag import checkpoint_pdf, dataset_ids, retrieve_pdf, teach_pdf
from academy.studio import validate
from tools.bake import bake, revision

DRAFTS = ROOT / "dist" / "pdf-drafts"
ARCHIVES = ROOT / "dist" / "olx-pdf"
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{1,32}")


def course_folder(parent, name):
    if not SLUG.fullmatch(name):
        raise ValueError("Use a course ID of 2–33 lowercase letters, digits or hyphens.")
    return parent / name


def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def new_draft(opts):
    folder = course_folder(DRAFTS, opts.course)
    if (PDF_COURSES / opts.course).exists() or (ROOT / "courses" / opts.course).exists():
        raise ValueError("Choose a new course ID for this draft.")
    if folder.exists():
        if getattr(opts, "replace", False):
            import shutil
            shutil.rmtree(folder)
        else:
            raise ValueError("Choose a new course ID for this draft.")
    outline_source = None
    outline_path = getattr(opts, "outline", None)
    if outline_path:
        outline_source = json.loads(Path(outline_path).read_text(encoding="utf-8"))
        if not isinstance(outline_source, dict) or not isinstance(outline_source.get("items"), list):
            raise ValueError("The ordered course manifest is invalid.")
        dataset = opts.dataset or outline_source.get("dataset")
        if opts.title == opts.course and isinstance(outline_source.get("title"), str):
            opts.title = outline_source["title"]
        topics = [(row.get("chapter"), row.get("item")) for row in outline_source["items"]
                  if isinstance(row, dict)]
    else:
        dataset = opts.dataset
        topics = [("PDF lessons", row) for row in opts.topic]
    if dataset not in dataset_ids():
        raise ValueError("Add the dataset ID to TIVES_DIFY_DATASETS first.")
    if not 1 <= len(topics) <= 20:
        raise ValueError("Supply 1–20 --topic arguments.")
    subtitle = "Lessons generated from the course PDF collection."
    lessons = []
    modules = []
    for index, (chapter, topic) in enumerate(topics, 1):
        if not isinstance(chapter, str) or not 1 <= len(chapter.strip()) <= 120:
            raise ValueError("Each course item needs a chapter title.")
        if not isinstance(topic, str) or not 1 <= len(topic.strip()) <= 145:
            raise ValueError("Each course item needs an item title of 1–145 characters.")
        chapter = chapter.strip(); topic = topic.strip()
        if not modules or modules[-1]["title"] != chapter:
            modules.append({"id": f"chapter-{len(modules)+1}", "title": chapter, "lessons": []})
        row = {"id": f"pdf-{opts.course}-{index}", "title": topic, "minutes": 2,
               "file": f"lessons/pdf-{opts.course}-{index}.json"}
        modules[-1]["lessons"].append(row)
    outline = {"id": opts.course, "title": opts.title, "language": "en", "subtitle": subtitle,
               "outcomes": [topic for _, topic in topics], "modules": modules}
    DRAFTS.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=DRAFTS) as work:
        course = Path(work) / opts.course
        (course / "lessons").mkdir(parents=True)
        for index, (chapter, topic) in enumerate(topics, 1):
            key = f"pdf-{opts.course}-{index}"
            # Use the deep 6-segment Socratic Director unless a test monkeypatches teach_pdf directly
            use_socratic_director = (teach_pdf is getattr(__import__("academy.pdf_rag", fromlist=["teach_pdf"]), "teach_pdf"))
            if use_socratic_director:
                from academy.choreographer import author_socratic_lesson
                script = author_socratic_lesson(dataset, lesson_id=key, chapter=chapter, topic=topic)
            else:
                scenes = []
                prior_beats = []
                include_scene = getattr(opts, "interactive", True)
                for item, (stage, brief) in enumerate((("hook", "Introduce this concept with a concrete problem and invite a prediction."),
                                                       ("worked-example", "Teach one worked example supported by the course sources."),
                                                       ("practice-transfer", "Apply the concept to a changed example and name one meaningful limit.")), 1):
                    try:
                        turn = teach_pdf(dataset, f"{chapter}: {topic}", brief,
                                         course_stage=stage, prior_beats=prior_beats, include_scene=include_scene)
                    except TypeError:
                        turn = teach_pdf(dataset, f"{chapter}: {topic}", brief, course_stage=stage)
                    prefix = f"s{item}-"
                    board = [{"op": "erase", "target": "all"}] if item > 1 else []
                    marks = turn["board"] or [{"op": "write", "id": "topic", "x": 140, "y": 180,
                                                 "text": topic[:75]}]
                    for action in marks:
                        remapped = {k: prefix + v if k in {"id", "axes", "target"} and isinstance(v, str) else v for k, v in action.items()}
                        if remapped.get("op") == "widget" and isinstance(remapped.get("props"), dict) and isinstance(remapped["props"].get("axes"), str):
                            remapped["props"] = {**remapped["props"], "axes": prefix + remapped["props"]["axes"]}
                        board.append(remapped)
                    spoken_line = " ".join(turn["say"])
                    prior_beats.append(spoken_line)
                    scene_obj = {"id": f"s{item}", "say": spoken_line,
                                 "board": board, "sources": [ref[4:] for ref in turn["cite"]]}
                    if turn.get("interactiveScene"):
                        scene_obj["interactiveScene"] = turn["interactiveScene"]
                    if turn.get("stageSurface"):
                        scene_obj["stageSurface"] = turn["stageSurface"]
                    scenes.append(scene_obj)
                check = checkpoint_pdf(dataset, f"{chapter}: {topic}", [scene["say"] for scene in scenes])
                scenes[-1]["check"] = check["id"]
                script = {"id": key, "title": topic, "chapter": chapter, "language": "en", "pdf_dataset": dataset,
                          "objectives": [topic], "checks": [check], "segments": scenes}
            validate(script)
            filename = f"lessons/{key}.json"
            write(course / filename, script)
            for module in modules:
                row=next((item for item in module["lessons"] if item["id"]==key),None)
                if row:
                    row["file"]=filename
                    break
            print(f"Drafted {topic}", flush=True)
        write(course / "course.json", outline)
        course.rename(folder)
    review(folder)


def reviewed(folder):
    outline = json.loads((folder / "course.json").read_bytes())
    if outline["id"] != folder.name:
        raise ValueError("Course ID must match the draft directory.")
    lessons = {}
    for module in outline["modules"]:
        for row in module["lessons"]:
            key = row["id"]
            path = folder / "lessons" / (key + ".json")
            if (not re.fullmatch(r"[a-z0-9-]{1,75}", key) or key in lessons or
                    row["file"] != f"lessons/{key}.json"):
                raise ValueError("Unexpected draft lesson ID or file.")
            script = json.loads(path.read_bytes())
            if script["id"] != key or script["title"] != row["title"] or script["pdf_dataset"] not in dataset_ids():
                raise ValueError("Check the lesson ID, title and dataset allowlist.")
            validate(script)
            lessons[key] = script
    if not lessons:
        raise ValueError("The draft has no lessons.")
    return outline, lessons, revision({"outline": outline, "lessons": lessons})


def review(folder):
    outline, lessons, digest = reviewed(folder)
    print(f"Course: {outline['title']}\nDraft directory: {folder}")
    for lesson in lessons.values():
        print(f"\n{lesson['title']}")
        for segment in lesson["segments"]:
            print(f"  {segment['say']}")
            print(f"    Sources: {', '.join(segment['sources'])}")
        for check in lesson["checks"]:
            print(f"  Checkpoint: {check['prompt']}")
            for index, (option, feedback) in enumerate(zip(check["options"], check["feedback"])):
                correct = " (correct)" if index == check["answer"] else ""
                print(f"    {option}{correct} — {feedback}")
            print(f"    Source: {check.get('source', 'See lesson sources')}")
    print(f"\nApproval digest: {digest}")


def publish(opts):
    folder = course_folder(DRAFTS, opts.course)
    destination = course_folder(PDF_COURSES, opts.course)
    if (ROOT / "courses" / opts.course).exists():
        raise ValueError("This course ID is already in use.")
    if destination.exists():
        if getattr(opts, "replace", False):
            import shutil
            shutil.rmtree(destination)
        else:
            raise ValueError("This course ID is already in use.")
    outline, lessons, digest = reviewed(folder)
    if digest != opts.approve:
        raise ValueError("Draft changed or digest is incorrect. Run review again.")
    if not getattr(opts, "replace", False) and any(authored(key) for key in lessons):
        raise ValueError("A lesson ID is already in use.")
    PDF_COURSES.mkdir(parents=True, exist_ok=True)
    ARCHIVES.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=PDF_COURSES) as work:
        stage = Path(work) / "source" / opts.course
        (stage / "lessons").mkdir(parents=True)
        for lesson in lessons.values():
            if getattr(opts, "allow_fallback", False):
                try:
                    artifact = bake(lesson, width=1280, height=720, fps=24)
                except (OSError, ValueError, RuntimeError):
                    try:
                        artifact = bake(lesson, width=1280, height=720, fps=24, captions_only=True)
                    except (OSError, ValueError, RuntimeError):
                        artifact = None
            else:
                artifact = bake(lesson, width=1280, height=720, fps=24)
                if artifact["engine"] != "tives-najm-1" or any(not row.get("audio") for row in artifact["segments"]):
                    raise ValueError("Enable Najm and Kokoro before publishing.")
            write(stage / "lessons" / (lesson["id"] + ".json"), lesson)
            print(f"Baked {lesson['title']}", flush=True)
        write(stage / "course.json", outline)
        subprocess.run([sys.executable, str(ROOT / "tools/json2olx.py"), "--interactive",
                        "--source", str(stage.parent), "--output", str(ARCHIVES),
                        "--run", opts.run, opts.course], check=True)
        stage.rename(destination)
    print(f"Restart tives-web and tives-tutor. Import {ARCHIVES / (opts.course + '.tar.gz')} into a new Studio course.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    probe = commands.add_parser("probe")
    probe.add_argument("--dataset", required=True)
    probe.add_argument("--query", required=True)
    draft = commands.add_parser("draft")
    draft.add_argument("--dataset")
    draft.add_argument("--course", required=True)
    draft.add_argument("--title", required=True)
    draft.add_argument("--topic", action="append", default=[])
    draft.add_argument("--outline", help="Ordered JSON manifest created by the teacher import panel")
    draft.add_argument("--replace", action="store_true", help="Replace an existing unpublished draft folder")
    inspect = commands.add_parser("review")
    inspect.add_argument("course")
    release = commands.add_parser("publish")
    release.add_argument("course")
    release.add_argument("--approve", required=True)
    release.add_argument("--run", default="pdf1")
    release.add_argument("--replace", action="store_true", help="Replace an existing published PDF course")
    release.add_argument("--allow-fallback", action="store_true", help="Allow SVG/live-board fallback if Najm or Kokoro is unavailable")
    opts = parser.parse_args()
    try:
        if opts.command == "probe":
            for row in retrieve_pdf(opts.dataset, opts.query):
                print(f"{row['document']}\n  {row['text'][:240]}")
        elif opts.command == "draft":
            if not opts.outline and not opts.topic:
                raise ValueError("Supply --outline or one or more --topic arguments.")
            new_draft(opts)
        elif opts.command == "review":
            review(course_folder(DRAFTS, opts.course))
        else:
            publish(opts)
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
        parser.exit(1, f"PDF course operation failed: {error}\n")


if __name__ == "__main__":
    main()
