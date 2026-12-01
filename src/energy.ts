export const Q = 1.602176634e-19 // C
export const KB = 1.380649e-23 // J/K
export const SIGMA = 5.670374e-8 // W m⁻² K⁻⁴
export const R = 8.314462618 // J mol⁻¹ K⁻¹
export const F = 96485.33212 // C/mol
export const H2_HHV_KWH = 39.41 // kWh per kg
export const H2_LHV_KWH = 33.33 // kWh per kg
export const K0 = 273.15

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const range = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
/** Linear interpolation in a sorted [x, y] table, flat beyond the ends. */
export function interp(table: readonly (readonly [number, number])[], x: number) {
  if (x <= table[0][0]) return table[0][1]
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i]
    if (x <= x1) { const [x0, y0] = table[i - 1]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) }
  }
  return table[table.length - 1][1]
}
export interface PVParams { G: number; Tc: number; Rs: number; Rsh: number; shade: number }
const MOD = { cells: 60, area: 1.7, iscRef: 10.6, vocRef: 40.2, n: 1.05, alpha: 0.0005, Eg: 1.12 }
function substring(G: number, Tc: number, Rs: number, Rsh: number) {
  const T = Tc + K0, Tref = 298.15, cells = MOD.cells / 3
  const a = (MOD.n * KB * T * cells) / Q
  const aRef = (MOD.n * KB * Tref * cells) / Q
  const IL = MOD.iscRef * (G / 1000) * (1 + MOD.alpha * (Tc - 25))
  const I0ref = MOD.iscRef / Math.expm1(MOD.vocRef / 3 / aRef)
  const I0 = I0ref * (T / Tref) ** 3 * Math.exp(((Q * MOD.Eg) / (MOD.n * KB)) * (1 / Tref - 1 / T))
  return { IL, I0, a, Rs: Rs / 3, Rsh: Rsh / 3 }
}
/** Voltage of one substring carrying current I (Newton on the implicit diode equation); bypass clamps it at −0.5 V. */
function substringV(I: number, s: ReturnType<typeof substring>) {
  let V = s.IL > I ? s.a * Math.log((s.IL - I) / s.I0 + 1) - I * s.Rs : (s.IL - I) * s.Rsh - I * s.Rs
  for (let k = 0; k < 40; k++) {
    const e = Math.exp(Math.min(60, (V + I * s.Rs) / s.a))
    const f = s.IL - s.I0 * (e - 1) - (V + I * s.Rs) / s.Rsh - I
    const df = -(s.I0 * e) / s.a - 1 / s.Rsh
    const step = f / df
    V -= step
    if (Math.abs(step) < 1e-7) break
  }
  return Math.max(V, -0.5)
}
export function pointOfPV(params:PVParams, fraction:number) {
  const {G,Tc,Rs,Rsh,shade}=params
  const clear=substring(G,Tc,Rs,Rsh), dark=substring(G*(1-shade),Tc,Rs,Rsh)
  const i=Math.max(0,fraction)*clear.IL*1.002
  const v=2*substringV(i,clear)+substringV(i,dark)
  return {i,v,p:Math.max(0,v*i)}
}
export interface IVResult { points: { v: number; i: number; p: number }[]; mpp: { v: number; i: number; p: number }; voc: number; isc: number; ff: number; eff: number }
/** I–V curve of a 60-cell module; `shade` dims one of the three substrings (0 = none, 1 = fully dark). */
export function moduleIV({ G, Tc, Rs, Rsh, shade }: PVParams): IVResult {
  const clear = substring(G, Tc, Rs, Rsh), dark = substring(G * (1 - shade), Tc, Rs, Rsh)
  const strings = [dark, clear, clear]
  const imax = clear.IL * 1.002
  const points: IVResult['points'] = []
  for (let k = 0; k <= 240; k++) {
    const I = (imax * k) / 240
    const v = strings.reduce((s, st) => s + substringV(I, st), 0)
    if (v < -1.6) break
    points.push({ v, i: I, p: v * I })
  }
  const valid = points.filter((p) => p.v >= 0)
  const mpp = valid.reduce((b, p) => (p.p > b.p ? p : b), { v: 0, i: 0, p: 0 })
  const voc = valid[0]?.v ?? 0
  const isc = valid.length ? valid[valid.length - 1].i : 0
  return { points: valid.sort((a, b) => a.v - b.v), mpp, voc, isc, ff: voc && isc ? mpp.p / (voc * isc) : 0, eff: G > 0 ? mpp.p / (G * MOD.area) : 0 }
}
export const PV_MODULE = MOD

export const AIR = 1.225

