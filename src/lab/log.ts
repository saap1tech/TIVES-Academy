export type Value = string | number | boolean | null
export type Snapshot = {
  values:Record<string,number>
  state:Record<string,Value>
  sample:{id:string,kind:string,label:string,height?:number,pressed?:boolean}|null
}
export type Pose = {station:string,position:number[],rotation:number[]}
export type LogKind = 'set'|'place'|'take'|'pick'|'put'|'event'|'snapshot'|'reset'|'peek'|'fault'
export type LogEntry = {
  sim:number, real:number, station:string, kind:LogKind, key:string, value:Value,
  snapshot:Snapshot, before?:Snapshot, pose?:Pose
}

export class EventLog {
  entries:LogEntry[]=[]
  private snapshots=new Map<string,number>()
  constructor(
    private time:()=>number,
    private pose:()=>Pose|undefined=()=>undefined,
    private now:()=>number=()=>performance.now()/1000
  ) {}
  append(station:string,kind:LogKind,key:string,value:Value,snapshot:Snapshot,before?:Snapshot) {
    const sim=this.time()
    const last=this.entries.at(-1)
    const pose=this.pose()
    const entry={sim,real:this.now(),station,kind,key,value,snapshot,before,pose:pose?.station===station?pose:undefined}
    // Coalesce intermediate pointer changes while retaining the starting state.
    if(kind==='set'&&last?.kind==='set'&&last.station===station&&last.key===key&&entry.real-last.real<.22) {
      entry.before=last.before
      this.entries[this.entries.length-1]=entry
    } else this.entries.push(entry)
    return entry
  }
  sample(station:string,snapshot:()=>Snapshot,interval=5) {
    const t=this.time()
    if(t-(this.snapshots.get(station)??-Infinity)<interval) return
    this.snapshots.set(station,t)
    this.append(station,'snapshot','state',null,snapshot())
  }
  since(index:number) {return this.entries.slice(index)}
}
