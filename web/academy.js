import {mountClassroom} from './assets/classroom.js'

const main=document.querySelector('#academy-content')
let learner='local'
try {
  learner=localStorage.getItem('tives.learner')||crypto.randomUUID()
  localStorage.setItem('tives.learner',learner)
} catch {}
const link=(title,url,cls)=>{
  const el=document.createElement('a')
  el.textContent=title;el.href=url
  if(cls)el.className=cls
  return el
}
const read=(key,fallback)=>{
  try {return JSON.parse(localStorage.getItem(key))??fallback} catch{return fallback}
}
function el(tag,text,cls) {
  const node=document.createElement(tag)
  if(text)node.textContent=text
  if(cls)node.className=cls
  return node
}
async function api(path, data, signal) {
  const response=await fetch(path.startsWith('/')?path:'/api/academy/'+path,data===undefined?{signal}:{
    signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  })
  if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'The Academy could not complete the request.')
  return response.headers.get('content-type')?.includes('audio/')?response.blob():response.json()
}
function mountFahimDock(container, {courseId, chapter, lessonId, locale='en'}) {
  const dock=el('section',null,'fahim-dock')
  dock.append(el('h2','Ask Fahim'))
  const form=document.createElement('form')
  form.className='fahim-ask-form'
  const input=document.createElement('input')
  input.type='text';input.maxLength=900;input.required=true
  input.placeholder='Ask Fahim anything about this course or chapter…'
  const btn=el('button','Ask Fahim')
  btn.type='submit'
  form.append(input,btn)
  const answerBox=el('div',null,'fahim-dock-answer')
  answerBox.hidden=true
  dock.append(form,answerBox)

  form.onsubmit=async e=>{
    e.preventDefault()
    const q=input.value.trim()
    if(!q)return
    btn.disabled=true
    answerBox.hidden=false
    answerBox.replaceChildren(el('p','Fahim is retrieving from course sources…','meta'))
    try{
      const payload=lessonId?{lesson:lessonId,question:q}:{course:courseId,chapter,question:q,locale}
      const res=await api('ask',payload)
      const cites=(res.citations||[]).map(c=>c.source||c).concat(res.cite||[])
      answerBox.replaceChildren(el('p',res.answer||''))
      if(cites.length)answerBox.append(el('p','Sources: '+[...new Set(cites)].join(' · '),'meta'))
    }catch(err){
      answerBox.replaceChildren(el('p',err.message,'meta'))
    }finally{btn.disabled=false}
  }

  // End-of-chapter / course Quiz & Practical Exam Agents
  const assess=el('div',null,'fahim-assess')
  const row=el('div',null,'fahim-assess-actions')
  const quizBtn=el('button','Generate Chapter Quiz')
  quizBtn.type='button';quizBtn.className='secondary'
  const examBtn=el('button','Generate Practical Exam')
  examBtn.type='button';examBtn.className='secondary'
  row.append(quizBtn,examBtn)
  const assessHost=el('div',null,'fahim-assess-host')
  assess.append(row,assessHost)
  dock.append(assess)

  quizBtn.onclick=async()=>{
    quizBtn.disabled=true
    assessHost.replaceChildren(el('p','Fahim Quiz Agent is building your quiz from course sources…','meta'))
    try{
      const quiz=await api('quiz',{course:courseId,chapter,count:4,locale})
      const box=el('div',null,'fahim-quiz-box')
      box.append(el('h3',quiz.title||'Chapter Quiz'))
      let score=0, answered=0
      const scoreOut=el('p','','meta')
      for(const [qi,q] of (quiz.questions||[]).entries()){
        const card=el('div',null,'quiz-card')
        card.append(el('p',`${qi+1}. ${q.prompt}`,'quiz-prompt'))
        const fb=el('p','','meta')
        const opts=el('div',null,'quiz-options')
        let locked=false
        for(const [oi,opt] of (q.options||[]).entries()){
          const ob=el('button',opt)
          ob.type='button'
          ob.onclick=()=>{
            if(locked)return
            locked=true;answered++
            if(oi===q.answer){score++;ob.classList.add('is-correct')}
            else{ob.classList.add('is-wrong');opts.children[q.answer]?.classList.add('is-correct')}
            fb.textContent=(q.feedback?.[oi]||'')+(q.source?` · Source: ${q.source}`:'')
            scoreOut.textContent=`Score: ${score} / ${quiz.questions.length} (${answered} answered)`
          }
          opts.append(ob)
        }
        card.append(opts,fb)
        box.append(card)
      }
      box.append(scoreOut)
      assessHost.replaceChildren(box)
    }catch(err){assessHost.replaceChildren(el('p',err.message,'meta'))}
    finally{quizBtn.disabled=false}
  }

  examBtn.onclick=async()=>{
    examBtn.disabled=true
    assessHost.replaceChildren(el('p','Fahim Practical Exam Agent is creating an applied problem…','meta'))
    try{
      const exam=await api('exam',{course:courseId,chapter,locale})
      const box=el('div',null,'fahim-exam-box')
      box.append(el('h3',exam.title||'Practical Exam'),el('p',exam.scenario))
      const tasks=el('ol')
      for(const t of exam.tasks||[])tasks.append(el('li',t))
      box.append(tasks)
      if((exam.hints||[]).length){
        const det=el('details');det.append(el('summary','Need a hint?'))
        const hl=el('ul');for(const h of exam.hints)hl.append(el('li',h))
        det.append(hl);box.append(det)
      }
      if((exam.sources||[]).length)box.append(el('p','Sources: '+exam.sources.join(' · '),'meta'))
      const formEx=document.createElement('form')
      const area=document.createElement('textarea')
      area.rows=5;area.required=true;area.maxLength=4000
      area.placeholder='Write your complete practical solution addressing each task…'
      const sub=el('button','Submit for Fahim Grading')
      sub.type='submit'
      const gradeBox=el('div',null,'exam-grade')
      formEx.append(area,sub,gradeBox)
      formEx.onsubmit=async ev=>{
        ev.preventDefault()
        sub.disabled=true
        gradeBox.replaceChildren(el('p','Fahim is grading your practical solution…','meta'))
        try{
          const res=await api('exam/grade',{course:courseId,exam,submission:area.value,locale})
          gradeBox.replaceChildren(
            el('h4',`Score: ${res.score}/100 · ${res.passed?'Passed':'Needs revision'}`),
            el('p',res.summary||'')
          )
          const ul=el('ul')
          for(const c of res.criteria||[])ul.append(el('li',`${c.passed?'✓':'✗'} ${c.criterion} — ${c.feedback}`))
          gradeBox.append(ul)
        }catch(err){gradeBox.replaceChildren(el('p',err.message,'meta'))}
        finally{sub.disabled=false}
      }
      box.append(formEx)
      assessHost.replaceChildren(box)
    }catch(err){assessHost.replaceChildren(el('p',err.message,'meta'))}
    finally{examBtn.disabled=false}
  }

  container.append(dock)
}

