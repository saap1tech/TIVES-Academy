import {loadLabBridge} from './lab-bridge.js'
import {createProtocols} from './protocols.js'
import {labs,fmt} from './labs.js'
import {icon} from './graphics.js'
import {device,connect,plugged,displayState,displayLicence,displayBench,benchCodes} from './device.js'
import {
  createRoom,createHomeGuide,createInstruments,Clock,EventLog,Socratic,
  chartAxes,chartPoint,drawChart,snap,taucPoints,migrateRuns,scherrerSize
} from './assets/room.js'

const $=id=>document.getElementById(id)
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const el=(tag,text,cls='')=>{
  const node=document.createElement(tag)
  if(text!=null) node.textContent=text
  node.className=cls
  return node
}
const button=(text,action,cls='soft')=>{
  const b=el('button',text,cls);b.onclick=action;return b
}
const storage={
  read(key,fallback) {try {return JSON.parse(localStorage.getItem('fahim.'+key))??fallback} catch {return fallback}},
  write(key,value) {try {localStorage.setItem('fahim.'+key,JSON.stringify(value));return true} catch {return false}}
}
const instruments=createInstruments(),clock=new Clock(),find=id=>labs.find(l=>l.id===id)
const guides=new Map(labs.map(l=>[l.id,new Socratic(l.id)]))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const welcome='Where would you like to experiment?'
let space='home',room=null,home=null,lab=null,instrument=null,guide=null
let notes=migrateRuns(storage.read('runs',[])),gemini=false,spoken=storage.read('spoken',false)
let messages=[{role:'guide',text:welcome}],threads=new Map(),lastQuestion=welcome
let voice='IDLE',recognition=null,busy=false,requestId=0,request=null,modal=''
let sheet='',predictionDraft=[],probe=null,analysisMode='',markers=[],drag=null
let last=performance.now(),paintAge=0,observedAt=0,observedRun=0,clipboardKey=''
let skipDone=null,skipDeadline=0
const log=new EventLog(()=>clock.seconds,()=>room?.pose())
const academyQuery=new URLSearchParams(location.search)
const welcomeMode=academyQuery.get('welcome')==='1'&&!['station','protocol','notebook','embed'].some(key=>academyQuery.has(key))
let labBridge=loadLabBridge(academyQuery,log,$('academy-lab'))
for(const i of instruments.values()) i.log=log
const protocol=createProtocols({
  storage,el,button,clock,instruments,log,open:modalOpen,go,stationLabel:id=>find(id)?.name??id,
  getStation:()=>lab?.id,getRoom:()=>room,toast,
  onMode:tier=>{
    displayBench(space==='bench'?lab?.id:null,tier)
    updateBraceletPreview()
    if(tier>1) clipboard(false)
    if(tier>=3) {chat(false);cancel()}
  },
  onLicences:ids=>{
    displayLicence(ids.at(-1)?.toUpperCase()??'')
    updateBraceletPreview()
  },
  onDebrief:questions=>{if(questions[0]) say(questions[0])},
  onAttempt:item=>postLabEvidence({attempt:item})
})

