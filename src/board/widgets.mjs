import {element,xy,mse} from './live.mjs'

export function pointer(svg, event) {
  const matrix=svg.getScreenCTM()
  if (!matrix) return [0,0]
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
  return [point.x,point.y]
}

export function mountWidget(board, svg, controls, op, onPractice) {
  controls.replaceChildren()
  board.interactive.replaceChildren()
  if (!op) return ()=>{}
  const axes=board.axes.get(op.props?.axes)
  if (!axes) return ()=>{}
  const rows=op.props.points??[]
  const line=element('line',{stroke:'#00786d','stroke-width':6})
  const handles=[0,1].map(()=>element('circle',{r:17,fill:'#fff',stroke:'#00786d','stroke-width':6,class:'board-handle'}))
  const left=axes.xr[0], right=axes.xr[1]
  const input=(title,min,max,value)=>{
    const label=document.createElement('label')
    const input=document.createElement('input')
    Object.assign(input,{type:'range',min,max,step:.01,value})
    label.append(title,input)
    controls.append(label)
    return input
  }
  const w=input('Slope',-4,4,op.kind==='fit-line'?1:-.7)
  const b=input('Intercept',axes.yr[0]-3,axes.yr[1],op.kind==='fit-line'?1:.8)
  const report=document.createElement('output')
  controls.append(report)
  board.interactive.append(line,...handles)
  function paint() {
    const slope=Number(w.value), intercept=Number(b.value)
    const ends=[left,right].map((x,i)=>{
      const y=Math.max(axes.yr[0],Math.min(axes.yr[1],slope*x+intercept))
      const p=xy(axes,x,y)
      handles[i].setAttribute('cx',p[0]);handles[i].setAttribute('cy',p[1])
      return p
    })
    for(const [i,[x,y]] of ends.entries()) {line.setAttribute('x'+(i+1),x);line.setAttribute('y'+(i+1),y)}
    if (op.kind==='fit-line'&&rows.length) {
      const error=mse(rows,slope,intercept)
      report.textContent=`w ${slope.toFixed(2)} · b ${intercept.toFixed(2)} · MSE ${error.toFixed(3)}`
      return Number.isFinite(op.props.goal)&&error<=op.props.goal
    } else {
      const labels=[...(op.props.zeros??[]).map(point=>[point,0]),...(op.props.ones??[]).map(point=>[point,1])]
      report.textContent=`${labels.filter(([[x,y],label])=>Number(y>slope*x+intercept)===label).length} of ${labels.length} points classified`
    }
  }
  let lastGoal=false
  function practice() {
    const met=Boolean(paint())
    onPractice?.(met&&!lastGoal ? 'correct' : 'observe')
    lastGoal=met
  }
  for (const [i,handle] of handles.entries()) {
    handle.onpointerdown=event=>{
      event.preventDefault()
      handle.setPointerCapture(event.pointerId)
      onPractice?.('observe')
    }
    handle.onpointerup=practice
    handle.onpointermove=event=>{
      if(!handle.hasPointerCapture(event.pointerId)) return
      const [,screenY]=pointer(svg,event)
      const y=axes.yr[1]-(screenY-axes.y)/axes.h*(axes.yr[1]-axes.yr[0])
      if(i===0) b.value=y-Number(w.value)*left
      else w.value=(y-Number(b.value))/right
      paint()
    }
  }
  w.oninput=b.oninput=paint
  w.onchange=b.onchange=practice
  paint()
  return paint
}
