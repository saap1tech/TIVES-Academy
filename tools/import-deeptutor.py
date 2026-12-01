"""Turn a reviewable DeepTutor handoff (JSON) into a draft BoardScript."""
import argparse
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from academy.catalog import lesson
from academy.knowledge import passages
from academy.studio import validate
from academy.teaching_contract import validate_turn
from tools.bake import atomic


def convert(record):
    if not isinstance(record,dict):raise ValueError("Provide a DeepTutor handoff object.")
    source=lesson(record.get("lesson"))
    if not source:raise ValueError("Choose a scripted source lesson.")
    chunks=[chunk for chunk in passages() if chunk["lesson"]==source["id"]]
    segments=record.get("segments")
    if not isinstance(segments,list) or not 1<=len(segments)<=30:
        raise ValueError("Provide 1–30 cited teaching turns.")
    scenes=[]
    cites=[]
    for index,segment in enumerate(segments,1):
        turn=validate_turn(segment,chunks)
        # BoardScript IDs have lesson scope. Isolate each authored turn's drawing.
        prefix=f"dt{index}-"
        ops=[{"op":"erase","target":"all"}] if index>1 else []
        for op in turn["board"]:
            ops.append({key:prefix+value if key in ("id","target","axes") else value for key,value in op.items()})
        scenes.append({"id":f"s{index}","say":" ".join(turn["say"]),"board":ops})
        cites.extend(turn["cite"])
    script={"id":record.get("id"),"title":record.get("title"),"status":"draft",
            "language":source.get("language","en"),"objectives":source.get("objectives",[]),
            "checks":[],"sources":list(dict.fromkeys(cites)),"segments":scenes}
    if source.get("dir"):script["dir"]=source["dir"]
    validate(script)
    return script


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    try:
        draft=convert(json.loads(args.input.read_bytes()))
        atomic(args.output,json.dumps(draft,ensure_ascii=False,indent=2).encode())
        print(args.output)
    except (ValueError,OSError) as error:
        parser.exit(1,f"Cannot import draft: {error}\n")


if __name__=="__main__":
    main()
