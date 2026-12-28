import {resolveTimeline} from './timeline.mjs'
import {teacherDirection,teacherMark} from './direction.mjs'
import {speakSentences} from './answer-audio.mjs'
import {mountBoard,element} from './live.mjs'
import {mountWidget} from './widgets.mjs'
import {mountCheck} from './checks.mjs'

const clockText=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')

export function mountClassroom(root, lesson, options={}) {
  let model=resolveTimeline(lesson,options.timings)
  const key='tives.classroom.'+lesson.id
  const restore=()=>{
    try{return JSON.parse(localStorage.getItem(key))||{}} catch{return {}}
  }
  const saved=options.position??restore()
  const notes=(Array.isArray(saved.notes)?saved.notes:[]).slice(-80)
  const checks=new Map(lesson.checks.map(check=>[check.id,check]))
  const passed=new Set(saved.passed??[])
  let index=Math.max(0,model.segments.findIndex(s=>s.id===saved.segment))
  let seconds=Math.max(0,Math.min(saved.seconds||0,model.segments[index].end-model.segments[index].start))
  let teacher=null, awake=false, coachAction='', coachTimer=0, questionRequest=null, voiceMeter=null, meterContext=null
  const witnessed=new Set()
  let playing=false, stamp=0, request=0, widget=null, widgetFrame=()=>{}, voice=null, voiceURL=null, audio=null, silent=false, saveAt=0
  root.classList.add('classroom')
  root.innerHTML=`
    <div class="lesson-heading"><h1></h1><button class="raise" data-action="raise">Raise hand</button></div>
    <div class="lesson-grid">
      <main class="lesson-main">
        <div class="teaching-stage">
          <div class="board-shell">
            <video data-part="recording" muted playsinline preload="metadata" aria-hidden="true" hidden></video>
            <svg data-part="board" viewBox="0 0 1600 900" role="img" aria-label="Lesson whiteboard"></svg>
            <form data-part="question" class="scratch" hidden>
              <label>Ask Fahim <input maxlength="900" required></label>
              <select data-part="ask-kind" aria-label="How should Fahim explain?" hidden>
                <option>Explain this</option><option>Simpler</option><option>Example</option><option>Why?</option>
              </select>
              <button>Ask</button><button data-action="cancel-question" type="button">Cancel</button>
            </form>
            <section data-part="scratch" class="scratch" hidden aria-live="polite"></section>
          </div>
          <figure class="teacher-stage" data-part="teacher" aria-label="Fahim teaches at the board"></figure>
        </div>
        <div class="widget-controls" data-part="widget"></div>
        <p class="caption" data-part="caption"></p>
        <div class="transport">
          <button data-action="previous" aria-label="Previous segment">←</button>
          <button class="primary" data-action="play">Play</button>
          <button data-action="next" aria-label="Next segment">→</button>
          <input data-part="seek" type="range" min="0" step="0.1" aria-label="Lesson playhead">
          <output data-part="time"></output>
          <select aria-label="Playback speed"><option value=".75">0.75×</option><option value="1" selected>1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option></select>
        </div>
        <div class="classroom-tools">
          <div class="section-marks" data-part="marks" aria-label="Lesson segments"></div>
          <nav aria-label="Lesson resources"><button data-action="transcript" aria-pressed="false">Transcript</button><button data-action="notes" aria-pressed="false">Notes</button><button data-action="captions" aria-pressed="true">Captions</button></nav>
        </div>
        <section data-part="check" class="classroom-check" hidden></section>
        <section data-part="lab" class="classroom-check" hidden></section>
        <section data-part="evidence" class="classroom-check" hidden></section>
      </main>
      <aside class="lesson-sidebar" data-part="drawer" hidden>
        <div data-part="topic" hidden><label>Find in transcript <input type="search" placeholder="Search this lesson"></label><ol data-part="transcript"></ol></div>
        <form data-part="notes" hidden><label>Note at current time <textarea rows="3" required maxlength="350"></textarea></label><button>Save note</button><ol></ol></form>
      </aside>
    </div>
    <p role="status" data-part="status" class="lesson-status"></p>
  `
  const part=name=>root.querySelector(`[data-part="${name}"]`)
  const button=name=>root.querySelector(`[data-action="${name}"]`)
  const current=()=>model.segments[index]
  const speed=()=>Number(root.querySelector('.transport select').value)
  const svg=part('board'), video=part('recording')
  const media=new Map((options.media?.segments??[]).map(media=>[media.id,media]))
  let showingMedia=''
  video.oncanplay=()=>{video.hidden=false;video.parentNode.dataset.baked='true';syncVideo()}
  video.onerror=()=>{video.hidden=true;delete video.parentNode.dataset.baked}
  function syncVideo(){
    const clip=media.get(current().id)
    const src=clip?.video??''
    if(src!==showingMedia) {
      showingMedia=src
      video.hidden=true
      delete video.parentNode.dataset.baked
      if(src){video.src=src;video.poster=clip.poster??''}
      else{video.pause();video.removeAttribute('src')}
    }
    if(!src||video.readyState<2)return
    const target=Math.min(seconds,Math.max(0,video.duration-.035))
    if(Number.isFinite(target)&&Math.abs(video.currentTime-target)>.08)video.currentTime=target
    video.playbackRate=speed()
    const shouldPlay=playing&&!video.ended&&seconds<video.duration-.06
    if(!shouldPlay)video.pause()
    else if(video.paused)void video.play().catch(()=>{})
  }
  const board=mountBoard(svg,model,ink=>raise(ink))
  const focusRing=element('rect',{fill:'none',stroke:'#b56710','stroke-width':5,rx:9,'pointer-events':'none',visibility:'hidden'})
  svg.append(focusRing)
  let focused='',focusTimer=0
  const reacted=new Set(), history=[]
  function stageContext(){
    const beat=current()
    return {lessonId:lesson.id,beatId:beat.id,
      recentTranscript:model.segments.slice(Math.max(0,index-2),index+1).map(s=>s===beat?part('caption').textContent:s.transcript),
      sceneState:{...widgetFrame.getState?.(),attempts:checkpointAttempts}}
  }
  let checkpointAttempts=0
  function highlight(id,duration){
    focused=id
    clearTimeout(focusTimer)
    if(id)focusTimer=setTimeout(()=>highlight('',0),duration)
    renderFocus()
  }
  function renderFocus(){
    const box=focused && board.box(focused)
    focusRing.setAttribute('visibility',box?'visible':'hidden')
    if(box){
      focusRing.setAttribute('x',box.x-12)
      focusRing.setAttribute('y',box.y-12)
      focusRing.setAttribute('width',box.width+24)
      focusRing.setAttribute('height',box.height+24)
    }
  }
  function applyActions(actions,panel){
    for(const action of actions??[]){
      if(action.type==='highlight'&&board.box(action.target))highlight(action.target,action.durationMs)
      if(action.type==='clear_highlight')highlight('',0)
      if(action.type==='set_param')widgetFrame.setParam?.(action.name,action.value)
      if(action.type==='run_demo')widgetFrame.runDemo?.(action.name)
      if(action.type==='goto_beat'&&panel){
        const target=model.segments.findIndex(s=>s.id===action.beatId)
        if(target>=0&&target!==index){
          const jump=document.createElement('button')
          jump.textContent='Open segment '+(target+1)
          jump.onclick=()=>navigate(target)
          panel.append(jump)
        }
      }
    }
  }
  async function reactOnce(trigger){
    const segment=current()
    if(!options.react||reacted.has(segment.id)||questionRequest)return
    unlockMeter()
    reacted.add(segment.id)
    const controller=new AbortController()
    questionRequest=controller
    try{
      const reply=await options.react({...stageContext(),trigger},controller.signal)
      if(controller.signal.aborted||current()!==segment)return
      applyActions(reply.actions)
      part('status').textContent=reply.spokenText
      coachAction='explain';render()
      await speakSentences([reply.spokenText],options.voice,meterContext,controller.signal)
    }catch{}finally{
      if(questionRequest===controller){questionRequest=null;coachAction='listen';render()}
    }
  }

  root.querySelector('h1').textContent=lesson.title
  const teacherHost=part('teacher')
  if(options.teacherImage) {
    const image=document.createElement('img')
    image.src=options.teacherImage
    image.alt=''
    teacherHost.append(image)
  }
  if(options.teacherModule&&options.teacherModel) {
    import(options.teacherModule).then(({createTeacher})=>createTeacher(teacherHost,options.teacherModel))
      .then(presenter=>{teacher=presenter;render()}).catch(()=>{})
  } else teacherHost.hidden=true
  if(lesson.dir==='rtl')root.dir='rtl'
  part('seek').max=model.duration
  const position=()=>({segment:current().id,seconds,notes,passed:[...passed]})
  function save(remote=true) {
    const value=position()
    if (options.resumeKey || options.save) {
      if (remote) options.save?.(value).catch(()=>{part('status').textContent='Progress could not sync.'})
    } else {
      try {
        localStorage.setItem(key,JSON.stringify(value))
        localStorage.setItem('tives.continue',lesson.id)
      } catch {}
    }
  }
  function transcript() {
    const search=part('topic').querySelector('input').value.toLowerCase()
    const list=part('transcript')
    list.replaceChildren()
    for (const [i,segment] of model.segments.entries()) {
      if(search&&!segment.transcript.toLowerCase().includes(search))continue
      const row=document.createElement('li'), link=document.createElement('button')
      link.type='button'
      link.textContent=clockText(segment.start)+'  '+segment.transcript
      link.dataset.index=i
      link.onclick=()=>navigate(i)
      row.append(link)
      const sources=lesson.segments[i]?.sources
      if(Array.isArray(sources)&&sources.length){
        const credit=document.createElement('small')
        credit.textContent='Sources • '+sources.join(', ')
        row.append(credit)
      }
      list.append(row)
    }
  }
  function notesList() {
    const list=part('notes').querySelector('ol')
    list.replaceChildren()
    for(const entry of notes) {
      const row=document.createElement('li'), link=document.createElement('button')
      link.type='button'
      link.textContent=clockText(entry.time)+'  '+entry.text
      link.onclick=()=>seek(entry.time)
      row.append(link);list.append(row)
    }
  }
  function render() {
    const segment=current(), time=segment.start+seconds
    if(playing&&!witnessed.has(segment.id)){
      witnessed.add(segment.id)
      options.event?.('segment_started',segment.id)
    }
    syncVideo()
    const shown=board.draw(time,index)
    renderFocus()
    if (shown?.id!==widget?.id) {
      widget=shown
      widgetFrame=mountWidget(board,svg,part('widget'),shown,action=>{
        if (questionRequest) return
        coachAction=action
        render()
        if(action==='correct')void reactOnce('milestone')
        clearTimeout(coachTimer)
        coachTimer=setTimeout(()=>{
          if(coachAction===action){coachAction='';render()}
        },action==='correct'?1450:2400)
      })
    }
    widgetFrame()
    part('seek').value=time
    part('time').textContent=clockText(time)+' / '+clockText(model.duration)
    const sentences=segment.transcript.split(/(?<=[.!?؟])\s+/u)
    const spoken=Math.min(sentences.length-1,Math.floor(seconds/Math.max(.01,segment.audioDuration)*sentences.length))
    part('caption').textContent=sentences[spoken]??''
    if(teacher) {
      const direction=focused&&coachAction==='explain'&&board.box(focused)
        ?{key:'answer-point-'+focused,action:'point',op:{target:focused},speaking:true}
        :teacherDirection(segment,time,{
        playing,coach:coachAction,caption:sentences[spoken]??'',
        sentence:spoken,welcome:index===0&&seconds<.68&&!awake,
        question:Boolean(segment.check&&seconds>=segment.end-segment.start-.08),
      })
      const op=direction.op
      const shape=op&&(board.box(op.target??op.id)||board.box(op.props?.axes))
      const start=shape?{x:shape.x,y:shape.y+shape.height/2}:op?.from?{x:op.from[0],y:op.from[1]}:
        op&&Number.isFinite(op.x)?{x:op.x,y:op.y}:null
      const rtl=root.dir==='rtl'
      const trace=direction.action==='write'&&['line','arrow','path','plot','rect','circle'].includes(op?.op)
        ?board.strokeTip(op.id,direction.progress):null
      const ink=trace??(shape&&start?{
        x:start.x+shape.width*(direction.action==='write'?(rtl?1-direction.progress:direction.progress):.5),y:start.y,
      }:start)
      const stage=teacherHost.getBoundingClientRect(), matrix=svg.getScreenCTM()
      const locate=(x,y)=>{
        const pt=matrix?new DOMPoint(x,y).matrixTransform(matrix):null
        return pt&&stage.width&&stage.height?{x:(pt.x-stage.left)/stage.width,y:(pt.y-stage.top)/stage.height}:null
      }
      const target=ink?locate(ink.x,ink.y):null
      const layout=target?board.inkBounds().flatMap(box=>{
        const a=locate(box.x,box.y), b=locate(box.x+box.width,box.y+box.height)
        return a&&b?[{left:a.x,top:a.y,right:b.x,bottom:b.y}]:[]
      }):[]
      const mark=teacherMark(target,layout,rtl)
      const showingInk=['write','point'].includes(direction.action)&&!matchMedia('(prefers-reduced-motion: reduce)').matches
      board.highlight(showingInk?ink:null)
      teacher.cue({key:direction.key,action:direction.action,mark,target,speaking:direction.speaking})
      if(playing&&index===0&&seconds>=.68)awake=true
      if(voiceMeter) {
        voiceMeter.node.getByteTimeDomainData(voiceMeter.bytes)
        let sum=0
        for (const word of voiceMeter.bytes)sum+=((word-128)/128)**2
        teacher.level(Math.sqrt(sum/voiceMeter.bytes.length))
      } else teacher.level(null)
    }
    for (const list of [part('transcript'),part('marks')]) {
      for(const link of list.querySelectorAll('[data-index]')) link.toggleAttribute('aria-current',Number(link.dataset.index)===index)
    }
    button('previous').disabled=index===0
    button('next').disabled=index===model.segments.length-1
  }
  function updateCheck() {
    const segment=current(), check=checks.get(segment.check)
    if(!check||seconds<segment.end-segment.start-.08) {part('check').hidden=true;return}
    if(!part('check').hidden) return
    mountCheck(part('check'),check,options.answer,result=>{
      if(result.correct) passed.add(check.id)
      checkpointAttempts=Number.isInteger(result.attempts)?result.attempts:checkpointAttempts+1
      if(result.correct||checkpointAttempts>=3)void reactOnce(result.correct?'milestone':'struggle')
      coachAction=result.correct?'correct':result.correct===false?'retry':'listen'
      render()
      save()
    },options.explain)
  }
  function updateLab() {
    const lab=current().lab
    const host=part('lab')
    host.replaceChildren()
    host.hidden=!lab||!options.lab
    if(host.hidden)return
    const heading=document.createElement('h2')
    heading.textContent=lab.goal||'Try it in the lab'
    const link=document.createElement('a')
    link.className='primary'
    link.href=options.lab(lab,current().id)
    link.textContent='Open '+lab.station.toUpperCase()+' bench'
    link.onclick=()=>{pause();save()}
    host.append(heading,link)
  }
  function showEvidence(run) {
    const host=part('evidence')
    const points=Array.isArray(run?.points)?run.points.slice(0,5000).filter(point=>
      point&&Number.isFinite(point.x)&&Number.isFinite(point.y)):[]
    host.replaceChildren()
    host.hidden=points.length<2
    if(host.hidden)return
    const id=String(run.station??run.id??'lab').toUpperCase()
    const details=document.createElement('details')
    const title=document.createElement('summary')
    title.textContent=`Your ${id} measurement`
    const chart=element('svg',{viewBox:'0 0 720 315',role:'img','aria-label':title.textContent})
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
    const fmt=value=>new Intl.NumberFormat(lesson.language,{maximumSignificantDigits:4}).format(value)
    const map=(value,lo,hi)=>hi===lo?.5:(value-lo)/(hi-lo)
    chart.append(
      element('path',{d:'M 76 28 V 245 H 687',fill:'none',stroke:'currentColor','stroke-width':1}),
      element('text',{x:70,y:28,'text-anchor':'end'},fmt(y1)),
      element('text',{x:70,y:247,'text-anchor':'end'},fmt(y0)),
      element('text',{x:76,y:267},fmt(x0)),
      element('text',{x:687,y:267,'text-anchor':'end'},fmt(x1)),
      element('text',{x:381,y:297,'text-anchor':'middle'},String(run.unit||'Measurement position').slice(0,90)),
      element('text',{x:84,y:20},String(run.metric||'Measured signal').slice(0,90)),
      element('polyline',{points:points.map(({x,y})=>`${76+611*map(x,x0,x1)},${245-217*map(y,y0,y1)}`).join(' '),
        fill:'none',stroke:'#007e72','stroke-width':2.5,'stroke-linejoin':'round'})
    )
    details.append(title,chart)
    host.append(details)
  }
  function pause() {
    playing=false
    cancelAnimationFrame(request)
    voice?.abort()
    voice=null
    audio?.pause()
    video.pause()
    button('play').textContent='Play'
    teacher?.pause()
    save()
  }
  function stopAnswer(){
    questionRequest?.abort()
    questionRequest=null
    coachAction=''
    clearTimeout(coachTimer)
    highlight('',0)
  }
  function clearMedia() {
    audio?.pause()
    audio=null
    voiceMeter?.source.disconnect()
    voiceMeter?.node.disconnect()
    voiceMeter=null
    if(voiceURL) URL.revokeObjectURL(voiceURL)
    voiceURL=null
    silent=false
  }
  function navigate(i, at=0, resume=false) {
    pause()
    stopAnswer()
    clearMedia()
    part('question').hidden=true
    index=i
    checkpointAttempts=0
    highlight('',0)
    seconds=Math.min(Math.max(0,at),current().end-current().start)
    part('check').hidden=true
    part('scratch').hidden=true
    updateLab();render();updateCheck();save()
    if(resume)play()
  }
  function seek(time) {
    const at=Math.max(0,Math.min(model.duration,time))
    let candidate=model.segments.findLastIndex(segment=>segment.start<=at)
    if(candidate<0) candidate=0
    navigate(candidate,at-model.segments[candidate].start)
  }
  function tick(now) {
    if(!playing)return
    const delta=(now-stamp)/1000*speed()
    stamp=now
    if (audio&&audio.readyState>=2&&!audio.ended&&!audio.paused) seconds=audio.currentTime
    else seconds+=Math.min(.12,delta)
    const segment=current(), duration=segment.end-segment.start
    if(seconds>=duration) {
      seconds=duration
      options.event?.('segment_finished',segment.id)
      if(segment.check||segment.lab||index===model.segments.length-1) {pause();render();updateCheck();return}
      navigate(index+1,0,true)
      return
    }
    render()
    if (now-saveAt>4500) {save();saveAt=now}
    request=requestAnimationFrame(tick)
  }
  function unlockMeter(){
    if(typeof AudioContext!=='function')return
    try{
      meterContext??=new AudioContext()
      void meterContext.resume().catch(()=>{})
    }catch{}
  }

  async function play() {
    const segment=current()
    if(seconds>=segment.end-segment.start-.05) {
      if(index===model.segments.length-1) {navigate(0,0,true);return}
      navigate(index+1,0,true);return
    }
    playing=true
    stopAnswer()
    part('question').hidden=true
    part('scratch').hidden=true
    button('play').textContent='Pause'
    if(options.voice&&!audio&&!silent) {
      const controller=new AbortController()
      voice=controller
      part('status').textContent='Preparing narration…'
      try {
        const clip=await options.voice(segment,controller.signal)
        if(controller.signal.aborted)return
        if(clip) {
          voiceURL=URL.createObjectURL(clip)
          audio=new Audio(voiceURL)
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error('Narration timed out')),3500)
            audio.addEventListener('loadedmetadata',()=>{clearTimeout(timer);resolve()},{once:true,signal:controller.signal})
            audio.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Audio unavailable'))},{once:true,signal:controller.signal})
            controller.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve()},{once:true})
          })
          if(controller.signal.aborted)return
          const measured=audio.duration
          if(!Number.isFinite(measured)||measured<=0)throw Error('Audio unavailable')
          // Keep all preceding offsets. Rescale this segment's narration cues to its recording.
          const timeScale=measured/Math.max(.1,segment.audioDuration)
          const nextDuration=Math.max(measured,...segment.operations.map(op=>(op.end-segment.start)*timeScale))
          const old=segment.end-segment.start
          if(Math.abs(nextDuration-old)>.001) {
            for(const op of segment.operations) {
              op.start=segment.start+(op.start-segment.start)*timeScale
              op.end=segment.start+(op.end-segment.start)*timeScale
            }
            segment.audioDuration=measured
            const shift=nextDuration-old
            segment.end+=shift
            for(const after of model.segments.slice(index+1)) {
              after.start+=shift;after.end+=shift
              for(const op of after.operations){op.start+=shift;op.end+=shift}
            }
            model.duration+=shift
            part('seek').max=model.duration
            transcript()
          }
          audio.currentTime=Math.min(seconds,measured)
        } else silent=true
      } catch {
        if(controller.signal.aborted)return
        clearMedia();silent=true
      }
      part('status').textContent=silent?'Narration unavailable. Captions are on.':''
    }
    if(!playing)return
    if(audio&&!audio.ended) {
      audio.playbackRate=speed()
      if(!voiceMeter&&meterContext?.state==='running'){
        try {
          const node=meterContext.createAnalyser()
          const source=meterContext.createMediaElementSource(audio)
          node.fftSize=256
          source.connect(node).connect(meterContext.destination)
          voiceMeter={source,node,bytes:new Uint8Array(node.fftSize)}
        } catch {}
      }
      try {await audio.play()} catch {clearMedia();silent=true}
    }
    if(!playing)return
    stamp=performance.now()
    request=requestAnimationFrame(tick)
  }
  let selection=''
  function raise(ink='') {
    pause()
    stopAnswer()
    selection=ink
    options.event?.('hand_raised',current().id)
    unlockMeter()
    coachAction='listen'
    render()
    part('scratch').hidden=true
    const form=part('question')
    form.hidden=false
    const input=form.querySelector('input')
    part('ask-kind').hidden=!ink
    input.required=!ink
    input.placeholder=ink?('About '+ink.slice(0,72)):'What would you like to understand?'
    input.focus()
  }
  button('cancel-question').onclick=()=>{
    part('question').hidden=true
    stopAnswer();render();button('raise').focus()
  }
  part('question').onsubmit=async event=>{
    event.preventDefault()
    const input=event.currentTarget.querySelector('input')
    const question=input.value.trim()||(selection?part('ask-kind').value+' '+selection:'')
    if(!question)return
    input.value=''
    part('question').hidden=true
    const controller=new AbortController()
    questionRequest=controller
    const panel=part('scratch')
    panel.hidden=false
    panel.textContent='Fahim is thinking…'
    coachAction='think';render()
    try{
      const data=options.rock?{...stageContext(),question:selection?(question+' ('+selection.slice(0,72)+')').slice(0,900):question,history}:
        {lesson:lesson.id,segment:current().id,question,selection,active_check:part('check').hidden?undefined:current().check}
      const result=await options.ask?.(data,controller.signal)
      if(controller.signal.aborted)return
      if(options.rock&&!result?.replyText)throw Error('Tutor unavailable')
      const response=result?.replyText??result?.answer??current().transcript
      if(result?.replyText){
        history.push({role:'user',content:question},{role:'assistant',content:response})
        if(history.length>6)history.splice(0,2)
      }
      const caption=document.createElement('p')
      caption.textContent=response
      panel.replaceChildren(caption)
      if(result?.board?.length){
        const drawing=element('svg',{viewBox:'0 0 1600 900',class:'scratch-board',role:'img','aria-label':'Fahim’s explanation sketch'})
        const sketch=resolveTimeline({id:'scratch',segments:[{id:'s1',say:response,board:result.board}]})
        panel.append(drawing)
        mountBoard(drawing,sketch).draw(sketch.duration,0)
      }
      for(const reference of result?.cite??(options.rock?[]:[lesson.id+'#'+(result?.segment??current().id)])){
        if(reference.startsWith('pdf:')){
          const source=document.createElement('p')
          source.textContent='Source • '+reference.slice(4)
          panel.append(source)
          continue
        }
        const [citeLesson,clip]=reference.split('#')
        if(citeLesson!==lesson.id)continue
        const citation=document.createElement('button')
        const target=model.segments.findIndex(s=>s.id===clip)
        if(target<0)continue
        citation.textContent='Segment '+(target+1)
        citation.onclick=()=>navigate(target)
        panel.append(citation)
      }
      if(result?.citations?.length){
        const sources=document.createElement('details'), label=document.createElement('summary')
        label.textContent='Sources'
        sources.append(label)
        for(const source of result.citations){
          const item=document.createElement('p'), title=document.createElement('strong')
          title.textContent=source.title||source.source
          item.append(title,document.createElement('br'),document.createTextNode(source.snippet||''))
          sources.append(item)
        }
        panel.append(sources)
      }
      applyActions(result?.actions,panel)
      const back=document.createElement('button')
      back.textContent='Back to lesson'
      back.onclick=()=>{stopAnswer();panel.hidden=true;render();button('play').focus()}
      panel.append(back)
      coachAction='explain';render()
      const lines=result?.spokenText?[result.spokenText]:result?.say?.length?result.say:[response]
      if(await speakSentences(lines,options.voice,meterContext,controller.signal,i=>{caption.textContent=lines[i]})){
        if(!controller.signal.aborted){caption.textContent=response;coachAction='listen';render()}
      } else if(!controller.signal.aborted){coachAction='listen';render()}
    }catch{
      if(controller.signal.aborted)return
      panel.textContent='Fahim’s tutor is unavailable. Use the transcript to review this segment.'
      coachAction='listen';render()
    }finally{
      if(questionRequest===controller)questionRequest=null
    }
  }
  for (const [i,segment] of model.segments.entries()) {
    const mark=document.createElement('button')
    mark.textContent=segment.check?'◆ '+(i+1):String(i+1)
    mark.setAttribute('aria-label','Segment '+(i+1)+(segment.check?', includes check':''))
    mark.dataset.index=i
    mark.onclick=()=>navigate(i)
    part('marks').append(mark)
  }
  button('play').onclick=()=>{if(playing)pause();else{unlockMeter();play()}}
  button('previous').onclick=()=>navigate(index-1)
  button('next').onclick=()=>navigate(index+1)
  button('raise').onclick=()=>raise()
  button('captions').onclick=()=>{
    part('caption').hidden=!part('caption').hidden
    button('captions').setAttribute('aria-pressed',String(!part('caption').hidden))
  }
  for(const tab of ['notes','transcript']) button(tab).onclick=()=>{
    const open=button(tab).getAttribute('aria-pressed')!=='true'
    part('drawer').hidden=!open
    part('notes').hidden=!open||tab!=='notes'
    part('topic').hidden=!open||tab!=='transcript'
    button('notes').setAttribute('aria-pressed',String(open&&tab==='notes'))
    button('transcript').setAttribute('aria-pressed',String(open&&tab==='transcript'))
  }
  part('seek').oninput=()=>seek(Number(part('seek').value))
  part('topic').querySelector('input').oninput=transcript
  root.querySelector('.transport select').onchange=()=>{if(audio)audio.playbackRate=speed()}
  part('notes').onsubmit=event=>{
    event.preventDefault()
    const field=part('notes').querySelector('textarea')
    const text=field.value.trim()
    if (!text) return
    notes.push({time:current().start+seconds,text});field.value='';notesList();save()
  }
  root.tabIndex=0
  if(!options.save&&!options.resumeKey) {
    window.addEventListener('pagehide',()=>{if(root.isConnected)save(false)},{once:true})
  }
  root.addEventListener('keydown',event=>{
    if(event.target!==root&&!event.target.matches('.board-shell,svg'))return
    const action={c:'captions',t:'transcript',n:'notes',h:'raise',' ':'play'}[event.key.toLowerCase()]
    if(action){event.preventDefault();button(action).click()}
    if(['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();seek(current().start+seconds+(event.key==='ArrowLeft'?-10:10))}
  })
  showEvidence(options.evidence)
  const fragment=new URLSearchParams(location.hash.slice(1))
  const linked=fragment.get('seg')
  const linkedIndex=model.segments.findIndex(s=>s.id===linked)
  if(linkedIndex>=0){index=linkedIndex;seconds=0}
  if(fragment.has('t')&&Number.isFinite(Number(fragment.get('t')))) {
    const at=Math.max(0,Math.min(model.duration,Number(fragment.get('t'))))
    index=Math.max(0,model.segments.findLastIndex(s=>s.start<=at))
    seconds=at-current().start
  }
  transcript();notesList();updateLab();render();updateCheck();save(false)
  return {seek,pause,showEvidence}
}
