import type {LogEntry,Snapshot} from '../log'
import type {Targets} from './schema'

type Op='<'|'<='|'='|'>='|'>'
type Predicate=((entry:LogEntry,targets:Targets)=>boolean)&{station?:string}
const compare:Record<Op,(a:number,b:number)=>boolean>={
  '<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'=':(a,b)=>a===b,'>=':(a,b)=>a>=b,'>':(a,b)=>a>b
}
export const reached=(key:string,op:Op,value:number|string,station?:string):Predicate=>Object.assign((entry:LogEntry,targets:Targets)=>{
  if(station&&station!==entry.station) return false
  const actual=entry.snapshot.state[key]??entry.snapshot.values[key]
  const expected=typeof value==='string'?targets[value]:value
  return typeof actual==='number'&&Number.isFinite(expected)&&compare[op](actual,expected)
},{station})
export const event=(key:string,station?:string):Predicate=>Object.assign(
  (entry:LogEntry)=>entry.kind==='event'&&entry.key===key&&(!station||entry.station===station),{station}
)
export const before=(log:LogEntry[],a:Predicate,b:Predicate,targets:Targets={})=>{
  const firstB=log.findIndex(e=>b(e,targets))
  return firstB>=0&&log.slice(0,firstB).some(e=>a(e,targets))
}
export const never=(log:LogEntry[],condition:Predicate,targets:Targets={})=>!log.some(e=>condition(e,targets))
export function held(log:LogEntry[],condition:Predicate,seconds:number,targets:Targets={}) {
  let start:number|null=null
  for(const e of log) {
    if(condition.station&&e.station!==condition.station) continue
    if(!condition(e,targets)) {start=null;continue}
    start??=e.sim
    if(e.sim-start>=seconds) return true
  }
  return false
}
export const within=(actual:number|undefined,truth:number|null|undefined,tolerance:number)=>
  Number.isFinite(actual)&&Number.isFinite(truth)&&Math.abs(actual!-truth!)<=tolerance+1e-9
export const flag=(snapshot:Snapshot,key:string)=>Boolean(snapshot.state[key]??snapshot.values[key])
