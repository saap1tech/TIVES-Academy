import {ocv} from '../../energy'
import type {Sample} from '../sample'
import {Experiment,acquire,clamp,knob,relax,switchAt} from './experiment'
import {check} from './types'

export class Battery extends Experiment {
  cellTemperature=25
  voltage=3.55
  private capacity=0
  private polarization=0
  private rest=0
  constructor() {
    super('battery',[
      switchAt('reverse','Reverse terminals',.32),switchAt('connect','Test load',.49),
      knob('rate','Discharge rate',.1,5,.1,1,'C',.68),knob('capacity','Discharge limit',1,100,1,50,'Ah',.83),acquire
    ])
  }
  accepts(s:Sample) {return s.kind==='battery'&&!this.values.connect}
  removable() {return !this.active&&!this.values.connect}
  checklist() {return [check('sample','Load LFP cell',this.sample),check('connect','Connect tester load',this.values.connect),
    check('reverse','Check correct polarity',!this.values.reverse),this.observed()]}
  readout() {return ['LFP',this.message||`${this.voltage.toFixed(3)} V`,`${this.capacity.toFixed(2)} Ah`,`${this.cellTemperature.toFixed(1)} °C`]}
  protected apply(k:string,v:number) {
    super.apply(k,v)
    if(k==='acquire'&&v>.5&&!this.active) {
      if(!this.sample||!this.values.connect) {this.message='Connect cell and load';return}
      if(this.values.reverse) {this.message='Reverse polarity fault';this.record('event','reversePolarity');return}
      this.capacity=this.rest=0
      this.begin('Terminal voltage at cut-off','V')
    }
    if(k==='reverse'&&v>.5) {this.interrupt('Reverse polarity fault');this.record('event','reversePolarity')}
  }
  tick(dt:number) {
    const v=this.values
    const loaded=this.active&&this.rest===0&&v.connect&&this.capacity<this.run!.parameters.capacity
    const rate=loaded?v.rate:0
    this.capacity=Math.min(this.run?.parameters.capacity??100,this.capacity+rate*dt/36)
    this.polarization=relax(this.polarization,rate?.012*Math.log1p(rate*4):0,dt,30)
    this.cellTemperature=relax(this.cellTemperature,25+rate**2*1.7,dt,480)
    this.voltage=ocv('lfp',1-this.capacity/100)-rate*.06-this.polarization
    if(!this.active||!this.run) return
    if(loaded&&this.capacity>=this.cursor) {
      this.run.points.push({x:this.capacity,y:this.voltage+this.gaussian(.0018)})
      this.cursor=this.capacity+.5
    }
    if(this.rest===0&&(!loaded||this.capacity>=this.run.parameters.capacity||this.voltage<2.5)) {
      this.rest=Number.EPSILON
      this.run.analysis={cutoffVoltage:this.voltage}
      this.run.points.push({x:this.capacity,y:this.voltage})
    }
    if(this.rest>0) {
      this.rest+=dt
      this.message='Voltage relaxing'
      if(this.rest>=120) {
        this.run.analysis={...this.run.analysis,restVoltage:this.voltage,cellTemperature:this.cellTemperature}
        this.message='Load released'
        this.end(this.run.analysis.cutoffVoltage)
      }
    }
  }
}
