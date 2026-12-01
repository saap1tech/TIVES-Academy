import * as T from 'three'
import {chartAxes,drawChart,niceStep} from './chart'
import type {Instrument,Run} from './instruments/types'
import type {Snapshot} from './log'
import {SEM} from './instruments/sem'
import {Raman} from './instruments/raman'
import {randomSource} from './noise'

export function screen(parent:T.Object3D,w:number,h:number) {
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=2
  return {canvas,texture,material:new T.MeshBasicMaterial({map:texture,toneMapped:false})}
}

export function mountScreen(part:T.Object3D,width=480,height=270) {
  const display=screen(part,width,height)
  const mesh=part as T.Mesh
  mesh.geometry.computeBoundingBox()
  const b=mesh.geometry.boundingBox
  if(!b) return null
  const size=b.getSize(new T.Vector3()), center=b.getCenter(new T.Vector3())
  const surface=new T.Mesh(new T.PlaneGeometry(size.x*.96,size.y*.90),display.material)
  surface.position.set(center.x,center.y,b.max.z+.0015)
  part.add(surface)
  return {...display,surface}
}

export function textScreen(canvas:HTMLCanvasElement,lines:string[]) {
  const ctx=canvas.getContext('2d')!
  const {width,height}=canvas
  ctx.fillStyle='#0d2429';ctx.fillRect(0,0,width,height)
  ctx.fillStyle='#a5fae2'
  ctx.textBaseline='middle';ctx.textAlign='left'
  const lineHeight=height/(lines.length+.28)
  lines.forEach((line,index)=>{
    ctx.font=(index===0?'600 ':'')+`${Math.min(lineHeight*.63,width/(Math.max(5,line.length)*.62))}px ui-monospace, monospace`
    ctx.fillText(line,width*.065,(index+.65)*lineHeight,width*.88)
  })
}

function raster(canvas:HTMLCanvasElement,sem:SEM) {
  const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
  ctx.fillStyle='#20272a';ctx.fillRect(0,0,w,h)
  if(!sem.particles.length) {textScreen(canvas,sem.readout());return}
  const rng=randomSource(860)
  ctx.fillStyle='#cbe5df'
  for(let i=0;i<1200;i++) {ctx.globalAlpha=.025+rng()*.09;ctx.fillRect(rng()*w,rng()*h,2,1)}
  ctx.globalAlpha=1
  const weak=1-sem.quality
  ctx.filter=weak>.1?`blur(${weak*2.8}px)`:'none'
  for(const p of sem.particles) {
    const r=p.diameter/sem.field*w/2,x=p.x*w,y=p.y*h
    const g=ctx.createRadialGradient(x-r*.32,y-r*.38,0,x,y,r)
    g.addColorStop(0,'#e8edec');g.addColorStop(.69,'#8c999a');g.addColorStop(1,'#353c40')
    ctx.fillStyle=g
    ctx.beginPath();ctx.ellipse(x,y,r,r*(1+weak*.2),0,0,Math.PI*2);ctx.fill()
  }
  ctx.filter='none'
  const scale=niceStep(sem.field/5,1),sy=h*.90
  ctx.fillStyle='#e8f8f5'
  ctx.fillRect(11,sy,scale*w/sem.field,3)
  ctx.font='14px system-ui';ctx.textBaseline='bottom';ctx.textAlign='left'
  ctx.fillText(`${scale} nm`,11,sy-4)
  ctx.textAlign='right';ctx.fillText(`${sem.measurements.length} measured`,w-12,h-8)
  const p=sem.caliperStart
  if(p) {
    ctx.strokeStyle='#ffcf8a';ctx.beginPath();ctx.arc(p.x*w,p.y*h,5,0,Math.PI*2);ctx.stroke()
  }
}

function microscope(canvas:HTMLCanvasElement,raman:Raman) {
  const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
  ctx.fillStyle='#17272a';ctx.fillRect(0,0,w,h)
  ctx.save()
  ctx.beginPath();ctx.arc(w/2,h/2,h*.42,0,Math.PI*2);ctx.clip()
  ctx.fillStyle=raman.sample?(raman.sample.history.airLeak?'#493429':'#ae7557'):'#687b7b'
  ctx.fillRect(0,0,w,h)
  const rng=randomSource(903)
  ctx.filter=`blur(${(1-raman.sharpness)*7}px)`
  ctx.globalAlpha=.37
  for(let i=0;i<100;i++) {
    ctx.fillStyle=i%2===0?'#d8ae8f':'#413a36'
    ctx.beginPath();ctx.ellipse(rng()*w,rng()*h,5+rng()*15,2+rng()*5,rng()*6,0,Math.PI*2);ctx.fill()
  }
  ctx.restore()
  ctx.strokeStyle='#baf5db';ctx.lineWidth=1
  ctx.beginPath();ctx.moveTo(w/2-14,h/2);ctx.lineTo(w/2+14,h/2);ctx.moveTo(w/2,h/2-14);ctx.lineTo(w/2,h/2+14);ctx.stroke()
  ctx.font='15px system-ui';ctx.fillStyle='#baf5db';ctx.fillText('MICROSCOPE',10,21)
}

export function instrumentScreen(canvas:HTMLCanvasElement,i:Instrument,replay?:{snapshot:Snapshot,run?:Run}) {
  if(replay) {
    const {snapshot,run}=replay
    const state=snapshot.state
    const heading=i.id.toUpperCase()
    const lines=typeof state.angle==='number'?[heading,`2θ ${state.angle.toFixed(2)}°`]:
      typeof state.temperature==='number'?[heading,`${state.temperature.toFixed(1)} °C`]:[heading]
    if(typeof state.pressure==='number') lines.push(`${state.pressure.toFixed(2)} kPa`)
    if(state.message) lines.push(String(state.message))
    const points=run?.serial===state.serial?run.points.slice(0,Number(state.points??0)):[]
    if(points.length&&run) {
      drawChart(canvas,{axes:chartAxes(i.id,run),points,simple:true},false)
      const ctx=canvas.getContext('2d')!
      ctx.textAlign='right';ctx.fillStyle='#d5e5e2';ctx.font='13px ui-monospace,monospace'
      ctx.fillText(lines.slice(1).join('  /  '),canvas.width-12,13)
    } else textScreen(canvas,lines)
    return
  }
  if(i instanceof SEM) raster(canvas,i)
  else if(i instanceof Raman && (!i.run||(i.run.complete&&i.values.lid>.12))) microscope(canvas,i)
  else if(i.run) {
    drawChart(canvas,{axes:chartAxes(i.id,i.run),points:i.run.points,annotations:i.run.annotations,simple:true},false)
    const ctx=canvas.getContext('2d')!
    ctx.textAlign='right';ctx.fillStyle='#d5e5e2';ctx.font='13px ui-monospace,monospace'
    ctx.fillText(i.readout().slice(1,3).join('  /  '),canvas.width-12,13)
  } else textScreen(canvas,i.readout())
}
