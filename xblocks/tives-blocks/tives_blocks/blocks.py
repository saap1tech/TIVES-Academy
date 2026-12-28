"""Open edX state and grading for the Classroom and lab."""
from hashlib import sha256
from html import escape
from importlib.resources import files
import json
import os
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from lxml import etree
from web_fragments.fragment import Fragment
from xblock.core import XBlock
from xblock.exceptions import JsonHandlerError
from xblock.fields import Dict, Scope, String

from .grading import GRADED, answer, after_attempts, number, position, public_lesson

ASSETS = files("tives_blocks").joinpath("public")


def setting(name, default):
    try:
        from django.conf import settings
    except ImportError:
        return os.getenv(name, default)
    configured = getattr(settings, name, "") if settings.configured else ""
    return configured or os.getenv(name, default)


class ContentBlock(XBlock):
    configuration = Dict(default={}, scope=Scope.content)
    display_name = String(default="TIVES Academy", scope=Scope.settings)

    @classmethod
    def parse_xml(cls, node, runtime, keys, id_generator):
        block = runtime.construct_xblock_from_class(cls, keys)
        block.display_name = node.get("display_name", cls.display_name.default)
        block.configuration = json.loads(node.findtext("content", "{}"))
        return block

    def add_xml_to_node(self, node):
        node.tag = self.scope_ids.block_type
        node.set("display_name", self.display_name)
        etree.SubElement(node, "content").text = json.dumps(self.configuration, ensure_ascii=False)

    def fragment(self, html, javascript, initializer, options):
        fragment = Fragment(html)
        fragment.add_javascript(ASSETS.joinpath(javascript).read_text(encoding="utf-8"))
        fragment.initialize_js(initializer, options)
        return fragment


