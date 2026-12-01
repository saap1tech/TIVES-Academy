import {compareSketch,sketchFeatures} from './sketch'
import {inquiry} from './inquiry/index'
import type {Point,Run} from './instruments/types'

export type Stage='elicit'|'observe'|'confront'|'explain'|'transfer'
type Prediction={direction?:string,sketch?:Point[],reason?:string,comparison?:string}
const comparisons:Record<string,string>={
  cvd:'960 → 1020 °C: coverage at 12 min',raman:'4 → 12 scans: spectral noise',xrd:'12 → 60 nm: (101) width',
  ald:'50 → 100 cycles: film thickness',sem:'40 → 150 k×: particle diameter',ftir:'Dry → hydrated: O–H transmission',
  uvvis:'3.0 → 3.5 eV: edge wavelength',solar:'0 → 70% shade: peak power',wind:'5 → 10 m/s: rotor power',
  battery:'0.5 → 4 C: loaded voltage',thermal:'Bare → insulated: temperature after cooling'
}
export function classify(text:string,run:Run|null,previous:Run|null) {
  const current=run?.value,reference=previous?.value
  if(current==null||!run?.complete) return 'unclear'
  const direction=/\b(up|higher|increas\w*|ris\w*|greater|more|wider)\b/i.test(text)?1:
    /\b(down|lower|decreas\w*|fell|falls|less|smaller|narrow\w*)\b/i.test(text)?-1:/\b(same|unchanged|equal)\b/i.test(text)?0:null
  if(reference!=null&&direction!=null) {
    const tolerance=run.id==='xrd'?Math.max(.025,run.parameters.step??.05):Math.max(.01,Math.abs(reference)*.03)
    const delta=current-reference
    return (Math.abs(delta)<tolerance?0:Math.sign(delta))===direction?'supports':'contradicts'
  }
  const numbers=text.match(/-?\d+(?:\.\d+)?/g)?.map(Number)
  if(/\d\s*(?:[%°]|(?:nm|volts?|mW|kW|Ah|degrees?)\b)|\b(measured|read|value)\b/i.test(text)&&numbers?.length) {
    const tolerance=run.id==='xrd'?Math.max(.03,run.parameters.step??.05):Math.max(.05,Math.abs(current)*.08)
    return numbers.some(n=>Math.abs(n-current)<=tolerance)?'supports':'contradicts'
  }
  return 'unclear'
}

