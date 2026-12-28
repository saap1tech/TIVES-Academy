import {mountClassroom} from './assets/classroom.js'
const $=id=>document.getElementById(id)
const select=$('lesson'), editor=$('editor'), status=$('editor-status')
let record, jobTimer, player
const field=(tag,text)=>{
  const node=document.createElement(tag)
  if(text)node.textContent=text
  return node
}
const control=(form,name)=>form.elements.namedItem(name)
async function request(path,body) {
  const response=await fetch('/api/academy/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const value=await response.json()
  if(!response.ok)throw Error(value.error||'Studio could not complete the request.')
  return value
}
const knowledgeForm=$('knowledge-form')
const pipelineForm=$('pipeline-form')
if(pipelineForm){
  const pDataset=control(pipelineForm,'dataset'), pCourse=control(pipelineForm,'course')
  const partInput=$('part-input'), fileInput=$('pipeline-files')
  const fileList=$('forge-file-list'), dropzone=$('forge-dropzone'), tracker=$('forge-tracker')
  const progressFill=$('forge-progress-fill'), forgeStatus=$('forge-status')
  const forgeLog=$('forge-log'), forgeFilesLive=$('forge-files-live'), forgeRadar=$('forge-radar')
  const completeActions=$('forge-complete-actions'), launchBtn=$('launch-pipeline-btn'), cancelBtn=$('cancel-pipeline-btn')
  const stageOrder=['uploading','indexing','sadl_audit','generating','publishing','completed']
  const stageLabels={queued:'Waiting for worker slot',uploading:'Uploading file to Dify',indexing:'Waiting for Dify indexing',sadl_audit:'Checking indexed sources',generating:'Generating animated lessons & checkpoints',publishing:'Baking audio/video & publishing',completed:'Done',failed:'Stopped'}
  let queuedFiles=[], pipeTimer

  const courseOk=v=>/^[a-z0-9][a-z0-9-]{1,32}$/.test(v)
  const renderFiles=()=>{
    fileList.replaceChildren(...queuedFiles.map((f,idx)=>{
      const li=field('li')
      const mb=(f.size/(1024*1024)).toFixed(2)
      li.append(field('span',`${f.name} (${mb} MB)`))
      const rm=field('button','×');rm.type='button';rm.className='chip-rm';rm.title='Remove file'
      rm.onclick=()=>{queuedFiles.splice(idx,1);renderFiles()}
      li.append(rm);return li
    }))
  }
  $('browse-files-btn').onclick=()=>fileInput.click()
  const addFiles=incoming=>{
    for(const f of incoming){
      if(queuedFiles.length>=20)break
      if(!queuedFiles.some(old=>old.name===f.name&&old.size===f.size))queuedFiles.push(f)
    }
    renderFiles()
  }
  fileInput.onchange=()=>{addFiles(fileInput.files||[]);fileInput.value=''}
  dropzone.ondragover=e=>{e.preventDefault();dropzone.classList.add('drag-over')}
  dropzone.ondragleave=()=>dropzone.classList.remove('drag-over')
  dropzone.ondrop=e=>{e.preventDefault();dropzone.classList.remove('drag-over');addFiles(e.dataTransfer?.files||[])}

  request('studio/datasets').then(({datasets})=>{
    for(const id of datasets){const o=field('option',id);o.value=id;pDataset.append(o)}
  }).catch(()=>{})

  const parseParts=()=>{
    const lines=partInput.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
    return lines.slice(0,20)
  }

  const paintTracker=snap=>{
    tracker.hidden=false
    progressFill.style.width=`${Math.max(0,Math.min(100,snap.progress||0))}%`
    const curIdx=stageOrder.indexOf(snap.stage)
    for(const li of $('forge-steps').querySelectorAll('li')){
      const idx=stageOrder.indexOf(li.dataset.stage)
      li.className=snap.stage==='failed'&&idx===curIdx?'is-error':
        snap.stage==='completed'||(curIdx>=0&&idx<curIdx)?'is-done':idx===curIdx?'is-active':''
    }
    const elapsed=snap.elapsedSec!=null?` · ${Math.floor(snap.elapsedSec/60)}m ${snap.elapsedSec%60}s`:''
    const busyNote=(snap.activeOthers&&snap.activeOthers.length&&snap.stage==='queued')
      ?` (waiting for earlier job: ${snap.activeOthers.join(', ')})`:''
    forgeFilesLive.replaceChildren(...(snap.files||[]).map(f=>
      field('li',`${f.name} — ${f.status}${f.error?` (${f.error})`:''}`)))
    forgeLog.replaceChildren(...(snap.log||[]).slice(-6).map(line=>field('li',line)))
    if(snap.radar&&snap.radar.chunks_probed){
      forgeRadar.hidden=false
      const r=snap.radar
      forgeRadar.textContent=`Source check: ${r.chunks_probed} chunks indexed`+
        (r.status?` · ${r.status}`:'')+
        (r.k_exc!=null?` · diversity=${r.k_exc} · erank=${r.erank}`:'')
    }
    if(snap.stage==='failed'){
      forgeStatus.textContent=snap.error||'Pipeline stopped.'
      launchBtn.disabled=false;cancelBtn.hidden=true
      clearInterval(pipeTimer)
    }else if(snap.stage==='completed'){
      forgeStatus.textContent=snap.published
        ?`Published. Open edX target: ${snap.openEdxKey} · Archive: ${snap.archivePath}`
        :'Draft generated. You can review or publish it below.'
      completeActions.hidden=false
      completeActions.replaceChildren()
      const homeLink=field('a','Open in TIVES Academy');homeLink.href='/academy.html#courses';homeLink.className='forge-done-link'
      completeActions.append(homeLink)
      if(snap.published){
        const edxLink=field('a','Open edX Studio');edxLink.href='http://studio.local.openedx.io/';edxLink.target='_blank';edxLink.rel='noopener';edxLink.className='forge-done-link'
        completeActions.append(edxLink)
      }
      launchBtn.disabled=false;cancelBtn.hidden=true
      clearInterval(pipeTimer)
    }else{
      cancelBtn.hidden=false
      forgeStatus.textContent=`${stageLabels[snap.stage]||snap.stage} (${snap.progress||0}%)${elapsed}${busyNote}`
    }
  }

  cancelBtn.onclick=async()=>{
    const course=pCourse.value.trim()
    if(!course)return
    cancelBtn.disabled=true
    try{
      await request('studio/pipeline-cancel',{course})
      clearInterval(pipeTimer)
      forgeStatus.textContent='Cancelled. You can start again.'
      launchBtn.disabled=false;cancelBtn.hidden=true
    }catch(err){forgeStatus.textContent=err.message}
    finally{cancelBtn.disabled=false}
  }

  const pollPipeline=course=>{
    clearInterval(pipeTimer)
    pipeTimer=setInterval(async()=>{
      try{paintTracker(await request('studio/pipeline-status/'+encodeURIComponent(course)))}
      catch(err){clearInterval(pipeTimer);forgeStatus.textContent=err.message;launchBtn.disabled=false}
    },2000)
  }

  pipelineForm.onsubmit=async e=>{
    e.preventDefault()
    const course=pCourse.value.trim()
    if(!courseOk(course)){pCourse.setCustomValidity('Use 2–33 lowercase letters, numbers, and hyphens.');pCourse.reportValidity();return}
    pCourse.setCustomValidity('')
    if(!queuedFiles.length){forgeStatus.textContent='Choose or drop at least one PDF, TXT, MD, or DOCX file.';tracker.hidden=false;return}
    const items=parseParts()
    const meta={
      title:control(pipelineForm,'title').value.trim(),
      course,
      dataset:pDataset.value.trim(),
      chapter:control(pipelineForm,'chapter').value.trim(),
      items,
      autoPublish:$('pipeline-auto-publish').checked,
    }
    const formData=new FormData()
    formData.append('meta',JSON.stringify(meta))
    for(const f of queuedFiles)formData.append('file',f,f.name)
    launchBtn.disabled=true
    completeActions.hidden=true
    forgeRadar.hidden=true
    tracker.hidden=false
    forgeStatus.textContent='Uploading files to Dify…'
    try{
      const resp=await fetch('/api/academy/studio/pipeline-start',{method:'POST',body:formData})
      const snap=await resp.json().catch(()=>({error:`Pipeline failed (HTTP ${resp.status}).`}))
      if(!resp.ok)throw Error(snap.error||'Could not start pipeline.')
      paintTracker(snap)
      pollPipeline(course)
    }catch(err){launchBtn.disabled=false;forgeStatus.textContent=err.message}
  }
}
if(knowledgeForm){
  const dataset=control(knowledgeForm,'dataset'), knowledgeStatus=$('knowledge-status'), order=$('knowledge-order')
  const courseInput=control(knowledgeForm,'course')
  const courseIdValid=value=>/^[a-z0-9][a-z0-9-]{1,32}$/.test(value)
  const validateCourse=()=>{
    const value=courseInput.value.trim()
    courseInput.setCustomValidity(value&&!courseIdValid(value)?'Use 2–33 lowercase letters, numbers, and hyphens.':'')
  }
  courseInput.addEventListener('input',validateCourse)
  courseInput.addEventListener('blur',validateCourse)
  let indexTimer
  const drawOrder=items=>order.replaceChildren(...items.map((row,idx)=>{
    const li=field('li')
    li.append(field('span',`${row.chapter} · ${row.item} — ${row.source} (${row.indexing_status||'queued'}) `))
    const rm=field('button','Remove')
    rm.type='button'
    rm.onclick=async()=>{
      try{
        const res=await request('studio/import-remove',{course:courseInput.value.trim(),index:idx})
        drawOrder(res.manifest.items||[])
        knowledgeStatus.textContent='Item removed. You can upload a replacement file now.'
      }catch(error){knowledgeStatus.textContent=error.message}
    }
    li.append(rm)
    return li
  }))
  request('studio/datasets').then(({datasets})=>{
    for(const id of datasets){const option=field('option',id);option.value=id;dataset.append(option)}
    if(!datasets.length)knowledgeStatus.textContent='Configure TIVES_DIFY_DATASETS and the private Dify key on the Academy host first.'
  }).catch(error=>knowledgeStatus.textContent=error.message)
  const loadOrder=async()=>{
    const course=courseInput.value.trim()
    if(!courseIdValid(course)){drawOrder([]);return}
    try{drawOrder((await request('studio/import/'+encodeURIComponent(course))).items||[])}catch(error){knowledgeStatus.textContent=error.message}
  }
  courseInput.addEventListener('change',()=>{clearInterval(indexTimer);loadOrder()})
  let generationTimer, publishing=false
  const pollJob=course=>{
    clearInterval(generationTimer)
    generationTimer=setInterval(async()=>{
      try{
        const job=await request('studio/import-job/'+encodeURIComponent(course))
        if(job.status==='generating'){
          knowledgeStatus.textContent=publishing?'Kokoro is voicing the reviewed lessons while Najm renders their animations…':'Fahim is building the ordered chapters, animations, explanations, and checkpoints…'
          return
        }
        clearInterval(generationTimer)
        $('generate-course').disabled=false
        if(job.status==='ready'&&publishing){
          knowledgeStatus.replaceChildren(field('span',`Published to TIVES Academy. Open edX target: course-v1:TIVES+${course}+pdf1. Import dist/olx-pdf/${course}.tar.gz into this matching course in `))
          const studioLink=field('a','Open edX Studio');studioLink.href='http://studio.local.openedx.io/';studioLink.target='_blank';studioLink.rel='noopener';knowledgeStatus.append(studioLink)
          $('publish-course').disabled=true
          return
        }
        publishing=false
        if(job.status==='ready'){
          knowledgeStatus.textContent='Draft generated. Review every explanation, source, and answer key below before publishing.'
          try{
            const preview=await request('studio/import-preview/'+encodeURIComponent(course))
            const host=$('knowledge-review-items')
            host.replaceChildren()
            for(const lesson of preview.lessons){
              const details=field('details'), summary=field('summary',`${lesson.chapter} · ${lesson.title}`);details.append(summary)
              for(const [index,beat] of lesson.segments.entries()){
                const tag=beat.archetype?` · Interactive: ${beat.archetype}`:''
                details.append(field('h4',`Beat ${index+1}${tag}`),field('p',beat.say),field('p','Sources: '+(beat.sources||[]).join(', '),'meta'))
              }
              for(const check of lesson.checks){
                details.append(field('h4','Checkpoint'),field('p',check.prompt))
                const options=field('ol')
                for(const [index,choice] of check.options.entries())options.append(field('li',choice+(index===check.answer?' (answer key)':'')))
                details.append(options,field('p',`Source: ${check.source||'course excerpts'}`,'meta'))
              }
              host.append(details)
            }
            $('knowledge-review').hidden=false
            $('knowledge-approved').checked=false
            $('publish-course').disabled=true
          }catch(error){knowledgeStatus.textContent=error.message}
        }else knowledgeStatus.textContent=job.error||'Course generation failed.'
      }catch(error){clearInterval(generationTimer);$('generate-course').disabled=false;knowledgeStatus.textContent=error.message}
    },2500)
  }
  $('knowledge-approved').onchange=event=>{$('publish-course').disabled=!event.currentTarget.checked}
  $('publish-course').onclick=async()=>{
    const course=courseInput.value.trim()
    if(!$('knowledge-approved').checked)return
    publishing=true;$('publish-course').disabled=true
    knowledgeStatus.textContent='Preparing the reviewed revision for Najm and Kokoro…'
    try{await request('studio/import-publish',{course,teacherApproved:true});pollJob(course)}
    catch(error){publishing=false;$('publish-course').disabled=false;knowledgeStatus.textContent=error.message}
  }
  $('generate-course').onclick=async()=>{
    const course=courseInput.value.trim()
    if(!courseIdValid(course)){courseInput.setCustomValidity('Use 2–33 lowercase letters, numbers, and hyphens.');courseInput.reportValidity();return}
    $('generate-course').disabled=true
    knowledgeStatus.textContent='Checking Dify indexing and starting course generation…'
    try{
      await request('studio/import-generate',{course})
      publishing=false
      pollJob(course)
    }catch(error){$('generate-course').disabled=false;knowledgeStatus.textContent=error.message}
  }
  knowledgeForm.onsubmit=async event=>{
    event.preventDefault()
    const form=event.currentTarget, fields=new FormData(form)
    validateCourse()
    if(!form.reportValidity())return
    const file=fields.get('file')
    if(!(file instanceof File)||!file.size){knowledgeStatus.textContent='Choose a source file to upload.';return}
    const meta={title:String(fields.get('title')||'').trim(),course:String(fields.get('course')||'').trim(),
      dataset:String(fields.get('dataset')||'').trim(),chapter:String(fields.get('chapter')||'').trim(),item:String(fields.get('item')||'').trim()}
    if(!Object.values(meta).every(Boolean)){knowledgeStatus.textContent='Complete the course, collection, chapter, and item fields.';return}
    const data=new FormData();data.append('meta',JSON.stringify(meta));data.append('file',file,file.name)
    knowledgeStatus.textContent='Uploading to Dify…'
    try{
      const response=await fetch('/api/academy/studio/import-upload',{method:'POST',body:data})
      const result=await response.json().catch(()=>({error:`Upload failed (HTTP ${response.status}).`}))
      if(!response.ok)throw Error(result.error||'Upload failed.')
      drawOrder(result.manifest.items)
      knowledgeStatus.textContent=`Added in order ${result.manifest.items.length}. Dify indexing: ${result.indexing_status}.`
      clearInterval(indexTimer)
      indexTimer=setInterval(async()=>{
        try{
          const manifest=await request('studio/import/'+encodeURIComponent(meta.course))
          drawOrder(manifest.items||[])
          const states=(manifest.items||[]).map(row=>row.indexing_status)
          if(states.length&&states.every(value=>value==='completed')){clearInterval(indexTimer);knowledgeStatus.textContent='All course files are indexed. Generate the animated draft when ready.'}
          else if(states.includes('error')){clearInterval(indexTimer);knowledgeStatus.textContent='A file failed Dify indexing. Check the document in Dify and upload it again.'}
        }catch(error){clearInterval(indexTimer);knowledgeStatus.textContent=error.message}
      },7000)
      control(form,'file').value=''
      control(form,'item').focus()
    }catch(error){knowledgeStatus.textContent=error.message}
  }
}
function segmentEditor(segment,i,isNew=false){
    const group=field('details')
    group.dataset.segment=segment.id
    if(isNew)group.dataset.new='true'
    group.open=i===0||isNew
    group.append(field('summary','Segment '+(i+1)))
    const actions=field('div');actions.className='segment-editor-actions'
    for(const [action,label] of [['up','Move up'],['down','Move down'],['remove','Remove segment']]){
      const button=field('button',label);button.type='button';button.dataset.segmentAction=action
      actions.append(button)
    }
    group.append(actions)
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
const segmentHost=$('segments')
segmentHost.addEventListener('click',event=>{
  if(!(event.target instanceof Element))return
  const button=event.target.closest('[data-segment-action]')
  if(!button)return
  const group=button.closest('[data-segment]'), actionName=button.dataset.segmentAction
  if(actionName==='remove')group.remove()
  if(actionName==='up'&&group.previousElementSibling)segmentHost.insertBefore(group,group.previousElementSibling)
  if(actionName==='down'&&group.nextElementSibling)segmentHost.insertBefore(group.nextElementSibling,group)
  ;[...segmentHost.querySelectorAll('[data-segment]')].forEach((item,index)=>{
    item.querySelector('summary').textContent='Segment '+(index+1)
    item.querySelector('[data-segment-action="up"]').disabled=index===0
    item.querySelector('[data-segment-action="down"]').disabled=index===segmentHost.children.length-1
  })
})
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
  const data=await request('studio/courses')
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

const coursesBody=$('manage-courses-body')
const coursesStatus=$('manage-courses-status')
async function loadAllCourses(){
  if(!coursesBody)return
  try{
    const {courses=[]}=await request('studio/all-courses')
    if(!courses.length){
      const tr=field('tr');const td=field('td','No courses found.');td.colSpan=5
      tr.append(td);coursesBody.replaceChildren(tr);return
    }
    coursesBody.replaceChildren(...courses.map(c=>{
      const tr=field('tr')
      tr.append(
        field('td',c.title||c.id),
        field('td',c.id),
        field('td',c.builtIn?`${c.status} (built-in)`:c.status),
        field('td',String(c.lessons??0)),
      )
      const actions=field('td');actions.className='manage-actions'
      if(c.openUrl){
        const a=field('a','Open');a.href=c.openUrl;a.className='manage-open-link'
        actions.append(a)
      }
      if(c.deletable){
        const del=field('button','Delete');del.type='button';del.className='manage-delete-btn'
        let armed=false, resetTimer=null
        del.onclick=async()=>{
          if(!armed){
            armed=true;del.textContent='Confirm delete';del.classList.add('is-armed')
            resetTimer=setTimeout(()=>{armed=false;del.textContent='Delete';del.classList.remove('is-armed')},5000)
            return
          }
          clearTimeout(resetTimer);del.disabled=true
          try{
            await request('studio/delete-course',{course:c.id})
            coursesStatus.textContent=`Deleted '${c.id}'.`
            await loadAllCourses()
          }catch(err){
            coursesStatus.textContent=err.message
            del.disabled=false;armed=false;del.textContent='Delete';del.classList.remove('is-armed')
          }
        }
        actions.append(del)
      }else{
        actions.append(field('span','Protected'))
      }
      tr.append(actions)
      return tr
    }))
  }catch(err){if(coursesStatus)coursesStatus.textContent=err.message}
}
$('refresh-courses-btn')?.addEventListener('click',()=>void loadAllCourses())
void loadAllCourses()
