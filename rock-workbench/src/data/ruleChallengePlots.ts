import {
  COMPLEX_DATASETS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
  type YieldOutcome,
} from './complexDatasets';

export type RuleStepId = 'vertical' | 'diagonal' | 'circle' | 'complex';

export interface VerticalBoundary {
  kind: 'vertical';
  temp: number;
  goodSide: 'left';
  ruleNotation: string;
  shortTag: string;
}

export interface DiagonalBoundary {
  kind: 'diagonal';
  p1: { temp: number; rain: number };
  p2: { temp: number; rain: number };
  goodSide: 'upper-left';
  ruleNotation: string;
  shortTag: string;
}

export interface CircleBoundary {
  kind: 'circle';
  centerTemp: number;
  centerRain: number;
  /** Radius in °C (paired with radiusRain so it renders as a true circle on the 950×620 plot) */
  radiusTemp: number;
  /** Radius in mm (paired with radiusTemp so it renders as a true circle on the 950×620 plot) */
  radiusRain: number;
  ruleNotation: string;
  shortTag: string;
}

export type BakedBoundary = VerticalBoundary | DiagonalBoundary | CircleBoundary;

export interface RuleChallengeStep {
  index: 1 | 2 | 3 | 4;
  id: RuleStepId;
  shortLabel: string;
  title: string;
  promptCaption: string;
  placeholder: string;
  confirmCaption: string;
  points: FarmPoint[];
  boundary: BakedBoundary | null;
}

export const CLOSING_CAPTION =
  'Easy for your eyes, surprisingly messy to turn into code — especially once you have dozens of variables instead of two. This is where AI steps in.';

// Matches locked 950 × 620 plot aspect ratio so blue-noise spacing and circular geometry stay isotropic
const PLOT_W = 950;
const PLOT_H = 620;
const ASPECT_X = PLOT_W / PLOT_H;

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

interface BlueNoiseSpec {
  seed: number;
  targetCount: number;
  minDist: number;
  /** Return 'good', 'poor', or null to skip (used for crisp boundary gutter) */
  classify: (temp: number, rain: number, u: number, v: number) => YieldOutcome | null;
}

