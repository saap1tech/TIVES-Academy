import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera,Ray,Vector3} from 'three'
import {
  before,createInstruments,evaluate,event,EventLog,held,hotspotOverlap,injectFault,
  linearPlane,never,parameterise,protocols,reached,selectGuideSpot,slideDistance,spring,turnAngle,unknownSample,within
} from '../web/assets/room.js'

const configure=(model,values)=>{
  for(const [key,value] of Object.entries(values)) model.set(key,value)
}
const specimen=(kind,details={})=>({
  id:crypto.randomUUID(),kind,label:kind,
  history:{growthC:25,time_min:0,ch4_sccm:0,h2_sccm:0,annealed:false},...details
})
function lab(ids) {
  let sim=0,real=0
  let station=ids[0]
  const log=new EventLog(()=>sim,()=>({station,position:[0,1.66,2.15],rotation:[-.13,0,0]}),()=>real)
  const instruments=createInstruments()
  for(const id of ids) instruments.get(id).log=log
  return {log,model:id=>{station=id;return instruments.get(id)},time:()=>sim,
    advance(seconds) {
      for(let n=0;n<seconds;n++) {
        sim++;real+=1/60
        for(const id of ids) instruments.get(id).integrate(1)
      }
    }
  }
}

function grow(model,advance,targets,{bare=false,leak=false,repair=false}={}) {
  const foil=specimen('copper')
  if(!bare) model.set('gloves',1)
  assert.ok(model.place(foil))
  configure(model,{boat:1,cap:0,clamp:1,pump:1})
  if(repair) {
    advance(85)
    assert.ok(model.pressure>4&&model.pressure<6)
    configure(model,{pump:0,clamp:0,cap:1})
    advance(30)
    model.set('gasket',1)
    assert.equal(model.leakRate,0)
    configure(model,{cap:0,clamp:1,pump:1})
  }
  if(!leak) advance(70)
  configure(model,{cylinderAr:1,valveAr:1,Ar:20,cylinderH2:1,valveH2:1,H2:40})
  // Let a deliberately early admission settle before resuming the recipe.
  if(leak) advance(70)
  model.set('setpoint',targets.setpoint)
  advance(Math.ceil((targets.setpoint-25)*60/25)+312)
  configure(model,{minutes:targets.minutes,cylinderCH4:1,valveCH4:1,CH4:targets.methane})
  advance(targets.minutes*60)
  assert.equal(model.run?.complete,true)
  configure(model,{valveCH4:0,valveH2:0,valveAr:0,setpoint:25,lid:1})
  advance(475)
  configure(model,{vent:1,pump:0,clamp:0,cap:1,boat:0})
  assert.equal(model.take(),foil)
  return foil
}

function powderRun(model,advance,sample,targets,{early=false,trim=true,reverseDoors=false}={}) {
  assert.ok(model.prepare(sample))
  model.set('press',1)
  model.set('flatten',1)
  assert.ok(model.place(model.takePrep()))
  configure(model,{kv:35,ma:25,from:25,to:targets.end??44,step:.05,dwell:.3})
  if(early) model.set('shutter',1)
  configure(model,reverseDoors?{right:0,left:0}:{left:0,right:0})
  if(trim) model.set('zero',-model.heightOffset)
  model.set('shutter',1)
  advance(180)
  assert.equal(model.run?.complete,true)
}

function measureFoil(model,advance,foil,gogglesLate) {
  assert.ok(model.place(foil))
  configure(model,{focus:.62,lid:0})
  if(gogglesLate) model.set('acquire',1)
  configure(model,{goggles:1,acquire:1})
  advance(49)
  assert.equal(model.run?.complete,true)
}
function reflectance(model,advance,sample) {
  model.set('lamp',1)
  assert.ok(model.place(specimen('uvvis',{label:'White reference'})))
  model.set('lid',0)
  advance(53)
  model.set('reference',1)
  advance(7)
  model.set('lid',1)
  assert.equal(model.take()?.label,'White reference')
  assert.ok(model.place(sample))
  configure(model,{lid:0,acquire:1})
  advance(50)
  assert.equal(model.run?.complete,true)
}

