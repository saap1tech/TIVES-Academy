# TIVES Academy Platform: improvement plan

*2026-11-29. Based on a full read of the current tree (41/41 tests pass on Node 22), a run of the app, an inspection of the cloned Najm repository at commit `fb1b4f0` (2026-10-06), and the workstation's local LLM and TTS setup.*

**Naming.** The **TIVES Academy Platform** (TIVES Academy for short) is the product. **Fahim** is its character: the 3D teacher who explains at the whiteboard, tutors Socratically and proctors in the lab.

---

## 0. The idea in one paragraph

Today TIVES has an excellent **virtual lab**, with Fahim as its 3D tutor. Next it becomes a **local-first learning platform**, the **TIVES Academy Platform**, built on **our own fork of Open edX** (§5), with Fahim as its teacher. It is built around one loop:

- **Learn.** Fahim teaches at an animated whiteboard. The voice comes from the workstation's TTS.
- **Practice.** The learner tries it with their own hands in the virtual lab.
- **Prove.** The learner passes the existing Protocol sign-offs.

The two starter courses show both ends of the loop:
- **Introduction to AI** is pure whiteboard teaching.
- **Synthesis and Characterization** walks the learner from the board into the lab and back. The learner's own measured data appears on Fahim's board.

---

## 1. Where the platform stands today

**Strong foundations to reuse:**

| Asset | Where | Reused for |
|---|---|---|
| Physical instrument models, samples with history, event log | `src/lab/instruments/*`, `log.ts`, `sample.ts` | Lab blocks inside lessons; evidence brought back to the board |
| Protocol engine: predicates, evaluator, faults, licences | `src/lab/protocols/*`, `web/protocols.js` | Graded capstones and certificates |
| Socratic engine, sketch features, hint ladder | `socratic.ts`, `sketch.ts`, `inquiry/` | Board checks (`sketch` type) and tutor policy gates |
| Fahim character: gaze, point, walk, eight-plus clips, proctor pose | `fahim.ts`, `mascot/build_guide.py` | The teacher at the board |
| Fixed-axis honest charts | `chart.ts` | Board plots of the learner's own runs |
| Loopback gateway with origin checks | `serve.py` | Pattern for the TIVES Gateway; remains the offline lab server |

**Gaps between this and a learning platform:**

1. **No content model.** There are no courses, lessons, objectives, progress or completion. The only "curriculum" is the station list in `web/labs.js`. *Closed by the Open edX fork (§5): courses, OLX structure, grading and completion.*
2. **No navigation shell.** One page switches `body[data-space]` between `home`, `room` and `bench`. `web/studio.js` (31 KB) and `web/protocols.js` (20 KB) are monolithic controllers, and there is no router. *Closed by the Open edX fork: the LMS, the MFEs and their routing become the shell.*
3. **The home screen is a dead end.** It offers two buttons: *Enter the lab* and *Talk to Fahim*. There is no dashboard, no "continue where you left off" and no catalogue. *Closed by the Open edX fork: the learner dashboard, rebuilt as the Campus.*
4. **The voice is the browser's.** Speech uses `speechSynthesis`, and the only remote model is Gemini (`serve.py`). Nothing reaches the workstation's Qwen3 or Kokoro.
5. **No teaching surface.** Fahim can only ask questions at a bench. He cannot *explain* something visually.
6. **Single-learner browser storage.** The notebook, attempts and licences live in `localStorage`, with no profiles and no instructor view. *Closed by the Open edX fork: accounts, roles, cohorts, gradebook and instructor dashboards.*
7. **The tutor isn't grounded.** Replies are canned scripts or ungrounded Gemini, with no retrieval and no citations.

The existing lab is not thrown away. It becomes a static bundle served by the platform, embedded in lessons by the `tives-lab` XBlock and still runnable on its own through `serve.py` for offline and development use.

---

## 2. The product: screens and flows

### 2.1 Information architecture

```
Home (Campus) ─┬─ Courses ── Course outline ── Classroom (lesson player) ──┐
               │                                   ▲          │ "Try it"   │
               │                                   └──────────┴─► Lab bench (existing)
               ├─ Lab (existing walkable room, station map, protocols)
               ├─ Me (progress, mastery, licences, certificates, notebook)
               └─ Studio (authoring, bake queue, analytics), staff role only
```

Every screen has a home inside the Open edX fork (§5):

| Screen | Open edX home |
|---|---|
| Campus | `frontend-app-learner-dashboard`, forked and redesigned |
| Courses, Course outline | Course catalogue plus the `frontend-app-learning` outline, restyled as a path through plugin slots |
| Classroom | A `frontend-app-learning` unit whose child is a `tives-board` XBlock, shown full-bleed |
| Lab | A standalone `/lab/:station` route on the platform, plus `tives-lab` XBlocks inside lessons |
| Me | Progress page, certificates and the lab notebook |
| Studio | Open edX Studio (CMS) and `frontend-app-authoring`, extended with the `tives-board` editor |

URLs are Open edX's own (`/learning/course/:courseKey/:sequence/:unit`). The `tives-board` player adds `#t=` and `#seg=` fragments, so every lesson moment is still a deep link: search results, citations and "resume" all land exactly.

### 2.2 Key screens

**Home (Campus).**
- Fahim greets the learner by name, in 3D, using the existing home renderer.
- One large **Continue** card resumes the exact segment, with a thumbnail of the board at that moment.
- Three doors: Courses, Lab and Licences.
- A "Today" strip offers a short review, the next lesson and an open lab task.
- AI status dots (LLM, TTS, Board, Tutor) appear quietly in a corner, as in the workstation's desktop assistant.

