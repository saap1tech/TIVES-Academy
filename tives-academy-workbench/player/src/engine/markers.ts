import type { CueScript } from './types';

export interface ParsedInlineMarker {
  id: string;
  charOffset: number;
  fraction: number;
}

export interface ParsedCueText {
  displayText: string;
  markers: ParsedInlineMarker[];
}

export interface ResolvedMarker {
  id: string;
  timeMs: number;
  curated: boolean;
}

const MARKER_RE = /\[\[\s*([a-zA-Z0-9._-]+)\s*\]\]/g;

function charSpeechWeight(str: string, idx: number): number {
  const ch = str[idx];
  if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') return 0.55;
  if (ch === '.' || ch === '?' || ch === '!' || ch === '…') {
    const next = str[idx + 1];
    const atBoundary = !next || /\s|["'»”’)\]]/.test(next);
    return atBoundary ? 7.5 : 1.0;
  }
  if (ch === ';' || ch === ':' || ch === '—' || ch === '–') return 4.8;
  if (ch === ',') return 3.2;
  if (
    ch === '"' ||
    ch === "'" ||
    ch === '“' ||
    ch === '”' ||
    ch === '’' ||
    ch === '«' ||
    ch === '»' ||
    ch === '(' ||
    ch === ')'
  ) {
    return 0.2;
  }
  return 1.0;
}

/**
 * Strips inline `[[markerId]]` tags from cue text while recording each marker's
 * character offset and punctuation-weighted proportional position in the clean spoken string.
 */
export function parseMarkedText(raw: string): ParsedCueText {
  const markers: Array<{ id: string; charOffset: number }> = [];
  let clean = '';
  let lastIdx = 0;

  MARKER_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MARKER_RE.exec(raw)) !== null) {
    const before = raw.slice(lastIdx, match.index);
    clean += before;
    const id = match[1].trim();
    markers.push({ id, charOffset: clean.length });
    lastIdx = MARKER_RE.lastIndex;
  }
  clean += raw.slice(lastIdx);

  // Collapse any double-spaces left by removed tags while preserving rough offsets
  const displayText = clean.replace(/\s{2,}/g, ' ').trim();

  // Compute cumulative speech weights across the trimmed span of `clean`
  const leadMatch = clean.match(/^\s*/);
  const trailMatch = clean.match(/\s*$/);
  const startTrim = leadMatch ? leadMatch[0].length : 0;
  const endTrim = Math.max(startTrim, clean.length - (trailMatch ? trailMatch[0].length : 0));

  const cumWeights = new Float64Array(clean.length + 1);
  let acc = 0;
  for (let i = 0; i < clean.length; i++) {
    cumWeights[i] = acc;
    if (i >= startTrim && i < endTrim) {
      acc += charSpeechWeight(clean, i);
    }
  }
  cumWeights[clean.length] = acc;
  const totalWeight = Math.max(1, acc);

  return {
    displayText,
    markers: markers.map((m) => {
      const clampedIdx = Math.max(0, Math.min(clean.length, m.charOffset));
      return {
        id: m.id,
        charOffset: m.charOffset,
        fraction: Math.max(0, Math.min(0.98, cumWeights[clampedIdx] / totalWeight)),
      };
    }),
  };
}

/**
 * Combines inline `[[markerId]]` positions with hand-curated `cue.markers` ms timestamps.
 * Curated timestamps always win; uncurated inline markers fall back to proportional timing.
 */
export function resolveCueMarkers(
  cue: Pick<CueScript, 'text' | 'markers'>,
  totalDurationMs: number
): ResolvedMarker[] {
  const parsed = parseMarkedText(cue.text || '');
  const curatedMap = cue.markers || {};
  const byId = new Map<string, ResolvedMarker>();

  for (const m of parsed.markers) {
    const rawCurated = curatedMap[m.id];
    const hasCurated = typeof rawCurated === 'number' && Number.isFinite(rawCurated) && rawCurated >= 0;
    const timeMs = hasCurated
      ? Math.round(rawCurated)
      : Math.round(m.fraction * Math.max(500, totalDurationMs));
    byId.set(m.id, { id: m.id, timeMs, curated: hasCurated });
  }

  for (const [id, ms] of Object.entries(curatedMap)) {
    if (byId.has(id)) continue;
    if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) {
      byId.set(id, { id, timeMs: Math.round(ms), curated: true });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.timeMs - b.timeMs);
}
