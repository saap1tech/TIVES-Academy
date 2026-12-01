# Fahim: second-pass review and next-edits plan

*Reviewed 2026-11-26 against the current tree. All 14 tests pass on Node 22. The build in `web/assets/room.js` matches the source. I ran the app in a browser through the CVD bench (gloves, foil, boat, prediction, chat) and the XRD bench.*

## Where things stand

The first plan mostly landed, and the lab is a different product now:
- Benches are in-world.
- Parts are actually clicked, held and dragged (`src/lab/interact.ts`).
- Samples carry their history (`src/lab/sample.ts`).
- The clock runs at 1×/10×/60×.
- Displays live on the instruments themselves (`src/lab/screens.ts`).
- Charts use fixed axes, recorded points and noise (`src/lab/chart.ts`).
- Fahim walks, points and reacts (`src/lab/fahim.ts`).
- The Socratic engine gates "tell me" (`src/lab/socratic.ts`).

The remaining problems are about **feel**, **freedom** and **depth**:
- Interactions work, but they snap and jump instead of feeling physical.
- The learner can only do what each hotspot allows.
- Seven of the eleven stations still run through one generic `Other` class.
- There is no way to prove you can run an instrument **alone**.

---

## 1. Gaps and issues found

Severity: 🔴 breaks immersion or learning · 🟠 clearly weak · 🟡 polish

### Feel and smoothness
| # | Sev | Issue | Where |
|---|---|---|---|
| 1 | 🔴 | **Parts jump to their value.** `setPart()` writes the exact pose every frame. There is no damping, inertia, detent click or end-stop bump, so lids, valves and doors teleport. | `interact.ts:13`, `room.ts:559` |
| 2 | 🔴 | **Drags don't track the hand.** Linear drag is a screen-projection heuristic (`delta/72px`). Rotary uses atan2 only on the z-axis past 13 px, otherwise `(dx-dy)/145`. The handle drifts away from the cursor. | `interact.ts:153-183` |
| 3 | 🔴 | **Every click on a dial pops a 2D slider.** `up()` returns the spot and then `showDial()` runs. Turning a knob in 3D always ends in a HUD slider. | `room.ts:491-494` |
| 4 | 🔴 | **The held sample is huge.** The foil is drawn full-size 0.54 m from the camera. It reads as a wooden board covering a quarter of the screen, with no tweezers or glove. | `hands.ts` grip `(.22,-.20,-.54)` |
| 5 | 🟠 | **Placing a sample means clicking a socket.** There is no drag-and-drop, no ghost preview, and no setting an item down on the bench. You cannot put things anywhere. | `room.ts:231` |
| 6 | 🟠 | **Bench strafe orbits.** The camera lerps to a strafed base while still looking at `selected.look`. Moving sideways swings the view, and the speed is slow (0.98/s). There is no pan and no close-up macro view. | `room.ts:704-715` |
| 7 | 🔴 | **The bench placard fills the bottom third** of the bench view ("Graphene CVD", "X-ray diffraction"). | `room.ts:274` |
| 8 | 🔴 | **Fahim blocks the work.** At a bench Fahim stands at the `side=1` end, which on CVD is exactly where the boat rail, gauge, pump and vent are. On XRD Fahim floats on the bench top (`elevation=.46`). In the room Fahim spawns about 1 m from the camera and fills a quarter of the view. | `room.ts:621-640`, `shirt` spawn |
| 9 | 🔴 | **Knobs are unlabelled.** XRD has seven identical black knobs, and other benches use generic `controlPart` boxes. A value is visible only on hover. Real panels are engraved, have scale rings and show readouts. | `rigs.ts:184`, `xrd.ts` controls |
| 10 | 🟠 | **The process is hidden.** The boat vanishes into a closed furnace. There is no visible tube or view-port and no glow on the foil. You cannot *see* the growth. | CVD model |
| 11 | 🟠 | **There is no Reset bench.** The only way back to a clean instrument is reloading the page. | `studio.js` |
| 12 | 🟠 | **Floating panels overlap again.** Clipboard, result sheet, chat and Fahim's bubble together cover about 60 % of the bench view. | `studio.css` |
| 13 | 🟡 | **Cylinders sit on the bench top.** They should be floor-standing, chained cylinders with regulators. | `room.ts:111` |

