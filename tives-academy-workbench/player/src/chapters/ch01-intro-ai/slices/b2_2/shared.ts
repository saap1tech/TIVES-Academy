import gsap from 'gsap';
import llmCaptures from '../../../../../../content/ch01-intro-ai/data/llm-captures.json';
import { svgEl, svgText } from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';

const { colors, fonts } = THEME;

// ── Real OpenRouter Capture Types & Data ─────────────────────────────────────

export interface TopCandidate {
  token: string;
  prob: number;
}

export interface CaptureStep {
  token: string;
  prob: number;
  top: TopCandidate[];
}

export interface TierCapture {
  tier: 'small' | 'medium' | 'large';
  label: string;
  model: string;
  provider: string;
  finishReason: string;
  tok0Aligned: boolean;
  missingPrefixFromLogprobs: string;
  text: string;
  steps: CaptureStep[];
}

export interface Beat22Capture {
  promptId: string;
  prompt: string;
  tiers: TierCapture[];
}

export const BEAT22_DATA = llmCaptures.beat22_scaling_autocomplete as Beat22Capture;

export function getTierCapture(tier: 'small' | 'medium' | 'large'): TierCapture {
  const found = BEAT22_DATA.tiers.find((t) => t.tier === tier);
  if (!found) {
    throw new Error(`Missing tier "${tier}" in llm-captures.json`);
  }
  return found;
}

export function formatProbPct(prob: number): string {
  const pct = prob * 100;
  if (pct >= 99.5) return '100%';
  if (pct < 0.5 && pct > 0) return '<1%';
  return `${Math.round(pct)}%`;
}

export function formatDisplayToken(tok: string): string {
  const trimmed = tok.trim();
  if (!trimmed) return '␣';
  return trimmed;
}

// ── SVG Text Measurement & Word-Aware Token Layout ───────────────────────────

function estimateTextWidth(str: string, fontSize: number, isMono = false): number {
  if (isMono) return str.length * fontSize * 0.6;
  let w = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === ' ') w += 0.28;
    else if ('ilI1|.,;:\'!'.includes(ch)) w += 0.27;
    else if ('fjrt()-'.includes(ch)) w += 0.36;
    else if ('mwMW@%'.includes(ch)) w += 0.82;
    else if (ch >= 'A' && ch <= 'Z') w += 0.64;
    else w += 0.53;
  }
  return w * fontSize;
}

export function createTextMeasurer(
  svg: SVGSVGElement,
  fontFamily: string,
  fontSize: number,
  fontWeight: number | string = 400,
  isMono = false
): { measure(str: string): number; dispose(): void } {
  const probe = svgEl(
    'text',
    {
      x: -9999,
      y: -9999,
      opacity: 0,
      'pointer-events': 'none',
      'font-family': fontFamily,
      'font-size': fontSize,
      'font-weight': fontWeight,
      'xml:space': 'preserve',
    },
    svg
  );

  return {
    measure(str: string): number {
      if (!str) return 0;
      probe.textContent = str;
      try {
        const len = probe.getComputedTextLength();
        if (Number.isFinite(len) && len > 0) {
          return len;
        }
      } catch {
        // Fallback when detached
      }
      return estimateTextWidth(str, fontSize, isMono);
    },
    dispose() {
      probe.remove();
    },
  };
}

export interface LaidOutToken {
  index: number;
  raw: string;
  display: string;
  x: number;
  y: number;
  width: number;
  lineIndex: number;
}

export interface TokenLayoutResult {
  tokens: LaidOutToken[];
  endX: number;
  endY: number;
  lineCount: number;
}

/**
 * Lays out a sequence of LLM tokens across wrapped lines while keeping subword
 * continuations and punctuation attached to the preceding word.
 */
