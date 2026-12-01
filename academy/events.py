"""Local student events, review evidence, and staff summaries."""
from contextlib import closing
from hashlib import sha256
from pathlib import Path
import re
import sqlite3
from time import time

from academy.mastery import review

PATH=Path(__file__).resolve().parents[1]/"dist"/"academy.sqlite3"
ALLOWED={"segment_started","segment_finished","hand_raised","check_answered","lab_saved","tour_finished","protocol_finished"}
VALID=re.compile(r"[a-zA-Z0-9_-]{1,100}")


def database():
    PATH.parent.mkdir(parents=True,exist_ok=True)
    db=sqlite3.connect(PATH,timeout=4)
    db.execute("""CREATE TABLE IF NOT EXISTS events(
        id TEXT PRIMARY KEY, learner TEXT NOT NULL, lesson TEXT NOT NULL, concept TEXT NOT NULL,
        type TEXT NOT NULL, correct INTEGER, timestamp REAL NOT NULL)""")
    return db


def append(learner,kind,lesson,concept,nonce,correct=None):
    if kind not in ALLOWED or not all(isinstance(x,str) and VALID.fullmatch(x) for x in (learner,lesson,concept,nonce)):
        raise ValueError("Invalid learner event.")
    if correct is not None and type(correct) is not bool:raise ValueError("Invalid learner event evidence.")
    event_id=sha256((learner+"\0"+nonce).encode()).hexdigest()
    with closing(database()) as db,db:
        db.execute("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,?)",
                   (event_id,learner,lesson,concept,kind,correct,time()))


def attempts(learner,lesson,check):
    with closing(database()) as db:
        return db.execute("""SELECT COUNT(*) FROM events WHERE learner=? AND lesson=? AND concept=?
                              AND type='check_answered'""",(learner,lesson,check)).fetchone()[0]


def mastery(learner):
    with closing(database()) as db:
        data=db.execute("""SELECT lesson,concept,correct,date(timestamp,'unixepoch') FROM events
              WHERE learner=? AND type='check_answered' AND correct IS NOT NULL ORDER BY timestamp""",(learner,))
        rows={}
        for lesson,concept,correct,when in data:
            row=rows.setdefault(lesson+"#"+concept,{"responses":[]})
            row["date"]=when
            row["responses"].append(bool(correct))
        for row in rows.values():row["responses"]=row["responses"][-500:]
    return review(rows)


def totals():
    with closing(database()) as db:
        grouped=db.execute("""SELECT type,COUNT(*),SUM(CASE WHEN correct=1 THEN 1 ELSE 0 END)
                             FROM events GROUP BY type""")
        return {kind:{"events":count,"successful":success} for kind,count,success in grouped}
