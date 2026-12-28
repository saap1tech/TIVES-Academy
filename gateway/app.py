"""Authenticated AI gateway for Open edX learners."""
import asyncio
import contextlib
import json
from pathlib import Path
import re
from time import monotonic
from typing import Literal
from urllib.parse import urlsplit

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field, StringConstraints
from typing import Annotated

from .core import MAX_WAV_SIZE, PerLearnerLimits, ThinkFilter, VoiceCache, cookie_token, sse_data, sse_event, wav_is_valid
from .settings import Settings

ASSETS = Path(__file__).with_name("demo")
CACHE_HEADERS = {"Cache-Control": "private, no-store"}
DEMO_HEADERS = {
    **CACHE_HEADERS,
    "Content-Security-Policy": "default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
}
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1600)]


class Prompt(BaseModel):
    text: Text


class Speech(Prompt):
    speed: float = Field(default=1.0, ge=0.75, le=1.5)
    language: Literal["en", "ar"] = "en"
    voice: Annotated[str, StringConstraints(min_length=1, max_length=50, pattern=r"^[a-zA-Z0-9_-]+$")] | None = None


LessonId = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")]


class TeachingQuestion(BaseModel):
    lesson: LessonId
    segment: LessonId
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=900)]
    active_check: LessonId | None = None
    selection: Annotated[str, StringConstraints(max_length=180)] | None = None


class RockContext(BaseModel):
    courseId: LessonId
    lessonId: LessonId
    beatId: LessonId
    beatTitle: str | None = Field(default=None, max_length=160)
    recentTranscript: list[str] = Field(default_factory=list, max_length=12)
    sceneState: dict = Field(default_factory=dict, max_length=32)


class RockQuestion(RockContext):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=900)]
    history: list[dict] = Field(default_factory=list, max_length=12)


class RockReaction(RockContext):
    trigger: Literal["milestone", "struggle"]


class Narration(Prompt):
    voice: Literal["narrator"] = "narrator"


class UpstreamError(Exception):
    def __init__(self, reason):
        self.reason = reason


def failure(exc):
    if isinstance(exc, UpstreamError):
        return exc.reason
    if isinstance(exc, httpx.TimeoutException):
        return "timeout"
    if isinstance(exc, httpx.TransportError):
        return "offline"
    return "upstream_error"


async def chat_stream(client, settings, text):
    hidden = ThinkFilter()
    try:
        async with client.stream("POST", f"{settings.llm_url}/v1/chat/completions", json={
            "model": settings.llm_model,
            "messages": [
                {"role": "system", "content": "You are Fahim, the TIVES Academy teacher. Respond in one short sentence."},
                {"role": "user", "content": text},
            ],
            "stream": True,
            "max_tokens": 256,
            "chat_template_kwargs": {"enable_thinking": False},
        }) as response:
            response.raise_for_status()
            async for record in sse_data(response.aiter_lines()):
                if record == "[DONE]":
                    tail = hidden.finish()
                    if tail:
                        yield sse_event("delta", {"text": tail})
                    yield sse_event("done", {})
                    return
                payload = json.loads(record)
                if not isinstance(payload, dict) or payload.get("error"):
                    raise UpstreamError("upstream_error")
                for choice in payload.get("choices", []):
                    fragment = (choice.get("delta") or {}).get("content")
                    if isinstance(fragment, str) and fragment:
                        text = hidden.feed(fragment)
                        if text:
                            yield sse_event("delta", {"text": text})
            raise UpstreamError("incomplete_stream")
    except (UpstreamError, httpx.HTTPError, ValueError, AttributeError, TypeError) as exc:
        yield sse_event("error", {"error": failure(exc)})


async def speech_bytes(client, base, text, speed, voice):
    audio = bytearray()
    async with client.stream("POST", f"{base}/tts", json={
        "text": text, "speed": speed, "voice": voice,
    }) as response:
        response.raise_for_status()
        async for chunk in response.aiter_bytes():
            if len(audio) + len(chunk) > MAX_WAV_SIZE:
                raise UpstreamError("invalid_audio")
            audio.extend(chunk)
    if not wav_is_valid(audio):
        raise UpstreamError("invalid_audio")
    return bytes(audio)


async def until_disconnect(request, work):
    async def disconnected():
        while not await request.is_disconnected():
            await asyncio.sleep(0.15)

    operation = asyncio.create_task(work)
    watcher = asyncio.create_task(disconnected())
    try:
        await asyncio.wait((operation, watcher), return_when=asyncio.FIRST_COMPLETED)
        return await operation if operation.done() else None
    finally:
        watcher.cancel()
        operation.cancel()
        await asyncio.gather(watcher, operation, return_exceptions=True)