**Course outline.**
- Modules are drawn as a **path**. Each lesson is a node with a progress ring.
- Icons show what a lesson contains: board, check, lab or sign-off.
- Lab-linked lessons show which bench they open.
- Locked capstones show the licence they require.
- Selecting a lesson card opens the Classroom with a shared-element transition: the card expands into the board.

**Classroom (lesson player).** This is the centrepiece.
- **Layout:**
  - the board fills about 72 % of the view;
  - Fahim stands beside it in a small 3D canvas: he walks to the board, writes, points and turns to the learner;
  - a caption bar highlights the current sentence;
  - a timeline scrubber shows chapter ticks (segments) and amber diamonds for checks.
- **Controls:**
  - Space: play/pause; ←/→: ±10 s; speed 0.75–1.5×; C: captions; T: transcript drawer (searchable, click to seek); N: timestamped notes.
- **Raise hand (H, or say "Fahim…"):**
  - Fahim stops mid-sentence and turns to the learner.
  - He answers on a **scratch layer** of the same board, grounded in the course with a citation chip that seeks to the cited segment.
  - Then he offers *Back to the lesson*.
- **Select to ask.** Lasso any board element, for example the MSE formula, and choose *Explain this*, *Simpler*, *Example* or *Why?*
- **Board-native checks.** A question is written *onto the board*, and Fahim waits. The learner taps an option on the board, types a number, drags to order, or **sketches on the board's axes**. Sketches reuse `sketch.ts` features.
  - A wrong answer earns a Socratic probe from the lesson's misconception list, not the answer.
  - After two attempts the learner can choose "Show me".
- **Live widgets.** The board can embed interactives, e.g. dragging a line while the loss updates (`fit-line`) or a perceptron playground.
- **Try it in the lab.** A card states the goal ("Grow at 1000 °C; compare your coverage with your sketch").
  - The camera flies from the classroom door to the bench, and a goal chip and tour checklist appear.
  - When the run is saved, the learner returns to the board, where **their own run is plotted next to the lesson curve**.

**Me.**
- Mastery per course objective, shown as rings that fill from check evidence.
- Licences, certificates (rendered by Najm), the lab notebook, notes, and a review queue.

**Studio** (instructor and workstation operator).
- Course tree editor and segment editor with live board preview.
- "Draft with Fahim", grounded in the knowledge base.
- TTS voice preview, a bake queue showing per-segment render status, and a review/approve flow.
- Analytics: completion, check accuracy, frequent misconceptions, protocol pass rates.

### 2.3 UX principles (the "so smooth" part)

- **One motion language.**
  - Spring-based transitions, 180–320 ms; shared-element transitions between card, board and bench.
  - Fahim's movement is eased and never blocks content. He reuses `selectGuideSpot` occlusion scoring for the board as well.
- **Audio is the clock.** The board, captions and Fahim's gestures follow the audio playhead, never the reverse, so scrubbing, speed changes and pauses stay in sync for free.
- **Nothing waits silently.**
  - Generation shows Fahim "thinking", with the crest swirl from the existing Think clip, and streams the first sentence within about 1.5 s.
  - Loading states are skeletons of the actual layout.
- **The board is ink on glass.** Dark slate background with chalk-white, teal, amber and coral ink matching the lab's palette. Handwriting-style strokes for words, and clean geometry for math and plots.
- **Low text, high signal.** Narration carries the explanation, and the board carries only keywords, equations and drawings. This carries over the earlier "less text" rule.
- **Accessible by default.**
  - Captions are on by default and the full transcript is available.
  - Every board element has a text equivalent from its manifest, and keyboard paths cover every interaction.
  - Reduced motion skips camera moves and draw-on, giving instant reveals.
  - Board RTL layout is supported (§3.6).

---

## 3. The animated whiteboard, with Najm as its engine

### 3.1 What Najm actually is (verified from the clone at `fb1b4f0`)

| Fact | Evidence |
|---|---|
| A C# engine on .NET 10 (SDK 10.0.111). Skia via SkiaSharp 3.119.4, HarfBuzzSharp, Silk.NET for the desktop window. Native assets pinned to **Linux**. | `global.json`, `Directory.Packages.props` |
| **Landed:** `Scene` lifecycle, `Node2D`/`GroupNode`/`Drawable`, `ScreenLayer`/`WorldLayer2D`, `Camera2D`; `PathBuilder` (lines, quads, cubics, arcs, rects, ellipses, Catmull-Rom splines); `Paint` with gradients and **`StrokeDash`**; clip, opacity and blend; images. | `src/Najm.Core/Rendering`, `SceneGraph`, `PLAN.md` progress |
| **Choreography:** `Start(IEnumerator<Wait>)` coroutines; `Wait.Seconds/Until/For/NextFrame`; `Animate(setter, from, to, duration, Ease.OutCubic…)` | `Scheduling/Wait.cs`, `Runtime/Scene.cs:309-390`, `Utils/Ease.cs` |
| **Deterministic offline delivery:** `SkiaExport.Png(scene, path, at, fps)`, `SkiaOffline.Render` into `FrameSink.FfmpegPipe` (H.264 MP4), PNG sequences, and fixed-step replays that hash identically | `Najm.Skia/Delivery`, Orrery sample `Program.cs` |
| **Text:** `TextNode` with HarfBuzz shaping, including **RTL clusters**, and bundled Latin Modern. No line wrapping and no rich text yet. | `Najm.Lib/Text/TextNode.cs`, `PLAN.md` |
| **Not landed:** `TexNode` math (the CSharpMath route is proven but not built; the `latex → dvisvgm` "Full math" tier is specified and promoted), SVG/PDF writers (next on the critical path), glow/shadow effects, audio sync (M3), any **web/WASM host**. | `PLAN.md` progress, `ROADMAP.md`, `NAJM-TEXT.md` |
| **Status:** "quite WIP", public API not stable, not packaged, contributions not accepted. MIT licence. | `README.md` |

