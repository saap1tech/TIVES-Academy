"""Loopback Studio file drafts with explicit editorial approval and cancellable polling."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import json
from pathlib import Path
import re
import subprocess
from threading import RLock
from uuid import uuid4

from . import catalog
from .catalog import ROOT, authored, lesson, public_lesson
from .events import totals
from .tutor import draft
from tools.bake import PUBLISHED as RECORDINGS, atomic, bake, revision as fingerprint

STUDIO=ROOT/"dist"/"studio"
KEY=re.compile(r"[a-zA-Z0-9_-]{1,100}")
MARKERS=re.compile(r"\[#[-\w]+\]")
QUEUE=ThreadPoolExecutor(max_workers=1)
LOCK=RLock()
WORK={}


def validate(content):
    if not isinstance(content,dict) or not isinstance(content.get("title"),str) or not 1<=len(content["title"].strip())<=150:
        raise ValueError("Give this lesson a title of up to 150 characters.")
    if not isinstance(content.get("id"),str) or not KEY.fullmatch(content["id"]):
        raise ValueError("Invalid lesson ID.")
    if not isinstance(content.get("segments"),list) or not 1<=len(content["segments"])<=30:
        raise ValueError("A draft needs 1–30 segments.")
    if len(json.dumps(content,ensure_ascii=False))>80_000:
        raise ValueError("Draft is too large.")
    for scene in content["segments"]:
        if (not isinstance(scene,dict) or not isinstance(scene.get("say"),str) or not 1<=len(scene["say"].strip())<=1400
                or not isinstance(scene.get("board"),list) or len(scene["board"])>30):
            raise ValueError("Each segment needs up to 1,400 narration characters and up to 30 board actions.")
    try:
        task=subprocess.run(["node",str(ROOT/"tools/render-board.mjs")],input=json.dumps(
            {"script":content,"timelineOnly":True}).encode(),capture_output=True,timeout=7)
    except subprocess.TimeoutExpired as error:
        raise ValueError("The draft could not be validated.") from error
    if task.returncode:
        message=task.stderr.decode(errors="replace")
        detail=next((row.split("Error: ",1)[-1] for row in message.splitlines() if row.startswith("Error: ")),None)
        raise ValueError(detail or "The draft could not be validated.")
    return json.loads(task.stdout)


def location(key):
    if not isinstance(key,str) or not KEY.fullmatch(key):
        raise ValueError("Choose a scripted lesson.")
    return STUDIO/(key+".json")


def working(key):
    path=location(key)
    if path.is_file():
        return json.loads(path.read_bytes())
    data=deepcopy(lesson(key))
    if not data:raise ValueError("Choose a scripted lesson.")
    return {"draft":{**data,"status":"draft"},"approved":None,"job":None}


def store(key,value):
    atomic(location(key),json.dumps(value,ensure_ascii=False).encode())
    return value


def create(source_key,title):
    source=authored(source_key)
    if not source:raise ValueError("Choose an existing lesson to place this draft after.")
    key="lesson-"+uuid4().hex[:12]
    script={"id":key,"source_lesson":source_key,"title":title,"status":"draft","language":source.get("language","en"),
            "objectives":[],"checks":[],"segments":[{"id":"new-1","say":"Introduce the example here.",
                "board":[{"op":"write","id":"board-new-1","text":"Example","x":120,"y":180,"size":54}]}]}
    if source.get("dir"):script["dir"]=source["dir"]
    validate(script)
    return store(key,{"draft":script,"approved":None,"job":None})


def change(key,data):
    with LOCK:
        item=working(key)
        if item.get("job") in WORK and not WORK[item["job"]].done():
            raise ValueError("Wait for the current bake to finish.")
        expected=data.get("revision")
        if expected!=fingerprint(item["draft"]):
            raise ValueError("This draft changed. Reload it before saving again.")
        updates=data.get("segments")
        if not isinstance(updates,list) or len(updates)>30 or any(not isinstance(row,dict)
                or not isinstance(row.get("id"),str) for row in updates):
            raise ValueError("Provide the segment editor fields.")
        changes={row["id"]:row for row in updates}
        script={**item["draft"],"title":data.get("title"),"segments":[]}
        for original in item["draft"]["segments"]:
            modified=changes.get(original["id"],{})
            speech=modified.get("say",original["say"])
            if not isinstance(speech,str) or MARKERS.findall(speech)!=MARKERS.findall(original["say"]):
                raise ValueError("Keep each existing narration marker in place.")
            board=deepcopy(original["board"])
            captions=modified.get("ink",{})
            if not isinstance(captions,dict):raise ValueError("Invalid board edits.")
            for operation in board:
                if operation["op"]=="write" and operation["id"] in captions:
                    operation["text"]=captions[operation["id"]]
            script["segments"].append({**original,"say":speech.strip(),"board":board})
        existing={scene["id"] for scene in script["segments"]}
        for segment_id,row in changes.items():
            if segment_id in existing:continue
            if not KEY.fullmatch(segment_id) or not row.get("new"):raise ValueError("Unknown segment.")
            text=row.get("ink",{}).get("board-"+segment_id) if isinstance(row.get("ink"),dict) else None
            if not isinstance(text,str) or not text.strip():raise ValueError("Add a short label for the new segment.")
            board=[{"op":"erase","target":"all"},{"op":"write","id":"board-"+segment_id,"text":text,"x":120,"y":180,"size":54}]
            script["segments"].append({"id":segment_id,"say":row.get("say"),"board":board})
        validate(script)
        return store(key,{"draft":script,"approved":None,"job":None})


def start_job(key,captions):
    with LOCK:
        item=working(key)
        script=item["draft"]
        revision=fingerprint(script)
        if item["approved"]!=revision:raise ValueError("Approve this exact draft before baking it.")
        if item["job"] and item["job"] in WORK and not WORK[item["job"]].done():
            return item
        if sum(not future.done() for future in WORK.values())>=4:raise ValueError("The bake queue is full.")
        validate(script)
        token=uuid4().hex
        WORK[token]=QUEUE.submit(bake,deepcopy(script),captions_only=captions)
        return store(key,{**item,"job":token})


def status(item):
    data={**item,"revision":fingerprint(item["draft"]),"render":None}
    key=item.get("job")
    if key:
        job=WORK.get(key)
        if job is None:
            artifact=completed(item)
            data["render"]={"status":"ready","engine":artifact["engine"]} if artifact else {"status":"interrupted"}
        elif not job.done():data["render"]={"status":"rendering" if job.running() else "queued"}
        elif job.exception():data["render"]={"status":"failed","error":str(job.exception())[:220]}
        else:data["render"]={"status":"ready","engine":job.result().get("engine","board")}
    return data


def completed(item):
    key=item.get("job")
    if not key:return None
    job=WORK.get(key)
    if job is not None:return job.result() if job.done() and not job.exception() else None
    script=item["draft"]
    revision=fingerprint(script)
    path=RECORDINGS/script["id"]/"revisions"/(revision+".json")
    try:
        artifact=json.loads(path.read_bytes())
        return artifact if artifact.get("revision")==revision and artifact.get("engine") else None
    except (OSError,ValueError):
        return None


def get(handler,path):
    if path=="/api/academy/studio/analytics":
        handler.reply(200,totals())
        return True
    if path=="/api/academy/studio/drafts":
        items=[]
        for file in sorted(STUDIO.glob("lesson-*.json")):
            script=working(file.stem)["draft"]
            items.append({"id":script["id"],"title":script["title"]})
        handler.reply(200,items)
        return True
    root="/api/academy/studio/draft/"
    if not path.startswith(root):return False
    try:handler.reply(200,status(working(path[len(root):])))
    except ValueError as error:handler.reply(404,{"error":str(error)})
    return True


def post(operation,data):
    key=data.get("lesson")
    if operation=="create":
        with LOCK:return status(create(key,data.get("title")))
    if operation=="preview":
        item=working(key)
        return public_lesson(item["draft"])
    if operation=="save":
        return status(change(key,data))
    if operation=="author":
        previous=working(key)["draft"]
        source=previous.get("source_lesson")
        result=draft(source or key,data.get("brief"))
        if source:result={**result,"id":key,"source_lesson":source,"title":previous["title"]}
        validate(result)
        with LOCK:
            return status(store(key,{"draft":result,"approved":None,"job":None}))
    if operation=="approve":
        with LOCK:
            item=working(key)
            revision=fingerprint(item["draft"])
            if revision!=data.get("revision"):raise ValueError("Reload the changed draft before approving.")
            validate(item["draft"])
            return status(store(key,{**item,"approved":revision}))
    if operation=="publish":
        with LOCK:
            item=working(key)
            revision=fingerprint(item["draft"])
            if item["approved"]!=revision or data.get("revision")!=revision:
                raise ValueError("Approve this revision before publishing.")
            artifact=completed(item)
            if not artifact:
                raise ValueError("Bake this revision before publishing.")
            if artifact.get("revision")!=revision:
                raise ValueError("The published recording must match the reviewed draft.")
            atomic(catalog.PUBLISHED/(key+".json"),json.dumps(item["draft"],ensure_ascii=False).encode())
            from .knowledge import passages
            passages.cache_clear()
            return {"published":True,"revision":revision}
    if operation=="bake":
        return status(start_job(key,data.get("captions_only") is True))
    raise ValueError("Unknown Studio action.")

