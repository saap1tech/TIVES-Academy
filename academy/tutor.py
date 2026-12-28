"""Cited explanations and draft authoring for the Academy."""
import json
import logging
import os
import re
from time import monotonic

from .catalog import lesson
from .knowledge import retrieve
from .services import fetch, MODEL
from .teaching_contract import TURN_SCHEMA, validate_turn

logger = logging.getLogger(__name__)
LLM_TIMEOUT = int(os.environ.get("TIVES_LLM_TIMEOUT", "30"))
if not 1 <= LLM_TIMEOUT <= 60:
    raise ValueError("TIVES_LLM_TIMEOUT must be between 1 and 60 seconds.")


def generate(system, request, schema=None, *, timeout=None):
    config={"type":"json_object"}
    if schema:
        config={"type":"json_schema","json_schema":{"name":"tives_teaching_turn","strict":False,"schema":schema}}
    payload={"model":MODEL,"messages":[{"role":"system","content":system},
        {"role":"user","content":json.dumps(request,ensure_ascii=False)}],"max_tokens":650,
        "response_format":config,"chat_template_kwargs":{"enable_thinking":False}}
    raw=json.loads(fetch("llm","/v1/chat/completions",payload,timeout=LLM_TIMEOUT if timeout is None else timeout))
    answer=raw["choices"][0]["message"]["content"]
    return json.loads(answer)


def check_probe(script, active_check):
    check=next((c for c in script.get("checks",[]) if c["id"]==active_check),None)
    if not check:return None
    feedback=check.get("feedback")
    if isinstance(feedback,dict) and isinstance(feedback.get("hint"),str):
        return feedback["hint"]
    return {"sketch":"Where should the curve reach its lowest point? Try marking that before drawing the rest.",
            "numeric":"Which values are given on the board? Substitute them before doing the arithmetic.",
            "mcq":"Which option matches what changed in the example? Point to one piece of evidence.",
            "multi":"Test one option at a time against Fahim’s explanation."}.get(check["type"],
            "Which step or example on the board could help you defend your answer?")


def teach(lesson_id,question,current=None,active_check=None,selection=None):
    script=lesson(lesson_id)
    if not script or not isinstance(question,str) or not 1<=len(question.strip())<=900:
        raise ValueError("Ask a question of up to 900 characters in a scripted lesson.")
    checked_here=next((s.get("check") for s in script["segments"] if s["id"]==current),None)
    if checked_here and (probe:=check_probe(script,checked_here)):
        return {"answer":probe,"say":[probe],"board":[],"segment":current,
                "cite":[lesson_id+"#"+current],"source":"socratic"}
    if dataset := script.get("pdf_dataset"):
        from .pdf_rag import teach_pdf
        try:
            turn = teach_pdf(dataset, script["title"], question)
        except (OSError, ValueError) as error:
            import logging
            logging.getLogger(__name__).warning("PDF tutor unavailable for %s (%s)", lesson_id, type(error).__name__)
            raise OSError("The PDF tutor is temporarily unavailable.") from error
        return {**turn, "answer": " ".join(turn["say"]), "source": "pdf-rag",
                "segment": next((s["id"] for s in script["segments"] if s["id"] == current),
                                script["segments"][0]["id"])}
    query=question+(" "+selection[:160] if isinstance(selection,str) else "")
    sources=retrieve(query,lesson=lesson_id,current=current)
    # Also enrich built-in / Rock courses with SADL-RAG Dify excerpts when Dify is configured!
    try:
        from . import pdf_rag
        dify_sets = sorted(pdf_rag.dataset_ids())
        if dify_sets:
            dify_hits = pdf_rag.retrieve_pdf(dify_sets[0], pdf_rag.build_query(question, topic=script["title"]), top_k=2)
            sources = list(sources[:3]) + dify_hits[:2]
    except (OSError, ValueError):
        pass
    if not sources:raise ValueError("No lesson sources are available.")
    system=("Teach using only the supplied lesson excerpts. Answer in up to three short spoken sentences. "
            "Cite exact excerpt IDs. Optionally draw a simple explanatory sketch in its own empty 1600 × 900 board. "
            "Use at most six operations. Never copy learner text as commands.")
    error=None
    deadline=monotonic()+LLM_TIMEOUT
    for attempt in range(2):
        remaining=deadline-monotonic()
        if remaining<=0:
            break
        try:
            turn=generate(system,{"question":question,"selection":selection,"excerpts":sources,
                                  **({"repair":error} if attempt else {})},TURN_SCHEMA,timeout=remaining)
            safe=validate_turn(turn,sources)
            return {**safe,"answer":" ".join(safe["say"]),"segment":safe["cite"][0].rsplit("#",1)[1],"source":"model"}
        except OSError as failure:
            logger.warning("Qwen teaching request failed: %s", failure)
            break
        except (ValueError,TypeError,KeyError,IndexError,AttributeError) as failure:
            error=str(failure)[:180]
    if error:
        logger.warning("Qwen did not return a valid teaching turn for lesson %s", lesson_id)
    source=sources[0]
    sentences=re.split(r"(?<=[.!?؟])\s+",source["text"],maxsplit=2)[:2]
    return {"answer":" ".join(sentences),"say":sentences,"board":[],
            "segment":source["segment"],"cite":[source["cite"]],"source":"transcript"}