export function layoutTokens(opts: {
  svg: SVGSVGElement;
  tokens: string[];
  startX: number;
  startY: number;
  maxWidth: number;
  lineHeight: number;
  fontFamily: string;
  fontSize: number;
  fontWeight?: number | string;
  initialOffsetX?: number;
  spaceBeforeFirst?: boolean;
}): TokenLayoutResult {
  const {
    svg,
    tokens,
    startX,
    startY,
    maxWidth,
    lineHeight,
    fontFamily,
    fontSize,
    fontWeight = 500,
    initialOffsetX = 0,
    spaceBeforeFirst = false,
  } = opts;

  const measurer = createTextMeasurer(svg, fontFamily, fontSize, fontWeight);
  const spaceW = measurer.measure(' ');

  // Group into word-atoms so punctuation (",", ".") and subwords ("ing", "iver", "panse")
  // never wrap onto the beginning of a new line on their own.
  interface Atom {
    indices: number[];
    startsWithSpace: boolean;
  }

  const atoms: Atom[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const raw = tokens[i];
    const hasLeadingSpace = raw.startsWith(' ') || (i === 0 && spaceBeforeFirst);
    const isContinuation = i > 0 && !raw.startsWith(' ');
    if (isContinuation && atoms.length > 0) {
      atoms[atoms.length - 1].indices.push(i);
    } else {
      atoms.push({ indices: [i], startsWithSpace: hasLeadingSpace });
    }
  }

  const placed: LaidOutToken[] = new Array(tokens.length);
  let curX = initialOffsetX;
  let lineIdx = 0;

  for (const atom of atoms) {
    const atomPieces = atom.indices.map((idx, piecePos) => {
      const raw = tokens[idx];
      const textNoLead = piecePos === 0 ? raw.replace(/^ +/, '') : raw;
      const w = measurer.measure(textNoLead);
      return { idx, raw, textNoLead, w };
    });

    const atomTotalW = atomPieces.reduce((sum, p) => sum + p.w, 0);
    const leadSpace = curX > 0 && atom.startsWithSpace ? spaceW : 0;

    if (curX > 0 && curX + leadSpace + atomTotalW > maxWidth) {
      lineIdx++;
      curX = 0;
    } else if (leadSpace > 0) {
      curX += leadSpace;
    }

    for (const p of atomPieces) {
      placed[p.idx] = {
        index: p.idx,
        raw: p.raw,
        display: p.textNoLead,
        x: startX + curX,
        y: startY + lineIdx * lineHeight,
        width: p.w,
        lineIndex: lineIdx,
      };
      curX += p.w;
    }
  }

  measurer.dispose();

  return {
    tokens: placed,
    endX: startX + curX,
    endY: startY + lineIdx * lineHeight,
    lineCount: lineIdx + 1,
  };
}

// ── Wrapped Prompt Renderer with Optional Phrase Highlight ───────────────────

export interface PromptRenderResult {
  group: SVGGElement;
  endX: number;
  endY: number;
  lineCount: number;
  highlightBox: { x: number; y: number; width: number; height: number } | null;
}

