"""Rock-caliber declarative interactive animation specs (RockSceneSpec v1).

Allows Qwen3-8B + SADL-RAG to author 60fps GSAP + SVG + Canvas2D interactive
scenes (reusing rock-workbench's StageClient / stageSurface architecture)
without generating brittle raw JavaScript.
"""
from __future__ import annotations

from math import isfinite
import re

ARCHETYPES = {
    "data-scatter-boundary": {
        "description": "2D scatter plot with draggable linear/curved boundary, live accuracy/MSE readout, and auto-fit demo.",
        "default_targets": ["scatter-points", "decision-boundary", "metric-readout"],
        "default_params": {
            "slope": {"type": "number", "min": -5.0, "max": 5.0, "default": 1.0},
            "intercept": {"type": "number", "min": -10.0, "max": 10.0, "default": 0.0},
        },
        "default_demos": ["auto-fit", "show-unseen"],
    },
    "gradient-descent-landscape": {
        "description": "1D/2D loss curve with animated rolling ball, tangent slope arrow, and live learning-rate slider.",
        "default_targets": ["loss-curve", "ball", "tangent-arrow", "loss-readout"],
        "default_params": {
            "learningRate": {"type": "number", "min": 0.01, "max": 1.5, "default": 0.15},
            "startX": {"type": "number", "min": -4.0, "max": 4.0, "default": -3.0},
        },
        "default_demos": ["step-once", "auto-descend", "diverge-lr"],
    },
    "neuron-anatomy-flow": {
        "description": "Animated weighted-sum neuron (x1*w1 + x2*w2 + b -> sigma -> y_hat) with glowing pulses and live sliders.",
        "default_targets": ["inputs", "weights", "bias", "activation-node", "output"],
        "default_params": {
            "w1": {"type": "number", "min": -3.0, "max": 3.0, "default": 1.0},
            "w2": {"type": "number", "min": -3.0, "max": 3.0, "default": -1.0},
            "bias": {"type": "number", "min": -4.0, "max": 4.0, "default": 0.0},
        },
        "default_demos": ["pulse-forward", "flip-bias"],
    },
    "activation-space-fold": {
        "description": "Interactive Linear / ReLU / tanh / Sigmoid switcher with 2D warped hidden-space grid folding.",
        "default_targets": ["input-plane", "hidden-grid", "activation-curve", "output-boundary"],
        "default_params": {
            "activation": {"type": "string", "values": ["linear", "relu", "tanh", "sigmoid"], "default": "relu"},
            "foldStrength": {"type": "number", "min": 0.0, "max": 1.0, "default": 0.8},
        },
        "default_demos": ["compare-linear-relu", "fold-space"],
    },
    "network-pipeline-flow": {
        "description": "Animated multi-stage AI pipeline or architecture diagram with glowing data packets and spotlight halos.",
        "default_targets": ["stage-1", "stage-2", "stage-3", "signal-packet"],
        "default_params": {
            "activeStage": {"type": "number", "min": 0, "max": 5, "default": 0},
        },
        "default_demos": ["animate-flow"],
    },
    "attention-matrix-lab": {
        "description": "Interactive token sequence + self-attention heatmap + animated arc weights when selecting any token.",
        "default_targets": ["tokens", "attention-arcs", "heatmap"],
        "default_params": {
            "focusToken": {"type": "number", "min": 0, "max": 7, "default": 0},
            "temperature": {"type": "number", "min": 0.2, "max": 3.0, "default": 1.0},
        },
        "default_demos": ["sweep-tokens"],
    },
    "decision-tree-split": {
        "description": "Draggable axis-aligned threshold splits on 2D data with live Gini/Entropy impurity meter.",
        "default_targets": ["feature-plane", "split-line", "impurity-meter"],
        "default_params": {
            "threshold": {"type": "number", "min": 0.0, "max": 10.0, "default": 5.0},
            "axis": {"type": "string", "values": ["x", "y"], "default": "x"},
        },
        "default_demos": ["find-best-split"],
    },
    "concept-compare-board": {
        "description": "GSAP draw-on strokes, KaTeX equations, callout arrows, and progressive reveal synced to narration markers.",
        "default_targets": ["main-equation", "comparison-left", "comparison-right"],
        "default_params": {},
        "default_demos": ["replay-reveal"],
    },
}

ID_RE = re.compile(r"[a-zA-Z0-9_-]{1,48}")
HTML_TAG_RE = re.compile(r"</?[a-zA-Z][^>]*>")

SCENE_SPEC_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["archetype", "title", "goal", "cues", "config"],
    "properties": {
        "archetype": {"type": "string", "enum": sorted(ARCHETYPES)},
        "title": {"type": "string", "maxLength": 100},
        "goal": {"type": "string", "maxLength": 220},
        "holdForCheckpoint": {"type": "boolean"},
        "cues": {
            "type": "array",
            "minItems": 1,
            "maxItems": 4,
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["at", "action"],
                "properties": {
                    "at": {"type": "string", "maxLength": 52},
                    "action": {"type": "string", "enum": [
                        "reveal", "highlight", "pulse", "animate_fit", "fold_space", "step_descent", "compare"
                    ]},
                    "target": {"type": "string", "maxLength": 48},
                    "label": {"type": "string", "maxLength": 80},
                },
            },
        },
        "config": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "xLabel": {"type": "string", "maxLength": 48},
                "yLabel": {"type": "string", "maxLength": 48},
                "formulaTex": {"type": "string", "maxLength": 120},
                "stages": {"type": "array", "maxItems": 6, "items": {"type": "string", "maxLength": 40}},
                "tokens": {"type": "array", "maxItems": 8, "items": {"type": "string", "maxLength": 24}},
                "pointsA": {
                    "type": "array", "maxItems": 24,
                    "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}},
                },
                "pointsB": {
                    "type": "array", "maxItems": 24,
                    "items": {"type": "array", "minItems": 2, "maxItems": 2, "items": {"type": "number"}},
                },
                "initialParams": {
                    "type": "object",
                    "additionalProperties": {"type": ["number", "string", "boolean"]},
                },
            },
        },
    },
}