@XBlock.needs("user")
class TivesBoard(ContentBlock):
    progress = Dict(default={}, scope=Scope.user_state)
    saved_answers = Dict(default={}, scope=Scope.user_state)
    icon_class = "problem"
    has_score = True

    def student_view(self, context=None):
        if not self.configuration.get("segments"):
            return Fragment("<p>There is no scripted lesson in this unit.</p>")
        fragment = self.fragment('<div data-tives-board></div>', "block.js", "TivesBoardBlock", {
            "lesson": public_lesson(self.configuration),
            "courseId": getattr(getattr(self.scope_ids.usage_id, "course_key", None), "course", ""),
            "revision": sha256(json.dumps(self.configuration, sort_keys=True, ensure_ascii=False).encode()).hexdigest(),
            "module": self.runtime.local_resource_url(self, "public/classroom.js"),
            "teacher": self.runtime.local_resource_url(self, "public/teacher.js"),
            "model": self.runtime.local_resource_url(self, "public/guide.glb"),
            "image": self.runtime.local_resource_url(self, "public/guide.webp"),
            "progress": {
                **self.progress,
                "passed": [key for key, value in self.saved_answers.items() if value.get("correct")],
            },
        })
        fragment.add_css(ASSETS.joinpath("academy.css").read_text(encoding="utf-8"))
        return fragment

    def studio_view(self, context=None):
        rows = []
        for segment in self.configuration.get("segments", []):
            key = escape(segment["id"], quote=True)
            rows.append(
                f'<label>Segment {key}<textarea data-segment="{key}" maxlength="1600">'
                f'{escape(segment["say"])}</textarea></label>'
            )
        title = escape(self.configuration.get("title", self.display_name), quote=True)
        return self.fragment(
            '<p class="tives-author-tools"><a href="http://127.0.0.1:8784/author.html" target="_blank" rel="noopener">Open TIVES course materials and AI authoring</a></p>'
            '<form data-tives-studio><label>Lesson title<input name="title" required maxlength="150" '
            f'value="{title}"></label>{"".join(rows)}<button type="submit">Save</button>'
            '<p role="status"></p></form>', "block.js", "TivesStudioBlock", {},
        )

    @XBlock.json_handler
    def edit_lesson(self, data, suffix=""):
        # CMS editor requests are separate from the LMS learner handlers.
        if not self.runtime.service(self, "user").get_current_user().opt_attrs.get("edx-platform.is_staff", False):
            raise JsonHandlerError(403, "Studio staff are required.")
        title = data.get("title") if isinstance(data, dict) else None
        narration = data.get("narration", {}) if isinstance(data, dict) else {}
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 150 or not isinstance(narration, dict):
            raise JsonHandlerError(400, "Enter a lesson title and narration.")
        segments = self.configuration.get("segments", [])
        import re
        marker = re.compile(r"\[#[-\w]+\]")
        updated = []
        for segment in segments:
            value = narration.get(segment["id"], segment["say"])
            if (not isinstance(value, str) or not 1 <= len(value.strip()) <= 1600
                    or marker.findall(value) != marker.findall(segment["say"])):
                raise JsonHandlerError(400, "Keep the timing markers in their original order.")
            updated.append({**segment, "say": value.strip()})
        self.display_name = title.strip()
        self.configuration = {**self.configuration, "title": self.display_name, "segments": updated}
        return {"saved": True}

    @XBlock.json_handler
    def submit_check(self, data, suffix=""):
        if not isinstance(data, dict) or not isinstance(data.get("check"), str):
            raise JsonHandlerError(400, "Invalid answer.")
        key = data["check"]
        try:
            result = answer(self.configuration, key, data.get("answer"))
        except ValueError as exc:
            raise JsonHandlerError(400, str(exc)) from exc
        previous = self.saved_answers.get(key, {})
        answers = {
            **self.saved_answers,
            key: {
                "correct": result["correct"] is True or previous.get("correct", False),
                "attempts": previous.get("attempts", 0) + 1,
                **({"response": data["answer"]} if result["correct"] is None else {}),
            },
        }
        self.saved_answers = answers
        if result["correct"] is True and not previous.get("correct"):
            gradable = [entry["id"] for entry in self.configuration.get("checks", []) if entry["type"] in GRADED]
            score = sum(answers.get(item, {}).get("correct", False) for item in gradable)
            self.runtime.publish(self, "grade", {"value": score, "max_value": len(gradable)})
        return {**result,"attempts":answers[key]["attempts"]}

    @XBlock.json_handler
    def explain_check(self, data, suffix=""):
        key=data.get("check") if isinstance(data,dict) else None
        if not isinstance(key,str):raise JsonHandlerError(400,"Invalid check.")
        try:
            return after_attempts(self.configuration,key,self.saved_answers.get(key,{}).get("attempts",0))
        except ValueError as error:
            raise JsonHandlerError(403,str(error)) from error

    @XBlock.json_handler
    def save_position(self, data, suffix=""):
        if not isinstance(data, dict):
            raise JsonHandlerError(400, "Invalid position.")
        try:
            value = position(self.configuration, data.get("segment"), data.get("seconds"))
        except ValueError as exc:
            raise JsonHandlerError(400, str(exc)) from exc
        old_notes = data.get("notes", [])
        notes = [
            item for item in old_notes[-80:] if isinstance(item, dict)
            and number(item.get("time")) and 0 <= item["time"] <= 86400
            and isinstance(item.get("text"), str) and 1 <= len(item["text"]) <= 350
        ] if isinstance(old_notes, list) else []
        self.progress = {**value, "notes": notes}
        return self.progress