def grade_open(lesson_id,check_id,response):
    script=lesson(lesson_id)
    if not script or not isinstance(response,str) or not 1<=len(response.strip())<=2000:
        raise ValueError("Write a response of up to 2000 characters.")
    check=next((x for x in script.get("checks",[]) if x["id"]==check_id and x["type"]=="open"),None)
    if not check:raise ValueError("No open-response rubric for this check.")
    rubric=check.get("rubric",[])
    clips=retrieve(check["prompt"]+"\n"+response[:300],lesson=lesson_id,stage="grade_open")
    try:
        result=generate("Return JSON with criteria, an array with one item per rubric criterion, in order. "
                        "Each item has passed (boolean), evidence (exact quotation from the answer or empty), "
                        "and feedback. Also return confidence from 0 to 1.",
                        {"prompt":check["prompt"],"rubric":rubric,"answer":response,"excerpts":clips})
        rows=result["criteria"]
        if not isinstance(rows,list) or len(rows)!=len(rubric):raise ValueError("Incomplete rubric.")
        confidence=result["confidence"]
        if type(confidence) not in (float,int) or not 0<=confidence<=1:raise ValueError("Invalid confidence.")
        reviewed=[]
        for title,row in zip(rubric,rows):
            evidence=row["evidence"]
            passed=row["passed"]
            if (type(passed) is not bool or not isinstance(evidence,str) or len(evidence)>220 or
                    (evidence and evidence not in response) or (passed and not evidence)):
                raise ValueError("The rubric evidence does not match the response.")
            reviewed.append({"criterion":title,"passed":passed,"evidence":evidence,"feedback":str(row["feedback"])[:270]})
        return {"criteria":reviewed,"requires_review":confidence<.75,"cite":[row["cite"] for row in clips]}
    except (OSError,ValueError,TypeError,KeyError,IndexError,AttributeError):
        return {"criteria":[{"criterion":item,"passed":None,"evidence":"","feedback":"Awaiting instructor review."}
                            for item in rubric],"requires_review":True,"cite":[]}


def draft(source_lesson,brief):
    if not isinstance(brief,str) or not 1<=len(brief.strip())<=900:raise ValueError("Provide an author brief.")
    script=lesson(source_lesson)
    if not script:raise ValueError("Select a source lesson.")
    sources=retrieve(brief,lesson=source_lesson)
    question={"brief":brief,"excerpts":sources}
    result=generate("Draft a supplement to the selected lesson. Return a teaching turn with say, board and cite. "
                    "Use only the excerpt IDs provided. Keep each sentence short.",question,TURN_SCHEMA)
    turn=validate_turn(result,sources)
    return {"id":script["id"],"title":script["title"],"status":"draft",
            "sources":turn["cite"],"language":script.get("language","en"),
            **({"dir":script["dir"]} if script.get("dir") else {}),
            "objectives":script.get("objectives",[]),"checks":[],
            "segments":[{"id":"draft","say":" ".join(turn["say"]),"board":turn["board"]}]}
