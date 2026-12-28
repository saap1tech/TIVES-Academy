"""Loopback BoardScript renderer using shared board geometry and FFmpeg."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
from shutil import which
import subprocess
from tempfile import TemporaryDirectory
from threading import Lock

ROOT = Path(__file__).resolve().parents[1]
STORE = ROOT / "dist" / "board"
HASH = re.compile(r"[a-f0-9]{64}")
ASSET = re.compile(r"[A-Za-z0-9_-]+\.(json|png|mp4|svg)")
NAJM_DLL = os.environ.get("TIVES_BOARD_NAJM_DLL")
DOTNET = os.environ.get("TIVES_DOTNET", "dotnet")
SVG_ENGINE = "tives-svg-3"
NAJM_ENGINE = "tives-najm-1"
VERSION = NAJM_ENGINE if NAJM_DLL else SVG_ENGINE
FONT_CANDIDATES = ("/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
                   "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
FONT = os.environ.get("TIVES_BOARD_FONT") or next((p for p in FONT_CANDIDATES if Path(p).is_file()),"")
FONT_KEY = sha256(Path(FONT).read_bytes()).hexdigest() if FONT else "system-default"


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def process(args, *, input=None, timeout=60):
    result = subprocess.run(args, input=input, capture_output=True, timeout=timeout)
    if result.returncode:
        raise ValueError(result.stderr.decode(errors="replace").strip()[:440] or f"{args[0]} failed")
    return result.stdout


def svg_to_png(svg, path):
    process(["magick",*(["-font",FONT] if FONT else []), "svg:-", "PNG24:" + str(path)], input=svg.encode(), timeout=25)


def engine_for(payload):
    script = payload.get("script")
    # The pinned Najm typesetter shapes in LTR. Preserve Arabic recordings.
    return SVG_ENGINE if isinstance(script, dict) and script.get("dir") == "rtl" else VERSION


def rasterize(frames, engine):
    if engine == NAJM_ENGINE:
        batch = b"\n".join(canonical({"Svg": svg, "Output": str(path.resolve())}) for svg, path in frames)
        process([DOTNET, NAJM_DLL, *([FONT] if FONT else [])], input=batch, timeout=300)
    else:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(lambda frame: svg_to_png(*frame), frames))


def render(payload, destination):
    engine = engine_for(payload)
    fps = payload.get("fps", 30)
    script = payload.get("script", {})
    if not isinstance(script,dict):raise ValueError("Provide a BoardScript object.")
    segments = script.get("segments", [])
    if not isinstance(segments, list) or not 1 <= len(segments) <= 30:
        raise ValueError("Provide 1–30 valid BoardScript segments.")
    dimensions = [payload.get("width", 1600), payload.get("height", 900)]
    if type(fps) is not int or not 6 <= fps <= 30 or any(type(d) is not int or d < 240 or d > 1600 or d%2 for d in dimensions):
        raise ValueError("Render dimensions must be even and between 240 and 1600, at 6–30 fps.")
    timeline = json.loads(process(["node", str(ROOT/"tools/render-board.mjs")],
        input=canonical({**payload,"timelineOnly":True}), timeout=20))
    if timeline["duration"] > 900:
        raise ValueError("The resolved timeline is over 15 minutes.")
    payload = {**payload,"timelineOnly":False}
    raw = process(["node",str(ROOT/"tools/render-board.mjs")],input=canonical(payload),timeout=120)
    output = []
    with TemporaryDirectory(prefix="stage-",dir=destination.parent) as work:
        staging=Path(work)
        for line in raw.splitlines():
            segment=json.loads(line)
            name=segment["id"]
            with TemporaryDirectory(prefix="frames-",dir=staging) as frame_dir:
                images=segment["images"]
                frames=Path(frame_dir)
                rasterize([(entry["svg"], frames / f'{entry["frame"]}.png') for entry in images], engine)
                entries=["ffconcat version 1.0"]
                for i,image in enumerate(images):
                    frame=image["frame"]
                    end=images[i+1]["frame"] if i+1<len(images) else segment["frames"]
                    entries.extend([f"file '{frame}.png'", f"option framerate {fps}",f"duration {(end-frame)/fps:.10f}"])
                entries.extend([f"file '{images[-1]['frame']}.png'",f"option framerate {fps}"])
                commands=frames/"input.ffconcat"
                commands.write_text("\n".join(entries)+"\n")
                process(["ffmpeg","-v","error","-f","concat","-safe","0","-i",str(commands),"-vf",f"fps={fps}",
                    "-frames:v",str(segment["frames"]),"-map_metadata","-1","-an","-c:v","libx264","-threads","1",
                    "-pix_fmt","yuv420p","-movflags","+faststart",str(staging/(name+".mp4"))],timeout=120)
            poster=segment["poster"]
            (staging/(name+".svg")).write_text(poster["svg"],encoding="utf-8")
            rasterize([(poster["svg"], staging/(name+".png"))], engine)
            output.append({"id":name,"video":name+".mp4","poster":name+".png","svg":name+".svg",
                           "start":segment["start"],"end":segment["end"],"elements":segment["elements"]})
        manifest={"engine":engine,"lesson":timeline["id"],"fps":fps,"segments":output,
                  "timings":payload.get("timings",{}),"duration":timeline["duration"]}
        (staging/"manifest.json").write_bytes(canonical(manifest))
        staging.replace(destination)
    return manifest


class Jobs:
    def __init__(self, folder=STORE):
        self.folder=Path(folder)
        self.folder.mkdir(parents=True,exist_ok=True)
        self.queue=ThreadPoolExecutor(max_workers=1)
        self.pending={}
        self.lock=Lock()
        self.najm_key = []
        if NAJM_DLL:
            # Invalidate Najm frames when the adapter or one of its managed dependencies changes.
            runtime_files = sorted(Path(NAJM_DLL).parent.glob("*.dll"))
            self.najm_key = [[(p.name, sha256(p.read_bytes()).hexdigest()) for p in runtime_files]]

    def submit(self,payload):
        engine = engine_for(payload)
        engine_key = self.najm_key if engine == NAJM_ENGINE else []
        revision=sha256(canonical([engine,FONT_KEY,*engine_key,payload])).hexdigest()
        with self.lock:
            path=self.folder/revision
            if (path/"manifest.json").is_file():return {"id":revision,"status":"ready","cached":True}
            job=self.pending.get(revision)
            if job is None or job.done():
                busy=sum(not f.done() for f in self.pending.values())
                if busy>=6:raise OverflowError("6 render jobs are already queued.")
                self.pending={k:v for k,v in self.pending.items() if not v.done()}
                self.pending[revision]=self.queue.submit(render,payload,path)
        return {"id":revision,"status":"queued","cached":False}

    def status(self,revision):
        path=self.folder/revision/"manifest.json"
        if path.is_file():return {"id":revision,"status":"ready","manifest":f"/media/{revision}/manifest.json"}
        job=self.pending.get(revision)
        if not job:return {"id":revision,"status":"missing"}
        if not job.done():return {"id":revision,"status":"running" if job.running() else "queued"}
        return {"id":revision,"status":"failed","error":str(job.exception())[:400]}


class BoardHandler(BaseHTTPRequestHandler):
    def allowed(self):
        return self.headers.get("Host") in (f"localhost:{self.server.server_port}",f"127.0.0.1:{self.server.server_port}")

    def reply(self,status,body,kind="application/json"):
        if isinstance(body,dict):body=canonical(body)
        self.send_response(status)
        self.send_header("Content-Type",kind)
        self.send_header("Content-Length",str(len(body)))
        self.send_header("X-Content-Type-Options","nosniff")
        self.end_headers()
        try:self.wfile.write(body)
        except (BrokenPipeError,ConnectionResetError):pass

    def do_GET(self):
        if not self.allowed():return self.reply(403,{"error":"Invalid board host."})
        if self.path=="/health":
            available=all(which(n) for n in ("node","ffmpeg",DOTNET if NAJM_DLL else "magick"))
            return self.reply(200 if available else 503,{"status":"ready" if available else "missing_tools",
                "engine":VERSION,"rtl_engine":SVG_ENGINE if which("magick") else None})
        path=self.path.strip("/").split("/")
        if len(path)==2 and path[0]=="jobs" and HASH.fullmatch(path[1]):
            return self.reply(200,self.server.jobs.status(path[1]))
        if len(path)==3 and path[0]=="media" and HASH.fullmatch(path[1]) and ASSET.fullmatch(path[2]):
            file=self.server.jobs.folder/path[1]/path[2]
            if file.is_file():
                return self.reply(200,file.read_bytes(),mimetypes.guess_type(file.name)[0] or "application/octet-stream")
        return self.reply(404,{"error":"Unknown board resource."})

    def do_POST(self):
        if not self.allowed() or self.headers.get("Origin"):return self.reply(403,{"error":"Use the loopback bake API."})
        if self.path!="/render":return self.reply(404,{"error":"Unknown board operation."})
        try:
            size=int(self.headers.get("Content-Length","0"))
            if not 0<size<=400_000:raise ValueError("Render request is empty or too large.")
            payload=json.loads(self.rfile.read(size))
            if not isinstance(payload,dict):raise ValueError("Provide a BoardScript object.")
            return self.reply(202,self.server.jobs.submit(payload))
        except ValueError as error:return self.reply(400,{"error":str(error)})
        except OverflowError as error:return self.reply(429,{"error":str(error)})


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=8010)
    parser.add_argument("--store",type=Path,default=STORE)
    args=parser.parse_args()
    if NAJM_DLL:
        try:
            with TemporaryDirectory(prefix="tives-najm-check-") as work:
                probe = Path(work)/"probe.png"
                rasterize([('<svg viewBox="0 0 64 36" width="64" height="36">'
                            '<text x="5" y="20" font-size="10">TIVES</text></svg>', probe)], NAJM_ENGINE)
                if not probe.is_file():
                    raise ValueError("Najm did not render the startup probe.")
        except (OSError, ValueError, subprocess.TimeoutExpired) as error:
            parser.exit(1, f"Cannot start the Najm renderer: {error}\n")
    server=ThreadingHTTPServer(("127.0.0.1",args.port),BoardHandler)
    server.jobs=Jobs(args.store)
    print(f"TIVES Board · http://localhost:{server.server_port} · {VERSION}",flush=True)
    server.serve_forever()


if __name__=="__main__":
    main()
