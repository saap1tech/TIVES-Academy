import {randomSource} from '../noise'
import type {Deviation,Dimension,EvaluationInput,Protocol} from './schema'
import {within} from './predicates'

const dimensions:Dimension[]=['Critical steps','Procedure','Safety & PPE','Data quality','Records','Interpretation']
export function parameterise(protocol:Protocol,seed:number) {
  const rng=randomSource(seed)
  return Object.fromEntries(Object.entries(protocol.params).map(([id,[min,max,step]])=>{
    const i=Math.floor(rng()*(1+Math.round((max-min)/step)))
    return [id,Number(Math.min(max,min+i*step).toFixed(6))]
  }))
}

export function evaluate(protocol:Protocol,input:EvaluationInput) {
  const results:Deviation[]=[]
  const order=new Map<string,number>()
  for(const step of protocol.steps) {
    const after=step.after??[]
    const prerequisites=after.every(id=>order.has(id))
    const lowerBound=Math.max(-1,...after.map(id=>order.get(id)??-1))
    const first=input.log.findIndex(e=>step.done(e,input.targets))
    const index=prerequisites?input.log.findIndex((e,i)=>i>lowerBound&&step.done(e,input.targets)):-1
    if(index>=0) order.set(step.id,index)
    const entry=input.log[index>=0?index:first]
    results.push({id:step.id,label:step.label,dimension:step.critical?'Critical steps':'Procedure',
      pass:index>=0,weight:step.weight??1,critical:!!step.critical,sim:entry?.sim,entry})
  }
  for(const c of protocol.criteria) {
    const pass=c.test(input),entry=pass?undefined:c.locate?.(input)
    results.push({id:c.id,label:c.label,dimension:c.dimension,pass,critical:!!c.critical,weight:c.weight??1,
      sim:entry?.sim,entry,question:c.question})
  }
  for(const record of protocol.records) {
    const entry=input.log.findLast(e=>e.kind==='event'&&e.key==='record:'+record.key)
    results.push({id:record.key,label:record.label,dimension:'Records',
      pass:within(input.records[record.key],record.truth(input),record.tolerance),critical:false,weight:1,
      sim:entry?.sim,entry})
  }
  const picked=input.report.evidence.filter(p=>{
    const run=input.runs[p.station]
    return run?.serial===p.serial&&run.points.some(pt=>Math.abs(pt.x-p.x)<1e-6&&Math.abs(pt.y-p.y)<1e-6)
  })
  const ownEvidence=protocol.stations.every(id=>picked.some(p=>p.station===id))
  const response=input.report.claim.trim().length>=8&&input.report.reasoning.trim().length>=12
  results.push({id:'report',label:'Claim, evidence and reasoning',dimension:'Interpretation',
    pass:response&&ownEvidence,critical:false,weight:1})
  results.push({id:'interpretation',label:'Interpretation question',dimension:'Interpretation',
    pass:input.report.answer===protocol.report.answer,critical:false,weight:1})
  const criteriaMet=results.filter(r=>r.dimension==='Data quality').every(r=>r.pass)
  results.push({id:'acceptance',label:'Judge the measured acceptance criteria',dimension:'Interpretation',
    pass:input.report.criterionMet===criteriaMet,critical:false,weight:1})
  const breakdown=Object.fromEntries(dimensions.map(d=>{
    const checks=results.filter(r=>r.dimension===d)
    return [d,{met:checks.filter(r=>r.pass).reduce((s,r)=>s+r.weight,0),possible:checks.reduce((s,r)=>s+r.weight,0)}]
  }))
  const usable=protocol.stations.every(id=>input.runs[id]?.complete&&input.runs[id].points.length>0)
  const pass=usable&&Object.values(breakdown).every(({met,possible})=>met===possible)
  const flow=(entry:typeof input.log[number])=>['flowCH4','flowAr','flowH2'].reduce((sum,key)=>sum+Number(entry.snapshot.state[key]??0),0)
  const cvdLog=input.log.filter(e=>e.station==='cvd')
  const gas= cvdLog.reduce((sum,e,i)=>sum+(i?flow(cvdLog[i-1])*Math.max(0,e.sim-cvdLog[i-1].sim)/60:0),0)
  return {
    pass,breakdown,results,
    deviations:results.filter(r=>!r.pass).sort((a,b)=>Number(b.critical)-Number(a.critical)||(a.sim??Infinity)-(b.sim??Infinity)),
    efficiency:{sim:Math.max(0,input.endSim-input.startSim),real:Math.max(0,input.endReal-input.startReal),gas,
      peeks:input.log.filter(e=>e.kind==='peek').length}
  }
}
