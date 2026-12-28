"""HTTP handlers for the local Classroom and Campus."""
from http import HTTPStatus
import json
import os
import re
from uuid import uuid4
from urllib.parse import unquote

from academy import agents, catalog, events, media, rock, services, studio
from tives_blocks.grading import after_attempts
from academy.tutor import teach, grade_open


def get(handler, path):
    if media.get(handler,path) or studio.get(handler,path):return True
    if path == "/api/health":
        handler.reply(200, rock.health())
        return True
    if path == "/api/academy/studio/courses":
        handler.reply(200, catalog.browse())
        return True
    if path == "/api/academy/courses":
        handler.reply(200, catalog.public_browse())
        return True
    if path == "/api/academy/status":
        handler.reply(200, services.status())
        return True
    prefix = "/api/academy/lesson/"
    if path.startswith(prefix):
        script = catalog.public_lesson_by_id(unquote(path[len(prefix):]))
        if script is None:
            handler.reply(404, {"error": "Scripted lesson not found."})
        else:
            handler.reply(200, script)
        return True
    return False


def post(handler, path):
    try:
        origin=handler.headers.get("Origin")
        same_origin=origin == "http://" + handler.headers.get("Host","")
        rock_paths={"/api/tutor/ask","/api/tutor/react","/api/tts"}
        rock_origins={item.strip().rstrip("/") for item in os.getenv("TIVES_ROCK_CLIENT_ORIGINS","").split(",") if item.strip()}
        proxied_rock=path.split("?",1)[0] in rock_paths and origin in rock_origins
        if not (same_origin or proxied_rock):
            return handler.reply(403, {"error": "Unrecognised browser origin."})
        if path == "/api/academy/studio/import-upload":
            return handler.reply(200, studio.import_upload(handler))
        if path == "/api/academy/studio/pipeline-start":
            return handler.reply(200, studio.pipeline_start(handler))
        size = int(handler.headers.get("Content-Length", "0"))
        if not 0 < size <= 30000 or handler.headers.get_content_type() != "application/json":
            raise ValueError("Expected a JSON request.")
        data = json.loads(handler.rfile.read(size))
        if not isinstance(data, dict):
            raise ValueError("Expected a JSON object.")
        if path.startswith("/api/academy/studio/"):
            return handler.reply(200,studio.post(path.rsplit("/",1)[1],data))
        if path == "/api/tutor/ask":
            with rock.ask_slot():
                return handler.reply(200, rock.ask(data))
        if path == "/api/tutor/react":
            return handler.reply(200, rock.react(data))
        if path == "/api/tts":
            text = rock.bounded(data.get("text"), 1600)
            locale = rock.requested_locale(data)
            voice = data.get("voice", "narrator")
            if voice == "narrator":
                voice = None
            elif not isinstance(voice, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", voice):
                raise ValueError("Voice must be narrator or a valid voice ID.")
            return send_voice(handler, services.voice(text, language=locale, voice_name=voice))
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
        if path == "/api/academy/chat":
            return handler.reply(200,agents.chat_general(
                data.get("question",""), locale=data.get("locale","en"), history=data.get("history"),
            ))
        if path == "/api/academy/ask":
            if data.get("lesson"):
                return handler.reply(200,teach(data.get("lesson"),data.get("question"),data.get("segment"),
                                              data.get("active_check"),data.get("selection")))
            return handler.reply(200,agents.ask_course(
                data.get("question",""), course_id=data.get("course"), chapter=data.get("chapter"),
                dataset=data.get("dataset"), locale=data.get("locale","en"),
            ))
        if path == "/api/academy/quiz":
            return handler.reply(200,agents.generate_quiz(
                data.get("course"), chapter=data.get("chapter"), dataset=data.get("dataset"),
                count=data.get("count",4), locale=data.get("locale","en"),
            ))
        if path == "/api/academy/exam":
            return handler.reply(200,agents.generate_exam(
                data.get("course"), chapter=data.get("chapter"), dataset=data.get("dataset"),
                locale=data.get("locale","en"),
            ))
        if path == "/api/academy/exam/grade":
            return handler.reply(200,agents.grade_exam(
                data.get("exam"), data.get("submission",""),
                course_id=data.get("course"), dataset=data.get("dataset"), locale=data.get("locale","en"),
            ))
        if path == "/api/academy/voice":
            text = data.get("text")
            if not isinstance(text, str) or not 1 <= len(text.strip()) <= 1600:
                raise ValueError("Narration requires 1–1600 characters.")
            wave = services.voice(text.strip(), language=data.get("language","en"),voice_name=data.get("voice"))
            return send_voice(handler, wave)
        return handler.reply(404, {"error": "Unknown Academy operation."})
    except (BrokenPipeError, ConnectionResetError):
        return None
    except rock.Busy:
        return handler.reply(429, {"error": "Fahim is answering another question. Try again shortly."})
    except rock.MissingBeat as exc:
        return handler.reply(404, {"error": str(exc)})
    except ValueError as exc:
        return handler.reply(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
    except OSError:
        return handler.reply(HTTPStatus.SERVICE_UNAVAILABLE, {"error": "The local service is offline."})



def send_voice(handler, wave):
    handler.send_response(200)
    handler.send_header("Content-Type", "audio/wav")
    handler.send_header("Content-Length", str(len(wave)))
    handler.end_headers()
    handler.wfile.write(wave)