def _safe_str(value, limit):
    return isinstance(value, str) and 0 < len(value.strip()) <= limit and not HTML_TAG_RE.search(value)


def _safe_points(points):
    if not isinstance(points, list) or len(points) > 24:
        return []
    clean = []
    for pt in points:
        if (isinstance(pt, list) and len(pt) == 2
                and all(type(v) in (int, float) and isfinite(v) and -1e4 <= v <= 1e4 for v in pt)):
            clean.append([float(pt[0]), float(pt[1])])
    return clean


def validate_scene_spec(raw: dict) -> dict:
    """Validate and normalize a RockSceneSpec generated by Qwen3-8B."""
    if not isinstance(raw, dict):
        raise ValueError("interactiveScene must be an object.")
    archetype = raw.get("archetype")
    if archetype not in ARCHETYPES:
        raise ValueError(f"Unsupported interactive archetype: {archetype}")
    title = raw.get("title")
    goal = raw.get("goal")
    if not _safe_str(title, 100) or not _safe_str(goal, 220):
        raise ValueError("interactiveScene requires bounded title and goal.")
    cues_in = raw.get("cues")
    if not isinstance(cues_in, list) or not 1 <= len(cues_in) <= 4:
        raise ValueError("interactiveScene requires 1-4 animation cues.")
    cues = []
    allowed_actions = {"reveal", "highlight", "pulse", "animate_fit", "fold_space", "step_descent", "compare"}
    for cue in cues_in:
        if not isinstance(cue, dict):
            raise ValueError("Invalid scene cue.")
        at = cue.get("at", "")
        action = cue.get("action", "")
        if not isinstance(at, str) or not re.fullmatch(r"#[a-zA-Z0-9_-]{1,48}", at):
            raise ValueError("Scene cue 'at' must match '#marker'.")
        if action not in allowed_actions:
            raise ValueError("Unsupported scene cue action.")
        entry = {"at": at, "action": action}
        if isinstance(cue.get("target"), str) and ID_RE.fullmatch(cue["target"]):
            entry["target"] = cue["target"]
        if _safe_str(cue.get("label"), 80):
            entry["label"] = cue["label"].strip()
        cues.append(entry)

    cfg_in = raw.get("config") if isinstance(raw.get("config"), dict) else {}
    config = {}
    for key, limit in (("xLabel", 48), ("yLabel", 48), ("formulaTex", 120)):
        if _safe_str(cfg_in.get(key), limit):
            config[key] = cfg_in[key].strip()
    if isinstance(cfg_in.get("stages"), list):
        config["stages"] = [s.strip() for s in cfg_in["stages"][:6] if _safe_str(s, 40)]
    if isinstance(cfg_in.get("tokens"), list):
        config["tokens"] = [t.strip() for t in cfg_in["tokens"][:8] if _safe_str(t, 24)]
    for pts_key in ("pointsA", "pointsB"):
        pts = _safe_points(cfg_in.get(pts_key))
        if pts:
            config[pts_key] = pts
    if isinstance(cfg_in.get("initialParams"), dict):
        allowed_params = ARCHETYPES[archetype]["default_params"]
        safe_init = {}
        for k, v in cfg_in["initialParams"].items():
            rule = allowed_params.get(k)
            if not rule:
                continue
            if rule["type"] == "number" and type(v) in (int, float) and isfinite(v):
                if rule["min"] <= v <= rule["max"]:
                    safe_init[k] = float(v)
            elif rule["type"] == "string" and isinstance(v, str) and v in rule.get("values", []):
                safe_init[k] = v
        if safe_init:
            config["initialParams"] = safe_init

    return {
        "schemaVersion": "rock-scene-1",
        "archetype": archetype,
        "title": title.strip(),
        "goal": goal.strip(),
        "holdForCheckpoint": bool(raw.get("holdForCheckpoint", False)),
        "cues": cues,
        "config": config,
    }


def stage_surface_from_scene(scene: dict) -> dict:
    """Derive a Rock-compatible stageSurface so Fahim can highlight/tweak/demo the generated scene."""
    meta = ARCHETYPES[scene["archetype"]]
    targets = list(meta["default_targets"])
    for cue in scene.get("cues", []):
        target = cue.get("target")
        if target and target not in targets:
            targets.append(target)
    return {
        "targets": targets,
        "params": dict(meta["default_params"]),
        "demos": list(meta["default_demos"]),
    }


def scene_authoring_prompt() -> str:
    """Compact system prompt addendum teaching Qwen3-8B to author Rock-caliber interactive scenes."""
    lines = [
        "Also design one interactiveScene (RockSceneSpec v1) so the learner can manipulate the concept at 60fps like Rock:",
        "Choose the best archetype from:",
    ]
    for name, info in sorted(ARCHETYPES.items()):
        lines.append(f"- {name}: {info['description']}")
    lines.append(
        "Ground all axis labels, formulas, stages, tokens, or numeric points strictly in the supplied PDF excerpts. "
        "Sync each scene cue's `at` field (e.g. `#step1`) to a `[#step1]` marker in `say`."
    )
    return "\n".join(lines)
