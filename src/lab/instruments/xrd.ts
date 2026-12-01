import {displacementShift, xrdIntensity, xrdWidth, zincite} from '../../equations'
import {counted, randomSource} from '../noise'
import {type Sample} from '../sample'
import {Instrument, check, dial, slide, toggle} from './types'

export class XRD extends Instrument {
  prep:Sample|null = null
  heightOffset = 0
  get stageHeight() {return (this.sample?.height??0)+this.heightOffset+this.values.zero}
  active = false
  angle = 25
  private dwell = 0
  private index = 0
  private rng = randomSource(1)
  constructor() {
    super('xrd',[
      toggle('press','Press powder','Press_Target',{kind:'hold',position:[-.93,1.16,.42]}),
      slide('flatten','Flatten glass slide','Glass_Slide','x',.31,{position:[-.72,1.08,.51]}),
      slide('left','Left enclosure door','Door_L','x',-.52,{initial:1}),
      slide('right','Right enclosure door','Door_R','x',.52,{initial:1}),
      dial('kv','Generator voltage','Voltage_Knob',0,45,1,0,'kV',{position:[.38,1.18,.52]}),
      dial('ma','Tube current','Current_Knob',0,40,1,0,'mA',{position:[.53,1.18,.52]}),
      dial('from','Start angle','Start_Knob',25,50,1,25,'°',{position:[-.21,1.18,.52]}),
      dial('to','End angle','End_Knob',30,75,1,75,'°',{position:[-.06,1.18,.52]}),
      dial('step','Angular step','Step_Knob',.02,.25,.01,.10,'°',{position:[.09,1.18,.52]}),
      dial('dwell','Time per step','Dwell_Knob',.2,5,.1,1,'s',{position:[.23,1.18,.52]}),
      dial('zero','Stage height trim','Stage_Trim_Knob',-.6,.6,.02,0,'mm',{position:[.90,1.18,.52]}),
      toggle('shutter','X-ray shutter','Shutter_Switch',{position:[.7,1.18,.52],axis:'x',motion:.45})
    ])
  }
  get doorOpen() {return Math.max(this.values.left,this.values.right)>.11}
  prepare(s:Sample) {
    if(this.prep || s.kind!=='zno' || s.pressed) return false
    this.prep=s
    this.values.flatten=0
    this.record('place','prep',s.id)
    return true
  }
  takePrep() {
    const s=this.prep?.pressed?this.prep:null
    if(s) {this.prep=null;this.record('take','prep',s.id)}
    return s
  }
  accepts(s:Sample) {return s.kind==='zno' && !!s.pressed && this.doorOpen}
  removable() {return this.doorOpen&&!this.active}
  checklist() {
    return [check('press','Press ZnO powder',this.prep?.pressed||this.sample),check('flatten','Level powder surface',(this.prep??this.sample)?.height!<.04),
      check('sample','Mount powder holder',this.sample),check('left','Close both doors',!this.doorOpen),check('kv','Energize X-ray tube',this.values.kv>=20&&this.values.ma>=5),
      check('shutter','Sweep diffraction angle',this.run?.complete)]
  }
  protected apply(key:string,value:number) {
    if(key==='press' && value>=.8 && this.prep && !this.prep.pressed) {
      this.prep.pressed=true
      this.prep.height=.48
    }
    if(key==='flatten' && this.prep?.pressed) this.prep.height=Math.min(this.prep.height??.48,.48*(1-value)**2)
    if(key==='shutter' && value>.5 && !this.active) {
      const v=this.values
      if(!this.sample || this.doorOpen || v.kv<20 || v.ma<5 || v.from>=v.to) {
        if(this.doorOpen) this.record('event','shutterOpenDoor')
        this.message=!this.sample?'Mount powder holder':this.doorOpen?'Door interlock open':v.from>=v.to?'Check angle range':'Generator standby'
        return
      }
      const {size,strain}=this.sample
      const height=this.stageHeight
      const run=this.start('Peak center (101)','°',[25,75])
      Object.assign(run.parameters,{sizeNm:size,strainPercent:strain,heightMm:height})
      run.annotations=zincite.map(({angle,label})=>({x:angle+displacementShift(angle,height??0),label:`(${label})`}))
      this.angle=v.from
      this.index=this.dwell=0
      this.rng=randomSource(3163+this.serial*401)
      this.active=true
    }
    super.apply(key,value)
    if(this.active && (this.doorOpen || this.values.shutter<.5 || this.values.kv<20 || this.values.ma<5)) {
      this.active=false
      this.values.shutter=0
      this.message=this.doorOpen?'Door tripped shutter':'Shutter closed'
      this.event='interlock'
      if(this.doorOpen) this.record('event','shutterTrip')
      this.run=null
    }
  }
  readout() {
    return ['XRD',this.active?`2θ ${this.angle.toFixed(2)}°`:this.message||'Shutter closed',`${this.values.kv} kV · ${this.values.ma} mA`]
  }
  tick(dt:number) {
    if(!this.active || !this.run) return
    const p=this.run.parameters
    this.dwell+=dt
    const exposure=p.dwell*p.kv*p.ma/65
    while(this.dwell+1e-9>=p.dwell && this.active) {
      this.dwell=Math.max(0,this.dwell-p.dwell)
      this.angle=Math.min(p.to,p.from+this.index++*p.step)
      const ideal=xrdIntensity(this.angle,p.sizeNm,p.strainPercent,p.heightMm)
      this.run.points.push({x:this.angle,y:counted(ideal,exposure,this.rng)})
      if(this.angle>=p.to) {
        this.active=false
        this.values.shutter=0
        const nominal=zincite[2].angle
        const center=nominal+displacementShift(nominal,p.heightMm)
        const near=this.run.points.filter(pt=>Math.abs(pt.x-center)<.45)
        const peak=near.reduce<typeof near[number]|null>((best,pt)=>!best||pt.y>best.y?pt:best,null)
        const profile=this.run.points.filter(pt=>Math.abs(pt.x-center) < 1.3)
        const crossing=(samples:typeof profile)=>{
          for(let j=1;j<samples.length;j++) if(samples[j].y<peak!.y/2) {
            const [a,b]=[samples[j-1],samples[j]]
            return a.x+(b.x-a.x)*(peak!.y/2-a.y)/(b.y-a.y)
          }
          return NaN
        }
        if(peak) {
          const low=crossing(profile.filter(pt=>pt.x<=peak.x).reverse())
          const high=crossing(profile.filter(pt=>pt.x>=peak.x))
          this.run.analysis={expectedWidth:xrdWidth(nominal,p.sizeNm,p.strainPercent).fwhm}
          if(Number.isFinite(high-low)) this.run.analysis.trueFwhm=high-low
        }
        this.finish(peak?.x??null)
      }
    }
  }
}