const density=1.225;
export const windPower = (v: number, diameter: number, cp: number, rho = density) => v < 3 ? 0 : 0.5 * rho * Math.PI * (diameter / 2) ** 2 * Math.min(v, 11) ** 3 * cp
export function rotorCp(lambda: number, pitch = 0) {
  const inv = 1 / (lambda + 0.08 * pitch) - 0.035 / (pitch ** 3 + 1)
  const li = 1 / inv
  return Math.max(0, 0.5176 * (116 / li - 0.4 * pitch - 5) * Math.exp(-21 / li) + 0.0068 * lambda)
}
export type Chem = 'lfp' | 'nmc' | 'na' | 'feair'
export const CHEMS: Record<Chem, {
  label: string; short: string; nominal: number; whKg: number; whL: number; cycles: number; rte: number
  cellCost: string; rOhmAh: number; ocv: [number, number][]; vmin: number; vmax: number; note: string; calendar: number
}> = {
  lfp: { label: 'Lithium iron phosphate (LFP)', short: 'LFP', nominal: 3.2, whKg: 170, whL: 360, cycles: 6000, rte: 0.94, cellCost: '≈ $55–70 /kWh cell (2025)', rOhmAh: 0.06,
    ocv: [[0, 2.8], [0.03, 3.1], [0.1, 3.22], [0.3, 3.27], [0.6, 3.3], [0.9, 3.34], [0.97, 3.4], [1, 3.55]], vmin: 2.5, vmax: 3.65, calendar: 2.2,
    note: 'Olivine cathode, graphite anode. Flat voltage, long life, no nickel or cobalt; thermal runaway starts late (≈ 270 °C).' },
  nmc: { label: 'Nickel manganese cobalt (NMC)', short: 'NMC', nominal: 3.65, whKg: 260, whL: 650, cycles: 2000, rte: 0.95, cellCost: '≈ $80–100 /kWh cell (2025)', rOhmAh: 0.05,
    ocv: [[0, 3.0], [0.05, 3.35], [0.1, 3.45], [0.3, 3.6], [0.5, 3.7], [0.7, 3.86], [0.9, 4.05], [1, 4.18]], vmin: 2.8, vmax: 4.2, calendar: 3,
    note: 'Layered oxide cathode. Highest energy per kilogram, so it suits long-range cars; shorter life and earlier runaway (≈ 200 °C).' },
  na: { label: 'Sodium-ion (Na-ion)', short: 'Na-ion', nominal: 3.05, whKg: 160, whL: 300, cycles: 4000, rte: 0.91, cellCost: '≈ $70–100 /kWh cell today; cheaper raw materials', rOhmAh: 0.08,
    ocv: [[0, 1.5], [0.05, 2.3], [0.1, 2.6], [0.3, 2.9], [0.5, 3.05], [0.7, 3.25], [0.9, 3.55], [1, 3.95]], vmin: 1.5, vmax: 4.0, calendar: 2.6,
    note: 'Hard-carbon anode, layered oxide or Prussian-white cathode. No lithium, aluminium foil on both sides, good in the cold; energy close to LFP at best.' },
  feair: { label: 'Iron–air', short: 'Iron–air', nominal: 1.0, whKg: 0, whL: 0, cycles: 3000, rte: 0.45, cellCost: 'target < $20 /kWh system (company figure)', rOhmAh: 0.25,
    ocv: [[0, 0.95], [0.1, 1.15], [0.5, 1.2], [0.9, 1.25], [1, 1.3]], vmin: 0.8, vmax: 1.6, calendar: 1,
    note: '"Reversible rusting": Fe + ½O₂ + H₂O ⇌ Fe(OH)₂. Very cheap and safe, around 100 hours of storage, but only ≈ 40–50 % round trip.' },
}
export const ocv = (chem: Chem, soc: number) => interp(CHEMS[chem].ocv, clamp(soc, 0, 1))
/** Constant-current discharge of a 100 Ah cell: terminal voltage = OCV − I·R (R scales inversely with capacity). */
export function dischargeCurve(chem: Chem, cRate: number, charge = false) {
  const c = CHEMS[chem], Ah = 100, I = cRate * Ah, Rcell = c.rOhmAh / Ah
  const sag = I * Rcell + (chem === 'feair' ? 0.2 + 0.05 * cRate : 0.012 * Math.log1p(cRate * 4))
  const pts: { x: number; y: number }[] = []
  for (let s = 0; s <= 1.0001; s += 0.01) {
    const soc = charge ? s : 1 - s
    pts.push({ x: s * 100, y: ocv(chem, soc) + (charge ? sag : -sag) })
  }
  return { pts, sag, heatW: I * I * Rcell }
}
export const TES_MEDIA = {
  salt: { label: 'Solar salt (60/40 NaNO₃/KNO₃)', cp: 1.5, rho: 1800, tMin: 290, tMax: 565, note: 'Freezes near 220–240 °C, so tanks and pipes must stay warm.' },
  water: { label: 'Water (unpressurised)', cp: 4.18, rho: 1000, tMin: 20, tMax: 95, note: 'Cheap and safe; limited to below boiling unless pressurised.' },
  sand: { label: 'Sand / particles', cp: 0.8, rho: 1600, tMin: 100, tMax: 900, note: 'Very cheap and stable to high temperature; harder to move heat in and out.' },
  concrete: { label: 'Concrete blocks', cp: 0.9, rho: 2300, tMin: 100, tMax: 400, note: 'Solid store with embedded pipes; slow heat transfer limits power.' },
} as const
export type Medium = keyof typeof TES_MEDIA
/** A cylindrical tank (height = diameter) losing heat through U·A: exponential approach to ambient. */
export function tank(medium: Medium, volume: number, Thot: number, Tcold: number, U: number, Tamb = 25) {
  const m = TES_MEDIA[medium]
  const r = Math.cbrt(volume / (2 * Math.PI))
  const area = 6 * Math.PI * r * r
  const C = m.rho * volume * m.cp * 1000 // J/K
  const energyMWh = (C * (Thot - Tcold)) / 3.6e9
  const tau = C / (U * area) // s
  const tempAfter = (days: number) => Tamb + (Thot - Tamb) * Math.exp((-days * 86400) / tau)
  const dailyLoss = (Thot - tempAfter(1)) / (Thot - Tcold)
  return { energyMWh, area, tauDays: tau / 86400, tempAfter, dailyLoss, radius: r }
}

