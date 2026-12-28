# TIVES Academy content

Each course is a folder. It holds a `course.json` outline and one JSON file per lesson in `lessons/`. Authors edit these files. `tools/bake.py` turns lessons into narrated, animated whiteboard recordings:

1. Kokoro TTS produces the audio and its timings.
2. The Najm render service produces the left-to-right board video and poster; right-to-left lessons use the SVG renderer for text shaping.
3. The classroom synchronizes the recording with captions, Fahim, live checks, and interactive board widgets.

The two original curricula below remain draft outlines. **Neural Networks: From Farm Data to Hidden Space** is a reviewed, published three-chapter adaptation of the animated Rock demo. Dify-generated PDF courses are drafted under `dist/pdf-drafts`, reviewed by digest, then published and baked under `dist/pdf-courses`.

| Course | Folder | Status |
|---|---|---|
| Introduction to AI | `intro-to-ai/` | Draft: 15 lessons outlined, 3 scripted (`ai-1-1`, `ai-2-2`, `ai-3-1`) |
| Synthesis and Characterization of Materials | `synthesis-characterization/` | Draft: 17 lessons outlined and linked to lab stations and protocols, 1 scripted (`sc-0-1`, the lab introduction) |
| Neural Networks: From Farm Data to Hidden Space | `neural-networks-from-farms/` | Published: 3 narrated lessons covering the farm-yield problem, a perceptron's boundary, and activation functions; includes a draggable classifier and activation explorer |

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
| `widget` | `kind, props` | A live interactive overlay, e.g. the draggable perceptron boundary or the Linear/ReLU/tanh activation explorer |

**Timing.** `at` names a `[#marker]` in `say`. The op starts when the narration reaches that word. An op without `at` starts when the previous op ends. `dur` overrides the default duration in seconds.

**Carry-over.** A segment's optional `keep` list is checked at the start of that segment, so it can name only board objects created in earlier segments. Do not include IDs introduced by the segment's own `board` actions.

**Colours:** `ink` (default), `teal`, `amber`, `coral`, `muted`.

**Check types:** `mcq`, `multi`, `numeric` (with `tolerance`), `order` (drag to sequence), `sketch` (draw on the axes; graded by shape features), and `open` (graded by the local LLM against a `rubric`).