export function renderWrappedPrompt(opts: {
  svg: SVGSVGElement;
  parent: Element;
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  lineHeight: number;
  fontSize: number;
  color?: string;
  highlightPhrase?: string;
  highlightColor?: string;
  highlightSoft?: string;
}): PromptRenderResult {
  const {
    svg,
    parent,
    text,
    x,
    y,
    maxWidth,
    lineHeight,
    fontSize,
    color = colors.textMuted,
    highlightPhrase,
    highlightColor = colors.teal,
    highlightSoft = colors.tealSoft,
  } = opts;

  const group = svgEl('g', {}, parent);
  const measurer = createTextMeasurer(svg, fonts.ui, fontSize, 400);
  const spaceW = measurer.measure(' ');
  const words = text.split(' ');

  let hlStartWord = -1;
  let hlEndWord = -1;
  if (highlightPhrase) {
    const phraseWords = highlightPhrase.split(' ');
    for (let i = 0; i <= words.length - phraseWords.length; i++) {
      let match = true;
      for (let j = 0; j < phraseWords.length; j++) {
        if (words[i + j].replace(/[.,!?]/g, '') !== phraseWords[j].replace(/[.,!?]/g, '')) {
          match = false;
          break;
        }
      }
      if (match) {
        hlStartWord = i;
        hlEndWord = i + phraseWords.length - 1;
        break;
      }
    }
  }

  let curX = 0;
  let lineIdx = 0;
  let hlMinX = Infinity;
  let hlMaxX = -Infinity;
  let hlY = 0;

  interface PlacedWord {
    word: string;
    wx: number;
    wy: number;
    w: number;
    isHl: boolean;
  }
  const placed: PlacedWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const w = measurer.measure(word);
    const needSpace = curX > 0 ? spaceW : 0;
    if (curX > 0 && curX + needSpace + w > maxWidth) {
      lineIdx++;
      curX = 0;
    } else if (needSpace > 0) {
      curX += needSpace;
    }
    const wx = x + curX;
    const wy = y + lineIdx * lineHeight;
    const isHl = i >= hlStartWord && i <= hlEndWord;
    if (isHl) {
      hlMinX = Math.min(hlMinX, wx);
      hlMaxX = Math.max(hlMaxX, wx + w);
      hlY = wy;
    }
    placed.push({ word, wx, wy, w, isHl });
    curX += w;
  }

  let highlightBox: { x: number; y: number; width: number; height: number } | null = null;
  if (hlStartWord >= 0 && hlMinX < Infinity) {
    const padX = 7;
    const boxY = hlY - fontSize * 0.88;
    const boxH = fontSize * 1.18;
    highlightBox = {
      x: hlMinX - padX,
      y: boxY,
      width: hlMaxX - hlMinX + padX * 2,
      height: boxH,
    };
    svgEl(
      'rect',
      {
        x: highlightBox.x.toFixed(1),
        y: highlightBox.y.toFixed(1),
        width: highlightBox.width.toFixed(1),
        height: highlightBox.height.toFixed(1),
        rx: 6,
        fill: highlightSoft,
      },
      group
    );
    svgEl(
      'line',
      {
        x1: (hlMinX - 2).toFixed(1),
        y1: (hlY + 5).toFixed(1),
        x2: (hlMaxX + 2).toFixed(1),
        y2: (hlY + 5).toFixed(1),
        stroke: highlightColor,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        opacity: 0.72,
      },
      group
    );
  }

  for (const pw of placed) {
    svgText(
      pw.word,
      {
        x: pw.wx.toFixed(1),
        y: pw.wy.toFixed(1),
        fill: pw.isHl ? colors.textPrimary : color,
        'font-family': fonts.ui,
        'font-size': fontSize,
        'font-weight': pw.isHl ? 600 : 400,
      },
      group
    );
  }

  measurer.dispose();

  return {
    group,
    endX: x + curX,
    endY: y + lineIdx * lineHeight,
    lineCount: lineIdx + 1,
    highlightBox,
  };
}

// ── Reusable Ranked Next-Token Probability Card ──────────────────────────────

export interface ProbPanelHandle {
  outer: SVGGElement;
  inner: SVGGElement;
  setStep(
    candidates: TopCandidate[],
    accent: string,
    accentSoft: string,
    opts?: { animateBars?: boolean; pickedIndex?: number }
  ): void;
  highlightPick(accent: string, accentSoft: string): void;
  clear(): void;
}

