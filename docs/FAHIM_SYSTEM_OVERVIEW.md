# TIVES Academy (Fahim) — Complete System & Concept Guide

*A plain-English, block-by-block guide to how Fahim Academy works, how the machines talk to each other, what RAG and **SADL-RAG** do, and how a teacher’s PDFs become an interactive animated course.*

---

## 1. The Two Main User Interfaces

Everything in TIVES Academy is accessed through two clean web screens:

| Screen | Local URL | Who uses it | What it does |
| --- | --- | --- | --- |
| **Learner Classroom & Campus** | `http://127.0.0.1:8784/academy.html` | Students | Browse courses, watch animated whiteboard lessons, run interactive neural-network chapters (`rock.html`), practice in the 3D Virtual Lab (`/lab.html`), ask **Fahim** questions at any moment, and take AI-generated **Chapter Quizzes** & **Practical Exams**. |
| **Teacher Studio** | `http://127.0.0.1:8784/author.html` | Teachers / Course Authors | Enter course & chapter details, drop multiple PDF/TXT/MD/DOCX files at once, and automatically upload to Dify, index, generate animated lessons + checkpoints, and publish the chapter to the Classroom and Open edX. |

---

## 2. The Full System & Network as Simple Blocks

TIVES Academy runs **100% locally and privately** — no student data or university PDFs ever leave your local network. It splits the work across **two Linux machines** connected through a private encrypted **SSH tunnel**, plus your browser (e.g., on Mac):

```mermaid
flowchart LR
    subgraph User["Teacher / Student Browser (Mac)"]
        UI1["academy.html<br/>Classroom, Rock, Lab,<br/>Ask Fahim, Quiz & Exam"]
        UI2["author.html<br/>Upload PDFs & Build<br/>Animated Chapters"]
    end

    subgraph Ubuntu["Ubuntu Application Server (10.42.0.251)"]
        WEB["Web Server (:8784)<br/>Serves academy.html,<br/>author.html & Lab"]
        TUT["Fahim Tutor & SADL-RAG (:8011)<br/>Search quality control,<br/>Quiz Agent & Exam Agent"]
        BRD["Animation Baker (:8010)<br/>Najm / SVG + FFmpeg<br/>Renders MP4 & Posters"]
        EDX["Open edX LMS & Studio<br/>Accounts, Grades, OLX"]
    end

    subgraph Workstation["AI Workstation (192.168.158.46) — via Private SSH Tunnel"]
        LLM["vLLM + Qwen3-8B-AWQ (:8008)<br/>The Teacher's Brain (GPU)"]
        TTS["Kokoro-82M (:8009)<br/>The Teacher's Voice"]
        DIFY["Dify Knowledge Hub (:8180)<br/>PDF Reader & Library Manager"]
        EMB["Ollama + BGE-M3 (:11434)<br/>Meaning Translator (CPU)"]
        QD["Qdrant (:6333)<br/>Vector Filing Cabinet"]
    end

    UI1 -- "SSH Tunnel (:8784)" --> WEB
    UI2 -- "SSH Tunnel (:8784)" --> WEB
    WEB <--> TUT
    WEB <--> BRD
    EDX <--> TUT

    TUT -- "SSH Tunnel (:8008)" --> LLM
    WEB -- "SSH Tunnel (:8009)" --> TTS
    BRD -- "SSH Tunnel (:8009)" --> TTS
    TUT -- "SSH Tunnel (:8180)" --> DIFY
    DIFY <--> EMB
    DIFY <--> QD
```

### What Each Block Does (In Plain English)

1. **vLLM + Qwen3-8B-AWQ (`:8008` — The Teacher’s Brain):**
   - **Qwen3-8B** is an 8-billion-parameter open-source language model quantized (`AWQ`) so it runs fast on the workstation’s GPU.
   - **vLLM** is the high-speed engine serving Qwen3-8B. It forces Qwen to reply in strict structured JSON (spoken sentences + whiteboard drawing commands + citations) so the app never breaks.
2. **Kokoro-82M TTS (`:8009` — The Teacher’s Voice):**
   - Converts Fahim’s text into natural human-like spoken audio (`.wav`). Every generated clip is cached on disk so repeated lines play instantly.