export class Socratic {
  stage:Stage='elicit'
  prediction:Prediction={}
  measuredPrediction:Prediction={}
  attempts=0
  hintLevel=0
  private noticed=-Infinity
  private memory:string[]=[]
  constructor(public id:string) {}
  get comparison() {return comparisons[this.id]}
  get script() {return inquiry[this.id]}
  predict(value:Partial<Prediction>) {
    this.prediction={...this.prediction,...value}
    const feature=value.sketch?sketchFeatures(value.sketch):null
    if(this.id==='cvd'&&feature&&feature.start.x<.6&&feature.start.y>8) return 'What covers copper before methane flows?'
    if(this.id==='cvd'&&feature?.curvature==='linear'&&feature.end.y-feature.start.y>10) return 'Can the same rate continue indefinitely?'
    return 'Why do you expect that?'
  }
  event(event:string,time:number,run?:Run|null) {
    if(event==='started') {
      this.attempts=0
      this.hintLevel=0
      this.stage='observe'
      this.measuredPrediction=this.prediction
      return ''
    }
    if(event==='measured') {
      if(this.stage==='elicit') this.measuredPrediction=this.prediction
      this.stage='confront'
      const error=this.measuredPrediction.sketch&&run?compareSketch(this.measuredPrediction.sketch,run.points):null
      if(error&&Math.abs(error.error)>Math.max(.015,Math.abs(error.y)*.035)) {
        const x=Number(error.x.toPrecision(3))
        return `Why did the traces diverge near ${x}?`
      }
      return this.measuredPrediction.direction||this.measuredPrediction.sketch?'Where does your prediction disagree?':'What stands out in the data?'
    }
    if(event==='gloves') return 'What are the gloves protecting?'
    if(event==='annealed') return 'How could annealing change the copper?'
    if(event==='released') return 'What might Raman reveal about this foil?'
    if(event==='interlock') return 'Which interlock just stopped the instrument?'
    if(event==='vacuum') return this.script.observe
    if(event==='observing'&&this.stage==='observe'&&time-this.noticed>20) {
      this.noticed=time
      return this.script.observe
    }
    return ''
  }
  next(next?:string) {
    if(this.stage==='elicit') return this.script.elicit
    if(this.stage==='observe'&&next) return `What will “${next}” change?`
    if(this.stage==='transfer') return this.script.transfer
    return this.script.feature
  }
  reply(text:string,run:Run|null,previous:Run|null,next?:string) {
    if(/\b(next|stuck)\b/i.test(text)) return {answer:this.next(next),local:true}
    if(/\b(tell me|give me the answer)\b/i.test(text)) {
      if(this.attempts>=2) {this.hintLevel=4;this.stage='transfer';return {answer:this.script.full,local:true}}
      return {answer:this.script.feature,local:true}
    }
    if(/\b(hint|help)\b/i.test(text)) {
      this.hintLevel=Math.min(3,this.hintLevel+1)
      return {answer:[this.script.feature,this.script.contrast,this.script.partial][this.hintLevel-1],local:true}
    }
    const misconception=this.script.misconceptions?.find(([pattern])=>pattern.test(text))
    if(text.trim().length>3) this.memory=[...this.memory,text.slice(0,150)].slice(-4)
    if(this.stage==='elicit') {
      if(this.prediction.direction||this.prediction.sketch) this.prediction={...this.prediction,reason:text}
      if(misconception) return {answer:misconception[1],local:true}
      if(this.prediction.reason) return {answer:'What observation could test that reason?',local:false}
    }
    if(this.stage==='confront'||this.stage==='explain'||this.stage==='transfer') {
      this.attempts++
      this.stage='explain'
      const judgment=classify(text,run,previous)
      const reason=this.measuredPrediction.reason?.match(/constant rate|nucleation|spacing|temperature|shade|insulation/i)?.[0]
      const answer=misconception?.[1]||(judgment==='contradicts'?'Which points support that claim?':
        judgment==='supports'?'What other measurement could test that?':
        reason?`How does the trace test “${reason}”?`:this.script.feature)
      return {answer,judgment,local:!!misconception}
    }
    if(misconception) return {answer:misconception[1],local:true}
    return {answer:this.stage==='observe'?this.script.feature:this.script.elicit,local:false}
  }
  send(run:Run|null,previous:Run|null) {
    const compact=(r:Run|null)=>r?{id:r.id,sampleId:r.sampleId,parameters:r.parameters,metric:r.metric,value:r.value,
      unit:r.unit,analysis:r.analysis,measuredPoints:r.points.length}:null
    const elicit=this.stage==='elicit'
    const p=elicit?this.prediction:this.measuredPrediction
    return {stage:this.stage,memory:[...this.memory],sketchFeatures:p.sketch?sketchFeatures(p.sketch):null,
      sketchError:p.sketch&&run?.complete?compareSketch(p.sketch,run.points):null,prediction:{...p,sketch:p.sketch?.filter((_,i)=>i%Math.max(1,Math.ceil(p.sketch!.length/35))===0)},
      hintLevel:Math.min(3,this.hintLevel),misconceptions:this.script.misconceptions?.map(([,q])=>q)??[],
      run:(elicit?null:compact(run))??{id:this.id},previous:compact(elicit&&run?.complete?run:previous)}
  }
  renew() {
    this.stage='elicit'
    this.prediction={}
    this.attempts=this.hintLevel=0
    return this.script.transfer
  }
}
