import type {EventLog, LogKind, Snapshot, Value} from '../log'
import type {Sample} from '../sample'

export type Point = {x:number, y:number}
export type Manipulator = 'click'|'hold'|'drag-linear'|'drag-rotary'
export type Control = {
  key:string, label:string, node:string, target?:string, kind:Manipulator,
  min:number, max:number, step:number, initial:number, unit?:string,
  axis?:'x'|'y'|'z', motion?:number, symbol?:string, position?:number[]
}
export const toggle = (key:string,label:string,node:string, options:Partial<Control> = {}): Control =>
  ({key,label,node,kind:'click',min:0,max:1,step:1,initial:0,...options})
export const dial = (key:string,label:string,node:string,min:number,max:number,step:number,initial:number,unit:string, options:Partial<Control> = {}): Control =>
  ({key,label,node,kind:'drag-rotary',min,max,step,initial,unit,axis:'z',motion:-4,...options})
export const slide = (key:string,label:string,node:string,axis:'x'|'y'|'z',motion:number,options:Partial<Control> = {}): Control =>
  toggle(key,label,node,{kind:'drag-linear',step:.025,axis,motion,...options})
export const hinge = (key:string,label:string,node:string,motion:number,options:Partial<Control> = {}): Control =>
  toggle(key,label,node,{kind:'drag-rotary',step:.025,axis:'x',motion,...options})

export type Check = {key:string, text:string, done:boolean}
export const check = (key:string,text:string,done:unknown): Check => ({key,text,done:Boolean(done)})
export type Run = {
  id:string, serial:number, sampleId:string|null, parameters:Record<string,number>,
  points:Point[], value:number|null, metric:string, unit:string, complete:boolean,
  domain?:[number,number], annotations?:{x:number,label:string}[], reference?:Point[],
  analysis?:Record<string, number>, currentTrace?:Point[]
}

export abstract class Instrument {
  values:Record<string,number>
  sample:Sample|null = null
  run:Run|null = null
  previous:Run|null = null
  message = ''
  private notice = ''
  log?:EventLog
  get event() {return this.notice}
  set event(key:string) {this.notify(key,this.run?.value??null)}
  protected notify(key:string,value:Value=null) {
    this.notice=key
    if(key) this.record('event',key,value)
  }
  serial = 0
  constructor(public id:string, public controls:Control[]) {
    this.values = Object.fromEntries(controls.map(c=>[c.key,c.initial]))
  }
  snapshot():Snapshot {
    const {sample,run}=this
    const source=this as unknown as Record<string,unknown>
    const active=typeof source.active==='boolean'?source.active:run?.complete===false
    const state:Record<string,Value>={message:this.message,active,serial:this.serial,
      result:run?.value??null,points:run?.points.length??0}
    for(const name of ['temperature','pressure','annealSeconds','elapsed','sharpness','angle','doorOpen','sealed','inserted','stageHeight','sampleHeight','referenceAge','rotorSpeed','cellTemperature','crystalResidue']) {
      const value=source[name]
      if(typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)) state[name]=value
    }
    if(typeof source.flow==='function') for(const gas of ['H2','Ar','CH4']) state['flow'+gas]=source.flow.call(this,gas)
    const prep=source.prep as Sample|null
    if(prep) {state.prepId=prep.id;state.pressed=!!prep.pressed;state.prepHeight=prep.height??null}
    if(sample) {
      state.fingerprints=sample.history.fingerprints??0
      state.airLeak=!!sample.history.airLeak
      state.ventTempC=sample.history.ventTempC??null
    }
    return {values:{...this.values},state,sample:sample?{id:sample.id,kind:sample.kind,label:sample.label,height:sample.height,pressed:sample.pressed}:null}
  }
  record(kind:LogKind,key:string,value:Value=null,before?:Snapshot) {
    this.log?.append(this.id,kind,key,value,this.snapshot(),before)
  }
  set(key:string,value:number) {
    const control=this.controls.find(c=>c.key===key)
    if(!control||!Number.isFinite(value)) return
    const next=Math.round(Math.min(control.max,Math.max(control.min,value))*1e6)/1e6
    const before=this.log?this.snapshot():undefined
    this.apply(key,next)
    if(before&&(before.values[key]!==this.values[key]||before.state.message!==this.message||control.kind==='hold'||control.kind==='click')) this.record('set',key,next,before)
  }
  protected apply(key:string,value:number) {this.values[key]=value}
  resetBlock() {
    const {state}=this.snapshot()
    if(state.active) return 'Finish or stop the run first'
    if(typeof state.temperature==='number'&&state.temperature>50) return 'Cool the instrument first'
    if(typeof state.pressure==='number'&&state.pressure<95) return 'Vent the chamber first'
    return ''
  }
  reset() {
    const blocked=this.resetBlock()
    if(blocked) {this.record('event','resetBlocked',blocked);return blocked}
    const before=this.snapshot()
    const {log,serial,controls,previous,run}=this
    const Fresh=this.constructor as new(id:string)=>Instrument
    Object.assign(this,new Fresh(this.id),{log,serial,controls,previous:run?.complete?run:previous})
    this.record('reset','bench',null,before)
    return ''
  }
  integrate(dt:number,capture=true) {
    this.tick(dt)
    if(capture) this.log?.sample(this.id,()=>this.snapshot())
  }
  start(metric:string,unit:string,domain?:[number,number]) {
    if (this.run?.complete) this.previous = this.run
    this.run = {id:this.id,serial:++this.serial,sampleId:this.sample?.id ?? null,parameters:{...this.values},
      points:[], value:null, metric, unit, complete:false, domain}
    this.message = ''
    this.event = 'started'
    return this.run
  }
  finish(value:number|null) {
    if (!this.run) return
    this.run.value = value
    this.run.complete = true
    this.event = 'measured'
  }
  place(sample:Sample) {
    if(this.sample || !this.accepts(sample)) return false
    this.sample = sample
    this.record('place','socket',sample.id)
    return true
  }
  take() {
    if(!this.removable()) return null
    const sample = this.sample
    this.sample = null
    if(sample) this.record('take','socket',sample.id)
    return sample
  }
  accepts(_sample:Sample) {return false}
  removable() {return true}
  readout():string[] {return [this.message || (this.run?.complete ? 'Complete' : this.run ? 'Acquiring…' : 'Ready')]}
  abstract checklist():Check[]
  abstract tick(dt:number):void
}
