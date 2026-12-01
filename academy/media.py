"""Serve published recordings and seekable board video to the local Classroom."""
import json
from hashlib import sha256
from .catalog import lesson
import mimetypes
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[1]/"dist"/"baked"
ID=re.compile(r"[A-Za-z0-9_-]{1,100}")
FILE=re.compile(r"[A-Za-z0-9_-]{1,100}\.(mp4|wav|png|svg)")
RANGE=re.compile(r"bytes=(\d*)-(\d*)")
PREFIX="/api/academy/media/"


def get(handler,path):
    if not path.startswith(PREFIX):return False
    entries=path[len(PREFIX):].split("/")
    if any(not ID.fullmatch(value) for value in entries[:-1]):
        handler.send_error(404)
        return True
    if len(entries)==1 and ID.fullmatch(entries[0]):
        folder=ROOT/entries[0]
        try:
            script=lesson(entries[0])
            if not script:raise ValueError
            expected=sha256(json.dumps(script,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
            revision=folder/"revisions"/(expected+".json")
            manifest=json.loads((revision if revision.is_file() else folder/"manifest.json").read_bytes())
            if manifest.get("revision")!=expected:raise ValueError
            job=manifest["job"]
            if not ID.fullmatch(job):raise ValueError
            for item in manifest["segments"]:
                for name in ("video","poster","audio","svg"):
                    if item.get(name):
                        item[name]=PREFIX+entries[0]+"/"+job+"/"+item[name]
            handler.reply(200,manifest)
        except (OSError,ValueError,KeyError,TypeError):
            handler.reply(404,{"error":"This lesson has no recording."})
        return True
    if len(entries)==3 and FILE.fullmatch(entries[-1]):
        with_range(handler,ROOT.joinpath(*entries))
        return True
    handler.send_error(404)
    return True


def with_range(handler,path):
    try:
        file=path.open("rb")
    except OSError:
        handler.send_error(404)
        return
    with file:
        size=file.seek(0,2)
        start,end=0,size-1
        header=handler.headers.get("Range")
        status=200
        if header:
            match=RANGE.fullmatch(header) if len(header)<80 else None
            if not match or match.group(1)==match.group(2)=="":
                start=size
            elif match.group(1):
                start=int(match.group(1))
                if match.group(2):
                    end=min(end,int(match.group(2)))
            else:
                start=max(0,size-int(match.group(2)))
            if start>end:
                handler.send_response(416)
                handler.send_header("Content-Range",f"bytes */{size}")
                handler.send_header("Content-Length","0")
                handler.end_headers()
                return
            status=206
        handler.send_response(status)
        handler.send_header("Content-Type",mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        handler.send_header("Accept-Ranges","bytes")
        handler.send_header("Content-Length",str(end+1-start))
        if status==206:handler.send_header("Content-Range",f"bytes {start}-{end}/{size}")
        handler.end_headers()
        file.seek(start)
        try:
            remaining=end+1-start
            while remaining:
                chunk=file.read(min(remaining,65536))
                if not chunk:break
                handler.wfile.write(chunk)
                remaining-=len(chunk)
        except (BrokenPipeError,ConnectionResetError):
            pass
