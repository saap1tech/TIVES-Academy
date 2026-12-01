import type {GrapheneRecipe} from '../deposition'

export const powders = [
  {label:'ZnO · 300 °C', size:12, strain:.04},
  {label:'ZnO · 500 °C', size:28, strain:.04},
  {label:'ZnO · 700 °C', size:60, strain:.04},
  {label:'ZnO · ball-milled', size:28, strain:.3}
]

export type Sample = {
  id: string
  kind: string
  label: string
  history: GrapheneRecipe
  size?: number
  strain?: number
  gap?: number
  tail?: number
  height?: number
  pressed?: boolean
  coverage?: number
}
export const recipe = () => ({growthC:25,time_min:0,ch4_sccm:0,h2_sccm:0,annealed:false})
export function specimen(kind: string, label: string, details: Partial<Sample> = {}): Sample {
  return {id:globalThis.crypto.randomUUID(), kind, label, history:recipe(), ...details}
}

export function saveSample(sample: Sample) {
  try {
    const old: Sample[] = JSON.parse(localStorage.getItem('fahim.samples') || '[]')
    localStorage.setItem('fahim.samples', JSON.stringify([sample,...old.filter(s=>s.id!==sample.id)].slice(0,30)))
    return true
  } catch { return false }
}

export function storedSamples():Sample[] {
  try {
    const samples:Sample[]=JSON.parse(localStorage.getItem('fahim.samples')||'[]')
    return Array.isArray(samples)?samples.filter(s=>s?.id&&s.history):[]
  } catch {return []}
}

export function loadFoilRack() {
  const foils=storedSamples().filter(s=>s.kind==='graphene-on-Cu')
  try {
    const ids=JSON.parse(localStorage.getItem('fahim.foilRack')??'null')
    if(Array.isArray(ids)) return Array.from({length:4},(_,i)=>foils.find(sample=>sample.id===ids[i])??null)
  } catch {}
  return Array.from({length:4},(_,i)=>foils[i]??null)
}

export function saveFoilRack(slots:(Sample|null)[]) {
  try {
    localStorage.setItem('fahim.foilRack',JSON.stringify(slots.map(sample=>sample?.id??null)))
  } catch {}
}
