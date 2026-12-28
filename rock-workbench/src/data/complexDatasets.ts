export type YieldOutcome = 'good' | 'poor';

export interface FarmPoint {
  id: number;
  temp: number; // °C, domain [10, 42]
  rain: number; // mm, domain [0, 100]
  outcome: YieldOutcome;
  year: number;
  isAnchor?: boolean;
}

export type DatasetPatternId =
  | 'carved-archipelago'
  | 'atoll-valleys'
  | 'pinched-fjords';

export interface DatasetSpec {
  id: DatasetPatternId;
  label: string;
  subtitle: string;
  points: FarmPoint[];
}

export const TEMP_MIN = 10;
export const TEMP_MAX = 42;
export const RAIN_MIN = 0;
export const RAIN_MAX = 100;

/** Deterministic Mulberry32 PRNG */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toNorm(temp: number, rain: number): { u: number; v: number } {
  return {
    u: (temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN),
    v: (rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN),
  };
}

/** Exact Euclidean distance from point (px, py) to segment (ax, ay)-(bx, by) */
function distSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq)) : 0;
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return Math.hypot(dx, dy);
}

/** Positive-inside capsule score along a line segment */
function capsuleScore(
  u: number,
  v: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number
): number {
  return radius - distSegment(u, v, ax, ay, bx, by);
}

/** Positive-inside rotated ellipse score (approx signed distance in normalized units) */
function ellipseScore(
  u: number,
  v: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleRad = 0
): number {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const dx = u - cx;
  const dy = v - cy;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const r = Math.hypot(lx / rx, ly / ry);
  return (1 - r) * Math.min(rx, ry);
}

/** Smooth maximum (organic union of positive-inside regions) */
function smax(a: number, b: number, k = 0.045): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

/** Smooth minimum (organic subtraction / intersection) */
function smin(a: number, b: number, k = 0.035): number {
  return -smax(-a, -b, k);
}

/**
 * Variation A — Carved Archipelago
 * Three disconnected, distinctly non-convex microclimate pockets:
 *  1) Upper-mid Crescent Hook (wrapping a carved blight bay, contains Farm A)
 *  2) Right-side Bent Boomerang Ridge (sharp elbow over a dry cove)
 *  3) Lower-left Notched Kidney Valley (with a V-bay carved into its top edge)
 */
function scoreCarvedArchipelago(u: number, v: number): number {
  // Subtle organic domain warp so contours feel truly natural
  const wu = u + 0.018 * Math.sin(v * Math.PI * 2.4);
  const wv = v + 0.016 * Math.cos(u * Math.PI * 2.2);

  // 1) Upper-mid Crescent Hook (contains Farm A at 0.4375, 0.68)
  const hookBase = ellipseScore(wu, wv, 0.36, 0.72, 0.24, 0.19, -0.18);
  const hookBite = -ellipseScore(wu, wv, 0.31, 0.56, 0.135, 0.12, 0.25);
  const hookTail = capsuleScore(wu, wv, 0.18, 0.66, 0.16, 0.50, 0.072);
  const pocket1 = smax(smin(hookBase, hookBite, 0.03), hookTail, 0.035);

  // 2) Right-side Bent Boomerang Ridge (vertical-ish spine hooking sharply right at top)
  const armLow = capsuleScore(wu, wv, 0.72, 0.42, 0.74, 0.72, 0.088);
  const armTop = capsuleScore(wu, wv, 0.74, 0.72, 0.90, 0.80, 0.082);
  const armTip = capsuleScore(wu, wv, 0.72, 0.42, 0.86, 0.38, 0.062);
  const pocket2 = smax(smax(armLow, armTop, 0.04), armTip, 0.035);

  // 3) Lower-left Notched Kidney Valley
  const valleyBase = ellipseScore(wu, wv, 0.29, 0.22, 0.21, 0.145, 0.14);
  const valleyNotch = -ellipseScore(wu, wv, 0.30, 0.34, 0.085, 0.095, -0.2);
  const pocket3 = smin(valleyBase, valleyNotch, 0.025);

  return Math.max(pocket1, pocket2, pocket3);
}

/**
 * Variation B — Atoll & Valleys
 * Features a topological hole — a lush central-left Microclimate Atoll with a crisp
 * internal Poor blight "eye" completely surrounded by Good yield — plus a sweeping
 * eastern Monsoon Hook and a narrow cool-dry coastal shelf below.
 */
function scoreAtollValleys(u: number, v: number): number {
  const wu = u + 0.015 * Math.sin(v * Math.PI * 2.8);
  const wv = v + 0.014 * Math.sin(u * Math.PI * 2.5);

  // 1) Central-left Blight Atoll (ring with internal Poor eye; Farm A sits on upper-right rim)
  const atollOuter = smax(
    ellipseScore(wu, wv, 0.37, 0.58, 0.255, 0.255, -0.22),
    capsuleScore(wu, wv, 0.21, 0.46, 0.14, 0.33, 0.08),
    0.04
  );
  const blightEye = -ellipseScore(wu, wv, 0.36, 0.54, 0.105, 0.092, 0.35);
  const pocket1 = smin(atollOuter, blightEye, 0.025);

  // 2) Eastern Curved Monsoon Hook (sweeping C-comma curving down and inward)
  const hookUpper = capsuleScore(wu, wv, 0.73, 0.83, 0.88, 0.72, 0.082);
  const hookMid = capsuleScore(wu, wv, 0.88, 0.72, 0.86, 0.49, 0.082);
  const hookCurl = capsuleScore(wu, wv, 0.86, 0.49, 0.73, 0.44, 0.072);
  const pocket2 = smax(smax(hookUpper, hookMid, 0.045), hookCurl, 0.04);

  // 3) Cool-Dry Coastal Shelf (curved low-left strip with slight pinch)
  const shelfA = capsuleScore(wu, wv, 0.12, 0.14, 0.30, 0.18, 0.074);
  const shelfB = capsuleScore(wu, wv, 0.30, 0.18, 0.45, 0.11, 0.068);
  const pocket3 = smax(shelfA, shelfB, 0.035);

  return Math.max(pocket1, pocket2, pocket3);
}

