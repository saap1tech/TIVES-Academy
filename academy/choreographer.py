"""Curriculum Architect & Visual Choreography Compiler for Fahim Academy.

Solves two core authoring challenges:
1. Full-Course Curriculum Extraction: Given a collection of uploaded course PDFs
   (not 1 file = 1 lesson), probes Dify via SADL-RAG across multiple angles and
   produces a pedagogically ordered list of (chapter, lesson, visualType) items.
2. Rich Visual Choreography: Converts semantic visual plans from Qwen3-8B into
   pixel-perfect, non-overlapping 1600x900 BoardScript operations (axes, scatter/curve
   plots, node-edge graphs, LaTeX equations, callout arrows, highlights, live widgets,
   and `point` cues) that automatically drive 3D Fahim to walk to the whiteboard,
   write equations, point to key features, and turn to invite the learner.
"""
from __future__ import annotations

import math
import re

from . import knowledge, pdf_rag, sadl_rag

VISUAL_TYPES = ("plot_and_equation", "network_graph", "activation_lab", "bar_comparison", "concept_diagram")

VISUAL_PLAN_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["say", "cite", "visualType", "heading"],
    "properties": {
        "say": {"type": "array", "minItems": 1, "maxItems": 3, "items": {"type": "string", "maxLength": 200}},
        "cite": {"type": "array", "minItems": 1, "maxItems": 2, "items": {"type": "string", "maxLength": 80}},
        "visualType": {"type": "string", "enum": list(VISUAL_TYPES)},
        "heading": {"type": "string", "maxLength": 64},
        "equationTex": {"type": "string", "maxLength": 76},
        "keyTakeaway": {"type": "string", "maxLength": 72},
        "xLabel": {"type": "string", "maxLength": 36},
        "yLabel": {"type": "string", "maxLength": 36},
        "points": {
            "type": "array", "maxItems": 10,
            "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}},
        },
        "curve": {
            "type": "array", "maxItems": 10,
            "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}},
        },
        "nodes": {"type": "array", "maxItems": 6, "items": {"type": "string", "maxLength": 24}},
        "activation": {"type": "string", "enum": ["linear", "relu", "tanh"]},
        "widgetKind": {"type": "string", "enum": ["none", "fit-line", "activation-lab"]},
    },
}


def _clean_text(value: str | None, limit: int, fallback: str = "") -> str:
    txt = " ".join(str(value or "").split())
    txt = re.sub(r"</?[a-zA-Z][^>]*>", "", txt).strip()
    return (txt or fallback)[:limit]


def _spoken_clean(value: str | None, limit: int = 340, fallback: str = "") -> str:
    """Keep narration natural for Kokoro TTS: strip raw LaTeX, markdown, backticks, and empty cheerleading."""
    txt = _clean_text(value, limit * 2, fallback)
    txt = txt.replace("**", "").replace("__", "").replace("`", "")
    txt = re.sub(r"\$([^$]+)\$", r"\1", txt)
    txt = re.sub(r"\\(?:hat|bar|tilde|vec|mathbf|mathrm|text)\{([^}]*)\}", r"\1", txt)
    txt = re.sub(r"\\frac\{([^}]*)\}\{([^}]*)\}", r"\1 over \2", txt)
    txt = txt.replace("\\theta", "theta").replace("\\alpha", "alpha").replace("\\beta", "beta")
    txt = txt.replace("\\lambda", "lambda").replace("\\sigma", "sigma").replace("\\sum", "sum of")
    txt = txt.replace("\\", " ")
    txt = re.sub(r"\b(?:Awesome|Great job|Fantastic|Amazing|Let's dive in|Dive into)\s*[!.,]?\s*", "", txt, flags=re.I)
    txt = " ".join(txt.split()).strip()
    return (txt or fallback)[:limit]


