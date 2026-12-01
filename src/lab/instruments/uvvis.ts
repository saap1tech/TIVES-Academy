import {reflectance} from '../../equations'
import type {Sample} from '../sample'
import {Experiment,acquire,clamp,relax,switchAt} from './experiment'
import {check,hinge} from './types'

export class UVVis extends Experiment {
  referenceAge=Infinity
  lamp=0
  private referenceGain=1
  private countdown=0
  constructor() {
    super('uvvis',[
      hinge('lid','Sample compartment','Lid',-1.35,{initial:1,target:'Lid_Target'}),
      switchAt('lamp','Spectrometer lamp',-.88),switchAt('reference','Scan white reference',-.72),acquire
    ])
  }
  accepts(s:Sample) {return this.values.lid>.8&&(s.kind==='uvvis'||s.kind==='zno'&&s.gap!=null)}
  removable() {return !this.active&&this.values.lid>.8}
  checklist() {return [
    check('lamp','Warm lamp',this.lamp>.92),check('reference','Scan white reference',this.referenceAge<180),
    check('sample','Mount powder sample',this.sample&&this.sample.label!=='White reference'),
    check('lid','Close compartment',this.values.lid<.12),this.observed()
  ]}
  readout() {return ['UV–VIS',this.message||(this.active?`${270+this.cursor} nm`:this.referenceAge<180?'Reference stored':'Reference needed'),
    `Lamp ${Math.round(100*this.lamp)}%`]}
  protected apply(key:string,value:number) {
    super.apply(key,value)
    if(key==='lid'&&value>.12) this.interrupt('Compartment opened')
    if(key==='reference'&&value>.5&&!this.active) {
      if(!this.values.lamp||this.values.lid>.12||this.sample?.label!=='White reference') {
        this.message='Mount white standard'
        return
      }
      this.countdown=6
      this.message='Measuring reference'
    }
    if(key!=='acquire'||value<.5||this.active) return
    if(!this.sample||this.sample.label==='White reference'||this.values.lid>.12||!this.values.lamp) {
      this.message='Check lamp and sample';return
    }
    const run=this.begin('Optical edge (maximum slope)','nm')
    run.parameters.gap=this.sample.gap??this.sample.size??3.28
    run.parameters.tail=this.sample.tail??this.sample.strain??32
  }
  tick(dt:number) {
    this.lamp=relax(this.lamp,this.values.lamp,dt,11)
    this.referenceAge+=dt
    if(this.countdown>0) {
      this.countdown-=dt
      if(this.countdown<=0&&this.values.lid<.12&&this.sample?.label==='White reference') {
        this.referenceAge=0
        this.referenceGain=Math.max(.15,this.lamp)
        this.message='Reference stored'
      }
    }
    if(!this.active||!this.run) return
    const run=this.run
    this.elapsed+=dt
    const goal=Math.min(380,Math.floor(this.elapsed*8)), fresh=Number.isFinite(this.referenceAge)
    while(this.cursor<=goal) {
      const x=270+this.cursor++, slope=(x-460)/190
      const drift=(fresh?Math.min(.11,this.referenceAge/4000):.16)*slope
      const gain=this.lamp/(fresh?this.referenceGain:1)
      const y=reflectance(x,run.parameters.gap,run.parameters.tail)*(gain+drift)
      run.points.push({x,y:clamp(this.count(y,Math.max(4,38*this.lamp)))})
    }
    if(this.cursor===381) {
      let best=0,edge=0
      for(let i=5;i<run.points.length-5;i++) {
        const slope=run.points[i+5].y-run.points[i-5].y
        if(slope>best) {best=slope;edge=run.points[i].x}
      }
      this.end(edge||null)
    }
  }
}
