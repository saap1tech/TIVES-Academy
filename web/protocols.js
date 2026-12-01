import {chartAxes,chartPoint,drawChart,evaluate,injectFault,parameterise,protocols,randomSource,snap,unknownSample} from './assets/room.js'

const byId=id=>document.getElementById(id)
const tierNames=['','Learn','Practice','Protocol','Challenge']
const stamp=seconds=>seconds<60?`${Math.round(seconds)} s`:`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
const reviewSegments={
  'cvd-raman-01':{gloves:'s5',laserPPE:'s5','same-foil':'s3','complete-raman':'s3',target:'s3',default:'s4'},
  'unknown-01':{shutter:'s5','same-powder':'s2','complete-uvvis':'s2',default:'s2'},
}
function input(label,type='text',initial='') {
  const wrapper=document.createElement('label'),control=document.createElement(type==='textarea'?'textarea':'input')
  if(type!=='textarea') control.type=type
  control.value=initial
  wrapper.append(label,control)
  return {wrapper,control}
}

export function createProtocols(ctx) {
  const {storage,el,button,clock,instruments,log,open,go,stationLabel,getStation,getRoom,toast,onMode}=ctx
  let tier=1,active=null,replayed=null
  let licences=storage.read('licences',{})
  let attempts=storage.read('attempts',[])
  if(!licences||Array.isArray(licences)||typeof licences!=='object') licences={}
  if(!Array.isArray(attempts)) attempts=[]
  let lastEvaluated=null
  let scanIndex=0
  const permitted=p=>!p.requires?.some(id=>!licences[id])
  const current=()=>active?.protocol??null
  const resultRuns=()=>Object.fromEntries((current()?.stations??[]).flatMap(id=>{
    const run=instruments.get(id)?.run
    return run?.complete&&run.serial>active.serials[id]?[[id,run]]:[]
  }))
  const labels=()=>tier<3||byId('protocol-labels').checked
  function sync() {
    document.body.dataset.tier=String(tier)
    byId('mode-chip').textContent=tierNames[tier]
    byId('protocol-hud').hidden=!active
    byId('protocol-labels-row').hidden=tier<3
    getRoom()?.mode(tier,labels())
    getRoom()?.licences(Object.keys(licences))
    onMode(tier)
  }
  function show(kind,title,cls='protocol-dialog') {
    open(kind,title)
    const body=byId('dialog-body')
    body.className=cls
    return body
  }
  function binder() {
    if(replayed) return
    const body=show('protocols','Lab protocols')
    if(active) {
      body.append(el('h3',active.protocol.title),el('p',active.protocol.objective),
        button('Resume run',()=>byId('dialog').close()),button('Record measurements',records),button('Abort attempt',abort))
      return
    }
    const modes=el('div',null,'protocol-mode-row')
    modes.append(button('Learn',()=>{tier=1;byId('dialog').close();sync()}),
      button('Practice',()=>{
        const p=protocols.find(p=>p.tier===3&&p.stations[0]===getStation())??protocols[0]
        overview(p,2)
      }))
    body.append(modes,el('h3','Instrument sign-offs'))
    for(const p of protocols.filter(x=>x.tier===3)) body.append(card(p))
    body.append(el('h3','Challenges'))
    for(const p of protocols.filter(x=>x.tier===4)) body.append(card(p))
    if(attempts.length) body.append(button('Previous attempts',history))
  }
  function card(p) {
    const row=el('article',null,'protocol-card')
    const name=button(p.title,()=>overview(p,p.tier),'card-link')
    name.disabled=!permitted(p)
    row.append(name,el('small',`${p.stations.map(stationLabel).join(' → ')} · ${Math.round(p.timeBudget/60)} sim min`))
    if(p.licence?.length) row.append(el('small',`Licence · ${p.licence.map(stationLabel).join(', ')}`))
    if(!permitted(p)) row.append(el('small',`Requires ${p.requires.map(stationLabel).join(', ')} licence`))
    return row
  }
  function describe(p,targets,mode=3) {
    const d=el('div',null,'protocol-summary')
    d.append(el('p',p.objective))
    if(mode===4) return d
    const mapping=el('dl',null,'protocol-params')
    for(const [key,value] of Object.entries(targets)) mapping.append(el('dt',p.labels[key]??key),el('dd',String(value)))
    if(mapping.children.length) d.append(mapping)
    return d
  }
  function overview(p,mode) {
    if(mode===4&&!permitted(p)) return
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]||1
    const proposed={protocol:p,tier:mode,seed,targets:parameterise(p,seed),order:[],hypothesis:'',prediction:''}
    const body=show('protocol-card',p.title)
    body.append(describe(p,proposed.targets,mode),
      el('small',`${tierNames[mode]} · ${Math.round(p.timeBudget/60)} sim min`))
    if(mode!==4) {
      body.append(el('p',p.materials.join(' · ')),el('h3','Acceptance criteria'))
      const criteria=el('ul')
      for(const c of p.criteria) criteria.append(el('li',c.label))
      body.append(criteria)
    }
    if(mode>=3) {
      const label=input('Show hover labels ','checkbox')
      label.control.checked=storage.read('protocolLabels',false)
      label.control.onchange=()=>{byId('protocol-labels').checked=label.control.checked;storage.write('protocolLabels',label.control.checked)}
      body.append(label.wrapper)
    }
    body.append(button('Plan experiment',()=>plan(proposed)))
    if(mode<4) body.append(button('Start run',()=>start(proposed),'primary'))
  }
  function plan(proposed) {
    const p=proposed.protocol,body=show('pre-lab','Pre-lab plan')
    body.append(describe(p,proposed.targets,proposed.tier))
    const hypothesis=input('Hypothesis','textarea',proposed.hypothesis)
    const predict=input('Predicted result','text',proposed.prediction)
    const list=el('ol',null,'protocol-sort')
    let dragged=-1
    const move=(from,to)=>{
      if(from<0||to<0||from>=proposed.order.length||to>=proposed.order.length) return
      proposed.order.splice(to,0,proposed.order.splice(from,1)[0]);render()
    }
    // Challenges use planning categories so reference SOP steps stay hidden.
    const cards=proposed.tier===4?{
      goal:'Define acceptance criteria', setup:'Choose a setup', collect:'Collect measurements',compare:'Compare the evidence'
    }:Object.fromEntries(p.steps.map(s=>[s.id,s.label]))
    if(!proposed.order.length) {
      proposed.order=Object.keys(cards)
      const random=randomSource(proposed.seed)
      for(let n=proposed.order.length-1;n>0;n--) {
        const other=Math.floor(random()*(n+1))
        ;[proposed.order[n],proposed.order[other]]=[proposed.order[other],proposed.order[n]]
      }
    }
    const render=()=>{
      list.replaceChildren(...proposed.order.map((id,index)=>{
        const item=el('li')
        item.draggable=true
        item.ondragstart=e=>{dragged=index;e.dataTransfer.setData('text/plain',id)}
        item.ondragover=e=>e.preventDefault()
        item.ondrop=e=>{e.preventDefault();move(dragged,index)}
        const up=button('↑',()=>move(index,index-1)),down=button('↓',()=>move(index,index+1))
        up.setAttribute('aria-label','Move '+cards[id]+' up');down.setAttribute('aria-label','Move '+cards[id]+' down')
        up.disabled=index===0;down.disabled=index===proposed.order.length-1
        item.append(el('span',cards[id]),up,down)
        return item
      }))
    }
    render()
    body.append(list,hypothesis.wrapper,predict.wrapper,button('Start run',()=>{
      proposed.hypothesis=hypothesis.control.value.trim()
      proposed.prediction=predict.control.value.trim()
      if(proposed.tier===4&&(!proposed.hypothesis||!proposed.prediction)) {
        toast('Record a hypothesis and prediction');return
      }
      start(proposed)
    },'primary'))
  }
  function start(proposed) {
    for(const id of proposed.protocol.stations) {
      const blocked=instruments.get(id).resetBlock()
      if(blocked) {toast(`${stationLabel(id)} · ${blocked}`);return}
    }
    tier=proposed.tier
    active={...proposed,records:{},report:{claim:'',reasoning:'',evidence:[],answer:-1},
      index:log.entries.length,startSim:clock.seconds,startReal:performance.now()/1000,
      serials:Object.fromEntries(proposed.protocol.stations.map(id=>[id,instruments.get(id).serial]))}
    scanIndex=active.index
    for(const id of proposed.protocol.stations) {
      const i=instruments.get(id)
      i.reset()
      injectFault(proposed.protocol.fault,i,proposed.seed)
    }
    byId('protocol-labels').checked=storage.read('protocolLabels',false)
    byId('protocol-title').textContent=proposed.protocol.title
    byId('protocol-sop').hidden=tier!==2
    byId('dialog').close()
    sync()
    go(proposed.protocol.stations[0])
    const item=proposed.protocol.fault==='unknown'?unknownSample(proposed.seed):null
    active.requiredSampleId=item?.id
    getRoom()?.setUnknown(item)
  }
  function targets() {
    if(!active) return
    const body=show('protocol-targets',active.protocol.title)
    body.append(describe(active.protocol,active.targets,tier))
  }
  function peek() {
    if(tier!==2||!active) return
    instruments.get(getStation()??active.protocol.stations[0])?.record('peek','sop')
    const body=show('protocol-sop','Procedure reference')
    const list=el('ol')
    for(const step of active.protocol.steps) list.append(el('li',step.label))
    body.append(list)
  }
  function records() {
    if(!active) return
    const body=show('protocol-records','Notebook measurements')
    const fields=active.protocol.records.map(field=>{
      const row=input(`${field.label} (${field.unit})`,'number',String(active.records[field.key]??''))
      row.control.step='any'
      body.append(row.wrapper)
      return {field,control:row.control}
    })
    body.append(button('Save entries',()=>{
      for(const {field,control} of fields) {
        if(control.value.trim()&&Number.isFinite(control.valueAsNumber)) {
          active.records[field.key]=control.valueAsNumber
          instruments.get(getStation()??active.protocol.stations[0])?.record('event','record:'+field.key,control.valueAsNumber)
        }
      }
      byId('dialog').close()
      toast('Measurements recorded')
    },'primary'))
  }
  function report() {
    if(!active) return
    const runs=resultRuns()
    if(active.protocol.stations.some(id=>!runs[id])) {toast('Complete each assigned measurement');return}
    const body=show('protocol-report','Report and evidence')
    const state=active.report
    for(const [key,label] of [['claim','Claim'],['reasoning','Reasoning']]) {
      const field=input(label,'textarea',state[key])
      field.control.maxLength=900
      field.control.oninput=()=>{state[key]=field.control.value}
      body.append(field.wrapper)
    }
    const select=document.createElement('select')
    select.setAttribute('aria-label','Evidence station')
    for(const id of Object.keys(runs)) select.add(new Option(stationLabel(id),id))
    const canvas=el('canvas',null,'protocol-plot')
    canvas.tabIndex=0
    canvas.setAttribute('aria-label','Evidence plot. Use arrows and Enter.')
    const evidence=el('ul',null,'protocol-evidence')
    let point=null
    const render=()=>{
      const r=runs[select.value]
      drawChart(canvas,{axes:chartAxes(r.id,r),points:r.points,probe:point,
        markers:state.evidence.filter(e=>e.station===r.id)})
      evidence.replaceChildren(...state.evidence.map((p,index)=>{
        const row=el('li',`${stationLabel(p.station)} · ${p.x.toFixed(3)} / ${p.y.toFixed(3)} `)
        row.append(button('Remove',()=>{state.evidence.splice(index,1);render()}))
        return row
      }))
    }
    const pin=()=>{
      if(!point) return
      const r=runs[select.value]
      if(state.evidence.length<12&&!state.evidence.some(p=>p.station===r.id&&p.x===point.x))
        state.evidence.push({station:r.id,serial:r.serial,...point})
      render()
    }
    canvas.onclick=e=>{
      const box=canvas.getBoundingClientRect(),r=runs[select.value]
      point=snap(r.points,chartPoint(chartAxes(r.id,r),box.width,box.height,e.clientX-box.left,e.clientY-box.top).x)
      pin()
    }
    canvas.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key)) return
      e.preventDefault()
      const source=runs[select.value].points
      if(e.key==='Enter'||e.key===' ') {pin();return}
      const n=Math.max(0,source.indexOf(point))+(e.key==='ArrowLeft'?-1:1)
      point=source[Math.max(0,Math.min(source.length-1,n))]
      render()
    }
    select.onchange=()=>{point=null;render()}
    const question=active.protocol.report
    const reply=document.createElement('select')
    reply.setAttribute('aria-label',question.label)
    const defaultOption=new Option('Choose an interpretation','-1')
    defaultOption.disabled=true
    reply.add(defaultOption)
    question.options.forEach((option,index)=>reply.add(new Option(option,String(index))))
    reply.value=String(state.answer)
    reply.onchange=()=>{state.answer=Number(reply.value)}
    const acceptance=document.createElement('select')
    acceptance.setAttribute('aria-label','Did the data meet acceptance criteria?')
    acceptance.add(new Option('Judge the measured criteria',''))
    acceptance.options[0].disabled=true
    acceptance.add(new Option('Met the criteria','yes'))
    acceptance.add(new Option('Missed the criteria','no'))
    acceptance.value=state.criterionMet==null?'':state.criterionMet?'yes':'no'
    acceptance.onchange=()=>{state.criterionMet=acceptance.value==='yes'}
    body.append(select,canvas,evidence,el('p','Did the data meet acceptance criteria?'),acceptance,
      el('p',question.label),reply,button('Submit run',()=>{
      if(!state.claim.trim()||!state.reasoning.trim()||state.answer<0||state.criterionMet==null||
        active.protocol.stations.some(id=>!state.evidence.some(e=>e.station===id))) {
        toast('Complete the report and pick data');return
      }
      finish(false)
    },'primary'))
    requestAnimationFrame(render)
  }
  function abort() {
    if(!active) return
    const body=show('protocol-abort','Abort attempt')
    body.append(el('p','Active instruments keep their current state.'),
      button('Resume',()=>byId('dialog').close()),button('Abort attempt',()=>finish(true),'primary'))
  }
  function finish(aborted) {
    const a=active
    if(!a) return
    const inputData={targets:a.targets,log:log.since(a.index),runs:resultRuns(),records:a.records,requiredSampleId:a.requiredSampleId,
      report:a.report,startSim:a.startSim,startReal:a.startReal,endSim:clock.seconds,endReal:performance.now()/1000}
    const verdict=evaluate(a.protocol,inputData)
    const pass=!aborted&&verdict.pass
    const item={id:crypto.randomUUID(),protocol:a.protocol.id,title:a.protocol.title,tier,pass,aborted,at:new Date().toISOString(),
      seed:a.seed,hypothesis:a.hypothesis,prediction:a.prediction,order:a.order,...inputData,verdict}
    if(pass&&tier>=3) for(const id of a.protocol.licence??[]) licences[id]={protocol:a.protocol.id,at:item.at}
    attempts=[item,...attempts].slice(0,8)
    if(!storage.write('attempts',attempts)) {
      attempts=attempts.slice(0,3)
      if(!storage.write('attempts',attempts)) toast('Attempt stored for this session')
    }
    storage.write('licences',licences)
    active=null;tier=1
    getRoom()?.setUnknown(null)
    sync()
    ctx.onLicences(Object.keys(licences))
    lastEvaluated=item
    ctx.onAttempt?.(item)
    debrief(item)
  }
  function debrief(item) {
    const title=item.aborted?'Attempt aborted':item.pass?'Sign-off passed':'Sign-off incomplete'
    const body=show('protocol-debrief',item.tier===2?'Practice debrief':title)
    body.append(el('p',item.title))
    const results=el('dl',null,'protocol-params')
    for(const [key,value] of Object.entries(item.verdict.breakdown)) {
      if(value.possible) results.append(el('dt',key),el('dd',`${value.met} / ${value.possible}`))
    }
    const efficiency=item.verdict.efficiency
    body.append(results,el('small',`Sim ${stamp(efficiency.sim)} · Real ${stamp(efficiency.real)} · Gas ${efficiency.gas.toFixed(0)} scc · SOP peeks ${efficiency.peeks}`))
    const times=el('ol',null,'protocol-timeline')
    const listed=[...item.verdict.results].sort((a,b)=>(a.sim??Infinity)-(b.sim??Infinity))
    for(const step of listed) {
      const row=el('li',null,step.pass?'passed':step.critical?'critical':'deviation')
      const time=step.sim==null?'':stamp(step.sim-item.startSim)+' · '
      row.append(el('span',time+step.label))
      if(!step.pass&&step.entry) row.append(button('Replay',()=>{
        const room=getRoom()
        if(!room) return
        byId('dialog').close()
        replayed={item,paused:clock.paused}
        clock.paused=true
        room.replay(step.entry,item.runs[step.entry.station])
        byId('replay-banner').hidden=false
        byId('replay-time').textContent=time+step.entry.station.toUpperCase()
      }))
      times.append(row)
    }
    body.append(el('h3','Checks against protocol'),times)
    const review=reviewSegments[item.protocol]
    if(review&&!item.pass&&item.verdict.deviations.length){
      const [first]=item.verdict.deviations
      const anchor=el('a','Review on the board','card-link')
      anchor.href='/academy.html?lesson=sc-0-1#seg='+encodeURIComponent(review[first.id]??review.default)
      body.append(anchor)
    }
    const actions=el('details')
    actions.append(el('summary','Recorded actions'))
    actions.addEventListener('toggle',()=>{
      if(!actions.open||actions.querySelector('ol')) return
      const rows=el('ol',null,'protocol-timeline')
      for(const e of item.log??[]) {
        if(e.kind==='snapshot') continue
        const action=e.key.replace(/([a-z])([A-Z])/g,'$1 $2')
        const value=typeof e.value==='number'?' · '+Number(e.value.toFixed(3)):''
        rows.append(el('li',`${stamp(e.sim-item.startSim)} · ${stationLabel(e.station)} · ${action}${value}`))
      }
      actions.append(rows)
    })
    body.append(actions)
    const questions=item.verdict.deviations.flatMap(r=>r.question?[r.question]:[]).slice(0,2)
    if(questions.length) {
      const unique=[...new Set(questions)]
      body.append(el('h3','Fahim’s debrief'))
      for(const q of unique) body.append(el('p',q))
      const reflection=input('Your reflection','textarea',item.reflection??'')
      reflection.control.maxLength=800
      body.append(reflection.wrapper,button('Save reflection',()=>{
        item.reflection=reflection.control.value.trim()
        storage.write('attempts',attempts)
        toast('Reflection recorded')
      }))
      ctx.onDebrief(questions)
    }
    body.append(button('Export attempts',exportAttempts),button('All protocols',binder))
  }
  function history() {
    const body=show('protocol-history','Protocol attempts')
    for(const item of attempts) body.append(button(`${item.title} · ${item.aborted?'Aborted':item.pass?'Passed':'Review'}`,()=>debrief(item)))
    body.append(button('Export attempts',exportAttempts))
  }
  function exportAttempts() {
    const link=document.createElement('a')
    const url=URL.createObjectURL(new Blob([JSON.stringify(attempts,null,2)],{type:'application/json'}))
    link.href=url;link.download='fahim-attempts.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),500)
  }
  function watch() {
    if(!active) return
    byId('protocol-time').textContent=stamp(clock.seconds-active.startSim)
    const entries=log.since(scanIndex)
    scanIndex=log.entries.length
    for(const entry of entries) {
      if(!current().stations.includes(entry.station)||entry.kind!=='event') continue
      const safety=entry.key==='hotVent'||entry.key==='shutterOpenDoor'||entry.key==='shutterTrip'||entry.key==='laserPPE'||
        entry.key==='gasAdmitted'&&Number(entry.value)>=1
      if(safety) {
        toast('Stop! Check instrument safety')
        getRoom()?.react(entry.key==='hotVent'?'Wince':'Think')
      }
    }
  }
  function endReplay() {
    if(!replayed) return false
    const {item,paused}=replayed
    replayed=null
    getRoom()?.endReplay()
    clock.paused=paused
    byId('replay-banner').hidden=true
    debrief(item)
    return true
  }
  byId('protocols').onclick=binder
  byId('mode-chip').onclick=binder
  byId('protocol-targets').onclick=targets
  byId('protocol-sop').onclick=peek
  byId('protocol-record').onclick=records
  byId('protocol-submit').onclick=report
  byId('protocol-abort').onclick=abort
  byId('replay-end').onclick=endReplay
  byId('protocol-labels').onchange=()=>{
    storage.write('protocolLabels',byId('protocol-labels').checked)
    sync()
  }
  return {binder,watch,sync,endReplay,history,open(id){
    const protocol=protocols.find(entry=>entry.id===id)
    if(!protocol||active||!permitted(protocol)){binder();return}
    overview(protocol,protocol.tier)
  },get licences(){return licences},get tier(){return tier},
    get active(){return active},get quiet(){return tier>=3||!!replayed},get deviations(){return lastEvaluated?.verdict.deviations.slice(0,2).map(
      ({label,critical,sim})=>({label,critical,sim}))??[]}}
}
