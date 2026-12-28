# Chapter 01 (`ch01-intro-ai`) — Introduction to AI

> **Status:** Stage 1 Content Spine ratified (branch `ch01-prototype`).
> **Self-contained handoff:** Everything Stage 2–6 threads need lives in this file. Do not overspecify layout geometry, GSAP timings, or final narration prose here — keep those in Stage 2–5 artifacts.
> **Knowledge seeds (`knowledge/*.md`):** Intentionally deferred for a dedicated follow-up pass using the references below.

---

## 1. Context & Constraints

- **Target:** Chapter 01 (`ch01-intro-ai` — Introduction to AI).
- **Audience:** General non-technical laypeople, with subtle technical accuracy and texture that technical readers will appreciate (never jargon walls).
- **Prototype budget:** ~4 hours total for the full Chapter 01 prototype. Keep scope tight, modular, and achievable; do not spend effort policing chapter boundaries with Chapters 2–4.
- **Self-contained prototype:** The chapter must land cleanly on its own feet — do not lean heavily on "coming up in Chapter 2" cliffhangers.
- **Language:** Author in English first (strictly i18n-ready via Part `strings` and `ctx.t(key)`). French translation happens after the prototype is complete (French is the primary production language).

---

## 2. Ratified Scientific Thesis

> **Explicit Specification vs. Statistical Induction**
>
> Software computes a mapping from inputs to decisions. Modern AI marks the paradigm shift from **Explicit Specification** (*human writes the exact rules*) to **Statistical Induction** (*algorithm infers a probabilistic pattern from examples or feedback* — and in Deep Learning, learns the intermediate representations as well).

---

## 3. Pedagogical Heuristics & Precision Guardrails

### Teaching Heuristics (Non-Negotiable for Stages 2–5)
1. **Foundations-first, not GenAI-first:** Establish what AI *is*, why explicit rules break, and how `AI ⊃ ML ⊃ DL` builds before placing LLMs/ChatGPT inside Deep Learning.
2. **Earn concepts before naming them:** Never throw textbook diagrams or definitions down from above. Build the concrete problem first so each term/category arrives as an earned punchline.
3. **No stereotyping openers:** Never build brittle interactions that assume what the learner pictured ("oh, you clicked a robot!"). Surface misconceptions through concrete side-by-side realities and real engineering tensions.
4. **Interactivity must earn its place:** Only make a Beat interactive when *doing it yourself* produces an insight that watching cannot (never hide lecture paragraphs behind click-to-reveal tabs).
5. **Active, explicit categorization:** Learners must walk away knowing what **"Artificial Intelligence"** means in plain English and exactly how to label real systems — including **LLMs**, **Symbolic AI**, and **Ordinary Software** (plus where real-world lines get blurry).
6. **One concrete focus per Beat (1–2 ideas max):** Avoid cramming disconnected ideas into one beat or padding empty recap slides. Let the chapter finish on a sharp applied peak.

### Precision Guardrails
1. **Separate Ordinary Automation, Symbolic AI, and Learning AI:**
   - *Ordinary deterministic software* (fixed triggers/formulas like a sliding door or spreadsheet `SUM`) sits **outside AI**.
   - *Early Symbolic AI* (explicit rules + strategic search, e.g., 1997 Deep Blue chess, 1966 ELIZA) sits **inside the outer AI ring, outside ML**. Never let `rules vs. learning` collapse `AI` into `ML`.
   - *Blurry boundary honesty:* Some real-world tools (e.g., live traffic routing) can genuinely be implemented either with efficient non-AI engineering (classical graph routing) or with ML forecasting — usefulness alone does not make something AI; the underlying mechanism does.
