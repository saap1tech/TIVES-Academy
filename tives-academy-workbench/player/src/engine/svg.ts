import gsap from 'gsap';
import { THEME } from './theme';

const SVG_NS = 'http://www.w3.org/2000/svg';
const { colors, fonts } = THEME;

export interface Point2D {
  x: number;
  y: number;
}

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | undefined> = {},
  parent?: Element
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) {
      el.setAttribute(key, String(value));
    }
  }
  if (parent) {
    parent.appendChild(el);
  }
  return el;
}

export function svgText(
  content: string,
  attrs: Record<string, string | number | undefined> = {},
  parent?: Element
): SVGTextElement {
  const el = svgEl('text', attrs, parent);
  el.textContent = content;
  return el;
}

export function prepStrokeDraw(path: SVGGeometryElement): number {
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len}`;
  path.style.strokeDashoffset = `${len}`;
  return len;
}

export function cubicBezierPoint(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number
): Point2D {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function roundParam(val: number): number {
  const r = Math.round(val * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function formatSigned(val: number, decimals = 2): string {
  const rounded = Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
  const absStr = Math.abs(rounded).toFixed(decimals);
  if (rounded < 0) return `−${absStr}`;
  return `+${absStr}`;
}

export function setTransform(el: Element, x: number, y: number, scale = 1): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

export function setTransformRot(
  el: Element,
  x: number,
  y: number,
  deg: number,
  scale = 1
): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${deg.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

export function setCameraTransform(
  el: Element,
  cx: number,
  cy: number,
  scale: number
): void {
  el.setAttribute(
    'transform',
    `translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-960, -540)`
  );
}

export function clientToSvg(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): Point2D | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const local = pt.matrixTransform(ctm.inverse());
  return { x: local.x, y: local.y };
}

export function createSoftShadowDef(defs: SVGDefsElement, id: string): void {
  const filter = svgEl(
    'filter',
    { id, x: '-30%', y: '-30%', width: '160%', height: '160%' },
    defs
  );
  svgEl(
    'feDropShadow',
    {
      dx: 0,
      dy: 6,
      stdDeviation: 10,
      'flood-color': '#111114',
      'flood-opacity': 0.06,
    },
    filter
  );
}

// ── Reusable Tactile SVG Slider ──────────────────────────────────────────────

export interface SvgSliderHandle {
  group: SVGGElement;
  setValue(val: number): void;
  setDisabled(disabled: boolean): void;
}

export function createSvgSlider(opts: {
  svg: SVGSVGElement;
  parent: Element;
  x: number;
  y: number;
  width: number;
  min: number;
  max: number;
  step?: number;
  accent: string;
  softFill: string;
  symbol: string;
  compact?: boolean;
  onChange: (value: number) => void;
}): SvgSliderHandle {
  const { svg, parent, x, y, width, min, max, accent, softFill, symbol, compact } = opts;
  const step = opts.step ?? 0.01;
  const trackY = compact ? 18 : 22;
  const trackH = compact ? 5.5 : 6.5;
  const thumbR = compact ? 9.5 : 10.5;

  const group = svgEl('g', { class: 'ta-slider', transform: `translate(${x}, ${y})` }, parent);

  svgText(
    symbol,
    {
      x: 0,
      y: 0,
      fill: accent,
      'font-family': fonts.mono,
      'font-size': compact ? 14.5 : 16,
      'font-weight': 700,
    },
    group
  );

  const valText = svgText(
    '+0.00',
    {
      x: width,
      y: 0,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': compact ? 14.5 : 16,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    group
  );

  svgEl(
    'rect',
    {
      x: 0,
      y: trackY - trackH / 2,
      width,
      height: trackH,
      rx: trackH / 2,
      fill: '#EAEAEF',
    },
    group
  );

  const zeroFrac = clamp((0 - min) / (max - min), 0, 1);
  const zeroX = zeroFrac * width;
  svgEl(
    'line',
    {
      x1: zeroX.toFixed(1),
      y1: (trackY - trackH / 2 - 4).toFixed(1),
      x2: zeroX.toFixed(1),
      y2: (trackY + trackH / 2 + 4).toFixed(1),
      stroke: '#C8C8D4',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
    },
    group
  );

  const fillBar = svgEl(
    'rect',
    {
      x: zeroX.toFixed(1),
      y: trackY - trackH / 2,
      width: 0,
      height: trackH,
      rx: trackH / 2,
      fill: accent,
      opacity: 0.85,
    },
    group
  );

  const thumbGroup = svgEl('g', { transform: `translate(${zeroX.toFixed(1)}, ${trackY})` }, group);
  const thumbHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: thumbR + 6, fill: softFill, opacity: 0 },
    thumbGroup
  );
  const thumbCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: thumbR,
      fill: '#FFFFFF',
      stroke: accent,
      'stroke-width': 2.6,
    },
    thumbGroup
  );
  const thumbCore = svgEl('circle', { cx: 0, cy: 0, r: 2.6, fill: accent }, thumbGroup);

  const hitRect = svgEl(
    'rect',
    {
      x: -12,
      y: trackY - 22,
      width: width + 24,
      height: 44,
      fill: 'transparent',
      cursor: 'pointer',
      tabindex: '0',
      role: 'slider',
      'aria-label': symbol,
      'aria-valuemin': String(min),
      'aria-valuemax': String(max),
      'aria-valuenow': '0',
    },
    group
  );

  let currentVal = 0;
  let disabled = false;
  let dragging = false;

  const renderVal = (val: number) => {
    currentVal = clamp(val, min, max);
    const frac = (currentVal - min) / (max - min);
    const tx = frac * width;
    thumbGroup.setAttribute('transform', `translate(${tx.toFixed(2)}, ${trackY})`);

    const barX = Math.min(zeroX, tx);
    const barW = Math.abs(tx - zeroX);
    fillBar.setAttribute('x', barX.toFixed(2));
    fillBar.setAttribute('width', barW.toFixed(2));
    fillBar.setAttribute('opacity', currentVal < 0 ? '0.62' : '0.88');
    thumbCircle.setAttribute('fill', currentVal < 0 ? softFill : '#FFFFFF');
    thumbCore.setAttribute('fill', accent);

    valText.textContent = formatSigned(currentVal, 2);
    valText.setAttribute(
      'fill',
      Math.abs(currentVal) < 0.015 ? colors.textSubtle : colors.textPrimary
    );
    hitRect.setAttribute('aria-valuenow', currentVal.toFixed(2));
  };

  const updateFromClientX = (clientX: number, clientY: number) => {
    const gCtm = group.getScreenCTM();
    let localX: number;
    if (gCtm) {
      const sp = svg.createSVGPoint();
      sp.x = clientX;
      sp.y = clientY;
      localX = sp.matrixTransform(gCtm.inverse()).x;
    } else {
      const pt = clientToSvg(svg, clientX, clientY);
      if (!pt) return;
      localX = pt.x - x;
    }
    const frac = clamp(localX / width, 0, 1);
    const raw = min + frac * (max - min);
    const snapped = Math.round(raw / step) * step;
    const next = roundParam(clamp(snapped, min, max));
    if (Math.abs(next - currentVal) > 1e-6) {
      renderVal(next);
      opts.onChange(next);
    }
  };

  hitRect.addEventListener('pointerenter', () => {
    if (!disabled) gsap.to(thumbHalo, { opacity: 1, duration: 0.16, overwrite: 'auto' });
  });
  hitRect.addEventListener('pointerleave', () => {
    if (!dragging) gsap.to(thumbHalo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
  });
  hitRect.addEventListener('pointerdown', (e) => {
    if (disabled) return;
    e.preventDefault();
    dragging = true;
    hitRect.setPointerCapture(e.pointerId);
    hitRect.setAttribute('cursor', 'grabbing');
    gsap.to(thumbHalo, {
      opacity: 1,
      attr: { r: thumbR + 8 },
      duration: 0.14,
      overwrite: 'auto',
    });
    updateFromClientX(e.clientX, e.clientY);
  });
  hitRect.addEventListener('pointermove', (e) => {
    if (!dragging || disabled) return;
    updateFromClientX(e.clientX, e.clientY);
  });
  const endDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    try {
      hitRect.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    hitRect.setAttribute('cursor', disabled ? 'default' : 'pointer');
    gsap.to(thumbHalo, {
      opacity: 0,
      attr: { r: thumbR + 6 },
      duration: 0.18,
      overwrite: 'auto',
    });
  };
  hitRect.addEventListener('pointerup', endDrag);
  hitRect.addEventListener('pointercancel', endDrag);

  hitRect.addEventListener('keydown', (e) => {
    if (e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (disabled) return;
    const delta = e.shiftKey ? 0.01 : 0.05;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = roundParam(clamp(currentVal + delta, min, max));
      renderVal(next);
      opts.onChange(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = roundParam(clamp(currentVal - delta, min, max));
      renderVal(next);
      opts.onChange(next);
    }
  });

  return {
    group,
    setValue: renderVal,
    setDisabled(d: boolean) {
      disabled = d;
      hitRect.setAttribute('cursor', d ? 'default' : 'pointer');
      group.setAttribute('opacity', d ? '0.48' : '1');
    },
  };
}

// ── Reusable Crisp SVG Pill Button ───────────────────────────────────────────

export type ButtonTone = 'ghost' | 'outline' | 'primary' | 'success';

export interface SvgButtonHandle {
  group: SVGGElement;
  setTone(tone: ButtonTone): void;
  setLabel(label: string): void;
  setVisible(visible: boolean): void;
  setDisabled(disabled: boolean): void;
}

export function createSvgPillButton(
  parent: Element,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    tone: ButtonTone;
    fontSize?: number;
    onClick: () => void;
  }
): SvgButtonHandle {
  const { x, y, width, height, onClick } = opts;
  const fontSize = opts.fontSize ?? 15;
  const group = svgEl(
    'g',
    {
      class: 'ta-pill-btn',
      transform: `translate(${x}, ${y})`,
      cursor: 'pointer',
      role: 'button',
      tabindex: '0',
    },
    parent
  );

  const rect = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width,
      height,
      rx: height / 2,
      'stroke-width': 1.4,
    },
    group
  );

  const labelEl = svgText(
    opts.label,
    {
      x: width / 2,
      y: height / 2 + fontSize * 0.35,
      'text-anchor': 'middle',
      'font-family': fonts.ui,
      'font-size': fontSize,
      'font-weight': 600,
      'letter-spacing': '-0.01em',
      'pointer-events': 'none',
    },
    group
  );

  let currentTone: ButtonTone = opts.tone;
  let hovered = false;
  let disabled = false;

  const applyTone = () => {
    group.setAttribute('opacity', disabled ? '0.42' : '1');
    group.setAttribute('cursor', disabled ? 'default' : 'pointer');
    if (currentTone === 'primary') {
      rect.setAttribute('fill', hovered && !disabled ? '#27272D' : '#111114');
      rect.setAttribute('stroke', hovered && !disabled ? '#27272D' : '#111114');
      labelEl.setAttribute('fill', '#FFFFFF');
    } else if (currentTone === 'success') {
      rect.setAttribute('fill', hovered && !disabled ? '#15803D' : colors.green);
      rect.setAttribute('stroke', hovered && !disabled ? '#15803D' : colors.green);
      labelEl.setAttribute('fill', '#FFFFFF');
    } else if (currentTone === 'outline') {
      rect.setAttribute('fill', hovered && !disabled ? '#F5F5F7' : '#FFFFFF');
      rect.setAttribute('stroke', hovered && !disabled ? '#C8C8D4' : colors.borderStrong);
      labelEl.setAttribute('fill', colors.textPrimary);
    } else {
      rect.setAttribute('fill', hovered && !disabled ? '#F5F5F7' : 'transparent');
      rect.setAttribute('stroke', 'transparent');
      labelEl.setAttribute('fill', hovered && !disabled ? colors.textPrimary : colors.textMuted);
    }
  };

  applyTone();

  group.addEventListener('pointerenter', () => {
    hovered = true;
    applyTone();
  });
  group.addEventListener('pointerleave', () => {
    hovered = false;
    applyTone();
  });
  group.addEventListener('click', () => {
    if (disabled) return;
    (group as unknown as HTMLElement).blur?.();
    onClick();
  });
  group.addEventListener('keydown', (e) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  });

  return {
    group,
    setTone(tone: ButtonTone) {
      currentTone = tone;
      applyTone();
    },
    setLabel(label: string) {
      labelEl.textContent = label;
    },
    setVisible(visible: boolean) {
      group.style.display = visible ? '' : 'none';
    },
    setDisabled(nextDisabled: boolean) {
      disabled = nextDisabled;
      group.setAttribute('aria-disabled', String(nextDisabled));
      applyTone();
    },
  };
}

// ── Safe Lightweight Rich Text Renderer (Zero innerHTML!) ────────────────────

function prettyMath(raw: string): string {
  return raw
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi/g, 'φ')
    .replace(/_\{([^}]+)\}/g, '$1')
    .replace(/_([0-9a-zA-Z])/g, '$1')
    .replace(/[{}]/g, '')
    .trim();
}

export function appendFormattedText(container: HTMLElement, text: string): void {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\$[^$]+\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const tok = match[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = tok.slice(2, -2);
      container.appendChild(strong);
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      const code = document.createElement('code');
      code.className = 'ta-inline-code';
      code.textContent = tok.slice(1, -1);
      container.appendChild(code);
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      const math = document.createElement('span');
      math.className = 'ta-inline-math';
      math.textContent = prettyMath(tok.slice(1, -1));
      container.appendChild(math);
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$([^$]+)\$/g, (_, m: string) => prettyMath(m))
    .replace(/\s+/g, ' ')
    .trim();
}