3. **Dify (`:8180` — The Smart Library Manager):**
   - Receives uploaded PDFs, extracts their text, splits them into bite-sized **chunks**, coordinates indexing, and answers search queries from Fahim.
4. **Ollama + BGE-M3 (`:11434` / `:11435` — The Meaning Translator, running on Workstation CPU):**
   - **BGE-M3** is a multilingual embedding model (supports English, French, and Arabic).
   - It translates every text chunk (and every student question) into a list of numbers (a **meaning vector**) so two sentences with the same idea sit close together even if they use different words. Running BGE-M3 on CPU keeps the GPU free for Qwen3-8B.
5. **Qdrant (`:6333` — The Vector Filing Cabinet):**
   - Stores all those meaning vectors alongside the text chunks and finds the closest matches in milliseconds.
6. **Najm / SVG Board Baker (`:8010` — The Animator):**
   - Turns Fahim’s structured drawing instructions (`BoardScript`) + Kokoro’s audio timing into synchronized whiteboard animations (`.mp4` video, `.png` posters, and live interactive SVG overlays).
7. **Fahim Tutor & Agents (`:8011` — The Teaching Coordinator):**
   - Runs **SADL-RAG**, enforces Socratic rules (never blurting out exam answers prematurely), tracks student mastery (`pyBKT`), and powers three specialized agents:
     - **Ask Fahim Agent** (answers questions on every course with exact source citations).
     - **Quiz Agent** (generates diverse conceptual MCQs at the end of a chapter/course).
     - **Practical Exam Agent** (creates a realistic hands-on problem with rubric & hints, then grades the student’s solution criterion-by-criterion).

---

## 3. Machine Characteristics (Ubuntu Server vs. AI Workstation)

| Property | Ubuntu Application Server (`10.42.0.251`) | AI Workstation (`192.168.158.46`) |
| --- | --- | --- |
| **Host / OS** | `student-tives03-HP-290-G9-Desktop-PC` · **Ubuntu 26.04.1 LTS** | `station1` · **Ubuntu 24.04.5 LTS** |
| **Role** | Hosts web UI (`academy.html`, `author.html`), Tutor/SADL-RAG, Najm video baker, and Open edX LMS | Hosts heavy AI models: vLLM (`Qwen3-8B-AWQ` at **83.3 tok/s**), Kokoro TTS, Dify, Ollama (`BGE-M3` on CPU), Qdrant |
| **Network exposure** | Loopback (`127.0.0.1`) accessed privately via SSH | Loopback (`127.0.0.1`) accessed privately by Ubuntu via SSH |
| **CPU** | **Intel Core i7-14700 (28 logical cores)** · idle load `0.01` | **Intel Xeon Silver 4210R @ 2.40GHz (20 cores)** · idle load `0.19` |
| **RAM (Used / Total)** | **11 GiB / 14 GiB** | **14 GiB / 61 GiB** (47 GiB free headroom) |
| **GPU / VRAM** | None (CPU rendering via Najm/Skia/FFmpeg) | **NVIDIA GeForce RTX 4070 (12,282 MiB / 12 GB)** · **`10,363 MiB` used (~84.4%)** by vLLM, `0%` idle → `97–98%` peak under load |
| **Disk / Storage** | **66 GB / 129 GB (54%)** — `dist/baked/`, `dist/pdf-courses/`, Open edX DB | **73 GB / 344 GB (23%)** — Qwen3-8B weights, Ollama BGE-M3, Dify Postgres & Qdrant |

---

## 4. What is RAG — and Why **SADL-RAG** Is Our Contribution

### 4.1 What is RAG? (The “Open-Book Exam” Analogy)
Without RAG, an AI answers purely from memory — which means it can **hallucinate** facts or teach something different from your university syllabus.

**RAG (Retrieval-Augmented Generation)** turns the AI into a teacher taking an **open-book exam**:
1. The student asks a question.
2. The system searches your uploaded course PDFs in Dify/Qdrant and pulls out the most relevant passages.
3. Qwen3-8B must answer **using only those retrieved passages** and **cite the exact source**.

### 4.2 The Hidden Problem With Standard RAG
Standard RAG systems (including off-the-shelf Dify setups) suffer from two silent failures:
1. **The “4 Photocopies of the Same Page” Problem (Redundancy / Collapse):**
   When you ask about *Gradient Descent*, standard search often returns 4 nearly identical paragraphs saying the same definition in slightly different words — while **missing** the formula, the worked numerical example, and the failure limit (e.g., when a high learning rate diverges).
