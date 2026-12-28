#!/usr/bin/env python3
"""Scale (10/30/50/100 concurrent students) & Baseline RAG vs SADL-RAG benchmark.

Usage:
  1) Local/hermetic SADL-RAG vs Baseline RAG ablation (no live API needed):
       python3 tools/benchmark-scale-and-sadl.py --mode sadl-vs-rag

  2) Live 10/30/50/100 simultaneous student load test (run on Ubuntu):
       python3 tools/benchmark-scale-and-sadl.py --mode load \
         --base-url http://127.0.0.1:8784 \
         --tiers 10,30,50,100 \
         --requests-per-student 2 \
         --workstation-ssh tivesuser@192.168.158.46
"""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import math
from pathlib import Path
import random
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from academy import sadl_rag

OUT_DIR = ROOT / "dist" / "benchmarks"


def _norm(v: list[float]) -> list[float]:
    n = math.sqrt(sum(x * x for x in v)) or 1.0
    return [x / n for x in v]


def _dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def _mean_pairwise_cos(vectors: list[list[float]]) -> float:
    if len(vectors) < 2:
        return 0.0
    total, count = 0.0, 0
    for i in range(len(vectors)):
        for j in range(i + 1, len(vectors)):
            total += _dot(vectors[i], vectors[j])
            count += 1
    return total / count if count else 0.0


def _effective_rank(vectors: list[list[float]]) -> float:
    if not vectors:
        return 0.0
    report = sadl_rag.audit_pool(vectors)
    return float(report.get("erank", 0.0))


