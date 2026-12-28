from functools import lru_cache
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
PUBLISHED = ROOT/"dist"/"published"
PDF_COURSES = ROOT/"dist"/"pdf-courses"
sys.path.insert(0, str(ROOT / "xblocks/tives-blocks"))
from tives_blocks.grading import answer, public_lesson as strip_private_lesson


def read_courses(paths):
    data = []
    for path in sorted(paths):
        outline = json.loads(path.read_text(encoding="utf-8"))
        for module in outline["modules"]:
            for lesson in module["lessons"]:
                if "file" in lesson:
                    file = (path.parent / lesson["file"]).resolve()
                    if not file.is_relative_to((path.parent / "lessons").resolve()):
                        raise ValueError("Course lesson file is outside its lesson directory.")
                    lesson["script"] = json.loads(file.read_text(encoding="utf-8"))
        data.append(outline)
    return data


@lru_cache(maxsize=1)
def courses():
    return [*read_courses((ROOT / "courses").glob("*/course.json")),
            *read_courses(PDF_COURSES.glob("*/course.json"))]


def browse():
    added={}
    for script in supplemental_lessons():
        added.setdefault(script["source_lesson"],[]).append({"id":script["id"], "title":script["title"],
            "minutes":max(1,len(script["segments"])), "available":True})
    return [
        {
            **{key: value for key, value in course.items() if key != "modules"},
            "modules": [
                {
                    **module,
                    "lessons": [
                        option
                        for item in module["lessons"]
                        for option in [summary(item),*added.get(item["id"],[])]
                    ],
                }
                for module in course["modules"]
            ],
        }
        for course in courses()
    ]


def summary(item):
    info={key:value for key,value in item.items() if key not in ("script","file")}
    if "script" in item:info["title"]=lesson(item["id"])["title"]
    return {**info,"available":"script" in item}


def authored(lesson_id):
    return next((
        item["script"] for course in courses() for module in course["modules"] for item in module["lessons"]
        if item["id"] == lesson_id and "script" in item
    ), None)


def lesson(lesson_id):
    if not isinstance(lesson_id,str) or not lesson_id.isascii() or not lesson_id.replace("-","").replace("_","").isalnum():
        return None
    source=authored(lesson_id)
    path=PUBLISHED/(lesson_id+".json")
    if path.is_file():
        data=json.loads(path.read_text(encoding="utf-8"))
        if data.get("id")==lesson_id and (source or authored(data.get("source_lesson"))):return data
    return source


def supplemental_lessons():
    for path in sorted(PUBLISHED.glob("lesson-*.json")):
        script=lesson(path.stem)
        if script and script.get("source_lesson"):yield script


def pdf_courses():
    """Public catalog uses published PDF courses only, scoped to configured datasets."""
    from .pdf_rag import dataset_ids
    allowed_datasets = dataset_ids()
    allowed_courses = {x.strip() for x in os.getenv("TIVES_RAG_COURSES", "").split(",") if x.strip()}
    # Course metadata alone cannot opt a bundled or Studio draft into the public catalog.
    result = []
    for course in read_courses(PDF_COURSES.glob("*/course.json")):
        if allowed_courses and course["id"] not in allowed_courses:
            continue
        modules = []
        for module in course["modules"]:
            rows = [row for row in module["lessons"] if row.get("script", {}).get("pdf_dataset") in allowed_datasets]
            if rows:
                modules.append({**module, "lessons": rows})
        if modules:
            result.append({**course, "modules": modules})
    return result


def pdf_lesson(lesson_id, course_id=None):
    for course in pdf_courses():
        if course_id is not None and course["id"] != course_id:
            continue
        for module in course["modules"]:
            for item in module["lessons"]:
                if item["id"] == lesson_id:
                    return {**item["script"], "courseId": course["id"]}
    return None


def pdf_browse():
    return [{**course, "modules": [{**module, "lessons": [
        {**{k: v for k, v in item.items() if k not in ("script", "file")}, "available": True}
        for item in module["lessons"]]} for module in course["modules"]]} for course in pdf_courses()]


def public_courses():
    """Return reviewed built-in courses and Dify-backed releases for learners."""
    authored_courses = [course for course in read_courses((ROOT / "courses").glob("*/course.json"))
                        if course.get("status") == "published"]
    return [*authored_courses, *pdf_courses()]


def public_browse():
    """Public catalog hides lesson scripts and draft outlines."""
    return [{**{key: value for key, value in course.items() if key != "modules"},
             "modules": [{**{key: value for key, value in module.items() if key != "lessons"},
                          "lessons": [{**{key: value for key, value in item.items()
                                        if key not in ("script", "file")},
                                      "available": "script" in item}
                                     for item in module["lessons"]]}
                         for module in course["modules"]]}
            for course in public_courses()]


def public_lesson_by_id(lesson_id):
    """Resolve only a learner-visible lesson and attach its owning course ID."""
    for course in public_courses():
        for module in course["modules"]:
            for item in module["lessons"]:
                if item["id"] == lesson_id and "script" in item:
                    return {**strip_private_lesson(item["script"]), "courseId": course["id"]}
    return None


def public_lesson(script):
    """Strip private authoring fields before returning a Studio preview."""
    return strip_private_lesson(script)
