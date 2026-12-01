import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {calculate,grapheneCoverage,grapheneModel,windPower,xrdWidth,displacementShift,xrdIntensity,scherrerSize} from '../web/assets/equations.js'
import {Clock,createInstruments,chartAxes,migrateRuns,Socratic,counted,randomSource} from '../web/assets/room.js'

const close=(actual,expected,tolerance=.001)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} ≉ ${expected}`)
const advance=(instrument,seconds)=>{for(let i=0;i<seconds;i++)instrument.tick(1)}
const configure=(i,values)=>{for(const [k,v] of Object.entries(values))i.set(k,v)}
const sample=(kind,details={})=>({id:crypto.randomUUID(),kind,label:kind,history:{growthC:25,time_min:0,ch4_sccm:0,h2_sccm:0,annealed:false},...details})
const nominal={growthC:1000,time_min:12,ch4_sccm:8,h2_sccm:40,annealed:true}

test('CVD coverage climbs with time and temperature and uses gas flow',()=>{
  let coverage=0
  for(let t=1;t<=14;t++) {
    const next=grapheneCoverage(980,t,.2)
    assert.ok(next>coverage)
    coverage=next
  }
  assert.ok(grapheneCoverage(1000,12,.2)>grapheneCoverage(960,12,.2))
  assert.ok(calculate('cvd',980,12,22,18,40).value>calculate('cvd',980,12,22,8,40).value)
})
test('CVD follows physical timing and records only elapsed growth',()=>{
  const i=createInstruments().get('cvd')
  const foil=sample('copper')
  assert.ok(i.place(foil))
  configure(i,{gloves:1,boat:1,cap:0,clamp:1,pump:1})
  advance(i,30)
  assert.ok(i.pressure>1)
  advance(i,12)
  assert.ok(i.pressure<1)
  advance(i,78)
  close(i.pressure,.035,.001)
  configure(i,{cylinderH2:1,valveH2:1,H2:40,cylinderAr:1,valveAr:1,Ar:20,setpoint:1000})
  advance(i,1200)
  close(i.temperature,525,.01)
  assert.equal(i.run,null)
  advance(i,1140+300)
  assert.ok(foil.history.annealed)
  configure(i,{minutes:12,cylinderCH4:1,valveCH4:1,CH4:8})
  advance(i,300)
  assert.equal(i.run.complete,false)
  assert.equal(i.run.points.at(-1).x,5)
  advance(i,420)
  assert.equal(i.run.complete,true)
  assert.equal(i.run.points.at(-1).x,12)
  assert.deepEqual(i.run.domain,[0,12])
  close(foil.history.ch4_sccm/foil.history.h2_sccm,.2)
  configure(i,{valveCH4:0,valveH2:0,valveAr:0,setpoint:25,lid:1})
  advance(i,260)
  assert.ok(i.temperature<200)
  configure(i,{vent:1,clamp:0,cap:1,boat:0})
  assert.equal(i.take().id,foil.id)
})
test('Early gas makes oxidised foil and Raman records its weak G band',()=>{
  const {get}=createInstruments()
  const i=createInstruments().get('cvd')
  const foil=sample('copper')
  assert.ok(i.place(foil))
  configure(i,{boat:1,cylinderCH4:1,valveCH4:1,CH4:12,minutes:1})
  advance(i,60)
  assert.equal(i.run.value,0)
  assert.ok(foil.history.airLeak)
  configure(i,{valveCH4:0,boat:0})
  assert.equal(i.take().id,foil.id)
  const r=createInstruments().get('raman')
  assert.ok(r.place(foil))
  configure(r,{lid:0,goggles:1,focus:.62,scans:2,acquire:1})
  advance(r,11)
  assert.equal(r.run.points.length,0)
  advance(r,13)
  assert.ok(r.run.complete)
  assert.equal(r.run.value,null)
  assert.equal(r.run.sampleId,foil.id)
})
test('Raman distinguishes anneal, hot vent, carbon-rich growth and laser damage',()=>{
  const base=grapheneModel(nominal),carbon=grapheneModel({...nominal,ch4_sccm:55})
  assert.ok(carbon.i2dOverIg<base.i2dOverIg)
  assert.ok(grapheneModel({...nominal,annealed:false}).defectRatio>base.defectRatio)
  assert.ok(grapheneModel({...nominal,ventTempC:350}).defectRatio>base.defectRatio)
  const r=createInstruments().get('raman'), foil=sample('graphene-on-Cu',{history:{...nominal}})
  r.place(foil)
  configure(r,{lid:0,goggles:1,power:16,focus:.62,scans:1,acquire:1})
  advance(r,12)
  assert.ok(foil.history.burned)
  assert.ok(r.run.analysis.d>.40)
})
test('XRD pseudo-Voigt preserves FWHM and raised powder shifts angles down',()=>{
  const theta=36.26138, width=xrdWidth(theta,22).fwhm
  close(width,.382,.012)
  assert.ok(xrdWidth(theta,60).fwhm<width)
  assert.ok(displacementShift(theta,.3)<0)
  close(displacementShift(theta,.3),-.136,.003)
  const at=xrdIntensity(theta-displacementShift(theta,.3)*0+displacementShift(theta,.3),22,0,.3)
  const side=xrdIntensity(theta+displacementShift(theta,.3)+width/2,22,0,.3)
  close(at,100,2)
  close(side,50,2)
  close(scherrerSize(width,theta,0),22)
})
test('XRD prep, sweep and door interlock share instrument state',()=>{
  const settings={left:0,right:0,kv:35,ma:25,to:40,step:.05,dwell:.2,shutter:1}
  const i=createInstruments().get('xrd'),powder=sample('zno',{size:28,strain:.04})
  assert.ok(i.prepare(powder))
  assert.equal(i.takePrep(),null)
  i.set('press',1);i.set('flatten',.12)
  assert.ok(powder.height>.30)
  assert.ok(i.place(i.takePrep()))
  configure(i,settings)
  advance(i,9)
  assert.ok(i.angle>25&&i.angle<40)
  i.set('left',1)
  assert.equal(i.values.shutter,0)
  assert.equal(i.run,null)
  configure(i,settings)
  advance(i,70)
  assert.ok(i.run.complete)
  const poor=i.run.value
  i.set('left',1);i.take()
  const next=sample('zno',{size:60,strain:.04})
  i.prepare(next);i.set('press',1);i.set('flatten',1);i.place(i.takePrep())
  configure(i,settings);advance(i,70)
  assert.ok(i.run.value>poor)
  assert.ok(i.run.parameters.sizeNm>i.previous.parameters.sizeNm)
})
test('UV–Vis edge, wind cut-in, cube law and rated plateau',()=>{
  close(calculate('uvvis',3.28,32).value,1240/3.28,.06)
  const power=v=>windPower(v,12,.4)
  assert.equal(power(2.9),0)
  close(power(10)/power(5),8)
  assert.equal(power(11),power(16))
  const battery=calculate('battery',1,50)
  assert.equal(battery.points[0].x,0)
  close(battery.points.at(-1).x,100)
})
test('Counting noise follows inverse square root exposure and is seeded',()=>{
  const scatter=(n,seed)=>{
    const rng=randomSource(seed)
    const values=Array.from({length:8000},()=>counted(4,n,rng))
    return Math.sqrt(values.reduce((sum,x)=>sum+(x-4)**2,0)/values.length)
  }
  close(scatter(36,1)/scatter(9,2),.5,.04)
  assert.equal(scatter(16,5),scatter(16,5))
  assert.notEqual(scatter(16,5),scatter(16,6))
})
test('Axes stay fixed for spectra, including reversed FTIR',()=>{
  for(const id of ['xrd','raman','ftir','sem','solar','wind','uvvis','battery']) {
    assert.deepEqual(chartAxes(id,{domain:[2,7]}),chartAxes(id))
  }
  assert.deepEqual(chartAxes('ftir').x,[4000,400])
  assert.deepEqual(chartAxes('battery').y,[2.5,3.65])
  assert.deepEqual(chartAxes('cvd',{domain:[0,12]}).x,[0,12])
  assert.deepEqual(chartAxes('cvd',{domain:[0,24]}).y,[0,100])
})
test('The lab clock advances in bounded simulation seconds and pauses',()=>{
  const clock=new Clock()
  clock.speed=60
  let max=0,count=0
  clock.advance(.53,dt=>{max=Math.max(max,dt);count+=dt})
  close(count,31.8);assert.equal(max,1)
  clock.paused=true;clock.advance(1,()=>assert.fail())
  close(clock.seconds,31.8)
})
test('Socratic reasoning gates the full explanation',()=>{
  const guide=new Socratic('xrd')
  assert.match(guide.predict({direction:'down'}),/Why/)
  guide.reply('Because size changes coherence',null,null)
  guide.event('started',0)
  guide.event('measured',50)
  assert.equal(guide.measuredPrediction.reason,'Because size changes coherence')
  guide.reply('A hint',null,null)
  guide.reply('Another hint',null,null)
  guide.reply('Another hint',null,null)
  guide.reply('Another hint',null,null)
  assert.equal(guide.hintLevel,3)
  guide.reply('Tell me',null,null)
  assert.equal(guide.hintLevel,3)
  guide.reply('Bigger crystals make a narrower peak',null,null)
  guide.reply('The pattern shows a smaller width',null,null)
  assert.equal(guide.hintLevel,3)
  assert.equal(guide.reply('Tell me',null,null).answer,guide.script.full)
  assert.equal(guide.hintLevel,4)
  assert.equal(guide.stage,'transfer')
})
test('Notebook migrates arbitrary legacy control counts and preserves v2 sample IDs',()=>{
  const [legacy,v2]=migrateRuns([{id:'battery',values:[1,67,88],value:3.2,at:'2025-01-01'},{
    version:2,id:'cvd',parameters:{minutes:12,CH4:9,H2:40},sampleId:'foil-4',points:[{x:0,y:0}]
  }])
  assert.deepEqual(legacy.parameters,{rate:1,capacity:33,control3:88})
  assert.equal(legacy.sampleId,null)
  assert.equal(v2.sampleId,'foil-4')
})
test('Blender export includes all character clips and body pivots',()=>{
  const asset=readFileSync(new URL('../web/assets/guide.glb',import.meta.url))
  const gltf=JSON.parse(asset.toString('utf8',20,20+asset.readUInt32LE(12)))
  for(const name of ['Idle','Wave','Point','Think','Nod','Shake','Celebrate','Walk','Proctor','Write','Watch','Wince','Clap','IdleLook']) {
    assert.ok(gltf.animations.some(clip=>clip.name===name&&clip.channels.length>0))
  }
  for(const name of ['Neck','Wave','Hip arm','Leg L','Leg R','Body']) {
    assert.ok(gltf.nodes.some(n=>n.name===name+' pivot'))
  }
})

test('All station readouts render with their own default controls', () => {
  for (const [id, instrument] of createInstruments()) {
    advance(instrument, 1)
    const lines = instrument.readout()
    assert.ok(lines.length > 0, id)
    assert.ok(lines.every(line => typeof line === 'string' && !/undefined|NaN/.test(line)), id)
  }
})

test('Fahim’s crest is rigidly mounted to the head in every published clip',()=>{
  const asset=readFileSync(new URL('../web/assets/guide.glb',import.meta.url))
  const gltf=JSON.parse(asset.toString('utf8',20,20+asset.readUInt32LE(12)))
  const head=gltf.nodes.find(n=>n.name==='Head')
  const crest=gltf.nodes.findIndex(n=>n.name==='Orbit crest')
  assert.ok(head.children.includes(crest))
  const mounts=gltf.nodes[crest].children
  assert.equal(mounts.length,3)
  for(const id of mounts) {
    assert.match(gltf.nodes[id].name,/^Crest mount \d$/)
    const piece=gltf.meshes[gltf.nodes[id].mesh].primitives[0]
    assert.ok(gltf.accessors[piece.attributes.POSITION].count>0)
  }
  const fixed=new Set([crest,...mounts])
  assert.ok(gltf.animations.every(clip=>clip.channels.every(channel=>!fixed.has(channel.target.node))))
  assert.equal(gltf.nodes[crest].scale,undefined)
})
