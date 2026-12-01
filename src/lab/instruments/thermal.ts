import {tank} from '../../energy'
import {Experiment,acquire,knob,relax} from './experiment'
import {check,hinge,slide} from './types'

export class Thermal extends Experiment {
  upper=85
  lower=78
  constructor() {
    super('thermal',[
      slide('insulation','Insulation jacket','Insulation_Jacket','y',-.55),
      hinge('lid','Tank lid','Tank_Lid',1.36),slide('probe','Thermocouple depth','Thermocouple','y',-.36),
      knob('days','Storage interval',.005,14,.005,.04,'d',.79),acquire
    ])
  }
  get temperature() {return this.upper+(this.lower-this.upper)*this.values.probe}
  resetBlock() {return this.active?'Finish the cooling run first':''}
  checklist() {return [check('lid','Close tank lid',this.values.lid<.1),check('insulation','Fit insulation jacket',this.values.insulation>.9),
    check('probe','Position thermocouple',true),this.observed()]}
  readout() {return ['THERMAL',`${this.temperature.toFixed(2)} °C`,`${(this.elapsed/86400).toFixed(3)} d`,
    this.values.probe>.5?'Bottom probe':'Top probe']}
  protected apply(k:string,v:number) {
    super.apply(k,v)
    if(k==='acquire'&&v>.5&&!this.active) {
      this.upper=85;this.lower=78
      const r=this.begin('Probe water temperature','°C',[0,this.values.days])
      r.points.push({x:0,y:this.temperature})
    }
  }
  tick(dt:number) {
    if(!this.active||!this.run) return
    const v=this.values,duration=this.run.parameters.days*86400
    const step=Math.min(dt,duration-this.elapsed)
    const transfer=3-2.8*v.insulation
    const tau=tank('water',1,85,25,transfer).tauDays*86400
    const mixing=.35*(this.upper-this.lower)*step/tau
    this.upper=relax(this.upper-mixing,25,step,tau/(1+3*v.lid))
    this.lower=relax(this.lower+mixing,25,step,tau*1.2)
    this.elapsed+=step
    if(this.elapsed>=duration*this.cursor/200||this.elapsed>=duration) {
      this.run.points.push({x:this.elapsed/86400,y:this.temperature+this.gaussian(.016)})
      this.cursor=Math.floor(this.elapsed/duration*200)+1
    }
    if(this.elapsed>=duration) {
      this.run.analysis={top:this.upper,bottom:this.lower}
      this.end()
    }
  }
}