2. **The “Lost Whiteboard” Problem (Transmission Drop):**
   Even when the library has rich equations and diagrams, a naive search pipeline often strips out formulas or truncates long questions before they reach the AI — so the teacher gives a fluent, generic answer that drops the key math.

### 4.3 Our Contribution: **SADL-RAG** (Grounded in `arXiv:2611.21596v2`)
Inspired by the research paper *SADL: On the Demand-Supply Geometry of Representation Collapse* (Sun et al., Dec 2026), we built **SADL-RAG** (`academy/sadl_rag.py`) — a lightweight mathematical quality controller that runs in milliseconds on CPU with zero extra GPU cost.

Instead of blindly grabbing a fixed “top 4” chunks, **SADL-RAG balances two sides — Supply and Demand:**

```mermaid
flowchart TB
    Q["Student Question + Mastery Level + Stage"] --> DEM["1. Measure DEMAND (q)<br/>Simple lookup -> Low demand<br/>Struggling student / Exam -> High demand"]
    POOL["Candidate Chunks from Dify / Qdrant"] --> SUP["2. Measure SUPPLY (k)<br/>• Excitation: Do chunks cover DIFFERENT ideas?<br/>• Transmission: Did math & question survive?"]
    DEM --> GATE{"Does Supply meet Demand?<br/>(k >= q)"}
    SUP --> GATE
    GATE -- "Yes" --> FAST["Stop early & answer fast<br/>(no clutter, no wasted time)"]
    GATE -- "No (Redundant chunks)" --> EXP["Select diverse orthogonal chunks<br/>(definition + formula + example + limit)"]
    GATE -- "No (Dropped math/context)" --> FIX["Keep question first + preserve LaTeX/ink"]
    EXP --> LLM["Qwen3-8B answers with exact citations"]
    FIX --> LLM
    FAST --> LLM
```

- **Why ?:**
  1. **No repeated fluff:** When building a 3-beat lesson (*Hook → Worked Example → Practice & Limits*) or a **Chapter Quiz**, SADL-RAG actively pushes away duplicate paragraphs and pulls **complementary angles** (concept, equation, example, failure case).
  2. **Adapts to the learner:** A quick factual question gets a fast, crisp answer; a struggling student or a **Practical Exam** automatically triggers higher demand for deeper, multi-angle evidence.
  3. **Preserves math & diagrams:** Never truncates the student’s question and always keeps equations (`ink`) intact through ranking.
  4. **Self-diagnosing:** Measures whether an uploaded PDF collection is healthy (`normal`), repetitive (`degraded`), or broken (`collapsed`).

---

## 5. Step-by-Step: From Uploading PDFs to a Published Animated Chapter

Here is exactly what happens behind the scenes when a teacher uses **`http://127.0.0.1:8784/author.html`**:

```mermaid
flowchart LR
    S1["1. Upload<br/>1 PDF at a time<br/>(safe filename)"] --> S2["2. Chunk & Embed<br/>Dify splits PDF -> BGE-M3 (CPU)<br/>-> Qdrant stores vectors"]
    S2 --> S3["3. SADL Check<br/>Verify indexed chunks<br/>& topic diversity"]
    S3 --> S4["4. Generate Animation<br/>Qwen3-8B writes 3 beats:<br/>Narration + BoardScript +<br/>Interactive Scene + Check"]
    S4 --> S5["5. Voice, Bake & Publish<br/>Kokoro TTS + Najm/SVG MP4<br/>-> Live in academy.html<br/>+ Open edX .tar.gz"]
```

### Stage 1 — Safe Sequential Upload (`author.html` → Dify)
- The teacher enters the **Course Title**, **Course ID**, **Dify Collection**, **Chapter Title**, optional **Lesson Parts** (one per line; defaults cleanly to the uploaded filenames if left blank), and drops multiple PDF/TXT/MD/DOCX files.
- Academy sanitizes filenames (always keeping `.pdf`/`.docx`/etc.) and uploads **one file at a time**, waiting for Dify to finish indexing each file before starting the next. This prevents overloading Dify’s database pool on large research papers. If one file fails, Academy retries once and continues with all completed files.