export function createProbPanel(opts: {
  parent: Element;
  width: number;
  rowCount?: number;
  rowHeight?: number;
  headerLabel: string;
  compact?: boolean;
  shadowFilterId?: string;
}): ProbPanelHandle {
  const {
    parent,
    width,
    rowCount = 5,
    rowHeight = 40,
    headerLabel,
    compact = false,
    shadowFilterId,
  } = opts;

  const padX = compact ? 16 : 20;
  const headerH = compact ? 36 : 42;
  const totalH = headerH + rowCount * rowHeight + (compact ? 12 : 16);

  const outer = svgEl('g', {}, parent);
  const inner = svgEl('g', {}, outer);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width,
      height: totalH,
      rx: compact ? 12 : 14,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.4,
      filter: shadowFilterId ? `url(#${shadowFilterId})` : undefined,
    },
    inner
  );

  // Header label
  svgText(
    headerLabel.toUpperCase(),
    {
      x: padX,
      y: compact ? 23 : 27,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': compact ? 10.5 : 11.5,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    inner
  );

  svgEl(
    'line',
    {
      x1: padX,
      y1: headerH - 2,
      x2: width - padX,
      y2: headerH - 2,
      stroke: colors.border,
      'stroke-width': 1,
    },
    inner
  );

  const barMaxW = width - padX * 2 - (compact ? 155 : 185);
  const barX = padX + (compact ? 105 : 126);

  interface RowEls {
    bg: SVGRectElement;
    rank: SVGTextElement;
    tok: SVGTextElement;
    barTrack: SVGRectElement;
    barFill: SVGRectElement;
    pct: SVGTextElement;
  }

  const rows: RowEls[] = [];
  for (let i = 0; i < rowCount; i++) {
    const ry = headerH + 6 + i * rowHeight;
    const midY = ry + rowHeight / 2;

    const bg = svgEl(
      'rect',
      {
        x: padX - 6,
        y: ry + 2,
        width: width - padX * 2 + 12,
        height: rowHeight - 4,
        rx: 8,
        fill: 'transparent',
      },
      inner
    );

    const rank = svgText(
      `${i + 1}`,
      {
        x: padX + 2,
        y: midY + 4,
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': compact ? 11 : 12,
        'font-weight': 600,
      },
      inner
    );

    const tok = svgText(
      '',
      {
        x: padX + (compact ? 18 : 22),
        y: midY + 5,
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': compact ? 13.5 : 15,
        'font-weight': i === 0 ? 700 : 500,
      },
      inner
    );

    const barTrack = svgEl(
      'rect',
      {
        x: barX,
        y: midY - (compact ? 4 : 4.5),
        width: Math.max(40, barMaxW),
        height: compact ? 8 : 9,
        rx: 4.5,
        fill: colors.surface,
      },
      inner
    );

    const barFill = svgEl(
      'rect',
      {
        x: barX,
        y: midY - (compact ? 4 : 4.5),
        width: 0,
        height: compact ? 8 : 9,
        rx: 4.5,
        fill: colors.cobalt,
      },
      inner
    );

    const pct = svgText(
      '',
      {
        x: width - padX,
        y: midY + 5,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': compact ? 12 : 13.5,
        'font-weight': i === 0 ? 700 : 500,
        style: 'font-variant-numeric: tabular-nums;',
      },
      inner
    );

    rows.push({ bg, rank, tok, barTrack, barFill, pct });
  }

  return {
    outer,
    inner,
    setStep(candidates, accent, accentSoft, stepOpts) {
      const animateBars = stepOpts?.animateBars ?? false;
      const pickedIdx = stepOpts?.pickedIndex ?? -1;
      const trackW = Math.max(40, barMaxW);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const cand = candidates[i];
        if (!cand) {
          r.tok.textContent = '';
          r.pct.textContent = '';
          r.barFill.setAttribute('width', '0');
          r.bg.setAttribute('fill', 'transparent');
          continue;
        }
        const label = formatDisplayToken(cand.token);
        r.tok.textContent = label.length > 12 ? `${label.slice(0, 11)}…` : label;
        r.pct.textContent = formatProbPct(cand.prob);

        const targetW = Math.max(cand.prob > 0.004 ? 3 : 0, cand.prob * trackW);
        const isPicked = i === pickedIdx;
        const isTop = i === 0;

        r.bg.setAttribute('fill', isPicked ? accentSoft : 'transparent');
        r.rank.setAttribute('fill', isPicked ? accent : colors.textSubtle);
        r.tok.setAttribute('fill', isPicked ? accent : isTop ? colors.textPrimary : colors.textMuted);
        r.tok.setAttribute('font-weight', isPicked || isTop ? '700' : '500');
        r.pct.setAttribute('fill', isPicked ? accent : isTop ? colors.textPrimary : colors.textSubtle);
        r.barFill.setAttribute('fill', isTop ? accent : '#D4D4DC');

        if (animateBars) {
          gsap.fromTo(
            r.barFill,
            { attr: { width: 0 } },
            { attr: { width: targetW }, duration: 0.22, ease: 'power2.out', overwrite: 'auto' }
          );
        } else {
          r.barFill.setAttribute('width', targetW.toFixed(1));
        }
      }
    },
    highlightPick(accent, accentSoft) {
      const r = rows[0];
      if (!r) return;
      r.bg.setAttribute('fill', accentSoft);
      r.rank.setAttribute('fill', accent);
      r.tok.setAttribute('fill', accent);
      r.pct.setAttribute('fill', accent);
    },
    clear() {
      for (const r of rows) {
        r.tok.textContent = '';
        r.pct.textContent = '';
        r.barFill.setAttribute('width', '0');
        r.bg.setAttribute('fill', 'transparent');
      }
    },
  };
}

