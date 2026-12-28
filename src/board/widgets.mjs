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
  if(op.kind==='activation-lab')return mountActivationLab(board,controls,op,onPractice,axes)
  if(op.kind==='gradient-descent')return mountGradientDescent(board,controls,op,onPractice,axes)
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
  paint.getState=()=>({slope:Number(w.value),intercept:Number(b.value)})
  paint.setParam=(name,value)=>{
    const field={slope:w,intercept:b}[name]
    if(!field||!Number.isFinite(value)||value<Number(field.min)||value>Number(field.max))return
    field.value=value
    paint()
  }
  paint.runDemo=name=>{
    const demo=op.props?.demos?.[name]
    if(!demo)return
    for(const [name,value] of Object.entries(demo))paint.setParam(name,value)
  }
  return paint
}

function mountActivationLab(board,controls,op,onPractice,axes) {
  const label=document.createElement('label')
  label.append('Activation')
  const select=document.createElement('select')
  for(const [value,title] of [['linear','Linear'],['relu','ReLU'],['tanh','tanh']]) {
    const option=document.createElement('option')
    option.value=value;option.textContent=title
    select.append(option)
  }
  select.value=['linear','relu','tanh'].includes(op.props?.activation)?op.props.activation:'relu'
  label.append(select)
  const probe=document.createElement('label')
  probe.append('Input x')
  const slider=document.createElement('input')
  Object.assign(slider,{type:'range',min:axes.xr[0],max:axes.xr[1],step:.05,value:op.props?.x??0})
  probe.append(slider)
  const report=document.createElement('output')
  controls.append(label,probe,report)
  const curve=element('path',{fill:'none',stroke:'#00786d','stroke-width':7,'stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'})
  const bead=element('circle',{r:13,fill:'#fff',stroke:'#00668b','stroke-width':6,'pointer-events':'none'})
  board.interactive.append(curve,bead)
  const activation=value=>select.value==='relu'?Math.max(0,value):select.value==='tanh'?Math.tanh(value):value
  function paint() {
    const count=120
    const points=Array.from({length:count+1},(_,index)=>{
      const x=axes.xr[0]+(axes.xr[1]-axes.xr[0])*index/count
      const y=activation(x)
      const [px,py]=xy(axes,x,Math.max(axes.yr[0],Math.min(axes.yr[1],y)))
      return `${index?'L':'M'}${px.toFixed(2)} ${py.toFixed(2)}`
    })
    curve.setAttribute('d',points.join(' '))
    const x=Number(slider.value), y=activation(x), [px,py]=xy(axes,x,Math.max(axes.yr[0],Math.min(axes.yr[1],y)))
    bead.setAttribute('cx',px);bead.setAttribute('cy',py)
    report.textContent=`${select.value==='relu'?'ReLU':select.value==='tanh'?'tanh':'Linear'} · x ${x.toFixed(2)} → f(x) ${y.toFixed(2)}`
  }
  select.onchange=slider.oninput=()=>{paint();onPractice?.('observe')}
  paint()
  paint.getState=()=>({activation:select.value,x:Number(slider.value),output:activation(Number(slider.value))})
  paint.setParam=(name,value)=>{
    if(name==='activation'&&['linear','relu','tanh'].includes(value))select.value=value
    if(name==='x'&&Number.isFinite(value)&&value>=Number(slider.min)&&value<=Number(slider.max))slider.value=value
    paint()
  }
  paint.runDemo=name=>{
    const params=op.props?.demos?.[name]
    if(params&&typeof params==='object')for(const [key,value] of Object.entries(params))paint.setParam(key,value)
  }
  return paint
}