def run_sadl_vs_rag(trials: int = 30, dim: int = 64, k_values: tuple[int, ...] = (4, 6, 8)) -> dict:
    """Controlled ablation: dense near-duplicate RAG pool vs SADL-RAG spectral selection."""
    rng = random.Random(42)
    results = []

    for k in k_values:
        base_cov, sadl_cov = [], []
        base_erank, sadl_erank = [], []
        base_redund, sadl_redund = [], []
        base_ms, sadl_ms = [], []
        base_unique_topics, sadl_unique_topics = [], []

        for _ in range(trials):
            # 6 distinct pedagogical sub-concepts in a chapter:
            # 0=definition (over-represented!), 1=intuition, 2=derivation, 3=worked_example, 4=failure_boundary, 5=transfer_case
            n_topics = 6
            centers = [_norm([rng.gauss(0, 1) for _ in range(dim)]) for _ in range(n_topics)]
            pool_vecs, pool_topics, pool_scores = [], [], []

            # Simulate real PDF chunk skew: 10 near-duplicate chunks of the dominant definition,
            # 3 chunks of intuition, 2 each of derivation/example/failure/transfer.
            counts = [10, 3, 2, 2, 2, 2]
            query_weights = [0.60, 0.25, 0.22, 0.20, 0.18, 0.16]
            q_raw = [sum(query_weights[t] * centers[t][d] for t in range(n_topics)) for d in range(dim)]
            q_vec = _norm(q_raw)

            for topic_id, c_count in enumerate(counts):
                noise_scale = 0.08 if topic_id == 0 else 0.18
                for _c in range(c_count):
                    v = _norm([centers[topic_id][d] + rng.gauss(0, noise_scale) for d in range(dim)])
                    pool_vecs.append(v)
                    pool_topics.append(topic_id)
                    pool_scores.append(max(0.0, _dot(q_vec, v)))

            # Baseline top-K cosine similarity
            t0 = time.perf_counter()
            base_idx = sorted(range(len(pool_vecs)), key=lambda i: pool_scores[i], reverse=True)[:k]
            base_ms.append((time.perf_counter() - t0) * 1000.0)

            # SADL-RAG spectral selection (demand-supply orthogonal coverage)
            t1 = time.perf_counter()
            sadl_idx = sadl_rag.spectral_select(pool_vecs, pool_scores, k, q_target=0.82)
            sadl_ms.append((time.perf_counter() - t1) * 1000.0)

            b_vecs = [pool_vecs[i] for i in base_idx]
            s_vecs = [pool_vecs[i] for i in sadl_idx]
            b_topics = {pool_topics[i] for i in base_idx}
            s_topics = {pool_topics[i] for i in sadl_idx}

            base_unique_topics.append(len(b_topics))
            sadl_unique_topics.append(len(s_topics))
            base_cov.append(len(b_topics) / n_topics * 100.0)
            sadl_cov.append(len(s_topics) / n_topics * 100.0)
            base_erank.append(_effective_rank(b_vecs))
            sadl_erank.append(_effective_rank(s_vecs))
            base_redund.append(_mean_pairwise_cos(b_vecs))
            sadl_redund.append(_mean_pairwise_cos(s_vecs))

        results.append({
            "top_k": k,
            "baseline_rag": {
                "topic_coverage_pct": round(statistics.mean(base_cov), 2),
                "avg_unique_topics": round(statistics.mean(base_unique_topics), 2),
                "effective_rank": round(statistics.mean(base_erank), 3),
                "mean_pairwise_cosine_redundancy": round(statistics.mean(base_redund), 3),
                "selection_latency_ms": round(statistics.mean(base_ms), 3),
            },
            "sadl_rag": {
                "topic_coverage_pct": round(statistics.mean(sadl_cov), 2),
                "avg_unique_topics": round(statistics.mean(sadl_unique_topics), 2),
                "effective_rank": round(statistics.mean(sadl_erank), 3),
                "mean_pairwise_cosine_redundancy": round(statistics.mean(sadl_redund), 3),
                "selection_latency_ms": round(statistics.mean(sadl_ms), 3),
            },
            "delta": {
                "coverage_gain_pct_pts": round(statistics.mean(sadl_cov) - statistics.mean(base_cov), 2),
                "erank_gain_pct": round((statistics.mean(sadl_erank) / max(statistics.mean(base_erank), 1e-6) - 1.0) * 100.0, 1),
                "redundancy_reduction_pct": round((1.0 - statistics.mean(sadl_redund) / max(statistics.mean(base_redund), 1e-6)) * 100.0, 1),
            },
        })

    report = {
        "benchmark": "baseline_rag_vs_sadl_rag",
        "trials_per_k": trials,
        "embedding_dim": dim,
        "corpus_skew": "21 chunks across 6 topics (10 near-duplicate definition chunks + 11 rarer concept chunks)",
        "results": results,
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "sadl_vs_rag.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def _sample_workstation(ssh_target: str | None) -> dict:
    if not ssh_target:
        return {}
    cmd = (
        "nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu "
        "--format=csv,noheader,nounits 2>/dev/null; "
        "echo '---'; "
        "free -m | awk '/Mem:/ {print $3,$2}'; "
        "echo '---'; "
        "uptime | awk -F'load average:' '{print $2}'"
    )
    try:
        out = subprocess.check_output(
            ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=4", ssh_target, cmd],
            text=True, timeout=8, stderr=subprocess.DEVNULL,
        )
        parts = [p.strip() for p in out.split("---")]
        gpu = [x.strip() for x in parts[0].split(",")] if parts and parts[0] else []
        mem = parts[1].split() if len(parts) > 1 and parts[1] else []
        return {
            "gpu_util_pct": float(gpu[0]) if len(gpu) >= 1 else None,
            "vram_used_mib": float(gpu[1]) if len(gpu) >= 2 else None,
            "vram_total_mib": float(gpu[2]) if len(gpu) >= 3 else None,
            "gpu_temp_c": float(gpu[3]) if len(gpu) >= 4 else None,
            "ram_used_mib": float(mem[0]) if len(mem) >= 2 else None,
            "ram_total_mib": float(mem[1]) if len(mem) >= 2 else None,
            "load_avg": parts[2].strip() if len(parts) > 2 else None,
        }
    except Exception:
        return {}


def _pct(vals: list[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int(round((p / 100.0) * (len(s) - 1)))))
    return round(s[idx], 1)


def _student_request(base_url: str, path: str, payload: dict | None, timeout: float) -> tuple[int, float]:
    url = base_url.rstrip("/") + path
    headers = {"Origin": base_url.rstrip("/")}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data else "GET")
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            resp.read()
            return resp.status, (time.perf_counter() - t0) * 1000.0
    except urllib.error.HTTPError as err:
        err.read()
        return err.code, (time.perf_counter() - t0) * 1000.0
    except Exception:
        return 0, (time.perf_counter() - t0) * 1000.0


