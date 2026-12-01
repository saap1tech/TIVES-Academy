import {counted,normal,randomSource} from '../noise'
import {Instrument,check,dial,toggle,type Control} from './types'

export const bench=(x:number,y=1.18,z=.52)=>[x,y,z]
export const knob=(key:string,label:string,min:number,max:number,step:number,initial:number,unit:string,x:number) =>
  dial(key,label,key+'_Knob',min,max,step,initial,unit,{position:bench(x)})
export const switchAt=(key:string,label:string,x:number,options:Partial<Control>={}) =>
  toggle(key,label,key+'_Switch',{position:bench(x),...options})
export const acquire=switchAt('acquire','Start acquisition',1)
export const clamp=(x:number,min=0,max=100)=>Math.min(max,Math.max(min,x))
export const relax=(value:number,target:number,dt:number,tau:number)=>target+(value-target)*Math.exp(-dt/tau)

export abstract class Experiment extends Instrument {
  active=false
  elapsed=0
  protected cursor=0
  protected rng=randomSource(1)
  protected begin(metric:string,unit:string,domain?:[number,number]) {
    this.elapsed=this.cursor=0
    this.active=true
    const run=this.start(metric,unit,domain)
    this.rng=randomSource(2293+this.serial*137)
    return run
  }
  protected end(value:number|null=this.run?.points.at(-1)?.y??null) {
    this.active=false
    this.finish(value)
  }
  protected interrupt(message:string) {
    if(!this.active) return
    this.active=false
    this.message=message
    this.event='interlock'
    this.run=null
  }
  protected gaussian(magnitude:number) {return normal(this.rng)*magnitude}
  protected count(value:number,exposure:number) {return counted(value,exposure,this.rng)}
  protected observed(text='Record instrument signal') {return check('acquire',text,this.run?.complete)}
  resetBlock() {return this.active?'Finish or stop the run first':super.resetBlock()}
}
