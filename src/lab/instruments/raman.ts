import {grapheneModel} from '../../deposition'
import {counted, randomSource} from '../noise'
import {saveSample, type Sample} from '../sample'
import {Instrument, check, dial, hinge, toggle, type Point} from './types'

const bands = [{x:1350,label:'D'},{x:1582,label:'G'},{x:2680,label:'2D'}]

export class Raman extends Instrument {
  active = false
  elapsed = 0
  scans = 0
  private rng = randomSource(1)
  private ideal:Point[] = []
  private totals:number[] = []
  private gain = 1
  private exposure = 1
  private attainedFocus = false
  constructor() {
    super('raman',[
      toggle('goggles','Wear laser goggles','Goggles_Target',{position:[-.91,1.15,.5]}),
      hinge('lid','Laser enclosure','Lid',-1.32,{initial:1,target:'Lid_Target'}),
      dial('focus','Microscope focus','Focus_Knob',0,1,.01,.18,''),
      dial('power','Laser power','Power_Knob',1,20,.25,4,'mW'),
      dial('scans','Accumulations','Scans_Knob',1,20,1,4,''),
      toggle('acquire','Acquire spectrum','Acquire_Switch')
    ])
  }
  get sharpness() {return Math.exp(-.5*((this.values.focus-.62)/.12)**2)}
  accepts(s:Sample) {return this.values.lid>.8 && ['copper','graphene-on-Cu','reference-graphene'].includes(s.kind)}
  removable() {return !this.active && this.values.lid>.8}
  checklist() {
    return [check('goggles','Wear laser goggles',this.values.goggles),check('sample','Mount foil sample',this.sample),
      check('focus','Focus microscope',this.sharpness>.85||this.attainedFocus),check('lid','Close laser enclosure',this.values.lid<.12),
      check('acquire','Acquire Raman spectrum',this.run?.complete)]
  }
  readout() {
    return ['Raman',this.message || (this.active?`Accumulation ${this.scans+1}/${this.run!.parameters.scans}`:'Microscope'),`${this.values.power.toFixed(1)} mW`]
  }
  protected apply(key:string,value:number) {
    if(key==='acquire') {
      if(this.active) return
      if(!this.values.goggles) this.record('event','laserPPE',null)
      if(!this.sample || this.values.lid>.12 || !this.values.goggles) {
        this.message=!this.sample?'Mount a sample':this.values.lid>.12?'Enclosure open':'Check laser goggles'
        return
      }
      this.gain=this.sharpness
      this.attainedFocus=this.gain>.85
      const run=this.start('2D / G height','')
      run.annotations=bands
      run.analysis={sharpness:this.gain}
      this.ideal=grapheneModel(this.sample.history).raman
      this.totals=new Array(this.ideal.length).fill(0)
      this.rng=randomSource(179+this.serial*131)
      this.exposure=120*Math.max(1,run.parameters.power)
      this.scans=this.elapsed=0
      this.active=true
      return
    }
    super.apply(key,value)
    if(this.active && (key==='lid'&&value>.12||key==='goggles'&&value<.5)) {
      this.active=false
      this.message='Laser interlock open'
      if(key==='goggles') this.record('event','laserPPE')
      this.event='interlock'
      this.run=null
    }
  }
  tick(dt:number) {
    if(!this.active || !this.run || !this.sample) return
    this.elapsed+=dt
    const {power,scans}=this.run.parameters
    if(power>12 && this.elapsed+this.scans*12>=6 && !this.sample.history.burned) {
      this.sample.history.burned=true
      this.ideal=grapheneModel(this.sample.history).raman
      saveSample(this.sample)
    }
    if(this.elapsed < 12) return
    this.elapsed-=12
    this.scans++
    this.run.points=this.ideal.map(({x,y},i)=>{
      this.totals[i]+=counted(.03+(y-.03)*this.gain, this.exposure,this.rng)
      return {x,y:this.totals[i]/this.scans}
    })
    if(this.scans>=scans) {
      this.active=false
      const peak=(center:number)=>Math.max(0,...this.run!.points.filter(p=>Math.abs(p.x-center)<=26).map(p=>p.y-.03))
      const g=peak(1582),twoD=peak(2680)
      this.run.analysis={...this.run.analysis,g,twoD,d:peak(1350)}
      this.finish(g>.065 ? twoD/g : null)
    }
  }
}
