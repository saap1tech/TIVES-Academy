# Tives Academy — Visual Style (`Gallery Minimal`)

> **Direction:** Extremely simple, fully minimalistic, light-mode gallery aesthetic with crisp monochrome chrome and vivid, purposeful pops of color strictly where interactive concepts, data, and the live AI tutor live.

## 1. Core Principles

- **Whitespace over containers:** Pure white canvas (`#FFFFFF`) everywhere—app background and 16:9 stage blend seamlessly, separated only by generous breathing room and whisper-light hairlines (`#EAEAEF`). Avoid heavy drop shadows, muddy gradients, and nested card clutter.
- **Monochrome chrome, vivid content:** Navigation, transport, headings, and secondary buttons stay neutral monochrome (`#111114` ink, `#71717A` muted, `#F5F5F7` subtle fills). Color is reserved strictly for meaning: semantic categories, interactive handles, checkpoint states, and the AI Tutor / waiting cues.
- **Lively and approachable, never clinical:** Crisp rounded geometry (`10px` frames, pill buttons), clear visual hierarchy, and snappy GSAP transitions so the stage feels like an inviting interactive exhibit rather than a slide deck or dashboard.
- **Just enough elements:** If a label, tick mark, border, or panel does not directly aid understanding in the current Beat, leave it out.

## 2. Color Discipline

All tokens live in [`theme.json`](theme.json) and are shared by the Player Shell, SVG Stage (`THEME`), and Dev Studio.

| Role | Hex | Usage |
|---|---|---|
| **Canvas / Stage** | `#FFFFFF` | App background and 16:9 stage surface (seamless). |
| **Subtle Surface** | `#F5F5F7` | Inactive pills, narrator caption bar, collapsed chrome fills. |
| **Hairline Border** | `#EAEAEF` / `#D8D8E0` | Frame borders, subtle dividers, quiet button outlines. |
| **Ink / Muted** | `#111114` / `#71717A` | Primary text, active monochrome controls, axis labels. |
| **Positive / Success** | `#16A34A` | Positive states, completed beat indicators, Continue CTAs, soft tint (`rgba(22, 163, 74, 0.09)`). |
| **Warning / Warm Accent** | `#EA580C` | Warm contrast series, attention markers, caution states. |
| **Error / Negative** | `#E11D48` | Error/mismatch indicators, negative contrast series, soft tint (`rgba(225, 29, 72, 0.05)`). |
| **Primary Accent** | `#0066FF` | Primary interactive highlights, active beat dot, focus rings, primary series. |
| **Secondary Accent** | `#9333EA` | Secondary conceptual series, contrast toggles. |
| **AI Tutor & Waiting Cue** | `#0D9488` | Aurora Rim interactive waiting cue, AI Tutor badge, tutor caption tint (`#F0FDFA` / `#CCFBF1` border), stage spotlight indicator. |

## 3. Stage Visuals (`1920 × 1080` Virtual Space)

- **Pure SVG stage:** Every visual Part renders inside a responsive `16:9` container-query frame wrapping a `viewBox="0 0 1920 1080"` SVG canvas.
- **Interactive waiting cue (`Aurora Rim`):** When a Beat pauses for learner input, the full-viewport seafoam/aquamarine `Aurora Rim` lights up gently around the workspace perimeter while keeping the central stage pure white.
- **Direct manipulation:** Draggable handles and clickable SVG controls use crisp strokes, generous invisible hit targets, keyboard focus support (`tabindex="0"`), and `0ms` input delay.
- **Spotlight highlights:** Clean animated teal (`#0D9488`) or cobalt (`#0066FF`) rings around target bounds—crisp vector stroke, no muddy glow blur.

## 4. Shell Layout & Embed Mode

- **Standalone mode:** Slim top bar (Tives Academy brand, Part switcher, Replay `Shift+R`, Dev Studio link in dev), centered `16:9` stage, bottom narrator caption pill + unified N-beat transport bar.
- **Open edX embed mode (`?embed=1`):** Hides the top bar completely so the host LMS owns course navigation, while the `16:9` stage, caption pill, and transport bar fit seamlessly edge-to-edge inside an iframe.
- **Live Captions:**
  - **Narrator:** `#F5F5F7` fill, `#111114` pill tag with 3-bar speaking pulse.
  - **AI Tutor:** `#F0FDFA` fill, `#CCFBF1` border, `#0D9488` pill tag.

## 5. Typography & Motion

- **UI & Display:** `Instrument Sans` (fallback: `Inter`, system sans) — crisp geometric/humanist proportions, tight display tracking (`-0.02em`), weights `400–700`.
- **Mono (numbers, codes, coordinates):** `IBM Plex Mono` (fallback: `JetBrains Mono`, `ui-monospace`) with `tabular-nums`.
- **Motion:**
  - Standard UI transitions: `160ms cubic-bezier(0.22, 1, 0.36, 1)`.
  - Stage reveals and layout morphs: `450–650ms` smooth ease-out; playful element pops with `back.out(1.4)` in GSAP.