// ── Reusable Blinking Cursor ─────────────────────────────────────────────────

export function createCursor(parent: Element, height: number, accent: string): {
  group: SVGGElement;
  bar: SVGRectElement;
} {
  const group = svgEl('g', {}, parent);
  const bar = svgEl(
    'rect',
    {
      x: 0,
      y: -height * 0.82,
      width: 3.4,
      height,
      rx: 1.7,
      fill: accent,
    },
    group
  );
  return { group, bar };
}

// ── Reusable Scale Meter (3B -> 9B -> 70B) ───────────────────────────────────

export interface ScaleMeterHandle {
  outer: SVGGElement;
  setActive(
    tier: 'small' | 'medium' | 'large',
    animate?: boolean,
    trackAnim?: (anim: gsap.core.Animation) => gsap.core.Animation
  ): void;
}

export function createScaleMeter(opts: {
  parent: Element;
  x: number;
  y: number;
  labels: { small: string; medium: string; large: string };
}): ScaleMeterHandle {
  const { parent, x, y, labels } = opts;
  const outer = svgEl('g', { transform: `translate(${x}, ${y})` }, parent);

  const stops: Array<{
    tier: 'small' | 'medium' | 'large';
    cx: number;
    label: string;
    color: string;
  }> = [
    { tier: 'small', cx: 0, label: labels.small, color: colors.rose },
    { tier: 'medium', cx: 210, label: labels.medium, color: colors.orange },
    { tier: 'large', cx: 420, label: labels.large, color: colors.teal },
  ];

  // Track line
  svgEl(
    'line',
    {
      x1: 0,
      y1: 0,
      x2: 420,
      y2: 0,
      stroke: colors.borderStrong,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    outer
  );

  const activeLine = svgEl(
    'line',
    {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 0,
      stroke: colors.rose,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    outer
  );

  const dots: Record<'small' | 'medium' | 'large', SVGCircleElement> = {} as Record<
    'small' | 'medium' | 'large',
    SVGCircleElement
  >;
  const texts: Record<'small' | 'medium' | 'large', SVGTextElement> = {} as Record<
    'small' | 'medium' | 'large',
    SVGTextElement
  >;

  for (const s of stops) {
    dots[s.tier] = svgEl(
      'circle',
      {
        cx: s.cx,
        cy: 0,
        r: 6.5,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 2.5,
      },
      outer
    );
    texts[s.tier] = svgText(
      s.label,
      {
        x: s.cx,
        y: 26,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 600,
      },
      outer
    );
  }

  const indicator = svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: colors.rose }, outer);
  const indicatorCore = svgEl('circle', { cx: 0, cy: 0, r: 3.5, fill: '#FFFFFF' }, outer);

  return {
    outer,
    setActive(tier, animate = true, trackAnim) {
      const stop = stops.find((s) => s.tier === tier) ?? stops[0];
      const idx = stops.indexOf(stop);
      for (let i = 0; i < stops.length; i++) {
        const st = stops[i];
        const passed = i <= idx;
        dots[st.tier].setAttribute('stroke', passed ? st.color : colors.borderStrong);
        texts[st.tier].setAttribute('fill', st.tier === tier ? st.color : colors.textSubtle);
        texts[st.tier].setAttribute('font-weight', st.tier === tier ? '700' : '500');
      }
      if (animate) {
        const tl = gsap.timeline();
        tl.to(
          activeLine,
          {
            attr: { x2: stop.cx, stroke: stop.color },
            duration: 0.45,
            ease: 'power2.inOut',
          },
          0
        )
          .to(
            [indicator, indicatorCore],
            {
              attr: { cx: stop.cx },
              duration: 0.45,
              ease: 'power2.inOut',
            },
            0
          )
          .to(indicator, { attr: { fill: stop.color }, duration: 0.35 }, 0);
        trackAnim?.(tl);
      } else {
        activeLine.setAttribute('x2', String(stop.cx));
        activeLine.setAttribute('stroke', stop.color);
        indicator.setAttribute('cx', String(stop.cx));
        indicator.setAttribute('fill', stop.color);
        indicatorCore.setAttribute('cx', String(stop.cx));
      }
    },
  };
}

