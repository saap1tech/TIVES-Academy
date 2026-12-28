"""Validate language-model teaching turns before sending them to the board."""
from math import isfinite
import re

IDS=re.compile(r"[a-zA-Z0-9_-]{1,48}")
MARKER=re.compile(r"\[#([a-zA-Z0-9_-]+)\]")
PALETTE={"ink","teal","amber","coral","muted"}
ALLOWED={"write","math","arrow","axes","plot","highlight","point"}
TURN_SCHEMA={
    "type":"object","required":["say","board","cite"],"additionalProperties":False,
    "properties":{
        "say":{"type":"array","minItems":1,"maxItems":3,"items":{"type":"string","maxLength":210}},
        "cite":{"type":"array","minItems":1,"maxItems":2,"items":{"type":"string","maxLength":90}},
        "board":{"type":"array","maxItems":6,"items":{"type":"object","properties":{
            "op":{"type":"string","enum":sorted(ALLOWED)},"id":{"type":"string"},
            "text":{"type":"string"},"tex":{"type":"string"},"x":{"type":"number"},"y":{"type":"number"},
            "at":{"type":"string"},"dur":{"type":"number"},
            "from":{"type":"array","items":{"type":"number"}},"to":{"type":"array","items":{"type":"number"}},
            "target":{"type":"string"},"color":{"type":"string"},"w":{"type":"number"},"h":{"type":"number"},
            "xr":{"type":"array","items":{"type":"number"}},"yr":{"type":"array","items":{"type":"number"}},
            "axes":{"type":"string"},"points":{"type":"array","items":{"type":"array","items":{"type":"number"}}},
        },"required":["op"],"additionalProperties":False}},
    },
}


def numeric(value):
    return type(value) in (int,float) and -1e5<=value<=1e5 and isfinite(value)


def xy(value,block=True):
    return (isinstance(value,list) and len(value)==2 and all(numeric(item) for item in value)
            and (not block or (0<=value[0]<=1600 and 0<=value[1]<=900)))


HTML_TAG=re.compile(r"</?[a-zA-Z]")

def text(value,limit):
    return isinstance(value,str) and 0<len(value.strip())<=limit and not HTML_TAG.search(value)


def validate_turn(value,sources):
    if not isinstance(value,dict) or set(value)!={"say","board","cite"}:raise ValueError("Expected say, board, and cite.")
    say,board,cites=(value[key] for key in ("say","board","cite"))
    valid_cites={source["cite"] for source in sources}
    marker_ids=[match.group(1) for sentence in say if isinstance(sentence,str) for match in MARKER.finditer(sentence)] if isinstance(say,list) else []
    valid_markers={"#"+key for key in marker_ids}
    if (not isinstance(say,list) or not 1<=len(say)<=3 or not all(text(item,210) for item in say)
            or not isinstance(cites,list) or not 1<=len(cites)<=2 or not all(isinstance(c,str) and c in valid_cites for c in cites)
            or not isinstance(board,list) or len(board)>6):raise ValueError("Teaching turn exceeds the response budget or cites missing evidence.")
    objects={}
    safe=[]
    for raw in board:
        if not isinstance(raw,dict) or not isinstance(raw.get("op"),str) or raw["op"] not in ALLOWED:
            raise ValueError("Unsupported live board operation.")
        kind=raw["op"]
        identity=raw.get("id")
        color=raw.get("color","ink")
        if not isinstance(color,str) or color not in PALETTE:raise ValueError("Unsupported board color.")
        item={"op":kind,"color":color}
        if kind!="point":
            if not isinstance(identity,str) or not IDS.fullmatch(identity) or identity in objects:
                raise ValueError("Live board objects need unique IDs.")
            item["id"]=identity
        if kind in ("write","math"):
            field="text" if kind=="write" else "tex"
            if not text(raw.get(field),80) or not xy([raw.get("x"),raw.get("y")]):raise ValueError("Invalid board text.")
            item.update({k:raw[k] for k in (field,"x","y")})
        elif kind=="arrow":
            if not all(xy(raw.get(key)) for key in ("from","to")):raise ValueError("Invalid arrow endpoints.")
            item.update({k:raw[k] for k in ("from","to")})
        elif kind=="axes":
            fields=("x","y","w","h","xr","yr")
            if (not all(k in raw for k in fields) or not xy([raw["x"],raw["y"]]) or
                    not all(numeric(raw[k]) and raw[k]>0 for k in ("w","h")) or
                    not xy([raw["x"]+raw["w"],raw["y"]+raw["h"]]) or
                    not all(xy(raw[k],False) and raw[k][0]<raw[k][1] for k in ("xr","yr"))):
                raise ValueError("Invalid axes.")
            item.update({k:raw[k] for k in fields})
        elif kind=="plot":
            points=raw.get("points")
            axes=raw.get("axes")
            if (not isinstance(axes,str) or objects.get(axes)!="axes" or not isinstance(points,list)
                    or not 1<=len(points)<=40 or not all(xy(point,False) for point in points)):
                raise ValueError("Invalid live plot.")
            item.update(axes=axes,points=points)
        else:
            target=raw.get("target")
            if not isinstance(target,str) or target not in objects:raise ValueError("Invalid live board target.")
            item["target"]=target
        cue=raw.get("at")
        if cue is not None:
            if not isinstance(cue,str) or cue not in valid_markers or marker_ids.count(cue[1:])!=1:
                raise ValueError("Board timing must point to one unique narration marker.")
            item["at"]=cue
        duration=raw.get("dur")
        if duration is not None:
            if not numeric(duration) or duration>30:
                raise ValueError("Board operation duration must be between 0 and 30 seconds.")
            item["dur"]=duration
        if kind!="point":objects[identity]=kind
        safe.append(item)
    return {"say":say,"board":safe,"cite":list(dict.fromkeys(cites))}