### Freedom and consequences
| # | Sev | Issue |
|---|---|---|
| 14 | 🔴 | **PPE has no effect.** Foil can be handled without gloves and nothing happens. It should leave fingerprint contamination (more nucleation, higher D band). Goggles likewise only block Raman acquisition and have no other consequence. |
| 15 | 🟠 | **Few mistakes are possible.** CVD has good ones (air leak, hot vent, anneal). The other stations mostly *block* (`message='Check…'`) instead of letting the learner err. |
| 16 | 🟠 | **There's no sample inventory.** Raman offers only the latest stored foil (`storedFoil()`). There is no rack, no labels on physical samples, no way to carry two, and no storage box. |
| 17 | 🟠 | **Long processes are impractical.** Thermal at 14 d × 60× takes 5.6 real hours. The clock needs ×600/×3600 or a "skip to end" time-lapse. |

### Station depth
| # | Sev | Issue |
|---|---|---|
| 18 | 🔴 | **Seven stations reveal a precomputed curve.** ALD, FTIR, UV–Vis, solar, wind, battery and thermal run through `Other`. UV–Vis, solar and battery push `desired[cursor]` points with no noise and no physics during the run. Controls are generic boxes on a strip at `bench(x)`. |
| 19 | 🟠 | **Missing dynamics.** Wind has no rotor spin-up inertia. Solar has no lamp warm-up or module heating. Battery has no rest or relaxation. FTIR and UV–Vis have no reference drift. |

### Socratic tutor
| # | Sev | Issue |
|---|---|---|
| 20 | 🔴 | **Canned and context-blind.** "Because it grows at a constant rate" gets "Which control could test your prediction?" Misconceptions are checked only after measurement (`socratic.ts` reply). |
| 21 | 🟠 | **The sketch is never analysed.** A straight line starting at 22 % at t = 0 is never questioned ("What covers the copper before methane flows?"). |
| 22 | 🟠 | **The ↑ / → / ↓ prediction is ambiguous.** It never says which change it refers to. |
| 23 | 🟡 | **The first question appears twice** in the chat: once from the thread hello and once from `Predict`. |

### Tests
| # | Sev | Issue |
|---|---|---|
| 24 | 🟠 | Tests cover the models but not interactions, layout or full procedures. Nothing would catch a "Fahim blocks the boat" regression. |

---

## 2. New feature: Protocol Mode (independent experiments)

**The idea.** Today the clipboard is a full recipe, Fahim points at the next part, and every hover names the control. That is *structured inquiry*. It is good for learning, but it never shows whether the learner can run the instrument alone. Real labs answer that with a **sign-off**: you run the SOP while a supervisor watches silently, and only then do you get independent access.

### 2.1 Four tiers (inquiry levels with fading support)

Based on Banchi & Bell's four levels of inquiry and OSPE-style checklist assessment:

| Tier | Name | What the learner gets | Fahim's role |
|---|---|---|---|
| 1 | **Learn** (today) | Clipboard SOP, pointing, hover labels, Socratic prompts | Tutor |
| 2 | **Practice** | Parameters only. The SOP opens on request, and each peek is logged. Hover labels stay on. | Speaks only on safety and on request |
| 3 | **Protocol** (sign-off) | A protocol card (objective, parameters, acceptance criteria). **No steps, no pointing, no hints.** Labels can be turned off. | **Silent proctor** with a clipboard prop who takes notes. Steps in only on a critical-safety stop. |
| 4 | **Challenge** | A goal only. You design the method. | Debriefs afterwards |

Challenge variants:
- **Target recipe.** For example: "Graphene with coverage ≥ 95 % and 2D/G ≥ 2, using ≤ 60 sim-min of furnace time."
- **Unknown sample.** Vial "X": identify its phase, crystallite size and band gap using XRD, UV–Vis and Raman.
- **Troubleshooting.** An injected fault to diagnose and fix:
  - CVD base pressure stuck at 5 kPa (worn cap gasket);
  - a miscalibrated MFC;
  - an XRD sample-height error;
  - a dirty FTIR crystal;
  - a stale UV–Vis reference.

### 2.2 Flow

