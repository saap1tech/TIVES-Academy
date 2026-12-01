export type Basis = 'physics' | 'literature correlation' | 'literature-anchored model' | 'teaching model'

// ── ALD Al₂O₃ from TMA + H₂O ────────────────────────────────────────────────────────────────
export interface ALDRecipe {
  temperatureC: number
  cycles: number
  tmaPulse_s: number
  purge1_s: number
  h2oPulse_s: number
  purge2_s: number
  surface: 'native_oxide' | 'hf_last'
}

export interface ALDResult {
  gpc_A: number
  thickness_nm: number
  nucleationDelay: number
  refractiveIndex: number
  cvdComponent_A: number
  saturation: number
  notes: string[]
  basis: Basis
}

/**
 * Growth per cycle for thermal TMA/H₂O. Within the ~150–300 °C window, GPC ≈ 1.1 Å/cycle
 * (Puurunen, J. Appl. Phys. 97, 121301, 2005). Lower temperatures show higher apparent GPC
 * (incomplete dehydroxylation, condensed H₂O), higher ones lower GPC (fewer –OH groups).
 * Short pulses under-saturate; short purges let TMA and H₂O meet in the gas phase (CVD).
 */
export function aldModel(r: ALDRecipe): ALDResult {
  const T = r.temperatureC
  let gpc = 1.1
  if (T < 150) gpc = 1.1 + 0.0045 * (150 - T)
  if (T > 300) gpc = Math.max(0.6, 1.1 - 0.0035 * (T - 300))
  const satA = 1 - Math.exp(-r.tmaPulse_s / 0.012)
  const satB = 1 - Math.exp(-r.h2oPulse_s / 0.015)
  const saturation = Math.min(satA, satB)
  const cvd = 0.9 * Math.exp(-Math.min(r.purge1_s, r.purge2_s) / 0.9)
  const gpcEff = gpc * saturation + cvd
  const delay = r.surface === 'hf_last' ? 8 : 0
  const thickness = Math.max(0, r.cycles - delay) * gpcEff / 10
  const n = 1.64 - (T < 150 ? 0.0012 * (150 - T) : 0)
  const notes: string[] = []
  if (T < 120) notes.push('Below ~120 °C films contain more –OH/H and are less dense; GPC rises above the ideal value.')
  if (T > 320) notes.push('Above ~300 °C surface –OH density falls and GPC drops; TMA may start to decompose.')
  if (saturation < 0.95) notes.push('Pulses are too short to saturate the surface: growth per cycle falls below the plateau.')
  if (cvd > 0.1) notes.push('Purges are too short: precursor and water overlap in the gas phase, adding non-self-limiting CVD growth.')
  if (r.surface === 'hf_last') notes.push('An HF-last (H-terminated) Si surface has few –OH sites: growth is delayed for the first cycles.')
  return { gpc_A: gpcEff, thickness_nm: thickness, nucleationDelay: delay, refractiveIndex: n, cvdComponent_A: cvd,
    saturation, notes, basis: 'literature-anchored model' }
}

export interface GrapheneRecipe { growthC: number; ch4_sccm: number; h2_sccm: number; time_min: number; annealed: boolean; ventTempC?: number; airLeak?: boolean; burned?: boolean; fingerprints?: number }
export interface GrapheneResult {
  coverage: number; layers: string; defectRatio: number; i2dOverIg: number
  raman: { x: number; y: number }[]; notes: string[]; basis: Basis
}

const lor = (x: number, c: number, w: number, h: number) => h / (1 + ((x - c) / (w / 2)) ** 2)

export function grapheneCoverage(temp:number,minutes:number,ratio:number){
  const rate = Math.exp(-(1000 - temp) / 70) * (0.4 + ratio * 1.5)
  return 1 - Math.exp(-(((minutes * rate) / 8) ** 2))
}
export function sampleCoverage(recipe: GrapheneRecipe) {
  const ratio=recipe.ch4_sccm/Math.max(1,recipe.h2_sccm)
  return recipe.airLeak||recipe.ch4_sccm<=0?0:grapheneCoverage(recipe.growthC,recipe.time_min*(1+.10*(recipe.fingerprints??0)),ratio)
}
export function grapheneModel(r: GrapheneRecipe): GrapheneResult {
  const ratio = r.ch4_sccm / Math.max(1, r.h2_sccm)
  const coverage = sampleCoverage(r)
  const oxidation = Math.max(0, (r.ventTempC ?? 25) - 200)
  const multilayer = Math.min(0.9, Math.max(0, (ratio - 0.4) * 0.8))
  const defect = Math.min(1.2, 0.05 + Math.exp(-(r.growthC - 900) / 45) * 0.6 + (r.annealed ? 0 : 0.25) + (1 - coverage) * 0.3 + Math.min(.45, oxidation / 500) + (r.burned ? .48 : 0) + .23*(r.fingerprints??0))
  const i2d = 3.2 * (1 - multilayer) + 0.9 * multilayer
  const w2d = 30 + 25 * multilayer
  const pos2d = 2680 + 12 * multilayer
  const raman = Array.from({ length: 451 }, (_, i) => {
    const x = 1200 + i * 4
    return { x, y: 0.03 + coverage * (lor(x, 1350, 35, defect) + lor(x, 1582, 16, 1) + lor(x, pos2d, w2d, i2d) + lor(x, 1620, 20, defect * 0.25)) }
  })
  const notes = [
    'Band positions are real (D ≈ 1350, G ≈ 1580, 2D ≈ 2680 cm⁻¹; Ferrari et al., PRL 97, 187401, 2006). Intensities here are illustrative.',
    'On Cu, growth is largely surface-limited, which favours monolayer films; high CH₄/H₂ promotes bilayer patches.',
  ]
  if (!r.annealed) notes.push('Without an H₂ anneal the Cu grains stay small and oxidised: more nucleation sites and defects.')
  if (coverage < 0.95) notes.push('Growth time too short for a continuous film: isolated grains, more edges (higher D band).')
  return { coverage, layers: multilayer > 0.45 ? 'bilayer / few-layer patches' : 'mostly monolayer', defectRatio: defect,
    i2dOverIg: i2d, raman, notes, basis: 'teaching model' }
}