const failure={
  'cvd-01':'gasAdmitted','cvd-raman-01':'laserPPE','cvd-fault-01':'gloves',
  'xrd-01':'shutterOpenDoor','xrd-fault-01':'corrected','unknown-01':'same-powder'
}
function attempt(protocol,seed,mistake) {
  const {log,model,advance,time}=lab(protocol.stations)
  const targets=parameterise(protocol,seed)
  const unknown=protocol.fault==='unknown'?unknownSample(seed):null
  for(const id of protocol.stations) injectFault(protocol.fault,model(id),seed)
  if(protocol.stations.includes('cvd')) {
    const cvd=model('cvd')
    const recipe=protocol.id==='cvd-raman-01'?{setpoint:1015,minutes:12,methane:23}:targets
    const foil=grow(cvd,advance,recipe,{
      bare:mistake&&protocol.id==='cvd-fault-01',leak:mistake&&protocol.id==='cvd-01',repair:protocol.fault==='gasket'
    })
    if(protocol.stations.includes('raman')) measureFoil(model('raman'),advance,foil,mistake)
  } else {
    const xrd=model('xrd')
    const vial=unknown??specimen('zno',{size:28,strain:.04})
    powderRun(xrd,advance,vial,targets,{
      early:mistake&&protocol.id==='xrd-01',trim:!(mistake&&protocol.fault==='height'),reverseDoors:seed%2===0
    })
    if(unknown) {
      xrd.set('left',1)
      const measured=xrd.take()
      assert.equal(measured.id,unknown.id)
      const other=specimen('zno',{size:28,gap:3.32,tail:35})
      reflectance(model('uvvis'),advance,mistake?other:measured)
    }
  }
  const runs=Object.fromEntries(protocol.stations.map(id=>[id,model(id).run]))
  const input={targets,log:log.entries,runs,records:{},requiredSampleId:unknown?.id,
    report:{claim:'The evidence from the measured run supports the interpretation.',
      reasoning:'The chosen points show the result of the measured procedure.',
      answer:protocol.report.answer,criterionMet:!mistake||['cvd-fault-01','cvd-raman-01','xrd-01','unknown-01'].includes(protocol.id),
      evidence:Object.values(runs).map(run=>({station:run.id,serial:run.serial,...run.points[Math.floor(run.points.length/2)]}))},
    startSim:0,startReal:0,endSim:time(),endReal:time()/60
  }
  input.records=Object.fromEntries(protocol.records.map(field=>[field.key,field.truth(input)]))
  return {input,verdict:evaluate(protocol,input)}
}

for(const protocol of protocols) {
  test(protocol.id+' passes complete runs across two seeds',()=>{
    for(const seed of [41,92]) {
      const {verdict}=attempt(protocol,seed,false)
      assert.deepEqual(verdict.deviations.map(r=>r.id),[])
      assert.equal(verdict.pass,true)
      assert.ok(verdict.efficiency.sim>0)
    }
  })
  test(protocol.id+' rejects a seeded procedure mistake',()=>{
    const {verdict}=attempt(protocol,103,true)
    assert.equal(verdict.pass,false)
    const deviation=verdict.deviations.find(d=>d.id===failure[protocol.id])
    assert.ok(deviation,verdict.deviations.map(r=>r.id).join(', '))
    if(['gasAdmitted','laserPPE','shutterOpenDoor'].includes(deviation.id)) {
      assert.equal(deviation.critical,true)
      assert.ok(deviation.entry?.pose)
    }
  })
}

test('Predicates follow snapshots and parameter bounds',()=>{
  const {model,advance,log}=lab(['cvd','raman'])
  const cvd=model('cvd')
  configure(cvd,{cap:0,clamp:1,pump:1})
  advance(70)
  configure(cvd,{cylinderAr:1,valveAr:1,Ar:20})
  const below=reached('pressure','<','base','cvd')
  assert.ok(held(log.entries,below,15,{base:1}))
  assert.ok(before(log.entries,event('vacuum','cvd'),event('gasAdmitted','cvd')))
  assert.ok(never(log.entries,event('hotVent','cvd')))
  assert.equal(within(.35,.5,.15),true)
  assert.equal(within(null,0,1),false)
  const protocol=protocols.find(p=>p.id==='cvd-01')
  for(let seed=1;seed<=20;seed++) {
    const values=parameterise(protocol,seed)
    assert.deepEqual(parameterise(protocol,seed),values)
    for(const [key,[min,max,step]] of Object.entries(protocol.params)) {
      assert.ok(values[key]>=min&&values[key]<=max)
      assert.equal((values[key]-min)%step,0)
    }
  }
})

test('Safety failures survive recovery, and a wrong chart cannot serve as evidence',()=>{
  const protocol=protocols.find(p=>p.id==='xrd-01')
  const {input}=attempt(protocol,51,false)
  input.report.evidence[0].serial++
  assert.equal(evaluate(protocol,input).results.find(r=>r.id==='report').pass,false)
  input.report.criterionMet=false
  assert.equal(evaluate(protocol,input).results.find(r=>r.id==='acceptance').pass,false)
})

