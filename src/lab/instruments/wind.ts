import {rotorCp,windPower} from '../../energy'
import {Experiment,acquire,knob,relax,switchAt} from './experiment'
import {check} from './types'

export class Wind extends Experiment {
  airspeed=0
  rotorSpeed=0
  private power=0
  constructor() {
    super('wind',[knob('speed','Fan speed',0,18,.25,5,'m/s',.53),knob('pitch','Blade pitch',0,18,1,3,'°',.7),
      switchAt('sweep','Sweep fan speed',.86),acquire])
  }
  checklist() {return [check('speed','Set tunnel fan',this.airspeed>=3),check('pitch','Check blade pitch',this.values.pitch>=0),this.observed()]}
  readout() {return ['WIND',`${this.airspeed.toFixed(1)} m/s`,`${Math.round(this.rotorSpeed*60/2/Math.PI)} rpm`,`${this.power.toFixed(2)} kW`]}
  protected apply(k:string,v:number) {
    super.apply(k,v)
    if(k==='acquire'&&v>.5&&!this.active) this.begin('Rotor power','kW')
  }
  tick(dt:number) {
    const v=this.values,sweep=this.active&&this.run?.parameters.sweep
    this.elapsed+=dt
    const target=sweep?Math.min(18,this.elapsed/6):v.speed
    this.airspeed=relax(this.airspeed,target,dt,2.8)
    const pitch=v.pitch, demanded=this.airspeed<3?0:7*Math.min(this.airspeed,11)/6*(1-.015*pitch)
    this.rotorSpeed=relax(this.rotorSpeed,demanded,dt,6)
    const lambda=this.rotorSpeed*6/Math.max(3,Math.min(this.airspeed,11))
    this.power=windPower(this.airspeed,12,lambda>.25?rotorCp(lambda,pitch):0)/1000
    if(!this.active||!this.run) return
    if(this.elapsed>=this.cursor) {
      this.run.points.push({x:this.airspeed,y:Math.max(0,this.power+this.gaussian(.035))})
      this.cursor+=1
    }
    if(this.elapsed>=(sweep?126:24)) this.end()
  }
}