**Consequence.** Najm cannot run *inside* the browser today. It is, however, an excellent deterministic **renderer on the Linux workstation**, which is exactly where the LLM and TTS already live.

### 3.2 Design: one BoardScript, two renderers

```
lesson JSON ─► resolve timeline ◄── TTS timings (Kokoro)
                     │
          ┌──────────┴──────────────┐
          ▼                         ▼
  Najm Board Service           Live Board (browser, SVG)
  (workstation, C#)            · instant: LLM answers, scratch layer
  · authored lessons, baked    · interactive widgets and checks
  · MP4 + poster PNG +         · authoring preview
    manifest.json              · fallback when the workstation is offline
          │                         │
          └──────► Classroom player ◄┘   video below, live SVG overlay above,
                                         both slaved to the audio clock
```

- **BoardScript** (`courses/README.md`) is the single contract. Authors, the LLM and the Studio all produce it, and JSON Schema validates it.
- **Najm renders the authored, polished lessons**: deterministic, crisp, cached by content hash.
- **The Live Board** (about 1,000 lines of TS) renders the same ops as SVG for everything that must be instant or interactive. It uses `pathLength` plus `stroke-dashoffset` for draw-on and a locally vendored KaTeX for math.
- **The player stacks them.**
  - The Najm video is the base layer.
  - The Live Board overlay carries hit areas from the manifest (select-to-ask, accessibility text), widgets, checks and Fahim's scratch answers.

### 3.3 `Tives.Board`: the Najm adapter (C#, on the workstation)

The source lives in `board/Tives.Board/`. Najm is vendored as a git submodule at `board/vendor/najm`, **pinned to `fb1b4f0`**. All Najm API use stays inside this one project, so Najm's API churn is absorbed in one place.

| BoardScript op | Najm realisation |
|---|---|
| `line`, `arrow`, `circle`, `rect`, `path` | A custom `StrokeNode : Drawable` holding a `PathBuilder`. Draw-on animates `Paint.Stroke(… dash: StrokeDash)` offset from path length to 0 with `Animate(…, Ease.OutCubic)`. Path length comes from our own flattening, since Najm has no path measure. |
| `write` | A `TextNode`, revealed by an animated clip rectangle sweeping in reading direction (right to left for RTL), plus a slight per-word stagger. Handwriting is suggested by a handwriting font registered through the typesetter. |
| `math` | **Now:** MathJax (Node, at bake time) converts TeX into SVG glyph paths, which become `StrokeNode` fills drawn on. **Later:** switch to Najm's `TexNode` (fast, CSharpMath) when it lands, and the `dvisvgm` Full tier for display math. |
| `axes`, `plot` | An `AxesNode` (ticks with nice 1-2-5 steps, as in `chart.ts`) and a `PlotNode` (Catmull-Rom curves, dot markers, segments), drawn on point by point. |
| `graph` | A `GroupNode` of circle and arrow strokes with labels. |
| `highlight`, `ring` | A translucent rounded rect behind the target using `BlendMode`, or a hand-drawn ellipse stroke. |
| `move`, `fade`, `erase` | `Animate` on `Position` and `Opacity`. An erase sweeps a clip. |
| `camera` | `Camera2D` pan and zoom on a `WorldLayer2D` board. |
| `point` | Not drawn. Written to the manifest so the browser's Fahim gestures in sync. |

- **Timeline.** A single coroutine yields `Wait.Seconds` until each op's absolute start time. Those times come from the resolved timeline, which is TTS-timed.
- **Outputs per segment.**
  - `seg.mp4` from `SkiaOffline.Render` with `FrameSink.FfmpegPipe`, H.264 at 1600×900, 30 fps.
  - `poster.png` from `SkiaExport.Png(at: end)`.
  - `manifest.json` listing every element's id, kind, text equivalent, board-space bounding box, and appear/disappear times.
  - **When Najm's SVG writer lands:** also `keyframes/*.svg`, for crisp zoom and printable handouts.
- **Service.** `tives-board serve --port 8010`, with `POST /render` (script + timing) returning a job; `GET /jobs/:id` reports status and file URLs. The disk cache is keyed by `sha256(script, timing, najmCommit, fonts)`. Fixed-step rendering means a cache hit is exact.
- **Other things Najm renders well:**
  - course and lesson thumbnails;
  - **certificates**: PNG now, vector PDF once the writer lands;
  - short course trailers;
  - publication-style figures of a learner's lab runs for their notebook.

### 3.4 Sync: audio is the master clock

1. Kokoro synthesises each segment's narration. The gateway returns the audio plus timings.
   - Preferred: per-token timestamps from a `/tts/timed` endpoint added to the station's TTS server (Kokoro's pipeline can expose token timings for English).
   - Fallback: proportional estimates from character counts over the measured audio duration.
2. `[#marker]` positions in `say` are mapped to seconds, and every op's start time is fixed. This *resolved timeline* is what Najm renders, so the video already matches the speech.
3. In the browser, `audio.currentTime` drives `video.currentTime` (corrected when drift exceeds 80 ms), the Live Board overlay, captions and Fahim's gestures. Speed changes set both `playbackRate` values.

### 3.5 Parity and quality gates