test('Reset blocks a hot or evacuated furnace and logs a safe reset',()=>{
  const {model,log,advance}=lab(['cvd'])
  const cvd=model('cvd')
  configure(cvd,{cap:0,clamp:1,pump:1})
  advance(85)
  assert.match(cvd.reset(),/Vent/)
  configure(cvd,{vent:1,setpoint:220})
  advance(490)
  assert.match(cvd.reset(),/Cool/)
  configure(cvd,{lid:1,setpoint:25})
  advance(380)
  assert.equal(cvd.reset(),'')
  assert.equal(cvd.values.pump,0)
  assert.equal(log.entries.at(-1).kind,'reset')
  assert.equal(log.entries.at(-1).before.values.vent,1)
})

test('Seeded faults affect their station and unknown samples retain their properties',()=>{
  const {model,log}=lab(['cvd','xrd','ftir','uvvis'])
  injectFault('meter',model('cvd'),73)
  injectFault('height',model('xrd'),73)
  injectFault('crystal',model('ftir'),73)
  injectFault('reference',model('uvvis'),73)
  assert.ok(model('cvd').meterGain>1.3)
  assert.ok(model('xrd').heightOffset>.2)
  assert.equal(model('ftir').crystalResidue,.7)
  assert.equal(model('uvvis').referenceAge,180)
  assert.equal(log.entries.filter(e=>e.kind==='fault').length,4)
  const first=unknownSample(42),next=unknownSample(42)
  assert.equal(first.size,next.size)
  assert.equal(first.gap,next.gap)
  assert.notEqual(first.id,next.id)
})

test('Unclamping a hot tube and removing goggles mid-scan are logged safety events',()=>{
  const {model,advance,log}=lab(['cvd','raman'])
  const cvd=model('cvd')
  configure(cvd,{cap:0,clamp:1,pump:1,setpoint:250})
  advance(560)
  cvd.set('clamp',0)
  const vent=log.entries.find(entry=>event('hotVent','cvd')(entry,{}))
  assert.ok(vent?.value>200)
  const raman=model('raman')
  raman.place(specimen('reference-graphene'))
  configure(raman,{goggles:1,lid:0,focus:.62,acquire:1})
  raman.set('goggles',0)
  const stop=log.entries.find(entry=>event('laserPPE','raman')(entry,{}))
  assert.equal(stop?.snapshot.state.active,false)
  assert.equal(raman.run,null)
})

test('Dragging resolves a world-space rail and all hinge axes',()=>{
  const axis=new Vector3(1,0,0), origin=new Vector3(0,1,2)
  const plane=linearPlane(origin,axis,new Vector3(.6,0,-.8))
  const from=new Ray(new Vector3(0,1,6),new Vector3(0,0,-1)).intersectPlane(plane,new Vector3())
  const to=new Ray(new Vector3(1,2,6),new Vector3(0,0,-1)).intersectPlane(plane,new Vector3())
  assert.equal(slideDistance(from,to,axis),1)
  for(const n of [axis,new Vector3(0,1,0),new Vector3(0,0,1)]) {
    const start=new Vector3(1,2,3).projectOnPlane(n).normalize()
    const end=start.clone().applyAxisAngle(n,Math.PI/3)
    assert.ok(Math.abs(turnAngle(start.add(origin),end.add(origin),origin,n)-Math.PI/3)<1e-9)
  }
  const full=spring(0,0,1,.2)
  let split={position:0,velocity:0}
  for(let i=0;i<8;i++) split=spring(split.position,split.velocity,1,.025)
  assert.ok(full.position>0&&full.position<1)
  assert.ok(Math.abs(split.position-full.position)<1e-9)
  assert.ok(Math.abs(split.velocity-full.velocity)<1e-9)
})

test('Fahim stands outside hotspot bounds at the CVD and XRD work poses',()=>{
  for(const [station,lookY,controls] of [
    ['cvd',1.40,[[1.02,1.16,.45],[.65,1.64,.49],[-.68,1.14,.44],[.20,1.48,.39]]],
    ['xrd',1.64,[[-.93,1.16,.42],[.38,1.18,.52],[.70,1.18,.52],[-.61,1.59,.39]]]
  ]) {
    const camera=new PerspectiveCamera(62,16/9,.04,70)
    camera.position.set(0,1.66,2.15)
    camera.lookAt(0,lookY,.04)
    camera.updateMatrixWorld(true)
    const points=controls.map(xyz=>new Vector3(...xyz).project(camera))
    const origin=new Vector3(station==='cvd'?1.8:-1.8,0,.35)
    const standing=selectGuideSpot(camera,points,origin,p=>Math.abs(p.x)>1.55,station==='cvd')
    assert.ok(standing)
    assert.equal(standing.position.y,0)
    assert.equal(hotspotOverlap(standing.bounds,points),0)
    if(station==='cvd') assert.ok(standing.position.x<0)
  }
})

