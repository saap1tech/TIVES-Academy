export type EcoOutcome = 'good' | 'poor';

export interface EcoPoint {
  id: number;
  temp: number; // Mean Annual Temperature (°C)
  rain: number; // Annual Precipitation (mm/yr)
  outcome: EcoOutcome;
  context: string; // Biome, FAO crop, or City/Country
  tag: string; // Short right-aligned tag (e.g., region / code / status)
}

export type EcoPatternId =
  | 'whittaker-biomes'
  | 'fao-ecocrop'
  | 'world-stations';

export interface EcoDatasetSpec {
  id: EcoPatternId;
  label: string;
  caption: string;
  sourceNote: string;
  goodLabel: string;
  poorLabel: string;
  tempMin: number;
  tempMax: number;
  tempTicks: number[];
  rainMin: number;
  rainMax: number;
  rainTicks: number[];
  envelopePoly?: Array<[number, number]>; // Optional faint real-Earth climate boundary
  points: EcoPoint[];
}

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

/** Ray-casting point-in-polygon test */
function pointInPoly(x: number, y: number, poly: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/* ────────────────────────────────────────────────────────────────────────────
 * 1. Real Whittaker (1975) / Ricklefs (2008) Digitized Biome Polygons
 *    Source: plotbiomes (Whittaker_biomes.rda), temp in °C, precip converted cm → mm/yr
 * ──────────────────────────────────────────────────────────────────────────── */

interface WhittakerBiome {
  id: number;
  name: string;
  shortTag: string;
  poly: ReadonlyArray<readonly [number, number]>;
}

const WHITTAKER_BIOMES: WhittakerBiome[] = [
  {
    id: 1,
    name: 'Tropical seasonal forest / savanna',
    shortTag: 'Savanna',
    poly: [[28.5,2813],[29.1,1972],[29.48,1237],[29.62,999],[29.13,945],[27.95,849],[25.99,739],[23.64,658],[21.0,592],[17.89,526],[18.53,714],[18.78,868],[19.01,1102],[19.07,1262],[18.97,1846],[19.06,2148],[19.15,2323],[19.48,2351],[20.3,2364],[21.51,2390],[22.96,2431],[24.52,2491],[26.06,2572],[27.43,2679],[28.45,2804]],
  },
  {
    id: 2,
    name: 'Subtropical desert',
    shortTag: 'Arid',
    poly: [[29.98,0],[14.14,0],[15.0,96],[15.85,204],[16.62,315],[17.07,385],[17.46,449],[17.77,503],[17.89,526],[18.46,537],[19.01,548],[20.05,571],[21.0,592],[21.84,612],[22.57,630],[23.18,646],[23.64,658],[24.14,672],[24.69,689],[25.37,713],[25.99,739],[26.56,766],[27.08,794],[27.54,822],[27.95,849],[28.32,875],[28.63,900],[28.9,924],[29.13,945],[29.31,963],[29.45,978],[29.55,989],[29.62,999],[29.66,911],[29.73,743],[29.82,514],[29.88,320],[29.92,212],[29.96,86],[29.98,0]],
  },
  {
    id: 3,
    name: 'Temperate rain forest',
    shortTag: 'Leached',
    poly: [[3.22,1607],[3.28,1643],[3.43,1725],[3.68,1828],[4.07,1948],[4.35,2013],[5.38,2090],[8.67,2350],[13.31,2715],[15.87,2915],[17.79,3083],[19.38,3252],[20.51,3409],[20.42,3311],[19.86,2977],[19.57,2764],[19.4,2622],[19.26,2483],[19.18,2364],[19.0,2345],[18.5,2337],[17.73,2324],[15.54,2280],[13.51,2231],[10.57,2143],[7.7,2028],[6.41,1959],[5.27,1883],[4.32,1799],[3.62,1707],[3.22,1607]],
  },
  {
    id: 4,
    name: 'Tropical rain forest',
    shortTag: 'Leached',
    poly: [[20.65,3433],[21.87,3676],[22.97,3982],[23.56,4188],[24.22,4356],[24.71,4426],[24.97,4441],[25.44,4426],[25.98,4349],[26.49,4212],[26.95,4023],[27.37,3789],[27.76,3519],[28.11,3219],[28.43,2896],[28.27,2777],[27.11,2650],[25.68,2550],[24.13,2474],[22.58,2419],[21.18,2382],[20.05,2360],[19.35,2349],[19.26,2483],[19.57,2764],[20.42,3311]],
  },
  {
    id: 5,
    name: 'Woodland / shrubland',
    shortTag: 'Woodland',
    poly: [[-10.22,16],[-9.22,46],[-8.15,99],[-7.97,111],[-7.78,123],[-7.51,140],[-7.04,168],[-6.72,187],[-6.13,209],[-4.31,268],[-1.76,346],[-0.24,388],[1.0,423],[3.04,505],[5.72,655],[7.93,799],[12.04,1010],[15.8,1159],[18.16,1237],[19.07,1257],[18.95,1030],[18.72,826],[18.37,650],[17.36,517],[8.54,373],[2.98,280],[-1.14,207],[-6.16,110],[-8.59,52],[-9.27,34]],
  },
  {
    id: 6,
    name: 'Tundra',
    shortTag: 'Polar',
    poly: [[-10.22,16],[-12.47,25],[-14.05,41],[-15.0,62],[-15.47,85],[-15.62,108],[-15.62,129],[-15.58,151],[-14.39,214],[-13.34,252],[-11.77,310],[-9.79,422],[-7.75,607],[-5.0,957],[-4.31,983],[-4.64,828],[-5.02,635],[-5.58,413],[-5.94,304],[-6.64,192],[-7.18,160],[-7.66,130],[-7.92,114],[-8.15,99],[-9.46,38]],
  },
  {
    id: 7,
    name: 'Boreal forest',
    shortTag: 'Boreal',
    poly: [[-4.08,1081],[-1.27,1457],[0.27,1652],[2.45,1864],[4.35,2013],[3.68,1828],[3.28,1643],[3.09,1501],[2.91,1257],[2.77,999],[2.56,811],[1.92,616],[0.53,448],[-1.35,358],[-3.24,301],[-5.95,215],[-6.57,193],[-6.53,201],[-5.94,304],[-5.6,404],[-5.28,528],[-4.77,756],[-4.6,850],[-4.31,983]],
  },
  {
    id: 8,
    name: 'Temperate grassland / desert',
    shortTag: 'Steppe',
    poly: [[-10.22,16],[-9.27,34],[-9.21,35],[-9.04,40],[-8.82,46],[-8.59,52],[-8.11,64],[-7.57,78],[-6.93,93],[-6.16,110],[-5.23,130],[-4.1,152],[-2.75,178],[-1.14,207],[-0.23,224],[0.76,241],[1.83,260],[2.98,280],[4.23,301],[5.57,324],[7.0,348],[8.54,373],[11.94,429],[13.8,460],[15.79,492],[17.36,517],[17.89,526],[17.77,503],[17.46,449],[17.07,385],[16.62,315],[15.85,204],[15.0,96],[14.14,0],[-5.81,18],[-7.03,16],[-8.15,15],[-9.16,15],[-10.22,16]],
  },
  {
    id: 9,
    name: 'Temperate seasonal forest',
    shortTag: 'Temperate',
    poly: [[-0.66,378],[0.97,486],[2.14,664],[2.64,860],[2.79,1041],[2.97,1335],[3.14,1557],[3.94,1754],[5.82,1922],[9.11,2089],[14.89,2265],[18.15,2331],[19.17,2347],[19.11,2255],[19.01,2010],[18.99,1466],[18.39,1244],[16.59,1187],[13.05,1053],[8.95,858],[6.47,705],[3.66,535],[1.44,438],[-0.01,393]],
  },
];

// Outer silhouette of Earth's physical Whittaker climate envelope (for faint architectural backdrop)
const EARTH_ENVELOPE_POLY: Array<[number, number]> = [
  [-15.6, 120],
  [-13.3, 252],
  [-9.8, 422],
  [-7.7, 607],
  [-4.1, 1081],
  [-1.3, 1457],
  [2.4, 1864],
  [4.35, 2013],
  [8.7, 2350],
  [15.9, 2915],
  [20.6, 3433],
  [23.0, 3982],
  [25.0, 4441],
  [26.5, 4212],
  [27.8, 3519],
  [28.5, 2813],
  [29.1, 1972],
  [29.6, 999],
  [30.0, 0],
  [14.1, 0],
  [-10.2, 16],
  [-14.0, 41],
];

function classifyWhittaker(temp: number, rain: number): WhittakerBiome | null {
  for (const b of WHITTAKER_BIOMES) {
    if (pointInPoly(temp, rain, b.poly)) return b;
  }
  return null;
}

function generateWhittakerPoints(): EcoPoint[] {
  const rng = mulberry32(81209);
  const tMin = -16;
  const tMax = 32;
  const rMin = 0;
  const rMax = 4600;
  const aspectX = 950 / 620;
  const minDist = 0.029;
  const points: EcoPoint[] = [];

  let attempts = 0;
  while (points.length < 310 && attempts < 70000) {
    attempts++;
    const temp = -15.5 + rng() * 45.4;
    const rain = rng() * 4440;

    const biome = classifyWhittaker(temp, rain);
    if (!biome) continue;

    const u = (temp - tMin) / (tMax - tMin);
    const v = (rain - rMin) / (rMax - rMin);

    let tooClose = false;
    for (const pt of points) {
      const nu = (pt.temp - tMin) / (tMax - tMin);
      const nv = (pt.rain - rMin) / (rMax - rMin);
      const dx = (u - nu) * aspectX;
      const dy = v - nv;
      if (dx * dx + dy * dy < minDist * minDist) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    // Prime rainfed arable biomes on Earth:
    // Temperate seasonal forest (id 9), Tropical seasonal forest/savanna (id 1),
    // and warm-temperate/Mediterranean Woodland-shrubland (id 5, temp >= 5°C).
    const isArable =
      biome.id === 9 ||
      biome.id === 1 ||
      (biome.id === 5 && temp >= 5.0);

    points.push({
      id: points.length,
      temp: Math.round(temp * 10) / 10,
      rain: Math.round(rain),
      outcome: isArable ? 'good' : 'poor',
      context: biome.name,
      tag: biome.shortTag,
    });
  }

  return points;
}

/* ────────────────────────────────────────────────────────────────────────────
 * 2. Real Published FAO EcoCrop Portfolio (EcoCrop_DB.csv)
 *    4 ecologically distinct staple crops evaluated across realistic Earth climates
 * ──────────────────────────────────────────────────────────────────────────── */

interface EcoCropSpec {
  name: string;
  species: string;
  tMin: number;
  tOptMin: number;
  tOptMax: number;
  tMax: number;
  rMin: number;
  rOptMin: number;
  rOptMax: number;
  rMax: number;
}

// Exact published thermal & rainfall parameters from FAO EcoCrop_DB.csv
const FAO_CROPS: EcoCropSpec[] = [
  {
    name: 'Wheat',
    species: 'Triticum aestivum',
    tMin: 5,
    tOptMin: 15,
    tOptMax: 23,
    tMax: 27,
    rMin: 300,
    rOptMin: 750,
    rOptMax: 900,
    rMax: 1600,
  },
  {
    name: 'Olive',
    species: 'Olea europaea',
    tMin: 5,
    tOptMin: 20,
    tOptMax: 34,
    tMax: 40,
    rMin: 200,
    rOptMin: 400,
    rOptMax: 700,
    rMax: 1200,
  },
  {
    name: 'Rice',
    species: 'Oryza sativa',
    tMin: 10,
    tOptMin: 20,
    tOptMax: 30,
    tMax: 36,
    rMin: 1000,
    rOptMin: 1500,
    rOptMax: 2000,
    rMax: 4000,
  },
  {
    name: 'Date Palm',
    species: 'Phoenix dactylifera',
    tMin: 10,
    tOptMin: 26,
    tOptMax: 45,
    tMax: 52,
    rMin: 100,
    rOptMin: 200,
    rOptMax: 300,
    rMax: 400,
  },
];

/** Official FAO EcoCrop trapezoidal suitability (0..1) for a single dimension */
function ecoTrap(val: number, absMin: number, optMin: number, optMax: number, absMax: number): number {
  if (val <= absMin || val >= absMax) return 0;
  if (val >= optMin && val <= optMax) return 1;
  if (val < optMin) return (val - absMin) / (optMin - absMin);
  return (absMax - val) / (absMax - optMax);
}

/** Combined FAO EcoCrop suitability score (positive when >= 0.72 high-suitability threshold) */
function cropSuitability(temp: number, rain: number, c: EcoCropSpec): number {
  const sT = ecoTrap(temp, c.tMin, c.tOptMin, c.tOptMax, c.tMax);
  const sR = ecoTrap(rain, c.rMin, c.rOptMin, c.rOptMax, c.rMax);
  // Geometric blend softly rounds corners while preserving exact FAO EcoCrop bands
  const combined = Math.min(sT, sR) * 0.7 + Math.sqrt(sT * sR) * 0.3;
  return combined - 0.76;
}

function generateFaoEcoCropPoints(): EcoPoint[] {
  const rng = mulberry32(94513);
  const tMin = 2;
  const tMax = 38;
  const rMin = 0;
  const rMax = 2600;
  const aspectX = 950 / 620;
  const minDist = 0.0305;
  const points: EcoPoint[] = [];

  // Realistic Clausius-Clapeyron ceiling: cold climates (<14°C) rarely exceed ~1900–2300mm
  const maxRealisticRain = (t: number) => Math.min(2550, 1450 + Math.max(0, t - 2) * 85);

  let attempts = 0;
  while (points.length < 312 && attempts < 70000) {
    attempts++;
    const temp = 3.2 + rng() * 33.8;
    const rain = 35 + rng() * 2480;
    if (rain > maxRealisticRain(temp)) continue;

    const u = (temp - tMin) / (tMax - tMin);
    const v = (rain - rMin) / (rMax - rMin);

    let tooClose = false;
    for (const pt of points) {
      const nu = (pt.temp - tMin) / (tMax - tMin);
      const nv = (pt.rain - rMin) / (rMax - rMin);
      const dx = (u - nu) * aspectX;
      const dy = v - nv;
      if (dx * dx + dy * dy < minDist * minDist) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    let bestCrop: EcoCropSpec | null = null;
    let bestScore = -999;
    for (const crop of FAO_CROPS) {
      const s = cropSuitability(temp, rain, crop);
      if (s > bestScore) {
        bestScore = s;
        bestCrop = crop;
      }
    }

    // Crisp boundaries with tiny organic variability
    if (Math.abs(bestScore) < 0.035 && rng() > 0.35) continue;

    const isGood = bestScore > 0;
    let context: string;
    let tag: string;
    if (isGood && bestCrop) {
      context = `${bestCrop.name} · ${bestCrop.species}`;
      tag = 'FAO Opt';
    } else if (temp < 13.5) {
      context = 'Cool / frost-limited zone';
      tag = 'Too cold';
    } else if (rain < 170) {
      context = 'Hyper-arid desert zone';
      tag = 'Arid';
    } else if (rain > 2050) {
      context = 'Waterlogged / leached zone';
      tag = 'Excess rain';
    } else if (temp > 31 && rain > 700) {
      context = 'Hot-humid blight / stress gap';
      tag = 'Heat stress';
    } else {
      context = 'Between optimal crop envelopes';
      tag = 'Sub-optimal';
    }

    points.push({
      id: points.length,
      temp: Math.round(temp * 10) / 10,
      rain: Math.round(rain),
      outcome: isGood ? 'good' : 'poor',
      context,
      tag,
    });
  }

  return points;
}

/* ────────────────────────────────────────────────────────────────────────────
 * 3. Empirical Global Cities / WMO Weather-Station Climate Normals
 *    Real Mean Annual Temperature (°C) & Annual Precipitation (mm/yr)
 * ──────────────────────────────────────────────────────────────────────────── */

interface CityNormal {
  city: string;
  region: string;
  temp: number;
  rain: number;
  regime: string;
}

// Curated empirical WMO / NOAA 1991–2020 annual climate normals spanning all 6 inhabited continents
const WORLD_CITIES: CityNormal[] = [
  // Polar / Subarctic / Boreal (Cold-limited)
  { city: 'Yakutsk, RU', region: 'Siberia', temp: -8.0, rain: 237, regime: 'Subarctic permafrost' },
  { city: 'Norilsk, RU', region: 'Arctic', temp: -9.6, rain: 341, regime: 'Arctic tundra' },
  { city: 'Fairbanks, US', region: 'Alaska', temp: -2.3, rain: 296, regime: 'Subarctic boreal' },
  { city: 'Yellowknife, CA', region: 'NWT', temp: -4.1, rain: 289, regime: 'Subarctic boreal' },
  { city: 'Nuuk, GL', region: 'Greenland', temp: -1.4, rain: 752, regime: 'Polar coastal' },
  { city: 'Murmansk, RU', region: 'Arctic', temp: 0.6, rain: 494, regime: 'Subarctic coast' },
  { city: 'Anchorage, US', region: 'Alaska', temp: 2.8, rain: 422, regime: 'Subarctic' },
  { city: 'Reykjavik, IS', region: 'Iceland', temp: 4.7, rain: 843, regime: 'Subpolar oceanic' },
  { city: 'Tromsø, NO', region: 'Arctic', temp: 2.9, rain: 1091, regime: 'Subarctic fjord' },
  { city: 'Edmonton, CA', region: 'Alberta', temp: 3.1, rain: 456, regime: 'Boreal prairie' },
  { city: 'Winnipeg, CA', region: 'Manitoba', temp: 3.0, rain: 521, regime: 'Cold continental' },
  { city: 'Irkutsk, RU', region: 'Siberia', temp: 0.9, rain: 477, regime: 'Subarctic continental' },
  { city: 'Ulaanbaatar, MN', region: 'Mongolia', temp: -0.4, rain: 267, regime: 'Cold semi-arid' },
  { city: 'Harbin, CN', region: 'NE China', temp: 4.5, rain: 524, regime: 'Cold continental' },
  { city: 'Helsinki, FI', region: 'Nordic', temp: 5.9, rain: 655, regime: 'Hemiboreal' },
  { city: 'Oslo, NO', region: 'Nordic', temp: 6.3, rain: 803, regime: 'Hemiboreal' },
  { city: 'Moscow, RU', region: 'Russia', temp: 5.8, rain: 707, regime: 'Cold continental' },
  { city: 'Bergen, NO', region: 'Fjord', temp: 7.8, rain: 2250, regime: 'Hyper-wet oceanic' },
  { city: 'Juneau, US', region: 'Alaska', temp: 5.6, rain: 1582, regime: 'Temperate rainforest' },
  { city: 'Ketchikan, US', region: 'Alaska', temp: 7.7, rain: 3650, regime: 'Temperate rainforest' },
  { city: 'Ushuaia, AR', region: 'Tierra del Fuego', temp: 5.7, rain: 530, regime: 'Subpolar tundra' },
  { city: 'Astana, KZ', region: 'Steppe', temp: 3.5, rain: 320, regime: 'Cold steppe' },
  { city: 'Calgary, CA', region: 'Alberta', temp: 4.4, rain: 419, regime: 'Cold foothills' },
  { city: 'Montreal, CA', region: 'Quebec', temp: 6.8, rain: 1000, regime: 'Cold humid' },
  { city: 'Sapporo, JP', region: 'Hokkaido', temp: 9.2, rain: 1148, regime: 'Snowy temperate' },

  // Temperate Seasonal / Oceanic / Continental Breadbaskets (Prime Arable)
  { city: 'London, UK', region: 'Europe', temp: 11.3, rain: 615, regime: 'Temperate oceanic' },
  { city: 'Paris, FR', region: 'Europe', temp: 12.4, rain: 637, regime: 'Temperate oceanic' },
  { city: 'Bordeaux, FR', region: 'Europe', temp: 13.8, rain: 944, regime: 'Viticulture oceanic' },
  { city: 'Lyon, FR', region: 'Europe', temp: 12.5, rain: 832, regime: 'Temperate arable' },
  { city: 'Berlin, DE', region: 'Europe', temp: 10.1, rain: 570, regime: 'Temperate arable' },
  { city: 'Munich, DE', region: 'Europe', temp: 9.7, rain: 944, regime: 'Alpine foreland' },
  { city: 'Warsaw, PL', region: 'Europe', temp: 9.1, rain: 529, regime: 'Temperate plains' },
  { city: 'Prague, CZ', region: 'Europe', temp: 9.4, rain: 526, regime: 'Temperate basin' },
  { city: 'Vienna, AT', region: 'Europe', temp: 11.4, rain: 651, regime: 'Danube arable' },
  { city: 'Budapest, HU', region: 'Europe', temp: 11.8, rain: 532, regime: 'Pannonian breadbasket' },
  { city: 'Kyiv, UA', region: 'Europe', temp: 9.0, rain: 621, regime: 'Chernozem belt' },
  { city: 'Milan, IT', region: 'Europe', temp: 13.5, rain: 943, regime: 'Po Valley arable' },
  { city: 'Zurich, CH', region: 'Europe', temp: 9.8, rain: 1134, regime: 'Temperate foothill' },
  { city: 'Dublin, IE', region: 'Europe', temp: 9.8, rain: 758, regime: 'Pastoral oceanic' },
  { city: 'Amsterdam, NL', region: 'Europe', temp: 10.7, rain: 850, regime: 'Maritime arable' },
  { city: 'Chicago, US', region: 'Midwest', temp: 10.4, rain: 962, regime: 'Corn Belt' },
  { city: 'Des Moines, US', region: 'Midwest', temp: 10.5, rain: 928, regime: 'Corn Belt' },
  { city: 'Kansas City, US', region: 'Plains', temp: 12.9, rain: 993, regime: 'Wheat/Corn Belt' },
  { city: 'New York, US', region: 'East US', temp: 13.1, rain: 1268, regime: 'Humid temperate' },
  { city: 'Washington, US', region: 'East US', temp: 14.8, rain: 1062, regime: 'Humid subtropical' },
  { city: 'Atlanta, US', region: 'SE US', temp: 17.0, rain: 1281, regime: 'Humid subtropical' },
  { city: 'Portland, US', region: 'NW US', temp: 12.4, rain: 937, regime: 'Willamette Valley' },
  { city: 'Seattle, US', region: 'NW US', temp: 11.6, rain: 999, regime: 'Pacific maritime' },
  { city: 'Vancouver, CA', region: 'BC', temp: 10.6, rain: 1189, regime: 'Pacific maritime' },
  { city: 'Toronto, CA', region: 'Ontario', temp: 9.4, rain: 831, regime: 'Great Lakes arable' },
  { city: 'Seoul, KR', region: 'East Asia', temp: 12.8, rain: 1418, regime: 'Monsoon temperate' },
  { city: 'Tokyo, JP', region: 'East Asia', temp: 15.8, rain: 1598, regime: 'Humid subtropical' },
  { city: 'Kyoto, JP', region: 'East Asia', temp: 15.9, rain: 1491, regime: 'Humid subtropical' },
  { city: 'Beijing, CN', region: 'N China', temp: 12.9, rain: 572, regime: 'North China Plain' },
  { city: 'Shanghai, CN', region: 'E China', temp: 16.8, rain: 1245, regime: 'Yangtze rice belt' },
  { city: 'Chengdu, CN', region: 'Sichuan', temp: 16.5, rain: 895, regime: 'Sichuan Basin' },
  { city: 'Melbourne, AU', region: 'Victoria', temp: 15.6, rain: 648, regime: 'Temperate oceanic' },
  { city: 'Sydney, AU', region: 'NSW', temp: 18.4, rain: 1213, regime: 'Humid subtropical' },
  { city: 'Auckland, NZ', region: 'NZ', temp: 15.5, rain: 1212, regime: 'Pastoral oceanic' },
  { city: 'Christchurch, NZ', region: 'NZ', temp: 12.1, rain: 618, regime: 'Canterbury Plains' },
  { city: 'Buenos Aires, AR', region: 'Pampas', temp: 17.9, rain: 1236, regime: 'Pampas breadbasket' },
  { city: 'Montevideo, UY', region: 'Pampas', temp: 16.9, rain: 1141, regime: 'Pampas pasture' },
  { city: 'Porto Alegre, BR', region: 'S Brazil', temp: 19.7, rain: 1397, regime: 'Subtropical arable' },
  { city: 'Santiago, CL', region: 'Chile', temp: 14.9, rain: 342, regime: 'Semi-arid valley' },

  // Mediterranean & Warm-Dry Orchard / Olive / Wine Regions
  { city: 'Rome, IT', region: 'Med', temp: 15.8, rain: 804, regime: 'Mediterranean' },
  { city: 'Naples, IT', region: 'Med', temp: 16.4, rain: 1007, regime: 'Mediterranean' },
  { city: 'Lisbon, PT', region: 'Med', temp: 17.5, rain: 774, regime: 'Mediterranean' },
  { city: 'Barcelona, ES', region: 'Med', temp: 16.5, rain: 612, regime: 'Mediterranean' },
  { city: 'Madrid, ES', region: 'Iberia', temp: 15.0, rain: 421, regime: 'Dry Mediterranean' },
  { city: 'Seville, ES', region: 'Andalusia', temp: 19.2, rain: 539, regime: 'Olive & citrus belt' },
  { city: 'Córdoba, ES', region: 'Andalusia', temp: 18.3, rain: 605, regime: 'Olive belt' },
  { city: 'Athens, GR', region: 'Med', temp: 18.5, rain: 433, regime: 'Dry Mediterranean' },
  { city: 'Istanbul, TR', region: 'Anatolia', temp: 14.8, rain: 814, regime: 'Transitional Med' },
  { city: 'Izmir, TR', region: 'Aegean', temp: 18.0, rain: 713, regime: 'Aegean olive belt' },
  { city: 'Algiers, DZ', region: 'Maghreb', temp: 18.2, rain: 686, regime: 'Mediterranean coast' },
  { city: 'Casablanca, MA', region: 'Maghreb', temp: 18.1, rain: 412, regime: 'Dry coastal Med' },
  { city: 'Tunis, TN', region: 'Maghreb', temp: 19.3, rain: 472, regime: 'Olive & wheat Med' },
  { city: 'San Francisco, US', region: 'California', temp: 14.6, rain: 599, regime: 'Cool Mediterranean' },
  { city: 'Sacramento, US', region: 'California', temp: 16.6, rain: 461, regime: 'Central Valley' },
  { city: 'Cape Town, ZA', region: 'South Africa', temp: 17.0, rain: 515, regime: 'Cape Winelands' },
  { city: 'Perth, AU', region: 'W Australia', temp: 18.7, rain: 733, regime: 'SW Wheatbelt' },
  { city: 'Adelaide, AU', region: 'S Australia', temp: 17.1, rain: 545, regime: 'Barossa wine belt' },

  // Subtropical Highlands & Tropical Seasonal Breadbaskets (Good)
  { city: 'Nairobi, KE', region: 'E Africa', temp: 19.1, rain: 869, regime: 'Tropical highland' },
  { city: 'Addis Ababa, ET', region: 'E Africa', temp: 16.3, rain: 1165, regime: 'Highland teff/coffee' },
  { city: 'Kigali, RW', region: 'E Africa', temp: 20.5, rain: 1028, regime: 'Highland coffee' },
  { city: 'Mexico City, MX', region: 'Highland', temp: 16.6, rain: 846, regime: 'Highland maize' },
  { city: 'Guadalajara, MX', region: 'Mexico', temp: 19.8, rain: 952, regime: 'Highland agave/corn' },
  { city: 'Bogotá, CO', region: 'Andes', temp: 13.7, rain: 820, regime: 'Andean highland' },
  { city: 'Quito, EC', region: 'Andes', temp: 14.5, rain: 1120, regime: 'Andean highland' },
  { city: 'Medellín, CO', region: 'Andes', temp: 22.0, rain: 1685, regime: 'Coffee triangle' },
  { city: 'São Paulo, BR', region: 'Brazil', temp: 20.2, rain: 1616, regime: 'Subtropical highland' },
  { city: 'Brasília, BR', region: 'Cerrado', temp: 21.4, rain: 1477, regime: 'Cerrado soy/grain' },
  { city: 'Johannesburg, ZA', region: 'Highveld', temp: 16.2, rain: 713, regime: 'Highveld maize' },
  { city: 'Harare, ZW', region: 'S Africa', temp: 18.6, rain: 831, regime: 'Highveld savanna' },
  { city: 'Bengaluru, IN', region: 'Deccan', temp: 24.1, rain: 987, regime: 'Deccan plateau' },
  { city: 'New Delhi, IN', region: 'N India', temp: 25.1, rain: 797, regime: 'Indo-Gangetic plain' },
  { city: 'Lucknow, IN', region: 'N India', temp: 25.6, rain: 970, regime: 'Gangetic wheat/rice' },
  { city: 'Hanoi, VN', region: 'SE Asia', temp: 24.3, rain: 1712, regime: 'Red River rice delta' },
  { city: 'Bangkok, TH', region: 'SE Asia', temp: 28.6, rain: 1648, regime: 'Chao Phraya rice' },
  { city: 'Ho Chi Minh, VN', region: 'SE Asia', temp: 27.6, rain: 1931, regime: 'Mekong rice delta' },
  { city: 'Dhaka, BD', region: 'Bengal', temp: 25.9, rain: 2076, regime: 'Bengal monsoon delta' },
  { city: 'Guangzhou, CN', region: 'S China', temp: 22.4, rain: 1736, regime: 'Pearl River delta' },
  { city: 'Orlando, US', region: 'Florida', temp: 22.8, rain: 1310, regime: 'Citrus subtropical' },
  { city: 'New Orleans, US', region: 'Gulf US', temp: 21.0, rain: 1609, regime: 'Humid delta' },

  // Hot & Cold Deserts / Severe Arid Steppe (Drought-limited → Poor)
  { city: 'Cairo, EG', region: 'Sahara', temp: 22.1, rain: 25, regime: 'Hyper-arid desert' },
  { city: 'Riyadh, SA', region: 'Arabia', temp: 26.6, rain: 100, regime: 'Hot desert' },
  { city: 'Dubai, AE', region: 'Gulf', temp: 28.2, rain: 94, regime: 'Hyper-arid coast' },
  { city: 'Kuwait City, KW', region: 'Arabia', temp: 27.3, rain: 116, regime: 'Hot desert' },
  { city: 'Khartoum, SD', region: 'Sahel', temp: 30.2, rain: 121, regime: 'Sahara margin' },
  { city: 'Timbuktu, ML', region: 'Sahel', temp: 29.4, rain: 183, regime: 'Arid Sahel' },
  { city: 'Marrakech, MA', region: 'Maghreb', temp: 20.1, rain: 242, regime: 'Semi-arid desert' },
  { city: 'Phoenix, US', region: 'Sonoran', temp: 23.9, rain: 183, regime: 'Hot desert' },
  { city: 'Las Vegas, US', region: 'Mojave', temp: 20.8, rain: 106, regime: 'Hot desert' },
  { city: 'Tucson, US', region: 'Sonoran', temp: 21.3, rain: 269, regime: 'Semi-arid desert' },
  { city: 'El Paso, US', region: 'Chihuahuan', temp: 18.6, rain: 223, regime: 'Cold-winter desert' },
  { city: 'Denver, US', region: 'High Plains', temp: 10.6, rain: 373, regime: 'Semi-arid steppe' },
  { city: 'Salt Lake City, US', region: 'Great Basin', temp: 11.7, rain: 409, regime: 'Dry basin' },
  { city: 'Lima, PE', region: 'Atacama', temp: 19.4, rain: 15, regime: 'Coastal desert' },
  { city: 'Antofagasta, CL', region: 'Atacama', temp: 16.5, rain: 4, regime: 'Hyper-arid Atacama' },
  { city: 'Mendoza, AR', region: 'Cuyo', temp: 16.8, rain: 223, regime: 'Rain-shadow desert' },
  { city: 'Alice Springs, AU', region: 'Outback', temp: 21.3, rain: 286, regime: 'Red Centre desert' },
  { city: 'Karachi, PK', region: 'Sindh', temp: 26.8, rain: 176, regime: 'Arid coastal' },
  { city: 'Tehran, IR', region: 'Iran', temp: 17.5, rain: 233, regime: 'Cold semi-arid' },
  { city: 'Baghdad, IQ', region: 'Mesopotamia', temp: 23.4, rain: 156, regime: 'Hot desert' },
  { city: 'Amman, JO', region: 'Levant', temp: 17.6, rain: 269, regime: 'Semi-arid steppe' },
  { city: 'Windhoek, NA', region: 'Namibia', temp: 19.6, rain: 367, regime: 'Semi-arid savanna' },
  { city: 'Tashkent, UZ', region: 'Central Asia', temp: 14.8, rain: 444, regime: 'Dry steppe' },
  { city: 'Urumqi, CN', region: 'Xinjiang', temp: 7.4, rain: 286, regime: 'Cold desert' },
  { city: 'Kashgar, CN', region: 'Taklamakan', temp: 11.8, rain: 64, regime: 'Cold desert' },
  { city: 'Dakar, SN', region: 'Sahel', temp: 24.8, rain: 408, regime: 'Dry Sahel coast' },
  { city: 'Niamey, NE', region: 'Sahel', temp: 29.3, rain: 541, regime: 'Hot semi-arid Sahel' },
  { city: 'Jodhpur, IN', region: 'Thar', temp: 27.1, rain: 362, regime: 'Thar desert fringe' },

  // Hyper-Humid Equatorial Rainforest / Monsoon Deluge (Leaching & Waterlogging → Poor)
  { city: 'Singapore, SG', region: 'Equatorial', temp: 27.5, rain: 2340, regime: 'Equatorial rainforest' },
  { city: 'Kuala Lumpur, MY', region: 'Equatorial', temp: 27.8, rain: 2627, regime: 'Equatorial rainforest' },
  { city: 'Manaus, BR', region: 'Amazon', temp: 27.0, rain: 2307, regime: 'Amazon rainforest' },
  { city: 'Belém, BR', region: 'Amazon', temp: 26.8, rain: 3001, regime: 'Amazon estuary' },
  { city: 'Iquitos, PE', region: 'Amazon', temp: 26.3, rain: 2853, regime: 'Amazon rainforest' },
  { city: 'Kisangani, CD', region: 'Congo', temp: 25.1, rain: 1842, regime: 'Congo rainforest' },
  { city: 'Libreville, GA', region: 'Equatorial', temp: 26.2, rain: 2841, regime: 'Equatorial rainforest' },
  { city: 'Douala, CM', region: 'Gulf Guinea', temp: 26.7, rain: 3602, regime: 'Monsoon rainforest' },
  { city: 'Monrovia, LR', region: 'W Africa', temp: 26.1, rain: 4624, regime: 'Extreme monsoon' },
  { city: 'Mumbai, IN', region: 'Konkan', temp: 27.6, rain: 2422, regime: 'Monsoon deluge' },
  { city: 'Kochi, IN', region: 'Malabar', temp: 27.4, rain: 2978, regime: 'Monsoon rainforest' },
  { city: 'Colombo, LK', region: 'Sri Lanka', temp: 27.5, rain: 2404, regime: 'Equatorial wet' },
  { city: 'Yangon, MM', region: 'Myanmar', temp: 27.5, rain: 2681, regime: 'Monsoon deluge' },
  { city: 'Manila, PH', region: 'Philippines', temp: 27.8, rain: 2065, regime: 'Typhoon monsoon' },
  { city: 'Panama City, PA', region: 'Central Am', temp: 27.3, rain: 1907, regime: 'Tropical wet' },
  { city: 'San José, CR', region: 'Central Am', temp: 21.8, rain: 1971, regime: 'Cloud forest highland' },
  { city: 'Hilo, US', region: 'Hawaii', temp: 23.4, rain: 3218, regime: 'Tradewind rainforest' },
  { city: 'Cairns, AU', region: 'Queensland', temp: 25.1, rain: 2010, regime: 'Wet tropics' },
  { city: 'Taipei, TW', region: 'Taiwan', temp: 23.2, rain: 2405, regime: 'Typhoon humid' },
  { city: 'Suva, FJ', region: 'Pacific', temp: 25.2, rain: 3023, regime: 'Island rainforest' },
  { city: 'Jakarta, ID', region: 'Java', temp: 27.8, rain: 1855, regime: 'Tropical monsoon' },
  { city: 'Padang, ID', region: 'Sumatra', temp: 27.0, rain: 4172, regime: 'Equatorial deluge' },
  { city: 'Valdivia, CL', region: 'S Chile', temp: 12.1, rain: 1871, regime: 'Valdivian rainforest' },
  { city: 'Milford Sound, NZ', region: 'Fiordland', temp: 10.4, rain: 3400, regime: 'Temperate rainforest' },
];

function buildWorldStationPoints(): EcoPoint[] {
  const out: EcoPoint[] = [];
  for (const c of WORLD_CITIES) {
    // Clamp extreme >3450mm stations (e.g., Monrovia/Padang/Ketchikan) gently at top edge for clean display
    const rainDisplay = Math.min(3400, c.rain);

    // Real-world arable suitability grounded in Whittaker + FAO envelopes:
    // Must sit in a frost-free enough growing belt (MAT >= 8.5°C),
    // avoid arid drought (need more rain as heat increases: evapotranspiration floor),
    // and avoid extreme soil-leaching rainforest / monsoon waterlogging (>2150mm or cool >1700mm).
    const evapFloor = 380 + Math.max(0, c.temp - 10) * 28;
    const leachCeil = c.temp < 15 ? 1650 : 2120;
    const isGood =
      c.temp >= 8.5 &&
      c.temp <= 28.8 &&
      c.rain >= evapFloor &&
      c.rain <= leachCeil;

    out.push({
      id: out.length,
      temp: c.temp,
      rain: rainDisplay,
      outcome: isGood ? 'good' : 'poor',
      context: `${c.city} · ${c.regime}`,
      tag: c.region,
    });
  }
  return out;
}

export const ECO_DATASETS: Record<EcoPatternId, EcoDatasetSpec> = {
  'whittaker-biomes': {
    id: 'whittaker-biomes',
    label: 'A: Whittaker Biomes',
    caption:
      'Whittaker (1975) Earth biomes — temperate & seasonal forests form a curved arable belt inside Earth’s real climate triangle.',
    sourceNote: 'Whittaker (1975) · Earth biomes',
    goodLabel: 'Arable biome',
    poorLabel: 'Extreme / marginal',
    tempMin: -16,
    tempMax: 32,
    tempTicks: [-10, 0, 10, 20, 30],
    rainMin: 0,
    rainMax: 4600,
    rainTicks: [1000, 2500, 4000],
    envelopePoly: EARTH_ENVELOPE_POLY,
    points: generateWhittakerPoints(),
  },
  'fao-ecocrop': {
    id: 'fao-ecocrop',
    label: 'B: FAO EcoCrop',
    caption:
      'Real FAO EcoCrop optimal envelopes for Wheat, Olive, Rice, and Date Palm naturally carve multi-pocket microclimates.',
    sourceNote: 'FAO EcoCrop_DB · 4 crops',
    goodLabel: 'Optimal crop zone',
    poorLabel: 'Outside crop optima',
    tempMin: 2,
    tempMax: 38,
    tempTicks: [5, 15, 25, 35],
    rainMin: 0,
    rainMax: 2600,
    rainTicks: [500, 1500, 2500],
    points: generateFaoEcoCropPoints(),
  },
  'world-stations': {
    id: 'world-stations',
    label: 'C: World Cities',
    caption:
      '140+ real world weather stations (WMO climate normals) — hover any city to inspect its real temperature, rain, and regime.',
    sourceNote: 'WMO 1991–2020 · Global cities',
    goodLabel: 'Arable climate',
    poorLabel: 'Frost / arid / deluge',
    tempMin: -12,
    tempMax: 32,
    tempTicks: [-10, 0, 10, 20, 30],
    rainMin: 0,
    rainMax: 3500,
    rainTicks: [500, 1500, 3000],
    points: buildWorldStationPoints(),
  },
};
