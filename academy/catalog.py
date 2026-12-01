from functools import lru_cache
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
PUBLISHED = ROOT/"dist"/"published"
sys.path.insert(0, str(ROOT / "xblocks/tives-blocks"))
from tives_blocks.grading import answer, public_lesson


@lru_cache(maxsize=1)
def courses():
    data = []
    for path in sorted((ROOT / "courses").glob("*/course.json")):
        outline = json.loads(path.read_text(encoding="utf-8"))
        for module in outline["modules"]:
            for lesson in module["lessons"]:
                if "file" in lesson:
                    content = json.loads((path.parent / lesson["file"]).read_text(encoding="utf-8"))
                    lesson["script"] = content
        data.append(outline)
    return data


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