test('ALD resolves individual cycles, incomplete purging and under-dosing',()=>{
  const run=(purge,pulse)=>{
    const {model,advance}=lab(['ald'])
    const ald=model('ald')
    ald.place(specimen('ald'))
    configure(ald,{lid:0,pump:1,cycles:8,purge,pulse})
    advance(80)
    ald.set('acquire',1)
    advance(100)
    assert.equal(ald.run.complete,true)
    assert.deepEqual(ald.run.points.map(p=>p.x),[0,1,2,3,4,5,6,7,8])
    return ald.run
  }
  const clean=run(5,50),short=run(.2,50),weak=run(5,4)
  assert.ok(short.value>clean.value)
  assert.ok(short.analysis.parasiticGrowth>clean.analysis.parasiticGrowth)
  assert.ok(weak.value<clean.value)
})

test('FTIR contamination and UV–Vis reference omission change the measured trace',()=>{
  const infrared=clean=>{
    const {model,advance}=lab(['ftir'])
    const ftir=model('ftir')
    if(clean) ftir.set('clean',1)
    ftir.set('background',1)
    advance(9)
    ftir.place(specimen('ftir',{size:40,strain:25}))
    configure(ftir,{arm:0,torque:.9,scans:8,acquire:1})
    advance(33)
    assert.ok(ftir.run.complete)
    return ftir.run.points.find(p=>p.x===2920).y
  }
  assert.ok(infrared(true)>infrared(false)+1)
  const make=()=>specimen('zno',{gap:3.28,tail:35})
  const normal=lab(['uvvis']),missed=lab(['uvvis'])
  reflectance(normal.model('uvvis'),normal.advance,make())
  const uv=missed.model('uvvis')
  uv.set('lamp',1)
  missed.advance(60)
  uv.place(make())
  configure(uv,{lid:0,acquire:1})
  missed.advance(50)
  const red=run=>run.points.slice(-30).reduce((sum,p)=>sum+p.y,0)/30
  assert.ok(red(uv.run)>red(normal.model('uvvis').run)+5)
})

test('Solar warms, wind spins up, battery relaxes and the tank stratifies',()=>{
  const {model,advance}=lab(['solar','wind','battery','thermal'])
  const solar=model('solar'),wind=model('wind'),battery=model('battery'),thermal=model('thermal')
  configure(solar,{lamp:1,acquire:1})
  wind.set('speed',10)
  battery.place(specimen('battery'))
  configure(battery,{connect:1,reverse:1,rate:2,capacity:5,acquire:1})
  assert.match(battery.message,/polarity/i)
  configure(battery,{reverse:0,acquire:1})
  configure(thermal,{days:.005,lid:1,probe:0,acquire:1})
  advance(3)
  assert.ok(wind.rotorSpeed<4)
  assert.ok(solar.irradiance<solar.values.irradiance/2)
  advance(30)
  assert.ok(wind.rotorSpeed>8)
  assert.ok(solar.moduleTemperature>25)
  assert.equal(solar.run.complete,true)
  assert.ok(solar.run.value>0)
  const top=thermal.temperature
  thermal.set('probe',1)
  assert.ok(thermal.temperature<top)
  advance(410)
  assert.equal(thermal.run.complete,true)
  assert.equal(battery.run.complete,true)
  assert.ok(battery.run.analysis.restVoltage>battery.run.analysis.cutoffVoltage)
})

test('Fahim questions a CVD misconception before acquisition and probes a divergent sketch',async()=>{
  const {Socratic}=await import('../web/assets/room.js')
  const guide=new Socratic('cvd')
  assert.match(guide.predict({sketch:[{x:0,y:22},{x:4,y:42},{x:12,y:82}]}),/before methane/)
  assert.match(guide.reply('Graphene always grows at a constant rate',null,null).answer,/equal time.*equal coverage/i)
  guide.event('started',0)
  const run={complete:true,points:[{x:0,y:0},{x:4,y:32},{x:12,y:83}]}
  assert.match(guide.event('measured',100,run),/near 0/)
  assert.equal(guide.send(run,null).sketchFeatures.start.y,22)
})
