import {drawAxes,element} from './live.mjs'
import {pointer} from './widgets.mjs'

export function mountCheck(host, check, answer, onResult, explain) {
  host.hidden=false
  const form=document.createElement('form')
  const title=document.createElement('h2')
  title.textContent=check.prompt
  const feedback=document.createElement('p')
  feedback.setAttribute('role','status')
  const submit=document.createElement('button')
  submit.type='submit'
  submit.textContent='Check answer'
  form.append(title)
  let value
  if (check.type==='mcq'||check.type==='multi') {
    const inputs=check.options.map((text,i)=>{
      const label=document.createElement('label')
      const input=document.createElement('input')
      Object.assign(input,{type:check.type==='mcq'?'radio':'checkbox',name:'choice',value:i,required:check.type==='mcq'})
      label.append(input,text)
      form.append(label)
      return input
    })
    value=()=>check.type==='mcq'?Number(inputs.find(input=>input.checked)?.value):inputs.filter(input=>input.checked).map(input=>Number(input.value))
  } else if (check.type==='order') {
    const keys=check.options.map((_,i)=>i)
    const list=document.createElement('ol')
    function show() {
      list.replaceChildren()
      for (const [index,key] of keys.entries()) {
        const row=document.createElement('li')
        row.append(check.options[key])
        for(const [shift,text] of [[-1,'Move up'],[1,'Move down']]) {
          const button=document.createElement('button')
          button.type='button';button.textContent=text
          button.disabled=keys[index+shift]===undefined
          button.onclick=()=>{[keys[index],keys[index+shift]]=[keys[index+shift],keys[index]];show()}
          row.append(button)
        }
        list.append(row)
      }
    }
    show();form.append(list)
    value=()=>keys
  } else if (check.type==='sketch') {
    const svg=element('svg',{viewBox:'0 0 800 400',class:'answer-sketch','aria-label':check.prompt})
    const axes={x:95,y:52,w:655,h:270,...check.axes}
    drawAxes(axes,svg)
    const ink=element('polyline',{fill:'none',stroke:'#00786d','stroke-width':5})
    svg.append(ink)
    let points=[]
    const capture=event=>{
      if(points.length>=160) return
      const [x,y]=pointer(svg,event)
      if(x<axes.x||x>axes.x+axes.w||y<axes.y||y>axes.y+axes.h) return
      const [xmin,xmax]=axes.xr,[ymin,ymax]=axes.yr
      const point=[xmin+(x-axes.x)/axes.w*(xmax-xmin),ymax-(y-axes.y)/axes.h*(ymax-ymin)]
      if (points.length && Math.abs(point[0]-points.at(-1)[0]) < (xmax-xmin)/250) return
      points.push(point)
      ink.setAttribute('points',(ink.getAttribute('points')||'')+` ${x},${y}`)
    }
    svg.onpointerdown=event=>{points=[];ink.removeAttribute('points');svg.setPointerCapture(event.pointerId);capture(event)}
    svg.onpointermove=event=>{if(svg.hasPointerCapture(event.pointerId))capture(event)}
    const alternative=document.createElement('details')
    const summary=document.createElement('summary')
    summary.textContent='Enter five points by keyboard'
    const coordinates=document.createElement('input')
    coordinates.type='text';coordinates.placeholder='x,y separated by spaces'
    coordinates.setAttribute('aria-label','Five or more x,y pairs')
    alternative.append(summary,coordinates)
    form.append(svg,alternative)
    value=()=>coordinates.value.trim()?coordinates.value.trim().split(/\s+/).map(pair=>pair.split(',').map(Number)):points
  } else {
    const input=document.createElement(check.type==='numeric'?'input':'textarea')
    if(check.type==='numeric')Object.assign(input,{type:'number',step:'any'})
    input.required=true
    input.setAttribute('aria-label',check.type==='numeric'?'Numeric answer':'Your response')
    form.append(input)
    value=()=>check.type==='numeric'?Number(input.value):input.value
    if(check.type==='open') submit.textContent='Record response'
  }
  const show=document.createElement('button')
  show.type='button';show.textContent='Show me';show.hidden=true
  show.onclick=async()=>{
    show.disabled=true
    try {feedback.textContent=(await explain({check:check.id})).feedback}
    catch(error){feedback.textContent=error.message}
    finally {show.disabled=false}
  }
  form.append(submit,show,feedback)
  host.replaceChildren(form)
  form.onsubmit=async event=>{
    event.preventDefault()
    submit.disabled=true
    try {
      const result=await answer({check:check.id,answer:value()})
      feedback.textContent=result.feedback
      feedback.dataset.correct=String(result.correct)
      show.hidden=!explain||check.type==='open'||result.correct||result.attempts<2
      if(result.criteria?.length){
        const list=document.createElement('ul')
        for(const row of result.criteria){
          const item=document.createElement('li')
          item.textContent=row.criterion+' — '+row.feedback
          list.append(item)
        }
        feedback.after(list)
      }
      onResult(result)
    } catch(error) {feedback.textContent=error.message}
    finally {submit.disabled=false}
  }
}