def create_app(settings=None, *, transport=None):
    config = settings or Settings.from_environment()
    limits = PerLearnerLimits()
    cache = VoiceCache(config.cache_dir, config.tts_revision)
    health_lock = asyncio.Lock()
    health_snapshot = None
    health_expiry = 0.0

    @contextlib.asynccontextmanager
    async def lifespan(app):
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(35, connect=4), transport=transport,
            follow_redirects=False, trust_env=False,
        ) as client:
            app.state.upstream = client
            yield

    app = FastAPI(
        title="TIVES Academy gateway", lifespan=lifespan,
        docs_url=None, redoc_url=None, openapi_url=None,
    )

    async def learner(request: Request):
        token = cookie_token(request.cookies, config.jwt_header_cookie, config.jwt_signature_cookie)
        if not token:
            raise HTTPException(401, "authentication_required")
        if request.method == "POST":
            if request.headers.get("origin") not in config.browser_origins:
                raise HTTPException(403, "origin_rejected")
            if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
                raise HTTPException(415, "json_required")
        headers = {"Authorization": f"JWT {token}"}
        if config.lms_public_origin:
            public = urlsplit(config.lms_public_origin)
            headers.update({"Host": public.netloc, "X-Forwarded-Proto": public.scheme})
        client = request.app.state.upstream
        try:
            auth_request = client.build_request(
                "GET", f"{config.lms_url}/api/user/v1/me", headers=headers, timeout=4,
            )
            auth_request.headers.pop("cookie", None)
            response = await client.send(auth_request)
            if response.status_code in (401, 403):
                raise HTTPException(401, "authentication_required")
            response.raise_for_status()
            username = response.json()["username"]
            if not isinstance(username, str) or not username:
                raise ValueError("Invalid LMS response")
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
            raise HTTPException(503, "lms_unavailable") from exc
        return username

    @app.get("/api/ai/status")
    async def status(request: Request, username: str = Depends(learner)):
        nonlocal health_snapshot, health_expiry
        if not limits.allowed(username, "status", 30):
            raise HTTPException(429, "rate_limit")
        client = request.app.state.upstream

        async def check(base, path, *, expect=None):
            if not base:
                return "unconfigured"
            try:
                result = await client.get(base + path, timeout=2)
                result.raise_for_status()
                if expect and not expect(result.json()):
                    return "unavailable"
                return "ready"
            except (httpx.HTTPError, ValueError, TypeError, AttributeError):
                return "unavailable"

        async with health_lock:
            if monotonic() >= health_expiry:
                services = await asyncio.gather(
                    check(config.llm_url, "/v1/models", expect=lambda r: any(
                        model.get("id") == config.llm_model for model in r.get("data", [])
                    )),
                    check(config.tts_url, "/health", expect=lambda r: r.get("status") == "ready"),
                    check(config.najm_url, "/health"),
                    check(config.tutor_url, "/health"),
                )
                health_snapshot = dict(zip(("llm", "tts", "board", "tutor"), services))
                health_expiry = monotonic() + 15
        return Response(json.dumps(health_snapshot), media_type="application/json", headers=CACHE_HEADERS)

    @app.post("/api/llm/chat")
    async def chat(request: Request, prompt: Prompt, username: str = Depends(learner)):
        if not config.llm_url:
            raise HTTPException(503, "llm_unconfigured")
        if not limits.allowed(username, "llm", 12):
            raise HTTPException(429, "rate_limit")
        return StreamingResponse(
            chat_stream(request.app.state.upstream, config, prompt.text),
            media_type="text/event-stream",
            headers={**CACHE_HEADERS, "X-Accel-Buffering": "no"},
        )

    @app.post("/api/tts/speak")
    async def speak(request: Request, speech: Speech, username: str = Depends(learner)):
        arabic=speech.language=="ar"
        base=config.arabic_tts_url if arabic else config.tts_url
        voice=config.arabic_tts_voice if arabic else speech.voice or config.tts_voice
        if not base:
            raise HTTPException(503, "tts_unconfigured")
        if not limits.allowed(username, "tts", 24):
            raise HTTPException(429, "rate_limit")
        speed = round(speech.speed, 2)
        path = cache.path(speech.text, speech.language+":"+voice, speed)
        try:
            cached = await asyncio.to_thread(cache.read, path)
        except OSError:
            cached = None
        if cached:
            return Response(cached, media_type="audio/wav", headers=CACHE_HEADERS)
        if not limits.start_speech(username):
            raise HTTPException(429, "speech_busy")
        try:
            audio = await until_disconnect(
                request, speech_bytes(request.app.state.upstream, base, speech.text, speed, voice),
            )
            if audio is None:
                return Response(status_code=499)
            with contextlib.suppress(OSError):
                await asyncio.to_thread(cache.store, path, audio)
            return Response(audio, media_type="audio/wav", headers=CACHE_HEADERS)
        except (UpstreamError, httpx.HTTPError) as exc:
            reason = failure(exc)
            raise HTTPException({"timeout": 504, "offline": 503}.get(reason, 502), reason) from exc
        finally:
            limits.finish_speech(username)

    @app.post("/api/tutor/teach")
    async def teach(request: Request, question: TeachingQuestion, username: str = Depends(learner)):
        if not config.tutor_url:
            raise HTTPException(503, "tutor_unconfigured")
        if not limits.allowed(username, "teach", 12):
            raise HTTPException(429, "rate_limit")
        client = request.app.state.upstream
        try:
            response = await until_disconnect(request, client.post(
                config.tutor_url + "/teach", json=question.model_dump(),
                # The tutor allows up to 60 seconds for Qwen, plus retrieval overhead.
                timeout=httpx.Timeout(80, connect=3),
            ))
            if response is None:
                return Response(status_code=499)
            if response.status_code == 400:
                raise HTTPException(400, "tutor_question_rejected")
            response.raise_for_status()
            data = response.json()
            answer, segment = data["answer"], data["segment"]
            if not (isinstance(answer, str) and 1 <= len(answer) <= 1600
                    and isinstance(segment, str) and 1 <= len(segment) <= 80):
                raise ValueError("Invalid tutor response")
        except (httpx.HTTPError, ValueError, TypeError, KeyError) as exc:
            reason = failure(exc)
            raise HTTPException(504 if reason == "timeout" else 503, reason) from exc
        return Response(json.dumps({"answer":answer,"segment":segment,"source":data.get("source"),
                        "say":data.get("say",[]),"board":data.get("board",[]),"cite":data.get("cite",[])},ensure_ascii=False),
                        media_type="application/json", headers=CACHE_HEADERS)

    async def rock_request(request, username, path, payload=None):
        limit = "status" if payload is None else "teach"
        if not limits.allowed(username, limit, 30 if payload is None else 12):
            raise HTTPException(429, "rate_limit")
        if not config.tutor_url:
            raise HTTPException(503, "tutor_unconfigured")
        client = request.app.state.upstream
        try:
            if payload is None:
                response = await client.get(config.tutor_url + path, timeout=15)
            else:
                response = await until_disconnect(request, client.post(
                    config.tutor_url + path, json=payload.model_dump(),
                    timeout=httpx.Timeout(8 if path == "/react" else 80, connect=3),
                ))
            if response is None:
                return Response(status_code=499)
            if response.status_code in (400, 404, 429):
                raise HTTPException(response.status_code, "tutor_request_rejected")
            response.raise_for_status()
            data = response.json()
            if not isinstance(data, dict):
                raise ValueError("Invalid tutor response")
        except (httpx.HTTPError, ValueError) as exc:
            reason = failure(exc)
            if payload is None:
                data = {"status": "degraded", "llm": False, "rag": False, "tts": False, "model": config.llm_model}
            else:
                raise HTTPException(504 if reason == "timeout" else 503, reason) from exc
        return Response(json.dumps(data, ensure_ascii=False), media_type="application/json", headers=CACHE_HEADERS)

    @app.get("/api/health")
    async def rock_health(request: Request, username: str = Depends(learner)):
        return await rock_request(request, username, "/rock-health")

    @app.post("/api/tutor/ask")
    async def rock_ask(request: Request, question: RockQuestion, username: str = Depends(learner)):
        return await rock_request(request, username, "/ask", question)

    @app.post("/api/tutor/react")
    async def rock_react(request: Request, reaction: RockReaction, username: str = Depends(learner)):
        return await rock_request(request, username, "/react", reaction)

    @app.post("/api/tts")
    async def rock_tts(request: Request, narration: Narration, username: str = Depends(learner)):
        return await speak(request, Speech(text=narration.text), username)

    @app.get("/api/academy/media/{path:path}")
    async def media(request: Request,path: str,username: str = Depends(learner)):
        if not config.classroom_url:raise HTTPException(404,"recording_unconfigured")
        asset=r"(?:/[a-zA-Z0-9_-]{1,100}/[a-zA-Z0-9_-]{1,100}\.(?:png|wav|mp4|svg))?"
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,100}"+asset,path):raise HTTPException(404,"recording_not_found")
        client=request.app.state.upstream
        headers={"Range":request.headers["range"]} if "range" in request.headers else {}
        target=client.build_request("GET",config.classroom_url+"/api/academy/media/"+path,headers=headers)
        target.headers.pop("cookie",None)
        try:
            upstream=await client.send(target,stream=True)
        except httpx.HTTPError as error:
            raise HTTPException(503,"recording_unavailable") from error
        if upstream.status_code not in (200,206,416):
            await upstream.aclose()
            raise HTTPException(404,"recording_not_found")
        allowed={"content-type","content-length","content-range","accept-ranges"}
        response_headers={k:v for k,v in upstream.headers.items() if k in allowed}
        async def stream():
            try:
                async for chunk in upstream.aiter_bytes():yield chunk
            finally:
                await upstream.aclose()
        return StreamingResponse(stream(),status_code=upstream.status_code,headers={**CACHE_HEADERS,**response_headers})

    @app.get("/api/ai/demo", include_in_schema=False)
    async def demo(username: str = Depends(learner)):
        return FileResponse(ASSETS / "index.html", headers=DEMO_HEADERS)

    @app.get("/api/ai/demo/{asset}", include_in_schema=False)
    async def demo_asset(asset: str):
        if asset not in ("demo.js", "demo.css", "brand.css"):
            raise HTTPException(404)
        return FileResponse(ASSETS / asset)

    return app


app = create_app()
