import type {Run} from './instruments/types'

export type Note=Run & {version:2,at:string,controls?:string[]}
const legacyKeys:Record<string,string[]>={cvd:['setpoint','minutes'],ald:['cycles','pulse'],xrd:['sizeNm','strainPercent'],
  raman:['growthC','ch4_sccm'],sem:['medianNm','mag'],ftir:['hydration','acetate'],uvvis:['gap','tail'],
  solar:['irradiance','shade'],wind:['speed','pitch'],battery:['rate','capacity'],thermal:['days','transfer']}
export function migrateRuns(records:unknown):Note[] {
  if(!Array.isArray(records)) return []
  return records.flatMap((n,i)=>{
    if(!n || !legacyKeys[n.id]) return []
    if(n.version===2 && n.parameters && typeof n.parameters==='object' && Array.isArray(n.points)) return [n]
    if(!Array.isArray(n.values)||!n.values.every(Number.isFinite)||!Number.isFinite(n.value)) return []
    const parameters=Object.fromEntries(n.values.map((v:number,j:number)=>[legacyKeys[n.id][j]||'control'+(j+1),v]))
    if(n.id==='solar'&&parameters.shade!=null) parameters.shade/=100
    if(n.id==='battery'&&parameters.capacity!=null) parameters.capacity=100-parameters.capacity
    return [{version:2,id:n.id,serial:-1-i,at:n.at,controls:n.controls,parameters,sampleId:null,
      points:[],complete:true,metric:n.metric,value:n.value,unit:n.unit}]
  })
}
