import {aldModel} from '../../deposition'
import type {Sample} from '../sample'
import {Experiment,acquire,knob,relax} from './experiment'
import {check,hinge,toggle} from './types'

export class ALD extends Experiment {
  pressure=101.3
  valveA=0
  valveB=0
  private currentCycle=0
  private withinCycle=0
  private thickness=0
  private flashA=0
  private flashB=0
  constructor() {
    super('ald',[
      hinge('lid','Reactor lid','Lid',-1.45,{target:'Lid_Target',initial:1}),
      toggle('pump','Vacuum pump','Pump_Btn',{target:'Pump_Target'}),
      toggle('vent','Vent reactor','Vent_Btn',{target:'Vent_Target'}),
      knob('cycles','ALD cycles',1,200,1,40,'',.51),knob('pulse','TMA pulse',4,120,2,36,'ms',.67),
      knob('purge','Purge time',.2,8,.1,5,'s',.83),
      hinge('a','TMA valve','Valve_A',1.1,{axis:'y'}),hinge('b','Water valve','Valve_B',1.1,{axis:'y'}),acquire
    ])
  }
  accepts(s:Sample) {return s.kind==='ald'&&this.values.lid>.8}
  removable() {return !this.active&&this.values.lid>.8}
  checklist() {
    const v=this.values
    return [check('sample','Load substrate',this.sample),check('lid','Close reactor lid',v.lid<.12),
      check('pump','Evacuate reactor',this.pressure<1),check('purge','Set pulse and purge',v.purge>0),this.observed()]
  }
  readout() {
    return ['ALD',this.message||(this.active?`Cycle ${this.currentCycle}/${this.run?.parameters.cycles}`:'Ready'),
      `${this.pressure.toFixed(2)} kPa`,`QCM ${(this.run?.points.at(-1)?.y??0).toFixed(2)} nm`]
  }
  protected apply(key:string,value:number) {
    super.apply(key,value)
    if(this.active&&(key==='lid'&&value>.12||key==='vent'&&value>.5)) this.interrupt('Acquisition interrupted')
    if(key!=='acquire'||value<.5||this.active) return
    const v=this.values
    if(!this.sample||v.lid>.12||v.vent) {this.message='Check lid and substrate';return}
    this.currentCycle=this.withinCycle=this.thickness=0
    const run=this.begin('QCM film thickness','nm',[0,v.cycles])
    run.parameters.pressureKPa=this.pressure
    run.points.push({x:0,y:0})
  }
  tick(dt:number) {
    const v=this.values
    const target=v.pump&&!v.vent&&v.lid<.15?.08:101.3
    this.pressure=relax(this.pressure,target,dt,target<1?8:3)
    if(!this.active||!this.run) {this.valveA=v.a;this.valveB=v.b;return}
    const p=this.run.parameters,pulse=p.pulse/1000, stopA=pulse, startB=pulse+p.purge,end=startB+.15+p.purge
    this.flashA=Math.max(0,this.flashA-dt)
    this.flashB=Math.max(0,this.flashB-dt)
    let remaining=dt
    while(remaining>1e-9&&this.active) {
      const before=this.withinCycle, step=Math.min(remaining,end-before)
      this.withinCycle+=step
      if(before<stopA) this.flashA=.26
      if(before<startB+.15&&this.withinCycle>=startB) this.flashB=.26
      remaining-=step
      if(this.withinCycle+1e-9<end) continue
      this.withinCycle=0
      const imperfect=this.pressure>.8?.67:1
      const model=aldModel({cycles:1,temperatureC:200,tmaPulse_s:pulse,h2oPulse_s:.15,purge1_s:p.purge,purge2_s:p.purge,surface:'native_oxide'})
      this.thickness+=model.thickness_nm*imperfect
      const qcm=Math.max(0,this.thickness+this.gaussian(.008+(1-imperfect)*.012))
      this.run.points.push({x:++this.currentCycle,y:qcm})
      if(this.currentCycle===p.cycles) {
        this.run.analysis={parasiticGrowth:model.cvdComponent_A}
        this.end(qcm)
      }
    }
    this.valveA=Number(this.active&&(this.flashA>0||v.a>.5))
    this.valveB=Number(this.active&&(this.flashB>0||v.b>.5))
  }
}