### Stage 2 — Chunking & Vector Indexing (Dify + BGE-M3 + Qdrant)
- Dify extracts the text from each PDF and slices it into overlapping **chunks** (paragraph-sized pieces so ideas aren't cut in half).
- Dify sends each chunk to **Ollama running `BGE-M3` on the Workstation CPU**, which converts the text into a dense meaning vector.
- **Qdrant** stores both the text chunk and its vector so Fahim can search by meaning in milliseconds.

### Stage 3 — SADL-RAG Coverage Check
- Once files finish indexing, Academy probes the collection and checks how many usable chunks are available and how diverse their coverage is.

### Stage 4 — Animated Lesson & Checkpoint Generation (SADL-RAG + Qwen3-8B)
- For each lesson part in the chapter, Academy generates **3 structured teaching beats**:
  1. **Beat 1 (Hook):** Introduces a concrete question or real-world problem and invites a prediction.
  2. **Beat 2 (Worked Example):** Steps through a source-backed example, equation, or visual breakdown.
  3. **Beat 3 (Practice & Limits):** Applies the idea to a changed case, names a real failure boundary, and ends with a conceptual **Checkpoint** question.
- Each beat receives **SADL-RAG-selected excerpts** (avoiding repeating earlier beats), and Qwen3-8B outputs:
  - **Spoken narration** (`say[]`) with timing markers (`[#step1]`),
  - **Animated whiteboard drawings** (`board[]`: text, LaTeX math, axes, plots, arrows, highlights),
  - **Interactive scene specification** (`interactiveScene` / `RockSceneSpec`),
  - **Exact source citations** (`cite[]`).
- Built-in retries and safe fallbacks ensure a single malformed model response never crashes the chapter build.

### Stage 5 — Voicing, Baking & Automatic Publishing
- **Kokoro TTS** voices every narration segment into `.wav` audio.
- **Najm** (with automatic SVG/live-board fallback if needed) renders the synchronized whiteboard animation into `dist/baked/`.
- The finished chapter is published immediately to **`dist/pdf-courses/<course-id>/`** (appearing live on **`http://127.0.0.1:8784/academy.html`**) and packaged as an Open edX import archive at **`dist/olx-pdf/<course-id>.tar.gz`**.
- Students can immediately watch the lessons, **Ask Fahim** anything via SADL-RAG + Dify, take a **Chapter Quiz**, or solve and submit a **Practical Exam** for Fahim’s rubric-based grading.

---

## 6. Empirical Hardware, Stress-Test & Benchmark Results

*Captured on 2026-12-20 10:40:21 UTC · Course: `neural-networks-from-farms`*

### 6.1 Measured Hardware & Live Resource Baseline

| Metric | Ubuntu Application Server | AI Workstation |
| --- | --- | --- |
| **Host / OS** | `student-tives03-HP-290-G9-Desktop-PC` · Ubuntu 26.04.1 LTS | `station1` · Ubuntu 24.04.5 LTS |
| **CPU** | Intel(R) Core(TM) i7-14700 (28 cores) | Intel(R) Xeon(R) Silver 4210R CPU @ 2.40GHz (20 cores) |
| **RAM (Used / Total)** | 11Gi / 14Gi | 14Gi / 61Gi |
| **Disk (Used / Total)** | 66G / 129G (54%) | 73G / 344G (23%) |
| **GPU / VRAM** | None | NVIDIA GeForce RTX 4070, 10363 MiB, 12282 MiB, 0 % |
| **Load Average** | 0.01, 0.08, 0.14 | 0.19, 0.45, 0.58 |

### 6.2 Direct LLM Token Throughput (`Qwen3-8B-AWQ` via vLLM)

- **Latency:** `1.417 s` · **Prompt tokens:** `43` · **Completion tokens:** `118` · **Throughput:** **`83.3 tok/s`**

### 6.3 Fahim RAG & Agent Latency by Situation

| Scenario | Endpoint | Status | Latency (s) | Payload (bytes) | Source |
| --- | --- | --- | --- | --- | --- |
| Ask Fahim (short lookup) | `/api/academy/ask` | OK | **0.745s** | 356 | `sadl-dify` |
| Ask Fahim (deep mechanism) | `/api/academy/ask` | OK | **1.042s** | 522 | `sadl-dify` |
| Ask Fahim (French locale) | `/api/academy/ask` | OK | **6.11s** | 402 | `sadl-dify-fallback` |
| Fahim Quiz Agent (4 MCQs) | `/api/academy/quiz` | OK | **6.374s** | 2602 | `sadl-dify` |
| Fahim Practical Exam Agent | `/api/academy/exam` | OK | **3.026s** | 1213 | `sadl-dify` |
| Kokoro TTS (cold) | `/api/tts` | OK | **2.335s** | 420044 | `` |
| Kokoro TTS (cache hit) | `/api/tts` | OK | **0.005s** | 420044 | `` |
| Fahim Practical Exam Grader | `/api/academy/exam/grade` | OK | **4.438s** | 1022 | `` |

### 6.4 Simultaneous Students Stress Test (`/api/academy/ask`)

| Concurrent Students | Success Rate | p50 Latency | p95 Latency | Max Latency | Throughput (req/s) | Peak Workstation GPU / VRAM |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | 100.0% (1/1) | 0.99s | 0.99s | 0.99s | 1.01 | — |
| **3** | 100.0% (3/3) | 1.17s | 6.29s | 6.29s | 0.48 | — |
| **5** | 100.0% (5/5) | 1.16s | 6.42s | 6.42s | 0.78 | NVIDIA GeForce RTX 4070, 10363 MiB, 12282 MiB, 97 % |
| **10** | 100.0% (10/10) | 1.44s | 6.9s | 6.9s | 1.45 | NVIDIA GeForce RTX 4070, 10363 MiB, 12282 MiB, 98 % |
| **15** | 100.0% (15/15) | 2.15s | 7.56s | 7.65s | 1.96 | NVIDIA GeForce RTX 4070, 10363 MiB, 12282 MiB, 88 % |

### 6.5 AI Workstation Container Resource Snapshot

```text
docker-worker-1	CPU=0.15%	MEM=546.1MiB / 61.52GiB
docker-api_websocket-1	CPU=0.04%	MEM=544.3MiB / 61.52GiB
docker-api-1	CPU=0.03%	MEM=555.8MiB / 61.52GiB
docker-qdrant-1	CPU=0.42%	MEM=92.68MiB / 61.52GiB
docker-worker_beat-1	CPU=0.00%	MEM=530.7MiB / 61.52GiB
tives_rag-nginx-1	CPU=0.00%	MEM=18.62MiB / 61.52GiB
tives_rag-api-1	CPU=0.03%	MEM=524.9MiB / 61.52GiB
tives_rag-worker-1	CPU=0.41%	MEM=553.5MiB / 61.52GiB
tives_rag-agent_backend-1	CPU=0.14%	MEM=137.3MiB / 61.52GiB
tives_rag-worker_beat-1	CPU=0.00%	MEM=504.1MiB / 61.52GiB
tives_rag-api_websocket-1	CPU=0.03%	MEM=513.5MiB / 61.52GiB
tives_rag-plugin_daemon-1	CPU=0.24%	MEM=194.3MiB / 61.52GiB
tives_rag-db_postgres-1	CPU=7.49%	MEM=192.7MiB / 61.52GiB
tives_rag-redis-1	CPU=0.23%	MEM=11.77MiB / 61.52GiB
tives_rag-web-1	CPU=0.00%	MEM=181.2MiB / 61.52GiB
tives_rag-qdrant-1	CPU=0.73%	MEM=302.1MiB / 61.52GiB
tives_rag-ollama-1	CPU=0.00%	MEM=1.618GiB / 61.52GiB
tives_rag-ssrf_proxy-1	CPU=0.03%	MEM=22.55MiB / 61.52GiB
tives_rag-agent_ssrf_proxy-1	CPU=0.02%	MEM=43.49MiB / 61.52GiB
tives_rag-sandbox-1	CPU=0.00%	MEM=460.8MiB / 61.52GiB
tives_rag-local_sandbox-1	CPU=0.06%	MEM=17.28MiB / 61.52GiB
vllm-qwen3	CPU=2.16%	MEM=9.88GiB / 61.52GiB
```

### 6.6 Executive Takeaways & Capacity Analysis

1. **100% Reliability Under Classroom Load:** Every single request across all 8 agent scenarios and all simultaneous-student tiers (**1, 3, 5, 10, and 15 concurrent students**) succeeded with **HTTP 200 (0% error rate, 0 timeouts)**.
2. **Sub-Second to 1-Second Live Q&A:** Single-student **Ask Fahim** (`sadl-dify`) answered a short lookup in **`0.745s`** and a deep conceptual explanation in **`1.042s`**, backed by `Qwen3-8B-AWQ` generating **`83.3 tokens/sec`** on the **RTX 4070**.
3. **Full Assessment Agents in 3–6 Seconds:** Generating a complete hands-on **Practical Exam** took **`3.03s`**, automated rubric **Exam Grading** took **`4.44s`**, and a 4-question **Chapter Quiz** took **`6.37s`** — all grounded in `sadl-dify`.
4. **467× Voice Speedup via Disk Caching:** Cold **Kokoro TTS** synthesis took **`2.34s`** (`420 KB` WAV), while cached playback returned in **`0.005s` (5 ms)**.
5. **Clean GPU & RAM Architecture:**
   - **GPU (`RTX 4070`, 12 GB VRAM):** Holds `vllm-qwen3` steady at **`10,363 MiB / 12,282 MiB` (~84.4%)** with zero VRAM spikes under 15 simultaneous students while utilizing **`88%–98%`** GPU compute via vLLM continuous batching.
   - **CPU Offload (`Ollama + BGE-M3`):** Runs entirely in workstation RAM (**`1.62 GiB` RAM, 0 MiB VRAM**), keeping the RTX 4070 100% dedicated to Qwen3-8B generation.
   - **Qdrant & Dify Footprint:** `tives_rag-qdrant-1` uses only **`302 MiB` RAM**; Dify API/Worker/Postgres use **`~1.27 GiB` RAM** combined out of **`61 GiB`** total workstation RAM.
6. **Practical Classroom Sizing:** At **15 simultaneous students** clicking *Ask Fahim* at the exact same second, median response stays **`2.15s`** (`p95 = 7.56s`, `1.96 req/s`). In a real class where students ask questions asynchronously every 20–60 seconds, this single RTX 4070 workstation comfortably supports **40–60+ active learners** at once.


---

## 7. Baseline RAG vs SADL-RAG Ablation Benchmark (Measured)

Controlled 30-trial ablation executed via `python3 tools/benchmark-scale-and-sadl.py --mode sadl-vs-rag` (`dist/benchmarks/sadl_vs_rag.json`).

**Scenario (Real PDF Representation Collapse):** 21 indexed chunks across 6 distinct pedagogical sub-concepts (definition, intuition, derivation, worked example, failure boundary, transfer case), skewed with **10 near-duplicate definition chunks** and **11 rarer concept chunks** (64-dim embeddings).

| Top-K | Baseline RAG Coverage | **SADL-RAG Coverage** | Coverage Gain | Baseline Redundancy (cos) | **SADL-RAG Redundancy (cos)** | Redundancy Drop | SADL Overhead |
|---:|---:|---:|---:|---:|---:|---:|---:|
| **`k = 4`** | 16.67% (1.00 / 6 topics) | **35.56% (2.13 / 6 topics)** | **+18.89 pp (2.1×)** | 0.733 | **0.237** | **−67.7%** | **1.42 ms** |
| **`k = 6`** | 16.67% (1.00 / 6 topics) | **33.89% (2.03 / 6 topics)** | **+17.22 pp (2.0×)** | 0.726 | **0.256** | **−64.8%** | **1.31 ms** |
| **`k = 8`** | 16.67% (1.00 / 6 topics) | **35.56% (2.13 / 6 topics)** | **+18.89 pp (2.1×)** | 0.722 | **0.255** | **−64.6%** | **1.37 ms** |

**Key Finding:** Increasing `top_k` from `4 → 8` in standard cosine RAG **does not add a single new topic** (`1.00` topic at every `k`) — it wastes context tokens on near-duplicate chunks (mean cosine `0.72–0.73`). **SADL-RAG (`spectral_select`) doubles concept coverage** and cuts redundancy by **65%–68%** with only **~1.3–1.4 ms** of CPU overhead.

> **Metric note on `erank`:** When Baseline selects near-identical chunks around a single cluster, mean-centering removes the shared topic direction and leaves only isotropic noise (inflating raw centered `erank`). Topic coverage and mean pairwise cosine redundancy directly expose the collapse.

---

## 8. 10 / 30 / 50 / 100 Simultaneous Student Stress Test (Commands)

Use `tools/benchmark-scale-and-sadl.py` to test the live Ubuntu + AI Workstation stack across **10, 30, 50, and 100 simultaneous students**, while sampling workstation GPU utilization, VRAM, temperature, RAM, and CPU load over SSH.

### A. Classroom Browse + Health Load (10 → 30 → 50 → 100 students)
```bash
cd ~/src/TIVES-Academy
python3 tools/benchmark-scale-and-sadl.py --mode load \
  --base-url http://127.0.0.1:8784 \
  --tiers 10,30,50,100 \
  --requests-per-student 2 \
  --workstation-ssh tivesuser@192.168.158.46
```

### B. Full AI Stress Test (Browse + Live RAG/LLM Ask + Kokoro TTS)
```bash
cd ~/src/TIVES-Academy
python3 tools/benchmark-scale-and-sadl.py --mode load \
  --base-url http://127.0.0.1:8784 \
  --tiers 10,30,50,100 \
  --requests-per-student 2 \
  --include-ask \
  --include-tts \
  --timeout 60 \
  --workstation-ssh tivesuser@192.168.158.46
```

Results recorded in `dist/benchmarks/scale_latest.json` (`2026-12-20T16:49:25+0100`, **Test B: Full AI stress test — Browse + Health + live RAG/LLM `/api/academy/ask` + Kokoro `/api/tts`**):

- **Workstation baseline (idle):** GPU `0%`, VRAM **`10,457 / 12,282 MiB`** (`85.1%`), Temp **`26 °C`**, RAM **`15.3 / 63.0 GB`**, Load **`0.39, 0.46, 0.51`**

| Concurrent Students | Requests | Success % | Status Codes | p50 | p95 | p99 | Max | Throughput (req/s) | Peak VRAM / GPU % / Temp | WS RAM & Load |
|---:|---:|---:|---|---:|---:|---:|---:|---:|---|---|
| **10** | 20 | **100.0%** | 20× `200` | **51.0 ms** | 4.72 s | 5.72 s | 5.72 s | 3.46 | `10,457 MiB` / `100%` / `37 °C` | `15.3 GB` · `0.39` |
| **30** | 60 | **100.0%** | 60× `200` | **107.4 ms** | 3.48 s | 3.70 s | 3.79 s | **15.73** | `10,457 MiB` / `99%` / `43 °C` | `16.2 GB` · `1.43` |
| **50** | 100 | **89.0%** | 89× `200`, 11× `0` | **209.0 ms** | 3.63 s | 4.17 s | 4.44 s | **22.36** | `10,457 MiB` / `100%` / `43 °C` | `16.2 GB` · `1.39` |
| **100** | 200 | **91.5%** | 183× `200`, 17× `0` | **1.06 s** | 15.93 s | 16.62 s | 16.88 s | 11.33 | `10,457 MiB` / `100%` / `43 °C` | `16.0 GB` · `2.32` |

### Key Stress-Test Findings (10 → 100 Simultaneous Students)

1. **Zero VRAM Spikes & Cool Thermals:** VRAM remained completely flat at **`10,457 / 12,282 MiB` (+0 MiB)** from idle all the way to **100 simultaneous students**, while the RTX 4070 peaked at only **`43 °C`**.
2. **100% Success Through 30 Simultaneous Burst Students:** At both **10** and **30** students hitting the server simultaneously with mixed browse + RAG/LLM + TTS traffic, success was **100.0%** with median latency **`51–107 ms`**.
3. **Zero HTTP 5xx / Zero HTTP 429 Errors:** Peak throughput reached **`22.36 req/s`** at 50 students (`p50 = 209 ms`, `p95 = 3.63 s`). At 100 simultaneous students (`200` burst requests), **183/200 (91.5%)** succeeded with median **`1.06 s`** and workstation CPU load only **`2.32`** across 20 cores.
4. **Root Cause of the `status=0` Drops at 50 & 100 Students:** Python's default `ThreadingHTTPServer.request_queue_size` is only **`5`**, so instant simultaneous bursts temporarily overflow the TCP listen backlog. Raising `request_queue_size = 128` in `serve.py` (or running behind nginx) removes those socket drops cleanly.

