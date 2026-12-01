"""HTTP handlers for the local Classroom and Campus."""
from http import HTTPStatus
import json
from uuid import uuid4
from urllib.parse import unquote

from academy import catalog, events, media, services, studio
from tives_blocks.grading import after_attempts
from academy.tutor import teach, grade_open


def get(handler, path):
    if media.get(handler,path) or studio.get(handler,path):return True
    if path == "/api/academy/courses":
        handler.reply(200, catalog.browse())
        return True
    if path == "/api/academy/status":
        handler.reply(200, services.status())
        return True
    prefix = "/api/academy/lesson/"
    if path.startswith(prefix):
        script = catalog.lesson(unquote(path[len(prefix):]))
        if script is None:
            handler.reply(404, {"error": "Scripted lesson not found."})
        else:
            handler.reply(200, catalog.public_lesson(script))
        return True
    return False


def post(handler, path):
    try:
        if handler.headers.get("Origin") != "http://" + handler.headers["Host"]:
            return handler.reply(403, {"error": "Unrecognised browser origin."})
        size = int(handler.headers.get("Content-Length", "0"))
        if not 0 < size <= 30000 or handler.headers.get_content_type() != "application/json":
            raise ValueError("Expected a JSON request.")
        data = json.loads(handler.rfile.read(size))
        if not isinstance(data, dict):
            raise ValueError("Expected a JSON object.")
        if path.startswith("/api/academy/studio/"):
            return handler.reply(200,studio.post(path.rsplit("/",1)[1],data))
        owner=data.get("learner","local")
        if not isinstance(owner,str) or not events.VALID.fullmatch(owner):raise ValueError("Invalid preview learner.")
        if path == "/api/academy/event":
            if data.get("type")=="check_answered":raise ValueError("Check events come from the grader.")
            events.append(owner,data.get("type"),data.get("lesson"),data.get("concept"),data.get("event",uuid4().hex))
            return handler.reply(200,{"recorded":True})
        if path == "/api/academy/mastery":
            objectives=[]
            for item in events.mastery(owner):
                key,check=item["objective"].split("#",1)
                script=catalog.lesson(key)
                if not script:continue
                segment=next((segment["id"] for segment in script["segments"] if segment.get("check")==check),None)
                if segment:objectives.append({**item,"lesson":key,"segment":segment,"title":script["title"]})
            return handler.reply(200,{"objectives":objectives})
        if path == "/api/academy/show-answer":
            script=catalog.lesson(data.get("lesson"))
            if not script:raise ValueError("Scripted lesson not found.")
            value=after_attempts(script,data.get("check"),events.attempts(owner,script["id"],data.get("check")))
            return handler.reply(200,value)
        if path == "/api/academy/check":
            script = catalog.lesson(data.get("lesson"))
            if script is None:
                return handler.reply(404, {"error": "Scripted lesson not found."})
            key=data.get("check")
            value=catalog.answer(script,key,data.get("answer"))
            events.append(owner,"check_answered",script["id"],key,data.get("event",uuid4().hex),value["correct"])
            if value["correct"] is None:
                rubric=grade_open(script["id"],key,data.get("answer"))
                value.update(rubric)
            value["attempts"]=events.attempts(owner,script["id"],key)
            return handler.reply(200,value)
        if path == "/api/academy/ask":
            return handler.reply(200,teach(data.get("lesson"),data.get("question"),data.get("segment"),
                                          data.get("active_check"),data.get("selection")))
        if path == "/api/academy/voice":
            text = data.get("text")
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 1600:
                raise ValueError("Narration requires 1–1600 characters.")
            wave = services.voice(text.strip(), language=data.get("language","en"),voice_name=data.get("voice"))
            handler.send_response(200)
            handler.send_header("Content-Type", "audio/wav")
            handler.send_header("Content-Length", str(len(wave)))
            handler.end_headers()
            handler.wfile.write(wave)
            return None
        return handler.reply(404, {"error": "Unknown Academy operation."})
    except (BrokenPipeError, ConnectionResetError):
        return None
    except ValueError as exc:
        return handler.reply(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
    except OSError:
        return handler.reply(HTTPStatus.SERVICE_UNAVAILABLE, {"error": "The local service is offline."})
