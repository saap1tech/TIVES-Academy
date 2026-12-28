"""Course-grounded retrieval with local ranking and optional Qdrant fusion."""
from collections import Counter
from functools import lru_cache
import json
import logging
from math import isfinite
import os
from re import compile, UNICODE
from urllib.error import HTTPError
from urllib.request import Request
from uuid import NAMESPACE_URL, uuid5
from zlib import crc32

from .catalog import browse, lesson
from .services import opener

logger = logging.getLogger(__name__)
WORD=compile(r"[^\W_]{2,}",UNICODE)
MARKER=compile(r"\[#[-\w]+\]")
STOP={
    "about","and","does","fahim","for","from","that","the","this","what","with","would","you",
    "avec","dans","des","est","les","par","pour","que","qui","sur","une",
    "في","من","على","إلى","عن","مع","هذا","هذه","التي","الذي",
}
EMBED=os.environ.get("TIVES_EMBEDDING_URL","").rstrip("/")
RERANK=os.environ.get("TIVES_RERANK_URL","").rstrip("/")
QDRANT=os.environ.get("TIVES_QDRANT_URL","").rstrip("/")
COLLECTION="tives_board_segments"


def http(base,path,data=None,method=None,headers=None,timeout=4):
    if not base:raise OSError("Retrieval service is unavailable.")
    request=Request(base+path,data=json.dumps(data).encode() if data is not None else None,
                    method=method,headers={"Content-Type":"application/json",**(headers or {})})
    with opener.open(request,timeout=timeout) as result:
        return json.load(result)


def terms(text):
    return [word for word in WORD.findall(text.casefold()) if word not in STOP]


@lru_cache(maxsize=1)
def passages():
    result=[]
    for course in browse():
        for module in course["modules"]:
            for row in module["lessons"]:
                script=lesson(row["id"]) if row.get("available") else None
                if not script:continue
                for segment in script["segments"]:
                    caption=" ".join(MARKER.sub("",segment["say"]).split())
                    ink=" ".join(op.get("text","")+" "+op.get("tex","") for op in segment["board"])
                    result.append({"course":course["id"],"lesson":script["id"],"segment":segment["id"],
                        "cite":script["id"]+"#"+segment["id"],"language":script.get("language","en"),
                        "objectives":script.get("objectives",[]),"text":caption,"ink":" ".join(ink.split())})
    return result


def vectorize(texts):
    embed_url = os.environ.get("TIVES_EMBEDDING_URL", EMBED).rstrip("/")
    body=http(embed_url,"/v1/embeddings",{
        "model":os.environ.get("TIVES_EMBEDDING_MODEL","BAAI/bge-m3"),"input":texts},timeout=15)
    rows=sorted(body["data"],key=lambda x:x["index"])
    if len(rows)!=len(texts) or any(not isinstance(row.get("embedding"),list) or not row["embedding"] or
            any(not isinstance(value,(int,float)) or not isfinite(value) for value in row["embedding"]) for row in rows):
        raise ValueError("Invalid embedding response.")
    return rows


def sparse(text, row):
    value=row.get("sparse_embedding")
    if isinstance(value,dict) and value.get("indices") and len(value["indices"])==len(value.get("values",[])):
        return value
    weights=Counter(crc32(word.encode()) for word in terms(text))
    order=sorted(weights)
    return {"indices":order,"values":[float(weights[i]) for i in order]}


def qdrant(path,data=None,method=None):
    key=os.environ.get("TIVES_QDRANT_API_KEY")
    qdrant_url=os.environ.get("TIVES_QDRANT_URL",QDRANT).rstrip("/")
    return http(qdrant_url,path,data,method,{"api-key":key} if key else None,timeout=10)


