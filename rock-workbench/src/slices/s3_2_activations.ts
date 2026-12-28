import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import {
  VIOLET,
  VIOLET_BG,
  VIOLET_SOFT,
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  cubicHorizPath,
  cubicHorizPointAt,
  drawRainMark,
  drawSunMark,
  formatSigned,
  setTransform,
} from './ch2_helpers';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import {
  SPATIAL_CORNER_COLORS,
  clamp,
  clipCutToUnitBox,
  cloneCut,
  constrainHandleUV,
  createPureSpacePresetCuts,
  evaluatePureSpace,
  getCollapsedAxisPreimage,
  getCollapsedOriginPreimage,
  invertHiddenPoint,
  lerp,
  perpendicularFootUV,
  spatialColorHex,
  splitQuadByCreases,
  translateCutUV,
  type ActivationId,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type Point2D,
  type PureSpaceEval,
  type Vec2,
} from '../math/spaceFolding';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ═════════════════════════════════════════════════════════════════════════════
// CONSTANTS, CAPTIONS & SHARED MATH
// ═════════════════════════════════════════════════════════════════════════════

type ViewMode = 'dots' | 'sheet';

const ACTIVATIONS: ReadonlyArray<{ id: ActivationId; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'relu', label: 'ReLU' },
  { id: 'tanh', label: 'tanh' },
];

const CAPTION_CUE1 =
  'Before we put that hidden space to work, let me take a quick detour — I promise it’ll make sense why in a moment.';
const CAPTION_CUE2 =
  'Right before a hidden neuron passes its sum onward, we feed that number through an activation function — a simple rule that reshapes the neuron’s output.';
const CAPTION_CUE3 =
  'The simplest choice is Linear — y equals x. Whatever comes out of the sum passes straight through untouched.';
const CAPTION_CUE4 =
  'Next is ReLU. Positive values pass straight through, just like before — but every negative value gets clamped completely flat to zero, creating a sharp crease right at the origin.';
const CAPTION_CUE5 =
  'And finally, tanh — a smooth S-curve that gently bends and squashes both extremes so every output stays tucked between minus one and plus one.';
const CAPTION_CUE6_OPEN =
  'Now watch what those exact same three rules do to our hidden space — flip between Linear, ReLU, and tanh, and drag the cuts to see how space folds and bends.';
const CAPTION_CUE6_CLOSED =
  'Activation functions locked in — now we’re ready to put ReLU and tanh to work inside our hidden layer.';

const ACTIVATION_CAPTIONS: Record<ActivationId, string> = {
  linear:
    'Linear activation only stretches, rotates, and shears the plane — parallel lines always stay straight and parallel.',
  relu:
    'ReLU creases space along h₁ and h₂ — negative halves flatten onto the axes and the double-negative quadrant collapses to (0, 0).',
  tanh:
    'tanh curves space like a rubber sheet — stretching the center while smoothly compressing the outer edges into (−1, +1)².',
};

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.12)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.12)';

const DOT_GRID_N = 19;
const DOT_BOUND = 0.9;
const SHEET_N = 16;
const SHEET_BOUND = 0.96;

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const variant =
    BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim') ??
    BOLD_CUE_VARIANTS[BOLD_CUE_VARIANTS.length - 1];
  return variant.create(underlay, overlay, shell);
}