1. **Pick a protocol.** Use the new *Protocols* binder or terminal at the lab entrance, or the bench's mode chip. Each card shows the station(s), tier, time budget and the licence it grants.
2. **Pre-lab (optional; required for Challenge).**
   - Order the step cards by drag.
   - Predict the outcome.
   - Write the hypothesis the run will test.
   - This doubles as Socratic elicitation.
3. **Run.** Minimal HUD: protocol card (parameters only), sim timer, notebook-entry button, **Submit run** and **Abort**. No clipboard. Consequences play out in full.
4. **Record.** Some protocols require notebook entries, such as base pressure, growth temperature and the measured FWHM. These are auto-checked against the true logged values within a tolerance.
5. **Report.**
   - The learner gives a claim, evidence and reasoning.
   - They pick the data point(s) that support the claim on their own chart.
   - They answer one interpretation question.
6. **Debrief.**
   - A **timeline** shows the learner's actions against the reference protocol, with deviations flagged red (critical) or amber.
   - Clicking a flag **replays** the moment: camera pose plus instrument snapshot.
   - Fahim then runs a Socratic debrief on the one or two most important deviations. Example: "At 12:40 you opened CH₄ at 4 kPa. What was still in the tube?"
7. **Licence.**
   - Passing earns an **instrument licence**. It shows in the notebook, on the bench sign and on the bracelet OLED.
   - The licence unlocks Challenge-tier protocols for that instrument.

**Anti-memorisation.**
- Each attempt randomises parameters within ranges (setpoint 960–1020 °C, time 8–20 min) and sample properties (seeded).
- Every run therefore has a different correct result.
- Memorised numbers are useless. Only understanding transfers.

### 2.3 Scoring (OSPE-style weighted checklist)

| Dimension | Example evidence from the event log |
|---|---|
| **Critical steps** (pass/fail gates) | Vacuum below 1 kPa *before* any gas flow. Never vent above 200 °C. XRD doors closed before the shutter opens. |
| **Procedure** | Required steps present. Partial-order constraints met. **Several valid orders are allowed.** |
| **Safety & PPE** | Gloves before handling foil, goggles before the laser, no hot venting. |
| **Data quality** | Raman focus sharpness. XRD counts/SNR versus the time spent. Coverage reached. |
| **Records** | Notebook values within tolerance of logged truth. |
| **Interpretation** | Report claim consistent with the learner's *own* data. |
| **Efficiency** (informational) | Sim time, gas used, real time, SOP peeks. |

Results show as pass/fail plus a per-dimension breakdown, not a single opaque score. Critical-step failures always fail the attempt, regardless of the total.

### 2.4 Architecture

| New module | Purpose |
|---|---|
| `src/lab/log.ts` | **Event log**, the backbone. `Instrument.set()`, `place()`, `take()` and `event`, plus hand pick/put in `room.ts`, append `{sim, real, station, kind, key, value, snapshot}`. Snapshots are compact state (pressure, temperature, flows, door/lid). Every few seconds a full snapshot is taken for replay. |
| `src/lab/protocols/schema.ts` | `Protocol = {id, title, tier, stations, objective, params: {key: [min, max, step]}, materials, steps: Step[], criteria: Criterion[], records: Record[], report: Question[], licence?, fault?}`. A `Step` is `{id, label, done: Predicate, after?: id[], critical?, weight}`. |
| `src/lab/protocols/predicates.ts` | Small DSL over the log: `reached(key, op, v)`, `before(a, b)`, `never(cond)`, `held(cond, seconds)`, `within(recordKey, truth, tol)`. These are pure functions and unit-testable. |
| `src/lab/protocols/library/*.ts` | Flagship protocols: `cvd-01` (monolayer graphene), `cvd-raman-01` (grow and verify, two stations), `xrd-01` (powder prep and Scherrer), `xrd-fault-01` (height error), `cvd-fault-01` (gasket leak), `unknown-01` (XRD + UV–Vis). Others follow the station deep-dives. |
| `src/lab/protocols/evaluate.ts` | Log → step results, critical failures, dimension scores, deviations with timestamps. |
| `src/lab/protocols/faults.ts` | Fault injection hooks on instruments, e.g. `CVD.leakRate`, `XRD.heightOffset`, `MFC.gain`, `FTIR.crystalResidue`, `UVVis.referenceAge`. |
| `web/studio.js` additions | Mode state, protocol picker, pre-lab card sort, report form, debrief timeline. The HUD hides the clipboard, pointing and hints according to tier. |
| Fahim | A `Proctor` pose set (clipboard prop, writing animation, standing back out of the work area). A `Stop!` intervention appears only for critical-safety events. |
| Storage | `fahim.attempts` and `fahim.licences` in localStorage. Attempts export as JSON for a teacher. No accounts. |

