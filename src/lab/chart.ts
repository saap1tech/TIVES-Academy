import type {Point,Run} from './instruments/types'

type Span=[number,number]
export type Axes={x:Span,y:Span,xTitle:string,yTitle:string}
const axis=(x:Span,y:Span,xTitle:string,yTitle:string):Axes=>({x,y,xTitle,yTitle})
const axes:Record<string,Axes>={
  cvd:axis([0,12],[0,100],'Growth time (min)','Coverage (%)'),
  ald:axis([0,40],[0,24],'Completed cycles','Thickness (nm)'),
  xrd:axis([25,75],[0,110],'Diffraction angle 2θ (°)','Relative intensity (%)'),
  raman:axis([1200,3000],[0,4],'Raman shift (cm⁻¹)','Intensity (a.u.)'),
  ftir:axis([4000,400],[0,100],'Wavenumber (cm⁻¹)','Transmittance (%T)'),
  uvvis:axis([270,650],[0,100],'Wavelength (nm)','Reflectance (%R)'),
  tauc:axis([1.9,4.6],[0,8],'Photon energy (eV)','(F(R)hν)² (10³ a.u.)'),
  sem:axis([0,250],[0,100],'Measured diameter (nm)','Relative frequency (%)'),
  solar:axis([0,45],[0,420],'Voltage (V)','Power (W)'),
  'solar-iv':axis([0,45],[0,14],'Voltage (V)','Current (A)'),
  wind:axis([0,18],[0,55],'Wind speed (m/s)','Power (kW)'),
  battery:axis([0,100],[2.5,3.65],'Capacity discharged (Ah)','Terminal voltage (V)'),
  thermal:axis([0,.04],[20,90],'Storage time (d)','Temperature (°C)')
}
export function chartAxes(id:string,run?:Run|null,planned?:number,previous?:Run|null):Axes {
  const a=axes[id]
  const variable=id==='cvd'||id==='ald'||id==='thermal'
  const end=run?.domain?.[1]??planned??a.x[1]
  return {...a,y:[...a.y],x:variable?[0,Math.max(end,previous?.domain?.[1]??0)]:[...a.x]}
}

export function niceStep(range:number,target=6) {
  const guess=Math.abs(range)/Math.max(1,target)
  if(!guess) return 1
  const base=10**Math.floor(Math.log10(guess))
  const scaled=guess/base
  return base*(scaled<1.5?1:scaled<3?2:scaled<7?5:10)
}

export function ticks([a,b]:Span,target=6) {
  const step=niceStep(b-a,target),low=Math.min(a,b),high=Math.max(a,b)
  const start=Math.ceil(low/step-1e-8),end=Math.floor(high/step+1e-8)
  return Array.from({length:Math.max(0,end-start+1)},(_,i)=>Number(((start+i)*step).toPrecision(10)))
}

export function snap(points:Point[],x:number) {
  return points.reduce<Point|null>((best,p)=>!best||Math.abs(p.x-x)<Math.abs(best.x-x)?p:best,null)
}

export function taucPoints(points:Point[]) {
  return points.filter(p=>p.y>0).map(p=>{
    const r=p.y/100,energy=1239.84193/p.x
    return {x:energy,y:((1-r)**2/(2*r)*energy)**2/1000}
  }).sort((a,b)=>a.x-b.x)
}

export type Chart = {
  axes:Axes, points:Point[], previous?:Point[], prediction?:Point[], probe?:Point|null,
  annotations?:Run['annotations'], reference?:Point[], histogram?:boolean, markers?:Point[], tangent?:Point[], halfHeight?:number, simple?:boolean
}
export function plotArea(w:number,h:number,simple=false) {
  const left=simple?43:66,top=simple?23:30
  return {left,top,width:Math.max(1,w-left-(simple?13:23)),height:Math.max(1,h-top-(simple?34:59))}
}

export function chartPoint(a:Axes, w:number,h:number, px:number, py:number, simple=false):Point {
  const b=plotArea(w,h,simple)
  const fraction=(v:number)=>Math.min(1,Math.max(0,v))
  return {x:a.x[0]+fraction((px-b.left)/b.width)*(a.x[1]-a.x[0]),
    y:a.y[1]-fraction((py-b.top)/b.height)*(a.y[1]-a.y[0])}
}

