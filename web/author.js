import {mountClassroom} from './assets/classroom.js'
const $=id=>document.getElementById(id)
const select=$('lesson'), editor=$('editor'), status=$('editor-status')
let record, jobTimer, player
const field=(tag,text)=>{
  const node=document.createElement(tag)
  if(text)node.textContent=text
  return node
}
async function request(path,body) {
  const response=await fetch('/api/academy/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const value=await response.json()
  if(!response.ok)throw Error(value.error||'Studio could not complete the request.')
  return value
}
function segmentEditor(segment,i,isNew=false){
    const group=field('details')
    group.dataset.segment=segment.id
    if(isNew)group.dataset.new='true'
    group.open=i===0||isNew
    group.append(field('summary','Segment '+(i+1)))
    const label=field('label','Narration')
    const narration=field('textarea')
    Object.assign(narration,{rows:3,maxLength:1400,value:segment.say,required:true})
    narration.dataset.narration=''
    label.append(narration);group.append(label)
    for(const item of segment.board.filter(op=>op.op==='write')){
      const ink=field('label','Whiteboard text')
      const input=field('input')
      input.value=item.text;input.maxLength=180;input.dataset.ink=item.id
      ink.append(input);group.append(ink)
    }
    return group
}
function show(data) {
  record=data
  const script=data.draft
  editor.elements.title.value=script.title
  $('segments').replaceChildren(...script.segments.map((segment,i)=>segmentEditor(segment,i)))
  $('editing').hidden=false
  $('bake').disabled=data.approved!==data.revision
  $('publish').disabled=data.render?.status!=='ready'
  const job=data.render
  status.textContent=job?.status==='failed'?job.error:job?job.status : data.approved===data.revision?'Approved':'Draft'
}
async function load() {
  if(!select.value)return
  clearInterval(jobTimer)
  player?.pause()
  $('preview-host').replaceChildren()
  $('preview-host').hidden=true
  try{show(await request('studio/draft/'+select.value))}
  catch(error){status.textContent=error.message}
}
async function action(name,data) {
  status.textContent='Working…'
  try{
    const response=await request('studio/'+name,{...data,lesson:select.value})
    if(name==='preview'||name==='publish')return response
    show(response)
    return response
  }catch(error){status.textContent=error.message}
  return null
}
select.onchange=load
$('add-segment').onclick=()=>{
  const host=$('segments')
  if(host.children.length>=30)return
  const id='new-'+crypto.randomUUID().slice(0,12)
  const group=segmentEditor({id,say:'',board:[{op:'write',id:'board-'+id,text:'Example'}]},host.children.length,true)
  host.append(group)
  group.querySelector('textarea').focus()
}
function addDraftOption({id,title}){
  if([...select.options].some(option=>option.value===id))return
  const option=field('option',title)
  option.value=id
  select.append(option)
}
$('create-draft').onsubmit=async event=>{
  event.preventDefault()
  const form=event.currentTarget
  try {
    const data=await request('studio/create',{lesson:select.value,title:form.elements.title.value.trim()})
    addDraftOption(data.draft)
    select.value=data.draft.id
    form.reset()
    form.closest('details').open=false
    await load()
  } catch(error){status.textContent=error.message}
}
editor.onsubmit=event=>{
  event.preventDefault()
  const segments=[...$('segments').querySelectorAll('[data-segment]')].map(group=>({
    id:group.dataset.segment,say:group.querySelector('[data-narration]').value,new:group.dataset.new==='true',
    ink:Object.fromEntries([...group.querySelectorAll('[data-ink]')].map(input=>[input.dataset.ink,input.value])),
  }))
  void action('save',{revision:record.revision,title:editor.elements.title.value,segments})
}
$('approve').onclick=()=>{void action('approve',{revision:record.revision})}
$('bake').onclick=async()=>{
  if(!await action('bake',{captions_only:$('caption-bake').checked}))return
  clearInterval(jobTimer)
  jobTimer=setInterval(async()=>{
    const update=await request('studio/draft/'+select.value).catch(()=>null)
    if(!update){clearInterval(jobTimer);return}
    status.textContent=update.render?.error??update.render?.status??''
    if(!['rendering','queued'].includes(update.render?.status)){
      clearInterval(jobTimer);show(update)
    }
  },1500)
}
$('ai-author').onsubmit=event=>{
  event.preventDefault()
  if(record.job&&['rendering','queued'].includes(record.render?.status)){
    status.textContent='Wait for the bake to finish before starting another draft.'
    return
  }
  void action('author',{brief:event.currentTarget.elements.brief.value})
}
$('publish').onclick=async()=>{
  if(await action('publish',{revision:record.revision}))status.textContent='Published'
}
$('preview').onclick=async()=>{
  const script=await action('preview',{})
  if(!script)return
  const preview=$('preview-host')
  player?.pause()
  preview.replaceChildren()
  preview.hidden=false
  const root=field('div')
  preview.append(root)
  player=mountClassroom(root,{...script,segments:script.segments.map(({check,lab,...scene})=>scene)},{
    teacherModule:'/assets/teacher.js',teacherModel:'/assets/guide.glb',teacherImage:'/assets/guide.webp',
    position:{},resumeKey:'studio',
    voice:async(segment,signal)=>{
      const result=await fetch('/api/academy/voice',{method:'POST',signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({text:segment.transcript,language:script.language})})
      return result.ok?result.blob():null
    },
  })
  preview.scrollIntoView({block:'start'})
  status.textContent='Previewing the saved draft'
}
try {
  const data=await request('courses')
  for(const course of data){
    const group=field('optgroup')
    group.label=course.title
    for(const item of course.modules.flatMap(module=>module.lessons).filter(lesson=>lesson.available)){
      const option=field('option',item.title)
      option.value=item.id;group.append(option)
    }
    if(group.children.length)select.append(group)
  }
  for(const item of await request('studio/drafts'))addDraftOption(item)
  await load()
}catch(error){status.textContent=error.message}
request('studio/analytics').then(record=>{
  const list=$('analytics')
  for(const [kind,value] of Object.entries(record)){
    list.append(field('li',kind.replaceAll('_',' ')+': '+value.events))
  }
  if(!list.children.length)list.append(field('li','No activity yet.'))
}).catch(()=>{})
