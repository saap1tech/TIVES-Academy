"""Transport-independent helpers for the TIVES gateway."""
import hashlib
import io
import json
import re
import wave
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import monotonic

JWT_PART = r"[A-Za-z0-9_-]+"
JWT_PAIR = re.compile(rf"{JWT_PART}\.{JWT_PART}")
JWT_SIGNATURE = re.compile(JWT_PART)
MAX_WAV_SIZE = 16 * 1024 * 1024


def cookie_token(cookies, header_name, signature_name):
    header = cookies.get(header_name, "")
    signature = cookies.get(signature_name, "")
    if len(header) + len(signature) > 8192:
        return None
    if JWT_PAIR.fullmatch(header) and JWT_SIGNATURE.fullmatch(signature):
        return f"{header}.{signature}"
    return None


class ThinkFilter:
    """Remove hidden reasoning even when the opening or closing tag is split."""
    def __init__(self):
        self.pending = ""
        self.hidden = False

    def feed(self, fragment):
        self.pending += fragment
        visible = []
        while self.pending:
            tag = "</think>" if self.hidden else "<think>"
            lower = self.pending.lower()
            position = lower.find(tag)
            if position >= 0:
                if not self.hidden:
                    visible.append(self.pending[:position])
                self.pending = self.pending[position + len(tag):]
                self.hidden = not self.hidden
                continue
            suffix_length = next((
                size for size in range(min(len(lower), len(tag) - 1), 0, -1)
                if lower.endswith(tag[:size])
            ), 0)
            boundary = len(self.pending) - suffix_length
            if not self.hidden:
                visible.append(self.pending[:boundary])
            self.pending = self.pending[boundary:]
            break
        return "".join(visible)

    def finish(self):
        tail = "" if self.hidden else self.pending
        self.pending = ""
        return tail


async def sse_data(lines):
    """Read the data fields of complete SSE records, including multiline records."""
    parts = []
    async for line in lines:
        if not line:
            if parts:
                yield "\n".join(parts)
                parts.clear()
            continue
        key, _, value = line.partition(":")
        if key == "data":
            parts.append(value.removeprefix(" "))
    if parts:
        yield "\n".join(parts)


def sse_event(name, value):
    body = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return f"event: {name}\ndata: {body}\n\n"


def wav_is_valid(data):
    if not data or len(data) > MAX_WAV_SIZE:
        return False
    try:
        with wave.open(io.BytesIO(data), "rb") as audio:
            frames = audio.getnframes()
            if frames <= 0 or audio.getframerate() <= 0:
                return False
            return len(audio.readframes(frames)) == frames * audio.getnchannels() * audio.getsampwidth()
    except (EOFError, wave.Error, ValueError):
        return False


class VoiceCache:
    def __init__(self, root, revision):
        self.root = Path(root)
        self.revision = revision

    def path(self, text, voice, speed):
        data = json.dumps([self.revision, text, voice, speed], ensure_ascii=False)
        return self.root / (hashlib.sha256(data.encode()).hexdigest() + ".wav")

    def read(self, path):
        if not path.is_file() or path.stat().st_size > MAX_WAV_SIZE:
            return None
        data = path.read_bytes()
        return data if wav_is_valid(data) else None

    def store(self, path, data):
        self.root.mkdir(mode=0o700, parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=self.root, delete=False) as output:
            temporary = Path(output.name)
            try:
                output.write(data)
                output.close()
                temporary.replace(path)
            finally:
                temporary.unlink(missing_ok=True)


class PerLearnerLimits:
    def __init__(self, *, clock=monotonic):
        self.clock = clock
        self.windows = {}
        self.speaking = {}
        self.last_prune = 0

    def allowed(self, learner, service, maximum_per_minute):
        now = self.clock()
        if now - self.last_prune >= 60:
            self.windows = {
                key: window for key, window in self.windows.items() if window[0] > now
            }
            self.last_prune = now
        key = (learner, service)
        expires, count = self.windows.get(key, (now + 60, 0))
        if now >= expires:
            expires, count = now + 60, 0
        if count >= maximum_per_minute:
            return False
        self.windows[key] = (expires, count + 1)
        return True

    def start_speech(self, learner):
        active = self.speaking.get(learner, 0)
        if active >= 2:
            return False
        self.speaking[learner] = active + 1
        return True

    def finish_speech(self, learner):
        if self.speaking[learner] == 1:
            del self.speaking[learner]
        else:
            self.speaking[learner] -= 1