def run_load_test(
    base_url: str,
    tiers: list[int],
    requests_per_student: int,
    include_ask: bool,
    include_tts: bool,
    course: str,
    timeout: float,
    workstation_ssh: str | None,
) -> dict:
    tier_reports = []
    before_ws = _sample_workstation(workstation_ssh)

    for n_students in tiers:
        jobs = []
        for sid in range(n_students):
            for r in range(requests_per_student):
                slot = (sid + r) % (4 if include_tts else 3)
                if slot == 0:
                    jobs.append(("/api/academy/courses", None))
                elif slot == 1:
                    jobs.append(("/api/health", None))
                elif slot == 2 and include_ask:
                    jobs.append(("/api/academy/ask", {
                        "course": course,
                        "chapter": "Overview",
                        "question": f"Student {sid}: explain the key intuition and one limit of this topic.",
                        "locale": "en",
                    }))
                elif slot == 3 and include_tts:
                    jobs.append(("/api/tts", {
                        "text": "Notice how each weight changes the slope of the decision boundary.",
                        "locale": "en",
                        "voice": "narrator",
                    }))
                else:
                    jobs.append(("/api/academy/courses", None))

        codes = Counter()
        latencies = []
        t_start = time.perf_counter()
        with ThreadPoolExecutor(max_workers=n_students) as pool:
            futs = [pool.submit(_student_request, base_url, p, body, timeout) for p, body in jobs]
            ws_peak = _sample_workstation(workstation_ssh)
            for f in as_completed(futs):
                code, ms = f.result()
                codes[str(code)] += 1
                latencies.append(ms)
        wall_s = max(0.001, time.perf_counter() - t_start)
        total = len(jobs)
        ok = codes.get("200", 0)
        tier_reports.append({
            "concurrent_students": n_students,
            "total_requests": total,
            "wall_time_s": round(wall_s, 2),
            "throughput_rps": round(total / wall_s, 2),
            "success_pct": round(ok / max(total, 1) * 100.0, 1),
            "status_counts": dict(codes),
            "latency_ms": {
                "p50": _pct(latencies, 50),
                "p95": _pct(latencies, 95),
                "p99": _pct(latencies, 99),
                "max": round(max(latencies) if latencies else 0.0, 1),
            },
            "workstation_sample": ws_peak,
        })
        print(
            f"[tier {n_students:>3}] {ok}/{total} OK ({tier_reports[-1]['success_pct']}%) | "
            f"p50={tier_reports[-1]['latency_ms']['p50']}ms p95={tier_reports[-1]['latency_ms']['p95']}ms "
            f"p99={tier_reports[-1]['latency_ms']['p99']}ms | {tier_reports[-1]['throughput_rps']} req/s"
        )

    report = {
        "benchmark": "concurrent_student_load",
        "base_url": base_url,
        "course": course,
        "include_ask": include_ask,
        "include_tts": include_tts,
        "workstation_baseline": before_ws,
        "tiers": tier_reports,
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "scale_latest.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["sadl-vs-rag", "load"], required=True)
    parser.add_argument("--base-url", default="http://127.0.0.1:8784")
    parser.add_argument("--tiers", default="10,30,50,100")
    parser.add_argument("--requests-per-student", type=int, default=2)
    parser.add_argument("--include-ask", action="store_true", help="Include live RAG+LLM /api/academy/ask traffic")
    parser.add_argument("--include-tts", action="store_true", help="Include live Kokoro /api/tts traffic")
    parser.add_argument("--course", default="neural-networks-from-farms")
    parser.add_argument("--timeout", type=float, default=45.0)
    parser.add_argument("--workstation-ssh", default=None)
    args = parser.parse_args()

    if args.mode == "sadl-vs-rag":
        rep = run_sadl_vs_rag()
        print(json.dumps(rep, indent=2))
    else:
        tiers = [int(x.strip()) for x in args.tiers.split(",") if x.strip()]
        rep = run_load_test(
            args.base_url, tiers, args.requests_per_student, args.include_ask,
            args.include_tts, args.course, args.timeout, args.workstation_ssh,
        )
        print(f"Saved report -> {OUT_DIR / 'scale_latest.json'}")


if __name__ == "__main__":
    main()
