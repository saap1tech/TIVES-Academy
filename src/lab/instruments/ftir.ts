import {infraredTransmission} from '../../equations'
import type {Sample} from '../sample'
import {Experiment,acquire,clamp,knob,switchAt} from './experiment'
import {check,dial,hinge} from './types'

export class FTIR extends Experiment {
  crystalResidue=.27
  referenceAge=0
  private background=false
  private backgroundResidue=0
  private calibration=0
  private scans=0
  constructor() {
    super('ftir',[
      switchAt('clean','Clean ATR crystal',-.8,{kind:'hold'}),switchAt('background','Scan background',-.62),
      hinge('arm','ATR clamp','ATR_Arm',-1.15,{target:'Arm_Target',initial:1}),
      dial('torque','Clamp torque','ATR_Knob',0,1,.025,0,''),
      knob('humidity','Room humidity',20,90,5,45,'%',.53),knob('scans','FTIR scans',1,64,1,8,'',.72),acquire
    ])
  }
  accepts(s:Sample) {return s.kind==='ftir'&&this.values.arm>.8}
  removable() {return !this.active&&this.values.arm>.8}
  take() {
    const sample=super.take()
    if(sample) this.crystalResidue=Math.min(1,this.crystalResidue+.25)
    return sample
  }
  checklist() {return [
    check('clean','Clean ATR crystal',this.crystalResidue<.08),check('background','Scan clean background',this.background),
    check('sample','Mount sample',this.sample),check('torque','Tighten sample clamp',this.values.arm<.12&&this.values.torque>.55),this.observed()
  ]}
  readout() {return ['FTIR',this.message||(this.active?`Scan ${this.scans+1}/${this.run!.parameters.scans}`:'Ready'),
    `Torque ${Math.round(100*this.values.torque)}%`]}
  protected apply(key:string,value:number) {
    super.apply(key,value)
    if(key==='clean'&&value>.8&&!this.sample) {this.crystalResidue=0;this.message='Crystal clean'}
    if(key==='background'&&value>.5&&!this.active) {
      this.calibration=8
      this.message='Measuring background'
    }
    if(key==='arm'&&value>.25&&this.active) this.interrupt('ATR opened')
    if(key!=='acquire'||value<.5||this.active) return
    if(!this.sample||this.values.arm>.12) {this.message='Mount and close ATR';return}
    this.begin('O–H transmittance','%')
    this.scans=0
  }
  tick(dt:number) {
    if(this.background) this.referenceAge+=dt
    if(this.calibration>0) {
      this.calibration-=dt
      if(this.calibration<=0) {
        this.background=true
        this.referenceAge=0
        this.backgroundResidue=this.crystalResidue+(this.sample?.size??0)/115
        this.message=this.sample?'Sample in background':'Background stored'
      }
    }
    if(!this.run||!this.active||!this.sample) return
    this.elapsed+=dt
    const p=this.run.parameters
    while(this.elapsed>=4&&this.active) {
      this.elapsed-=4
      const count=++this.scans, old=this.run.points
      const contact=.12+.88*this.values.torque
      const drift=(p.humidity/45)*Math.min(1,this.referenceAge/240)
      const residue=this.crystalResidue-.25*this.backgroundResidue
      this.run.points=Array.from({length:451},(_,i)=>{
        const x=4000-i*8
        const transmission=infraredTransmission(x,this.sample?.size??40,this.sample?.strain??20)
        const ghost=16*residue*Math.exp(-(((x-2920)/90)**2))+8*drift*Math.exp(-(((x-3420)/240)**2))
        const y=clamp(100-(100-transmission)*contact-ghost-(this.background?0:4)+this.gaussian(1.8))
        return {x,y:((old[i]?.y??0)*(count-1)+y)/count}
      })
      if(count===p.scans) this.end(this.run.points.find(pt=>Math.abs(pt.x-3420)<=4)?.y??null)
    }
  }
}
