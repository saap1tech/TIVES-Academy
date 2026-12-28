"""Loopback Studio file drafts with explicit editorial approval and cancellable polling."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from email.parser import BytesParser
from email.policy import default as email_policy
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from threading import RLock
import time
from uuid import uuid4

from . import catalog
from . import pdf_rag
from .catalog import ROOT, authored, lesson, public_lesson
from .events import totals
from .tutor import draft
from tools.bake import PUBLISHED as RECORDINGS, atomic, bake, revision as fingerprint

STUDIO=ROOT/"dist"/"studio"
IMPORTS=ROOT/"dist"/"pdf-imports"
PDF_DRAFTS=ROOT/"dist"/"pdf-drafts"
KEY=re.compile(r"[a-zA-Z0-9_-]{1,100}")
MARKERS=re.compile(r"\[#[-\w]+\]")
QUEUE=ThreadPoolExecutor(max_workers=1)
IMPORT_QUEUE=ThreadPoolExecutor(max_workers=2)
LOCK=RLock()
WORK={}
IMPORT_WORK={}
PIPELINE_STATE={}
PIPELINE_CANCEL=set()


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
        if not isinstance(updates,list) or not 1<=len(updates)<=30 or any(not isinstance(row,dict)
                or not isinstance(row.get("id"),str) for row in updates):
            raise ValueError("Keep at least one lesson segment and provide its editor fields.")
        segment_ids=[row["id"] for row in updates]
        if len(set(segment_ids))!=len(segment_ids):raise ValueError("Segment IDs must be unique.")
        original_by_id={scene["id"]:scene for scene in item["draft"]["segments"]}
        title=data.get("title")
        script={**item["draft"],"title":title,"segments":[]}
        for row in updates:
            segment_id=row["id"]
            original=original_by_id.get(segment_id)
            speech=row.get("say")
            if not isinstance(speech,str):raise ValueError("Each segment needs narration text.")
            if original:
                if MARKERS.findall(speech)!=MARKERS.findall(original["say"]):
                    raise ValueError("Keep each existing narration marker in place.")
                board=deepcopy(original["board"])
                captions=row.get("ink",{})
                if not isinstance(captions,dict):raise ValueError("Invalid board edits.")
                for operation in board:
                    if operation["op"]=="write" and operation["id"] in captions:
                        operation["text"]=captions[operation["id"]]
                script["segments"].append({**original,"say":speech.strip(),"board":board})
            else:
                if not KEY.fullmatch(segment_id) or not row.get("new"):
                    raise ValueError("Unknown lesson segment.")
                ink=row.get("ink",{})
                text=ink.get("board-"+segment_id) if isinstance(ink,dict) else None
                if not isinstance(text,str) or not text.strip():raise ValueError("Add a short label for the new segment.")
                board=[{"op":"erase","target":"all"},{"op":"write","id":"board-"+segment_id,
                       "text":text.strip(),"x":120,"y":180,"size":54}]
                script["segments"].append({"id":segment_id,"say":speech.strip(),"board":board})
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
    if path=="/api/academy/studio/datasets":
        handler.reply(200,{"datasets":sorted(pdf_rag.dataset_ids())})
        return True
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
    if path.startswith("/api/academy/studio/import/"):
        key=path.rsplit("/",1)[-1]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",key):
            handler.reply(400,{"error":"Invalid course ID."})
            return True
        path=IMPORTS/(key+".json")
        manifest=json.loads(path.read_bytes()) if path.is_file() else {"course":key,"items":[]}
        if manifest.get("dataset"):
            manifest={**manifest,"items":[{**row,"indexing_status":pdf_rag.indexing_status(
                manifest["dataset"],row.get("batch"))} for row in manifest.get("items",[])]}
        handler.reply(200,manifest)
        return True
    if path.startswith("/api/academy/studio/import-job/"):
        key=path.rsplit("/",1)[-1]
        job=IMPORT_WORK.get(key)
        if not job:handler.reply(200,{"status":"idle"})
        elif not job.done():handler.reply(200,{"status":"generating"})
        else:
            try:handler.reply(200,{"status":"ready","output":job.result()})
            except Exception as error:handler.reply(200,{"status":"failed","error":str(error)[:400]})
        return True
    if path.startswith("/api/academy/studio/pipeline-status/"):
        key=path.rsplit("/",1)[-1]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",key):
            handler.reply(400,{"error":"Invalid course ID."})
            return True
        with LOCK:
            snapshot=deepcopy(PIPELINE_STATE.get(key))
            active_others=[k for k,fut in IMPORT_WORK.items() if k!=key and not fut.done()]
        if snapshot:
            snapshot["activeOthers"]=active_others
            if snapshot.get("startedAt") and snapshot.get("stage") not in ("completed","failed","idle"):
                snapshot["elapsedSec"]=max(0,int(time.monotonic()-snapshot["startedAt"]))
        handler.reply(200,snapshot or {"course":key,"stage":"idle","progress":0,"files":[],"parts":[],"log":[],"activeOthers":active_others})
        return True
    if path == "/api/academy/studio/all-courses":
        handler.reply(200, {"courses": list_all_courses()})
        return True
    if path.startswith("/api/academy/studio/rag-health/"):
        key=path.rsplit("/",1)[-1]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",key):
            handler.reply(400,{"error":"Invalid course ID."})
            return True
        manifest_path=IMPORTS/(key+".json")
        if not manifest_path.is_file():
            handler.reply(404,{"error":"No import manifest found for this course."})
            return True
        manifest=json.loads(manifest_path.read_bytes())
        dataset=manifest.get("dataset")
        items=manifest.get("items",[])
        from . import knowledge, sadl_rag
        try:
            probe_query=" ".join(f"{r.get('chapter','')} {r.get('item','')}" for r in items[:4]) or key
            excerpts=pdf_rag.retrieve_pdf(dataset,probe_query,top_k=12)
            rows=knowledge.vectorize([e["text"] for e in excerpts])
            H=[r["embedding"] for r in rows]
            report=sadl_rag.audit_pool(H)
            handler.reply(200,{"course":key,"chunks_probed":len(excerpts),**report})
        except (OSError,ValueError,TypeError,KeyError) as error:
            handler.reply(200,{"course":key,"status":"unavailable","detail":str(error)[:220]})
        return True
    if path.startswith("/api/academy/studio/import-preview/"):
        key=path.rsplit("/",1)[-1]
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",key):
            handler.reply(400,{"error":"Invalid course ID."})
            return True
        folder=PDF_DRAFTS/key
        if not folder.is_dir():
            handler.reply(404,{"error":"Generate the course draft first."})
            return True
        outline=json.loads((folder/"course.json").read_bytes())
        lessons=[]
        for module in outline.get("modules",[]):
            for item in module.get("lessons",[]):
                script=json.loads((folder/item["file"]).resolve().read_bytes())
                lessons.append({"chapter":module["title"],"title":script["title"],
                                "segments":[{"say":beat.get("say",""),"sources":beat.get("sources",[]),
                                             "archetype":(beat.get("interactiveScene") or {}).get("archetype")}
                                            for beat in script.get("segments",[])],
                                "checks":[{"prompt":check.get("prompt",""),"options":check.get("options",[]),
                                            "answer":check.get("answer"),"feedback":check.get("feedback",[]),
                                            "source":check.get("source","")}
                                           for check in script.get("checks",[])]})
        handler.reply(200,{"title":outline.get("title",""),"modules":outline.get("modules",[]),"lessons":lessons})
        return True
    root="/api/academy/studio/draft/"
    if not path.startswith(root):return False
    try:handler.reply(200,status(working(path[len(root):])))
    except ValueError as error:handler.reply(404,{"error":str(error)})
    return True


def list_all_courses():
    """Return every built-in and generated/draft/imported course for the Studio Manage Courses panel."""
    rows = {}
    # 1. Built-in courses under courses/ (protected from deletion)
    for path in sorted((ROOT / "courses").glob("*/course.json")):
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        cid = meta.get("id") or path.parent.name
        lessons = sum(len(m.get("lessons", [])) for m in meta.get("modules", []))
        rows[cid] = {
            "id": cid,
            "title": meta.get("title") or cid,
            "status": meta.get("status") or "draft",
            "source": "built-in",
            "builtIn": True,
            "deletable": False,
            "lessons": lessons,
            "dataset": None,
            "openUrl": (
                "/rock.html" if cid == "neural-networks-from-farms"
                else "/ai-foundations.html" if cid == "ai-foundations-interactive"
                else f"/academy.html?course={cid}"
            ),
        }
    # 2. Published PDF courses under dist/pdf-courses/
    for path in sorted(catalog.PDF_COURSES.glob("*/course.json")):
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        cid = meta.get("id") or path.parent.name
        lessons = sum(len(m.get("lessons", [])) for m in meta.get("modules", []))
        rows[cid] = {
            "id": cid,
            "title": meta.get("title") or cid,
            "status": "published",
            "source": "generated",
            "builtIn": False,
            "deletable": True,
            "lessons": lessons,
            "dataset": meta.get("dataset"),
            "openUrl": f"/academy.html?course={cid}",
        }
    # 3. Drafts under dist/pdf-drafts/
    for path in sorted(PDF_DRAFTS.glob("*/course.json")):
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        cid = meta.get("id") or path.parent.name
        if cid in rows and rows[cid]["builtIn"]:
            continue
        if cid in rows:
            rows[cid]["hasDraft"] = True
            if not rows[cid].get("dataset"):
                rows[cid]["dataset"] = meta.get("dataset")
            continue
        lessons = sum(len(m.get("lessons", [])) for m in meta.get("modules", []))
        rows[cid] = {
            "id": cid,
            "title": meta.get("title") or cid,
            "status": "draft",
            "source": "generated",
            "builtIn": False,
            "deletable": True,
            "lessons": lessons,
            "dataset": meta.get("dataset"),
            "openUrl": None,
        }
    # 4. Import manifests under dist/pdf-imports/
    for path in sorted(IMPORTS.glob("*.json")):
        try:
            meta = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        cid = meta.get("course") or path.stem
        if cid in rows:
            if not rows[cid].get("dataset"):
                rows[cid]["dataset"] = meta.get("dataset")
            continue
        rows[cid] = {
            "id": cid,
            "title": meta.get("title") or cid,
            "status": "imported",
            "source": "import",
            "builtIn": False,
            "deletable": True,
            "lessons": len(meta.get("items", [])),
            "dataset": meta.get("dataset"),
            "openUrl": None,
        }
    return sorted(rows.values(), key=lambda r: (not r["builtIn"], r["title"].lower()))


def delete_course(course_id):
    """Safely delete a generated/draft/imported course. Built-in courses are protected."""
    import shutil
    if not isinstance(course_id, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}", course_id):
        raise ValueError("Invalid course ID.")
    if (ROOT / "courses" / course_id / "course.json").is_file():
        raise ValueError("Built-in courses cannot be deleted.")
    with LOCK:
        PIPELINE_CANCEL.add(course_id)
        removed = []
        lesson_ids = set()
        for folder in (catalog.PDF_COURSES / course_id, PDF_DRAFTS / course_id):
            cjson = folder / "course.json"
            if cjson.is_file():
                try:
                    meta = json.loads(cjson.read_text(encoding="utf-8"))
                    for mod in meta.get("modules", []):
                        for item in mod.get("lessons", []):
                            if item.get("id"):
                                lesson_ids.add(item["id"])
                except (OSError, ValueError):
                    pass
            if folder.exists():
                shutil.rmtree(folder)
                removed.append(str(folder.relative_to(ROOT)))
        manifest = IMPORTS / (course_id + ".json")
        if manifest.is_file():
            manifest.unlink()
            removed.append(str(manifest.relative_to(ROOT)))
        olx = ROOT / "dist" / "olx-pdf" / (course_id + ".tar.gz")
        if olx.is_file():
            olx.unlink()
            removed.append(str(olx.relative_to(ROOT)))
        for lid in lesson_ids:
            pub = catalog.PUBLISHED / (lid + ".json")
            if pub.is_file():
                pub.unlink()
        PIPELINE_STATE.pop(course_id, None)
        IMPORT_WORK.pop(course_id, None)
        catalog.courses.cache_clear()
        try:
            from .knowledge import passages
            passages.cache_clear()
        except Exception:
            pass
    if not removed:
        raise ValueError(f"Course '{course_id}' was not found.")
    return {"deleted": True, "course": course_id, "removed": removed}


def _pipeline_update(course, **updates):
    with LOCK:
        state = PIPELINE_STATE.setdefault(course, {"course": course, "log": []})
        log_line = updates.pop("log_line", None)
        state.update(updates)
        if log_line:
            state.setdefault("log", []).append(log_line)
            state["log"] = state["log"][-24:]
        return deepcopy(state)


def pipeline_start(handler):
    """One-click automated chapter pipeline: multi-file upload -> Dify index -> SADL audit -> animate -> publish."""
    size = int(handler.headers.get("Content-Length", "0"))
    content_type = handler.headers.get("Content-Type", "")
    if not 0 < size <= 85 * 1024 * 1024 or not content_type.lower().startswith("multipart/form-data;"):
        raise ValueError("Upload 1–20 files (max 85 MiB total) with course and chapter details.")
    raw = handler.rfile.read(size)
    msg = BytesParser(policy=email_policy).parsebytes(
        b"MIME-Version: 1.0\r\nContent-Type: " + content_type.encode() + b"\r\n\r\n" + raw)
    fields = {}
    files = []
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        payload = part.get_payload(decode=True) or b""
        if name == "file" and part.get_filename():
            files.append((part.get_filename(), payload))
        elif name == "meta":
            fields = json.loads(payload.decode("utf-8"))
    if not isinstance(fields, dict) or not files:
        raise ValueError("Add at least one PDF/TXT/MD/DOCX file and complete the course fields.")
    if len(files) > 20:
        raise ValueError("Upload at most 20 files per chapter run.")
    course = fields.get("course")
    if not isinstance(course, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}", course):
        raise ValueError("Use a course ID of 2–33 lowercase letters, digits, or hyphens.")
    title = pdf_rag.bounded_text(fields.get("title", course), "course", 150)
    chapter = pdf_rag.bounded_text(fields.get("chapter"), "chapter", 120)
    dataset = fields.get("dataset")
    if not isinstance(dataset, str) or dataset not in pdf_rag.dataset_ids():
        raise ValueError("Choose a Dify dataset from the configured allowlist.")
    raw_items = fields.get("items")
    auto_plan_curriculum = not (isinstance(raw_items, list) and any(isinstance(x, str) and x.strip() for x in raw_items))
    parts = [pdf_rag.bounded_text(item, "part", 120) for item in (raw_items or [])[:20] if isinstance(item, str) and item.strip()]
    auto_publish = fields.get("autoPublish", True) is not False

    existing = IMPORT_WORK.get(course)
    if existing and not existing.done():
        raise ValueError("A pipeline is already running for this course.")

    # Pre-validate file extensions & sizes before launching background job
    first_item_label = parts[0] if parts else chapter
    for fname, content in files:
        pdf_rag.safe_display_filename(chapter, first_item_label, fname)
        if not 0 < len(content) <= 20 * 1024 * 1024:
            raise ValueError(f"File '{fname}' must be between 1 byte and 20 MiB.")

    file_rows = [{"name": fname, "status": "queued", "batch": None, "error": ""} for fname, _ in files]
    initial = {
        "course": course, "title": title, "chapter": chapter, "dataset": dataset,
        "parts": parts, "autoPublish": auto_publish,
        "stage": "queued", "progress": 5, "startedAt": time.monotonic(), "elapsedSec": 0,
        "files": file_rows, "radar": None, "published": False, "error": None,
        "openEdxKey": f"course-v1:TIVES+{course}+pdf1",
        "archivePath": f"dist/olx-pdf/{course}.tar.gz",
        "log": [f"Queued '{title}' · '{chapter}' ({len(files)} file(s), {len(parts)} lesson part(s))."],
    }
    with LOCK:
        PIPELINE_CANCEL.discard(course)
        PIPELINE_STATE[course] = initial

    def _check_cancelled():
        with LOCK:
            if course in PIPELINE_CANCEL:
                raise ValueError("Cancelled by teacher.")

    def run_pipeline():
        IMPORTS.mkdir(parents=True, exist_ok=True)
        manifest_path = IMPORTS / (course + ".json")
        try:
            _check_cancelled()
            # Stages 1 & 2 combined SEQUENTIALLY (1 file at a time: upload -> wait index)
            # Prevents Dify PostgreSQL QueuePool exhaustion when uploading multiple large PDFs!
            completed_files = []
            for idx, (fname, content) in enumerate(files):
                _check_cancelled()
                last_err = ""
                succeeded = False
                for attempt in range(2):
                    try:
                        file_rows[idx]["status"] = "uploading"
                        _pipeline_update(
                            course, stage="uploading",
                            progress=10 + int(42 * idx / max(len(files), 1)),
                            files=deepcopy(file_rows),
                            log_line=f"File {idx + 1}/{len(files)}: uploading {fname} to Dify" + (" (retry)…" if attempt else "…"),
                        )
                        res = pdf_rag.upload_document(dataset, fname, content, chapter=chapter, item=first_item_label)
                        batch = res.get("batch")
                        source_name = res.get("name")
                        file_rows[idx]["batch"] = batch
                        file_rows[idx]["source"] = source_name
                        file_rows[idx]["status"] = "indexing"
                        _pipeline_update(
                            course, stage="indexing",
                            progress=10 + int(42 * (idx + 0.4) / max(len(files), 1)),
                            files=deepcopy(file_rows),
                            log_line=f"File {idx + 1}/{len(files)}: waiting for Dify to index {fname}…",
                        )
                        deadline = time.monotonic() + 240
                        while True:
                            st, err_msg = pdf_rag.indexing_detail(dataset, batch)
                            file_rows[idx]["status"] = st
                            if st == "completed":
                                file_rows[idx]["error"] = ""
                                completed_files.append((idx, batch, source_name))
                                succeeded = True
                                _pipeline_update(
                                    course, stage="indexing",
                                    progress=10 + int(42 * (idx + 1) / max(len(files), 1)),
                                    files=deepcopy(file_rows),
                                    log_line=f"File {idx + 1}/{len(files)} indexed: {fname}",
                                )
                                time.sleep(2.0)  # Let Dify release DB/gunicorn workers before next PDF
                                break
                            if st == "error":
                                last_err = err_msg or "Dify indexing failed."
                                file_rows[idx]["error"] = last_err
                                break
                            if time.monotonic() > deadline:
                                last_err = "Timed out waiting for Dify to index this file."
                                file_rows[idx]["error"] = last_err
                                break
                            time.sleep(2.0)
                        if succeeded:
                            break
                    except Exception as upload_exc:
                        last_err = str(upload_exc)[:240]
                        file_rows[idx]["status"] = "error"
                        file_rows[idx]["error"] = last_err
                        # Do NOT pile a duplicate upload onto a timed-out Dify worker (starves gunicorn/DB pool)
                        if "timed out" in last_err.lower():
                            break
                    if attempt == 0:
                        _pipeline_update(
                            course, files=deepcopy(file_rows),
                            log_line=f"Retrying {fname} in 4s after transient error: {last_err[:120]}",
                        )
                        time.sleep(4.0)
                if not succeeded:
                    file_rows[idx]["status"] = "skipped"
                    _pipeline_update(
                        course, files=deepcopy(file_rows),
                        log_line=f"Skipped {fname} after retry ({last_err[:120]}). Continuing with indexed files.",
                    )

            if not completed_files:
                raise ValueError(f"No files finished indexing in Dify. Last error: {file_rows[-1].get('error') or 'unknown'}")

            # Auto-extract a well-ordered multi-chapter curriculum across ALL uploaded files when teacher left parts blank!
            if auto_plan_curriculum:
                from . import choreographer
                _pipeline_update(course, stage="sadl_audit", progress=54,
                                 log_line="Extracting well-ordered chapters & lessons across all uploaded files…")
                planned_pairs = choreographer.plan_curriculum(
                    dataset, title, chapter_hint=chapter,
                    file_names=[fname for fname, _ in files],
                    max_lessons=min(8, max(3, len(completed_files) * 2)),
                )
            else:
                planned_pairs = [(chapter, part_name) for part_name in parts]

            manifest = {
                "course": course, "title": title, "dataset": dataset,
                "files": [{"name": r.get("source") or r["name"], "batch": r["batch"], "status": r["status"]} for r in file_rows],
                "items": [{"chapter": ch_name, "item": part_name,
                           "source": completed_files[i % len(completed_files)][2],
                           "batch": completed_files[i % len(completed_files)][1]}
                          for i, (ch_name, part_name) in enumerate(planned_pairs)],
            }
            atomic(manifest_path, json.dumps(manifest, ensure_ascii=False, indent=2).encode())

            _pipeline_update(course, stage="sadl_audit", progress=56,
                             parts=[p for _, p in planned_pairs],
                             log_line=f"{len(completed_files)}/{len(files)} file(s) indexed · Planned {len(planned_pairs)} ordered lesson(s).")

            # Stage 3: SADL-RAG Collapse Radar audit
            radar = {"status": "ready", "chunks_probed": 0}
            try:
                from . import knowledge, sadl_rag
                excerpts = pdf_rag.retrieve_pdf(dataset, f"{chapter} {' '.join(parts[:3])}", top_k=12)
                radar["chunks_probed"] = len(excerpts)
                if os.environ.get("TIVES_EMBEDDING_URL"):
                    rows = knowledge.vectorize([e["text"] for e in excerpts])
                    radar.update(sadl_rag.audit_pool([r["embedding"] for r in rows]))
            except (OSError, ValueError, TypeError, KeyError) as exc:
                radar["detail"] = str(exc)[:180]
            _pipeline_update(course, stage="generating", progress=62, radar=radar,
                             log_line=f"Verified {radar.get('chunks_probed', 0)} indexed chunks. Generating animated lessons & checkpoints…")

            # Stage 4: Generate animated draft (RockSceneSpec + BoardScript + Checkpoints)
            python_exe = str(Path(__import__("sys").executable))
            tool = str(ROOT / "tools" / "pdf-course.py")
            gen = subprocess.run(
                [python_exe, tool, "draft", "--replace", "--course", course, "--title", title, "--outline", str(manifest_path)],
                cwd=ROOT, capture_output=True, text=True, timeout=1800,
            )
            if gen.returncode:
                raise ValueError((gen.stderr or gen.stdout or "Course generation failed.")[-700:])

            _pipeline_update(course, stage="publishing" if auto_publish else "completed",
                             progress=82 if auto_publish else 100,
                             log_line=f"Generated animated draft for {len(parts)} lesson part(s).")

            # Stage 5: Auto-review, bake (with graceful fallback) & publish
            if auto_publish:
                rev = subprocess.run([python_exe, tool, "review", course], cwd=ROOT, capture_output=True, text=True, timeout=60)
                if rev.returncode:
                    raise ValueError((rev.stderr or "Course review failed.")[-700:])
                match = re.search(r"Approval digest: ([a-f0-9]{64})", rev.stdout)
                if not match:
                    raise ValueError("Could not extract approval digest for auto-publish.")
                pub = subprocess.run(
                    [python_exe, tool, "publish", course, "--run", "pdf1", "--approve", match.group(1), "--replace", "--allow-fallback"],
                    cwd=ROOT, capture_output=True, text=True, timeout=3600,
                )
                if pub.returncode:
                    raise ValueError((pub.stderr or pub.stdout or "Course publishing failed.")[-700:])
                catalog.courses.cache_clear()
                _pipeline_update(course, stage="completed", progress=100, published=True,
                                 log_line=f"Published and exported to dist/olx-pdf/{course}.tar.gz.")
            return deepcopy(PIPELINE_STATE[course])
        except Exception as exc:
            _pipeline_update(course, stage="failed", error=str(exc)[:500],
                             log_line=f"Pipeline stopped: {str(exc)[:220]}")
            raise

    IMPORT_WORK[course] = IMPORT_QUEUE.submit(run_pipeline)
    return deepcopy(initial)


def import_upload(handler):
    """Upload one teacher source to Dify and append it to the course's ordered manifest."""
    size=int(handler.headers.get("Content-Length","0"))
    content_type=handler.headers.get("Content-Type","")
    if not 0<size<=21*1024*1024 or not content_type.lower().startswith("multipart/form-data;"):
        raise ValueError("Choose one file under 20 MiB.")
    raw=handler.rfile.read(size)
    msg=BytesParser(policy=email_policy).parsebytes(
        b"MIME-Version: 1.0\r\nContent-Type: "+content_type.encode()+b"\r\n\r\n"+raw)
    fields={}; uploaded=None
    for part in msg.iter_parts():
        name=part.get_param("name",header="content-disposition")
        payload=part.get_payload(decode=True) or b""
        if name=="file" and part.get_filename():uploaded=(part.get_filename(),payload)
        elif name=="meta":fields=json.loads(payload.decode("utf-8"))
    if not isinstance(fields,dict) or not uploaded:
        raise ValueError("Choose a file and complete the course, chapter, and item fields.")
    course=fields.get("course")
    if not isinstance(course,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",course):
        raise ValueError("Use a course ID of 2–33 lowercase letters, digits, or hyphens.")
    chapter=pdf_rag.bounded_text(fields.get("chapter"),"chapter",120)
    item=pdf_rag.bounded_text(fields.get("item"),"item",120)
    title=pdf_rag.bounded_text(fields.get("title",course),"course",150)
    dataset=fields.get("dataset")
    IMPORTS.mkdir(parents=True,exist_ok=True)
    path=IMPORTS/(course+".json")
    manifest=json.loads(path.read_bytes()) if path.is_file() else {"course":course,"title":fields.get("title",course),"items":[]}
    if manifest.get("dataset") not in (None,dataset):
        raise ValueError("All items in one course must use the same Dify collection.")
    display_name=pdf_rag.safe_display_filename(chapter,item,uploaded[0])
    existing_items=[old for old in manifest.get("items",[]) if isinstance(old,dict)]
    duplicate=next((old for old in existing_items if old.get("chapter")==chapter and old.get("item")==item and old.get("source")==display_name),None)
    if duplicate:
        prev_status=pdf_rag.indexing_status(dataset,duplicate.get("batch"))
        if prev_status!="error":
            raise ValueError("This source is already saved in the course order.")
        manifest["items"]=[old for old in existing_items if old is not duplicate]
    result=pdf_rag.upload_document(dataset,uploaded[0],uploaded[1],chapter=chapter,item=item)
    manifest["dataset"]=dataset
    if not isinstance(manifest.get("items"),list):manifest["items"]=[]
    manifest["items"].append({"chapter":chapter,"item":item,"source":result["name"],"batch":result.get("batch"),
                              "documentId":result.get("document_id"),
                              "sha256":hashlib.sha256(uploaded[1]).hexdigest()})
    manifest["title"]=title
    atomic(path,json.dumps(manifest,ensure_ascii=False,indent=2).encode())
    return {**result,"manifest":manifest}


def post(operation,data):
    key=data.get("lesson")
    if operation=="pipeline-cancel":
        course=data.get("course")
        if not isinstance(course,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",course):
            raise ValueError("Invalid course ID.")
        with LOCK:
            PIPELINE_CANCEL.add(course)
            fut=IMPORT_WORK.get(course)
            if fut:fut.cancel()
            if course in PIPELINE_STATE:
                PIPELINE_STATE[course]["stage"]="failed"
                PIPELINE_STATE[course]["error"]="Cancelled. Ready to start again."
        return {"cancelled":True,"course":course}
    if operation=="import-remove":
        course=data.get("course")
        index=data.get("index")
        if not isinstance(course,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",course):
            raise ValueError("Invalid course ID.")
        path=IMPORTS/(course+".json")
        if not path.is_file():raise ValueError("Course manifest not found.")
        manifest=json.loads(path.read_bytes())
        items=manifest.get("items",[])
        if type(index) is not int or not 0<=index<len(items):
            raise ValueError("Select a valid item to remove.")
        items.pop(index)
        manifest["items"]=items
        atomic(path,json.dumps(manifest,ensure_ascii=False,indent=2).encode())
        return {"removed":True,"manifest":manifest}
    if operation=="import-generate":
        course=data.get("course")
        if not isinstance(course,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",course):
            raise ValueError("Invalid course ID.")
        path=IMPORTS/(course+".json")
        if not path.is_file():raise ValueError("Upload the ordered course items first.")
        manifest=json.loads(path.read_bytes())
        if not 1<=len(manifest.get("items",[]))<=20:raise ValueError("Add 1–20 course items before generating.")
        statuses=[pdf_rag.indexing_status(manifest.get("dataset"),row.get("batch"))
                  for row in manifest["items"]]
        if any(state!="completed" for state in statuses):
            raise ValueError("Wait for every Dify file to finish indexing, then retry course generation.")
        existing=IMPORT_WORK.get(course)
        if existing and not existing.done():raise ValueError("This course is already generating.")
        def generate():
            command=[str(Path(__import__("sys").executable)),str(ROOT/"tools"/"pdf-course.py"),"draft",
                     "--replace","--course",course,"--title",manifest["title"],"--outline",str(path)]
            result=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=1800)
            if result.returncode:raise ValueError((result.stderr or result.stdout or "Course generation failed.")[-700:])
            return result.stdout[-2500:]
        IMPORT_WORK[course]=IMPORT_QUEUE.submit(generate)
        return {"status":"generating","course":course}
    if operation=="import-publish":
        course=data.get("course")
        if not isinstance(course,str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,32}",course):
            raise ValueError("Invalid course ID.")
        if data.get("teacherApproved") is not True:raise ValueError("Review the generated narration and checkpoints before publishing.")
        if not (PDF_DRAFTS/course/"course.json").is_file():raise ValueError("Generate and review the course draft first.")
        existing=IMPORT_WORK.get(course)
        if existing and not existing.done():raise ValueError("Course generation is still running.")
        def publish_reviewed():
            tool=str(ROOT/"tools"/"pdf-course.py")
            python=str(Path(__import__("sys").executable))
            reviewed=subprocess.run([python,tool,"review",course],cwd=ROOT,capture_output=True,text=True,timeout=60)
            if reviewed.returncode:raise ValueError((reviewed.stderr or "Course review failed.")[-700:])
            match=re.search(r"Approval digest: ([a-f0-9]{64})",reviewed.stdout)
            if not match:raise ValueError("Could not prepare the reviewed course revision.")
            result=subprocess.run([python,tool,"publish",course,"--run","pdf1","--approve",match.group(1)],
                                  cwd=ROOT,capture_output=True,text=True,timeout=3600)
            if result.returncode:raise ValueError((result.stderr or result.stdout or "Course publishing failed.")[-700:])
            catalog.courses.cache_clear()
            return result.stdout[-2500:]
        IMPORT_WORK[course]=IMPORT_QUEUE.submit(publish_reviewed)
        return {"status":"publishing","course":course}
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
    if operation=="delete-course":
        return delete_course(data.get("course"))
    if operation=="bake":
        return status(start_job(key,data.get("captions_only") is True))
    raise ValueError("Unknown Studio action.")