def index():
    chunks=passages()
    texts=[chunk["text"]+" "+chunk["ink"] for chunk in chunks]
    rows=[]
    for start in range(0,len(texts),24):rows.extend(vectorize(texts[start:start+24]))
    if not rows:raise ValueError("No approved course sources are available.")
    root="/collections/"+COLLECTION
    try:qdrant(root)
    except HTTPError as error:
        if error.code!=404:raise
        qdrant(root,{"vectors":{"dense":{"size":len(rows[0]["embedding"]),"distance":"Cosine"}},
                    "sparse_vectors":{"terms":{}}},"PUT")
    for start in range(0,len(rows),30):
        points=[]
        for pos in range(start,min(start+30,len(rows))):
            chunk=chunks[pos]
            points.append({"id":str(uuid5(NAMESPACE_URL,"tives/"+chunk["cite"])),"payload":chunk,
                           "vector":{"dense":rows[pos]["embedding"],"terms":sparse(texts[pos],rows[pos])}})
        qdrant(root+"/points?wait=true",{"points":points},"PUT")
    return len(rows)


def retrieve(question,*,lesson=None,course=None,language=None,current=None,objective=None,limit=4,stage="explain",bkt_mastery=None):
    allowed=[chunk for chunk in passages() if (not lesson or chunk["lesson"]==lesson)
          and (not course or chunk["course"]==course) and (not language or chunk["language"]==language)
          and (not objective or objective in chunk["objectives"])]
    if not allowed:return []
    by_id={chunk["cite"]:chunk for chunk in allowed}
    query=set(terms(question))
    def score(chunk):
        return (len(query&set(terms(chunk["text"])))+2*len(query&set(terms(chunk["ink"]))),
                chunk["segment"]==current)
    ranked=sorted(allowed,key=score,reverse=True)
    qdrant_url=os.environ.get("TIVES_QDRANT_URL",QDRANT).rstrip("/")
    embed_url=os.environ.get("TIVES_EMBEDDING_URL",EMBED).rstrip("/")
    rerank_url=os.environ.get("TIVES_RERANK_URL",RERANK).rstrip("/")
    if qdrant_url and embed_url and query:
        try:
            row=vectorize([question])[0]
            filters=[{"key":key,"match":{"value":value}} for key,value in
                (("lesson",lesson),("course",course),("language",language),("objectives",objective)) if value]
            clause={"must":filters} if filters else None
            prefetch=[
                {"query":row["embedding"],"using":"dense","limit":12},
                {"query":sparse(question,row),"using":"terms","limit":12},
            ]
            if clause:
                for entry in prefetch:entry["filter"]=clause
            points=qdrant("/collections/"+COLLECTION+"/points/query",
                {"prefetch":prefetch,"query":{"fusion":"rrf"},"limit":12,"with_payload":True})["result"]["points"]
            matches=[by_id[key] for entry in points if (key:=entry.get("payload",{}).get("cite")) in by_id]
            ranked=list({item["cite"]:item for item in matches+ranked}.values())
        except (OSError,ValueError,TypeError,KeyError,IndexError) as error:
            logger.warning("Qdrant hybrid retrieval fallback (%s)", type(error).__name__)
    if rerank_url:
        try:
            top=ranked[:12]
            docs=[(row["text"]+" "+row.get("ink","")).strip() for row in top]
            response=http(rerank_url,"/v1/rerank",{"model":os.environ.get("TIVES_RERANK_MODEL","BAAI/bge-reranker-v2-m3"),
                "query":question,"documents":docs,"top_n":min(len(top),max(limit,8))},timeout=5)
            matches=[top[row["index"]] for row in response["results"]]
            ranked=list({item["cite"]:item for item in matches+ranked}.values())
        except (OSError,ValueError,TypeError,KeyError,IndexError) as error:
            logger.warning("Reranker fallback (%s)", type(error).__name__)
    if embed_url and len(ranked)>limit:
        try:
            from . import sadl_rag
            pool=ranked[:min(12,len(ranked))]
            vecs=[r["embedding"] for r in vectorize([(c["text"]+" "+c.get("ink","")).strip() for c in pool])]
            rel=[1.0/(1.0+0.25*idx) for idx in range(len(pool))]
            q_target=sadl_rag.pedagogical_demand(stage=stage,bkt_mastery=bkt_mastery)
            chosen=sadl_rag.spectral_select(vecs,rel,limit,q_target=q_target)
            return [pool[i] for i in chosen]
        except (OSError,ValueError,TypeError,KeyError,IndexError) as error:
            logger.warning("SADL spectral selection fallback (%s)", type(error).__name__)
    return ranked[:limit]
