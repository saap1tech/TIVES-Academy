"""Build Studio-importable course archives from the TIVES draft course tree."""
import argparse
import gzip
import io
import json
import re
import tarfile
from pathlib import Path
from tempfile import NamedTemporaryFile
from xml.etree import ElementTree as ET

COURSE_ROOT = Path(__file__).resolve().parents[1] / "courses"
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]*")
MARKER = re.compile(r"\[#[-\w]+\]")
RELEASE_DATE = "2020-01-01T00:00:00Z"


def identifier(value):
    if not isinstance(value, str) or not ID.fullmatch(value):
        raise ValueError(f"Invalid identifier: {value!r}")
    return value


def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValueError(f"{path}: {exc}") from exc


def child(parent, tag, text, **attributes):
    element = ET.SubElement(parent, tag, attributes)
    element.text = text
    return element


def bullets(parent, values):
    if values:
        listing = ET.SubElement(parent, "ul")
        for value in values:
            child(listing, "li", value)


def lab_note(parent, lab):
    if not lab:
        return
    child(parent, "h3", "Virtual lab")
    if lab.get("goal"):
        child(parent, "p", lab["goal"])
    if lab.get("protocol"):
        child(parent, "p", f"Protocol: {lab['protocol']}")
    elif lab.get("station"):
        child(parent, "p", f"Station: {lab['station'].upper()}")
    bullets(parent, [step["goal"] for step in lab.get("tour", [])])


def lesson_page(summary, lesson):
    page = ET.Element("div")
    child(page, "h2", summary["title"])
    content = lesson or summary
    if content.get("objectives"):
        child(page, "h3", "Learning objectives")
        bullets(page, content["objectives"])

    if lesson is None:
        child(page, "p", "Lesson outline · draft")
        if summary.get("board"):
            child(page, "p", summary["board"])
    else:
        child(page, "p", "Lesson transcript · draft")
        checks = {check["id"]: check for check in lesson.get("checks", [])}
        for segment in lesson["segments"]:
            section = ET.SubElement(page, "section", id=identifier(segment["id"]))
            child(section, "p", MARKER.sub("", segment["say"]))
            if "check" in segment:
                check = checks[segment["check"]]
                child(section, "p", check["prompt"])
                bullets(section, check.get("options", []))
            lab_note(section, segment.get("lab"))

    lab_note(page, content.get("lab", summary.get("lab")))
    return page


def load_lesson(folder, summary):
    if "file" not in summary:
        return None
    lesson_file = (folder / summary["file"]).resolve()
    if not lesson_file.is_relative_to((folder / "lessons").resolve()):
        raise ValueError(f"Lesson file must be under {folder / 'lessons'}: {summary['file']}")
    lesson = read_json(lesson_file)
    if lesson["id"] != summary["id"] or lesson["title"] != summary["title"]:
        raise ValueError(f"Lesson ID or title disagrees with the outline: {lesson_file}")
    return lesson


def course_files(folder, org, run, *, language="en", interactive=False):
    """Return OLX members under the archive's course directory."""
    org, run = identifier(org), identifier(run)
    outline = read_json(folder / "course.json")
    course_id = identifier(outline["id"])
    if course_id != folder.name:
        raise ValueError(f"Course ID {course_id!r} disagrees with directory {folder}")
    files = {}

    def add(name, elem, method="xml"):
        if name in files:
            raise ValueError(f"Duplicate OLX member {name}")
        ET.indent(elem)
        files[name] = ET.tostring(elem, encoding="utf-8", method=method)

    add("course.xml", ET.Element("course", {"org": org, "course": course_id, "url_name": run}))
    course = ET.Element("course", {
        "display_name": outline["title"], "language": outline.get("language",language), "start": RELEASE_DATE,
    })
    if interactive:
        course.set("advanced_modules", json.dumps(["tives-board", "tives-lab", "tives-protocol"]))
    overview = ET.Element("div")
    child(overview, "h2", outline["title"])
    child(overview, "p", outline["subtitle"])
    child(overview, "h3", "Course outcomes")
    bullets(overview, outline["outcomes"])
    add("about/overview.html", overview, "html")

    for module in outline["modules"]:
        module_id = identifier(module["id"])
        ET.SubElement(course, "chapter", url_name=module_id)
        chapter = ET.Element("chapter", display_name=module["title"])
        ET.SubElement(chapter, "sequential", url_name=module_id)
        sequence = ET.Element("sequential", display_name="Lessons")
        for summary in module["lessons"]:
            lesson_id = identifier(summary["id"])
            ET.SubElement(sequence, "vertical", url_name=lesson_id)
            unit = ET.Element("vertical", display_name=summary["title"])
            script = load_lesson(folder, summary)
            if interactive and script:
                component = ET.SubElement(unit, "tives-board", url_name=lesson_id, display_name=summary["title"])
                child(component, "content", json.dumps(script, ensure_ascii=False))
                if not script.get("pdf_dataset") or script.get("checks"):
                    sequence.set("graded", "true")
                    sequence.set("format", "Homework")
            else:
                ET.SubElement(unit, "html", url_name=lesson_id)
                add(f"html/{lesson_id}.xml", ET.Element("html", filename=lesson_id))
                add(f"html/{lesson_id}.html", lesson_page(summary, script), "html")
            if interactive:
                lab = summary.get("lab") or (script or {}).get("lab")
                if not lab and script:
                    lab = next((segment["lab"] for segment in script["segments"] if "lab" in segment), None)
                if lab:
                    kind = "tives-protocol" if lab.get("protocol") else "tives-lab"
                    component = ET.SubElement(unit, kind, url_name=f"{lesson_id}-lab", display_name="Virtual lab")
                    child(component, "content", json.dumps({**lab, "lesson": lesson_id}, ensure_ascii=False))
                    if kind == "tives-protocol":
                        sequence.set("graded", "true")
                        sequence.set("format", "Homework")
            add(f"vertical/{lesson_id}.xml", unit)
        add(f"sequential/{module_id}.xml", sequence)
        add(f"chapter/{module_id}.xml", chapter)
    add(f"course/{run}.xml", course)
    files[f"policies/{run}/policy.json"] = b"{}\n"
    return files


def write_archive(path, files):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
        scratch = Path(temporary.name)
        try:
            with gzip.GzipFile(filename="", fileobj=temporary, mode="wb", mtime=0) as zipped:
                with tarfile.open(fileobj=zipped, mode="w") as archive:
                    for name, data in sorted(files.items()):
                        member = tarfile.TarInfo(f"course/{name}")
                        member.size = len(data)
                        archive.addfile(member, io.BytesIO(data))
            temporary.close()
            scratch.replace(path)
        finally:
            scratch.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("courses", nargs="*", help="Course IDs. Defaults to all draft courses.")
    parser.add_argument("--source", type=Path, default=COURSE_ROOT)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--org", default="TIVES")
    parser.add_argument("--run", default="draft")
    parser.add_argument("--interactive", action="store_true", help="Use the TIVES XBlocks for scripted lessons and lab assignments.")
    args = parser.parse_args()
    try:
        selected = args.courses or sorted(p.parent.name for p in args.source.glob("*/course.json"))
        if not selected:
            raise ValueError(f"No courses in {args.source}")
        archives = {
            course: course_files(args.source / identifier(course), args.org, args.run, interactive=args.interactive)
            for course in selected
        }
        for course, files in archives.items():
            path = args.output / f"{course}.tar.gz"
            write_archive(path, files)
            print(path)
    except (ValueError, OSError, KeyError, TypeError) as exc:
        parser.exit(1, f"Cannot export OLX: {exc}\n")


if __name__ == "__main__":
    main()