/**
 * Variation C — Pinched Fjords
 * Satellite-like interlocking topography: a winding S-peninsula with a narrow pinched
 * saddle and two deep opposing Poor fjords, a detached eastern seahorse-crescent island,
 * and a cool-mist highland pocket in the upper-left corner.
 */
function scorePinchedFjords(u: number, v: number): number {
  const wu = u + 0.016 * Math.cos(v * Math.PI * 2.6);
  const wv = v + 0.015 * Math.sin(u * Math.PI * 2.8);

  // 1) Winding S-Peninsula (lower-left basin → pinched saddle → lush Farm A plateau → hooked headland)
  const southBasin = ellipseScore(wu, wv, 0.22, 0.21, 0.16, 0.12, 0.2);
  const saddleBridge = capsuleScore(wu, wv, 0.31, 0.28, 0.34, 0.54, 0.068);
  const northPlateau = ellipseScore(wu, wv, 0.44, 0.69, 0.175, 0.14, -0.15);
  const eastHeadland = capsuleScore(wu, wv, 0.54, 0.66, 0.61, 0.46, 0.078);
  const mainland = smax(
    smax(southBasin, saddleBridge, 0.04),
    smax(northPlateau, eastHeadland, 0.04),
    0.045
  );
  // Carve a crisp western fjord into the middle-left flank
  const westFjord = -ellipseScore(wu, wv, 0.16, 0.52, 0.14, 0.11, -0.15);
  const region1 = smin(mainland, westFjord, 0.025);

  // 2) Detached Eastern Seahorse-Crescent Island (separated by a narrow Poor strait)
  const isleTop = capsuleScore(wu, wv, 0.85, 0.84, 0.77, 0.62, 0.078);
  const isleBot = capsuleScore(wu, wv, 0.77, 0.62, 0.90, 0.43, 0.082);
  const region2 = smax(isleTop, isleBot, 0.045);

  // 3) Detached Cool-Mist Highland Pocket (upper-left corner)
  const region3 = ellipseScore(wu, wv, 0.13, 0.83, 0.105, 0.095, 0.3);

  return Math.max(region1, region2, region3);
}

function generatePatternPoints(
  seed: number,
  targetCount: number,
  scoreFn: (u: number, v: number) => number
): FarmPoint[] {
  const rng = mulberry32(seed);

  // Seed with the two exact anchor farms from Slice 1.1b so 1.1c continues seamlessly
  const points: FarmPoint[] = [
    { id: 0, temp: 24.0, rain: 68, outcome: 'good', year: 2022, isAnchor: true },
    { id: 1, temp: 36.0, rain: 18, outcome: 'poor', year: 2023, isAnchor: true },
  ];

  // Dense blue-noise / Poisson spacing: 0.0298 * 620px ≈ 18.5px min separation
  // Crisp intricate contours with zero muddy pileups at ~330 points
  const minDist = 0.0298;
  const aspectX = 950 / 620;

  let attempts = 0;
  const maxAttempts = 65000;

  while (points.length < targetCount && attempts < maxAttempts) {
    attempts++;
    const u = 0.032 + rng() * 0.936;
    const v = 0.042 + rng() * 0.916;

    let tooClose = false;
    for (const pt of points) {
      const n = toNorm(pt.temp, pt.rain);
      const dx = (u - n.u) * aspectX;
      const dy = v - n.v;
      if (dx * dx + dy * dy < minDist * minDist) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const rawScore = scoreFn(u, v);

    // Ultra-light edge jitter so intricate concavities, hooks, and hollows stay razor-legible
    let outcome: YieldOutcome;
    if (Math.abs(rawScore) < 0.008) {
      if (rng() > 0.25) continue;
      outcome = rawScore >= 0 ? 'good' : 'poor';
    } else {
      outcome = rawScore > 0 ? 'good' : 'poor';
      // Very subtle organic field specks (~1.5% near margins)
      if (Math.abs(rawScore) < 0.032 && rng() < 0.028) {
        outcome = outcome === 'good' ? 'poor' : 'good';
      }
    }

    const temp = Math.round((TEMP_MIN + u * (TEMP_MAX - TEMP_MIN)) * 10) / 10;
    const rain = Math.round(RAIN_MIN + v * (RAIN_MAX - RAIN_MIN));
    const year = 2012 + Math.floor(rng() * 13); // 2012–2024

    points.push({
      id: points.length,
      temp,
      rain,
      outcome,
      year,
    });
  }

  return points;
}

export const COMPLEX_DATASETS: Record<DatasetPatternId, DatasetSpec> = {
  'carved-archipelago': {
    id: 'carved-archipelago',
    label: 'A: Carved Archipelago',
    subtitle: 'Crescent hook, bent boomerang ridge, and notched kidney valley',
    points: generatePatternPoints(51043, 330, scoreCarvedArchipelago),
  },
  'atoll-valleys': {
    id: 'atoll-valleys',
    label: 'B: Atoll & Valleys',
    subtitle: 'Hollow microclimate ring with internal blight eye and monsoon hook',
    points: generatePatternPoints(62189, 334, scoreAtollValleys),
  },
  'pinched-fjords': {
    id: 'pinched-fjords',
    label: 'C: Pinched Fjords',
    subtitle: 'Winding S-peninsula with opposing fjords and detached crescent island',
    points: generatePatternPoints(73907, 332, scorePinchedFjords),
  },
};