export function drawChart(canvas:HTMLCanvasElement,data:Chart,resize=true) {
  if(resize) {
    const ratio=Math.min(2,globalThis.devicePixelRatio||1)
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
    if(!w||!h) return
    if(canvas.width!==w||canvas.height!==h) {canvas.width=w;canvas.height=h}
  }
  const ctx=canvas.getContext('2d')
  if(!ctx) return
  const scale=resize?Math.min(2,globalThis.devicePixelRatio||1):1
  const w=canvas.width/scale,h=canvas.height/scale
  ctx.setTransform(scale,0,0,scale,0,0)
  const b=plotArea(w,h,data.simple),r=b.left+b.width,t=b.top+b.height
  const a=data.axes
  const x=(v:number)=>b.left+(v-a.x[0])/(a.x[1]-a.x[0])*b.width
  const y=(v:number)=>t-(v-a.y[0])/(a.y[1]-a.y[0])*b.height
  const line=(x1:number,y1:number,x2:number,y2:number)=>{ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
  ctx.fillStyle='#101c22'
  ctx.fillRect(0,0,w,h)
  ctx.font=(data.simple?'13':'11')+'px system-ui'
  ctx.fillStyle='#abc4c6'
  ctx.strokeStyle='#2b4146'
  ctx.lineWidth=1
  ctx.textAlign='right'
  ctx.textBaseline='middle'
  for(const val of ticks(a.y,data.simple?4:5)) {
    line(b.left,y(val),r,y(val));ctx.fillText(String(val),b.left-7,y(val))
  }
  ctx.textAlign='center'
  for(const val of ticks(a.x,Math.min(8,Math.floor(w/58)))) {
    line(x(val),b.top,x(val),t);ctx.fillText(String(val),x(val),t+12)
  }
  ctx.strokeStyle='#6b8486';line(b.left,b.top,b.left,t);line(b.left,t,r,t)
  ctx.fillText(a.xTitle,(b.left+r)/2,h-(data.simple?7:13))
  ctx.save();ctx.translate(data.simple?9:13,(b.top+t)/2);ctx.rotate(-Math.PI/2);ctx.fillText(a.yTitle,0,0);ctx.restore()

  const trace=(points:Point[]|undefined,color:string,dash:number[]=[])=>
    {
      if(!points?.length) return
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.65;ctx.setLineDash(dash);ctx.beginPath()
      points.forEach((p,i)=>i?ctx.lineTo(x(p.x),y(p.y)):ctx.moveTo(x(p.x),y(p.y)))
      ctx.stroke()
      if(points.length===1) {ctx.beginPath();ctx.arc(x(points[0].x),y(points[0].y),2.8,0,Math.PI*2);ctx.fill()}
      ctx.setLineDash([])
    }
  ctx.save()
  ctx.beginPath();ctx.rect(b.left,b.top,b.width,b.height);ctx.clip()
  trace(data.previous,'#8b999e')
  trace(data.prediction,'#edbe81',[4,4])
  if(data.histogram) {
    ctx.fillStyle='#75ded0'
    for(const p of data.points) ctx.fillRect(x(p.x-4.6),y(p.y),b.width*9.2/250,t-y(p.y))
  } else trace(data.points,'#75ded0')
  trace(data.reference,'#a6afea',[2,3])
  trace(data.tangent,'#edbe81')
  if(data.halfHeight!=null) {
    ctx.strokeStyle='#edbe81'
    ctx.setLineDash([3,4])
    line(b.left,y(data.halfHeight),r,y(data.halfHeight))
    ctx.setLineDash([])
  }
  if(data.probe) {
    ctx.strokeStyle='#ccddd7';ctx.setLineDash([3,3])
    line(x(data.probe.x),b.top,x(data.probe.x),t)
    line(b.left,y(data.probe.y),r,y(data.probe.y));ctx.setLineDash([])
  }
  for(const p of data.markers??[]) {
    ctx.strokeStyle='#ffce88';line(x(p.x),y(p.y),x(p.x),t)
    ctx.fillStyle='#ffce88';ctx.beginPath();ctx.arc(x(p.x),y(p.y),4,0,Math.PI*2);ctx.fill()
  }
  ctx.restore()
  ctx.fillStyle='#d5e5e2'
  let lastX=-Infinity, lane=0
  ctx.font=(data.simple?'12':'10')+'px system-ui'
  for(const item of data.annotations??[]) {
    const p=snap(data.points,item.x)
    if(!p||item.x<Math.min(data.points[0].x,data.points.at(-1)!.x)||item.x>Math.max(data.points[0].x,data.points.at(-1)!.x)) continue
    lane=x(item.x)-lastX<31?(lane+1)%3:0
    const top=Math.max(b.top+6,y(p.y)-12-lane*11)
    ctx.fillText(item.label,x(item.x),top);lastX=x(item.x)
  }
  if(data.previous?.length&&!data.simple) {
    ctx.textAlign='right'
    ctx.fillStyle='#8b999e';ctx.fillText('Run 1',r-59,13)
    ctx.fillStyle='#75ded0';ctx.fillText('Run 2',r,13)
  }
}
