"""Bake a lesson with Kokoro and the configured workstation board renderer."""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from time import monotonic, sleep
import wave

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from academy.catalog import lesson
from academy.services import fetch,voice

IDENTIFIER=re.compile(r"[a-zA-Z0-9_-]{1,100}")
ASSET=re.compile(r"[a-zA-Z0-9_-]{1,100}\.(wav|mp4|svg|png|json)")
MARKER=re.compile(r"\[#[-\w]+\]")
PUBLISHED=ROOT/"dist"/"baked"


def revision(script):
    return sha256(json.dumps(script,sort_keys=True,ensure_ascii=False).encode()).hexdigest()


def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    with NamedTemporaryFile(dir=path.parent,delete=False) as target:
        temp=Path(target.name)
        try:
            target.write(data)
            target.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def bake(script, *, captions_only=False, fps=30, width=1600, height=900, timeout=600, output=PUBLISHED):
    name=script["id"]
    if not IDENTIFIER.fullmatch(name):raise ValueError("Invalid lesson ID.")
    timings={}
    waves={}
    if not captions_only:
        for segment in script["segments"]:
            key=segment["id"]
            if not IDENTIFIER.fullmatch(key):raise ValueError("Invalid segment ID.")
            caption=" ".join(MARKER.sub("",segment["say"]).split())
            recording=voice(caption,language=script.get("language","en"),voice_name=script.get("voice"))
            with wave.open(io.BytesIO(recording),"rb") as audio:
                timings[key]={"duration":audio.getnframes()/audio.getframerate()}
            waves[key]=recording
    payload={"script":script,"timings":timings,"fps":fps,"width":width,"height":height}
    submission=json.loads(fetch("board","/render",payload,timeout=12))
    job=submission["id"]
    if not IDENTIFIER.fullmatch(job):raise ValueError("Invalid board job ID.")
    deadline=monotonic()+timeout
    while True:
        state=json.loads(fetch("board","/jobs/"+job,timeout=10))
        if state["status"]=="ready":break
        if state["status"] not in ("queued","running"):raise ValueError(state.get("error","The board renderer failed."))
        if monotonic()>=deadline:raise TimeoutError("The board renderer did not finish before the timeout.")
        sleep(.5)
    base="/media/"+job+"/"
    manifest=json.loads(fetch("board",base+"manifest.json",limit=4<<20,timeout=25))
    if manifest.get("lesson")!=name:raise ValueError("The manifest names a different lesson.")
    served={item["id"]:item for item in manifest["segments"]}
    if set(served)!={item["id"] for item in script["segments"]}:raise ValueError("The rendered segments do not match this lesson.")
    for key,segment in served.items():
        for kind in ("video","poster","svg"):
            filename=segment.get(kind)
            if not isinstance(filename,str) or not ASSET.fullmatch(filename):raise ValueError("Invalid board media filename.")
            result=fetch("board",base+filename,limit=80<<20,timeout=40)
            atomic(output/name/job/filename,result)
        if key in waves:
            sound=key+".wav"
            atomic(output/name/job/sound,waves[key])
            segment["audio"]=sound
    final={**manifest,"job":job,"revision":revision(script),"cached_render":submission.get("cached",False)}
    descriptor=json.dumps(final,ensure_ascii=False).encode()
    atomic(output/name/"revisions"/(final["revision"]+".json"),descriptor)
    atomic(output/name/"manifest.json",descriptor)
    return final


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lesson",help="Published lesson ID or path to a local BoardScript JSON.")
    parser.add_argument("--captions-only",action="store_true")
    parser.add_argument("--width",type=int,default=1600)
    parser.add_argument("--height",type=int,default=900)
    parser.add_argument("--fps",type=int,default=30)
    args=parser.parse_args()
    try:
        script=json.loads(Path(args.lesson).read_text()) if args.lesson.endswith(".json") else lesson(args.lesson)
        if not script:raise ValueError("No scripted lesson by that ID.")
        result=bake(script,captions_only=args.captions_only,fps=args.fps,width=args.width,height=args.height)
        print(result["lesson"],result["job"], "cached render" if result["cached_render"] else "rendered")
    except (OSError,ValueError,KeyError,TypeError) as error:parser.exit(1,f"Bake failed: {error}\n")


if __name__=="__main__":
    main()
