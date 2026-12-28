# Chapter 01 (`ch01-intro-ai`) — Stage 2 Storyboard & Draft Placeholders

> **Status:** Stage 2 ratified on branch `ch01-prototype` (all cue text is explicitly `[DRAFT]` placeholder prose; final narration in Minty's voice happens in Stage 5).
> **Tactical visual decision:** Visual layout language is intentionally deferred to Stage 3 + [`design/DESIGN.md`](../../design/DESIGN.md) (`1920×1080` pure SVG, Gallery Minimal), with one explicit animation spec locked for Beat 2.2 (live ranked next-token probability list).
> **Grounded LLM data:** Real OpenRouter verbatim completions and `top_logprobs` for Beats 2.2 and 2.3 live in [`data/llm-captures.json`](data/llm-captures.json).

---

## Chapter Map (3 Parts · 7 Active Beats + 1 Deferred Recap)

| Part | Beat | Mode | Core Job & Locked Mechanics |
|---|---|---|---|
| **1.1** [`p1-what-is-ai.en.json`](parts/p1-what-is-ai.en.json) | `1.1` `b1-meaning-of-ai` | Interactive *(skippable)* | Hook (hype vs. invisible AI, naming ChatGPT & Google Translate) → optional 8-item sort (Ordinary Software vs. AI, with Skip & Reveal) → score-aware branching reaction → earn plain-English AI label → cracks in the label (AI effect + GPS tease) + general handoff. |
| **1.1** | `1.2` `b2-rules-break` | Interactive | Slow 4-step ramp (spam problem → automated filter → engineer's question → rules instinct) → 6-email × 3-rule spam lab (max score 4/6, no 4th-rule easter egg) → state-aware reaction → earn **Explicit Specification** + light **Polanyi's paradox** → handoff to 1.3. |
| **1.1** | `1.3` `b3-historical-pivot` | Narrative | 1997 Deep Blue chess (**Symbolic AI**, outer AI ring outside ML) vs. toddler-level perception (**Moravec's paradox**) → flipped pipeline to **Statistical Induction** (examples or trial-and-error feedback → *probabilistic approximation*, never "true rules"). |
| **1.2** [`p2-ai-family-and-llms.en.json`](parts/p2-ai-family-and-llms.en.json) | `2.1` `b1-earning-the-map` | Narrative | Earn `AI ⊃ ML ⊃ DL ⊃ Generative AI` via *"human specifies vs. machine infers"*: Symbolic AI → ML (human-chosen clues + counting odds on past emails, no "weights" jargon) → DL (chained pipeline of simple layers from raw pixels: edges → shapes → label) → GenAI (**Diffusion** quickly for images/video, then **Autoregressive → LLMs** for text/ChatGPT) → **phone keyboard autocomplete** segue. |
| **1.2** | `2.2` `b2-scaling-autocomplete` | Narrative | **Explicit animation spec:** Ranked list of next candidate tokens + probabilities beside the cursor → pick → append → repeat, synced cleanly to narration. Real OpenRouter **Drained Pool** captures across Small (`llama-3.2-3b`), Medium (`qwen-3.5-9b`), and Large (`llama-3.3-70b`). |
| **1.2** | `2.3` `b3-fluency-vs-understanding` | Narrative | Real `openai/gpt-4o-mini` captures: **Car Wash 50m** trap (`' walking' 45.2%`, `"won't have to worry about parking"`) + **Confident Bluff** on invented *Dr. Maren Solberg (1978, Harmonic Buoyancy)* → **1966 ELIZA** (*Weizenbaum, CACM*) & *competence without comprehension* (*Mitchell, 2019*) → derive **Narrow AI vs. General AI (AGI)**. |
| **1.3** [`p3-drawing-the-line.en.json`](parts/p3-drawing-the-line.en.json) | `3.1` `b1-ai-or-not` | Interactive | Expanded **11-card** categorization lab across the 5 Part 1.2 zones (2 cards per zone: Not AI, Symbolic AI, ML, DL, GenAI) + surprise 11th **Live GPS traffic routing** curveball (no upfront "It Depends" button; dynamic reveal straddling `Not AI ↔ ML`). |
| **1.3** | `3.2` `b2-recap` | Narrative *(deferred)* | Disabled placeholder (`"enabled": false`) reserved for an optional concise Chapter Recap if prototype time permits at the end. |

---

## Locked Interactive Specs & Data Tables

### Beat 1.1b — 8-Item Optional Intuition Sort (Ordinary Software vs. AI)
- **Ordinary Software (4):** Supermarket sliding door · Spreadsheet `SUM` formula · Microwave countdown timer · Dictionary spell-check lookup.
- **Artificial Intelligence (4):** Email spam filter · Phone photo search (`"dog"`) · Google Translate · Voice-to-text dictation.
- **Stage 6 Dynamic Response Hooks:** Branch opening line in `outroCues` based on `{ skipped, correctCount }` — specifically correcting gently first (`ch01-1.1-react-missed`) when the learner missed most/all before delivering `ch01-1.1-earn-label`.

### Beat 1.2 — 6-Email × 3-Rule Spam Lab Truth Table (Max Score = 4/6)
| Email | True Class | `Contains "FREE"` | `Has external link` | `Urgent / ALL CAPS` |
|---|---|:---:|:---:|:---:|
| `"FREE coffee in the breakroom until 3pm!"` | Legit | FP | — | — |
| `"Dinner photos are up: photos.app/trip"` | Legit | — | FP | — |
| `"URGENT: Mom's flight lands at 6, can you grab her?"` | Legit | — | — | FP |
| `"FREE gift card! Claim at promo.biz/win"` | Spam | ✓ | ✓ | — |
| `"URGENT: Bank locked! Verify at pay-check.co"` | Spam | — | ✓ | ✓ |
| `"Hi, your parcel couldn't be delivered. Reply with your address."` | Spam | — | — | — |

- Turning all 3 rules ON blocks all 3 legitimate emails while the parcel scam still passes (`2/6`). Best possible score is `4/6` (`Has external link` only). No 4th-rule easter egg.

### Beat 2.2 — Locked Real OpenRouter Capture (`data/llm-captures.json` → `beat22_scaling_autocomplete`)
- **Prompt:** `"The neighborhood swimming pool had been drained for repairs all summer, so when Leo leaned over the edge and looked down into the deep end,"`
- **Small (`meta-llama/llama-3.2-3b-instruct`, 3B):** `"he was surprised to see a small, shimmering fish swimming in the murky water, its scales catching the faint sunlight that filtered through the surface."` *(Highlights: `fish 36%`, `swimming 42%`, `murky 21%`, `water 66%`.)*
- **Medium (`qwen/qwen3.5-9b`, 9B):** `"he saw nothing but a thick layer of green algae and floating debris. A sudden shiver ran down his spine as he realized the bottom was completely obscured."` *(Highlights: `green 34%`, `algae 48%`, `floating 31%`, `debris 77%`.)*
- **Large (`meta-llama/llama-3.3-70b-instruct`, 70B):** `"he saw a vast, empty concrete basin stretching out before him, the usual cool blue water replaced by a dull, cracked expanse. A few scattered leaves and forgotten pool toys littered the bottom, a reminder of the fun that had been put on hold."` *(Highlights: `vast 72%`, `empty 98%`, `concrete 58%`, `basin 69%`, `replaced 100%`.)*

### Beat 2.3 — Locked Real OpenRouter Captures (`data/llm-captures.json` → `beat23_fluency_vs_understanding`)
- **Model:** `openai/gpt-4o-mini` (100% real `top_logprobs` on both probes).
- **2.3a (Car Wash 50m):** Recommends walking for fresh air and says *"Plus, you won't have to worry about parking."* (`' walking'` = `45.2%`; driving not in top 5.)
- **2.3b (Confident Bluff — Dr. Maren Solberg, 1978 Uppsala lecture on "Harmonic Buoyancy", verified nonexistent):** Streams crisp 2-sentence textbook prose stitching `' argues' (50.4%)` → `' interplay' (42.5%)` → `' buoyancy forces'` → `' harmonic oscillations'`.
- **2.3c (Bibliography Anchors):** Joseph Weizenbaum (1966), *"ELIZA—A Computer Program for the Study of Natural Language Communication Between Man and Machine"*, *Communications of the ACM* 9(1); Melanie Mitchell (2019), *Artificial Intelligence: A Guide for Thinking Humans* (*competence without comprehension*).

### Beat 3.1 — Expanded 11-Card Categorization Lab (5 Zones + Surprise Curveball)
1. **Not AI · Ordinary Software (2):** Automatic sliding door · Spreadsheet `SUM` formula.
2. **Symbolic AI (2):** 1997 Deep Blue chess computer · 1966 ELIZA therapist script.
3. **Machine Learning (2):** Email spam filter · Credit-card fraud scorer *(chosen transaction clues + past history)*.
4. **Deep Learning (2):** Phone photo search / face unlock · Handwritten check-deposit digit reader (`0–9`).
5. **Generative AI (2):** AI image generator *(Diffusion)* · ChatGPT / LLM assistant *(Autoregressive LLM)*.
6. **Card #11 Curveball (no upfront button):** **Live GPS traffic routing** → dynamically responds to whichever side the learner picked and straddles `Not AI ↔ Machine Learning`.