- **Fixture parity test.** For 20 BoardScript fixtures, render Najm PNG frames at fixed times and Live Board rasters at the same times, then compare by structural similarity above a threshold. This keeps the two renderers visually the same language.
- **Pre-bake schema and lint checks:** coordinates on-board, ids unique, every `at` marker present in `say`, colours from the palette, text lengths within budget ("low text" rule).

### 3.6 Arabic and right-to-left text

Najm's HarfBuzz path already covers RTL clusters, but its bundled Latin Modern has no Arabic glyphs. Register an Arabic face, such as Noto Naskh Arabic (OFL), through the typesetter. BoardScript gains `dir: "rtl"`, which mirrors write-on sweeps and default alignment.

Kokoro's published voices do not include Arabic, so an Arabic course needs a second TTS engine on the station. Plan this as a pluggable voice backend in the gateway.

---

## 4. Local AI at the workstation

### 4.1 Topology

```
Learner browser ──► Open edX (Caddy) ──► LMS / Studio / MFEs (our forks, §5)
       │                                   · courses, XBlocks, grades, events
       │                                   · static lab bundle and baked board content
       │
       └──────────► TIVES Gateway (FastAPI, Tutor plugin container; Open edX JWT cookie)
                       │  /api/llm/*   ──────────────────────────────► LLM  :8008  Qwen3-8B-AWQ (OpenAI-compatible)
                       │  /api/tts/*   ──────────────────────────────► TTS  :8009  Kokoro-82M (/tts, /health)
                       │  /api/board/* ──────────────────────────────► Najm :8010  Tives.Board render service
                       └  /api/tutor/* ──────────────────────────────► Tutor:8011  RAG + grading + authoring (§6)
```

- **Authentication.** The gateway accepts only requests that carry a valid Open edX **JWT cookie**, the same token the MFEs use. That gives per-user identity, roles and quotas without a login system of our own.
- **Configuration.** Upstream hosts are Tutor settings (`TIVES_LLM_URL`, `TIVES_LLM_MODEL=Qwen3-8B-AWQ`, `TIVES_TTS_URL`, `TIVES_TTS_VOICE=af_heart`, `TIVES_NAJM_URL`, `TIVES_TUTOR_URL`). They form an allowlist and never come from the request.
- **Fallbacks.** Gemini remains an optional provider, and the built-in scripted tutor remains the offline fallback.
- **`serve.py`** stays, but only as the offline standalone lab and development server, with the same gateway routes behind its loopback origin checks. Progress and events belong to the LMS.

### 4.2 Gateway behaviour (ported from the desktop assistant's working pattern)

| Concern | Desktop assistant | TIVES Gateway |
|---|---|---|
| Identity | None (single desktop user) | Open edX JWT cookie on every request. Per-user rate limits and TTS quotas. Staff-only routes (bake, author) check the role claim. |
| Health | `GET /v1/models`, `GET /health` with `status == "ready"` | `GET /api/ai/status` probes all four services every 15 s and feeds the UI's status dots |
| LLM call | Blocking `POST /v1/chat/completions` with `chat_template_kwargs.enable_thinking=false`, then strip `<think>…</think>` | The same, but `stream: true` is relayed to the browser as **server-sent events**. `<think>` blocks are filtered on the fly. |
| TTS | `POST /tts {text, voice, speed}` returning WAV, played locally | Same request, **cached on disk** by `sha256(text, voice, speed)`, returned to the browser and played through Web Audio |
| Concurrency | One TTS at a time, guarded by a lock | A per-learner queue: at most two TTS requests in flight, with cancellation when the learner raises a hand |
| Errors | Connection error, timeout, HTTP error | The same three classes, mapped to calm in-UI states ("Fahim's voice is offline. Captions continue.") and graceful fallbacks |

### 4.3 Low-latency speaking

LLM token stream
→ sentence segmenter (splits on `.?!`, never inside numbers or formulas)
→ TTS per sentence, pipelined
→ a **gapless** Web Audio queue.

- Captions highlight the sentence that is playing.
- Fahim's head and crest pulse from an `AnalyserNode` RMS envelope of the real audio. This replaces the `boundary`-event beat used with browser speech.
- **Barge-in:** raising a hand or speaking stops playback, aborts the stream and cancels queued TTS.
- **Target:** first audible word within 1.5 s of the question on the station's GPU.

### 4.4 Structured "teaching turns"

For live answers the LLM must produce a **teaching turn**, not prose:

```json
{"say": ["…", "…"], "board": [ {BoardScript op} ], "check": {optional}, "cite": ["ai-2-2#s4"]}
```

- The request uses the server's **JSON-schema structured output** (`response_format: {type: "json_schema"}`; vLLM and SGLang support it).
- A validator plus a one-shot repair pass handle bad output. Plain prose is the last fallback.
- An 8B model is reliable at small schemas, so the op vocabulary for live turns is a deliberate subset: `write`, `math`, `arrow`, `axes`, `plot`, `highlight`, `point`.

### 4.5 Model roles and the policy split

| Role | Input | Output | Policy enforced by code, not the prompt |
|---|---|---|---|
| **Lecturer** | Question, lesson context, retrieved chunks | Teaching turn | Op subset, board-region budget, citation required |
| **Socratic tutor** | Learner answer, misconception list, stage | One question | Hint ladder and the "tell me only after two attempts" gate stay in `socratic.ts` |
| **Grader** | Open answer, rubric, retrieved evidence | Per-criterion pass/fail plus quoted evidence | Shown as feedback, never as an opaque score. Low confidence goes to the instructor queue. |
| **Lab coach** | Instrument snapshot, event log, protocol | One question | Silent in Protocol tier, as today |
| **Author assistant** (Studio) | Objectives plus sources | Draft lesson JSON | Always lands as `status: "draft"`. A human approves before baking. |