// ── Reusable Neural-Web Density Glyph (Small / Medium / Large Scale) ────────

export interface NeuralWebGlyphHandle {
  outer: SVGGElement;
  inner: SVGGElement;
  nodes: SVGCircleElement[];
  edges: SVGLineElement[];
}

export function createNeuralWebGlyph(opts: {
  parent: Element;
  x: number;
  y: number;
  width: number;
  height: number;
  tier: 'small' | 'medium' | 'large';
  accent: string;
  accentSoft: string;
}): NeuralWebGlyphHandle {
  const { parent, x, y, width, height, tier, accent, accentSoft } = opts;

  const layers =
    tier === 'small' ? [2, 3, 2] : tier === 'medium' ? [3, 4, 4, 3] : [4, 6, 6, 6, 4];
  const nodeR = tier === 'small' ? 3.2 : tier === 'medium' ? 2.8 : 2.3;
  const edgeOpacity = tier === 'small' ? 0.3 : tier === 'medium' ? 0.28 : 0.22;
  const edgeWidth = tier === 'small' ? 1.0 : tier === 'medium' ? 0.85 : 0.65;

  const outer = svgEl('g', { transform: `translate(${x}, ${y})` }, parent);
  const inner = svgEl('g', {}, outer);

  // Subtle rounded backing frame
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width,
      height,
      rx: 8,
      fill: accentSoft,
      stroke: colors.border,
      'stroke-width': 1,
    },
    inner
  );

  const padX = 11;
  const padY = 8;
  const usableW = Math.max(10, width - padX * 2);
  const usableH = Math.max(10, height - padY * 2);

  const coords: Array<Array<{ cx: number; cy: number }>> = [];
  for (let l = 0; l < layers.length; l++) {
    const count = layers[l];
    const lx = padX + (layers.length === 1 ? usableW / 2 : (l / (layers.length - 1)) * usableW);
    const col: Array<{ cx: number; cy: number }> = [];
    for (let n = 0; n < count; n++) {
      const ly =
        padY + (count === 1 ? usableH / 2 : (n / (count - 1)) * usableH);
      col.push({ cx: lx, cy: ly });
    }
    coords.push(col);
  }

  const edges: SVGLineElement[] = [];
  for (let l = 0; l < coords.length - 1; l++) {
    const fromLayer = coords[l];
    const toLayer = coords[l + 1];
    for (const a of fromLayer) {
      for (const b of toLayer) {
        const line = svgEl(
          'line',
          {
            x1: a.cx.toFixed(1),
            y1: a.cy.toFixed(1),
            x2: b.cx.toFixed(1),
            y2: b.cy.toFixed(1),
            stroke: accent,
            'stroke-width': edgeWidth,
            opacity: edgeOpacity,
          },
          inner
        );
        edges.push(line);
      }
    }
  }

  const nodes: SVGCircleElement[] = [];
  for (const col of coords) {
    for (const pt of col) {
      const c = svgEl(
        'circle',
        {
          cx: pt.cx.toFixed(1),
          cy: pt.cy.toFixed(1),
          r: nodeR,
          fill: '#FFFFFF',
          stroke: accent,
          'stroke-width': 1.5,
        },
        inner
      );
      nodes.push(c);
    }
  }

  return { outer, inner, nodes, edges };
}