function mountGradientDescent(board,controls,op,onPractice,axes) {
  const a=Number(op.props?.a ?? 0.65)
  const wStar=Number(op.props?.wStar ?? 0.5)
  const c=Number(op.props?.c ?? 0.4)
  const wStart=Number(op.props?.wStart ?? (axes.xr[1] - 0.8))
  const loss=w=>a*(w-wStar)*(w-wStar)+c
  const grad=w=>2*a*(w-wStar)

  const lrLabel=document.createElement('label')
  lrLabel.append('Learning rate η')
  const lrSlider=document.createElement('input')
  Object.assign(lrSlider,{type:'range',min:0.05,max:1.35,step:0.05,value:op.props?.lr ?? 0.35})
  lrLabel.append(lrSlider)
  const stepBtn=document.createElement('button');stepBtn.type='button';stepBtn.textContent='Step'
  const runBtn=document.createElement('button');runBtn.type='button';runBtn.textContent='Run 5 steps'
  const resetBtn=document.createElement('button');resetBtn.type='button';resetBtn.textContent='Reset'
  const report=document.createElement('output')
  controls.append(lrLabel,stepBtn,runBtn,resetBtn,report)

  const curve=element('path',{fill:'none',stroke:'#00786d','stroke-width':5.5,'stroke-linecap':'round','pointer-events':'none'})
  const trail=element('path',{fill:'none',stroke:'#b34335','stroke-width':3.5,'stroke-dasharray':'7 6','pointer-events':'none'})
  const dot=element('circle',{r:12,fill:'#fff',stroke:'#b34335','stroke-width':5,'pointer-events':'none'})
  board.interactive.append(curve,trail,dot)

  let w=wStart, history=[wStart], steps=0
  const clampY=y=>Math.max(axes.yr[0],Math.min(axes.yr[1],y))
  const clampX=x=>Math.max(axes.xr[0],Math.min(axes.xr[1],x))
  function paint() {
    const pts=Array.from({length:100},(_,i)=>{
      const x=axes.xr[0]+(axes.xr[1]-axes.xr[0])*i/99
      const [px,py]=xy(axes,x,clampY(loss(x)))
      return `${i?'L':'M'}${px.toFixed(1)} ${py.toFixed(1)}`
    })
    curve.setAttribute('d',pts.join(' '))
    const tpts=history.map((hw,i)=>{
      const [px,py]=xy(axes,clampX(hw),clampY(loss(hw)))
      return `${i?'L':'M'}${px.toFixed(1)} ${py.toFixed(1)}`
    })
    trail.setAttribute('d',tpts.join(' '))
    const [cx,cy]=xy(axes,clampX(w),clampY(loss(w)))
    dot.setAttribute('cx',cx);dot.setAttribute('cy',cy)
    const eta=Number(lrSlider.value), curL=loss(w)
    const status=Math.abs(w-wStar)<0.18?'converged!':Math.abs(w-wStar)>Math.abs(wStart-wStar)*1.15?'overshooting!':'stepping'
    report.textContent=`η ${eta.toFixed(2)} · step ${steps} · w ${w.toFixed(2)} · L ${curL.toFixed(2)} (${status})`
    return Math.abs(w-wStar)<0.18
  }
  function doStep(count=1) {
    const eta=Number(lrSlider.value)
    for(let i=0;i<count;i++){
      w=clampX(w-eta*grad(w))
      history.push(w)
      if(history.length>25)history.shift()
      steps++
    }
    const met=paint()
    onPractice?.(met?'correct':'observe')
  }
  stepBtn.onclick=()=>doStep(1)
  runBtn.onclick=()=>doStep(5)
  resetBtn.onclick=()=>{w=wStart;history=[wStart];steps=0;paint();onPractice?.('observe')}
  lrSlider.oninput=()=>{paint();onPractice?.('observe')}
  paint()
  paint.getState=()=>({lr:Number(lrSlider.value),w,loss:loss(w),steps})
  paint.setParam=(name,value)=>{
    if(name==='lr'&&Number.isFinite(value))lrSlider.value=String(Math.max(0.05,Math.min(1.35,value)))
    paint()
  }
  paint.runDemo=()=>doStep(5)
  return paint
}
