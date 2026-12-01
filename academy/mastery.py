"""Incremental knowledge-tracing state and review scheduling."""
from datetime import date,timedelta
import json
import os
from pathlib import Path

DEFAULT={"prior":.25,"learn":.15,"guess":.23,"slip":.10}
PARAMETERS=Path(__file__).resolve().parents[1]/"dist"/"mastery-parameters.json"


def trace(responses, parameters=None):
    p={**DEFAULT,**(parameters or {})}
    if any(type(v) not in (float,int) or not 0<=v<=1 for v in p.values()):
        raise ValueError("Knowledge-tracing probabilities must lie in [0,1].")
    value=p["prior"]
    for correct in responses:
        if type(correct) is not bool:raise ValueError("A mastery observation must be true or false.")
        skilled=1-p["slip"] if correct else p["slip"]
        novice=p["guess"] if correct else 1-p["guess"]
        joint=value*skilled
        total=joint+(1-value)*novice
        posterior=joint/total if total else value
        value=posterior+(1-posterior)*p["learn"]
    return round(value,4)


def review(observations, today=None):
    today=today or date.today()
    path=Path(os.environ.get("TIVES_MASTERY_PARAMETERS",str(PARAMETERS)))
    fitted=json.loads(path.read_bytes()) if path.is_file() else {}
    rows=[]
    for key,value in observations.items():
        if not isinstance(key,str) or not isinstance(value,dict):raise ValueError("Invalid skill observation.")
        seen=value.get("responses",[])
        if not isinstance(seen,list) or len(seen)>500:raise ValueError("Invalid skill history.")
        mastery=trace(seen,value.get("parameters") or fitted.get(key))
        last=date.fromisoformat(value.get("date",today.isoformat()))
        interval=0 if mastery<.4 else 2 if mastery<.7 else 6 if mastery<.88 else 16
        due=last+timedelta(days=interval)
        rows.append({"objective":key,"mastery":mastery,"due":due.isoformat(),"review":due<=today})
    return sorted(rows,key=lambda row:(row["due"],row["mastery"],row["objective"]))
