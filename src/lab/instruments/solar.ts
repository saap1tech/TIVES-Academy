import {pointOfPV} from '../../energy'
import {Experiment,acquire,knob,relax,switchAt} from './experiment'
import {check,slide} from './types'

export class Solar extends Experiment {
  irradiance=0
  moduleTemperature=25
  loadCurrent=0
  constructor() {
    super('solar',[
      switchAt('lamp','Lamp switch',.49),knob('irradiance','Lamp irradiance',200,1000,10,800,'W/m²',.69),
      slide('shade','Shade card','Shade_Card','x',.65),knob('sweep','Sweep duration',3,30,1,12,'s',.84),acquire
    ])
  }
  checklist() {return [
    check('lamp','Warm lamp',this.irradiance>this.values.irradiance*.9),
    check('shade','Set shade card',true),this.observed('Record load sweep')
  ]}
  readout() {return ['PV',`${this.irradiance.toFixed(0)} W/m²`,`${this.moduleTemperature.toFixed(1)} °C`,`${this.loadCurrent.toFixed(2)} A`]}
  protected apply(k:string,v:number) {
    super.apply(k,v)
    if(k==='acquire'&&v>.5&&!this.active) this.begin('Peak power','W').currentTrace=[]
  }
  tick(dt:number) {
    const v=this.values
    this.irradiance=relax(this.irradiance,v.lamp?v.irradiance:0,dt,8)
    this.moduleTemperature=relax(this.moduleTemperature,25+this.irradiance*.030,dt,85)
    if(!this.active||!this.run) return
    this.elapsed+=dt
    const duration=this.run.parameters.sweep
    const end=Math.min(120,Math.floor(this.elapsed/duration*120))
    while(this.cursor<=end) {
      const fraction=this.cursor++/120
      const p=pointOfPV({G:this.irradiance,Tc:this.moduleTemperature,Rs:.3,Rsh:800,shade:v.shade},fraction)
      this.loadCurrent=p.i
      if(p.v>=0) {
        const x=Math.max(0,p.v+this.gaussian(.009))
        this.run.points.unshift({x,y:Math.max(0,p.p+this.gaussian(.14))})
        this.run.currentTrace!.unshift({x,y:Math.max(0,p.i+this.gaussian(.006))})
      }
    }
    if(this.cursor>120) {
      this.run.analysis={moduleTemperature:this.moduleTemperature,irradiance:this.irradiance}
      this.end(Math.max(0,...this.run.points.map(p=>p.y)))
    }
  }
}