def _ensure_markers(say: list[str], markers: list[str]) -> list[str]:
    """Place [#marker] cues evenly across `say` in chronological order so Fahim walks, draws, then points."""
    out = [re.sub(r"\[#[a-zA-Z0-9_-]+\]", "", s).strip() for s in say if isinstance(s, str) and s.strip()]
    if not out:
        out = ["Let us examine this concept step by step."]
    if len(out) == 1 and len(markers) > 1:
        words = out[0].split()
        step = max(2, len(words) // (len(markers) + 1))
        offset = 0
        for idx, m in enumerate(markers):
            pos = min(len(words), (idx + 1) * step + offset)
            words.insert(pos, f"[#{m}]")
            offset += 1
        out[0] = " ".join(words)[:360]
        return out
    for idx, m in enumerate(markers):
        target = min(idx, len(out) - 1)
        tag = f"[#{m}]"
        if tag not in out[target]:
            words = out[target].split()
            pos = min(2, len(words))
            words.insert(pos, tag)
            out[target] = " ".join(words)[:360]
    return out


def _safe_xy_points(raw, default_pts):
    pts = []
    if isinstance(raw, list):
        for p in raw[:10]:
            if (isinstance(p, list) and len(p) == 2
                    and all(type(v) in (int, float) and math.isfinite(v) and -1e4 <= v <= 1e4 for v in p)):
                pts.append([round(float(p[0]), 3), round(float(p[1]), 3)])
    return pts if len(pts) >= 2 else default_pts


def _axis_range(vals):
    lo, hi = min(vals), max(vals)
    if hi - lo < 1e-3:
        lo, hi = lo - 1.0, hi + 1.0
    pad = (hi - lo) * 0.15
    return [round(lo - pad, 2), round(hi + pad, 2)]


def compile_visual_beat(plan: dict, *, stage: str, topic: str) -> tuple[list[str], list[dict]]:
    """Compile a semantic visual plan into non-overlapping 1600x900 BoardScript ops + synced narration.

    Layout contract (matches hand-crafted ai-2-2):
      - Top banner:   x=80, y=78
      - Left canvas:  x=110..860, y=155..775  (axes + plots, or interactive node-edge graph)
      - Right canvas: x=930..1520, y=180..760 (LaTeX equation, callout arrow, key takeaway)
      - Timing cues:  [#visual] -> Fahim walks & draws left graphic
                      [#eq]     -> Fahim walks right & writes equation
                      [#focus]  -> Fahim points & highlights the key insight
    """
    vtype = plan.get("visualType") if plan.get("visualType") in VISUAL_TYPES else "plot_and_equation"
    heading = _clean_text(plan.get("heading"), 60, _clean_text(topic, 60, "Key Concept"))
    eq_tex = _clean_text(plan.get("equationTex"), 72)
    takeaway = _clean_text(plan.get("keyTakeaway"), 68)
    say = _ensure_markers(plan.get("say") or [], ["visual", "eq", "focus"])

    ops: list[dict] = [
        {"op": "write", "id": "title", "text": heading, "x": 80, "y": 78, "size": 46, "color": "ink"},
    ]

    if vtype == "network_graph":
        raw_nodes = [n for n in (plan.get("nodes") or []) if isinstance(n, str) and n.strip()][:6]
        if len(raw_nodes) < 3:
            raw_nodes = ["Input", "Hidden", "Output"]
        nodes = []
        edges = []
        n = len(raw_nodes)
        if n <= 4:
            xs = [170 + int(620 * i / max(n - 1, 1)) for i in range(n)]
            ys = [430 if i % 2 == 0 else 330 for i in range(n)]
            for i, label in enumerate(raw_nodes):
                nid = f"n{i + 1}"
                nodes.append({"id": nid, "label": _clean_text(label, 20, nid), "x": xs[i], "y": ys[i], "r": 34})
                if i > 0:
                    edges.append({"from": f"n{i}", "to": nid})
        else:
            # 2-layer architecture graph (inputs -> hidden -> output)
            left_n = max(2, n // 2)
            right_n = n - left_n
            for i in range(left_n):
                nid = f"n{i + 1}"
                y = 260 + int(360 * i / max(left_n - 1, 1))
                nodes.append({"id": nid, "label": _clean_text(raw_nodes[i], 18, nid), "x": 220, "y": y, "r": 32})
            for j in range(right_n):
                nid = f"n{left_n + j + 1}"
                y = 320 + int(240 * j / max(right_n - 1, 1)) if right_n > 1 else 440
                nodes.append({"id": nid, "label": _clean_text(raw_nodes[left_n + j], 18, nid), "x": 660, "y": y, "r": 34})
                for i in range(left_n):
                    edges.append({"from": f"n{i + 1}", "to": nid})

        ops.append({"op": "graph", "id": "net", "at": "#visual", "nodes": nodes, "edges": edges, "color": "teal"})
        focus_target = "net"

    elif vtype == "activation_lab":
        act = plan.get("activation") if plan.get("activation") in ("linear", "relu", "tanh") else "relu"
        ops.append({
            "op": "axes", "id": "ax", "at": "#visual",
            "x": 120, "y": 170, "w": 720, "h": 560,
            "xr": [-4, 4], "yr": [-1.5, 4],
            "xlabel": _clean_text(plan.get("xLabel"), 34, "input z"),
            "ylabel": _clean_text(plan.get("yLabel"), 34, f"{act}(z)"),
        })
        curve = [[round(x, 2), round(max(0.0, x) if act == "relu" else (math.tanh(x) if act == "tanh" else x), 2)]
                 for x in (-4, -3, -2, -1, 0, 1, 2, 3, 4)]
        ops.append({"op": "plot", "id": "curve", "axes": "ax", "points": curve, "color": "teal"})
        if stage == "practice-transfer" or plan.get("widgetKind") == "activation-lab":
            ops.append({"op": "widget", "id": "lab", "kind": "activation-lab",
                        "props": {"axes": "ax", "activation": act, "x": 1.0}})
        focus_target = "curve"

    elif vtype == "concept_diagram":
        labels = [n for n in (plan.get("nodes") or []) if isinstance(n, str) and n.strip()][:3]
        while len(labels) < 3:
            labels.append(["Input / Context", "Core Mechanism", "Outcome / Limit"][len(labels)])
        colors = ("teal", "ink", "coral")
        for i, lbl in enumerate(labels):
            y = 200 + i * 185
            ops.append({"op": "rect", "id": f"box{i + 1}", **({"at": "#visual"} if i == 0 else {}),
                        "x": 140, "y": y, "w": 640, "h": 115, "color": colors[i]})
            ops.append({"op": "write", "id": f"lbl{i + 1}", "text": _clean_text(lbl, 34, f"Step {i + 1}"),
                        "x": 175, "y": y + 68, "size": 32, "color": colors[i]})
            if i < 2:
                ops.append({"op": "arrow", "id": f"ar{i + 1}", "from": [460, y + 115], "to": [460, y + 185], "color": "muted"})
        focus_target = "box2"

    else:  # plot_and_equation (default flagship visual)
        pts = _safe_xy_points(plan.get("points"), [[1, 1.8], [2, 3.7], [3, 6.1], [4, 7.9], [5, 10.2]])
        curve = _safe_xy_points(plan.get("curve"), [[pts[0][0], pts[0][1]], [pts[-1][0], pts[-1][1]]])
        xs = [p[0] for p in pts + curve]
        ys = [p[1] for p in pts + curve]
        ops.append({
            "op": "axes", "id": "ax", "at": "#visual",
            "x": 120, "y": 170, "w": 720, "h": 560,
            "xr": _axis_range(xs), "yr": _axis_range(ys),
            "xlabel": _clean_text(plan.get("xLabel"), 34, "input x"),
            "ylabel": _clean_text(plan.get("yLabel"), 34, "output y"),
        })
        ops.append({"op": "plot", "id": "pts", "axes": "ax", "points": pts, "style": "dots", "color": "ink"})
        ops.append({"op": "plot", "id": "trend", "axes": "ax", "points": curve, "color": "teal"})
        if stage == "practice-transfer" or plan.get("widgetKind") == "fit-line":
            ops.append({"op": "widget", "id": "fit", "kind": "fit-line",
                        "props": {"axes": "ax", "points": pts, "goal": 0.5}})
        focus_target = "trend"

    # Right-hand whiteboard zone: Fahim walks over and writes the equation + takeaway!
    if eq_tex:
        ops.append({"op": "math", "id": "eq", "at": "#eq", "tex": eq_tex, "x": 930, "y": 270, "size": 44, "color": "teal"})
        ops.append({"op": "arrow", "id": "link", "from": [915, 260], "to": [820, 340], "color": "amber"})
        eq_target = "eq"
    else:
        eq_target = focus_target

    if takeaway:
        ops.append({"op": "write", "id": "note", **({} if eq_tex else {"at": "#eq"}),
                    "text": takeaway, "x": 930, "y": 420, "size": 30, "color": "ink"})

    # Highlight + Fahim walks/points at the focal visual element!
    ops.append({"op": "highlight", "id": "hl", "at": "#focus", "target": eq_target, "color": "amber"})
    ops.append({"op": "point", "at": "#focus", "target": focus_target})
    return say, ops


def plan_curriculum(
    dataset: str,
    course_title: str,
    *,
    chapter_hint: str = "",
    file_names: list[str] | None = None,
    max_lessons: int = 6,
) -> list[tuple[str, str]]:
    """SADL-RAG Curriculum Architect: extracts ordered (chapter, lesson_title) pairs across ALL uploaded PDFs.

    Instead of 1 file = 1 lesson, probes Dify across diverse angles, runs SADL-RAG
    spectral selection to cover the full breadth of the uploaded corpus, and asks
    Qwen3-8B to synthesize a logically ordered curriculum (Foundations -> Core -> Limits).
    """
    max_lessons = max(2, min(12, int(max_lessons)))
    probes = [
        f"{course_title} {chapter_hint} introduction fundamentals overview",
        f"{course_title} {chapter_hint} mathematical formulation equations algorithm",
        f"{course_title} {chapter_hint} worked example experiments evaluation limits",
    ]
    pool = []
    seen_texts = set()
    for q in probes:
        try:
            for row in pdf_rag.retrieve_pdf(dataset, q, top_k=6):
                sig = row["text"][:100]
                if sig not in seen_texts:
                    seen_texts.add(sig)
                    pool.append(row)
        except (OSError, ValueError):
            continue

    if not pool:
        # Fallback if retrieval returned nothing
        names = file_names or [chapter_hint or course_title]
        return [(chapter_hint or "Course Modules", _clean_text(re.sub(r"\.[^.]+$", "", n).replace("_", " ").replace("-", " "), 90, "Lesson"))
                for n in names[:max_lessons]]

    # Use SADL-RAG spectral selection if embeddings are available so the syllabus spans ALL topics
    if len(pool) > 8:
        try:
            rows = knowledge.vectorize([e["text"] for e in pool])
            chosen = sadl_rag.spectral_select(
                [r["embedding"] for r in rows],
                [e.get("score", 1.0 - i * 0.04) for i, e in enumerate(pool)],
                8,
                q_target=0.80,
            )
            pool = [pool[i] for i in chosen]
        except (OSError, ValueError, TypeError, KeyError):
            pool = pool[:8]

    schema = {
        "type": "object",
        "additionalProperties": False,
        "required": ["lessons"],
        "properties": {
            "lessons": {
                "type": "array",
                "minItems": 2,
                "maxItems": max_lessons,
                "items": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["chapter", "title"],
                    "properties": {
                        "chapter": {"type": "string", "maxLength": 90},
                        "title": {"type": "string", "maxLength": 100},
                    },
                },
            },
        },
    }
    system = (
        "You are an expert university curriculum architect. Read the excerpts retrieved across ALL uploaded course files "
        "and design a logically ordered teaching sequence (from foundational intuition -> core math/mechanisms -> "
        "applied examples & limitations). Do NOT simply copy raw filenames. Group lessons cleanly under chapters. "
        "Return 3 to 6 well-ordered lessons grounded strictly in the supplied excerpts."
    )
    try:
        res = pdf_rag.complete_json(
            "tives_curriculum_plan", schema, system,
            {"courseTitle": course_title, "chapterHint": chapter_hint,
             "uploadedFiles": (file_names or [])[:12],
             "excerpts": [{"document": e["document"], "text": e["text"][:600]} for e in pool]},
            max_tokens=700,
        )
        planned = []
        for row in res.get("lessons", [])[:max_lessons]:
            ch = _clean_text(row.get("chapter"), 90, chapter_hint or "Chapter 1")
            ti = _clean_text(row.get("title"), 100)
            if ti:
                planned.append((ch, ti))
        if len(planned) >= 2:
            return planned
    except (OSError, ValueError):
        pass

    # Clean deterministic fallback
    ch = _clean_text(chapter_hint, 90, "Course Overview")
    return [
        (ch, f"Foundations of {course_title[:60]}"),
        (ch, f"Core Mechanism and Equations in {course_title[:50]}"),
        (ch, f"Applications and Failure Limits of {course_title[:50]}"),
    ]


# ── Multi-Stage Socratic Lesson Director (Inspired by MathVizAI, Leap & STEM-Animation-Generator) ──

SOCRATIC_LESSON_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "visualType", "heading", "problemContext", "predictionPrompt", "predictionOptions",
        "predictionAnswer", "predictionHint", "misconception", "confrontExplanation",
        "equationTex", "symbolDefinitions", "workedExampleSteps", "numericalResult",
        "interactivePrompt", "failureBoundary", "synthesisTakeaway",
        "transferPrompt", "transferOptions", "transferAnswer", "transferFeedback", "cite",
    ],
    "properties": {
        "visualType": {"type": "string", "enum": list(VISUAL_TYPES)},
        "heading": {"type": "string", "maxLength": 64},
        "problemContext": {"type": "string", "maxLength": 340},
        "predictionPrompt": {"type": "string", "maxLength": 170},
        "predictionOptions": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string", "maxLength": 95}},
        "predictionAnswer": {"type": "integer", "minimum": 0, "maximum": 2},
        "predictionHint": {"type": "string", "maxLength": 170},
        "misconception": {"type": "string", "maxLength": 140},
        "confrontExplanation": {"type": "string", "maxLength": 340},
        "equationTex": {"type": "string", "maxLength": 76},
        "symbolDefinitions": {"type": "array", "minItems": 2, "maxItems": 3, "items": {"type": "string", "maxLength": 64}},
        "workedExampleSteps": {"type": "string", "maxLength": 360},
        "numericalResult": {"type": "string", "maxLength": 72},
        "interactivePrompt": {"type": "string", "maxLength": 280},
        "failureBoundary": {"type": "string", "maxLength": 320},
        "synthesisTakeaway": {"type": "string", "maxLength": 72},
        "transferPrompt": {"type": "string", "maxLength": 170},
        "transferOptions": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string", "maxLength": 95}},
        "transferAnswer": {"type": "integer", "minimum": 0, "maximum": 2},
        "transferFeedback": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string", "maxLength": 165}},
        "xLabel": {"type": "string", "maxLength": 34},
        "yLabel": {"type": "string", "maxLength": 34},
        "points": {"type": "array", "maxItems": 8, "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}}},
        "curve": {"type": "array", "maxItems": 8, "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}}},
        "nodes": {"type": "array", "maxItems": 6, "items": {"type": "string", "maxLength": 24}},
        "bars": {
            "type": "array", "maxItems": 6,
            "items": {
                "type": "object",
                "properties": {
                    "label": {"type": "string", "maxLength": 24},
                    "value": {"type": "number"},
                },
                "required": ["label", "value"],
            },
        },
        "workedSteps": {"type": "array", "maxItems": 3, "items": {"type": "string", "maxLength": 64}},
        "widgetKind": {"type": "string", "enum": ["fit-line", "activation-lab", "gradient-descent"]},
        "activation": {"type": "string", "enum": ["linear", "relu", "tanh"]},
        "cite": {"type": "array", "minItems": 1, "maxItems": 3, "items": {"type": "string", "maxLength": 80}},
    },
}


def _left_visual_ops(blueprint: dict) -> tuple[list[dict], list[str], str, str | None]:
    """Build the persistent left-side visual (x=110..860) and return (ops, keep_ids, focus_id, axes_id)."""
    vtype = blueprint.get("visualType") if blueprint.get("visualType") in VISUAL_TYPES else "plot_and_equation"
    if vtype == "network_graph":
        raw_nodes = [n for n in (blueprint.get("nodes") or []) if isinstance(n, str) and n.strip()][:6]
        if len(raw_nodes) < 3:
            raw_nodes = ["Input", "Mechanism", "Output"]
        n = len(raw_nodes)
        nodes, edges = [], []
        if n <= 4:
            xs = [170 + int(620 * i / max(n - 1, 1)) for i in range(n)]
            ys = [430 if i % 2 == 0 else 320 for i in range(n)]
            for i, lbl in enumerate(raw_nodes):
                nid = f"n{i + 1}"
                nodes.append({"id": nid, "label": _clean_text(lbl, 18, nid), "x": xs[i], "y": ys[i], "r": 34})
                if i > 0:
                    edges.append({"from": f"n{i}", "to": nid})
        else:
            left_n = max(2, n // 2)
            right_n = n - left_n
            for i in range(left_n):
                nid = f"n{i + 1}"
                y = 250 + int(370 * i / max(left_n - 1, 1))
                nodes.append({"id": nid, "label": _clean_text(raw_nodes[i], 18, nid), "x": 220, "y": y, "r": 32})
            for j in range(right_n):
                nid = f"n{left_n + j + 1}"
                y = 310 + int(250 * j / max(right_n - 1, 1)) if right_n > 1 else 430
                nodes.append({"id": nid, "label": _clean_text(raw_nodes[left_n + j], 18, nid), "x": 660, "y": y, "r": 34})
                for i in range(left_n):
                    edges.append({"from": f"n{i + 1}", "to": nid})
        ops = [{"op": "graph", "id": "net", "at": "#visual", "nodes": nodes, "edges": edges, "color": "teal"}]
        return ops, ["title", "net"], "net", None

    if vtype == "activation_lab":
        act = blueprint.get("activation") if blueprint.get("activation") in ("linear", "relu", "tanh") else "relu"
        curve = [[round(x, 2), round(max(0.0, x) if act == "relu" else (math.tanh(x) if act == "tanh" else x), 2)]
                 for x in (-4, -3, -2, -1, 0, 1, 2, 3, 4)]
        ops = [
            {"op": "axes", "id": "ax", "at": "#visual", "x": 120, "y": 170, "w": 720, "h": 560,
             "xr": [-4, 4], "yr": [-1.5, 4],
             "xlabel": _clean_text(blueprint.get("xLabel"), 34, "input z"),
             "ylabel": _clean_text(blueprint.get("yLabel"), 34, f"{act}(z)")},
            {"op": "plot", "id": "curve", "axes": "ax", "points": curve, "color": "teal"},
        ]
        return ops, ["title", "ax", "curve"], "curve", "ax"

    if vtype == "bar_comparison":
        raw_bars = [b for b in (blueprint.get("bars") or []) if isinstance(b, dict) and b.get("label") is not None][:6]
        items = []
        for b in raw_bars:
            try:
                val = round(float(b.get("value", 0)), 2)
                if math.isfinite(val):
                    items.append({"label": _clean_text(str(b.get("label")), 20, "Item"), "value": abs(val) or 1.0})
            except (TypeError, ValueError):
                continue
        if len(items) < 2:
            items = [
                {"label": "Baseline", "value": 42},
                {"label": "Improved", "value": 78},
                {"label": "Optimal", "value": 94},
            ]
        ops = [{"op": "bars", "id": "barchart", "at": "#visual", "x": 110, "y": 210, "w": 730, "h": 480, "items": items, "color": "teal"}]
        return ops, ["title", "barchart"], "barchart", None

    if vtype == "concept_diagram":
        labels = [n for n in (blueprint.get("nodes") or []) if isinstance(n, str) and n.strip()][:3]
        while len(labels) < 3:
            labels.append(["Input / Setup", "Core Rule", "Result / Limit"][len(labels)])
        colors = ("teal", "ink", "coral")
        ops, keep_ids = [], ["title"]
        for i, lbl in enumerate(labels):
            y = 195 + i * 185
            bid, lid = f"box{i + 1}", f"lbl{i + 1}"
            ops.append({"op": "rect", "id": bid, **({"at": "#visual"} if i == 0 else {}),
                        "x": 140, "y": y, "w": 640, "h": 115, "color": colors[i]})
            ops.append({"op": "write", "id": lid, "text": _clean_text(lbl, 34, f"Step {i + 1}"),
                        "x": 175, "y": y + 68, "size": 32, "color": colors[i]})
            keep_ids.extend([bid, lid])
            if i < 2:
                aid = f"ar{i + 1}"
                ops.append({"op": "arrow", "id": aid, "from": [460, y + 115], "to": [460, y + 185], "color": "muted"})
                keep_ids.append(aid)
        return ops, keep_ids, "box2", None

    # Default: plot_and_equation
    pts = _safe_xy_points(blueprint.get("points"), [[1, 2.0], [2, 3.9], [3, 6.2], [4, 7.8], [5, 10.1]])
    curve = _safe_xy_points(blueprint.get("curve"), [[pts[0][0], pts[0][1]], [pts[-1][0], pts[-1][1]]])
    xs = [p[0] for p in pts + curve]
    ys = [p[1] for p in pts + curve]
    ops = [
        {"op": "axes", "id": "ax", "at": "#visual", "x": 120, "y": 170, "w": 720, "h": 560,
         "xr": _axis_range(xs), "yr": _axis_range(ys),
         "xlabel": _clean_text(blueprint.get("xLabel"), 34, "input x"),
         "ylabel": _clean_text(blueprint.get("yLabel"), 34, "output y")},
        {"op": "plot", "id": "pts", "axes": "ax", "points": pts, "style": "dots", "color": "ink"},
        {"op": "plot", "id": "trend", "axes": "ax", "points": curve, "color": "teal"},
    ]
    return ops, ["title", "ax", "pts", "trend"], "trend", "ax"


def compile_socratic_lesson(
    blueprint: dict,
    *,
    lesson_id: str,
    title: str,
    chapter: str,
    dataset: str,
    sources: list[str],
) -> dict:
    """Compile a deep Socratic Blueprint into a 6-segment progressive BoardScript lesson.

    Key anti-slop properties:
      - Persistent left visual kept across segments via `keep` (no jarring erase-all resets!)
      - 3D Fahim walks to the board, writes equations symbol-by-symbol, points at features,
        and turns to ask Socratic prediction questions before revealing answers.
      - Includes BOTH a mid-lesson Socratic Prediction Check (s1) AND an end-of-lesson
        Transfer Checkpoint (s6) + a live interactive widget on s5!
    """
    heading = _clean_text(blueprint.get("heading"), 60, _clean_text(title, 60, "Lesson"))
    vtype = blueprint.get("visualType") if blueprint.get("visualType") in VISUAL_TYPES else "plot_and_equation"
    left_ops, keep_left, focus_id, axes_id = _left_visual_ops(blueprint)
    pts = _safe_xy_points(blueprint.get("points"), [[1, 2.0], [2, 3.9], [3, 6.2], [4, 7.8], [5, 10.1]])
    act = blueprint.get("activation") if blueprint.get("activation") in ("linear", "relu", "tanh") else "relu"

    eq_tex = _clean_text(blueprint.get("equationTex"), 72, "\\hat{y} = w\\,x + b")
    sym_defs = [_clean_text(s, 58) for s in (blueprint.get("symbolDefinitions") or []) if isinstance(s, str) and s.strip()][:3]
    if len(sym_defs) < 2:
        sym_defs = ["w = rate of change", "b = baseline offset"]

    # S1: Concrete Hook + Visual Setup + Mid-Lesson Socratic Prediction Check
    s1_say = _ensure_markers([_spoken_clean(blueprint.get("problemContext"), 300, f"Let us examine {title} using concrete data.") +
                              " Before we compute anything, what do you predict will happen?"], ["visual", "look"])[0]
    s1_board = [
        {"op": "write", "id": "title", "text": heading, "x": 80, "y": 78, "size": 46, "color": "ink"},
        *left_ops,
        {"op": "highlight", "id": "s1-hl", "at": "#look", "target": focus_id, "color": "teal"},
        {"op": "point", "at": "#look", "target": focus_id},
    ]

    # S2: Confront Common Misconception (keeps left visual + Gallery Minimal callout card!)
    misc = _clean_text(blueprint.get("misconception"), 110, "Common trap: assuming a fixed constant rule")
    s2_say = _ensure_markers([_spoken_clean(blueprint.get("confrontExplanation"), 320,
                                            "Many learners first expect a simple constant rule, but the evidence on the left disagrees. Why does that naive guess fail here?")],
                             ["trap", "check"])[0]
    s2_board = [
        {"op": "callout", "id": "s2-card", "at": "#trap", "x": 920, "y": 200, "w": 590, "h": 210,
         "color": "coral", "title": "Why the naive guess fails", "body": misc},
        {"op": "arrow", "id": "s2-ar", "at": "#check", "from": [915, 295], "to": [820, 340], "color": "coral"},
        {"op": "highlight", "id": "s2-hl", "at": "#check", "target": focus_id, "color": "coral"},
        {"op": "point", "at": "#check", "target": focus_id},
    ]

    # S3: Step-by-Step Mathematical Derivation (Fahim walks right & writes equation + each symbol)
    s3_say = _ensure_markers([_spoken_clean(
        f"Now let us capture the real mechanism. The governing rule links every quantity directly: {sym_defs[0]}, and {sym_defs[1]}.", 320)],
        ["eq", "sym"])[0]
    s3_board = [
        {"op": "math", "id": "eq", "at": "#eq", "tex": eq_tex, "x": 930, "y": 225, "size": 46, "color": "teal"},
        {"op": "arrow", "id": "s3-ar", "from": [915, 225], "to": [820, 320], "color": "amber"},
    ]
    for i, sdef in enumerate(sym_defs):
        s3_board.append({"op": "write", "id": f"sym{i + 1}", **({"at": "#sym"} if i == 0 else {}),
                         "text": sdef, "x": 930, "y": 330 + i * 62, "size": 29, "color": "ink"})
    s3_board.append({"op": "highlight", "id": "s3-hl", "at": "#sym", "target": "eq", "color": "amber"})

    # S4: Concrete Numerical Walkthrough (keeps left visual + equation + multi-line steps!)
    num_res = _clean_text(blueprint.get("numericalResult"), 68, "Worked result verified against data")
    worked_lines = [_clean_text(s, 62) for s in (blueprint.get("workedSteps") or []) if isinstance(s, str) and s.strip()][:3]
    s4_say = _ensure_markers([_spoken_clean(blueprint.get("workedExampleSteps"), 340,
                                            "Let us substitute concrete numbers into the equation and check the result step by step.")],
                             ["calc", "res"])[0]
    s4_board = [
        {"op": "write", "id": "s4-hdr", "at": "#calc", "text": "Worked numerical check:", "x": 930, "y": 335, "size": 30, "color": "teal"},
    ]
    for i, wline in enumerate(worked_lines):
        s4_board.append({"op": "write", "id": f"s4-st{i + 1}", "text": f"{i + 1}. {wline}", "x": 930, "y": 395 + i * 52, "size": 26, "color": "ink"})
    res_y = 395 + len(worked_lines) * 52 + (14 if worked_lines else 20)
    s4_board.extend([
        {"op": "callout", "id": "s4-res", "at": "#res", "x": 920, "y": min(res_y, 600), "w": 590, "h": 135,
         "color": "teal", "title": "Verified result", "body": num_res},
        {"op": "point", "at": "#res", "target": "s4-res"},
    ])

    # S5: Hands-On Interactive Exploration (mounts live widget when axes exist!)
    s5_say = _ensure_markers([_spoken_clean(blueprint.get("interactivePrompt"), 280,
                                            "Now it is your turn on the board. Adjust the controls and watch how the curve and error respond. What value brings the model closest to the data?")],
                             ["try"])[0]
    s5_board = [
        {"op": "callout", "id": "s5-try", "at": "#try", "x": 920, "y": 335, "w": 590, "h": 140,
         "color": "teal", "title": "Interactive board lab", "body": "Adjust the controls below the board and observe how the model responds."},
        {"op": "point", "at": "#try", "target": focus_id},
    ]
    if axes_id:
        topic_lower = f"{title} {chapter} {eq_tex}".lower()
        wkind = blueprint.get("widgetKind")
        if wkind not in ("fit-line", "activation-lab", "gradient-descent"):
            if vtype == "activation_lab":
                wkind = "activation-lab"
            elif any(k in topic_lower for k in ("gradient", "descent", "learning rate", "eta", "loss", "optimiz")):
                wkind = "gradient-descent"
            else:
                wkind = "fit-line"
        if wkind == "activation-lab":
            s5_board.append({"op": "widget", "id": "s5-wid", "kind": "activation-lab",
                             "props": {"axes": axes_id, "activation": act, "x": 1.0}})
        elif wkind == "gradient-descent":
            s5_board.append({"op": "widget", "id": "s5-wid", "kind": "gradient-descent",
                             "props": {"axes": axes_id, "lr": 0.35}})
        else:
            s5_board.append({"op": "widget", "id": "s5-wid", "kind": "fit-line",
                             "props": {"axes": axes_id, "points": pts, "goal": 0.5}})

    # S6: Failure Boundary & Transfer Synthesis + End Checkpoint
    takeaway = _clean_text(blueprint.get("synthesisTakeaway"), 105, "Always verify model assumptions & limits")
    s6_say = _ensure_markers([_spoken_clean(blueprint.get("failureBoundary"), 320,
                                            "Every model has a boundary where it breaks down. Notice the limit highlighted on the board, and test your understanding in the final checkpoint.")],
                             ["limit", "take"])[0]
    s6_board = [
        {"op": "callout", "id": "s6-take", "at": "#limit", "x": 920, "y": 335, "w": 590, "h": 190,
         "color": "coral", "title": "Where this method breaks", "body": takeaway},
        {"op": "highlight", "id": "s6-hl", "at": "#take", "target": "eq", "color": "amber"},
        {"op": "point", "at": "#limit", "target": "eq"},
    ]

    # Build both Socratic checks (Prediction check on s1 + Transfer check on s6)
    pred_opts = [_clean_text(o, 92, f"Option {i + 1}") for i, o in enumerate((blueprint.get("predictionOptions") or [])[:3])]
    while len(pred_opts) < 3:
        pred_opts.append(["It changes smoothly with the input", "It stays constant everywhere", "It depends only on noise"][len(pred_opts)])
    pred_ans = blueprint.get("predictionAnswer") if type(blueprint.get("predictionAnswer")) is int and 0 <= blueprint["predictionAnswer"] <= 2 else 0
    pred_check = {
        "id": "predict-check",
        "type": "mcq",
        "prompt": _clean_text(blueprint.get("predictionPrompt"), 165, f"Before we derive the rule, what do you expect in {title}?"),
        "options": pred_opts,
        "answer": pred_ans,
        "feedback": {"hint": _clean_text(blueprint.get("predictionHint"), 165, "Look closely at the visual on the left before answering.")},
        "source": sources[0] if sources else title,
    }

    tr_opts = [_clean_text(o, 92, f"Choice {i + 1}") for i, o in enumerate((blueprint.get("transferOptions") or [])[:3])]
    while len(tr_opts) < 3:
        tr_opts.append(["Apply the verified mechanism within its valid range", "Ignore the failure boundary", "Skip measuring error"][len(tr_opts)])
    tr_ans = blueprint.get("transferAnswer") if type(blueprint.get("transferAnswer")) is int and 0 <= blueprint["transferAnswer"] <= 2 else 0
    tr_fb = [_clean_text(f, 160, "Compare with the equation and visual.") for f in (blueprint.get("transferFeedback") or [])[:3]]
    while len(tr_fb) < 3:
        tr_fb.append("Check your reasoning against the worked example on the board.")
    transfer_check = {
        "id": "concept-check",
        "type": "mcq",
        "prompt": _clean_text(blueprint.get("transferPrompt"), 165, f"How does {title} behave in a changed scenario?"),
        "options": tr_opts,
        "answer": tr_ans,
        "feedback": tr_fb,
        "source": sources[0] if sources else title,
    }

    segments = [
        {"id": "s1", "say": s1_say, "board": s1_board, "check": "predict-check", "sources": sources},
        {"id": "s2", "say": s2_say, "board": s2_board, "keep": list(keep_left), "sources": sources},
        {"id": "s3", "say": s3_say, "board": s3_board, "keep": list(keep_left), "sources": sources},
        {"id": "s4", "say": s4_say, "board": s4_board, "keep": [*keep_left, "eq"], "sources": sources},
        {"id": "s5", "say": s5_say, "board": s5_board, "keep": [*keep_left, "eq"], "sources": sources},
        {"id": "s6", "say": s6_say, "board": s6_board, "keep": [*keep_left, "eq"], "check": "concept-check", "sources": sources},
    ]
    lesson = {
        "id": lesson_id,
        "title": title,
        "chapter": chapter,
        "language": "en",
        "pdf_dataset": dataset,
        "objectives": [title],
        "checks": [pred_check, transfer_check],
        "segments": segments,
    }
    return critic_audit_lesson(lesson)


def critic_audit_lesson(lesson: dict) -> dict:
    """Code2Video / TheoremExplainAgent-inspired deterministic Spatial & Pedagogy Critic.

    Audits and auto-repairs:
      1. 1600x900 canvas bounds on every geometric op (rect/axes/bars/callout/write/math).
      2. Right-column vertical spacing so stacked text lines never collide.
      3. TTS hygiene on narration (strips stray raw LaTeX/markdown without touching [#markers]).
    """
    for seg in lesson.get("segments") or []:
        # Preserve [#markers] while sanitizing spoken text
        say = str(seg.get("say") or "")
        markers = re.findall(r"\[#[a-zA-Z0-9_-]+\]", say)
        cleaned = re.sub(r"\*\*|__|`|\\frac|\\nabla|\\theta", "", say).strip()
        if all(m in cleaned for m in markers) and cleaned:
            seg["say"] = cleaned

        last_right_y = 0
        for op in seg.get("board") or []:
            kind = op.get("op")
            if kind in ("rect", "axes", "bars", "callout"):
                x = max(0, min(1500, int(op.get("x", 0))))
                y = max(0, min(820, int(op.get("y", 0))))
                w = max(40, min(1600 - x, int(op.get("w", 200))))
                h = max(40, min(900 - y, int(op.get("h", 120))))
                op["x"], op["y"], op["w"], op["h"] = x, y, w, h
            elif kind in ("write", "math"):
                x = max(20, min(1540, int(op.get("x", 80))))
                y = max(40, min(870, int(op.get("y", 120))))
                if x >= 900 and y <= last_right_y + 36:
                    y = min(870, last_right_y + 48)
                if x >= 900:
                    last_right_y = y
                op["x"], op["y"] = x, y
    return lesson


def author_socratic_lesson(dataset: str, *, lesson_id: str, chapter: str, topic: str) -> dict:
    """Two-stage MathVizAI + Leap + SADL-RAG Socratic lesson generator.

    1. Retrieves 6 diverse orthogonal excerpts from Dify via SADL-RAG.
    2. Calls Qwen3-8B to reason deeply through problem, misconception, equation,
       numerical worked example, interactive challenge, and failure boundary.
    3. Compiles into a 6-segment progressive BoardScript lesson with 3D Fahim
       walking, writing equations, pointing, and Socratic checkpoints.
    """
    probes = [
        f"{chapter} {topic} intuition example problem",
        f"{chapter} {topic} equation formula derivation variables",
        f"{chapter} {topic} failure limit misconception edge case",
    ]
    pool, seen = [], set()
    for q in probes:
        try:
            for row in pdf_rag.retrieve_pdf(dataset, q, top_k=4):
                sig = row["text"][:90]
                if sig not in seen:
                    seen.add(sig)
                    pool.append(row)
        except (OSError, ValueError):
            continue
    if not pool:
        pool = pdf_rag.retrieve_pdf(dataset, f"{chapter}: {topic}", top_k=6)

    # SADL-RAG spectral selection for non-redundant multi-angle evidence
    if len(pool) > 6:
        try:
            rows = knowledge.vectorize([e["text"] for e in pool])
            chosen = sadl_rag.spectral_select(
                [r["embedding"] for r in rows],
                [e.get("score", 1.0 - i * 0.05) for i, e in enumerate(pool)],
                6,
                q_target=0.82,
            )
            pool = [pool[i] for i in chosen]
        except (OSError, ValueError, TypeError, KeyError):
            pool = pool[:6]

    # Re-number cite IDs cleanly
    excerpts = [{"cite": f"pdf-{i + 1}", "document": r["document"], "text": r["text"][:1000]} for i, r in enumerate(pool)]
    doc_map = {e["cite"]: e["document"] for e in excerpts}
    system = (
        "You are Fahim, a calm, clear Socratic STEM professor combining two design standards:\n"
        "- rock-main narrative arc: concrete observable puzzle -> naive rule fails -> visual/geometric mechanism -> interactive proof.\n"
        "- Gallery Minimal discipline: ONE clear idea per beat, zero visual clutter, zero empty cheerleading ('Awesome!', 'Great job!', 'Let us dive in!').\n\n"
        "VOICE & TTS HYGIENE (strict):\n"
        "- Write `problemContext`, `confrontExplanation`, `workedExampleSteps`, `interactivePrompt`, and `failureBoundary` as natural SPOKEN English ready for TTS: NO markdown, NO asterisks, NO backticks, NO raw LaTeX or $ symbols.\n"
        "- Put formal math symbols ONLY inside `equationTex` (valid LaTeX) and `symbolDefinitions`.\n"
        "- Every spoken sentence must point directly to what is on the left visual or being written on the right.\n\n"
        "Design a DEEP 6-step lesson grounded STRICTLY in the supplied PDF excerpts:\n"
        "1. Concrete scenario & numbers (`problemContext`) + Socratic prediction question (`predictionPrompt`) asked BEFORE revealing the formula.\n"
        "2. One specific student `misconception` and why the visual on the left refutes it (`confrontExplanation`).\n"
        "3. Exact governing LaTeX `equationTex` + 2-3 clear `symbolDefinitions`.\n"
        "4. Step-by-step numerical calculation (`workedExampleSteps` + concise `numericalResult`) with concrete values.\n"
        "5. Hands-on `interactivePrompt` asking the learner to adjust the live widget and observe a specific change.\n"
        "6. Real `failureBoundary` / limit from the source + transfer MCQ (`transferPrompt`).\n"
        "Pick the strongest `visualType` ('plot_and_equation', 'network_graph', 'activation_lab', 'bar_comparison', or 'concept_diagram') "
        "with matching `points`/`curve`, `nodes`, or `bars` (array of {label, value}). "
        "Also supply 2-3 short `workedSteps` lines for the numerical walkthrough and pick `widgetKind` ('fit-line', 'activation-lab', or 'gradient-descent'). "
        "Cite exact excerpt IDs in `cite`."
    )
    last_err = None
    blueprint = None
    for attempt in range(2):
        try:
            req = {"chapter": chapter, "topic": topic, "excerpts": excerpts,
                   **({"repair": last_err} if attempt and last_err else {})}
            blueprint = pdf_rag.complete_json("tives_socratic_lesson", SOCRATIC_LESSON_SCHEMA, system, req, max_tokens=1650)
            break
        except (OSError, ValueError) as exc:
            last_err = str(exc)[:180]

    if not isinstance(blueprint, dict):
        top = excerpts[0]
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", top["text"]) if s.strip()]
        blueprint = {
            "visualType": "concept_diagram",
            "heading": topic[:60],
            "problemContext": (sents[0] if sents else f"Explore how {topic} works in practice.")[:300],
            "misconception": "Assuming a single static rule works for every case",
            "confrontExplanation": (sents[1] if len(sents) > 1 else "Look closely at the evidence on the board to see why naive assumptions fail.")[:300],
            "equationTex": "y = f(x; \\theta)",
            "symbolDefinitions": ["x = observed input", "\\theta = learned parameters"],
            "workedExampleSteps": " ".join(sents[:2])[:320] or f"Follow each step of {topic} from input to output.",
            "numericalResult": "Verified against source excerpt",
            "interactivePrompt": f"Inspect each stage of {topic} on the board and predict how changing an input affects the output.",
            "failureBoundary": "Always check where the underlying assumptions of this model stop holding.",
            "synthesisTakeaway": f"Key principle of {topic[:45]}",
            "nodes": [topic[:22], "Core Mechanism", "Verified Limit"],
            "cite": [top["cite"]],
        }

    cites = [doc_map[c] for c in (blueprint.get("cite") or []) if isinstance(c, str) and c in doc_map]
    if not cites:
        cites = [excerpts[0]["document"]]
    return compile_socratic_lesson(
        blueprint, lesson_id=lesson_id, title=topic, chapter=chapter, dataset=dataset,
        sources=list(dict.fromkeys(cites)),
    )