function toast(text) {
  $('toast').textContent=text;$('toast').classList.add('show')
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),2200)
}
function setVoice(mode) {
  voice=mode
  displayState(mode)
  updateBraceletPreview()
  room?.voice(mode);home?.voice(mode)
  $('guide-state').textContent={LISTEN:'Listening',THINK:'Thinking',TALK:'Speaking'}[mode]||(gemini?'Gemini':'Built-in tutor')
}
function soundUI() {$('sound').setAttribute('aria-pressed',String(spoken))}
function say(text) {
  if(!spoken||!window.speechSynthesis) return
  speechSynthesis.cancel()
  const u=new SpeechSynthesisUtterance(text),id=requestId
  u.rate=1
  u.onstart=()=>{if(id===requestId) setVoice('TALK')}
  u.onboundary=()=>{if(id===requestId) {room?.beat();home?.beat()}}
  u.onend=u.onerror=()=>{if(id===requestId) setVoice('IDLE')}
  speechSynthesis.speak(u)
}
function stopListen() {
  if(recognition) {
    const r=recognition;recognition=null;r.onresult=null;r.abort()
  }
  $('talk').lastElementChild.textContent='Use microphone'
}
function cancel() {
  ++requestId
  request?.abort();busy=false
  $('talkform').lastElementChild.disabled=false
  stopListen()
  window.speechSynthesis?.cancel()
  setVoice('IDLE')
}
function renderChat() {
  $('chat').replaceChildren(...messages.slice(-24).map(m=>el('p',m.text,'bubble '+m.role)))
  $('chat').scrollTop=$('chat').scrollHeight
}
function line(text,speak=true) {
  if(!text||protocol.quiet||messages.at(-1)?.role==='guide'&&messages.at(-1).text===text) return
  lastQuestion=text
  messages.push({role:'guide',text})
  if(messages.length>30) messages.splice(0,5)
  renderChat()
  const short=text.split(/\s+/).length<=9?text:'Talk to Fahim'
  $('fahim-line').textContent=short
  if(speak) say(text)
}
function chat(open=true,focus=false) {
  if(protocol.quiet) open=false
  if(open&&space==='bench') {
    clipboard(false)
    if(matchMedia('(max-width:860px)').matches&&!$('result').hidden) closeResult()
  }
  $('conversation').hidden=!open
  document.body.classList.toggle('chat-open',open)
  if(open) {
    renderChat()
    if(focus) $('message').focus()
    if(document.pointerLockElement) document.exitPointerLock?.()
  }
}
function thread(key,hello) {
  threads.set(space==='bench'?lab.id:space,messages)
  cancel()
  messages=threads.get(key)||[]
  if(!messages.length) line(hello,false)
  else {
    lastQuestion=messages.filter(m=>m.role==='guide').at(-1)?.text||hello
    $('fahim-line').textContent=lastQuestion.split(/\s+/).length<=9?lastQuestion:'Talk to Fahim'
    renderChat()
  }
}
function route(next) {
  clock.skipping=false;skipDone=null
  space=next;document.body.dataset.space=next;room?.setMode(next);chat(false)
  displayBench(next==='bench'?lab?.id:null,protocol.tier)
  updateBraceletPreview()
  resetChart()
  if(next!=='bench') {$('result').hidden=true;room?.point('')}
}
function loadRoom() {
  if(room) return room
  try {
    room=createRoom($('world'),{instruments,reduced,names:Object.fromEntries(labs.map(l=>[l.id,l.name])),
      onUse:openBench,onFailure:toast,onChat:()=>chat($('conversation').hidden),onProtocols:()=>protocol.binder()})
    room.setMode(space)
    protocol.sync()
    return room
  } catch(err) {
    console.error('Lab rendering unavailable',err)
    toast('WebGL is unavailable')
    return null
  }
}
let leavingHome=false
function openFloor() {
  thread('room','Which instrument will you try?')
  route('room')
  if(!loadRoom())stationMap()
}
function enter() {
  if(space!=='home'||leavingHome) return
  leavingHome=true
  home?.depart()
  const delay=reduced.matches||!home?0:420
  setTimeout(()=>{
    leavingHome=false
    openFloor()
  },delay)
}
$('enter').onclick=enter
$('home').onclick=()=>{
  if(!welcomeMode){location.href='/academy.html';return}
  if(space==='home') return
  thread('home',welcome);route('home')
}
function floor() {
  if(space!=='bench') return
  thread('room','Where would you go next?');route('room')
  instrument=null;guide=null;lab=null
}
$('leave').onclick=floor
function openBench(id) {
  const target=find(id)
  if(!target) return
  if($('dialog').open) $('dialog').close()
  const inquiry=guides.get(id)
  thread(id,protocol.tier===1?inquiry.script.elicit:'')
  lab=target;instrument=instruments.get(id);guide=inquiry
  route('bench')
  room?.station(id)
  instrument.record('event','arrive',id)
  if(labBridge)$('academy-lab').hidden=false
  observedRun=instrument.run?.serial??0
  observedAt=performance.now()/1000
  clipboardKey=''
  updateClipboard()
  updateResult()
  if(!instrument.run&&protocol.tier===1) say(inquiry.script.elicit)
}
function go(id) {
  if(!find(id)) return
  if($('dialog').open) $('dialog').close()
  if(space==='home') {
    thread('room','Which instrument will you try?')
    route('room')
    loadRoom()
  }
  if(space==='bench') floor()
  if(!room?.travel(id,true)) openBench(id)
}
function modalOpen(kind,title) {
  modal=kind
  $('dialog-title').textContent=title
  $('dialog-body').className=''
  $('dialog-body').replaceChildren()
  if(document.pointerLockElement) document.exitPointerLock?.()
  if(!$('dialog').open) $('dialog').showModal()
}
$('close').onclick=()=>$('dialog').close()
$('dialog').onclose=()=>{modal=''}
function stationMap() {
  modalOpen('map','Station map')
  const body=$('dialog-body');body.className='map-list'
  for(const section of ['Deposition','Characterization','Energy']) {
    body.append(el('h3',section))
    for(const l of labs.filter(x=>x.group===section)) {
      const b=button('',()=>go(l.id))
      b.innerHTML=icon(l.icon);b.append(document.createTextNode(l.name));body.append(b)
    }
  }
}
$('map').onclick=stationMap
$('capture-pointer').onclick=()=>room?.capture()
$('audio').onclick=()=>{if(room) $('audio').setAttribute('aria-pressed',String(!room.mute()))}
for(const b of document.querySelectorAll('[data-move]')) {
  const [forward,turn]=b.dataset.move.split(',').map(Number)
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);room?.move(forward,turn)}
  b.onpointerup=b.onpointercancel=()=>room?.move(0,0)
}
window.addEventListener('keydown',e=>{
  if($('dialog').open||e.defaultPrevented) return
  if(e.key==='Escape'&&!document.pointerLockElement) {
    if(protocol.endReplay()) return
    if(room?.dismissDial()) return
    if(!$('conversation').hidden) chat(false)
    else if(!$('result').hidden) closeResult()
    else if(space==='bench') floor()
  }
  if(space!=='home'&&e.code==='KeyM'&&!e.target.matches('input,textarea')) stationMap()
})
function clockUI() {
  $('pause').textContent=clock.paused?'▶':'Ⅱ'
  $('skip-wait').hidden=!skipDone&&!monitoredWait(instrument)
  $('skip-wait').textContent=clock.skipping?'■':'⇥'
  $('skip-wait').setAttribute('aria-label',clock.skipping?'Stop time-lapse':'Skip monitored wait')
  $('pause').setAttribute('aria-pressed',String(clock.paused))
  $('pause').setAttribute('aria-label',clock.paused?'Resume simulation':'Pause simulation')
  for(const b of document.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed',String(!clock.paused&&clock.speed===Number(b.dataset.speed)))
}
$('pause').onclick=()=>{clock.skipping=false;skipDone=null;clock.paused=!clock.paused;clockUI()}
for(const b of document.querySelectorAll('[data-speed]')) b.onclick=()=>{
  clock.speed=Number(b.dataset.speed);instrument?.record('event','clock',clock.speed);clock.skipping=false;skipDone=null;clock.paused=false;clockUI()
}
function monitoredWait(i) {
  if(!i) return null
  if(i.run?.complete===false) return ()=>i.run?.complete!==false
  if(i.id==='cvd') {
    if(i.values.pump&&i.sealed&&!i.values.vent&&i.pressure>=1) return ()=>i.pressure<1
    if(i.temperature<i.values.setpoint-3&&i.values.lid<.25) return ()=>i.temperature>=i.values.setpoint-3
    if(i.values.setpoint>=900&&i.flow('H2')>5&&i.annealSeconds<300&&!i.run) return ()=>i.annealSeconds>=300
    if(i.temperature>200&&(i.values.lid>.25||i.values.setpoint<200)) return ()=>i.temperature<=200
  }
  return null
}
$('skip-wait').onclick=()=>{
  if(clock.skipping) {clock.skipping=false;skipDone=null;clockUI();return}
  skipDone=monitoredWait(instrument)
  if(!skipDone) return
  skipDeadline=clock.seconds+(instrument.run?.complete===false?14*86400+1:2600)
  clock.paused=false;clock.skipping=true;clockUI()
}
$('sample-box').onclick=()=>room?.nextSample()
$('reset-bench').onclick=()=>{
  if(!instrument||protocol.tier>=3) return
  const blocked=instrument.resetBlock()
  if(blocked) {instrument.reset();toast(blocked);return}
  modalOpen('bench-reset','Reset bench')
  $('dialog-body').append(el('p','Clear the specimen and restore the controls.'),button('Reset bench',()=>{
    const reason=instrument.reset()
    if(reason) {toast(reason);return}
    $('dialog').close()
    resetChart();guide.renew();clipboardKey='';updateClipboard();updateResult()
    toast('Bench reset')
  },'primary'))
}
function clipboard(open) {
  if(open&&protocol.tier!==1) return
  if(open) {chat(false);if(!$('result').hidden) closeResult()}
  $('clip-body').hidden=!open
  $('clip-toggle').setAttribute('aria-expanded',String(open))
}
$('clip-toggle').onclick=()=>clipboard($('clip-body').hidden)
function revealResult() {
  clipboard(false)
  if(matchMedia('(max-width:860px)').matches) chat(false)
  $('result').hidden=false
}
$('parts').onclick=()=>{
  modalOpen('parts','Find instrument part')
  const body=$('dialog-body');body.className='parts-list'
  for(const p of room?.parts()??[]) body.append(button(p.label,()=>{
    $('dialog').close();room.access(['stock','rack','loose'].includes(p.id)?p.label:p.id)
  }))
}
$('transfer').onclick=()=>{
  if(!instrument?.released) return
  if(room.held()?.id!==instrument.released.id && !room.carry(instrument.released)) {toast('Hands already occupied');return}
  go('raman')
}
function updateClipboard() {
  if(!instrument) return
  if(protocol.tier!==1) {room?.point('');return}
  const checks=instrument.checklist()
  const count=checks.filter(c=>c.done).length
  const key=checks.map(c=>Number(c.done)).join('')
  if(key!==clipboardKey) {
    clipboardKey=key
    $('checks').replaceChildren(...checks.map(c=>{
      const node=el('li',null,c.done?'done':'')
      const mark=el('span',c.done?'✓':'○')
      mark.setAttribute('aria-label',c.done?'Complete':'Pending')
      node.append(mark,el('span',c.text))
      return node
    }))
    $('clip-count').textContent=`${count}/${checks.length}`
  }
  $('transfer').hidden=!(lab.id==='cvd'&&instrument.released&&room)
  room?.point(checks.find(c=>!c.done)?.key||'screen')
}
function resetChart() {
  sheet='';predictionDraft=[];probe=null;analysisMode='';markers=[];drag=null
  $('result').hidden=true
}
const canvas=$('chart')
new ResizeObserver(()=>draw()).observe(canvas)
function planned() {
  return instrument?.values[lab?.id==='cvd'?'minutes':lab?.id==='ald'?'cycles':'days']
}
function plotted() {
  if(!instrument) return null
  const prediction=sheet==='prediction',run=prediction?null:instrument.run
  const previous=prediction?null:instrument.previous
  const tauc=analysisMode==='tauc'
  const current=analysisMode==='iv'
  const axes=chartAxes(tauc?'tauc':current?'solar-iv':lab.id,run,planned(),previous)
  const raw=(current?run?.currentTrace:run?.points)??[]
  const points=tauc?taucPoints(raw):raw
  const prior=previous?(tauc?taucPoints(previous.points):current?previous.currentTrace:previous.points):null
  const tangent=tauc?tangentLine(markers,axes.x):null
  const halfHeight=analysisMode==='width'&&markers.length===2?(peak(points,(markers[0].x+markers[1].x)/2,.55)?.y??0)/2:null
  return {axes,points,previous:prior,prediction:prediction?(predictionDraft.length?predictionDraft:guide.prediction.sketch):!tauc?guide.measuredPrediction.sketch:null,
    annotations:run?.annotations,tangent,halfHeight,markers:markers.length?markers:null,probe,reference:run?.reference,histogram:lab.id==='sem'}
}
function draw() {
  if(space!=='bench'||$('result').hidden) return
  const chart=plotted()
  if(chart) drawChart(canvas,chart)
}
function closeResult() {sheet='';$('result').hidden=true;updateResult()}
$('close-result').onclick=closeResult
$('predict').onclick=()=>{
  if(!instrument||instrument.run?.complete===false) return
  sheet='prediction';analysisMode='';markers=[];probe=null
  guide.stage='elicit'
  revealResult()
  if(!messages.some(m=>m.role==='guide'&&m.text===guide.script.elicit)) line(guide.script.elicit)
  updateResult()
}
$('show-result').onclick=()=>{
  if(!instrument?.run) return
  sheet='run';revealResult();updateResult()
}
$('repeat').onclick=()=>{
  resetChart()
  line(guide.renew())
  sheet='prediction';revealResult()
  updateResult()
}
function updateResult() {
  if(!instrument) return
  const run=instrument.run
  const measured=!!run?.complete
  $('show-result').hidden=!run||sheet==='run'
  $('predict').hidden=protocol.tier>=3||run?.complete===false
  if(!sheet) return
  $('result-title').textContent=sheet==='prediction'?'Prediction':analysisMode==='tauc'?'Tauc plot':
    analysisMode==='iv'?'Current–voltage sweep':run?.metric||'Result'
  $('predictions').hidden=sheet!=='prediction'
  $('prediction-comparison').hidden=sheet!=='prediction'
  $('prediction-comparison').textContent=guide.comparison
  $('predictions').setAttribute('aria-label','Predict '+guide.comparison)
  $('save').hidden=sheet!=='run'||!measured
  $('repeat').hidden=protocol.tier>=3||sheet!=='run'||!measured
  const action={raman:'2D/G markers',xrd:'FWHM handles',uvvis:analysisMode?'Reflectance':'Tauc plot',
    solar:analysisMode==='iv'?'Power curve':'I–V curve'}[lab.id]
  $('analysis').hidden=sheet!=='run'||!measured||!action
  $('analysis').textContent=action??''
  updateProbe()
  draw()
}
function commit(value) {
  line(guide.predict(value))
  chat(true)
  updateResult()
}
for(const b of document.querySelectorAll('[data-prediction]')) b.onclick=()=>{
  for(const p of document.querySelectorAll('[data-prediction]')) p.setAttribute('aria-pressed',String(p===b))
  commit({direction:b.dataset.prediction,comparison:guide.comparison})
}
function toChart(e,data) {
  const r=canvas.getBoundingClientRect()
  return chartPoint(data.axes,r.width,r.height,e.clientX-r.left,e.clientY-r.top)
}
canvas.onpointerdown=e=>{
  if(!sheet) return
  canvas.setPointerCapture(e.pointerId)
  const data=plotted(),p=toChart(e,data)
  if(sheet==='prediction') {
    predictionDraft=[p];drag={kind:'sketch'};draw();return
  }
  if(analysisMode&&markers.length) {
    const nearest=markers.reduce((best,m,i)=>Math.abs(m.x-p.x)<Math.abs(markers[best].x-p.x)?i:best,0)
    drag={kind:'marker',index:nearest}
    moveMarker(nearest,p,data)
  } else {
    drag={kind:'probe'}
    probe=snap(data.points,p.x);updateProbe();draw()
  }
}
canvas.onpointermove=e=>{
  if(!drag&&sheet!=='run') return
  const data=plotted(),p=toChart(e,data)
  if(!drag) {
    if(!markers.length) {probe=snap(data.points,p.x);updateProbe();draw()}
    return
  }
  if(drag.kind==='sketch') {
    if(predictionDraft.length<1000) predictionDraft.push(p)
    draw()
  } else if(drag.kind==='marker') moveMarker(drag.index,p,data)
  else {probe=snap(data.points,p.x);updateProbe();draw()}
}
canvas.onpointerup=()=>{
  const sketch=drag?.kind==='sketch'
  drag=null
  if(sketch&&predictionDraft.length>1) commit({sketch:predictionDraft.slice()})
}
canvas.onpointercancel=()=>{drag=null}
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key)||sheet!=='run') return
  e.preventDefault();e.stopPropagation()
  const data=plotted(),points=data.points
  if(!points.length) return
  const step=(e.key==='ArrowRight'?1:-1)*Math.sign((points.at(-1)?.x??0)-points[0].x||1)*Math.sign(data.axes.x[1]-data.axes.x[0])
  const index=Math.max(0,points.indexOf(probe))+step
  probe=points[Math.max(0,Math.min(points.length-1,index))]
  updateProbe();draw()
}
function peak(points,c,w) {
  return points.filter(p=>Math.abs(p.x-c)<w).reduce((a,b)=>!a||b.y>a.y?b:a,null)
}
$('analysis').onclick=()=>{
  const r=instrument?.run
  if(!r?.points.length) return
  if(lab.id==='raman') {
    analysisMode='height'
    markers=[snap(r.points,1570),snap(r.points,2660)]
    line('Can you locate the G and 2D maxima?')
  }
  if(lab.id==='xrd') {
    analysisMode='width'
    const center=r.annotations?.find(a=>a.label==='(101)')?.x??36.26
    if(!r.points.some(p=>Math.abs(p.x-center)<.3)) {toast('(101) outside scan');analysisMode='';return}
    markers=[snap(r.points,center-.45),snap(r.points,center+.45)]
    line('Where are the half-height crossings?')
  }
  if(lab.id==='uvvis') {
    analysisMode=analysisMode?'':'tauc'
    markers=[]
    if(analysisMode) {
      markers=[{x:3.45,y:1.3},{x:3.75,y:3.4}]
      line('Where does your tangent meet zero?')
    }
  }
  if(lab.id==='solar') analysisMode=analysisMode==='iv'?'':'iv'
  probe=null;updateResult()
}
function tangentLine(handles,domain) {
  if(handles.length!==2) return null
  const [a,b]=handles
  if(Math.abs(a.x-b.x)<.001) return null
  return domain.map(x=>({x,y:a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)}))
}
function moveMarker(index,p,data) {
  markers[index]=analysisMode==='tauc'?p:snap(data.points,p.x)||markers[index]
  updateProbe();draw()
}
function updateProbe() {
  const out=$('probe')
  if(sheet!=='run') {out.textContent='';return}
  const r=instrument?.run
  if(markers.length===2) {
    const [a,b]=markers
    if(analysisMode==='height') {
      const g=Math.max(0,a.y-.03),twoD=Math.max(0,b.y-.03)
      out.textContent=`G ${fmt(g)} · 2D ${fmt(twoD)} · 2D/G ${fmt(g>.05?twoD/g:null)}`
      if(g>.05) r.analysis={...r.analysis,markedRatio:twoD/g}
      return
    }
    if(analysisMode==='width') {
      const center=(a.x+b.x)/2,width=Math.abs(b.x-a.x)
      const top=peak(r.points,center,.55)?.y??0
      const half=top/2,plausible=width>.07&&half>2&&Math.abs(a.y-half)<half*.42&&Math.abs(b.y-half)<half*.42
      const value=plausible?scherrerSize(width,center,r.parameters.strainPercent):null
      out.textContent=`Half ${fmt(half)}% · Δ ${fmt(width)}° · D ${fmt(value)} nm`
      if(value!=null) r.analysis={...r.analysis,measuredFwhm:width,scherrerNm:value}
      return
    }
    if(analysisMode==='tauc') {
      const gap=Math.abs(b.y-a.y)>.001?a.x-a.y*(b.x-a.x)/(b.y-a.y):null
      out.textContent=`Intercept ${gap&&gap>0?fmt(gap)+' eV':'—'}`
      if(gap&&gap>0) r.analysis={...r.analysis,taucGapEv:gap}
      return
    }
  }
  if(probe) {
    const {axes}=plotted()
    const unit=title=>title.match(/\(([^()]*)\)$/)?.[1]??''
    out.textContent=`${fmt(probe.x)} ${unit(axes.xTitle)} · ${fmt(probe.y)} ${unit(axes.yTitle)}`
  } else out.textContent=''
}
function stationEvent(i,now) {
  const event=i.event
  if(!event) return
  i.event=''
  const question=guides.get(i.id).event(event,now,i.run)
  if(i!==instrument||space!=='bench') {
    if(question&&protocol.tier===1) {
      const prior=threads.get(i.id)??[]
      threads.set(i.id,[...prior,{role:'guide',text:question}].slice(-24))
    }
    return
  }
  if(event==='started') {
    sheet='run';revealResult()
    markers=[];analysisMode='';probe=null;observedAt=now;observedRun=i.run?.serial??0
  }
  if(event==='measured') {
    sheet='run';revealResult()
    if(protocol.tier===1) room?.react('Point')
  }
  if(event==='interlock') closeResult()
  if(protocol.tier===1) {
    line(question)
    if(event==='vacuum') room?.react('Clap')
    if(event==='pumpDown') room?.react('WatchGauge')
    if(event==='annealed') room?.react('Nod')
    if(event==='hotVent') room?.react('Wince')
  }
  updateResult()
}
function loop(now) {
  requestAnimationFrame(loop)
  const dt=(now-last)/1000;last=now
  if(space==='home') return
  clock.advance(dt,s=>instruments.forEach(i=>i.tick(s)),()=>!skipDone||skipDone()||clock.seconds>=skipDeadline)
  if(!clock.skipping) skipDone=null
  const seen=protocol.active?.protocol.stations??(instrument?[instrument.id]:[])
  for(const id of seen) {
    const i=instruments.get(id)
    log.sample(id,()=>i.snapshot(),clock.skipping||clock.speed>=600?30:5)
  }
  instruments.simSeconds=clock.seconds
  labBridge?.poll()
  protocol.watch()
  const seconds=now/1000
  instruments.forEach(i=>stationEvent(i,seconds))
  paintAge+=dt
  if(space!=='bench'||paintAge<.15||!instrument) return
  paintAge=0
  clockUI()
  $('sample-box').hidden=(room?.handCount()??0)<2
  if(protocol.tier===1&&instrument.run?.complete===false&&observedRun===instrument.run.serial&&seconds-observedAt>20&&!clock.paused) {
    observedAt=seconds;line(guide.event('observing',seconds))
  }
  updateClipboard();updateResult()
}
requestAnimationFrame(loop)