class TivesLab(ContentBlock):
    evidence = Dict(default={}, scope=Scope.user_state)
    player_progress = Dict(default={}, scope=Scope.user_state)
    completion_mode = "completable"
    has_score = True

    def studio_view(self, context=None):
        config = self.configuration
        mode = "rock" if config.get("player") == "rock" else "lab"
        chapter = config.get("chapterId", "rock-chapter-1")
        locale = config.get("locale", "en")
        html = (
            '<form data-tives-player-editor>'
            f'<label>Player <select name="player"><option value="lab"{" selected" if mode == "lab" else ""}>Virtual lab</option>'
            f'<option value="rock"{" selected" if mode == "rock" else ""}>Rock animated course</option></select></label>'
            f'<label>Chapter <select name="chapter"><option value="rock-chapter-1"{" selected" if chapter == "rock-chapter-1" else ""}>The Problem</option>'
            f'<option value="rock-chapter-2"{" selected" if chapter == "rock-chapter-2" else ""}>Inside a Neural Network</option>'
            f'<option value="rock-chapter-3"{" selected" if chapter == "rock-chapter-3" else ""}>Hidden Space &amp; Learning</option></select></label>'
            f'<label>Language <select name="locale"><option value="en"{" selected" if locale == "en" else ""}>English</option>'
            f'<option value="fr"{" selected" if locale == "fr" else ""}>French</option></select></label>'
            '<button type="submit">Save player settings</button><p role="status"></p></form>'
        )
        return self.fragment(html, "block.js", "TivesPlayerStudioBlock", {})

    @XBlock.json_handler
    def edit_player(self, data, suffix=""):
        if not isinstance(data, dict) or data.get("player") not in ("lab", "rock"):
            raise JsonHandlerError(400, "Choose a player.")
        config = dict(self.configuration)
        if data["player"] == "lab":
            config.pop("player", None)
            config.pop("unitId", None)
            config.pop("chapterId", None)
            config.pop("partId", None)
            config.pop("locale", None)
        else:
            chapter = data.get("chapter")
            locale = data.get("locale")
            parts = {"rock-chapter-1": "rock-farm-problem", "rock-chapter-2": "rock-one-neuron",
                     "rock-chapter-3": "rock-hidden-space"}
            if chapter not in parts or locale not in ("en", "fr"):
                raise JsonHandlerError(400, "Choose a valid Rock chapter and language.")
            config.update({"player": "rock", "unitId": "neural-networks-from-farms",
                           "chapterId": chapter, "partId": parts[chapter], "locale": locale})
        self.configuration = config
        return {"saved": True}

    def student_view(self, context=None):
        base = setting("TIVES_LAB_ORIGIN", "http://localhost:8784").rstrip("/")
        parsed = urlsplit(base)
        if parsed.scheme not in ("https","http") or not parsed.netloc or parsed.path or parsed.username or parsed.query or parsed.fragment:
            return Fragment("<p>The lab origin is misconfigured.</p>")
        content = self.configuration
        if content.get("player") == "rock":
            course = content.get("unitId", "neural-networks-from-farms")
            chapter = content.get("chapterId", "rock-chapter-1")
            parts = {"rock-chapter-1": "rock-farm-problem", "rock-chapter-2": "rock-one-neuron",
                     "rock-chapter-3": "rock-hidden-space"}
            part = content.get("partId", parts.get(chapter))
            locale = content.get("locale", "en")
            if (course != "neural-networks-from-farms" or chapter not in parts or part != parts[chapter]
                    or locale not in ("en", "fr")):
                return Fragment("<p>The Rock player configuration is invalid.</p>")
            source = escape(base + "/rock/?" + urlencode({"embed": "1", "chapter": chapter,
                                                           "part": part, "lang": locale}), quote=True)
            return self.fragment(
                f'<iframe data-tives-academy-player src="{source}" title="{escape(self.display_name, quote=True)}" '
                'style="width:100%;min-height:68vh;border:0" loading="lazy" allow="fullscreen"></iframe>'
                '<p data-lab-feedback role="status"></p>',
                "block.js", "TivesLabBlock", {"origin": base, "task": content, "evidence": self.evidence, "rock": True},
            )
        query = {key: content[key] for key in ("station", "protocol") if content.get(key)}
        query["embed"] = "1"
        source = escape(base + "/?" + urlencode(query), quote=True)
        return self.fragment(
            f'<iframe data-tives-lab src="{source}" title="{escape(self.display_name, quote=True)}" '
            'style="width:100%;min-height:68vh;border:0" loading="lazy" allow="fullscreen"></iframe>'
            '<p data-lab-feedback role="status"></p><button data-lab-board type="button" hidden>Review measurement on the board</button>',
            "block.js", "TivesLabBlock", {
                "origin": base, "task": content,
                "evidence": self.evidence,
            },
        )

    @XBlock.json_handler
    def save_player_event(self, data, suffix=""):
        course = self.configuration.get("unitId", "neural-networks-from-farms")
        chapter = self.configuration.get("chapterId", "rock-chapter-1")
        parts = {"rock-chapter-1": "rock-farm-problem", "rock-chapter-2": "rock-one-neuron",
                 "rock-chapter-3": "rock-hidden-space"}
        part = self.configuration.get("partId", parts.get(chapter))
        if (self.configuration.get("player") != "rock" or not isinstance(data, dict)
                or data.get("unitId") != course or data.get("chapterId") != chapter or data.get("partId") != part):
            raise JsonHandlerError(400, "This player event does not match the configured lesson.")
        kind = data.get("type")
        if kind == "tives-academy:progress":
            index, total, progress = data.get("beatIndex"), data.get("totalBeats"), data.get("progress")
            if (type(index) is not int or type(total) is not int or not 0 <= index <= total <= 30
                    or not number(progress) or not 0 <= progress <= 1):
                raise JsonHandlerError(400, "Invalid player progress.")
            self.player_progress = {**self.player_progress, "beatIndex": index, "totalBeats": total,
                                    "progress": progress, "chapterId": chapter, "complete": index == total}
        elif kind == "tives-academy:saveState":
            value = data.get("value")
            if not isinstance(value, dict) or len(json.dumps(value, ensure_ascii=False)) > 8000:
                raise JsonHandlerError(400, "Invalid player save state.")
            self.player_progress = {**self.player_progress, "saveState": value}
        elif kind == "tives-academy:complete":
            self.player_progress = {**self.player_progress, "complete": True, "chapterId": chapter}
            self.runtime.publish(self, "completion", {"completion": 1.0})
        elif kind == "tives-academy:score":
            score, maximum = data.get("score"), data.get("maxScore")
            if (type(score) not in (int, float) or type(maximum) not in (int, float)
                    or not 0 <= score <= maximum <= 100):
                raise JsonHandlerError(400, "Invalid player score.")
            self.player_progress = {**self.player_progress, "score": score, "maxScore": maximum}
            self.runtime.publish(self, "grade", {"value": score, "max_value": maximum})
        else:
            raise JsonHandlerError(400, "Unknown player event.")
        return {"saved": True, "progress": self.player_progress}

    @XBlock.json_handler
    def save_lab(self, data, suffix=""):
        if not isinstance(data, dict):
            raise JsonHandlerError(400, "Invalid lab evidence.")
        if self.configuration.get("station") and data.get("station") != self.configuration["station"]:
            raise JsonHandlerError(400, "The measurement is from a different station.")
        points = data.get("points", [])
        if not isinstance(points, list) or len(points) > 5000 or any(
            not isinstance(p, dict) or not number(p.get("x")) or not number(p.get("y")) for p in points
        ):
            raise JsonHandlerError(400, "Invalid measurement points.")
        measured = [{"x": point["x"], "y": point["y"]} for point in points]
        steps = self.configuration.get("tour", [])
        completed = data.get("steps", [])
        if not isinstance(completed, list):
            raise JsonHandlerError(400, "Invalid tour progress.")
        done = {step["id"] for step in steps if step["id"] in completed}
        metadata = {
            key: data[key][:90] for key in ("unit", "metric") if isinstance(data.get(key), str)
        }
        self.evidence = {**self.evidence, **metadata, "points": measured or self.evidence.get("points", []),
                         "steps": sorted(done.union(self.evidence.get("steps", []))), "station": data.get("station", "")}
        if measured or (steps and len(done) == len(steps)):
            self.runtime.publish(self, "completion", {"completion": 1.0})
        return {"saved": True, "evidence": self.evidence}