2. **Say "statistical pattern / probabilistic approximation," never "discovered the true rules":**
   - Grounding outputs as *probabilistic approximations over finite data* makes Narrow AI limits, brittleness, and lack of comprehension follow directly from the mechanism.
   - *(Note when adapting Chollet's classic diagram: replace `"Rules"` on the ML output with `"Statistical Pattern / Approximation"`.)*
3. **Leave clean room for feedback (RL) & search:**
   - Never imply all ML is strictly supervised `Input + Label` tables. Phrase learning broadly enough to accommodate examples, trial-and-error feedback (RL), and heuristic search in the outer AI ring.
4. **Subtle technical texture (organic, never jargon walls):**
   - *Polanyi's paradox* — why explicit rules collapse on messy real-world inputs we recognize effortlessly.
   - *Moravec's paradox* — why formal games like chess fell decades before basic visual perception.
   - *Hand-crafted features vs. learned representations* — what separates classical ML from Deep Learning.
   - *Competence without comprehension / ELIZA effect* — fluent surface output triggers human projection of mind without understanding.
   - *The AI effect* — everyday AI fades into "just software" once it works reliably.

---

## 4. Categorization Map (What Learners Must Walk Away Knowing)

| Label | Mechanism (Human Specifies vs. Machine Infers) | Concrete Chapter Anchors |
|---|---|---|
| **Not AI · Ordinary Software** | Fixed deterministic trigger or explicit formula; no search, perception, or learning. | Automatic sliding door, spreadsheet `SUM` formula |
| **AI · Symbolic AI** *(outer AI ring, outside ML)* | Explicit human-authored rules + strategic search/logic over a formal, closed world. | 1997 Deep Blue chess computer *(plus 1966 ELIZA nod)* |
| **AI · Machine Learning** *(inside AI)* | Human picks measurable clues (*hand-crafted features*); algorithm infers statistical weights/patterns from examples or feedback. | Email spam filter |
| **AI · Deep Learning** *(inside ML)* | Stacked neural layers learn *both* intermediate representations and the final statistical pattern directly from raw data (pixels, audio, text). | Handwritten digit recognition (`0–9`), phone photo search / face unlock |
| **AI · Deep Learning · LLM (Generative AI)** *(inside DL)* | Deep learning trained at scale on text to predict the next token/word — generates fluent prose, still probabilistic Narrow AI. | ChatGPT / scaled open-source LLM autocomplete |
| **Blurry Boundary (Depends on Mechanism)** | Can be built efficiently with classical non-AI algorithms *or* augmented with ML — classification depends on what runs under the hood. | Live GPS traffic routing *(classical shortest-path vs. ML traffic forecasting)* |

---

## 5. Chapter Spine — 3 Parts · 8 Beats (~11–12 min total)

### Part 1.1 (`p1-what-is-ai`) — What AI Is, and Why Rules Break *(~4 min, 3 Beats)*
*Goal: Define what "Artificial Intelligence" actually means, let the learner personally hit the explicit-rules wall, and use chess vs. perception to motivate Statistical Induction.*

#### Beat 1.1 (`b1-meaning-of-ai`) · Narrative — What Does "Artificial Intelligence" Actually Mean? *(~1 min)*
- **Focus:** Plain-English meaning of **AI** (an umbrella *goal* — software tackling tasks needing perception, search, or judgment, not a humanoid robot or single product) vs. **ordinary deterministic software** (fixed trigger or formula).
- **Concrete anchors:** Contrast a **supermarket sliding door** and a **spreadsheet `SUM` formula** (*Not AI*) against everyday AI people stop noticing once it works reliably — **spam filtering**, **GPS routing**, **phone photo search** (*AI effect*).
- **Learner leaves knowing:** What "AI" stands for and refers to in general, and why ordinary deterministic software sits outside it.
- **Causal handoff to 1.2:** *If both ordinary software and AI are made of code, how do you build software for an "intelligent" task? The natural first instinct is to write smarter rules.*

#### Beat 1.2 (`b2-rules-break`) · Interactive — Explicit Specification Hits a Wall *(~1.5 min)*
- **Focus:** Experience **Explicit Specification** (exact human-written rules) breaking down on messy real-world language (*Polanyi's paradox*).
- **Concrete anchor & mechanic:** **Email spam filter lab** — 6 realistic short emails (3 legitimate, 3 spam/scam) + 3 deterministic rule toggles (e.g., `contains "FREE"`, `has external link`, `urgent / ALL CAPS`). Every rule catches obvious spam while falsely blocking normal human phrasing (e.g., *"FREE coffee in the breakroom!"*) or missing disguised scams (e.g., *"Your parcel is waiting"*).
- **Why interactive:** Experiencing the whack-a-mole failure in 20 seconds teaches Polanyi's paradox far better than explaining it.
- **Learner leaves knowing:** Explicit rules excel in crisp, closed domains, not where human nuance produces endless edge cases.
- **Causal handoff to 1.3:** *Did explicit rules work for any kind of AI? Yes — and that produced one of the strangest ironies in AI history.*

#### Beat 1.3 (`b3-historical-pivot`) · Narrative — Chess vs. Perception: The Historical Pivot *(~1.5 min)*
- **Focus:** Establish **Symbolic AI** as real AI distinct from both ordinary automation and ML, then motivate the pivot to **Statistical Induction**.
- **Concrete anchor:** **Chess (Deep Blue, 1997)** vs. **toddler-level perception** (*Moravec's paradox*):
  1. **Symbolic AI (1950s–90s):** Explicit rules + massive strategic search conquered closed, formal worlds like chess. *(Anchors the outer `AI` ring without collapsing AI into ML.)*
  2. **The Perception Wall:** Those same rule systems stalled on everyday perception (handwriting, faces, speech).
  3. **Statistical Induction:** Engineers flipped the pipeline — feed **examples (or trial-and-error feedback)** so an algorithm infers a **statistical pattern / probabilistic approximation** instead of following fixed human rules.
- **Learner leaves knowing:** Why AI history shifted from Symbolic AI to Statistical Induction, and that learning produces statistical approximations rather than "true rules."
- **Causal handoff to Part 1.2:** *Now we have two fundamentally different ways to build AI — symbolic rules/search, and statistical learning. Next: map the full AI family tree, from spam filters all the way to ChatGPT.*

---

### Part 1.2 (`p2-ai-family-and-llms`) — The AI Family: From Clues to Autocomplete *(~5.5 min, 3 Beats)*
*Goal: Earn the complete categorization (`AI ⊃ ML ⊃ DL ⊃ LLMs`), demystify LLMs as scaled statistical autocomplete, and derive Narrow AI vs. General AI directly from where fluency breaks.*

#### Beat 2.1 (`b1-earning-the-map`) · Narrative — Climbing the Layers: Earning the Complete AI Map *(~2 min)*
- **Focus:** Separate each rung by **what the human specifies vs. what the machine infers**, building the labeled nested map *as the earned payoff* rather than lecturing it upfront.
- **Concrete anchors (climbing one rung at a time):**
  1. **Symbolic AI** *(outer AI ring)*: **Chess engine** — explicit rules + strategic search.
  2. **Machine Learning** *(middle ring)*: **Email spam** — human picks measurable clues (*hand-crafted features*: sender score, link count, word frequency); algorithm learns statistical weights from examples.
  3. **Deep Learning** *(inner ring)*: **Handwritten digit recognition (`0–9`)** and **phone photo search / face unlock** — raw brightness pixels resist hand-written clues, so stacked layers learn intermediate representations automatically (`pixels → edges → loops/shapes → digit or face`).
  4. **LLMs / Generative AI** *(inside Deep Learning)*: Same deep-learning foundation trained on vast text not to output a label (`spam` / `7`), but to **predict the next word** — placing **ChatGPT and modern LLMs** explicitly on the map.
- **Learner leaves knowing:** Exactly how `AI ⊃ ML ⊃ DL ⊃ LLMs` nest together, what separates classical ML from Deep Learning, and what kind of AI an LLM is.
- **Causal handoff to 2.2:** *If an LLM is a deep learning model predicting the next word statistically, how can it sound so startlingly intelligent?*

#### Beat 2.2 (`b2-scaling-autocomplete`) · Interactive — Scaling Up Autocomplete *(~2 min)*
- **Focus:** Make **statistical autocomplete** tangible and show how **model scale** turns clunky next-word prediction into smooth, coherent prose — without changing the underlying mechanism.
- **Concrete anchor & mechanic:** One fixed prompt on stage with a **scale switcher** stepping through **prebaked word-by-word completions** (and top next-token probability cues) captured from increasingly larger open-source models via OpenRouter *(exact model tiers/prompt selection deferred to Stage 2/3)*.
  - *Smaller scale:* Locally plausible words that quickly drift or repeat — unmistakably statistical autocomplete.
  - *Mid scale:* Holds grammar and topic cleanly, with occasional seams.
  - *Large scale:* Crisp, authoritative, fluent prose — running the exact same statistical next-word mechanism with richer learned representations.
- **Why interactive:** Stepping across real prebaked outputs lets learners *see* fluency emerge from scale rather than taking "it's statistical prediction" on faith.
- **Learner leaves knowing:** Why LLMs sound remarkably fluent despite operating via statistical next-token prediction.
- **Causal handoff to 2.3:** *When a large model sounds that fluent and confident, does it actually understand what it's saying?*

#### Beat 2.3 (`b3-fluency-vs-understanding`) · Interactive — Where Fluency Breaks: Narrow AI vs. General AI *(~1.5 min)*
- **Focus:** Expose **competence without comprehension** (*ELIZA effect*) and derive **Narrow AI vs. General AI (AGI)** directly from probabilistic approximation.
- **Concrete anchor & mechanic (reuses Beat 2.2's stage panel for clean scope):** Two clickable stress-test probes on the large statistical model (deterministic/prebaked):
  1. **The Familiar-Pattern Trap:** A subtle twist on a well-known phrasing (e.g., *"Which weighs more: a kilogram of steel, or **two** kilograms of feathers?"*) — statistical autopilot fires on the memorized phrasing pattern instead of tracking the physical state.
  2. **The Confident Bluff:** A plausible-sounding fabricated detail — smooth, authoritative tone holds effortlessly even when factual grounding is absent (anchored by a brief historical nod to 1966 **ELIZA**, showing humans projected mind onto simple pattern-matching sixty years ago too).
- **Learner leaves knowing:** Every real AI today — including frontier LLMs — is **Narrow AI** (high statistical competence inside its training patterns, brittle outside them), while **General AI (AGI)** remains hypothetical.
- **Causal handoff to Part 1.3:** *Now you have the full map and the mechanism behind every layer — time to put it to work.*

---

### Part 1.3 (`p3-drawing-the-line`) — Drawing the Line *(~3.5 min, 2 Beats)*
*Goal: Actively lock in categorization on everyday systems (including a genuinely blurry real-world curveball) and close cleanly on applied judgment calls.*

#### Beat 3.1 (`b1-ai-or-not`) · Interactive — "AI or Not?" Categorization Lab *(~2 min)*
- **Focus:** Actively separate **Ordinary Software** from **AI**, snapping each everyday system onto its zone of the Part 1.2 map with one crisp mechanism rationale — including an explicit real-world boundary curveball.
- **Concrete cards (7 curated items):**
  1. **Automatic sliding door** → *Not AI · Ordinary Software* (fixed deterministic sensor trigger).
  2. **Spreadsheet `SUM` formula** → *Not AI · Ordinary Software* (explicit deterministic calculation).
  3. **1997 Deep Blue chess computer** → *AI · Symbolic AI* (explicit rules + strategic search — inside AI, outside ML).
  4. **Email spam filter** → *AI · Machine Learning* (statistical pattern across chosen clues).
  5. **Phone photo search / face unlock** → *AI · Deep Learning* (learned visual representations from raw pixels).
  6. **ChatGPT / LLM assistant** → *AI · Deep Learning · LLM* (scaled statistical next-word prediction; still Narrow AI).
  7. **Curveball — GPS live traffic routing** → *Blurry Boundary ("It Depends!")* — can be purely efficient **non-AI** engineering (classical shortest-path graph routing over live speed feeds) *or* augmented with **ML** traffic-time prediction. Reinforces both the *AI effect* and a vital real-world truth: when the line blurs, non-AI software can be just as effective, and categorization depends on the mechanism under the hood.
- **Learner leaves knowing:** How to classify concrete everyday tools accurately without equating "useful/smart" with "AI."

#### Beat 3.2 (`b2-judgment-calls`) · Interactive — Three Real-World Judgment Calls *(~1.5 min)*
- **Focus:** Applied self-check testing transfer across all pillars of the chapter — ending cleanly and self-contained with **no separate recap beat**:
  1. **Categorization & Understanding:** A headline claims a medical chatbot *"discovered the true rules of medicine and understands patients."* Identify what's inaccurate. *(It is a Narrow Deep Learning / LLM generating high-probability text — fluent statistical approximation ≠ comprehension or true causal rules.)*
  2. **Chess vs. Digits:** Why did computers beat the world chess champion in 1997, decades before reliably reading messy handwriting or recognizing everyday photos? *(Chess has exact closed rules suited to symbolic search; visual perception breaks explicit rules and needed statistical learning + learned representations.)*
  3. **The Upgrade Tradeoff:** A team replaces hand-written fraud rules with a machine learning model trained on past cases. What changed under the hood — and what new risk comes with it? *(Explicit specification → statistical induction from past data: handles messy variation better, but stays probabilistic and brittle on unfamiliar cases.)*
- **Clean landing:** Resolves directly after the 3rd judgment call with one crisp closing line affirming the learner's new mental model.

---

## 6. Curated References (for Attribution & Future Knowledge Seeds)

### Books & Textbooks
1. ***Deep Learning with Python*, Ch. 1 ("What is deep learning?")** — François Chollet (2nd ed., 2021) · https://deeplearningwithpython.io/
   - Visual framing of classical programming vs. machine learning and `AI ⊃ ML ⊃ DL` via hand-crafted features vs. learned representations. *(Adapt ML output label from `"Rules"` to `"Statistical Pattern / Approximation"` per Guardrail #2.)*
2. ***Artificial Intelligence: A Modern Approach*, 4th ed., Ch. 1–2** — Stuart Russell & Peter Norvig (2020) · https://aima.cs.berkeley.edu/
   - Standard academic distinction between deterministic reflex automation, Symbolic AI & search (chess / Deep Blue), statistical learning agents, and Narrow vs. General AI.
3. ***Artificial Intelligence: A Guide for Thinking Humans*** — Melanie Mitchell (2019) · https://melaniemitchell.me/
   - Lay-accessible yet rigorous bridge across Symbolic AI, neural networks, Moravec's paradox, Narrow AI vs. AGI, and the "barrier of meaning" (competence without comprehension).

### Videos & Visual Explainers
4. **"But what is a neural network? | Deep learning chapter 1"** — 3Blue1Brown / Grant Sanderson (2017) · https://www.youtube.com/watch?v=aircAruvnKk
   - Visual demonstration of Polanyi's paradox on handwritten digits (`0–9`) and hierarchical learned representations (`pixels → edges → loops → digits`).
5. **"ITS, Eliza & MIT's AI Lab"** — Computerphile · https://www.youtube.com/watch?v=BmBw827GgFA
   - Concise history of early MIT Symbolic AI and ELIZA, illustrating how simple pattern matching triggers the illusion of conversation.

### Open Courses & Primary Papers
6. ***Elements of AI* — Part 1, Ch. 1 ("What is AI?")** — University of Helsinki & MinnaLearn (2018–ongoing) · https://www.elementsofai.com/
   - Layperson AI literacy reference covering the AI effect, Narrow vs. General AI, deterministic automation vs. AI boundaries, and "Is this AI?" boundary exercises.
7. **"ELIZA—A Computer Program for the Study of Natural Language Communication Between Man and Machine"** — Joseph Weizenbaum (1966, *Communications of the ACM*, 9(1)) · https://doi.org/10.1145/365153.365168
   - Primary source documenting the **ELIZA effect** — human projection of empathy and understanding onto rule-based language output.