function outline(course) {
  if(course.language==='ar')main.dir='rtl'
  main.replaceChildren(link('← All courses','/academy.html#courses','text-link'),el('h1',course.title),el('p',course.subtitle,'lead'))
  const path=el('div',null,'course-path')
  for(const module of course.modules) {
    const group=el('section',null,'path-group')
    group.append(el('h2',module.title))
    const list=el('ol')
    for(const lesson of module.lessons) {
      const row=el('li',null,'path-item')
      const saved=read('tives.classroom.'+lesson.id,{})
      const dot=el('span',null,'path-dot')
      dot.classList.toggle('visited',Boolean(saved.segment))
      if(saved.segment)dot.setAttribute('aria-label','Started')
      row.append(dot)
      const info=el('div')
      const lab=lesson.lab
      if(lesson.available)info.append(link(lesson.title,'/academy.html?lesson='+lesson.id))
      else if(lab?.protocol)info.append(link(lesson.title,'/lab.html?protocol='+encodeURIComponent(lab.protocol)))
      else if(lab?.station)info.append(link(lesson.title,'/lab.html?station='+encodeURIComponent(lab.station)))
      else info.append(el('span',lesson.title))
      info.append(el('small',lesson.available?'Classroom · '+lesson.minutes+' min':lab?.protocol?'Protocol sign-off':lab?.station?'Virtual lab':'Draft outline'))
      row.append(info);list.append(row)
    }
    group.append(list);path.append(group)
  }
  main.append(path)
  mountFahimDock(main,{courseId:course.id,chapter:course.modules?.[0]?.title||course.title,locale:course.language||'en'})
}
function campus(courses) {
  const hero=el('section',null,'academy-hero')
  const intro=el('div')
  intro.append(el('h1','Learn with Fahim'),el('p','Animated lessons from your course materials.','lead'))
  let last
  try{last=localStorage.getItem('tives.continue')}catch{}
  const actions=el('div',null,'academy-actions')
  actions.append(link('Browse courses','#courses','primary'),
    link('Enter the lab','/lab.html','secondary'))
  intro.append(actions)
  const guide=document.createElement('img')
  guide.src='/assets/guide.webp';guide.alt='Fahim, the Academy guide';guide.width=270;guide.height=310
  hero.append(intro,guide)
  const gallery=el('section',null,'courses')
  gallery.id='courses'
  gallery.setAttribute('aria-labelledby','course-pathways-title')
  const heading=el('div',null,'courses-heading')
  heading.append(el('h2','Course pathways',''),el('p','Start with a guided idea, practise it on the board, and carry it into a new problem.','meta'))
  heading.querySelector('h2').id='course-pathways-title'
  gallery.append(heading)
  const primaryIds=new Set(['neural-networks-from-farms','ai-foundations-interactive'])
  const courseLaunchUrl=course=>course.id==='neural-networks-from-farms'
    ?'/rock.html'
    :course.id==='ai-foundations-interactive'
      ?'/ai-foundations.html'
      :'/academy.html?course='+encodeURIComponent(course.id)
  const featured=courses.filter(course=>primaryIds.has(course.id)||course.featured)
    .sort((a,b)=>(a.id==='neural-networks-from-farms'?-1:b.id==='neural-networks-from-farms'?1:0))
  const rest=courses.filter(course=>!featured.includes(course))
  if(featured.length) {
    const featWrap=el('div',null,'featured-courses-grid')
    for(const item of featured) {
      const card=el('article',null,'featured-course')
      const actions=el('div',null,'academy-actions')
      actions.append(link('Start course',courseLaunchUrl(item),'primary'))
      card.append(el('h3',item.title),el('p',item.subtitle||'','meta'),actions)
      featWrap.append(card)
    }
    gallery.append(featWrap)
  }
  if(rest.length)gallery.append(el('h3','More courses','course-section-title'))
  const cards=el('div',null,'course-cards')
  for(const course of rest) {
    const card=el('article')
    const links=el('div',null,'academy-actions')
    links.append(link('Start course',courseLaunchUrl(course),'primary'))
    const lessonCount=course.modules.reduce((count,module)=>count+module.lessons.filter(lesson=>lesson.available).length,0)
    card.append(el('p',course.level||'Self-paced','course-kicker'),el('h3',course.title),el('p',course.subtitle),
      el('p',`${lessonCount} animated lessons`,'meta'),links)
    cards.append(card)
  }
  if(rest.length)gallery.append(cards)
  if(!courses.length)gallery.append(el('p','Published lessons will appear here.','lead'))
  main.replaceChildren(hero,gallery)
  if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView()
}
async function showLesson(id) {
  const [lesson, media]=await Promise.all([api('lesson/'+encodeURIComponent(id)),
    api('media/'+encodeURIComponent(id)).catch(()=>null)])
  document.title=lesson.title+' · TIVES Academy'
  const root=el('section')
  main.replaceChildren(link('← Courses','/academy.html#courses','text-link'),root)
  main.classList.add('academy-classroom')
  const evidence=read('tives.evidence.'+id,null)
  mountClassroom(root,lesson,{
    evidence, media,timings:media?.timings,
    teacherModule:"/assets/teacher.js",teacherModel:"/assets/guide.glb",teacherImage:"/assets/guide.webp",
    answer:value=>api('check',{lesson:id,learner,event:crypto.randomUUID(),...value}),
    explain:value=>api('show-answer',{lesson:id,learner,...value}),
    event:(type,concept)=>{void api('event',{type,concept,lesson:id,learner,event:crypto.randomUUID()}).catch(()=>{})},
    voice:async(segment,signal)=>{
      const clip=media?.segments?.find(item=>item.id===segment.id)?.audio
      if(clip){
        const recording=await fetch(clip,{signal})
        if(recording.ok)return recording.blob()
      }
      return api('/api/tts',{text:segment.transcript,voice:'narrator'},signal)
    },
    rock:Boolean(lesson.pdf_dataset),
    ask:(value,signal)=>lesson.pdf_dataset
      ? api('/api/tutor/ask',{courseId:lesson.courseId,...value},signal)
      : api('ask',{lesson:id,segment:value.segment,question:value.question,
        selection:value.selection,active_check:value.active_check},signal),
    react:lesson.pdf_dataset
      ? (value,signal)=>api('/api/tutor/react',{courseId:lesson.courseId,...value},signal)
      : undefined,
    lab:(lab,segment)=>{
      const token='tives.tour.'+id
      const url='/lab.html?station='+encodeURIComponent(lab.station)+'&tour='+encodeURIComponent(id)
      try {sessionStorage.setItem(token,JSON.stringify({...lab,lesson:id,segment}))} catch{}
      return url
    }
  })
  mountFahimDock(main,{courseId:lesson.courseId||id,chapter:lesson.chapter||lesson.title,lessonId:id,locale:lesson.language||'en'})
}
const params=new URLSearchParams(location.search)
try {
  if(params.get('lesson'))await showLesson(params.get('lesson'))
  else{
    const data=await api('courses')
    const course=data.find(item=>item.id===params.get('course'))
    if(course)outline(course)
    else campus(data)
  }
}catch(error){main.replaceChildren(el('h1','Academy unavailable'),el('p',error.message),link('Back to courses','/academy.html'))}