---

## 5. Platform core: our fork of Open edX

The TIVES Academy Platform does not reinvent an LMS. We **download the Open edX source, fork it, and edit it** so that it serves the platform: the whiteboard classroom, the virtual lab, the protocol sign-offs and the local AI. Open edX brings accounts, roles, course structure, grading, completion, certificates, analytics, i18n with RTL, and a mature authoring tool. We add what makes TIVES different.

### 5.1 What we take and pin

| Source | Fork | Why |
|---|---|---|
| `openedx/edx-platform` (LMS and Studio/CMS, Django) | `tives-edx-platform`, branch `tives/verawood` cut from the `release/verawood.N` tag | The core. Verawood (2026-07-30) is the current named release. Willow is due around December 2026. |
| `openedx/frontend-app-learning` | `tives-frontend-app-learning` | Classroom unit layout, path-style outline |
| `openedx/frontend-app-learner-dashboard` | `tives-frontend-app-learner-dashboard` | Becomes the Campus home |
| `openedx/frontend-app-authoring` | `tives-frontend-app-authoring` | Board editor, "Draft with Fahim", Bake action |
| Header and footer components | Forked only if plugin slots are not enough | Branding |

- **Deployment with Tutor**, the Open edX distribution, at the major version that matches Verawood (to be confirmed at P0). Tutor's repository and version settings point the LMS, CMS and MFE images at our forks.
- **Development:** `tutor dev` with `tutor mounts` for live editing of the forked code.
- **Every fork is a git submodule under `openedx/`**, pinned by commit, like Najm.

### 5.2 How we edit it

We do change Open edX's own code. But each change goes in the **lowest layer that can carry it**, so the six-monthly upgrade to the next named release stays a rebase, not a rewrite:

1. **Theme and branding.** A comprehensive theme plus MFE brand package: the TIVES name, slate-and-chalk palette, fonts and RTL.
2. **Tutor plugin** `tutor-plugin-tives`. It adds our services (gateway, board, tutor), settings and config patches.
3. **Our XBlocks**: `tives-board`, `tives-lab` and `tives-protocol` (§5.3).
4. **Open edX Filters and Events hooks**, plus a Django plugin app `tives_platform`, for behaviour around enrolment, grading, publishing and certificates.
5. **Frontend Plugin Framework slots** in the MFEs.
6. **Direct patches** to `edx-platform` or MFE code, only when layers 1–5 can't do it.

Each layer-6 change is one commit on a `tives/*` branch, listed in `openedx/PATCHES.md` with its reason and the test that covers it.

### 5.3 What we change and add

