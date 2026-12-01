const key=id=>'tives.tour.'+id

export function tourPredicate(predicate, e) {
  if(predicate==='event:arrive:'+e.station)return e.kind==='event'&&e.key==='arrive'
  if(predicate==='event:gloves:'+e.station)return e.kind==='set'&&e.key==='gloves'&&e.value===1
  if(predicate==='event:pick:copper')return e.kind==='event'&&e.key==='picked:copper'
  return predicate==='clock:'+e.value&&e.kind==='event'&&e.key==='clock'
}

export function loadLabBridge(query, log, element, embeddedTask, send) {
  const lesson=query.get('tour')??embeddedTask?.lesson??''
  let task=embeddedTask
  try {if(lesson&&!task)task=JSON.parse(sessionStorage.getItem(key(lesson)))} catch {}
  if(!task||(!embeddedTask&&(task.lesson!==lesson||task.station!==query.get('station'))))return null
  const steps=Array.isArray(task.tour)?task.tour:[]
  const list=element.querySelector('ol')
  const message=element.querySelector('p')
  const back=element.querySelector('a')
  list.replaceChildren()
  back.hidden=Boolean(embeddedTask)
  back.href='/academy.html?lesson='+encodeURIComponent(lesson)
  if(task.segment)back.hash='seg='+encodeURIComponent(task.segment)
  element.querySelector('h2').textContent=task.goal||'Classroom lab tour'
  message.textContent=steps.length?'Complete each step at the bench.':'Save a completed measurement to bring it back to the board.'
  const done=new Set()
  let cursor=log.entries.length
  let reported=false
  function report(type) {
    if(embeddedTask||!lesson)return
    try {
      const learner=localStorage.getItem('tives.learner')||crypto.randomUUID()
      localStorage.setItem('tives.learner',learner)
      void fetch('/api/academy/event',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type,learner,lesson,concept:task.station,event:crypto.randomUUID()})}).catch(()=>{})
    } catch {}
  }
  const items=steps.map(step=>{
    const row=document.createElement('li')
    row.textContent=step.goal
    list.append(row)
    return row
  })
  function poll() {
    for(const entry of log.since(cursor)) {
      if(entry.station!==task.station)continue
      for(const [i,step] of steps.entries()) {
        if(done.has(i)||!tourPredicate(step.done,entry))continue
        done.add(i)
        items[i].classList.add('done')
        items[i].setAttribute('aria-label','Complete: '+step.goal)
      }
    }
    cursor=log.entries.length
    if(steps.length&&done.size===steps.length&&!reported) {
      reported=true
      message.textContent=send?'Tour complete. Save a measurement to add lab evidence.':'Tour complete. You can return to the board or save a lab measurement first.'
      send?.({station:task.station,steps:steps.map(step=>step.id)})
      report('tour_finished')
    }
  }
  return {poll,save(run){
    if(run.id!==task.station||!run.complete)return
    const points=run.points.slice(0,5000).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))
    if (lesson&&!embeddedTask) {
      try {localStorage.setItem('tives.evidence.'+lesson,JSON.stringify({station:run.id,points,unit:run.unit,metric:run.metric}))} catch {}
    }
    send?.({station:run.id,points,unit:run.unit,metric:run.metric,steps:[...done].map(i=>steps[i].id)})
    report('lab_saved')
    message.textContent='Measurement saved. Return to the board to see your trace.'
  }}
}
