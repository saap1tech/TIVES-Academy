# TIVES Academy content

Each course is a folder. It holds a `course.json` outline and one JSON file per lesson in `lessons/`. Authors edit these files. The bake step (planned in `docs/PLATFORM_PLAN.md`) turns them into narrated, animated whiteboard lessons:

1. Kokoro TTS produces the audio and its timings.
2. The Najm render service produces the board video and SVG keyframes.
3. The live SVG board overlays the interactive parts.

> **All content here is a draft.** It exists to exercise the format and the player. The final lessons will be authored and reviewed at the workstation through the RAG-grounded authoring pipeline described in `docs/PLATFORM_PLAN.md` §6.

| Course | Folder | Status |
|---|---|---|
| Introduction to AI | `intro-to-ai/` | Draft: 15 lessons outlined, 3 scripted (`ai-1-1`, `ai-2-2`, `ai-3-1`) |
| Synthesis and Characterization of Materials | `synthesis-characterization/` | Draft: 17 lessons outlined and linked to lab stations and protocols, 1 scripted (`sc-0-1`, the lab introduction) |

## Lesson file

```jsonc
{
  "id": "ai-1-1",                 // unique, stable; used by progress records
  "title": "What counts as intelligence?",
  "minutes": 7,
  "objectives": ["…"],             // each objective is checked by at least one check
  "segments": [                    // played in order; each is one narrated board beat
    {
      "id": "s1",
      "say": "Narration with [#markers] where board actions should land.",
      "board": [ { "op": "write", "id": "t1", "at": "#markers", "text": "…", "x": 80, "y": 90 } ],
      "check": "c1"                // optional: pause here and ask this check
    }
  ],
  "checks": [ { "id": "c1", "type": "mcq", "prompt": "…", "options": ["…"], "answer": 0,
               "feedback": ["why option 0", "why option 1"] } ],
  "socratic": { "opening": "…", "misconceptions": [ { "pattern": "regex", "probe": "question" } ] },
  "lab": { "station": "cvd", "mode": "learn", "goal": "…" }   // optional virtual-lab hand-off
}
```

## BoardScript v0

Coordinates use a 1600 × 900 board. The origin is top left and y points down. Every op except `erase`, `camera` and `point` needs an `id`, so later ops can target it.

| Op | Fields | What appears |
|---|---|---|
| `write` | `text, x, y, size?=40, color?, align?` | Handwritten text, written on stroke by stroke |
| `math` | `tex, x, y, size?` | Typeset math, drawn on |
| `line` / `arrow` | `from:[x,y], to:[x,y], color?` | A drawn stroke |
| `circle` / `rect` | `x, y, r` / `x, y, w, h` | A drawn outline (`fill?` optional) |
| `path` | `d` (SVG path data) | A free stroke |
| `axes` | `x, y, w, h, xr:[a,b], yr:[a,b], xlabel, ylabel` | Labelled axes with ticks |
| `plot` | `axes, fn? \| points?, style?: "line"\|"dots"` | A curve, or points, on the axes |
| `graph` | `nodes:[{id,x,y,label}], edges:[[a,b,label?]]` | Nodes and links (networks, crystal sketches) |
| `highlight` | `target, color?` | A marker swipe behind the target |
| `ring` | `target, color?` | A hand-drawn ellipse around the target |
| `move` | `target, dx, dy` | Moves an element |
| `fade` / `erase` | `target` or `"all"` | Fades out, or wipes away |
| `camera` | `x, y, zoom` | Pans or zooms the board view |
| `point` | `target` | Fahim turns and points at an element |
| `widget` | `kind, props` | A live interactive (live board only), e.g. a draggable line |

**Timing.** `at` names a `[#marker]` in `say`. The op starts when the narration reaches that word. An op without `at` starts when the previous op ends. `dur` overrides the default duration in seconds.

**Colours:** `ink` (default), `teal`, `amber`, `coral`, `muted`.

**Check types:** `mcq`, `multi`, `numeric` (with `tolerance`), `order` (drag to sequence), `sketch` (draw on the axes; graded by shape features), and `open` (graded by the local LLM against a `rubric`).
