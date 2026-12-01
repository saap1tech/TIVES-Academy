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
  const response=await fetch('/api/academy/'+path,data===undefined?{signal}:{
    signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  })
  if(!response.ok)throw Error((await response.json().catch(()=>null))?.error||'The Academy could not complete the request.')
  return response.headers.get('content-type')?.includes('audio/')?response.blob():response.json()
}
function record(section) {
  section.id='record'
  section.append(el('h2','My work'))
  const licences=Object.keys(read('fahim.licences',{}))
  const runs=read('fahim.runs',[])
  const summary=el('p',`${runs.length} saved lab ${runs.length===1?'run':'runs'} · ${licences.length} instrument ${licences.length===1?'licence':'licences'}`)
  section.append(summary)
  if(licences.length)section.append(el('p',licences.map(id=>id.toUpperCase()).join(' · '),'meta'))
  section.append(link('Open lab notebook','/?notebook=1','text-link'))
  api('mastery',{learner}).then(({objectives})=>{
    const review=objectives.filter(item=>item.review).slice(0,6)
    if(!review.length)return
    const list=el('ul',null,'academy-review')
    for(const item of review) {
      const row=el('li')
      row.append(link(item.title,'/academy.html?lesson='+encodeURIComponent(item.lesson)+'#seg='+encodeURIComponent(item.segment),'text-link'))
      list.append(row)
    }
    section.append(el('h3','Ready to review'),list)
  }).catch(()=>{})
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
      else if(lab?.protocol)info.append(link(lesson.title,'/?protocol='+encodeURIComponent(lab.protocol)))
      else if(lab?.station)info.append(link(lesson.title,'/?station='+encodeURIComponent(lab.station)))
      else info.append(el('span',lesson.title))
      info.append(el('small',lesson.available?'Classroom · '+lesson.minutes+' min':lab?.protocol?'Protocol sign-off':lab?.station?'Virtual lab':'Draft outline'))
      row.append(info);list.append(row)
    }
    group.append(list);path.append(group)
  }
  main.append(path)
}
function campus(courses) {
  const hero=el('section',null,'academy-hero')
  const intro=el('div')
  intro.append(el('h1','Learn with Fahim'),el('p','Open a lesson or try an experiment in the materials lab.','lead'))
  let last
  try{last=localStorage.getItem('tives.continue')}catch{}
  const index=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons))
  const first=index.find(l=>l.id===last&&l.available)
  intro.append(first?link('Continue '+first.title,'/academy.html?lesson='+first.id,'primary'):link('Browse courses','#courses','primary'))
  intro.append(link('Enter the lab','/','secondary'))
  intro.append(link('Studio','/author.html','text-link academy-studio-link'))
  const guide=document.createElement('img')
  guide.src='/assets/guide.webp';guide.alt='Fahim, the Academy guide';guide.width=270;guide.height=310
  hero.append(intro,guide)
  const gallery=el('section',null,'courses')
  gallery.id='courses'
  gallery.append(el('h2','Courses'))
  const cards=el('div',null,'course-cards')
  for(const course of courses) {
    const card=el('article')
    card.append(el('p',course.level,'meta'),el('h3',course.title),el('p',course.subtitle),link('Open course →','/academy.html?course='+course.id,'text-link'))
    cards.append(card)
  }
  gallery.append(cards)
  const me=el('section',null,'academy-record')
  record(me)
  main.replaceChildren(hero,gallery,me)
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
      return api('voice',{text:segment.transcript,language:lesson.language,voice:lesson.voice},signal)
    },
    ask:(value,signal)=>api('ask',value,signal),
    lab:(lab,segment)=>{
      const token='tives.tour.'+id
      const url='/?station='+encodeURIComponent(lab.station)+'&tour='+encodeURIComponent(id)
      try {sessionStorage.setItem(token,JSON.stringify({...lab,lesson:id,segment}))} catch{}
      return url
    }
  })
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
}catch(error){main.replaceChildren(el('h1','Academy unavailable'),el('p',error.message),link('Open the materials lab','/'))}
api('status').then(status=>{
  const target=document.querySelector('#service-status')
  for(const [key,value] of Object.entries(status)){
    const name={llm:'Language model',tts:'Voice',board:'Board renderer',tutor:'Tutor'}[key]
    const node=el('span',name+' · '+value)
    node.dataset.state=value
    target.append(node)
  }
}).catch(()=>{})