function generateBlueNoisePlot(spec: BlueNoiseSpec): FarmPoint[] {
  const rng = mulberry32(spec.seed);
  const points: FarmPoint[] = [];
  const minDistSq = spec.minDist * spec.minDist;

  let attempts = 0;
  const maxAttempts = 80000;

  while (points.length < spec.targetCount && attempts < maxAttempts) {
    attempts++;
    const u = 0.036 + rng() * 0.928;
    const v = 0.048 + rng() * 0.904;

    const temp = Math.round((TEMP_MIN + u * (TEMP_MAX - TEMP_MIN)) * 10) / 10;
    const rain = Math.round(RAIN_MIN + v * (RAIN_MAX - RAIN_MIN));

    const outcome = spec.classify(temp, rain, u, v);
    if (!outcome) continue;

    let tooClose = false;
    for (const pt of points) {
      const n = toNorm(pt.temp, pt.rain);
      const dx = (u - n.u) * ASPECT_X;
      const dy = v - n.v;
      if (dx * dx + dy * dy < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const year = 2013 + Math.floor(rng() * 12); // 2013–2024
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

// ── Step 1: Vertical Cut at 25°C (~180 well-spaced points)
const VERTICAL_CUT_TEMP = 25;

const step1Points = generateBlueNoisePlot({
  seed: 13011,
  targetCount: 180,
  minDist: 0.0465,
  classify: (temp) => {
    const delta = temp - VERTICAL_CUT_TEMP;
    if (Math.abs(delta) < 0.85) return null;
    return delta < 0 ? 'good' : 'poor';
  },
});

// ── Step 2: Diagonal Cut from (13°C, 0mm) to (38°C, 100mm) (~190 well-spaced points)
// Upper-left (cool & wet) = Good, Lower-right (hot & dry) = Poor
const DIAG_P1 = { temp: 13, rain: 0 };
const DIAG_P2 = { temp: 38, rain: 100 };

const diagU1 = (DIAG_P1.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN);
const diagV1 = (DIAG_P1.rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN);
const diagU2 = (DIAG_P2.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN);
const diagV2 = (DIAG_P2.rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN);
const diagDx = (diagU2 - diagU1) * ASPECT_X;
const diagDy = diagV2 - diagV1;
const diagLen = Math.hypot(diagDx, diagDy);

const step2Points = generateBlueNoisePlot({
  seed: 24079,
  targetCount: 190,
  minDist: 0.0445,
  classify: (_temp, _rain, u, v) => {
    const px = (u - diagU1) * ASPECT_X;
    const py = v - diagV1;
    // Signed perpendicular distance in plot-height-normalized units; positive = upper-left (cool + wet)
    const signedDist = (diagDx * py - diagDy * px) / diagLen;
    if (Math.abs(signedDist) < 0.032) return null;
    return signedDist > 0 ? 'good' : 'poor';
  },
});

// ── Step 3: Circular Goldilocks Zone centered at (24°C, 54mm) (~210 well-spaced points)
// True circle in 950×620 stage space with visual radius = 192px
const CIRCLE_CENTER_TEMP = 24;
const CIRCLE_CENTER_RAIN = 54;
const CIRCLE_RADIUS_PX = 192;
const CIRCLE_RADIUS_NORM = CIRCLE_RADIUS_PX / PLOT_H; // ~0.3097 in plot-height units
const CIRCLE_RADIUS_TEMP = (CIRCLE_RADIUS_PX / PLOT_W) * (TEMP_MAX - TEMP_MIN); // ~6.47°C
const CIRCLE_RADIUS_RAIN = (CIRCLE_RADIUS_PX / PLOT_H) * (RAIN_MAX - RAIN_MIN); // ~30.97mm
const circleCenterNorm = toNorm(CIRCLE_CENTER_TEMP, CIRCLE_CENTER_RAIN);

const step3Points = generateBlueNoisePlot({
  seed: 37159,
  targetCount: 210,
  minDist: 0.0415,
  classify: (_temp, _rain, u, v) => {
    const dx = (u - circleCenterNorm.u) * ASPECT_X;
    const dy = v - circleCenterNorm.v;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dist - CIRCLE_RADIUS_NORM) < 0.029) return null;
    return dist < CIRCLE_RADIUS_NORM ? 'good' : 'poor';
  },
});

// ── Step 4: Locked Atoll & Valleys complex pattern (334 points, no clean rule)
const step4Points = COMPLEX_DATASETS['atoll-valleys'].points;

export const RULE_CHALLENGE_STEPS: RuleChallengeStep[] = [
  {
    index: 1,
    id: 'vertical',
    shortLabel: 'Split',
    title: 'Left / Right Split',
    promptCaption:
      'Try writing a quick rule to separate Good yields from Poor yields here.',
    placeholder: 'Describe a rule in plain English…',
    confirmCaption:
      'A single temperature cutoff around 25°C separates Good yields from Poor yields.',
    points: step1Points,
    boundary: {
      kind: 'vertical',
      temp: VERTICAL_CUT_TEMP,
      goodSide: 'left',
      ruleNotation: 'Temperature < 25°C',
      shortTag: '25°C cut',
    },
  },
  {
    index: 2,
    id: 'diagonal',
    shortLabel: 'Diagonal',
    title: 'Diagonal Split',
    promptCaption:
      'Now both temperature and rainfall work together. What rule separates Good yields from Poor yields?',
    placeholder: 'Describe a rule in plain English…',
    confirmCaption:
      'One slanted line balancing temperature and rainfall separates Good yields from Poor yields.',
    points: step2Points,
    boundary: {
      kind: 'diagonal',
      p1: DIAG_P1,
      p2: DIAG_P2,
      goodSide: 'upper-left',
      ruleNotation: 'Rainfall > 4·(Temperature − 13)',
      shortTag: 'Temperature + Rainfall cut',
    },
  },
  {
    index: 3,
    id: 'circle',
    shortLabel: 'Zone',
    title: 'Goldilocks Zone',
    promptCaption:
      'No straight line works anymore. How would you describe this Good-yield pocket?',
    placeholder: 'Describe a rule in plain English…',
    confirmCaption:
      'A circular boundary near the center encloses the Good yields.',
    points: step3Points,
    boundary: {
      kind: 'circle',
      centerTemp: CIRCLE_CENTER_TEMP,
      centerRain: CIRCLE_CENTER_RAIN,
      radiusTemp: CIRCLE_RADIUS_TEMP,
      radiusRain: CIRCLE_RADIUS_RAIN,
      ruleNotation: 'Center 24°C · 54 mm',
      shortTag: 'Sweet spot',
    },
  },
  {
    index: 4,
    id: 'complex',
    shortLabel: 'Real Map',
    title: 'Complex Pattern',
    promptCaption:
      'Now let’s bring our full farm map back up. How would you write a general rule for all of these farms?',
    placeholder: 'Describe a general rule for this map…',
    confirmCaption: CLOSING_CAPTION,
    points: step4Points,
    boundary: null,
  },
];