// ── Reusable Next-Token Engine Loop Icon (Identical Core Across Scales) ─────

export interface EngineLoopIconHandle {
  outer: SVGGElement;
  inner: SVGGElement;
  bgCircle: SVGCircleElement;
  pulseRing: SVGCircleElement;
  loopArc: SVGPathElement;
  arrowHead: SVGPathElement;
  bars: SVGRectElement[];
  setHighlight(active: boolean, accent: string, accentSoft: string): void;
}

export function createEngineLoopIcon(opts: {
  parent: Element;
  x: number;
  y: number;
  radius?: number;
  accent?: string;
}): EngineLoopIconHandle {
  const { parent, x, y, radius = 17, accent = colors.textSubtle } = opts;

  const outer = svgEl('g', { transform: `translate(${x}, ${y})` }, parent);
  const inner = svgEl('g', {}, outer);

  const pulseRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: radius + 4,
      fill: 'none',
      stroke: accent,
      'stroke-width': 2,
      opacity: 0,
    },
    inner
  );

  const bgCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: radius,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    inner
  );

  // Circular autoregressive feedback arc (~275 deg around perimeter)
  const ar = radius - 4.2;
  const startAng = (-50 * Math.PI) / 180;
  const endAng = (215 * Math.PI) / 180;
  const sx = Math.cos(startAng) * ar;
  const sy = Math.sin(startAng) * ar;
  const ex = Math.cos(endAng) * ar;
  const ey = Math.sin(endAng) * ar;

  const loopArc = svgEl(
    'path',
    {
      d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${ar.toFixed(1)} ${ar.toFixed(1)} 0 1 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      fill: 'none',
      stroke: accent,
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
    },
    inner
  );

  // Crisp small arrowhead at the start of the arc (clockwise pointing)
  const arrowHead = svgEl(
    'path',
    {
      d: `M ${(sx - 1.5).toFixed(1)} ${(sy - 3.6).toFixed(1)} L ${(sx + 2.8).toFixed(1)} ${(sy + 0.4).toFixed(1)} L ${(sx - 2.6).toFixed(1)} ${(sy + 2.2).toFixed(1)}`,
      fill: 'none',
      stroke: accent,
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    inner
  );

  // 3 tiny ranked probability bars at the center of the icon
  const barWidths = [radius * 0.68, radius * 0.42, radius * 0.24];
  const barH = Math.max(2.1, radius * 0.14);
  const barGap = barH + 1.8;
  const startY = -barGap;
  const barX = -radius * 0.34;
  const bars: SVGRectElement[] = [];

  for (let i = 0; i < 3; i++) {
    const b = svgEl(
      'rect',
      {
        x: barX.toFixed(1),
        y: (startY + i * barGap - barH / 2).toFixed(1),
        width: barWidths[i].toFixed(1),
        height: barH.toFixed(1),
        rx: (barH / 2).toFixed(1),
        fill: i === 0 ? accent : colors.borderStrong,
      },
      inner
    );
    bars.push(b);
  }

  return {
    outer,
    inner,
    bgCircle,
    pulseRing,
    loopArc,
    arrowHead,
    bars,
    setHighlight(active, nextAccent, nextSoft) {
      bgCircle.setAttribute('fill', active ? nextSoft : '#FFFFFF');
      bgCircle.setAttribute('stroke', active ? nextAccent : colors.borderStrong);
      loopArc.setAttribute('stroke', active ? nextAccent : colors.textSubtle);
      arrowHead.setAttribute('stroke', active ? nextAccent : colors.textSubtle);
      pulseRing.setAttribute('stroke', nextAccent);
      bars[0].setAttribute('fill', active ? nextAccent : colors.textSubtle);
      bars[1].setAttribute('fill', active ? nextAccent : colors.borderStrong);
      bars[1].setAttribute('opacity', active ? '0.62' : '1');
      bars[2].setAttribute('fill', active ? nextAccent : colors.borderStrong);
      bars[2].setAttribute('opacity', active ? '0.35' : '1');
    },
  };
}
