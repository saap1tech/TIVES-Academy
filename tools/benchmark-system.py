"""Aggressive benchmark & stress-test suite for TIVES Academy (Ubuntu + AI Workstation).

Measures:
  1. Hardware & resource snapshots (Ubuntu CPU/RAM/Disk + Workstation GPU/VRAM/CPU/RAM)
  2. Direct Qwen3-8B token throughput (tokens/sec), Kokoro TTS cold vs cached latency
  3. Fahim SADL-RAG / Ask / Quiz Agent / Practical Exam Agent / Exam Grader latency
  4. Concurrent student stress tests (1, 3, 5, 10, 15 simultaneous students)
  5. Saves JSON + Markdown report and optionally updates docs/FAHIM_SYSTEM_OVERVIEW.md.

Usage (on Ubuntu):
  python tools/benchmark-system.py --workstation tivesuser@192.168.158.46 --update-doc
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "dist" / "benchmarks"
DOC_PATH = ROOT / "docs" / "FAHIM_SYSTEM_OVERVIEW.md"
OPENER = build_opener(ProxyHandler({}))


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((p / 100.0) * (len(ordered) - 1)))))
    return ordered[idx]


def http_post(url: str, payload: dict, *, origin: str | None = None, timeout: float = 90.0):
    headers = {"Content-Type": "application/json"}
    if origin:
        headers["Origin"] = origin
    req = Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
    t0 = time.perf_counter()
    try:
        with OPENER.open(req, timeout=timeout) as resp:
            raw = resp.read()
            dt = time.perf_counter() - t0
            return resp.status, dt, raw, ""
    except HTTPError as err:
        dt = time.perf_counter() - t0
        body = err.read(300).decode("utf-8", errors="replace")
        return err.code, dt, b"", body
    except (OSError, URLError) as err:
        dt = time.perf_counter() - t0
        return 0, dt, b"", str(err)


def run_cmd(cmd: list[str], timeout: int = 12) -> str:
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False)
        return (res.stdout or "").strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def probe_host(ssh_target: str | None = None) -> dict:
    script = (
        'printf "host=%s\\n" "$(hostname)"; '
        'printf "os=%s\\n" "$(lsb_release -ds 2>/dev/null || uname -sr)"; '
        'printf "cpu=%s\\n" "$(lscpu 2>/dev/null | awk -F: \'/Model name/{gsub(/^ +/,"",$2); print $2; exit}\' || sysctl -n machdep.cpu.brand_string 2>/dev/null || echo unknown)"; '
        'printf "cores=%s\\n" "$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 0)"; '
        'printf "ram=%s\\n" "$(free -h 2>/dev/null | awk \'/Mem:/{print $3" / "$2}\' || echo n/a)"; '
        'printf "load=%s\\n" "$(uptime | awk -F\'load average:\' \'{print $2}\' | xargs)"; '
        'printf "disk=%s\\n" "$(df -h / | awk \'NR==2{print $3" / "$2" ("$5")"}\')"; '
        'printf "gpu=%s\\n" "$(nvidia-smi --query-gpu=name,memory.used,memory.total,utilization.gpu --format=csv,noheader 2>/dev/null || echo None)"'
    )
    cmd = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=5", ssh_target, script] if ssh_target else ["bash", "-lc", script]
    raw = run_cmd(cmd, timeout=12)
    info = {}
    for line in raw.splitlines():
        if "=" in line:
            k, v = line.split("=", 1)
            info[k.strip()] = v.strip()
    return info


def probe_docker_resources(ssh_target: str | None) -> str:
    if not ssh_target:
        return ""
    return run_cmd(
        ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=5", ssh_target,
         "docker stats --no-stream --format '{{.Name}}\tCPU={{.CPUPerc}}\tMEM={{.MemUsage}}' 2>/dev/null | grep -iE 'tives_rag|ollama|qdrant|api|worker|vllm' || true"],
        timeout=15,
    )


def benchmark_llm_tokens(llm_url: str, model: str) -> dict:
    status, dt, raw, err = http_post(
        f"{llm_url.rstrip('/')}/v1/chat/completions",
        {
            "model": model,
            "messages": [
                {"role": "system", "content": "You are Fahim, a concise AI professor."},
                {"role": "user", "content": "Explain gradient descent, learning rate, and divergence in 4 clear sentences."},
            ],
            "max_tokens": 220,
            "temperature": 0.2,
            "chat_template_kwargs": {"enable_thinking": False},
        },
        timeout=60,
    )
    if status != 200:
        return {"ok": False, "status": status, "latency_s": round(dt, 3), "error": err[:160]}
    data = json.loads(raw)
    usage = data.get("usage") or {}
    comp_toks = int(usage.get("completion_tokens") or 0)
    prompt_toks = int(usage.get("prompt_tokens") or 0)
    tps = round(comp_toks / max(dt, 1e-3), 1) if comp_toks else 0.0
    return {
        "ok": True, "status": 200, "latency_s": round(dt, 3),
        "prompt_tokens": prompt_toks, "completion_tokens": comp_toks, "tokens_per_sec": tps,
    }


def benchmark_scenarios(academy_url: str, course_id: str) -> list[dict]:
    origin = academy_url.rstrip("/")
    cases = [
        ("Ask Fahim (short lookup)", "/api/academy/ask", {"course": course_id, "question": "What is a residual?"}),
        ("Ask Fahim (deep mechanism)", "/api/academy/ask", {
            "course": course_id,
            "question": "Explain how hidden layers and non-linear activation functions solve problems a single linear boundary cannot.",
        }),
        ("Ask Fahim (French locale)", "/api/academy/ask", {
            "course": course_id, "locale": "fr",
            "question": "Pourquoi un taux d'apprentissage trop élevé fait-il diverger le modèle ?",
        }),
        ("Fahim Quiz Agent (4 MCQs)", "/api/academy/quiz", {"course": course_id, "count": 4, "locale": "en"}),
        ("Fahim Practical Exam Agent", "/api/academy/exam", {"course": course_id, "locale": "en"}),
        ("Kokoro TTS (cold)", "/api/tts", {"text": f"Fahim benchmark voice test {int(time.time())}.", "voice": "narrator"}),
    ]
    results = []
    cached_tts_payload = None
    last_exam = None
    for label, path, payload in cases:
        status, dt, raw, err = http_post(origin + path, payload, origin=origin, timeout=90)
        entry = {
            "scenario": label, "endpoint": path, "status": status,
            "latency_s": round(dt, 3), "bytes": len(raw), "ok": status == 200, "error": err[:140],
        }
        if status == 200 and path != "/api/tts":
            try:
                parsed = json.loads(raw)
                entry["source"] = parsed.get("source", "")
                if path == "/api/academy/exam":
                    last_exam = parsed
            except ValueError:
                pass
        if path == "/api/tts":
            cached_tts_payload = payload
        results.append(entry)

    # Cached TTS hit
    if cached_tts_payload:
        status, dt, raw, err = http_post(origin + "/api/tts", cached_tts_payload, origin=origin, timeout=30)
        results.append({
            "scenario": "Kokoro TTS (cache hit)", "endpoint": "/api/tts", "status": status,
            "latency_s": round(dt, 3), "bytes": len(raw), "ok": status == 200, "error": err[:140],
        })

    # Practical Exam Grader
    if last_exam:
        status, dt, raw, err = http_post(
            origin + "/api/academy/exam/grade",
            {
                "course": course_id, "exam": last_exam,
                "submission": "A linear model computes y_hat = w*x + b and minimizes MSE loss via gradient descent. "
                              "If the learning rate is too high, updates overshoot and diverge; non-linear activations bend hidden space.",
            },
            origin=origin, timeout=90,
        )
        results.append({
            "scenario": "Fahim Practical Exam Grader", "endpoint": "/api/academy/exam/grade",
            "status": status, "latency_s": round(dt, 3), "bytes": len(raw), "ok": status == 200, "error": err[:140],
        })
    return results


def benchmark_concurrency(academy_url: str, course_id: str, levels: list[int], ssh_ws: str | None) -> list[dict]:
    origin = academy_url.rstrip("/")
    questions = [
        "What does the bias parameter change in a neuron?",
        "Why does gradient descent diverge with a large learning rate?",
        "How does ReLU differ from a linear activation?",
        "What is mean squared error and why do we square residuals?",
        "When does a single linear boundary fail to separate data?",
    ]
    rows = []
    for n in levels:
        t_start = time.perf_counter()
        latencies = []
        ok_count = 0
        errors = {}
        with ThreadPoolExecutor(max_workers=n) as pool:
            futs = [
                pool.submit(
                    http_post,
                    origin + "/api/academy/ask",
                    {"course": course_id, "question": questions[i % len(questions)]},
                    origin=origin,
                    timeout=90,
                )
                for i in range(n)
            ]
            # Sample workstation GPU mid-burst for higher concurrency levels
            mid_gpu = probe_host(ssh_ws).get("gpu", "n/a") if (ssh_ws and n >= 5) else ""
            for fut in as_completed(futs):
                st, dt, _, err = fut.result()
                latencies.append(dt)
                if st == 200:
                    ok_count += 1
                else:
                    key = f"HTTP {st}" if st else (err[:40] or "conn_err")
                    errors[key] = errors.get(key, 0) + 1
        wall = time.perf_counter() - t_start
        rows.append({
            "concurrent_students": n,
            "success_rate_pct": round(100.0 * ok_count / max(n, 1), 1),
            "ok": ok_count,
            "wall_s": round(wall, 2),
            "p50_s": round(percentile(latencies, 50), 2),
            "p95_s": round(percentile(latencies, 95), 2),
            "max_s": round(max(latencies) if latencies else 0.0, 2),
            "rps": round(ok_count / max(wall, 1e-3), 2),
            "peak_gpu": mid_gpu,
            "errors": errors,
        })
    return rows


def render_markdown(report: dict) -> str:
    ub = report.get("ubuntu") or {}
    ws = report.get("workstation") or {}
    llm = report.get("llm_throughput") or {}
    lines = [
        "## 6. Empirical Hardware, Stress-Test & Benchmark Results",
        "",
        f"*Captured on {report['timestamp_utc']} · Course: `{report['course']}`*",
        "",
        "### 6.1 Measured Hardware & Live Resource Baseline",
        "",
        "| Metric | Ubuntu Application Server | AI Workstation |",
        "| --- | --- | --- |",
        f"| **Host / OS** | `{ub.get('host','n/a')}` · {ub.get('os','n/a')} | `{ws.get('host','n/a')}` · {ws.get('os','n/a')} |",
        f"| **CPU** | {ub.get('cpu','n/a')} ({ub.get('cores','?')} cores) | {ws.get('cpu','n/a')} ({ws.get('cores','?')} cores) |",
        f"| **RAM (Used / Total)** | {ub.get('ram','n/a')} | {ws.get('ram','n/a')} |",
        f"| **Disk (Used / Total)** | {ub.get('disk','n/a')} | {ws.get('disk','n/a')} |",
        f"| **GPU / VRAM** | {ub.get('gpu','None')} | {ws.get('gpu','n/a')} |",
        f"| **Load Average** | {ub.get('load','n/a')} | {ws.get('load','n/a')} |",
        "",
        "### 6.2 Direct LLM Token Throughput (`Qwen3-8B-AWQ` via vLLM)",
        "",
        f"- **Latency:** `{llm.get('latency_s', 'n/a')} s` · **Prompt tokens:** `{llm.get('prompt_tokens', 0)}` · "
        f"**Completion tokens:** `{llm.get('completion_tokens', 0)}` · **Throughput:** **`{llm.get('tokens_per_sec', 0)} tok/s`**",
        "",
        "### 6.3 Fahim RAG & Agent Latency by Situation",
        "",
        "| Scenario | Endpoint | Status | Latency (s) | Payload (bytes) | Source |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for r in report.get("scenarios", []):
        lines.append(
            f"| {r['scenario']} | `{r['endpoint']}` | {'OK' if r['ok'] else r['status']} | "
            f"**{r['latency_s']}s** | {r['bytes']} | `{r.get('source','')}` |"
        )
    lines += [
        "",
        "### 6.4 Simultaneous Students Stress Test (`/api/academy/ask`)",
        "",
        "| Concurrent Students | Success Rate | p50 Latency | p95 Latency | Max Latency | Throughput (req/s) | Peak Workstation GPU / VRAM |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for c in report.get("concurrency", []):
        lines.append(
            f"| **{c['concurrent_students']}** | {c['success_rate_pct']}% ({c['ok']}/{c['concurrent_students']}) | "
            f"{c['p50_s']}s | {c['p95_s']}s | {c['max_s']}s | {c['rps']} | {c.get('peak_gpu') or '—'} |"
        )
    if report.get("docker_resources"):
        lines += [
            "",
            "### 6.5 AI Workstation Container Resource Snapshot",
            "",
            "```text",
            report["docker_resources"],
            "```",
        ]
    return "\n".join(lines) + "\n"


def update_overview_doc(md_section: str):
    marker = "## 6. Empirical Hardware, Stress-Test & Benchmark Results"
    text = DOC_PATH.read_text(encoding="utf-8") if DOC_PATH.is_file() else ""
    if marker in text:
        text = text[:text.index(marker)].rstrip() + "\n\n" + md_section
    else:
        text = text.rstrip() + "\n\n---\n\n" + md_section
    DOC_PATH.write_text(text, encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--academy-url", default="http://127.0.0.1:8784")
    parser.add_argument("--llm-url", default=os.environ.get("TIVES_LLM_URL", "http://127.0.0.1:8008"))
    parser.add_argument("--model", default=os.environ.get("TIVES_LLM_MODEL", "Qwen3-8B-AWQ"))
    parser.add_argument("--course", default="neural-networks-from-farms")
    parser.add_argument("--workstation", default="", help="SSH target e.g. tivesuser@192.168.158.46")
    parser.add_argument("--levels", default="1,3,5,10,15", help="Comma-separated concurrent student counts")
    parser.add_argument("--update-doc", action="store_true", help="Write results into docs/FAHIM_SYSTEM_OVERVIEW.md")
    parser.add_argument("--dry-run", action="store_true", help="Verify formatting & local probes without HTTP load")
    args = parser.parse_args()

    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    ubuntu = probe_host(None)
    workstation = probe_host(args.workstation) if (args.workstation and not args.dry_run) else {}

    if args.dry_run:
        report = {
            "timestamp_utc": ts, "course": args.course, "ubuntu": ubuntu, "workstation": workstation,
            "llm_throughput": {"ok": True, "latency_s": 0.0, "prompt_tokens": 0, "completion_tokens": 0, "tokens_per_sec": 0.0},
            "scenarios": [], "concurrency": [], "docker_resources": "",
        }
        print(render_markdown(report))
        return

    levels = [int(x.strip()) for x in args.levels.split(",") if x.strip().isdigit()]
    print("1/4 Measuring Qwen3-8B token throughput…", flush=True)
    llm_res = benchmark_llm_tokens(args.llm_url, args.model)
    print("2/4 Running Fahim RAG, Quiz, Practical Exam & TTS scenarios…", flush=True)
    scenarios = benchmark_scenarios(args.academy_url, args.course)
    print(f"3/4 Running concurrent student stress tests ({levels})…", flush=True)
    concurrency = benchmark_concurrency(args.academy_url, args.course, levels, args.workstation or None)
    print("4/4 Capturing workstation container stats…", flush=True)
    docker_stats = probe_docker_resources(args.workstation or None)

    report = {
        "timestamp_utc": ts,
        "course": args.course,
        "ubuntu": ubuntu,
        "workstation": workstation,
        "llm_throughput": llm_res,
        "scenarios": scenarios,
        "concurrency": concurrency,
        "docker_resources": docker_stats,
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    (OUT_DIR / f"benchmark-{stamp}.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (OUT_DIR / "latest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    md = render_markdown(report)
    (OUT_DIR / "latest.md").write_text(md, encoding="utf-8")
    if args.update_doc:
        update_overview_doc(md)
        print(f"Updated {DOC_PATH}", flush=True)
    print(f"Saved JSON -> {OUT_DIR / 'latest.json'}", flush=True)
    print(f"Saved MD   -> {OUT_DIR / 'latest.md'}", flush=True)
    print("\n" + md)


if __name__ == "__main__":
    main()
