"""Demand-Supply (SADL) geometry engine for Fahim Academy RAG.

Implements the exact finite-batch FP32 measurements from:
  SADL: On the Demand-Supply Geometry of Representation Collapse (arXiv:2611.21596v2)
  - Excitation F_exc(U)          (Eq. 3, Appendix A.2 & I.5)
  - Transmission F_tr(H, Z)      (Eqs. 4-5, Appendix A.3 & B)
  - Adaptive Demand q & Deficit  (Eqs. 6-9, Algorithm 1)
  - Collapse taxonomy N/O/D/C    (Section 4.1)
  - Spectral-equalizing selection & orthogonal residual query (Proposition 1 inspired)
"""
from __future__ import annotations

import math

try:
    import numpy as np
except ImportError:  # pragma: no cover - fallback for minimal stdlib-only environments
    np = None

EPS = 1e-6
GAMMA = 9.0
RHO = 1e-3
ALPHA = 0.5


def _as_matrix(rows):
    if np is not None:
        arr = np.asarray(rows, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        return arr
    mat = [[float(v) for v in row] for row in rows]
    return mat


def _stats_numpy(U, eps=EPS):
    U = np.asarray(U, dtype=np.float32)
    if U.ndim != 2 or U.shape[0] == 0 or U.shape[1] == 0:
        return None
    n, d = U.shape
    mu = U.mean(axis=0, keepdims=True)
    Uc = U - mu
    e_raw = float(np.sum(U * U) / (n * d))
    e_u = max(e_raw, eps)
    f_u = float(np.sum(Uc * Uc) / max(n * d * e_u, eps))
    return Uc, mu, e_u, float(np.clip(f_u, 0.0, 1.0))


def excitation(U, *, gamma: float = GAMMA, eps: float = EPS) -> tuple[float, float, float]:
    """Compute exact Eq. (3) excitation F_exc(U), energy fraction f_U, and effective rank.

    Uses the dual Gram matrix (Uc @ Uc.T) / N so cost is O(N^3) instead of O(d^3)
    when N << d (e.g. N=16..32 chunks, d=1024 BGE-M3 embeddings).
    """
    if np is None:
        rows = _as_matrix(U)
        n = len(rows)
        if n < 2 or not rows[0]:
            return 0.0, 0.0, 0.0
        d = len(rows[0])
        mu = [sum(r[j] for r in rows) / n for j in range(d)]
        e_raw = sum(v * v for r in rows for v in r) / (n * d)
        e_u = max(e_raw, eps)
        var = sum((r[j] - mu[j]) ** 2 for r in rows for j in range(d)) / (n * d)
        f_u = min(1.0, max(0.0, var / e_u))
        m_u = min(d, n - 1)
        # Upper-bound proxy when numpy is absent
        k_exc = math.log1p(gamma * d * f_u / m_u) / max(math.log1p(gamma * d / m_u), eps)
        return min(1.0, max(0.0, k_exc)), f_u, float(m_u * f_u)

    parsed = _stats_numpy(U, eps)
    if parsed is None:
        return 0.0, 0.0, 0.0
    Uc, _, e_u, f_u = parsed
    n, d = Uc.shape
    if n < 2:
        return 0.0, 0.0, 0.0
    m_u = min(d, n - 1)
    gram = (Uc @ Uc.T) / float(n)
    eigs = np.maximum(np.linalg.eigvalsh(gram), 0.0)
    logdet = float(np.sum(np.log1p((gamma / e_u) * eigs)))
    denom = float(m_u * math.log1p(gamma * d / m_u))
    k_exc = float(np.clip(logdet / max(denom, eps), 0.0, 1.0))
    total = float(np.sum(eigs))
    if total <= eps:
        erank = 0.0
    else:
        probs = eigs[eigs > eps] / total
        erank = float(np.exp(-np.sum(probs * np.log(probs))))
    return k_exc, f_u, erank


def transmission(
    H,
    Z,
    *,
    gamma: float = GAMMA,
    rho: float = RHO,
    eps: float = EPS,
) -> float:
    """Compute exact Eqs. (4)-(5) regularized canonical correlation transmission F_tr(H, Z).

    Row i of H and row i of Z must correspond to the same sample (chunk or evidence slot).
    """
    if np is None:
        h_rows, z_rows = _as_matrix(H), _as_matrix(Z)
        n = min(len(h_rows), len(z_rows))
        if n < 2:
            return 0.0
        # Mean cosine proxy when numpy is absent
        scores = []
        for i in range(n):
            dot = sum(a * b for a, b in zip(h_rows[i], z_rows[i]))
            nh = math.sqrt(sum(a * a for a in h_rows[i]))
            nz = math.sqrt(sum(b * b for b in z_rows[i]))
            scores.append(abs(dot / max(nh * nz, eps)))
        return min(1.0, max(0.0, sum(scores) / n))

    H = np.asarray(H, dtype=np.float32)
    Z = np.asarray(Z, dtype=np.float32)
    if H.ndim != 2 or Z.ndim != 2 or H.shape[0] != Z.shape[0] or H.shape[0] < 2:
        return 0.0
    n, d_h = H.shape
    _, d_z = Z.shape
    Hc = H - H.mean(axis=0, keepdims=True)
    Zc = Z - Z.mean(axis=0, keepdims=True)

    Uh, sh, _ = np.linalg.svd(Hc, full_matrices=False)
    Uz, sz, _ = np.linalg.svd(Zc, full_matrices=False)
    tau_h = max(float(np.sum(sh * sh) / (n * d_h)), eps)
    tau_z = max(float(np.sum(sz * sz) / (n * d_z)), eps)

    # Regularized whitened cross-covariance singular values (exact rCCA spectrum)
    wh = sh / np.sqrt((sh * sh) + n * rho * tau_h)
    wz = sz / np.sqrt((sz * sz) + n * rho * tau_z)
    k_tilde = (wh[:, None] * (Uh.T @ Uz)) * wz[None, :]
    s_vals = np.linalg.svd(k_tilde, compute_uv=False)

    m = min(d_h, d_z, n - 1)
    k_tr = float(np.sum(np.log1p(gamma * s_vals * s_vals)) / max(m * math.log1p(gamma), eps))
    return float(np.clip(k_tr, 0.0, 1.0))


def demand_and_deficit(
    d_loss: float,
    d_zero: float,
    q_exc: float,
    k_exc: float,
    k_tr: float,
    *,
    alpha: float = ALPHA,
    eps: float = EPS,
) -> dict:
    """Algorithm 1 scalar readout: computes q, k, one-sided penalty S, and active repair branch."""
    q_reg = min(1.0, max(0.0, 1.0 - (float(d_loss) / max(float(d_zero), eps))))
    q_exc = min(1.0, max(0.0, float(q_exc)))
    q = math.exp((1.0 - alpha) * math.log(q_reg + eps) + alpha * math.log(q_exc + eps))
    k = min(float(k_exc), float(k_tr))
    deficit = max(0.0, math.log((q + eps) / (k + eps)))
    branch = "none" if k >= q else ("excitation" if k_exc <= k_tr else "transmission")
    return {
        "q_reg": round(q_reg, 4),
        "q_exc": round(q_exc, 4),
        "q": round(q, 4),
        "k_exc": round(float(k_exc), 4),
        "k_tr": round(float(k_tr), 4),
        "k": round(k, 4),
        "S": round(deficit * deficit, 6),
        "deficit": round(deficit, 4),
        "branch": branch,
    }


def classify_pool(f_h: float, ground_ok: bool = True) -> str:
    """Section 4.1 N/O/D/C collapse taxonomy applied to a chunk pool."""
    if f_h < 0.05:
        return "collapsed"
    if f_h < 0.50:
        return "degraded"
    if not ground_ok:
        return "over_regularized"
    return "normal"


def pedagogical_demand(
    *,
    stage: str = "explain",
    bkt_mastery: float | None = None,
    attempts: int = 0,
    sketch_error: float = 0.0,
    has_misconception: bool = False,
) -> float:
    """Compute pedagogical diversity demand q_exc in [0.2, 0.9] from live Fahim learner state."""
    base = {
        "lookup": 0.25,
        "elicit": 0.45,
        "observe": 0.50,
        "explain": 0.58,
        "worked-example": 0.62,
        "confront": 0.72,
        "practice-transfer": 0.74,
        "grade_open": 0.75,
        "transfer": 0.70,
    }.get(stage, 0.55)
    boost = 0.0
    if bkt_mastery is not None:
        if bkt_mastery < 0.40:
            boost += 0.14
        elif bkt_mastery > 0.85 and stage in ("lookup", "explain"):
            boost -= 0.12
    if attempts >= 2:
        boost += 0.10
    if sketch_error > 0.05:
        boost += 0.12
    if has_misconception:
        boost += 0.10
    return round(min(0.90, max(0.20, base + boost)), 4)


def spectral_select(
    H,
    rel_scores,
    k_max: int,
    *,
    q_target: float,
    gamma: float = GAMMA,
    eps: float = EPS,
) -> list[int]:
    """One-sided deficit-gated greedy log-det selector (Proposition 1 inspired).

    Starts from the highest-relevance chunk and greedily adds chunks maximizing
    marginal excitation gain weighted by relevance, stopping early once
    F_exc(selected) >= q_target (S = 0).
    """
    if np is None:
        order = sorted(range(len(rel_scores)), key=lambda i: rel_scores[i], reverse=True)
        return order[: max(0, k_max)]

    H = np.asarray(H, dtype=np.float32)
    scores = np.asarray(rel_scores, dtype=np.float32)
    n = H.shape[0]
    if n == 0 or k_max <= 0:
        return []
    # Normalize relevance scores to [0, 1]
    s_min, s_max = float(scores.min()), float(scores.max())
    norm_rel = (scores - s_min) / max(s_max - s_min, eps) if s_max > s_min else np.ones_like(scores)

    chosen = [int(np.argmax(scores))]
    while len(chosen) < min(k_max, n):
        cur_exc, _, _ = excitation(H[chosen], gamma=gamma, eps=eps)
        if len(chosen) >= 2 and cur_exc >= q_target:
            break  # One-sided gate: supply meets demand (S = 0)
        best_idx = None
        best_gain = -1.0
        for idx in range(n):
            if idx in chosen:
                continue
            cand_exc, _, _ = excitation(H[chosen + [idx]], gamma=gamma, eps=eps)
            gain = max(0.0, cand_exc - cur_exc) * float(0.45 + 0.55 * norm_rel[idx])
            if gain > best_gain:
                best_gain = gain
                best_idx = idx
        if best_idx is None:
            break
        chosen.append(best_idx)
    return chosen


def orthogonal_residual_query(
    q_vec,
    selected,
    mu_corpus=None,
    *,
    beta_mean: float = 0.5,
    beta_subspace: float = 0.7,
    eps: float = EPS,
):
    """Project query into the orthogonal complement of already-retrieved chunks
    and the shared corpus mean (defeating Section 3.1 shared-component domination).
    """
    if np is None:
        return list(q_vec)
    q = np.asarray(q_vec, dtype=np.float32).copy()
    if mu_corpus is not None:
        mu = np.asarray(mu_corpus, dtype=np.float32)
        mu_n = float(np.linalg.norm(mu))
        if mu_n > eps:
            mu = mu / mu_n
            q = q - beta_mean * float(np.dot(q, mu)) * mu
    sel = np.asarray(selected, dtype=np.float32)
    if sel.ndim == 2 and sel.shape[0] > 0:
        basis, _ = np.linalg.qr(sel.T, mode="reduced")
        q = q - beta_subspace * (basis @ (basis.T @ q))
    norm = float(np.linalg.norm(q))
    return (q / max(norm, eps)).tolist()


def audit_pool(H, Z=None, *, d_loss: float = 0.25, d_zero: float = 1.0, q_exc: float = 0.65) -> dict:
    """Compute a complete Studio Collapse Radar report for a dataset or lesson pool."""
    k_exc, f_h, erank = excitation(H)
    k_tr = transmission(H, Z) if Z is not None else k_exc
    report = demand_and_deficit(d_loss, d_zero, q_exc, k_exc, k_tr)
    status = classify_pool(f_h, ground_ok=report["q_reg"] >= 0.30)
    return {
        **report,
        "f_H": round(f_h, 4),
        "erank": round(erank, 2),
        "status": status,
        "transmission_leak": bool(Z is not None and k_tr + 0.15 < k_exc),
    }