class TivesProtocol(TivesLab):
    """Bind a lab sign-off to server-side re-evaluation of its submitted record."""
    has_score = True
    icon_class = "problem"

    @XBlock.json_handler
    def save_lab(self, data, suffix=""):
        if not isinstance(data, dict) or not isinstance(data.get("attempt"), dict):
            raise JsonHandlerError(400, "Submit a completed protocol attempt.")
        protocol = self.configuration.get("protocol")
        if not protocol or data["attempt"].get("protocol") != protocol:
            raise JsonHandlerError(400, "The attempt is for a different protocol.")
        payload = json.dumps({"protocol": protocol, "attempt": data["attempt"]}).encode()
        if len(payload) > 2_000_000:
            raise JsonHandlerError(400, "The attempt log is too large.")
        tutor = setting("TIVES_TUTOR_URL", "http://localhost:8011").rstrip("/")
        req = Request(tutor + "/grade/protocol", data=payload, headers={"Content-Type": "application/json"})
        try:
            with urlopen(req, timeout=6) as response:
                grade = json.load(response)
            passed = grade["pass"] is True
        except (OSError, ValueError, KeyError, TypeError) as exc:
            raise JsonHandlerError(503, "The protocol grading service is offline.") from exc
        self.evidence = {"protocol": protocol, "passed": bool(self.evidence.get("passed")) or passed}
        if passed:
            self.runtime.publish(self, "grade", {"value": 1, "max_value": 1})
            self.runtime.publish(self, "completion", {"completion": 1.0})
        return {"saved": True, "passed": passed}