| Need | Open edX realisation |
|---|---|
| **Whiteboard classroom** (§2.2, §3) | **`tives-board` XBlock.** `student_view` mounts the classroom player: Najm video, Live Board overlay, captions, checks and the Fahim canvas. `studio_view` is the segment editor with live preview. Board checks publish scores to the gradebook. |
| **Virtual lab inside lessons** (§8) | **`tives-lab` XBlock.** It embeds the existing lab bundle with a station, mode, goal and tour. Saved runs and tour completion come back through XBlock handlers, so the next board segment can plot the learner's data. |
| **Capstone sign-offs** | **`tives-protocol` XBlock.** It wraps the existing protocol engine. A pass sets the grade and unlocks the certificate. |
| **Content model** | Course → **chapter**; module → **sequential**; lesson → **vertical** holding a `tives-board` block, plus a `tives-lab` block where the lesson links to the lab. Objectives map to Open edX learning outcomes and tags. `tools/json2olx.py` converts `courses/*.json` into an OLX course tarball that Studio imports. Authoring then continues in Studio. |
| **Progress, grading, completion** | Native gradebook, per-course grading policy (checks, lab tasks, capstone) and the completion API |
| **Events and analytics** | `event-routing-backends` emit **xAPI** statements, including ours: segment watched, hand raised, lab step done, protocol passed. **Aspects** (ClickHouse and Superset) gives instructors their analytics. |
| **Mastery and review** | pyBKT stays in the tutor service (§6.1), fed by Open edX events through an Events hook. It drives the review deck and the next-lesson recommendation. |
| **Certificates** | Native course certificates with a TIVES template. The artwork and PDF are rendered by Najm. |
| **Users and roles** | Native accounts, learner, course staff and instructor roles, and cohorts. This settles the multi-user and login work. |
| **Campus home** (§2.2) | The forked learner dashboard: Continue card, three doors, Today strip and AI status dots |
| **Course path** | Plugin slots in `frontend-app-learning` restyle the outline as a path of lesson nodes with progress rings |
| **Full-bleed classroom** | Layer-6 patch in `frontend-app-learning`: hide sequence navigation and chrome for units whose only child is a `tives-board` |
| **Studio** (§2.2) | Open edX Studio and the authoring MFE, extended with the `tives-board` editor, a **Draft with Fahim** panel (a plugin slot that calls the tutor's `/author`), and **Bake on publish** (an Events hook that queues the Najm render) |
| **Existing lab data** | Notebook, attempts and licences in `localStorage` migrate into XBlock user state on first sign-in |
| **Arabic** | Open edX's existing RTL support and Arabic translations, plus the board's RTL (§3.6) |

### 5.4 Licence and footprint

- **Licence.** `edx-platform` is **AGPL-3.0**. When we modify it and serve it over a network, we must offer learners the corresponding source. Our features live in separately packaged XBlocks and plugins, which keeps that obligation to the core patches.
- **Footprint.** A Tutor stack needs several CPU cores and roughly 8–16 GB of RAM. It runs MySQL, MongoDB, Redis, Meilisearch, Caddy, LMS and CMS workers and the MFEs, plus ClickHouse and Superset for Aspects. Next to the GPU models on the workstation, capacity must be checked before P0 (§14).

---

## 6. Knowledge layer at the workstation: RAG and an open-source tutor

The lessons are drafts. Final content will be produced and reviewed at the workstation. My recommendation is a **thin TIVES Tutor Service**, plus **DeepTutor as the staff knowledge and authoring companion**.

### 6.1 TIVES Tutor Service (recommended core; Python/FastAPI, port 8011)

| Part | Choice | Why |
|---|---|---|
| Generator | The existing Qwen3-8B-AWQ at :8008 | Already running. Supports structured outputs. |
| Embeddings | **BAAI/bge-m3**, served by the same inference stack (an embedding task) or by text-embeddings-inference | Multilingual, including Arabic. Gives dense and sparse vectors for hybrid search. |
| Reranker | **bge-reranker-v2-m3** | A large precision gain for small top-k on an 8B generator |
| Vector store | **Qdrant** in Docker (hybrid dense plus sparse, payload filters) | Filters by course, lesson, objective and language |
| Corpus | Course JSON segments (narration, board text, checks), glossary, lab model notes (`src/` docs, README tables), protocol cards, plus curated open textbooks with compatible licences, cited in answers | Answers cite `lesson#segment`, which the player turns into a seek chip |
| Chunking | One chunk per **segment**, with metadata (course, lesson, objective, segment, language). Book chunks are about 400 tokens with headings. | Retrieval aligns with what the player can show |
| Mastery | **pyBKT** (MIT) over check results | Open, documented knowledge tracing |
| Endpoints | `/retrieve`, `/teach` (teaching turn), `/grade` (rubric), `/author` (draft lesson), `/mastery` | One small service, each endpoint testable |

**Why build this thin layer instead of adopting a full tutor as the backend?** The platform needs things off-the-shelf tutors don't provide:
- BoardScript output;
- a Socratic gate enforced in code;
- lab-state context;
- citations that seek the player.

A few hundred lines of retrieval and prompting on top of mature parts (Qdrant, bge-m3, pyBKT) keeps those guarantees.

### 6.2 DeepTutor at the station (recommended for staff and authoring)

[DeepTutor](https://github.com/HKUDS/DeepTutor) is an Apache-2.0, agent-native tutoring framework. Its knowledge hub ingests PDFs, Markdown and text, and its retrieval backends include LightRAG, FAISS and GraphRAG. It installs with Docker or pip.

Use it as the **authors' workbench**: build knowledge bases from course sources, generate question banks, and draft explanations. A small converter then exports these into the lesson JSON format as `status: "draft"`. Keep it out of the learner path at first.

*To verify on the station:* that it accepts our local OpenAI-compatible endpoint (I found no explicit vLLM documentation).

### 6.3 Optional staff tools

- **Open WebUI**, pointed at the same LLM, for staff to chat with documents.
- **OATutor**'s hint and scaffold model (MIT, React) as design reference for check feedback.

### 6.4 Tutor quality gates

A per-course evaluation set of about 100 questions with gold citations. A model or prompt change ships only if it meets all of these:
- citation accuracy of at least 90 %;
- groundedness, judged by an LLM, of at least 90 %;
- Socratic compliance of 100 % (no answers revealed before the gate);
- JSON validity of at least 98 % after repair.

---

## 7. Starter courses (drafts, in `courses/`)

| Course | Scope | Scripted drafts |
|---|---|---|
| **Introduction to AI** (`intro-to-ai`) | 5 modules, 15 lessons: what AI is → learning from data (loss, gradient descent) → neural networks → language models → using AI well; ends with "AI in the materials lab" | `ai-1-1` intelligence (perceive, decide, act, learn; AI ⊃ ML ⊃ DL); `ai-2-2` fitting a line (residuals, MSE: L ≈ 6.06 vs 0.02, drag-the-line widget); `ai-3-1` perceptron (AND with b = −1.5, OR with b = −0.5, XOR puzzle) |
| **Synthesis and Characterization** (`synthesis-characterization`) | 5 modules, 17 lessons: lab and safety → structure → synthesis (vacuum, CVD, ALD) → characterization (XRD, Raman, UV–Vis, FTIR, SEM) → capstones using the existing protocols `cvd-raman-01` and `unknown-01` | `sc-0-1` "Your first walk through the lab": make-it/prove-it, overhead map of the stations, a sample's journey from CVD to Raman, "speed up time but never skip a step", then a **guided lab tour block** (walk, gloves, pick up foil, set 60×) |

Every lesson links its checks to objectives. Lab-linked lessons name their station and mode. The drafts exist to drive the player and the bake pipeline; the workstation pipeline (§6) replaces them.

---

## 8. Bridging lessons and the lab

- **`lab` blocks** open a station in a set mode, with a goal chip.
- **`tour` blocks** contain steps whose `done` conditions are predicates over the existing `EventLog`, using the protocol `predicates.ts` vocabulary, e.g. `event:gloves:cvd` or `clock:60`.
- **Evidence returns to the board.** When the learner saves a run, the lesson's next segment can plot `runs.cvd.points` next to the taught curve. Fahim can then refer to it: "Your plateau came earlier than mine. What was different?"
- **The lab can send the learner back.** A failed protocol debrief offers a "Review on the board" link to the lesson segment that teaches the missed step, using deviation → objective mapping.
- **Capstones are protocols.** A passed sign-off marks the capstone complete and feeds the course grade and certificate.

---

## 9. Fahim as a teacher

- **New clips** in `build_guide.py`: `WriteBoard` (marker arm), `PointBoard` (reuses arm aim towards a board-space target), `TurnToStudent`, `ExplainOpenHands`, `WaitForAnswer` (patient idle), `Encourage`. Plus a marker prop.
- **Gesture sources.** `point` ops and write starts in the resolved timeline schedule gestures 300 ms ahead, so the hand arrives as the ink starts.
- **Voice persona.** The Kokoro voice is chosen per course in Settings; the default is `af_heart`, with all nine voices listed.
- **Speech-driven motion** from the audio envelope (§4.3).
- **The proctor stays silent** in Protocol tier, as now.

---

## 10. Engineering changes

**Repository layout (target):**

```
openedx/        the Open edX side of the platform
  edx-platform/                    submodule: tives-edx-platform @ tives/verawood
  frontend-app-learning/           submodule: forked MFE (classroom unit, path outline)
  frontend-app-learner-dashboard/  submodule: forked MFE (Campus)
  frontend-app-authoring/          submodule: forked MFE (board editor, Draft with Fahim, Bake)
  tutor-plugin-tives/              Tutor plugin: gateway, board and tutor services, settings, patches
  theme/                           comprehensive theme and MFE brand package (TIVES)
  PATCHES.md                       every direct core patch, with reason and test
xblocks/        tives-board, tives-lab, tives-protocol (pip packages)
src/board/      BoardScript types and schema, timeline resolver, Live Board SVG renderer, widgets (the tives-board player)
src/lab/        unchanged engine; exposes a LabAPI (openBench, setMode, onRun, tour predicates) for tives-lab
board/          Tives.Board (C#) + vendor/najm submodule @ fb1b4f0 + fixtures + run script
gateway/        TIVES Gateway (FastAPI): LLM SSE, TTS cache, board and tutor proxies, JWT auth
tutor/          FastAPI tutor service (RAG, grading, authoring, pyBKT), docker-compose with Qdrant
courses/        authored JSON (drafts now)
tools/          json2olx.py (courses → OLX tarball), bake.py (TTS → timing → Najm render), content lint
```

- **UI layer.** Changes inside the MFEs are **React**, because that is Open edX's frontend stack. The board player and the lab stay **framework-free TypeScript**, so the same bundles run inside the XBlocks and in the standalone lab. `web/studio.js` and `web/protocols.js` are split into `src/lab/` and `src/board/` modules over time.
- **Build.** New rolldown entries for the board player and the XBlock frontends. The lab bundle (`room.js`, 765 KB) is lazy-loaded only when a `tives-lab` block or the lab route opens. XBlock packages ship the built assets.
- **serve.py** stays standard-library only, as the offline lab and development server. It reuses the gateway's routing rules.

---

## 11. Phases and exit criteria

| Phase | Builds | Exit criterion |
|---|---|---|
| **P0 Foundation** | Download and fork `edx-platform` and the three MFEs at Verawood. Tutor stack on the chosen host with the TIVES theme and naming. `tutor-plugin-tives` skeleton. TIVES Gateway with JWT auth (LLM SSE, TTS cache, status dots). `tools/json2olx.py`; both draft courses imported into Studio. | Both draft courses appear on the dashboard for a signed-in learner. A sentence streams from Qwen3 and is spoken by Kokoro through the gateway, and an unauthenticated request is refused. |
| **P1 Classroom MVP** | `tives-board` XBlock: timeline resolver, Live Board (all v0 ops, KaTeX), audio-clock sync, captions and transcript, board checks (mcq, numeric, order, sketch) graded into the gradebook, `fit-line` and perceptron widgets, Fahim teaching clips. Full-bleed unit patch in `frontend-app-learning`. | `ai-2-2` plays end to end with checks and widget. Its check scores show in the gradebook, and resume lands on the exact segment. |
| **P2 Najm board** | `Tives.Board` adapter and service on the workstation, MathJax-path math, the `tools/bake.py` pipeline, **Bake on Studio publish**, parity tests, player video base layer with live overlay | `ai-1-1` and `sc-0-1` bake to MP4, poster and manifest on the station, play in sync, and pass parity tests. A cache hit renders nothing. |
| **P3 Live teaching** | Tutor service (Qdrant, bge-m3, reranker), teaching turns with structured output, raise hand, select-to-ask, open-answer grading | The tutor eval gates in §6.4 pass. Raise-hand answers start speaking in 1.5 s or less. |
| **P4 Lab bridge** | `tives-lab` XBlock (lab and tour blocks, learner data on the board, review links from debriefs), `tives-protocol` XBlock for capstones, native certificates with Najm artwork, `localStorage` migration | `sc-0-1` → CVD tour → back to the board with the learner's run plotted. The capstone pass issues a certificate. |
| **P5 Studio, Campus and adaptivity** | `tives-board` `studio_view` editor and preview, the Draft with Fahim slot, the DeepTutor → OLX converter, the Campus dashboard fork and path outline, Aspects analytics, pyBKT mastery and review deck | An author drafts, reviews and bakes a new lesson in Studio without touching JSON by hand. |
| **P6 Reach and upgrade** | Arabic (RTL board, Arabic font, second TTS), performance and accessibility audit, and a **rehearsed rebase of every fork onto the next named release** (Willow) | One Arabic lesson plays correctly. The `PATCHES.md` series applies to Willow with all tests green. |

Multi-user accounts, login and roles no longer need a phase of their own: Open edX provides them from P0.

---

## 12. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Najm's API churns; the project is WIP and closed to contributions | High | Pin to `fb1b4f0`. All usage sits in one adapter project. Fork if a fix is needed. The Live Board is a complete fallback renderer. |
| Najm math is not yet available | Certain (today) | MathJax → SVG paths at bake time. Switch to `TexNode` and `dvisvgm` when they land. |
| An 8B model emits invalid BoardScript | Medium | JSON-schema structured output, a small op subset for live turns, a validator with repair, prose fallback |
| Latency on raise-hand | Medium | Streaming, sentence pipelining, warm TTS, cached common answers |
| Draft content is inaccurate | Medium | Drafts are labelled. A RAG-grounded authoring pipeline and human approval come before any bake. |
| Scope creep | Medium (Open edX covers the LMS basics) | Phase gates. Each phase ships something usable, and P1 doesn't need Najm. |
| No Arabic voice in Kokoro | Certain | A pluggable TTS backend in the gateway |
| Fork drift: Open edX ships a named release every six months | High | Layered customisation (§5.2), every core patch listed in `PATCHES.md` with a test, and a rebase rehearsal each release (P6) |
| AGPL-3.0 obligation on the modified `edx-platform` | Certain | Publish the forks' source to learners. Keep TIVES features in separately packaged XBlocks and plugins. |
| The Open edX stack competes with the GPU models for workstation resources | Medium | Capacity check before P0. Option to run the Tutor stack on a separate server and keep the workstation for models and Najm. |

---

## 13. Verification

- **Unit:** BoardScript schema and lint, timeline resolver (marker → time), the sentence segmenter, gateway SSE relay (including `<think>` stripping across chunk boundaries), TTS cache keys, grading mapping, tour predicates.
- **XBlocks:** unit tests for `tives-board`, `tives-lab` and `tives-protocol` in the XBlock workbench (views render, handlers save state, scores publish).
- **Content:** `json2olx` round trip: convert, import into Studio, export, and diff against the source.
- **Integration (station):**
  - gateway ↔ Qwen3: streaming, cancellation, error classes;
  - gateway ↔ Kokoro: WAV validity, caching;
  - gateway refuses requests without a valid Open edX JWT;
  - a board check answered in the LMS appears in the gradebook, and its xAPI statement reaches Aspects;
  - bake of fixtures through Najm, with byte-identical re-renders.
- **Upgrade:** the fork test suites pass on `tives/verawood`, and again after each rebase onto a new named release.
- **Parity:** Najm frames compared with Live Board frames for 20 fixtures.
- **End to end (browser):**
  - play `ai-2-2`, answer all checks, use the widget, reload, and resume;
  - run `sc-0-1` through the tour and confirm the run comes back to the board;
  - raise a hand mid-sentence and confirm audio stops within 150 ms and the answer cites a segment.
- **Tutor evaluation:** the §6.4 gates on every model or prompt change.

---

## 14. Decisions for you

1. **Najm path.** Recommended: **video baked on the workstation plus a live SVG overlay**, upgrading to Najm SVG and WASM when they land. The alternative is waiting for Najm's web host, which blocks the classroom indefinitely.
2. **Open edX hosting.** Does the Tutor stack run on the workstation beside the models, or on a separate server that calls the workstation? The workstation is simpler; a separate server avoids competing with the GPU models for RAM (§5.4).
3. **Language.** English first, or Arabic from the start? Arabic needs a second TTS engine and an Arabic board font.
4. **Analytics scope.** Install Aspects from P0, which is heavier (ClickHouse and Superset), or add it in P5 when instructor analytics are needed (recommended).

## Sources

- Najm repository (cloned and inspected): https://github.com/XMinty77/Najm at `fb1b4f0`; specifically `README.md`, `PLAN.md`, `docsref/ROADMAP.md`, `docsref/NAJM-TEXT.md`, `Directory.Packages.props`, `src/Najm.Core/Runtime/Scene.cs`, `src/Najm.Core/Scheduling/Wait.cs`, `src/Najm.Skia/Delivery/*`, `samples/Najm.Samples.Orrery/*`
- Open edX: [edx-platform repository (AGPL-3.0)](https://github.com/openedx/edx-platform) · [Verawood release notes](https://docs.openedx.org/en/latest/community/release_notes/verawood.html) · [Named release branches and tags](https://docs.openedx.org/en/latest/community/release_notes/named_release_branches_and_tags.html) · [Tutor documentation](https://docs.tutor.edly.io/) · [XBlock documentation](https://docs.openedx.org/projects/xblock/en/latest/) · [Frontend Plugin Framework](https://github.com/openedx/frontend-plugin-framework) · [Aspects analytics](https://docs.openedx.org/projects/openedx-aspects/en/latest/)
- [DeepTutor (HKUDS)](https://github.com/HKUDS/DeepTutor) · [DeepTutor technical report](https://arxiv.org/pdf/2604.26962) · [deeptutor on PyPI](https://pypi.org/project/deeptutor)
- [OATutor (CAHLR)](https://github.com/CAHLR/OATutor) · [pyBKT paper](https://arxiv.org/pdf/2105.00385)
- [Self-hosted RAG landscape (Onyx)](https://onyx.app/insights/self-hosted-rag) · [Chroma vs Qdrant vs Weaviate (2026)](https://dev.to/jovan_chan_9500711396d4e6/chroma-vs-qdrant-vs-weaviate-2026-4f2j) · [Open WebUI vs AnythingLLM vs PrivateGPT](https://www.promptquorum.com/power-local-llm/anythingllm-vs-privategpt-vs-openwebui-rag)
- The workstation's desktop assistant (pasted): endpoints `:8008/v1/chat/completions`, `:8008/v1/models`, `:8009/tts`, `:8009/health`; model `Qwen3-8B-AWQ`; Kokoro voices
