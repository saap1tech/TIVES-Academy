import {normal,randomSource} from '../noise'
import type {Sample} from '../sample'
import {Instrument,check,dial,slide,toggle} from './types'

export class SEM extends Instrument {
  pressure=101.3
  particles:{x:number,y:number,diameter:number}[]=[]
  measurements:number[]=[]
  private first:{x:number,y:number}|null=null
  private quickScan=0
  constructor() {
    super('sem',[
      slide('door','Vacuum chamber','Door','z',.28,{target:'Door_Target',initial:1}),
      toggle('pump','Vacuum pump','Pump_Btn'),
      toggle('vent','Vent chamber','Vent_Btn'),
      dial('mag','Magnification','Magnification_Knob',20,200,5,80,'k×',{position:[.87,1.19,.46]}),
      dial('focus','Focus','Focus_Knob',0,1,.01,.3,'',{position:[.72,1.19,.46]}),
      dial('stig','Stigmation','Stigmation_Knob',0,1,.01,.26,'',{position:[.57,1.19,.46]}),
      toggle('scan','Scan field','Acquire_Switch',{position:[1.04,1.19,.46]})
    ])
  }
  get field() {return 127000/this.values.mag}
  get median() {return this.sample?.size || 45}
  get quality() {return Math.exp(-((this.values.focus-.63)**2+(this.values.stig-.48)**2)*16)}
  get caliperStart() {return this.first}
  accepts(s:Sample) {return s.kind==='sem'&&this.values.door>.7}
  removable() {return this.values.door>.7}
  checklist() {return [check('sample','Mount specimen disk',this.sample),check('door','Close chamber door',this.values.door<.15),
    check('pump','Evacuate chamber',this.pressure<.15),check('focus','Focus and stigmate',this.quality>.88),
    check('scan','Scan particle field',this.particles.length),check('screen','Measure twenty particles',this.measurements.length>=20)]}
  readout() {return ['SEM',this.message||`${this.pressure.toFixed(2)} kPa`,`${this.values.mag} k×`]}
  protected apply(k:string,v:number) {
    if(k==='scan') {
      if(!this.sample||this.pressure>.15||this.values.door>.15) {
        this.message='Check chamber vacuum'
        return
      }
      this.quickScan=6
      this.message='Raster scanning'
      this.first=null
      return
    }
    super.apply(k,v)
    if(k==='mag') {
      this.particles=[]
      this.first=null
    }
  }
  tick(dt:number) {
    const target=this.values.pump && !this.values.vent && this.values.door<.15?.035:101.3
    this.pressure=target+(this.pressure-target)*Math.exp(-dt/(target<1?7:3))
    if(this.quickScan<=0) return
    if(this.values.door>.15||this.pressure>.15) {this.quickScan=0;this.message='Scan interrupted';return}
    this.quickScan-=dt
    if(this.quickScan>0) return
    if(!this.run || this.run.sampleId!==this.sample?.id) {
      this.measurements=[]
      this.start('Mean measured diameter','nm')
    }
    const rng=randomSource(841+Math.round(this.values.mag)*41)
    const count=Math.max(12,Math.min(185,Math.round((this.field/150)**2)))
    this.particles=Array.from({length:count},()=>({x:.04+.92*rng(),y:.05+.70*rng(),diameter:this.median*Math.exp(normal(rng)*Math.log(1.35))}))
    this.message=''
  }
  measure(x:number,y:number) {
    if(!this.particles.length||y>.8||!this.run) return
    if(!this.first) {this.first={x,y};return}
    const diameter=Math.hypot((x-this.first.x)*this.field,(y-this.first.y)*this.field*.64)
    this.first=null
    if(diameter<2||diameter>300) {this.message='Check calliper endpoints';return}
    this.measurements.push(diameter)
    const bins=Array.from({length:25},(_,i)=>({x:5+i*10,y:100*this.measurements.filter(v=>Math.min(24,Math.floor(v/10))===i).length/this.measurements.length}))
    this.run.points=bins
    this.run.value=this.measurements.reduce((sum,v)=>sum+v,0)/this.measurements.length
    this.run.analysis={measurements:this.measurements.length}
    if(this.measurements.length===20) {
      const s=Math.log(1.35)
      this.run.reference=bins.map(({x})=>({x,y:1000*Math.exp(-.5*(Math.log(x/this.median)/s)**2)/(x*s*Math.sqrt(2*Math.PI))}))
      this.finish(this.run.value)
    }
  }
}
