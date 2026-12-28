import {
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type YieldOutcome,
} from './complexDatasets';

export type FarmDifficulty = 'clear' | 'tricky' | 'borderline';

export interface AtollTestFarm {
  id: 1 | 2 | 3 | 4;
  label: string;
  temp: number; // °C, domain [10, 42]
  rain: number; // mm, domain [0, 100]
  /** Normalized temperature coordinate in [0, 1] */
  tx: number;
  /** Normalized rainfall coordinate in [0, 1] */
  ty: number;
  truth: YieldOutcome;
  difficulty: FarmDifficulty;
  /** Pre-curated neighborhood description for the Slice 1.2b AI tutor backend */
  localContext: string;
}

function normX(temp: number): number {
  return Number(((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)).toFixed(4));
}

function normY(rain: number): number {
  return Number(((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)).toFixed(4));
}

/**
 * Four curated test farms for Beat 1.2 (Slice 1.2a / 1.2b).
 * Coordinates were verified against all 334 historical points to ensure >= 27.5px SVG clearance
 * from every existing marker and >= 240px spacing between the four test farms:
 *  - Farm 1: Clearly Good inside the upper-right green cluster (42.6px min clearance, 8/8 Good neighbors)
 *  - Farm 2: Clearly Poor in the lower-right hot-and-dry poor region (37.6px min clearance, 8/8 Poor neighbors)
 *  - Farm 3: Tricky Poor inside the small poor hole trapped in the middle of the big green ring (27.5px min clearance, 8/8 Poor inside the hole)
 *  - Farm 4: Borderline Good right on the edge of the small lower-left green cluster (34.3px min clearance; nearest Good at 34.3px and nearest Poor at 34.4px)
 */
export const ATOLL_TEST_FARMS: readonly AtollTestFarm[] = [
  {
    id: 1,
    label: '#1',
    temp: 35.5,
    rain: 78,
    tx: normX(35.5),
    ty: normY(78),
    truth: 'good',
    difficulty: 'clear',
    localContext:
      'Sits squarely inside the upper-right Good-yield cluster (35.5 °C, 78 mm), surrounded on all sides by Good farms. All 8 nearest past farms around it are Good yields (33.7–37.5 °C, 72–85 mm).',
  },
  {
    id: 2,
    label: '#2',
    temp: 34.0,
    rain: 25,
    tx: normX(34.0),
    ty: normY(25),
    truth: 'poor',
    difficulty: 'clear',
    localContext:
      'Sits deep inside the lower-right hot-and-dry Poor-yield region (34.0 °C, 25 mm), far from any Good-yield cluster. All 8 nearest past farms around it are Poor yields (32.3–35.8 °C, 16–35 mm).',
  },
  {
    id: 3,
    label: '#3',
    temp: 23.0,
    rain: 58,
    tx: normX(23.0),
    ty: normY(58),
    truth: 'poor',
    difficulty: 'tricky',
    localContext:
      'Tricky spot: sits inside the small Poor-yield hole trapped right in the middle of the big Good-yield ring (23.0 °C, 58 mm). Surrounded by Good farms from afar, but its immediate neighbors (21.3–24.4 °C, 52–62 mm) are all Poor yields.',
  },
  {
    id: 4,
    label: '#4',
    temp: 19.0,
    rain: 24,
    tx: normX(19.0),
    ty: normY(24),
    truth: 'good',
    difficulty: 'borderline',
    localContext:
      'Borderline spot right on the edge of the small lower-left Good-yield cluster (19.0 °C, 24 mm), with Good and Poor neighbors equally close — a Good farm just below (19.8 °C, 20 mm) and a Poor farm just above (19.5 °C, 29 mm).',
  },
] as const;