function easeOutBack(t: number): number {
  const c1 = 1.45;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

// ═════════════════════════════════════════════════════════════════════════════
// ACT I — SCULPTED FLOW NEURON RIG (STRICTLY LOCAL 0, 0 ZERO-DRIFT)
// ═════════════════════════════════════════════════════════════════════════════

type CapsuleMode = 'empty' | 'linear' | 'relu' | 'tanh';

interface NeuronRigHandle {
  group: SVGGElement;
  reset(): void;
  setPose(x: number, y: number, scale: number): void;
  getPose(): { x: number; y: number; scale: number };
  setGapProgress(p: number): void;
  setCapsuleMode(mode: CapsuleMode, immediate?: boolean): void;
  startEmptyPulse(): void;
  stopEmptyPulse(): void;
  pulseInputsAndBias(tl: gsap.core.Timeline, at: number): void;
  destroy(): void;
}

function createSculptedNeuronRig(parent: Element, shadowId: string): NeuronRigHandle {
  const group = svgEl('g', { class: 's32-neuron-rig', opacity: 0 }, parent);

  // Local coordinates centered cleanly so scale(0.78) at cx ≈ 460 stays generously framed
  const xIn = -235;
  const yTemp = -112;
  const yRain = 112;
  const xSoma = 24;
  const rSoma = 76;

  // Outgoing wire geometry: continuous (100 -> 286), then opens gap for capsule at x = 236
  const xWireStart = xSoma + rSoma + 2; // 102
  const xCapCenter = 236;
  const xStubLeftEnd = 166;
  const xStubRightStart = 304;
  const xClosedEnd = 286;
  const xOpenEnd = 392;

  // ── Edges Layer (Behind Nodes)
  const edgesG = svgEl('g', {}, group);

  const wireTempD = cubicHorizPath(xIn + 35, yTemp, xSoma - rSoma - 1, -22, 0.45);
  const wireRainD = cubicHorizPath(xIn + 35, yRain, xSoma - rSoma - 1, 22, 0.45);

  svgEl(
    'path',
    {
      d: wireTempD,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3.4,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    edgesG
  );

  svgEl(
    'path',
    {
      d: wireRainD,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.9,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    edgesG
  );

  // Outgoing left segment (always starts at soma right edge)
  const outWireLeft = svgEl(
    'line',
    {
      x1: xWireStart,
      y1: 0,
      x2: xClosedEnd,
      y2: 0,
      stroke: colors.textPrimary,
      'stroke-width': 3.0,
      'stroke-linecap': 'round',
    },
    edgesG
  );

  // Outgoing right segment (appears smoothly as gap opens)
  const outWireRight = svgEl(
    'line',
    {
      x1: xStubRightStart,
      y1: 0,
      x2: xOpenEnd,
      y2: 0,
      stroke: colors.textPrimary,
      'stroke-width': 3.0,
      'stroke-linecap': 'round',
      opacity: 0,
    },
    edgesG
  );

  const outArrowG = svgEl('g', {}, edgesG);
  const outArrowPath = svgEl(
    'path',
    {
      d: 'M -11 -7 L 0 0 L -11 7',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    outArrowG
  );
  setTransform(outArrowG, xClosedEnd, 0, 1);

  // Traveling signal pulses along input wires & outgoing wire
  const pulseTemp = svgEl('circle', { r: 6.2, fill: colors.orange, opacity: 0 }, edgesG);
  const pulseRain = svgEl('circle', { r: 6.2, fill: colors.cobalt, opacity: 0 }, edgesG);
  const pulseOut = svgEl('circle', { r: 6.4, fill: colors.textPrimary, opacity: 0 }, edgesG);

  // ── Subtle Symbolic Weight Pills (NO numbers!)
  const makeWeightPill = (x: number, y: number, label: string, color: string) => {
    const pg = svgEl('g', {}, group);
    svgEl(
      'rect',
      {
        x: -20,
        y: -12,
        width: 40,
        height: 24,
        rx: 12,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 1.5,
      },
      pg
    );
    svgText(
      label,
      {
        x: 0,
        y: 4.5,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 600,
      },
      pg
    );
    setTransform(pg, x, y, 1);
  };
  const w1Pt = cubicHorizPointAt(xIn + 35, yTemp, xSoma - rSoma - 1, -22, 0.48, 0.45);
  const w2Pt = cubicHorizPointAt(xIn + 35, yRain, xSoma - rSoma - 1, 22, 0.48, 0.45);
  makeWeightPill(w1Pt.x, w1Pt.y, 'w₁', colors.orange);
  makeWeightPill(w2Pt.x, w2Pt.y, 'w₂', colors.cobalt);

  // ── Input Nodes: Temperature (Sun) & Rainfall (Raindrop)
  const tempNode = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 46, fill: colors.orangeSoft }, tempNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 34,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.5,
      filter: `url(#${shadowId})`,
    },
    tempNode
  );
  drawSunMark(tempNode, 0.94);
  svgText(
    'Temperature',
    {
      x: -54,
      y: 7,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  setTransform(tempNode, xIn, yTemp, 1);

  const rainNode = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 46, fill: colors.cobaltSoft }, rainNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 34,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      filter: `url(#${shadowId})`,
    },
    rainNode
  );
  drawRainMark(rainNode, 0.95);
  svgText(
    'Rainfall',
    {
      x: -54,
      y: 7,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  setTransform(rainNode, xIn, yRain, 1);

  // ── Central Sculpted Flow Soma (Σ + Intrinsic Rim-Docked Violet `b` Pill)
  const somaG = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 92, fill: VIOLET_SOFT }, somaG);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: rSoma,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.7,
      filter: `url(#${shadowId})`,
    },
    somaG
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 62,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 6',
    },
    somaG
  );
  svgText(
    'Σ',
    {
      x: 0,
      y: 14,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 40,
      'font-weight': 600,
    },
    somaG
  );

  // Intrinsic Rim-Docked Violet `b` Pill (exact locked style on top rim of neuron!)
  const biasPillG = svgEl('g', {}, somaG);
  const biasPillRect = svgEl(
    'rect',
    {
      x: -27,
      y: -14,
      width: 54,
      height: 28,
      rx: 14,
      fill: VIOLET_BG,
      stroke: VIOLET,
      'stroke-width': 2.1,
    },
    biasPillG
  );
  const biasPillLabel = svgText(
    'b',
    {
      x: 0,
      y: 5,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 700,
    },
    biasPillG
  );
  setTransform(biasPillG, 0, -rSoma, 1);
  setTransform(somaG, xSoma, 0, 1);

  // Quiet `z` label floating cleanly above wire stub between Σ and φ(z)
  const zStubLabel = svgText(
    'z',
    {
      x: (xWireStart + xStubLeftEnd) * 0.5,
      y: -15,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
      opacity: 0,
    },
    group
  );

  // ── Sleek Rounded `φ(z)` Capsule (Slides directly onto outgoing wire)
  const capW = 122;
  const capH = 80;
  const phiCapsuleG = svgEl('g', { opacity: 0 }, group);

  const capHalo = svgEl(
    'rect',
    {
      x: -(capW * 0.5 + 9),
      y: -(capH * 0.5 + 9),
      width: capW + 18,
      height: capH + 18,
      rx: 28,
      fill: 'rgba(17, 17, 20, 0.045)',
      opacity: 0.7,
    },
    phiCapsuleG
  );

  const capBg = svgEl(
    'rect',
    {
      x: -capW * 0.5,
      y: -capH * 0.5,
      width: capW,
      height: capH,
      rx: 22,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 2.3,
      'stroke-dasharray': '7 5',
      filter: `url(#${shadowId})`,
    },
    phiCapsuleG
  );

  // Centered `φ(z)` label when capsule is empty (Cues 1–2)
  const capEmptyText = svgText(
    'φ(z)',
    {
      x: 0,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 600,
    },
    phiCapsuleG
  );

  // Subtle `φ(z)` subtitle tucked below capsule when curve icon is active (Cues 3–5)
  const capUnderLabel = svgText(
    'φ(z)',
    {
      x: 0,
      y: capH * 0.5 + 22,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      opacity: 0,
    },
    phiCapsuleG
  );

  // Miniature curve icon inside capsule (Cues 3–5)
  const capMiniG = svgEl('g', { opacity: 0 }, phiCapsuleG);
  svgEl(
    'line',
    { x1: -34, y1: 0, x2: 34, y2: 0, stroke: '#E5E5EE', 'stroke-width': 1.3 },
    capMiniG
  );
  svgEl(
    'line',
    { x1: 0, y1: -24, x2: 0, y2: 24, stroke: '#E5E5EE', 'stroke-width': 1.3 },
    capMiniG
  );
  const capMiniCurve = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    capMiniG
  );

  setTransform(phiCapsuleG, xCapCenter, -32, 0.88);

  // Build crisp 25-sample miniature curve path for smooth morphing inside capsule
  const miniCurveD = (mode: 'linear' | 'relu' | 'tanh', tBlend = 1): string => {
    const N = 28;
    const parts: string[] = [];
    for (let i = 0; i <= N; i++) {
      const z = lerp(-2.2, 2.2, i / N);
      let y: number;
      if (mode === 'linear') {
        y = z;
      } else if (mode === 'relu') {
        y = z >= 0 ? z : lerp(z, 0, tBlend);
      } else {
        y = Math.tanh(z) * 1.45; // scaled slightly inside miniature icon for vivid readability
      }
      const px = (z / 2.2) * 28;
      const py = -(y / 2.2) * 20;
      parts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    return parts.join(' ');
  };

  let pose = { x: 975, y: 525, scale: 1 };
  let emptyPulseTween: gsap.core.Tween | null = null;
  let iconMorphTween: gsap.core.Tween | null = null;

  const applyPose = () => {
    setTransform(group, pose.x, pose.y, pose.scale);
  };

  const stopEmptyPulse = () => {
    emptyPulseTween?.kill();
    emptyPulseTween = null;
  };

  const startEmptyPulse = () => {
    stopEmptyPulse();
    gsap.set(capHalo, { opacity: 0.45 });
    emptyPulseTween = gsap.to(capHalo, {
      opacity: 1,
      duration: 1.05,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  };

  const setGapProgress = (p: number) => {
    const t = clamp(p, 0, 1);
    const leftEnd = lerp(xClosedEnd, xStubLeftEnd, t);
    outWireLeft.setAttribute('x2', leftEnd.toFixed(1));

    const rightEnd = lerp(xClosedEnd, xOpenEnd, t);
    const rightStart = lerp(xClosedEnd, xStubRightStart, t);
    outWireRight.setAttribute('x1', rightStart.toFixed(1));
    outWireRight.setAttribute('x2', rightEnd.toFixed(1));
    outWireRight.setAttribute('opacity', clamp(t * 2.2, 0, 1).toFixed(2));
    setTransform(outArrowG, rightEnd, 0, 1);

    // Capsule glides smoothly down into the opened gap
    const capT = clamp((t - 0.12) / 0.88, 0, 1);
    const capEase = 1 - Math.pow(1 - capT, 3);
    phiCapsuleG.setAttribute('opacity', capEase.toFixed(3));
    setTransform(phiCapsuleG, xCapCenter, lerp(-36, 0, capEase), lerp(0.86, 1, capEase));
    zStubLabel.setAttribute('opacity', clamp((t - 0.35) / 0.65, 0, 1).toFixed(3));
  };

  const setCapsuleMode = (mode: CapsuleMode, immediate = false) => {
    iconMorphTween?.kill();
    iconMorphTween = null;

    if (mode === 'empty') {
      capBg.setAttribute('stroke', colors.borderStrong);
      capBg.setAttribute('stroke-dasharray', '7 5');
      capHalo.setAttribute('fill', 'rgba(17, 17, 20, 0.045)');
      outWireRight.setAttribute('stroke', colors.textPrimary);
      outArrowPath.setAttribute('stroke', colors.textPrimary);
      capMiniCurve.style.strokeDasharray = '';
      capMiniCurve.style.strokeDashoffset = '';
      gsap.set(capEmptyText, { opacity: 1 });
      gsap.set([capMiniG, capUnderLabel], { opacity: 0 });
      return;
    }

    stopEmptyPulse();

    const accent =
      mode === 'linear' ? colors.textPrimary : mode === 'relu' ? colors.cobalt : VIOLET;
    const haloFill =
      mode === 'linear'
        ? 'rgba(17, 17, 20, 0.055)'
        : mode === 'relu'
          ? 'rgba(0, 102, 255, 0.09)'
          : 'rgba(147, 51, 234, 0.09)';

    capBg.setAttribute('stroke-dasharray', 'none');
    capBg.setAttribute('stroke', accent);
    capHalo.setAttribute('fill', haloFill);
    capHalo.setAttribute('opacity', '0.9');
    outWireRight.setAttribute('stroke', accent);
    outArrowPath.setAttribute('stroke', accent);
    capMiniCurve.setAttribute('stroke', accent);

    if (immediate) {
      capMiniCurve.setAttribute('d', miniCurveD(mode, 1));
      gsap.set(capEmptyText, { opacity: 0 });
      gsap.set([capMiniG, capUnderLabel], { opacity: 1 });
      return;
    }

    gsap.to(capEmptyText, { opacity: 0, duration: 0.24, ease: 'power2.out', overwrite: 'auto' });
    gsap.to([capMiniG, capUnderLabel], {
      opacity: 1,
      duration: 0.3,
      ease: 'power2.out',
      overwrite: 'auto',
    });

    if (mode === 'relu') {
      const mProxy = { t: 0 };
      capMiniCurve.style.strokeDasharray = '';
      capMiniCurve.style.strokeDashoffset = '';
      capMiniCurve.setAttribute('d', miniCurveD('relu', 0));
      iconMorphTween = gsap.to(mProxy, {
        t: 1,
        duration: 0.85,
        ease: 'power3.inOut',
        onUpdate: () => capMiniCurve.setAttribute('d', miniCurveD('relu', mProxy.t)),
      });
    } else {
      capMiniCurve.setAttribute('d', miniCurveD(mode, 1));
      prepStrokeDraw(capMiniCurve);
      iconMorphTween = gsap.to(capMiniCurve, {
        strokeDashoffset: 0,
        duration: 0.56,
        ease: 'power2.out',
      });
    }
  };

  return {
    group,
    reset() {
      stopEmptyPulse();
      iconMorphTween?.kill();
      iconMorphTween = null;
      pose = { x: 975, y: 525, scale: 1 };
      applyPose();
      setGapProgress(0);
      setCapsuleMode('empty', true);
      gsap.set([pulseTemp, pulseRain, pulseOut], { opacity: 0 });
      biasPillRect.setAttribute('fill', VIOLET_BG);
      biasPillLabel.setAttribute('fill', VIOLET);
      setTransform(biasPillG, 0, -rSoma, 1);
      gsap.set(group, { opacity: 0 });
    },
    setPose(x: number, y: number, scale: number) {
      pose = { x, y, scale };
      applyPose();
    },
    getPose() {
      return { ...pose };
    },
    setGapProgress,
    setCapsuleMode,
    startEmptyPulse,
    stopEmptyPulse,
    pulseInputsAndBias(tl: gsap.core.Timeline, at: number) {
      const pIn = { t: 0 };
      const pOut = { t: 0 };
      const bS = { s: 1 };

      tl.set([pulseTemp, pulseRain], { opacity: 0.95 }, at)
        .to(
          pIn,
          {
            t: 1,
            duration: 0.65,
            ease: 'power2.inOut',
            onUpdate: () => {
              const pt1 = cubicHorizPointAt(xIn + 35, yTemp, xSoma - rSoma - 1, -22, pIn.t, 0.45);
              const pt2 = cubicHorizPointAt(xIn + 35, yRain, xSoma - rSoma - 1, 22, pIn.t, 0.45);
              pulseTemp.setAttribute('cx', pt1.x.toFixed(1));
              pulseTemp.setAttribute('cy', pt1.y.toFixed(1));
              pulseRain.setAttribute('cx', pt2.x.toFixed(1));
              pulseRain.setAttribute('cy', pt2.y.toFixed(1));
            },
          },
          at
        )
        .to([pulseTemp, pulseRain], { opacity: 0, duration: 0.14 }, at + 0.56)
        // Tactile rim-docked violet bias pulse
        .to(biasPillRect, { attr: { fill: VIOLET }, duration: 0.16 }, at + 0.52)
        .to(biasPillLabel, { attr: { fill: '#FFFFFF' }, duration: 0.16 }, at + 0.52)
        .to(
          bS,
          {
            s: 1.14,
            duration: 0.18,
            ease: 'power2.out',
            onUpdate: () => setTransform(biasPillG, 0, -rSoma, bS.s),
          },
          at + 0.52
        )
        .to(biasPillRect, { attr: { fill: VIOLET_BG }, duration: 0.24 }, at + 0.78)
        .to(biasPillLabel, { attr: { fill: VIOLET }, duration: 0.24 }, at + 0.78)
        .to(
          bS,
          {
            s: 1,
            duration: 0.24,
            ease: 'power2.inOut',
            onUpdate: () => setTransform(biasPillG, 0, -rSoma, bS.s),
          },
          at + 0.78
        )
        // Outgoing signal pulse
        .set(pulseOut, { opacity: 0.92, attr: { cx: xWireStart, cy: 0 } }, at + 0.72)
        .to(
          pOut,
          {
            t: 1,
            duration: 0.52,
            ease: 'power2.out',
            onUpdate: () => {
              pulseOut.setAttribute('cx', lerp(xWireStart, xClosedEnd - 6, pOut.t).toFixed(1));
            },
          },
          at + 0.72
        )
        .to(pulseOut, { opacity: 0, duration: 0.16 }, at + 1.14);
    },
    destroy() {
      stopEmptyPulse();
      iconMorphTween?.kill();
      iconMorphTween = null;
      gsap.killTweensOf([capHalo, capEmptyText, capMiniG, capUnderLabel, capMiniCurve]);
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// ACT I — SINGLE BOXLESS 1D ACTIVATION GRAPH (ZERO GRID CLUTTER, 1:1 SCALE)
// ═════════════════════════════════════════════════════════════════════════════

interface Graph1DHandle {
  group: SVGGElement;
  leftAxisX: number;
  cy: number;
  reset(): void;
  buildDrawAxes(tl: gsap.core.Timeline, at: number): void;
  setTitle(title: string, formula: string, color: string, tl: gsap.core.Timeline, at: number): void;
  buildShowLinear(tl: gsap.core.Timeline, at: number): void;
  buildMorphToReLU(tl: gsap.core.Timeline, at: number): void;
  buildShowTanh(tl: gsap.core.Timeline, at: number): void;
  buildTracerGlide(
    tl: gsap.core.Timeline,
    at: number,
    duration: number,
    zFrom: number,
    zTo: number,
    fn: (z: number) => number,
    color: string,
    pulseOriginOnCross?: boolean
  ): void;
}

function createBoxless1DGraph(parent: Element): Graph1DHandle {
  const cx = 1285;
  const cy = 525;
  const halfX = 270; // total horizontal axis = 540px
  const halfY = 230; // total vertical axis = 460px
  const pxPerUnit = 86; // exact 1:1 isotropic scale (z ∈ [-2.4, 2.4] => ±206.4px, ±1 => ±86px)
  const zMax = 2.4;

  const zToX = (z: number) => cx + z * pxPerUnit;
  const yToPy = (y: number) => cy - y * pxPerUnit;

  const group = svgEl('g', { class: 's32-1d-graph', opacity: 0 }, parent);

  // ── Boxless Axes Layer (Zero Grid, Zero Box!)
  const axesG = svgEl('g', { 'pointer-events': 'none' }, group);

  // Horizontal z-axis split from origin so it draws cleanly outward in both directions
  const xAxisNeg = svgEl(
    'line',
    {
      x1: cx,
      y1: cy,
      x2: cx,
      y2: cy,
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    axesG
  );
  const xAxisPos = svgEl(
    'line',
    {
      x1: cx,
      y1: cy,
      x2: cx,
      y2: cy,
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    axesG
  );
  const xAxisArrow = svgEl(
    'path',
    {
      d: `M ${(cx + halfX - 9).toFixed(1)} ${(cy - 5.5).toFixed(1)} L ${(cx + halfX + 1).toFixed(1)} ${cy.toFixed(1)} L ${(cx + halfX - 9).toFixed(1)} ${(cy + 5.5).toFixed(1)}`,
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    axesG
  );

  // Vertical φ(z)-axis split from origin
  const yAxisNeg = svgEl(
    'line',
    {
      x1: cx,
      y1: cy,
      x2: cx,
      y2: cy,
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    axesG
  );
  const yAxisPos = svgEl(
    'line',
    {
      x1: cx,
      y1: cy,
      x2: cx,
      y2: cy,
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    axesG
  );
  const yAxisArrow = svgEl(
    'path',
    {
      d: `M ${(cx - 5.5).toFixed(1)} ${(cy - halfY + 9).toFixed(1)} L ${cx.toFixed(1)} ${(cy - halfY - 1).toFixed(1)} L ${(cx + 5.5).toFixed(1)} ${(cy - halfY + 9).toFixed(1)}`,
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    axesG
  );

  // Subtle origin tick mark (no clutter)
  const originTickG = svgEl('g', { opacity: 0 }, axesG);
  svgEl(
    'circle',
    {
      cx,
      cy,
      r: 3.4,
      fill: '#FFFFFF',
      stroke: colors.textSubtle,
      'stroke-width': 1.6,
    },
    originTickG
  );

  // Clean axis labels: `z` and `φ(z)`
  const zAxisLabel = svgText(
    'z',
    {
      x: cx + halfX + 18,
      y: cy + 5.5,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    axesG
  );
  const phiAxisLabel = svgText(
    'φ(z)',
    {
      x: cx,
      y: cy - halfY - 18,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    axesG
  );

  // ── Whisper-Light `±1` Asymptote Guides (ONLY visible in Cue 5 for tanh!)
  const asymptotesG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
  const pyPlus1 = yToPy(1);
  const pyMinus1 = yToPy(-1);

  const asymPosLine = svgEl(
    'line',
    {
      x1: cx,
      y1: pyPlus1.toFixed(1),
      x2: cx,
      y2: pyPlus1.toFixed(1),
      stroke: VIOLET,
      'stroke-width': 1.35,
      'stroke-dasharray': '5 6',
      'stroke-opacity': 0.34,
    },
    asymptotesG
  );
  const asymNegLine = svgEl(
    'line',
    {
      x1: cx,
      y1: pyMinus1.toFixed(1),
      x2: cx,
      y2: pyMinus1.toFixed(1),
      stroke: VIOLET,
      'stroke-width': 1.35,
      'stroke-dasharray': '5 6',
      'stroke-opacity': 0.34,
    },
    asymptotesG
  );

  // Crisp tiny `+1` and `−1` axis ticks (the ONLY two axis numbers on the 1D graph!)
  for (const [py, lbl] of [
    [pyPlus1, '+1'],
    [pyMinus1, '−1'],
  ] as const) {
    svgEl(
      'line',
      {
        x1: (cx - 6).toFixed(1),
        y1: py.toFixed(1),
        x2: (cx + 6).toFixed(1),
        y2: py.toFixed(1),
        stroke: VIOLET,
        'stroke-width': 1.8,
        'stroke-opacity': 0.72,
      },
      asymptotesG
    );
    svgText(
      lbl,
      {
        x: (cx - 14).toFixed(1),
        y: (py + 4.5).toFixed(1),
        'text-anchor': 'end',
        fill: VIOLET,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 600,
        opacity: 0.88,
      },
      asymptotesG
    );
  }

  // ── Boxless Typographic Title + Quiet Mono Formula (Upper-Left of Graph)
  const titleG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
  const titleName = svgText(
    'Linear',
    {
      x: cx - halfX + 8,
      y: cy - halfY + 26,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    titleG
  );
  const titleFormula = svgText(
    'y = x',
    {
      x: cx - halfX + 8,
      y: cy - halfY + 52,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 500,
    },
    titleG
  );

  // ── Curves Layer
  const curvesG = svgEl('g', { 'pointer-events': 'none' }, group);

  const linearRefD = `M ${zToX(-zMax).toFixed(2)} ${yToPy(-zMax).toFixed(2)} L ${zToX(zMax).toFixed(2)} ${yToPy(zMax).toFixed(2)}`;

  // Whisper-faint dashed y = x reference line (shown during Cue 4 so ReLU visibly hinges off it)
  const linearGhostLine = svgEl(
    'path',
    {
      d: linearRefD,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.0,
      'stroke-dasharray': '6 6',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    curvesG
  );

  // Cue 3 Linear curve
  const linearPath = svgEl(
    'path',
    {
      d: linearRefD,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      opacity: 0,
    },
    curvesG
  );

  // Cue 4 ReLU morphing curve (physically bends left half flat onto φ(z) = 0!)
  const buildReLUMorphD = (bendT: number) => {
    const xL = zToX(-zMax);
    const yL = yToPy(-zMax * (1 - bendT));
    const x0 = zToX(0);
    const y0 = yToPy(0);
    const xR = zToX(zMax);
    const yR = yToPy(zMax);
    return `M ${xL.toFixed(2)} ${yL.toFixed(2)} L ${x0.toFixed(2)} ${y0.toFixed(2)} L ${xR.toFixed(2)} ${yR.toFixed(2)}`;
  };

  const reluPath = svgEl(
    'path',
    {
      d: buildReLUMorphD(0),
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.0,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    curvesG
  );

  // Crisp cobalt crease highlight ring at (0, 0) for Cue 4
  const creaseG = svgEl('g', { opacity: 0 }, curvesG);
  const creaseRipple = svgEl(
    'circle',
    {
      cx,
      cy,
      r: 8,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      opacity: 0,
    },
    creaseG
  );
  const creaseRing = svgEl(
    'circle',
    {
      cx,
      cy,
      r: 13,
      fill: 'rgba(0, 102, 255, 0.11)',
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-opacity': 0.55,
    },
    creaseG
  );
  svgEl(
    'circle',
    {
      cx,
      cy,
      r: 4.8,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
    },
    creaseG
  );

  // Cue 5 tanh smooth S-curve
  const tanhD = (() => {
    const N = 120;
    const parts: string[] = [];
    for (let i = 0; i <= N; i++) {
      const z = lerp(-zMax, zMax, i / N);
      const px = zToX(z);
      const py = yToPy(Math.tanh(z));
      parts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
    }
    return parts.join(' ');
  })();

  const tanhPath = svgEl(
    'path',
    {
      d: tanhD,
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 4.0,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    curvesG
  );

  // ── Tracer Bead + Whisper-Light Orthogonal Drop-Ticks (Zero Numbers!)
  const tracerG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
  const dropVert = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 1.45,
      'stroke-dasharray': '4 4',
      'stroke-opacity': 0.34,
    },
    tracerG
  );
  const dropHoriz = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 1.45,
      'stroke-dasharray': '4 4',
      'stroke-opacity': 0.34,
    },
    tracerG
  );
  const tickZ = svgEl(
    'circle',
    { r: 3.3, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    tracerG
  );
  const tickY = svgEl(
    'circle',
    { r: 3.3, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    tracerG
  );
  const beadHalo = svgEl(
    'circle',
    { r: 14, fill: colors.textPrimary, 'fill-opacity': 0.14 },
    tracerG
  );
  const beadCore = svgEl(
    'circle',
    { r: 6.4, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 2.4 },
    tracerG
  );

  const positionTracer = (z: number, y: number, color: string) => {
    const px = zToX(z);
    const py = yToPy(y);
    dropVert.setAttribute('x1', px.toFixed(1));
    dropVert.setAttribute('y1', py.toFixed(1));
    dropVert.setAttribute('x2', px.toFixed(1));
    dropVert.setAttribute('y2', cy.toFixed(1));
    dropVert.setAttribute('stroke', color);

    dropHoriz.setAttribute('x1', px.toFixed(1));
    dropHoriz.setAttribute('y1', py.toFixed(1));
    dropHoriz.setAttribute('x2', cx.toFixed(1));
    dropHoriz.setAttribute('y2', py.toFixed(1));
    dropHoriz.setAttribute('stroke', color);

    tickZ.setAttribute('cx', px.toFixed(1));
    tickZ.setAttribute('cy', cy.toFixed(1));
    tickZ.setAttribute('fill', color);

    tickY.setAttribute('cx', cx.toFixed(1));
    tickY.setAttribute('cy', py.toFixed(1));
    tickY.setAttribute('fill', color);

    beadHalo.setAttribute('cx', px.toFixed(1));
    beadHalo.setAttribute('cy', py.toFixed(1));
    beadHalo.setAttribute('fill', color);

    beadCore.setAttribute('cx', px.toFixed(1));
    beadCore.setAttribute('cy', py.toFixed(1));
    beadCore.setAttribute('fill', color);
  };

  return {
    group,
    leftAxisX: cx - halfX,
    cy,

    reset() {
      gsap.set(group, { opacity: 0 });
      xAxisNeg.setAttribute('x2', String(cx));
      xAxisPos.setAttribute('x2', String(cx));
      yAxisNeg.setAttribute('y2', String(cy));
      yAxisPos.setAttribute('y2', String(cy));
      gsap.set(
        [
          xAxisArrow,
          yAxisArrow,
          originTickG,
          zAxisLabel,
          phiAxisLabel,
          asymptotesG,
          titleG,
          linearGhostLine,
          linearPath,
          reluPath,
          creaseG,
          creaseRipple,
          tanhPath,
          tracerG,
        ],
        { opacity: 0 }
      );
      reluPath.setAttribute('d', buildReLUMorphD(0));
      linearPath.style.strokeDasharray = '';
      linearPath.style.strokeDashoffset = '';
      tanhPath.style.strokeDasharray = '';
      tanhPath.style.strokeDashoffset = '';
      asymPosLine.setAttribute('x1', String(cx));
      asymPosLine.setAttribute('x2', String(cx));
      asymNegLine.setAttribute('x1', String(cx));
      asymNegLine.setAttribute('x2', String(cx));
    },

    buildDrawAxes(tl: gsap.core.Timeline, at: number) {
      const p = { t: 0 };
      tl.set(group, { opacity: 1 }, at)
        .to(
          p,
          {
            t: 1,
            duration: 0.95,
            ease: 'power3.out',
            onUpdate: () => {
              const dx = halfX * p.t;
              const dy = halfY * p.t;
              xAxisNeg.setAttribute('x2', (cx - dx).toFixed(1));
              xAxisPos.setAttribute('x2', (cx + dx).toFixed(1));
              yAxisNeg.setAttribute('y2', (cy + dy).toFixed(1));
              yAxisPos.setAttribute('y2', (cy - dy).toFixed(1));
            },
          },
          at
        )
        .to(originTickG, { opacity: 1, duration: 0.28 }, at + 0.12)
        .to([xAxisArrow, yAxisArrow], { opacity: 1, duration: 0.26 }, at + 0.62)
        .to([zAxisLabel, phiAxisLabel], { opacity: 1, duration: 0.36, ease: 'power2.out' }, at + 0.72);
    },

    setTitle(title: string, formula: string, color: string, tl: gsap.core.Timeline, at: number) {
      tl.to(titleG, { opacity: 0, duration: 0.16, ease: 'power2.in' }, at)
        .call(
          () => {
            titleName.textContent = title;
            titleName.setAttribute('fill', color);
            titleFormula.textContent = formula;
          },
          undefined,
          at + 0.17
        )
        .to(titleG, { opacity: 1, duration: 0.32, ease: 'power2.out' }, at + 0.2);
    },

    buildShowLinear(tl: gsap.core.Timeline, at: number) {
      tl.call(
        () => {
          prepStrokeDraw(linearPath);
        },
        undefined,
        at
      )
        .set(linearPath, { opacity: 1 }, at)
        .to(linearPath, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut' }, at + 0.04);
    },

    buildMorphToReLU(tl: gsap.core.Timeline, at: number) {
      const bend = { t: 0 };
      // Soften y = x to whisper-faint 0.15 dashed reference and reveal cobalt ReLU sitting directly on top
      tl.to(linearPath, { opacity: 0, duration: 0.32, ease: 'power2.out' }, at)
        .to(linearGhostLine, { opacity: 0.15, duration: 0.34, ease: 'power2.out' }, at)
        .call(
          () => {
            reluPath.setAttribute('d', buildReLUMorphD(0));
          },
          undefined,
          at + 0.12
        )
        .to(reluPath, { opacity: 1, duration: 0.28, ease: 'power2.out' }, at + 0.12)
        // Left half physically hinges flat onto φ(z) = 0 while right half stays locked on y = x!
        .to(
          bend,
          {
            t: 1,
            duration: 1.45,
            ease: 'power3.inOut',
            onUpdate: () => {
              reluPath.setAttribute('d', buildReLUMorphD(bend.t));
            },
          },
          at + 0.45
        )
        // Crisp cobalt highlight ring pulses right on the sharp corner crease at (0, 0)
        .to(creaseG, { opacity: 1, duration: 0.28, ease: 'power2.out' }, at + 1.82)
        .fromTo(
          creaseRipple,
          { opacity: 0.85, attr: { r: 6 } },
          { opacity: 0, attr: { r: 30 }, duration: 0.82, ease: 'power2.out' },
          at + 1.85
        );
    },

    buildShowTanh(tl: gsap.core.Timeline, at: number) {
      const asymP = { t: 0 };
      const maxSpan = halfX - 18;
      // Fade cobalt ReLU & crease cleanly away; smoothly draw whisper ±1 asymptote guides + violet tanh S-curve
      tl.to([reluPath, creaseG, linearGhostLine], { opacity: 0, duration: 0.38, ease: 'power2.out' }, at)
        .to(asymptotesG, { opacity: 1, duration: 0.32, ease: 'power2.out' }, at + 0.22)
        .to(
          asymP,
          {
            t: 1,
            duration: 0.72,
            ease: 'power2.out',
            onUpdate: () => {
              const span = maxSpan * asymP.t;
              const x1 = (cx - span).toFixed(1);
              const x2 = (cx + span).toFixed(1);
              asymPosLine.setAttribute('x1', x1);
              asymPosLine.setAttribute('x2', x2);
              asymNegLine.setAttribute('x1', x1);
              asymNegLine.setAttribute('x2', x2);
            },
          },
          at + 0.22
        )
        .call(
          () => {
            prepStrokeDraw(tanhPath);
          },
          undefined,
          at + 0.56
        )
        .set(tanhPath, { opacity: 1 }, at + 0.56)
        .to(tanhPath, { strokeDashoffset: 0, duration: 1.35, ease: 'power2.inOut' }, at + 0.59);
    },

    buildTracerGlide(
      tl: gsap.core.Timeline,
      at: number,
      duration: number,
      zFrom: number,
      zTo: number,
      fn: (z: number) => number,
      color: string,
      pulseOriginOnCross = false
    ) {
      const state = { z: zFrom };
      let crossedZero = false;

      tl.call(
        () => {
          crossedZero = false;
          state.z = zFrom;
          positionTracer(zFrom, fn(zFrom), color);
        },
        undefined,
        at
      )
        .to(tracerG, { opacity: 1, duration: 0.24, ease: 'power2.out' }, at)
        .to(
          state,
          {
            z: zTo,
            duration,
            ease: 'sine.inOut',
            onUpdate: () => {
              positionTracer(state.z, fn(state.z), color);
              if (pulseOriginOnCross && !crossedZero && state.z >= 0) {
                crossedZero = true;
                gsap.fromTo(
                  creaseRipple,
                  { opacity: 0.8, attr: { r: 6 } },
                  { opacity: 0, attr: { r: 28 }, duration: 0.65, ease: 'power2.out', overwrite: 'auto' }
                );
                gsap.fromTo(
                  creaseRing,
                  { attr: { r: 16 } },
                  { attr: { r: 13 }, duration: 0.4, ease: 'power2.out', overwrite: 'auto' }
                );
              }
            },
          },
          at + 0.14
        )
        .to(tracerG, { opacity: 0, duration: 0.28, ease: 'power2.out' }, at + duration + 0.18);
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// ACT II — EXACT LOCKED DUAL PLANES INTERACTIVE (FROM SLICE 3.1b)
// Pure open #FFFFFF center gutter (ZERO middle arrow or card!)
// ═════════════════════════════════════════════════════════════════════════════

interface PlotRect {
  ox: number;
  oy: number;
  w: number;
  h: number;
  xEnd: number;
  yTop: number;
  cx: number;
  cy: number;
}

function makePlotRect(ox: number, yTop: number, w: number, h: number): PlotRect {
  return {
    ox,
    yTop,
    w,
    h,
    xEnd: ox + w,
    oy: yTop + h,
    cx: ox + w * 0.5,
    cy: yTop + h * 0.5,
  };
}

function uvToPx(rect: PlotRect, u: number, v: number): Point2D {
  return {
    x: rect.ox + (u + 1) * 0.5 * rect.w,
    y: rect.oy - (v + 1) * 0.5 * rect.h,
  };
}

function pxToUV(rect: PlotRect, x: number, y: number): Vec2 {
  return {
    u: ((x - rect.ox) / rect.w) * 2 - 1,
    v: ((rect.oy - y) / rect.h) * 2 - 1,
  };
}

function hiddenToPx(rect: PlotRect, bounds: HiddenViewBounds, a1: number, a2: number): Point2D {
  const nx = (a1 - (bounds.cx - bounds.half)) / (2 * bounds.half);
  const ny = (bounds.cy + bounds.half - a2) / (2 * bounds.half);
  return {
    x: rect.ox + nx * rect.w,
    y: rect.yTop + ny * rect.h,
  };
}

function pxToHidden(rect: PlotRect, bounds: HiddenViewBounds, x: number, y: number): Point2D {
  const nx = (x - rect.ox) / rect.w;
  const ny = (y - rect.yTop) / rect.h;
  return {
    x: bounds.cx - bounds.half + nx * (2 * bounds.half),
    y: bounds.cy + bounds.half - ny * (2 * bounds.half),
  };
}

function buildTicksPath(
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  nx: number,
  ny: number,
  len: number,
  spacing = 24,
  tickLen = 8.5
): string {
  const count = Math.floor(len / spacing);
  const parts: string[] = [];
  for (let i = 1; i < count; i++) {
    const d = i * spacing;
    const x1 = ax + tx * d;
    const y1 = ay + ty * d;
    const x2 = x1 + nx * tickLen;
    const y2 = y1 + ny * tickLen;
    parts.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  }
  return parts.join(' ');
}

function computeNiceTicks(minVal: number, maxVal: number, maxCount = 5): number[] {
  const span = maxVal - minVal;
  if (span <= 1e-6) return [0];
  const rawStep = span / maxCount;
  const candidates = [0.25, 0.5, 1, 2, 2.5, 5];
  let step = candidates[candidates.length - 1];
  for (const c of candidates) {
    if (c >= rawStep) {
      step = c;
      break;
    }
  }
  const start = Math.ceil(minVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= maxVal + 1e-6; v += step) {
    const clean = Math.abs(v) < 1e-6 ? 0 : Math.round(v * 100) / 100;
    ticks.push(clean);
  }
  return ticks;
}

function formatTickNum(v: number): string {
  if (Math.abs(v) < 1e-6) return '0';
  const s = v.toFixed(2).replace(/\.?0+$/, '');
  return s.replace('-', '−');
}

interface UniformDotSpec {
  u: number;
  v: number;
  color: string;
  radialDelay: number;
}

const UNIFORM_DOTS: readonly UniformDotSpec[] = (() => {
  const raw: Array<{ u: number; v: number; color: string; dist: number }> = [];
  let maxDist = 0;
  for (let iy = 0; iy < DOT_GRID_N; iy++) {
    const v = -DOT_BOUND + (2 * DOT_BOUND * iy) / (DOT_GRID_N - 1);
    for (let ix = 0; ix < DOT_GRID_N; ix++) {
      const u = -DOT_BOUND + (2 * DOT_BOUND * ix) / (DOT_GRID_N - 1);
      const dist = Math.hypot(u, v);
      if (dist > maxDist) maxDist = dist;
      raw.push({ u, v, color: spatialColorHex(u, v), dist });
    }
  }
  return raw.map((d) => ({
    u: d.u,
    v: d.v,
    color: d.color,
    radialDelay: maxDist > 1e-6 ? (d.dist / maxDist) * 0.56 : 0,
  }));
})();

interface SheetTileSpec {
  quad: [Vec2, Vec2, Vec2, Vec2];
  color: string;
  strokeColor: string;
}

const SHEET_TILES: readonly SheetTileSpec[] = (() => {
  const tiles: SheetTileSpec[] = [];
  const step = (2 * SHEET_BOUND) / SHEET_N;
  for (let iy = 0; iy < SHEET_N; iy++) {
    const v0 = -SHEET_BOUND + iy * step;
    const v1 = v0 + step;
    const vc = (v0 + v1) * 0.5;
    for (let ix = 0; ix < SHEET_N; ix++) {
      const u0 = -SHEET_BOUND + ix * step;
      const u1 = u0 + step;
      const uc = (u0 + u1) * 0.5;
      const checker = (ix + iy) % 2 === 0 ? 0.032 : -0.032;
      tiles.push({
        quad: [
          { u: u0, v: v0 },
          { u: u1, v: v0 },
          { u: u1, v: v1 },
          { u: u0, v: v1 },
        ],
        color: spatialColorHex(uc, vc, checker),
        strokeColor: spatialColorHex(uc, vc, -0.04),
      });
    }
  }
  return tiles;
})();

interface TopBarHandle {
  group: SVGGElement;
  dragCueG: SVGGElement;
  controlsG: SVGGElement;
  setActivation(act: ActivationId, immediate?: boolean): void;
  setViewMode(mode: ViewMode, immediate?: boolean): void;
  setResetVisible(visible: boolean): void;
  setControlsLocked(locked: boolean, immediate?: boolean): void;
}

function createDualPlanesTopBar(opts: {
  parent: Element;
  shadowId: string;
  onSelectActivation: (act: ActivationId) => void;
  onSelectView: (mode: ViewMode) => void;
  onReset: () => void;
}): TopBarHandle {
  const { parent, shadowId, onSelectActivation, onSelectView, onReset } = opts;
  const group = svgEl('g', { class: 's32-dp-topbar', opacity: 0 }, parent);

  // Left: Minimal Cut Key aligned cleanly with Input Space left edge (x = 156)
  const legG = svgEl('g', { transform: 'translate(156, 58)' }, group);

  svgEl(
    'line',
    {
      x1: 0,
      y1: -4,
      x2: 18,
      y2: -4,
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    legG
  );
  svgText(
    'h₁',
    {
      x: 25,
      y: 1,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    legG
  );

  svgEl(
    'line',
    {
      x1: 60,
      y1: -4,
      x2: 78,
      y2: -4,
      stroke: VIOLET,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    legG
  );
  svgText(
    'h₂',
    {
      x: 85,
      y: 1,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    legG
  );

  const dragCueG = svgEl('g', { opacity: 1 }, legG);
  svgEl(
    'line',
    { x1: 120, y1: -12, x2: 120, y2: 5, stroke: colors.border, 'stroke-width': 1.2 },
    dragCueG
  );
  svgEl(
    'circle',
    {
      cx: 139,
      cy: -4,
      r: 5.2,
      fill: '#FFFFFF',
      stroke: colors.textMuted,
      'stroke-width': 1.7,
    },
    dragCueG
  );
  svgEl('circle', { cx: 139, cy: -4, r: 1.6, fill: colors.textMuted }, dragCueG);
  svgText(
    'Drag cuts to reshape',
    {
      x: 152,
      y: 1,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 500,
    },
    dragCueG
  );

  // Right controls aligned flush to Hidden Space right edge x = 1764 (leaving center wide open for Aurora Rim pill)
  const controlsG = svgEl('g', { 'pointer-events': 'none' }, group);
  const togglesG = svgEl('g', {}, controlsG);

  const pillH = 36;

  // 1) Monochrome Segmented Pill: Linear | ReLU | tanh (x = 1196..1472)
  const actPillW = 276;
  const actSegW = (actPillW - 6) / 3;
  const actSegG = svgEl('g', { transform: 'translate(1196, 40)' }, togglesG);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: actPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    actSegG
  );

  const actActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: actSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    actSegG
  );

  const actLabels = new Map<ActivationId, SVGTextElement>();
  let currentAct: ActivationId = 'linear';

  ACTIVATIONS.forEach((act, idx) => {
    const sx = 3 + idx * actSegW;
    const itemG = svgEl('g', { cursor: 'pointer', role: 'tab', tabindex: '0' }, actSegG);
    svgEl(
      'rect',
      { x: sx, y: 0, width: actSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      act.label,
      {
        x: sx + actSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      itemG
    );
    actLabels.set(act.id, txt);

    itemG.addEventListener('pointerenter', () => {
      if (currentAct !== act.id) txt.setAttribute('fill', colors.textPrimary);
    });
    itemG.addEventListener('pointerleave', () => {
      if (currentAct !== act.id) txt.setAttribute('fill', colors.textMuted);
    });
    itemG.addEventListener('click', () => onSelectActivation(act.id));
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectActivation(act.id);
      }
    });
  });

  // 2) Monochrome Segmented Pill: Dots | Sheet (x = 1486..1638)
  const viewPillW = 152;
  const viewSegW = (viewPillW - 6) / 2;
  const viewSegG = svgEl('g', { transform: 'translate(1486, 40)' }, togglesG);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: viewPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    viewSegG
  );

  const viewActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: viewSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    viewSegG
  );

  const modes: Array<{ id: ViewMode; label: string }> = [
    { id: 'dots', label: 'Dots' },
    { id: 'sheet', label: 'Sheet' },
  ];
  const modeLabels = new Map<ViewMode, SVGTextElement>();
  let currentMode: ViewMode = 'dots';

  modes.forEach((m, idx) => {
    const sx = 3 + idx * viewSegW;
    const itemG = svgEl('g', { cursor: 'pointer', role: 'tab', tabindex: '0' }, viewSegG);
    svgEl(
      'rect',
      { x: sx, y: 0, width: viewSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      m.label,
      {
        x: sx + viewSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      itemG
    );
    modeLabels.set(m.id, txt);

    itemG.addEventListener('pointerenter', () => {
      if (currentMode !== m.id) txt.setAttribute('fill', colors.textPrimary);
    });
    itemG.addEventListener('pointerleave', () => {
      if (currentMode !== m.id) txt.setAttribute('fill', colors.textMuted);
    });
    itemG.addEventListener('click', () => onSelectView(m.id));
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectView(m.id);
      }
    });
  });

  // 3) Quiet Reset Cuts Pill (x = 1652..1764)
  const resetBtn = createSvgPillButton(controlsG, {
    x: 1652,
    y: 40,
    width: 112,
    height: pillH,
    label: 'Reset Cuts',
    tone: 'outline',
    fontSize: 13.5,
    onClick: onReset,
  });

  return {
    group,
    dragCueG,
    controlsG,
    setActivation(act: ActivationId, immediate = false) {
      currentAct = act;
      const idx = ACTIVATIONS.findIndex((a) => a.id === act);
      const targetX = 3 + idx * actSegW;
      if (immediate) {
        gsap.killTweensOf(actActivePill);
        actActivePill.setAttribute('x', targetX.toFixed(1));
      } else {
        gsap.to(actActivePill, {
          attr: { x: targetX },
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      for (const a of ACTIVATIONS) {
        const el = actLabels.get(a.id);
        if (el) el.setAttribute('fill', a.id === act ? '#FFFFFF' : colors.textMuted);
      }
    },
    setViewMode(mode: ViewMode, immediate = false) {
      currentMode = mode;
      const idx = mode === 'dots' ? 0 : 1;
      const targetX = 3 + idx * viewSegW;
      if (immediate) {
        gsap.killTweensOf(viewActivePill);
        viewActivePill.setAttribute('x', targetX.toFixed(1));
      } else {
        gsap.to(viewActivePill, {
          attr: { x: targetX },
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      for (const m of modes) {
        const el = modeLabels.get(m.id);
        if (el) el.setAttribute('fill', m.id === mode ? '#FFFFFF' : colors.textMuted);
      }
    },
    setResetVisible(visible: boolean) {
      resetBtn.setVisible(visible);
    },
    setControlsLocked(locked: boolean, immediate = false) {
      togglesG.setAttribute('pointer-events', locked ? 'none' : 'auto');
      gsap.killTweensOf(togglesG);
      if (immediate) {
        gsap.set(togglesG, { opacity: locked ? 0.45 : 1 });
      } else {
        gsap.to(togglesG, {
          opacity: locked ? 0.45 : 1,
          duration: 0.24,
          ease: 'power2.out',
        });
      }
    },
  };
}

function buildPureInputAxes(parent: Element, rect: PlotRect): SVGGElement {
  const g = svgEl('g', { class: 's32-input-axes', 'pointer-events': 'none' }, parent);

  svgEl(
    'rect',
    {
      x: rect.ox,
      y: rect.yTop,
      width: rect.w,
      height: rect.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    g
  );

  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.oy,
      x2: rect.xEnd,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    g
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.yTop,
      x2: rect.ox,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    g
  );

  const ticks = [-1, -0.5, 0, 0.5, 1];
  for (const tv of ticks) {
    const px = uvToPx(rect, tv, 0).x;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: rect.oy,
        x2: px.toFixed(1),
        y2: rect.oy + 6,
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      g
    );
    svgText(
      formatTickNum(tv),
      {
        x: px.toFixed(1),
        y: rect.oy + 22,
        'text-anchor': 'middle',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      g
    );

    const py = uvToPx(rect, 0, tv).y;
    svgEl(
      'line',
      {
        x1: rect.ox - 6,
        y1: py.toFixed(1),
        x2: rect.ox,
        y2: py.toFixed(1),
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      g
    );
    svgText(
      formatTickNum(tv),
      {
        x: rect.ox - 12,
        y: (py + 4.2).toFixed(1),
        'text-anchor': 'end',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      g
    );
  }

  svgText(
    'x₁',
    {
      x: rect.cx.toFixed(1),
      y: (rect.oy + 49).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    g
  );

  svgText(
    'x₂',
    {
      x: (rect.ox - 54).toFixed(1),
      y: (rect.cy + 5).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    g
  );

  return g;
}

interface HiddenAxesHandle {
  group: SVGGElement;
  update(bounds: HiddenViewBounds): void;
}

function buildHiddenAxes(parent: Element, rect: PlotRect): HiddenAxesHandle {
  const group = svgEl('g', { class: 's32-hidden-axes', 'pointer-events': 'none' }, parent);

  svgEl(
    'rect',
    {
      x: rect.ox,
      y: rect.yTop,
      width: rect.w,
      height: rect.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    group
  );

  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.oy,
      x2: rect.xEnd,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    group
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.yTop,
      x2: rect.ox,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    group
  );

  const ticksLayer = svgEl('g', {}, group);

  const h1LabelG = svgEl(
    'g',
    { transform: `translate(${rect.cx.toFixed(1)}, ${(rect.oy + 48).toFixed(1)})` },
    group
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1LabelG);
  svgText(
    'h₁',
    {
      x: -4,
      y: 1,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    h1LabelG
  );

  const h2LabelG = svgEl(
    'g',
    { transform: `translate(${(rect.ox - 54).toFixed(1)}, ${rect.cy.toFixed(1)})` },
    group
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2LabelG);
  svgText(
    'h₂',
    {
      x: -4,
      y: 1,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    h2LabelG
  );

  let lastKey = '';

  return {
    group,
    update(bounds: HiddenViewBounds) {
      const minX = bounds.cx - bounds.half;
      const maxX = bounds.cx + bounds.half;
      const minY = bounds.cy - bounds.half;
      const maxY = bounds.cy + bounds.half;
      const key = `${minX.toFixed(2)},${maxX.toFixed(2)},${minY.toFixed(2)},${maxY.toFixed(2)}`;
      if (key === lastKey) return;
      lastKey = key;

      ticksLayer.replaceChildren();

      const xTicks = computeNiceTicks(minX, maxX, 5);
      for (const tv of xTicks) {
        const px = hiddenToPx(rect, bounds, tv, bounds.cy).x;
        if (px < rect.ox + 8 || px > rect.xEnd - 8) continue;
        svgEl(
          'line',
          {
            x1: px.toFixed(1),
            y1: rect.oy,
            x2: px.toFixed(1),
            y2: rect.oy + 6,
            stroke: tv === 0 ? colors.cobalt : colors.axisLine,
            'stroke-width': tv === 0 ? 1.8 : 1.3,
          },
          ticksLayer
        );
        svgText(
          formatTickNum(tv),
          {
            x: px.toFixed(1),
            y: rect.oy + 22,
            'text-anchor': 'middle',
            fill: tv === 0 ? colors.cobalt : colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 12,
            'font-weight': tv === 0 ? 600 : 500,
          },
          ticksLayer
        );
      }

      const yTicks = computeNiceTicks(minY, maxY, 5);
      for (const tv of yTicks) {
        const py = hiddenToPx(rect, bounds, bounds.cx, tv).y;
        if (py < rect.yTop + 8 || py > rect.oy - 8) continue;
        svgEl(
          'line',
          {
            x1: rect.ox - 6,
            y1: py.toFixed(1),
            x2: rect.ox,
            y2: py.toFixed(1),
            stroke: tv === 0 ? VIOLET : colors.axisLine,
            'stroke-width': tv === 0 ? 1.8 : 1.3,
          },
          ticksLayer
        );
        svgText(
          formatTickNum(tv),
          {
            x: rect.ox - 12,
            y: (py + 4).toFixed(1),
            'text-anchor': 'end',
            fill: tv === 0 ? VIOLET : colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 12,
            'font-weight': tv === 0 ? 600 : 500,
          },
          ticksLayer
        );
      }
    },
  };
}

interface DraggableCutHandle {
  group: SVGGElement;
  update(cut: CutHandles, weights: HiddenNeuronWeights): void;
  setInteractive(enabled: boolean, immediate?: boolean): void;
}

function createDraggableCut(opts: {
  svg: SVGSVGElement;
  parent: Element;
  rect: PlotRect;
  label: 'h₁' | 'h₂';
  color: string;
  softFill: string;
  getCut: () => CutHandles;
  onChange: (next: CutHandles) => void;
  onDragState?: (dragging: boolean) => void;
}): DraggableCutHandle {
  const { svg, parent, rect, label, color, softFill, getCut, onChange, onDragState } = opts;

  const group = svgEl('g', { class: `s32-cut-${label}` }, parent);

  const haloLine = svgEl(
    'line',
    {
      stroke: '#FFFFFF',
      'stroke-width': 5.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.82,
      'pointer-events': 'none',
    },
    group
  );

  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: color,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.48,
      'pointer-events': 'none',
    },
    group
  );

  const lineEl = svgEl(
    'line',
    {
      stroke: color,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    group
  );

  const hitLine = svgEl(
    'line',
    {
      stroke: 'transparent',
      'stroke-width': 20,
      cursor: 'default',
      'pointer-events': 'none',
    },
    group
  );

  const tagG = svgEl('g', { 'pointer-events': 'none' }, group);
  svgEl(
    'rect',
    {
      x: -16,
      y: -12,
      width: 32,
      height: 24,
      rx: 12,
      fill: '#FFFFFF',
      stroke: color,
      'stroke-width': 1.6,
    },
    tagG
  );
  svgText(
    label,
    {
      x: 0,
      y: 4.5,
      'text-anchor': 'middle',
      fill: color,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 700,
    },
    tagG
  );

  const handlesGroup = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);

  const makeHandle = () => {
    const hg = svgEl('g', { cursor: 'grab' }, handlesGroup);
    const halo = svgEl('circle', { cx: 0, cy: 0, r: 16, fill: softFill, opacity: 0 }, hg);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 8.2,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 2.5,
      },
      hg
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.5, fill: color }, hg);
    const hit = svgEl('circle', { cx: 0, cy: 0, r: 21, fill: 'transparent' }, hg);
    return { hg, halo, hit };
  };

  const hA = makeHandle();
  const hB = makeHandle();

  let enabled = false;
  let dragMode: null | {
    part: 'p1' | 'p2' | 'line';
    startUV: Vec2;
    origCut: CutHandles;
    fallbackDir: Vec2;
  } = null;

  const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const orig = cloneCut(getCut());
    const du = orig.p2.u - orig.p1.u;
    const dv = orig.p2.v - orig.p1.v;
    const len = Math.hypot(du, dv) || 1;

    dragMode = {
      part,
      startUV: pxToUV(rect, pt.x, pt.y),
      origCut: orig,
      fallbackDir: part === 'p1' ? { u: -du / len, v: -dv / len } : { u: du / len, v: dv / len },
    };

    try {
      targetEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState?.(true);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const moveDrag = (e: PointerEvent) => {
    if (!dragMode || !enabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const curUV = pxToUV(rect, pt.x, pt.y);

    if (dragMode.part === 'line') {
      onChange(
        translateCutUV(
          dragMode.origCut,
          curUV.u - dragMode.startUV.u,
          curUV.v - dragMode.startUV.v
        )
      );
    } else if (dragMode.part === 'p1') {
      const nextP1 = constrainHandleUV(curUV, dragMode.origCut.p2, dragMode.fallbackDir);
      onChange({
        p1: nextP1,
        p2: { ...dragMode.origCut.p2 },
        sideSign: dragMode.origCut.sideSign,
      });
    } else {
      const nextP2 = constrainHandleUV(curUV, dragMode.origCut.p1, dragMode.fallbackDir);
      onChange({
        p1: { ...dragMode.origCut.p1 },
        p2: nextP2,
        sideSign: dragMode.origCut.sideSign,
      });
    }
  };

  const endDrag = (targetEl: Element, e: PointerEvent) => {
    if (!dragMode) return;
    const part = dragMode.part;
    dragMode = null;
    try {
      targetEl.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState?.(false);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
  };

  const wireTarget = (el: Element, part: 'p1' | 'p2' | 'line', halo?: SVGCircleElement) => {
    el.addEventListener('pointerdown', (e) => startDrag(part, el, e as PointerEvent));
    el.addEventListener('pointermove', (e) => moveDrag(e as PointerEvent));
    el.addEventListener('pointerup', (e) => endDrag(el, e as PointerEvent));
    el.addEventListener('pointercancel', (e) => endDrag(el, e as PointerEvent));
    if (halo) {
      el.addEventListener('pointerenter', () => {
        if (enabled) gsap.to(halo, { opacity: 0.9, duration: 0.15, overwrite: 'auto' });
      });
      el.addEventListener('pointerleave', () => {
        if (!dragMode) gsap.to(halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
      });
    }
  };

  wireTarget(hitLine, 'line');
  wireTarget(hA.hit, 'p1', hA.halo);
  wireTarget(hB.hit, 'p2', hB.halo);

  return {
    group,
    update(cut: CutHandles, weights: HiddenNeuronWeights) {
      const seg = clipCutToUnitBox(weights);
      if (seg) {
        const a = uvToPx(rect, seg[0].u, seg[0].v);
        const b = uvToPx(rect, seg[1].u, seg[1].v);
        for (const l of [haloLine, lineEl, hitLine]) {
          l.setAttribute('x1', a.x.toFixed(1));
          l.setAttribute('y1', a.y.toFixed(1));
          l.setAttribute('x2', b.x.toFixed(1));
          l.setAttribute('y2', b.y.toFixed(1));
        }

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const rawNx = weights.nu / rect.w;
        const rawNy = -weights.nv / rect.h;
        const nLen = Math.hypot(rawNx, rawNy) || 1;
        ticksPath.setAttribute(
          'd',
          buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len, 24, 8.5)
        );

        const topEnd = a.y < b.y ? a : b;
        const botEnd = a.y < b.y ? b : a;
        const dirX = botEnd.x - topEnd.x;
        const dirY = botEnd.y - topEnd.y;
        const dLen = Math.hypot(dirX, dirY) || 1;
        const tagX = clamp(topEnd.x + (dirX / dLen) * 28, rect.ox + 22, rect.xEnd - 22);
        const tagY = clamp(topEnd.y + (dirY / dLen) * 28, rect.yTop + 18, rect.oy - 18);
        setTransform(tagG, tagX, tagY, 1);
      }

      const p1 = uvToPx(rect, cut.p1.u, cut.p1.v);
      const p2 = uvToPx(rect, cut.p2.u, cut.p2.v);
      setTransform(hA.hg, p1.x, p1.y, 1);
      setTransform(hB.hg, p2.x, p2.y, 1);
    },
    setInteractive(nextEnabled: boolean, immediate = false) {
      enabled = nextEnabled;
      if (!enabled) dragMode = null;
      hitLine.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
      hitLine.setAttribute('cursor', enabled ? 'grab' : 'default');
      handlesGroup.setAttribute('pointer-events', enabled ? 'auto' : 'none');
      gsap.killTweensOf(handlesGroup);
      if (immediate) {
        gsap.set(handlesGroup, { opacity: enabled ? 1 : 0 });
      } else {
        gsap.to(handlesGroup, {
          opacity: enabled ? 1 : 0,
          duration: enabled ? 0.36 : 0.24,
          ease: 'power2.out',
        });
      }
    },
  };
}

interface HoverState {
  u: number;
  v: number;
  source: 'input' | 'hidden';
  collapsedH1: boolean;
  collapsedH2: boolean;
}

interface PillLabel {
  group: SVGGElement;
  set(x: number, y: number, label: string, minX: number, maxX: number, minY: number, maxY: number): void;
}

function createPillLabel(parent: Element, color: string): PillLabel {
  const group = svgEl('g', { 'pointer-events': 'none' }, parent);
  const bg = svgEl(
    'rect',
    {
      x: -36,
      y: -10,
      width: 72,
      height: 20,
      rx: 6,
      fill: 'rgba(255, 255, 255, 0.95)',
      stroke: color,
      'stroke-opacity': 0.38,
      'stroke-width': 1.1,
    },
    group
  );
  const text = svgText(
    '',
    {
      x: 0,
      y: 4,
      'text-anchor': 'middle',
      fill: color,
      'font-family': fonts.mono,
      'font-size': 11,
      'font-weight': 600,
    },
    group
  );

  return {
    group,
    set(x, y, label, minX, maxX, minY, maxY) {
      text.textContent = label;
      const w = Math.max(46, label.length * 7.2 + 12);
      bg.setAttribute('x', (-w * 0.5).toFixed(1));
      bg.setAttribute('width', w.toFixed(1));
      const cx = clamp(x, minX + w * 0.5 + 4, maxX - w * 0.5 - 4);
      const cy = clamp(y, minY + 14, maxY - 14);
      setTransform(group, cx, cy, 1);
    },
  };
}

function createInputHoverLayer(parent: Element, rect: PlotRect) {
  const group = svgEl('g', { class: 's32-input-hover', 'pointer-events': 'none' }, parent);

  const preimagePoly = svgEl(
    'path',
    {
      fill: 'rgba(17, 17, 20, 0.085)',
      stroke: colors.textPrimary,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 4',
      'stroke-opacity': 0.55,
    },
    group
  );
  const preimageSeg = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 3,
      'stroke-dasharray': '6 5',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.72,
    },
    group
  );

  const dashH1Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.82 },
    group
  );
  const dashH1 = svgEl(
    'line',
    {
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    group
  );
  const footH1 = svgEl(
    'circle',
    { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const dashH2Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.82 },
    group
  );
  const dashH2 = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    group
  );
  const footH2 = svgEl(
    'circle',
    { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const pillH1 = createPillLabel(group, colors.cobalt);
  const pillH2 = createPillLabel(group, VIOLET);

  const markerG = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, markerG);
  const coreDot = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, markerG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 },
    markerG
  );

  group.style.display = 'none';

  return {
    update(ev: PureSpaceEval, hover: HoverState | null, actTo: ActivationId, actT: number) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const ptPx = uvToPx(rect, hover.u, hover.v);
      setTransform(markerG, ptPx.x, ptPx.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      const isPureLinear = actTo === 'linear' && actT > 0.92;
      const prefix1 = isPureLinear ? 'h₁' : 'z₁';
      const prefix2 = isPureLinear ? 'h₂' : 'z₂';

      const f1 = perpendicularFootUV(hover.u, hover.v, ev.h1);
      const f1Px = uvToPx(rect, f1.foot.u, f1.foot.v);
      for (const l of [dashH1Halo, dashH1]) {
        l.setAttribute('x1', ptPx.x.toFixed(1));
        l.setAttribute('y1', ptPx.y.toFixed(1));
        l.setAttribute('x2', f1Px.x.toFixed(1));
        l.setAttribute('y2', f1Px.y.toFixed(1));
      }
      footH1.setAttribute('cx', f1Px.x.toFixed(1));
      footH1.setAttribute('cy', f1Px.y.toFixed(1));
      pillH1.set(
        (ptPx.x + f1Px.x) * 0.5,
        (ptPx.y + f1Px.y) * 0.5 - 14,
        `${prefix1} ${formatSigned(m.z1, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

      const f2 = perpendicularFootUV(hover.u, hover.v, ev.h2);
      const f2Px = uvToPx(rect, f2.foot.u, f2.foot.v);
      for (const l of [dashH2Halo, dashH2]) {
        l.setAttribute('x1', ptPx.x.toFixed(1));
        l.setAttribute('y1', ptPx.y.toFixed(1));
        l.setAttribute('x2', f2Px.x.toFixed(1));
        l.setAttribute('y2', f2Px.y.toFixed(1));
      }
      footH2.setAttribute('cx', f2Px.x.toFixed(1));
      footH2.setAttribute('cy', f2Px.y.toFixed(1));
      pillH2.set(
        (ptPx.x + f2Px.x) * 0.5,
        (ptPx.y + f2Px.y) * 0.5 + 15,
        `${prefix2} ${formatSigned(m.z2, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

      // Collapsed ReLU preimage highlight when hovering Hidden Space on a crease/origin
      const showCollapsed =
        hover.source === 'hidden' &&
        actTo === 'relu' &&
        actT > 0.92 &&
        (hover.collapsedH1 || hover.collapsedH2);

      if (showCollapsed && hover.collapsedH1 && hover.collapsedH2) {
        const poly = getCollapsedOriginPreimage(ev.h1, ev.h2);
        if (poly.length >= 3) {
          const d =
            poly
              .map((v, i) => {
                const p = uvToPx(rect, v.u, v.v);
                return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
              })
              .join(' ') + ' Z';
          preimagePoly.setAttribute('d', d);
          preimagePoly.style.display = '';
        } else {
          preimagePoly.style.display = 'none';
        }
        preimageSeg.style.display = 'none';
      } else if (showCollapsed) {
        preimagePoly.style.display = 'none';
        const seg = hover.collapsedH1
          ? getCollapsedAxisPreimage(ev.h2, m.a2, ev.h1)
          : getCollapsedAxisPreimage(ev.h1, m.a1, ev.h2);
        if (seg) {
          const a = uvToPx(rect, seg[0].u, seg[0].v);
          const b = uvToPx(rect, seg[1].u, seg[1].v);
          preimageSeg.setAttribute('x1', a.x.toFixed(1));
          preimageSeg.setAttribute('y1', a.y.toFixed(1));
          preimageSeg.setAttribute('x2', b.x.toFixed(1));
          preimageSeg.setAttribute('y2', b.y.toFixed(1));
          preimageSeg.setAttribute('stroke', hover.collapsedH1 ? colors.cobalt : VIOLET);
          preimageSeg.style.display = '';
        } else {
          preimageSeg.style.display = 'none';
        }
      } else {
        preimagePoly.style.display = 'none';
        preimageSeg.style.display = 'none';
      }
    },
  };
}

function createHiddenHoverLayer(parent: Element, rect: PlotRect) {
  const group = svgEl('g', { class: 's32-hidden-hover', 'pointer-events': 'none' }, parent);

  const dropXHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.82 },
    group
  );
  const dropX = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    group
  );
  const dropYHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.82 },
    group
  );
  const dropY = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    group
  );

  const tickX = svgEl(
    'circle',
    { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );
  const tickY = svgEl(
    'circle',
    { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const pillX = createPillLabel(group, colors.cobalt);
  const pillY = createPillLabel(group, VIOLET);

  const markerG = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, markerG);
  const coreDot = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, markerG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 },
    markerG
  );

  group.style.display = 'none';

  return {
    update(ev: PureSpaceEval, hover: HoverState | null) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const p = hiddenToPx(rect, ev.bounds, m.a1, m.a2);
      setTransform(markerG, p.x, p.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      for (const l of [dropXHalo, dropX]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', p.x.toFixed(1));
        l.setAttribute('y2', rect.oy.toFixed(1));
      }
      tickX.setAttribute('cx', p.x.toFixed(1));
      tickX.setAttribute('cy', rect.oy.toFixed(1));
      pillX.set(p.x, rect.oy - 16, formatSigned(m.a1, 2), rect.ox, rect.xEnd, rect.yTop, rect.oy);

      for (const l of [dropYHalo, dropY]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', rect.ox.toFixed(1));
        l.setAttribute('y2', p.y.toFixed(1));
      }
      tickY.setAttribute('cx', rect.ox.toFixed(1));
      tickY.setAttribute('cy', p.y.toFixed(1));
      pillY.set(rect.ox + 34, p.y - 14, formatSigned(m.a2, 2), rect.ox, rect.xEnd, rect.yTop, rect.oy);
    },
  };
}

function buildStaticInputGrid(parent: Element, rect: PlotRect, strokeColor: string): SVGGElement {
  const g = svgEl('g', { 'pointer-events': 'none' }, parent);
  for (let i = 1; i < 10; i++) {
    const val = -1 + (2 * i) / 10;
    const x = uvToPx(rect, val, 0).x;
    const y = uvToPx(rect, 0, val).y;
    const isZero = i === 5;
    svgEl(
      'line',
      {
        x1: x.toFixed(1),
        y1: rect.yTop,
        x2: x.toFixed(1),
        y2: rect.oy,
        stroke: isZero ? '#E2E2EC' : strokeColor,
        'stroke-width': isZero ? 1.2 : 1,
      },
      g
    );
    svgEl(
      'line',
      {
        x1: rect.ox,
        y1: y.toFixed(1),
        x2: rect.xEnd,
        y2: y.toFixed(1),
        stroke: isZero ? '#E2E2EC' : strokeColor,
        'stroke-width': isZero ? 1.2 : 1,
      },
      g
    );
  }
  return g;
}

interface DualFieldLayers {
  dotsInMesh: SVGGElement;
  dotsHidMesh: SVGGElement;
  dotsCreasesG: SVGGElement;
  render(ev: PureSpaceEval, actFrom: ActivationId, actTo: ActivationId, actT: number): void;
  setBloomProgress(p: number): void;
  setMode(mode: ViewMode, immediate?: boolean): void;
  destroy(): void;
}

function createDualFieldLayers(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
): DualFieldLayers {
  const dotsInGroup = svgEl('g', { class: 's32-dots-in', 'pointer-events': 'none' }, inParent);
  const dotsHidGroup = svgEl('g', { class: 's32-dots-hid', 'pointer-events': 'none' }, hidParent);

  const dotsInMesh = buildStaticInputGrid(dotsInGroup, inputRect, colors.gridLine);
  const dotsHidMesh = svgEl('g', { 'pointer-events': 'none' }, dotsHidGroup);
  const meshEls: SVGPathElement[] = [];
  for (let i = 0; i < 22; i++) {
    meshEls.push(
      svgEl(
        'path',
        {
          fill: 'none',
          stroke: '#EAEAF2',
          'stroke-width': 1.05,
          'stroke-linejoin': 'round',
        },
        dotsHidMesh
      )
    );
  }

  const inDotsLayer = svgEl('g', {}, dotsInGroup);
  const inDotEls: SVGCircleElement[] = new Array(UNIFORM_DOTS.length);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    const p = uvToPx(inputRect, d.u, d.v);
    inDotEls[i] = svgEl(
      'circle',
      {
        cx: p.x.toFixed(1),
        cy: p.y.toFixed(1),
        r: 0,
        fill: d.color,
        'fill-opacity': 0.92,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      inDotsLayer
    );
  }

  const hidDotsLayer = svgEl('g', {}, dotsHidGroup);
  const hidDotEls: SVGCircleElement[] = new Array(UNIFORM_DOTS.length);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    hidDotEls[i] = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 0,
        fill: d.color,
        'fill-opacity': 0.86,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      hidDotsLayer
    );
  }

  const dotsCreasesG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, dotsHidGroup);
  const makeCreasePair = (parent: Element, color: string) => {
    const halo = svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 5.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.78,
      },
      parent
    );
    const line = svgEl(
      'path',
      {
        fill: 'none',
        stroke: color,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.9,
      },
      parent
    );
    return { halo, line };
  };
  const dCrease1 = makeCreasePair(dotsCreasesG, colors.cobalt);
  const dCrease2 = makeCreasePair(dotsCreasesG, VIOLET);

  // Sheet Field (16 × 16 = 256 Translucent Checker-Modulated Folded Sheet)
  const sheetInGroup = svgEl(
    'g',
    { class: 's32-sheet-in', opacity: 0, 'pointer-events': 'none' },
    inParent
  );
  const sheetHidGroup = svgEl(
    'g',
    { class: 's32-sheet-hid', opacity: 0, 'pointer-events': 'none' },
    hidParent
  );

  for (let i = 0; i < SHEET_TILES.length; i++) {
    const t = SHEET_TILES[i];
    const tl = uvToPx(inputRect, t.quad[3].u, t.quad[3].v);
    const br = uvToPx(inputRect, t.quad[1].u, t.quad[1].v);
    svgEl(
      'rect',
      {
        x: tl.x.toFixed(1),
        y: tl.y.toFixed(1),
        width: (br.x - tl.x).toFixed(1),
        height: (br.y - tl.y).toFixed(1),
        fill: t.color,
        'fill-opacity': 0.58,
        stroke: '#FFFFFF',
        'stroke-width': 1,
        'stroke-opacity': 0.85,
      },
      sheetInGroup
    );
  }

  const sheetTileLayer = svgEl('g', {}, sheetHidGroup);
  const sheetTileEls: SVGPathElement[] = new Array(SHEET_TILES.length);
  for (let i = 0; i < SHEET_TILES.length; i++) {
    sheetTileEls[i] = svgEl(
      'path',
      {
        fill: SHEET_TILES[i].color,
        'fill-opacity': 0.62,
        stroke: '#FFFFFF',
        'stroke-width': 0.9,
        'stroke-opacity': 0.72,
        'stroke-linejoin': 'round',
      },
      sheetTileLayer
    );
  }

  const collapsedLayer = svgEl('g', {}, sheetHidGroup);
  const collapsedStrokeEls: SVGPathElement[] = new Array(SHEET_TILES.length);
  for (let i = 0; i < SHEET_TILES.length; i++) {
    collapsedStrokeEls[i] = svgEl(
      'path',
      {
        fill: 'none',
        stroke: SHEET_TILES[i].strokeColor,
        'stroke-width': 4.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.55,
      },
      collapsedLayer
    );
  }

  const originJewel = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 7.5,
      fill: SPATIAL_CORNER_COLORS.sw,
      'fill-opacity': 0.88,
      stroke: '#FFFFFF',
      'stroke-width': 2,
      opacity: 0,
    },
    sheetHidGroup
  );

  const sCrease1 = makeCreasePair(sheetHidGroup, colors.cobalt);
  const sCrease2 = makeCreasePair(sheetHidGroup, VIOLET);

  let modeTween: gsap.core.Tween | null = null;

  const toPath = (pts: Point2D[], bounds: HiddenViewBounds): string => {
    if (pts.length < 2) return '';
    const parts: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = hiddenToPx(hiddenRect, bounds, pts[i].x, pts[i].y);
      parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return parts.join(' ');
  };

  return {
    dotsInMesh,
    dotsHidMesh,
    dotsCreasesG,

    render(ev: PureSpaceEval, actFrom: ActivationId, actTo: ActivationId, actT: number) {
      for (let i = 0; i < ev.mesh.length; i++) {
        const line = ev.mesh[i];
        const parts: string[] = [];
        for (let j = 0; j < line.hiddenPts.length; j++) {
          const hp = line.hiddenPts[j];
          const p = hiddenToPx(hiddenRect, ev.bounds, hp.x, hp.y);
          parts.push(`${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
        }
        meshEls[i].setAttribute('d', parts.join(' '));
      }

      const d1 = toPath(ev.creaseH1.hiddenPts, ev.bounds);
      const d2 = toPath(ev.creaseH2.hiddenPts, ev.bounds);
      dCrease1.halo.setAttribute('d', d1);
      dCrease1.line.setAttribute('d', d1);
      dCrease2.halo.setAttribute('d', d2);
      dCrease2.line.setAttribute('d', d2);
      sCrease1.halo.setAttribute('d', d1);
      sCrease1.line.setAttribute('d', d1);
      sCrease2.halo.setAttribute('d', d2);
      sCrease2.line.setAttribute('d', d2);

      const { h1, h2, bounds, evalPhi } = ev;
      const w11 = h1.w1;
      const w12 = h1.w2;
      const b1 = h1.b;
      const w21 = h2.w1;
      const w22 = h2.w2;
      const b2 = h2.b;
      const minX = bounds.cx - bounds.half;
      const maxY = bounds.cy + bounds.half;
      const invSpan = 1 / (2 * bounds.half);
      const ox = hiddenRect.ox;
      const yTop = hiddenRect.yTop;
      const rw = hiddenRect.w;
      const rh = hiddenRect.h;

      for (let i = 0; i < UNIFORM_DOTS.length; i++) {
        const d = UNIFORM_DOTS[i];
        const a1 = evalPhi(w11 * d.u + w12 * d.v + b1);
        const a2 = evalPhi(w21 * d.u + w22 * d.v + b2);
        const px = ox + (a1 - minX) * invSpan * rw;
        const py = yTop + (maxY - a2) * invSpan * rh;
        hidDotEls[i].setAttribute('cx', px.toFixed(1));
        hidDotEls[i].setAttribute('cy', py.toFixed(1));
      }

      const mapUV = (u: number, v: number): Point2D => {
        const a1 = evalPhi(w11 * u + w12 * v + b1);
        const a2 = evalPhi(w21 * u + w22 * v + b2);
        return {
          x: ox + (a1 - minX) * invSpan * rw,
          y: yTop + (maxY - a2) * invSpan * rh,
        };
      };

      const reluWeight = actTo === 'relu' ? actT : actFrom === 'relu' ? 1 - actT : 0;
      let hasDoubleCollapsed = false;
      let originSumU = 0;
      let originSumV = 0;
      let originCount = 0;

      for (let i = 0; i < SHEET_TILES.length; i++) {
        const tile = SHEET_TILES[i];
        const pieces = splitQuadByCreases(tile.quad, h1, h2);
        const openParts: string[] = [];
        const collapsedParts: string[] = [];

        for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
          const poly = pieces[pIdx];
          if (poly.length < 3) continue;

          let cu = 0;
          let cv = 0;
          for (let k = 0; k < poly.length; k++) {
            cu += poly[k].u;
            cv += poly[k].v;
          }
          cu /= poly.length;
          cv /= poly.length;

          const z1c = w11 * cu + w12 * cv + b1;
          const z2c = w21 * cu + w22 * cv + b2;
          const neg1 = z1c < -1e-4;
          const neg2 = z2c < -1e-4;

          if (reluWeight > 0.65 && neg1 && neg2) {
            hasDoubleCollapsed = true;
            originSumU += cu;
            originSumV += cv;
            originCount++;
            continue;
          }

          let dPiece = '';
          for (let k = 0; k < poly.length; k++) {
            const sp = mapUV(poly[k].u, poly[k].v);
            dPiece += `${k === 0 ? 'M' : 'L'} ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} `;
          }
          dPiece += 'Z';

          if (reluWeight > 0.65 && (neg1 || neg2)) {
            collapsedParts.push(dPiece);
          } else {
            openParts.push(dPiece);
          }
        }

        sheetTileEls[i].setAttribute('d', openParts.join(' '));
        const colEl = collapsedStrokeEls[i];
        if (collapsedParts.length > 0) {
          colEl.setAttribute('d', collapsedParts.join(' '));
          colEl.setAttribute('stroke-opacity', (0.48 * reluWeight).toFixed(2));
        } else {
          colEl.setAttribute('d', '');
        }
      }

      if (hasDoubleCollapsed && reluWeight > 0.5 && originCount > 0) {
        const z0 = hiddenToPx(hiddenRect, bounds, 0, 0);
        originJewel.setAttribute('cx', z0.x.toFixed(1));
        originJewel.setAttribute('cy', z0.y.toFixed(1));
        originJewel.setAttribute(
          'fill',
          spatialColorHex(originSumU / originCount, originSumV / originCount)
        );
        originJewel.setAttribute('opacity', clamp((reluWeight - 0.5) * 2, 0, 1).toFixed(2));
      } else {
        originJewel.setAttribute('opacity', '0');
      }
    },

    setBloomProgress(p: number) {
      const span = 0.44;
      for (let i = 0; i < UNIFORM_DOTS.length; i++) {
        if (p <= 0) {
          inDotEls[i].setAttribute('r', '0');
          hidDotEls[i].setAttribute('r', '0');
          continue;
        }
        const localT = clamp((p - UNIFORM_DOTS[i].radialDelay) / span, 0, 1);
        const r = localT <= 0 ? 0 : Math.max(0, 4.6 * easeOutBack(localT));
        const rStr = r.toFixed(2);
        inDotEls[i].setAttribute('r', rStr);
        hidDotEls[i].setAttribute('r', rStr);
      }
    },

    setMode(mode: ViewMode, immediate = false) {
      modeTween?.kill();
      const showDots = mode === 'dots';
      if (immediate) {
        gsap.set([dotsInGroup, dotsHidGroup], { opacity: showDots ? 1 : 0 });
        gsap.set([sheetInGroup, sheetHidGroup], { opacity: showDots ? 0 : 1 });
        return;
      }
      modeTween = gsap.to(
        {},
        {
          duration: 0.28,
          onStart: () => {
            gsap.to([dotsInGroup, dotsHidGroup], {
              opacity: showDots ? 1 : 0,
              duration: 0.26,
              ease: 'power2.out',
              overwrite: 'auto',
            });
            gsap.to([sheetInGroup, sheetHidGroup], {
              opacity: showDots ? 0 : 1,
              duration: 0.26,
              ease: 'power2.out',
              overwrite: 'auto',
            });
          },
        }
      );
    },

    destroy() {
      modeTween?.kill();
      gsap.killTweensOf([dotsInGroup, dotsHidGroup, sheetInGroup, sheetHidGroup]);
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE 3.2 DEFINITION & 6-CUE ORCHESTRATION ENGINE
// ═════════════════════════════════════════════════════════════════════════════

export const s3_2_activations: SliceDefinition = {
  id: '3.2',
  code: '3.2',
  title: 'Slice 3.2 — Activation Functions',
  narration: CAPTION_CUE1,
  variants: [{ id: 'orchestrated', label: 'Activation Walkthrough → Dual Planes' }],
  defaultVariant: 'orchestrated',

  mount(container, options): SliceInstance {
    container.replaceChildren();

    // Transparent SVG so Aurora Rim's full-viewport seafoam atmosphere frames Cue 6 cleanly
    const svg = svgEl(
      'svg',
      {
        viewBox: `0 0 ${stage.width} ${stage.height}`,
        width: '100%',
        height: '100%',
        preserveAspectRatio: 'xMidYMid meet',
        style: 'display:block; user-select:none; -webkit-user-select:none;',
      },
      container
    );

    const defs = svgEl('defs', {}, svg);
    const uid = Math.random().toString(36).slice(2, 7);
    const shadowId = `s32-shadow-${uid}`;
    const inClipId = `s32-in-clip-${uid}`;
    const hidClipId = `s32-hid-clip-${uid}`;
    createSoftShadowDef(defs, shadowId);

    // Layering: Aurora underlay -> main stage -> Aurora overlay ("Your turn" presence pill)
    const cueUnderlay = svgEl('g', { class: 's32-cue-underlay', 'pointer-events': 'none' }, svg);
    const stageLayer = svgEl('g', { class: 's32-stage' }, svg);
    const cueOverlay = svgEl('g', { class: 's32-cue-overlay', 'pointer-events': 'none' }, svg);

    const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, options.shell);
    auroraCue.setInteractive(false, true);

    // ── ACT I HOST: Sculpted Flow Neuron + Whisper Link + Boxless 1D Graph ──
    const actOneHost = svgEl('g', { class: 's32-act-one' }, stageLayer);
    const neuron = createSculptedNeuronRig(actOneHost, shadowId);
    const graph1D = createBoxless1DGraph(actOneHost);

    // Whisper-subtle dotted link & travelling pulse from neuron's φ(z) capsule to 1D graph
    const linkX1 = 465 + 392 * 0.78 + 14; // 784.8
    const linkX2 = graph1D.leftAxisX - 20; // 995.0
    const linkG = svgEl('g', { class: 's32-whisper-link', opacity: 0, 'pointer-events': 'none' }, actOneHost);
    svgEl(
      'line',
      {
        x1: linkX1.toFixed(1),
        y1: 525,
        x2: linkX2.toFixed(1),
        y2: 525,
        stroke: colors.borderStrong,
        'stroke-width': 1.6,
        'stroke-dasharray': '2 7',
        'stroke-linecap': 'round',
        'stroke-opacity': 0.72,
      },
      linkG
    );
    const linkPulse = svgEl(
      'circle',
      { cx: linkX1.toFixed(1), cy: 525, r: 4.8, fill: colors.textPrimary, opacity: 0 },
      linkG
    );

    const fireLinkPulse = (tl: gsap.core.Timeline, at: number, color: string) => {
      const p = { x: linkX1 };
      tl.set(linkPulse, { opacity: 0.78, attr: { cx: linkX1, fill: color } }, at)
        .to(
          p,
          {
            x: linkX2,
            duration: 0.56,
            ease: 'power2.inOut',
            onUpdate: () => linkPulse.setAttribute('cx', p.x.toFixed(1)),
          },
          at
        )
        .to(linkPulse, { opacity: 0, duration: 0.16 }, at + 0.44);
    };

    // Subtle quiet `Skip to Interactive →` pill (top-right during Cues 1–5 ONLY)
    const skipHost = svgEl('g', { class: 's32-skip-host', opacity: 0 }, stageLayer);
    const skipBtn = createSvgPillButton(skipHost, {
      x: 1580,
      y: 40,
      width: 184,
      height: 36,
      label: 'Skip to Interactive →',
      tone: 'outline',
      fontSize: 13,
      onClick: () => jumpToInteractive(),
    });

    // ── ACT II HOST: Exact Locked Dual Planes Interactive ───────────────────
    const actTwoHost = svgEl('g', { class: 's32-act-two', opacity: 0, 'pointer-events': 'none' }, stageLayer);

    const inputRect = makePlotRect(156, 204, 668, 668);
    const hiddenRect = makePlotRect(1096, 204, 668, 668);

    const inClip = svgEl('clipPath', { id: inClipId }, defs);
    svgEl(
      'rect',
      { x: inputRect.ox, y: inputRect.yTop, width: inputRect.w, height: inputRect.h },
      inClip
    );
    const hidClip = svgEl('clipPath', { id: hidClipId }, defs);
    svgEl(
      'rect',
      { x: hiddenRect.ox, y: hiddenRect.yTop, width: hiddenRect.w, height: hiddenRect.h },
      hidClip
    );

    // State (strictly Linear + Dots on entry to Cue 6)
    let activation: ActivationId = 'linear';
    let actFrom: ActivationId = 'linear';
    let actTo: ActivationId = 'linear';
    const animState = { actT: 1 };
    let hasSwitchedActivation = false;

    let viewMode: ViewMode = 'dots';
    let interactiveOpen = false;
    let cue6Reached = false;
    let isDraggingCut = false;
    let hoverState: HoverState | null = null;

    const preset = createPureSpacePresetCuts();
    let cutH1: CutHandles = cloneCut(preset.h1);
    let cutH2: CutHandles = cloneCut(preset.h2);
    let latestEval: PureSpaceEval = evaluatePureSpace({
      cutH1,
      cutH2,
      actFrom: 'linear',
      actTo: 'linear',
      actT: 1,
    });

    let seqTl: gsap.core.Timeline | null = null;
    let cue6Tl: gsap.core.Timeline | null = null;
    let actTween: gsap.core.Tween | null = null;
    let resetTween: gsap.core.Tween | null = null;

    const topBar = createDualPlanesTopBar({
      parent: actTwoHost,
      shadowId,
      onSelectActivation: (next) => {
        if (!interactiveOpen) return;
        switchActivation(next);
      },
      onSelectView: (mode) => {
        if (!interactiveOpen || mode === viewMode) return;
        viewMode = mode;
        topBar.setViewMode(mode);
        fields.setMode(mode);
      },
      onReset: () => {
        if (!interactiveOpen) return;
        resetCuts();
      },
    });

    // Dual Planes Scaffold (ZERO middle arrow or card!)
    const planesGroup = svgEl('g', { class: 's32-planes' }, actTwoHost);

    svgEl(
      'rect',
      {
        x: inputRect.ox,
        y: inputRect.yTop,
        width: inputRect.w,
        height: inputRect.h,
        fill: '#FFFFFF',
      },
      planesGroup
    );
    svgEl(
      'rect',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop,
        width: hiddenRect.w,
        height: hiddenRect.h,
        fill: '#FFFFFF',
      },
      planesGroup
    );

    svgText(
      'Input Space',
      {
        x: inputRect.ox,
        y: inputRect.yTop - 20,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 16.5,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      planesGroup
    );
    svgText(
      'x₁ × x₂',
      {
        x: inputRect.xEnd,
        y: inputRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      planesGroup
    );

    svgText(
      'Hidden Space',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop - 20,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 16.5,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      planesGroup
    );
    svgText(
      'h₁ × h₂',
      {
        x: hiddenRect.xEnd,
        y: hiddenRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      planesGroup
    );

    const inInner = svgEl('g', { 'clip-path': `url(#${inClipId})` }, planesGroup);
    const inFieldHost = svgEl('g', {}, inInner);
    const inputHover = createInputHoverLayer(inInner, inputRect);
    buildPureInputAxes(planesGroup, inputRect);

    const hidInner = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, planesGroup);
    const zeroAxesG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const zeroXLine = svgEl(
      'line',
      {
        stroke: colors.cobalt,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
      },
      zeroAxesG
    );
    const zeroYLine = svgEl(
      'line',
      {
        stroke: VIOLET,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
      },
      zeroAxesG
    );
    const hidFieldHost = svgEl('g', {}, hidInner);
    const hiddenHover = createHiddenHoverLayer(hidInner, hiddenRect);
    const hiddenAxes = buildHiddenAxes(planesGroup, hiddenRect);

    const fields = createDualFieldLayers(inFieldHost, hidFieldHost, inputRect, hiddenRect);

    // Bidirectional hover hit surfaces
    const inHoverHit = svgEl(
      'rect',
      {
        x: inputRect.ox,
        y: inputRect.yTop,
        width: inputRect.w,
        height: inputRect.h,
        fill: 'transparent',
        cursor: 'default',
        'pointer-events': 'none',
      },
      actTwoHost
    );
    const hidHoverHit = svgEl(
      'rect',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop,
        width: hiddenRect.w,
        height: hiddenRect.h,
        fill: 'transparent',
        cursor: 'default',
        'pointer-events': 'none',
      },
      actTwoHost
    );

    inHoverHit.addEventListener('pointermove', (e) => {
      if (!cue6Reached || isDraggingCut) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const uv = pxToUV(inputRect, pt.x, pt.y);
      hoverState = {
        u: clamp(uv.u, -1, 1),
        v: clamp(uv.v, -1, 1),
        source: 'input',
        collapsedH1: false,
        collapsedH2: false,
      };
      renderHoverOnly();
    });
    inHoverHit.addEventListener('pointerleave', () => {
      if (hoverState?.source === 'input') {
        hoverState = null;
        renderHoverOnly();
      }
    });

    hidHoverHit.addEventListener('pointermove', (e) => {
      if (!cue6Reached || isDraggingCut) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const target = pxToHidden(hiddenRect, latestEval.bounds, pt.x, pt.y);
      const inv = invertHiddenPoint(
        target.x,
        target.y,
        latestEval.h1,
        latestEval.h2,
        actFrom,
        actTo,
        animState.actT
      );
      const mappedPx = hiddenToPx(hiddenRect, latestEval.bounds, inv.a1, inv.a2);
      const pxDist = Math.hypot(mappedPx.x - pt.x, mappedPx.y - pt.y);
      hoverState =
        pxDist <= 28
          ? {
              u: inv.u,
              v: inv.v,
              source: 'hidden',
              collapsedH1: inv.collapsedH1,
              collapsedH2: inv.collapsedH2,
            }
          : null;
      renderHoverOnly();
    });
    hidHoverHit.addEventListener('pointerleave', () => {
      if (hoverState?.source === 'hidden') {
        hoverState = null;
        renderHoverOnly();
      }
    });

    // Directly draggable h₁ (cobalt) & h₂ (violet) cuts on Input Space
    const cutsLayer = svgEl('g', { class: 's32-cuts-layer' }, actTwoHost);
    const cutH1View = createDraggableCut({
      svg,
      parent: cutsLayer,
      rect: inputRect,
      label: 'h₁',
      color: colors.cobalt,
      softFill: COBALT_SOFT_FILL,
      getCut: () => cutH1,
      onChange: (next) => {
        resetTween?.kill();
        cutH1 = next;
        renderAll();
      },
      onDragState: (dragging) => {
        isDraggingCut = dragging;
        if (dragging && hoverState) {
          hoverState = null;
          renderHoverOnly();
        }
      },
    });

    const cutH2View = createDraggableCut({
      svg,
      parent: cutsLayer,
      rect: inputRect,
      label: 'h₂',
      color: VIOLET,
      softFill: VIOLET_SOFT_FILL,
      getCut: () => cutH2,
      onChange: (next) => {
        resetTween?.kill();
        cutH2 = next;
        renderAll();
      },
      onDragState: (dragging) => {
        isDraggingCut = dragging;
        if (dragging && hoverState) {
          hoverState = null;
          renderHoverOnly();
        }
      },
    });

    // Bottom-right Continue → & quiet Re-open ↺ aligned flush to Hidden Space right edge
    const bottomActionsG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, actTwoHost);

    const handleContinue = () => {
      if (!interactiveOpen) return;
      interactiveOpen = false;
      auroraCue.setInteractive(false, false);
      cutH1View.setInteractive(false, false);
      cutH2View.setInteractive(false, false);
      topBar.setResetVisible(false);
      topBar.setControlsLocked(true, false);
      gsap.to(topBar.dragCueG, { opacity: 0.35, duration: 0.24 });
      reopenBtn.setVisible(true);
      options.setCaption(CAPTION_CUE6_CLOSED);
    };

    const handleReopen = () => {
      if (interactiveOpen) return;
      interactiveOpen = true;
      auroraCue.setInteractive(true, false);
      cutH1View.setInteractive(true, false);
      cutH2View.setInteractive(true, false);
      topBar.setResetVisible(true);
      topBar.setControlsLocked(false, false);
      gsap.to(topBar.dragCueG, { opacity: 1, duration: 0.24 });
      reopenBtn.setVisible(false);
      options.setCaption(
        hasSwitchedActivation ? ACTIVATION_CAPTIONS[activation] : CAPTION_CUE6_OPEN
      );
    };

    const reopenBtn = createSvgPillButton(bottomActionsG, {
      x: 1484,
      y: 974,
      width: 126,
      height: 42,
      label: 'Re-open ↺',
      tone: 'outline',
      fontSize: 14,
      onClick: handleReopen,
    });
    reopenBtn.setVisible(false);

    createSvgPillButton(bottomActionsG, {
      x: 1624,
      y: 974,
      width: 140,
      height: 42,
      label: 'Continue →',
      tone: 'primary',
      fontSize: 14.5,
      onClick: handleContinue,
    });

    // ── Dual Planes Render Pipeline & 520ms Smooth Warp ─────────────────────
    const renderHoverOnly = () => {
      inputHover.update(latestEval, hoverState, actTo, animState.actT);
      hiddenHover.update(latestEval, hoverState);
    };

    const renderAll = () => {
      latestEval = evaluatePureSpace({
        cutH1,
        cutH2,
        actFrom,
        actTo,
        actT: animState.actT,
      });

      cutH1View.update(cutH1, latestEval.h1);
      cutH2View.update(cutH2, latestEval.h2);

      hiddenAxes.update(latestEval.bounds);
      const z0 = hiddenToPx(hiddenRect, latestEval.bounds, 0, 0);
      zeroXLine.setAttribute('x1', z0.x.toFixed(1));
      zeroXLine.setAttribute('y1', hiddenRect.yTop.toFixed(1));
      zeroXLine.setAttribute('x2', z0.x.toFixed(1));
      zeroXLine.setAttribute('y2', hiddenRect.oy.toFixed(1));
      zeroYLine.setAttribute('x1', hiddenRect.ox.toFixed(1));
      zeroYLine.setAttribute('y1', z0.y.toFixed(1));
      zeroYLine.setAttribute('x2', hiddenRect.xEnd.toFixed(1));
      zeroYLine.setAttribute('y2', z0.y.toFixed(1));

      fields.render(latestEval, actFrom, actTo, animState.actT);
      renderHoverOnly();
    };

    const switchActivation = (next: ActivationId) => {
      if (next === activation && animState.actT >= 1) return;
      actTween?.kill();
      actFrom = animState.actT < 0.5 ? actFrom : actTo;
      actTo = next;
      activation = next;
      hasSwitchedActivation = true;
      animState.actT = 0;

      topBar.setActivation(next);
      options.setCaption(ACTIVATION_CAPTIONS[next]);

      actTween = gsap.to(animState, {
        actT: 1,
        duration: 0.52,
        ease: 'power3.inOut',
        onUpdate: renderAll,
        onComplete: () => {
          actFrom = next;
          animState.actT = 1;
          renderAll();
        },
      });
    };

    const resetCuts = () => {
      resetTween?.kill();
      const target = createPureSpacePresetCuts();
      const startH1 = cloneCut(cutH1);
      const startH2 = cloneCut(cutH2);
      const proxy = { t: 0 };

      resetTween = gsap.to(proxy, {
        t: 1,
        duration: 0.34,
        ease: 'power3.out',
        onUpdate: () => {
          const p = proxy.t;
          cutH1 = {
            p1: {
              u: lerp(startH1.p1.u, target.h1.p1.u, p),
              v: lerp(startH1.p1.v, target.h1.p1.v, p),
            },
            p2: {
              u: lerp(startH1.p2.u, target.h1.p2.u, p),
              v: lerp(startH1.p2.v, target.h1.p2.v, p),
            },
            sideSign: target.h1.sideSign,
          };
          cutH2 = {
            p1: {
              u: lerp(startH2.p1.u, target.h2.p1.u, p),
              v: lerp(startH2.p1.v, target.h2.p1.v, p),
            },
            p2: {
              u: lerp(startH2.p2.u, target.h2.p2.u, p),
              v: lerp(startH2.p2.v, target.h2.p2.v, p),
            },
            sideSign: target.h2.sideSign,
          };
          renderAll();
        },
      });
    };

    // ── Helper: Reset Dual Planes State Cleanly to Linear + Dots ────────────
    const resetDualPlanes = () => {
      const fresh = createPureSpacePresetCuts();
      cutH1 = cloneCut(fresh.h1);
      cutH2 = cloneCut(fresh.h2);
      activation = 'linear';
      actFrom = 'linear';
      actTo = 'linear';
      animState.actT = 1;
      hasSwitchedActivation = false;
      viewMode = 'dots';
      interactiveOpen = false;
      cue6Reached = false;
      isDraggingCut = false;
      hoverState = null;

      auroraCue.setInteractive(false, true);
      cutH1View.setInteractive(false, true);
      cutH2View.setInteractive(false, true);
      topBar.setActivation('linear', true);
      topBar.setViewMode('dots', true);
      topBar.setControlsLocked(false, true);
      topBar.setResetVisible(true);
      reopenBtn.setVisible(false);

      inHoverHit.setAttribute('pointer-events', 'none');
      inHoverHit.setAttribute('cursor', 'default');
      hidHoverHit.setAttribute('pointer-events', 'none');
      hidHoverHit.setAttribute('cursor', 'default');

      gsap.set([actTwoHost, topBar.group, bottomActionsG], { opacity: 0 });
      actTwoHost.setAttribute('pointer-events', 'none');
      topBar.controlsG.setAttribute('pointer-events', 'none');
      bottomActionsG.setAttribute('pointer-events', 'none');
      gsap.set(topBar.dragCueG, { opacity: 1 });

      renderAll();
      fields.setMode('dots', true);
      fields.setBloomProgress(0);
      gsap.set([fields.dotsInMesh, fields.dotsHidMesh, fields.dotsCreasesG], { opacity: 0 });
    };

    // ── Cue 6 Seamless Dissolve & Dual Planes Bloom ─────────────────────────
    const runCue6Transition = () => {
      cue6Tl?.kill();
      neuron.stopEmptyPulse();

      // Hide Skip pill cleanly as Cue 6 begins
      skipHost.setAttribute('pointer-events', 'none');

      const tl = gsap.timeline();
      cue6Tl = tl;

      // 1) Dissolve Act I (neuron + 1D graph + whisper link + skip pill) gracefully out (0.55s)
      tl.call(() => options.setCaption(CAPTION_CUE6_OPEN), undefined, 0)
        .to([actOneHost, skipHost], { opacity: 0, duration: 0.55, ease: 'power2.inOut' }, 0)
        .call(
          () => {
            skipBtn.setVisible(false);
            actTwoHost.setAttribute('pointer-events', 'auto');
          },
          undefined,
          0.42
        );

      // 2) Bloom Dual Planes + 361 OKLab Dots lattice (starting in Linear)
      const bloomProxy = { p: 0 };
      tl.to(actTwoHost, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.44)
        .to(
          [fields.dotsInMesh, fields.dotsHidMesh],
          { opacity: 1, duration: 0.5, ease: 'power2.out' },
          0.56
        )
        .to(
          bloomProxy,
          {
            p: 1,
            duration: 0.96,
            ease: 'power1.inOut',
            onUpdate: () => fields.setBloomProgress(bloomProxy.p),
          },
          0.54
        )
        .to(fields.dotsCreasesG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 1.05)
        // 3) Activate locked Aurora Rim & unlock interactive controls
        .call(
          () => {
            cue6Reached = true;
            interactiveOpen = true;
            auroraCue.setInteractive(true, false);
            cutH1View.setInteractive(true, false);
            cutH2View.setInteractive(true, false);
            inHoverHit.setAttribute('pointer-events', 'all');
            inHoverHit.setAttribute('cursor', 'crosshair');
            hidHoverHit.setAttribute('pointer-events', 'all');
            hidHoverHit.setAttribute('cursor', 'crosshair');
            topBar.controlsG.setAttribute('pointer-events', 'auto');
            bottomActionsG.setAttribute('pointer-events', 'auto');
          },
          undefined,
          1.22
        )
        .to([topBar.group, bottomActionsG], { opacity: 1, duration: 0.44, ease: 'power2.out' }, 1.24);
    };

    const jumpToInteractive = () => {
      if (cue6Reached) return;
      seqTl?.kill();
      seqTl = null;
      runCue6Transition();
    };

    // ── Full 6-Cue Orchestrated Sequence (0.0s → 30.2s → Interactive) ───────
    const playSequence = () => {
      seqTl?.kill();
      cue6Tl?.kill();
      actTween?.kill();
      resetTween?.kill();

      resetDualPlanes();

      // Reset Act I cleanly
      gsap.set(actOneHost, { opacity: 1 });
      neuron.reset();
      graph1D.reset();
      gsap.set([linkG, linkPulse], { opacity: 0 });
      skipBtn.setVisible(true);
      skipHost.setAttribute('pointer-events', 'auto');
      gsap.set(skipHost, { opacity: 0 });

      const tl = gsap.timeline();
      seqTl = tl;

      // ── CUE 1 (0.0s → 4.8s): The Detour & Where φ(z) Plugs In ────────────
      tl.call(() => options.setCaption(CAPTION_CUE1), undefined, 0)
        .to(skipHost, { opacity: 0.92, duration: 0.42, ease: 'power2.out' }, 0.35);

      const enterPose = { s: 0.92 };
      tl.to(neuron.group, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.08)
        .to(
          enterPose,
          {
            s: 1,
            duration: 0.62,
            ease: 'power3.out',
            onUpdate: () => neuron.setPose(975, 525, enterPose.s),
          },
          0.08
        );

      // Gentle input + rim-docked bias pulse before opening the gap
      neuron.pulseInputsAndBias(tl, 0.85);

      // Open gap right after Σ and slide sleek empty φ(z) capsule onto outgoing wire
      const gapState = { p: 0 };
      tl.to(
        gapState,
        {
          p: 1,
          duration: 1.15,
          ease: 'power3.inOut',
          onUpdate: () => neuron.setGapProgress(gapState.p),
        },
        2.15
      ).call(() => neuron.startEmptyPulse(), undefined, 3.25);

      // ── CUE 2 (4.8s → 10.2s): What an Activation Function Is ─────────────
      tl.call(() => options.setCaption(CAPTION_CUE2), undefined, 4.8);

      const glidePose = { x: 975, scale: 1.0 };
      tl.to(
        glidePose,
        {
          x: 465,
          scale: 0.78,
          duration: 1.25,
          ease: 'power3.inOut',
          onUpdate: () => neuron.setPose(glidePose.x, 525, glidePose.scale),
        },
        4.85
      ).to(linkG, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 6.1);

      fireLinkPulse(tl, 6.18, colors.textMuted);
      graph1D.buildDrawAxes(tl, 6.42);

      // ── CUE 3 (10.2s → 15.6s): Linear (y = x) ────────────────────────────
      tl.call(
        () => {
          options.setCaption(CAPTION_CUE3);
          neuron.setCapsuleMode('linear');
        },
        undefined,
        10.2
      );
      fireLinkPulse(tl, 10.25, colors.textPrimary);
      graph1D.setTitle('Linear', 'y = x', colors.textPrimary, tl, 10.28);
      graph1D.buildShowLinear(tl, 10.45);
      graph1D.buildTracerGlide(tl, 11.75, 3.05, -2.05, 2.05, (z) => z, colors.textPrimary, false);

      // ── CUE 4 (15.6s → 22.8s): ReLU (max(0, x)) ──────────────────────────
      tl.call(
        () => {
          options.setCaption(CAPTION_CUE4);
          neuron.setCapsuleMode('relu');
        },
        undefined,
        15.6
      );
      fireLinkPulse(tl, 15.65, colors.cobalt);
      graph1D.setTitle('ReLU', 'max(0, x)', colors.cobalt, tl, 15.68);
      graph1D.buildMorphToReLU(tl, 15.72);
      graph1D.buildTracerGlide(
        tl,
        18.75,
        3.25,
        -2.1,
        2.1,
        (z) => (z > 0 ? z : 0),
        colors.cobalt,
        true
      );

      // ── CUE 5 (22.8s → 30.2s): tanh (Smooth S-Curve) ─────────────────────
      tl.call(
        () => {
          options.setCaption(CAPTION_CUE5);
          neuron.setCapsuleMode('tanh');
        },
        undefined,
        22.8
      );
      fireLinkPulse(tl, 22.85, VIOLET);
      graph1D.setTitle('tanh', 'tanh(x)', VIOLET, tl, 22.88);
      graph1D.buildShowTanh(tl, 22.92);
      graph1D.buildTracerGlide(
        tl,
        25.45,
        3.75,
        -2.25,
        2.25,
        (z) => Math.tanh(z),
        VIOLET,
        false
      );

      // ── CUE 6 (30.2s → interactive): Seamless Transition to Dual Planes ──
      tl.call(() => runCue6Transition(), undefined, 30.2);
    };

    playSequence();

    return {
      replay() {
        playSequence();
      },
      setVariant() {
        // Single focused orchestrated view
      },
      destroy() {
        seqTl?.kill();
        cue6Tl?.kill();
        actTween?.kill();
        resetTween?.kill();
        neuron.destroy();
        fields.destroy();
        auroraCue.destroy();
        svg.remove();
      },
    };
  },
};