---

## 3. Next edits, in order

### Phase A: Foundations (needed by everything else)
1. **Event log plus snapshots** (`log.ts`), wired into the `Instrument` base class and the hands.
2. **Reset bench.** Return to safe state only when safe (not hot, vented). It is logged.
3. **Layout manager.** One rule for docking the clipboard, result sheet, chat and bubble so they never cover more than about 35 % of the bench view. Chat docks into the result sheet's side on wide screens and collapses to the bubble on narrow ones.
4. **Quick fixes.**
   - Remove the duplicate elicit line (#23).
   - Fade the bench placard at bench view, or move it to the bench apron edge (#7).
   - Fix the Fahim room spawn distance (#8).
   - Move the cylinders to the floor behind the bench (#13).

### Phase B: Feel and free manipulation
1. **Plane-constrained drags.** Raycast onto the part's motion plane so the handle stays under the cursor. Linear parts project onto their axis. Rotary parts use the angle around the pivot on the face plane, for every axis (#2).
2. **Physical response.**
   - Visual pose follows the value through a critically-damped spring.
   - Detents on stepped dials, with a tick sound each step.
   - End-stop bump.
   - Lids keep momentum and settle.
   - Valves give a resistance cue near "open" (#1).
3. **Dials stay in 3D.** Show the precision popover only on double-click, Enter or long-press, not on every click (#3).
4. **Real control panels.**
   - Engraved label strips and scale rings (canvas textures) on every knob.
   - A small LCD readout above each knob.
   - Grouped by function, e.g. XRD "GENERATOR · kV mA" and "SCAN · start end step dwell".
   - Retire generic `controlPart` boxes on flagship benches (#9).
5. **Hands rework.**
   - Held items are drawn at true scale in tweezers or a gloved hand, lower right.
   - Drag an item, and a **ghost preview** snaps to valid sockets; it turns red on an invalid target.
   - **Set down anywhere** on the bench surface (raycast onto the bench top).
   - Two-slot carrying via a sample box.
   - Dropping a foil on the floor contaminates it (#4, #5, #16).
6. **Bench camera.**
   - True pan: strafe translates and the look target translates with it.
   - Scroll dolly.
   - **Double-click a part for a macro close-up**, with a smooth dolly and Esc back out.
   - Right-drag pans.
   - Faster, eased strafe (#6).
7. **See the process.**
   - CVD tube ends visible, plus a view-port in the lid.
   - The foil glows and its colour changes through the tube as coverage grows.
   - Opening the lid shows the tube (#10).
8. **Fahim placement.**
   - Score candidate spots by screen-space overlap with available hotspots and the hovered part, and pick the least occluding one.
   - Never stand on the bench top.
   - Step back while the learner drags (#8).
9. **PPE consequences.**
   - No gloves → fingerprints → extra nucleation and a higher D band.
   - No goggles → Fahim stops the laser (#14).
10. **Clock.** Add 600× and 3600× plus "skip to end" for monitored waits, with a time-lapse (#17).

### Phase C: Protocol Mode (Section 2)
1. Schema, predicates, evaluator, fault hooks, with unit tests first.
2. Six flagship protocols: `cvd-01`, `cvd-raman-01`, `xrd-01`, `xrd-fault-01`, `cvd-fault-01`, `unknown-01`.
3. Protocols binder in the room plus a bench mode chip. Tier-aware HUD that hides the clipboard, pointing and hints.
4. Pre-lab card sort, notebook record entries, report (claim, evidence picked on the learner's own chart, reasoning).
5. Debrief timeline with deviation flags, replay from snapshots, and a Socratic debrief on the top deviations.
6. Licences: notebook badge, bench sign, bracelet `STATE` extension. Attempts export as JSON.
7. Fahim proctor role: clipboard prop, writing gesture, stand-back pose, and a `Stop!` intervention for critical safety only.

### Phase D: Socratic depth
1. **Sketch features.** Monotonicity, curvature (linear vs saturating), start and end values, and plateau. After measurement, compute a shape error against the data and ask about the largest disagreement (#21).
2. **Misconceptions at every stage**, including elicit (#20). Keep a short dialogue memory of what the learner said and refer back to it.
3. **Relative predictions.** "If *setpoint* goes 960 → 1020 °C, coverage at 12 min will ↑ / = / ↓" (#22).
4. **Gemini payload.** Send sketch features and the protocol debrief deviations.

### Phase E: Deepen the other seven stations
Split `Other` into dedicated classes, each with physical controls, noise and at least two possible mistakes:

| Station | Physical controls, noise and mistakes |
|---|---|
| **ALD** | Real pulse/purge valve timing. QCM trace with mass noise and per-cycle steps. **Short purge → CVD-like overgrowth** you can see. |
| **FTIR** | Interferometer scan count. Background drifts with time and humidity. **Dirty crystal → ghost bands.** |
| **UV–Vis** | Lamp warm-up. The reference ages. **Forgotten reference → baseline tilt.** Real wavelength sweep. |
| **Solar** | I–V load sweep. Lamp warm-up. Module heating lowers Voc. Shade card physically slid. |
| **Wind** | Fan and rotor inertia (spin-up). Pitch changes Cp live. Tachometer. |
| **Battery** | Constant-current load with relaxation after cut-off. Cell heating. Wrong-polarity connection gives a fault. |
| **Thermal** | Physical lid and jacket. Thermocouple placement matters (top vs bottom stratification). Time-lapse. |

### Phase F: Fahim expressiveness
- **Event-tied reactions:**
  - leans in to watch the gauge during pump-down;
  - winces at a hot vent;
  - claps at a clean pump-down;
  - tilts its head when the learner hesitates for more than 20 s.
- **Gaze** follows the hovered or dragged part, then returns to the learner's face when speaking.
- **Locomotion:** idle variety, eased acceleration on paths, and keeping clear of the camera frustum's centre.
- **Proctor mode** pose set (Phase C).

### Phase G: Tests
- Unit tests for predicates, the evaluator, the fault hooks and the drag-plane maths.
- Scripted end-to-end *instrument* runs of every protocol through the model API, both a perfect run and seeded mistake runs, so critical failures are actually detected.
- A layout test: project hotspot positions and Fahim's bounds at the default bench pose, and assert no overlap (guards #8).

---

## 4. Recommended first slice

**Phase A plus Phase B items 1–4 and 8.** This is the smallest change that makes every bench *feel* physical:
- drags that stick to the hand;
- damped parts;
- labelled panels;
- Fahim out of the way.

It also lays the event log that Protocol Mode is built on. Then build Phase C on CVD and XRD.

## Open decisions
- Should Protocol results show a numeric score, or pass/fail with a breakdown? Recommended: pass/fail plus breakdown.
- Should hover labels be removable in Protocol tier (expert setting), or always on for accessibility? Recommended: off by default in tier 3, with a setting to restore them.

## Sources
- [Liverpool: Enquiry-based learning guide (Banchi & Bell levels)](https://www.liverpool.ac.uk/media/livacuk/centre-for-innovation-in-education/staff-guides/enquiry-based-learning/enquiry-based-learning.pdf)
- [WGU: Many levels of inquiry](https://guidance.wgu.edu/patterns/resources/many-levels-of-inquiry)
- [How to OSPE (Aberdeen, 2022)](https://abdn.elsevierpure.com/files/215303909/HOW_TO_OSPE_Derek_Scott_HUBS_2022.pdf)
- [THE Campus: Assessing science students' practical skills](https://www.timeshighereducation.com/campus/assessing-science-students-practical-skills-can-we-learn-healthcare-education)
- [OSCE checklist weighting (PMC1125602)](https://pmc.ncbi.nlm.nih.gov/articles/PMC1125602)
- [Error-based assessment in simulation (PMC9762586)](https://pmc.ncbi.nlm.nih.gov/articles/PMC9762586)