function shortAnswer(value) {
  const s=String(value||'').trim()
  const question=(s.match(/[^.?!]*\?/g)||[]).at(-1)?.trim()
  const concise=question?.split(/\s+/).length<=12
  return concise?question:''
}
async function ask(input) {
  const question=String(input||'').trim().slice(0,900)
  if(!question||busy||protocol.quiet) return
  const target=labs.find(l=>question.toLowerCase().includes(l.id)||question.toLowerCase().includes(l.name.toLowerCase()))
  if(target&&/\b(?:go|take me|visit|open)\b/i.test(question)) {go(target.id);return}
  stopListen();window.speechSynthesis?.cancel()
  messages.push({role:'user',text:question});renderChat();$('message').value=''
  const next=instrument?.checklist().find(c=>!c.done)?.text
  const result=guide?.reply(question,instrument.run,instrument.previous,next)??{answer:welcome,local:true}
  if(result.judgment==='supports') room?.react(guide.attempts>1?'Celebrate':'Nod')
  if(result.judgment==='contradicts') room?.react('Shake')
  if(!gemini||result.local||!guide) {setVoice('IDLE');line(result.answer);return}
  busy=true;setVoice('THINK')
  $('talkform').lastElementChild.disabled=true
  const token=++requestId
  request=new AbortController()
  let answer=result.answer
  const payload={question,...guide.send(instrument.run,instrument.previous),protocolDeviations:protocol.deviations,history:messages.slice(-6,-1).map(m=>({...m,text:m.text.slice(0,400)}))}
  try {
    const response=await fetch('/api/guide',{method:'POST',signal:request.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
    if(!response.ok) throw Error('provider')
    const data=await response.json()
    answer=shortAnswer(data.answer)||answer
  } catch {
    if(token===requestId) $('voice-info').textContent='Using built-in tutor'
  } finally {
    if(token===requestId) {
      busy=false;$('talkform').lastElementChild.disabled=false
      setVoice('IDLE');line(answer)
    }
  }
}
$('talkform').onsubmit=e=>{e.preventDefault();void ask($('message').value)}
$('hint').onclick=()=>ask('Give me a hint')
$('next').onclick=()=>ask('Next question')
$('tell').onclick=()=>ask('Tell me the answer')
function microphone() {
  if(busy) return
  if(recognition) {stopListen();setVoice('IDLE');return}
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Recognition) {$('voice-info').textContent='Type to talk with Fahim';$('message').focus();return}
  window.speechSynthesis?.cancel()
  const r=recognition=new Recognition()
  r.lang=navigator.language||'en-US';r.interimResults=false
  r.onresult=e=>{
    const text=e.results[0][0].transcript
    stopListen();spoken=true;soundUI();void ask(text)
  }
  r.onerror=()=>{$('voice-info').textContent='Microphone unavailable. Type below.'}
  r.onend=()=>{if(recognition===r) {recognition=null;$('talk').lastElementChild.textContent='Use microphone';setVoice('IDLE')}}
  try {r.start();setVoice('LISTEN');$('talk').lastElementChild.textContent='Stop listening'}
  catch {stopListen();setVoice('IDLE')}
}
$('home-talk').onclick=()=>chat(true,true)
$('fahim-bubble').onclick=()=>chat($('conversation').hidden)
$('chat-close').onclick=()=>{chat(false);stopListen();if(voice==='LISTEN')setVoice('IDLE')}
$('talk').onclick=microphone
$('sound').onclick=()=>{
  spoken=!spoken;storage.write('spoken',spoken);soundUI()
  if(spoken) say(lastQuestion)
  else {window.speechSynthesis?.cancel();setVoice('IDLE')}
}
function updateCount() {$('count').textContent=notes.length}
$('save').onclick=()=>{
  const r=instrument?.run
  if(!r?.complete) return
  const note={...structuredClone(r),version:2,at:new Date().toISOString(),prediction:structuredClone(guide.measuredPrediction)}
  notes=[note,...notes].slice(0,100)
  const saved=storage.write('runs',notes)
  labBridge?.save(note)
  updateCount();toast(saved?'Run saved':'Saved for this session')
}
function notebook() {
  modalOpen('notes','Lab notebook')
  const body=$('dialog-body');body.className='notes'
  const earned=Object.keys(protocol.licences)
  if(earned.length) {
    const licences=el('section',null,'notebook-licences')
    licences.append(el('h3','Instrument licences'),...earned.map(id=>el('span',find(id)?.name??id,'glass')))
    body.append(licences,button('Protocol attempts',()=>protocol.history()))
  }
  if(!notes.length) {body.append(el('p','Save a completed measurement here.'));return}
  body.append(button('Export runs',()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'}))
    const a=document.createElement('a');a.href=url;a.download='fahim-runs.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }))
  for(const n of notes) {
    const station=find(n.id),i=instruments.get(n.id)
    const article=el('article')
    article.append(el('strong',`${station.name} · ${fmt(n.value)} ${n.unit??''}`))
    article.append(el('small',new Date(n.at).toLocaleString()))
    if(n.sampleId) article.append(el('small','Sample '+n.sampleId.slice(0,8)))
    const params=n.controls??Object.entries(n.parameters).filter(([k])=>i.controls.some(c=>c.key===k&&!['click','hold'].includes(c.kind)))
      .map(([k,v])=>{const c=i.controls.find(c=>c.key===k);return `${c.label} ${fmt(v)} ${c.unit??''}`})
    const details=el('details')
    details.append(el('summary','Settings'),el('p',params.join(' · ')))
    article.append(details)
    article.append(button('Repeat settings',()=>{
      for(const c of i.controls) {
        if(c.kind==='drag-rotary'&&c.unit!==undefined&&Object.hasOwn(n.parameters,c.key)) i.set(c.key,n.parameters[c.key])
      }
      if(n.points.length) i.previous=n
      go(n.id)
    }))
    body.append(article)
  }
}
$('tab-notes').onclick=notebook
function updateBraceletPreview() {
  const station=$('bracelet-station')
  if(!station)return
  const id=space==='bench'?lab?.id:null
  station.textContent=benchCodes[id]??'LAB'
  $('bracelet-mode').textContent=['Learn','Practice','Protocol','Challenge'][protocol.tier-1]
  $('bracelet-status').textContent={LISTEN:'Listening',THINK:'Thinking',TALK:'Speaking'}[voice]??'Ready'
  const licence=$('bracelet-licence'),recent=Object.keys(protocol.licences).at(-1)
  licence.textContent=recent?`Licence · ${recent.toUpperCase()}`:''
}
function bracelet() {
  const names={UPWARD:'Fahim Mirage Up',AERIAL:'Fahim Mirage'}
  modalOpen('device',names[device.optic]??'Fahim Crest')
  const body=$('dialog-body'),wrap=el('div',null,'device-row'),img=el('img',null,'oled')
  img.src='/assets/oled-face.png';img.alt='Fahim’s portrait'
  const screen=el('div',null,'bracelet-preview'),labels=el('div')
  for(const [tag,id] of [['strong','bracelet-station'],['small','bracelet-mode'],['small','bracelet-status'],['small','bracelet-licence']]) {
    const label=el(tag);label.id=id;labels.append(label)
  }
  screen.append(img,labels);wrap.append(screen,el('p',device.info));body.append(wrap)
  updateBraceletPreview()
  const legacyGesture='Slide out for a question. Slide home to quiet Fahim.'
  const gestures={
    UPWARD:'Hold the wrist level, look down over the lens, and press the button to reveal Fahim.',
    AERIAL:'Press the wrist button to reveal Fahim and ask a question. Press again to quiet the guide.',
    REFLECTOR:'Lift the clear panel for a question. Fold it down to quiet Fahim.'
  }
  body.append(el('p',gestures[device.optic]??(device.info==='Connected · OLED ready'
    ?legacyGesture:'Connect your bracelet or try the focus gesture on screen.')))
  body.append(button(plugged()?'Disconnect USB':'Connect USB',async e=>{
    e.currentTarget.disabled=true
    try {await connect()} catch(err) {toast(err.name==='NotFoundError'?'No device selected':'USB connection failed')}
    if(modal==='device') bracelet()
  },'primary'))
  body.append(button('Try focus gesture',()=>{$('dialog').close();device.onSlide('focus')}))
}
$('bracelet').onclick=bracelet
device.onChange=()=>{if(modal==='device')bracelet()}
device.onSlide=gesture=>{
  if(gesture==='home') {cancel();chat(false);return}
  if(protocol.quiet) return
  chat(true)
  if(guide) line(guide.next(instrument.checklist().find(c=>!c.done)?.text))
  else line(welcome)
}
updateCount();renderChat();soundUI();setVoice('IDLE');displayLicence(Object.keys(protocol.licences).at(-1)?.toUpperCase()??'')
if(notes.length) storage.write('runs',notes)
fetch('/api/status').then(r=>r.json()).then(v=>{gemini=Boolean(v.gemini);if(voice==='IDLE')setVoice('IDLE')}).catch(()=>{})
if(welcomeMode){
  route('home')
  $('home').setAttribute('aria-label','TIVES Academy welcome')
  createHomeGuide($('avatar-mesh'),reduced).then(character=>{home=character;$('avatar-still').hidden=true}).catch(()=>{})
}else{
  openFloor()
  if(academyQuery.get('station'))go(academyQuery.get('station'))
}
if(academyQuery.get('protocol'))protocol.open(academyQuery.get('protocol'))
if(academyQuery.has('notebook'))notebook()

const embed=academyQuery.get('embed')==='1'&&window.parent!==window
const embeddedOrigin=embed&&document.referrer?new URL(document.referrer).origin:''
function postLabEvidence(evidence) {
  if(embeddedOrigin) window.parent.postMessage({type:'tives-lab-evidence',evidence},embeddedOrigin)
}
if(embeddedOrigin) {
  addEventListener('message',event=>{
    if(event.origin!==embeddedOrigin||event.source!==window.parent||event.data?.type!=='tives-lab-task')return
    const task=event.data.task
    if(!task||task.station!==academyQuery.get('station'))return
    labBridge=loadLabBridge(academyQuery,log,$('academy-lab'),task,postLabEvidence)
    if(instrument?.id===task.station){
      instrument.record('event','arrive',task.station)
      $('academy-lab').hidden=false
    }
  })
  window.parent.postMessage({type:'tives-lab-ready'},embeddedOrigin)
}
