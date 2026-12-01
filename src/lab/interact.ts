import * as T from 'three'
import type {Control, Instrument} from './instruments/types'
import {linearPlane,partWorldAxis,slideDistance,spring,turnAngle} from './motion'

export type Hotspot = {
  id:string, label:string, object:T.Object3D, anchor:T.Object3D, hit:T.Mesh,
  control?:Control, instrument?:Instrument, action?:()=>void, available:()=>boolean
}

const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
const targetPattern=/(?:_Target|_Knob|_Lever|_Switch\w*|^Door.*|^Lid$|^Valve_[^_]+$)/
const forward=new T.Vector3(0,0,1)

export function setPart(part:T.Object3D|undefined, axis:'x'|'y'|'z', amount:number, linear=false, seconds=0, tracking=false) {
  if(!part) return
  const data=part.userData
  data.restPosition??=part.position.clone()
  data.restRotation??=part.quaternion.clone()
  if(seconds>0&&data.motion) {
    data.motion=spring(data.motion.position,data.motion.velocity,amount,seconds,tracking?39:16)
  } else data.motion={position:amount,velocity:0}
  amount=data.motion.position
  if(linear) {
    part.position.copy(data.restPosition)
    part.position[axis]+=amount
  } else {
    const direction=new T.Vector3()
    direction[axis]=1
    part.quaternion.copy(data.restRotation).multiply(new T.Quaternion().setFromAxisAngle(direction,amount))
  }
}

export class Interactions {
  spots:Hotspot[]=[]
  current:Hotspot|null=null
  focus:Hotspot|null=null
  private ray=new T.Raycaster()
  private pointer=new T.Vector2()
  private ring=new T.Mesh(new T.TorusGeometry(.042,.006,8,28),new T.MeshBasicMaterial({
    color:'#9fffea',transparent:true,opacity:.94,depthTest:false
  }))
  private proxyGeometry=new T.SphereGeometry(1,8,6)
  private proxyMaterial=new T.MeshBasicMaterial({visible:false})
  private lit=new Map<T.Mesh,{original:T.Material|T.Material[],highlight:T.Material|T.Material[]}>()
  private drag:null|{
    spot:Hotspot,x:number,y:number,value:number,distance:number,hold:number,toggled:boolean,
    plane?:T.Plane,axis?:T.Vector3,pivot?:T.Vector3,last?:T.Vector3,span?:number,
    end?:number,tickAt?:number
  }=null
  private tap:{spot:Hotspot,time:number}|null=null
  precision:((spot:Hotspot)=>void)|null=null
  constructor(public canvas:HTMLCanvasElement,public camera:T.Camera,scene:T.Scene,
    private change:(spot:Hotspot,sound?:'tick'|'stop')=>void) {
    scene.add(this.ring)
    this.ring.visible=false
    this.ring.renderOrder=20
  }

  register(id:string,label:string,object:T.Object3D,options:Partial<Hotspot>&{radius?:number}={}) {
    const anchor=options.anchor||object
    const hit=new T.Mesh(this.proxyGeometry,this.proxyMaterial)
    hit.scale.setScalar(options.radius??.074)
    hit.name=label
    anchor.add(hit)
    const spot={id,label,object,anchor,hit,available:()=>true,...options}
    this.spots.push(spot)
    return spot
  }

  controls(root:T.Object3D,instrument:Instrument) {
    const named=new Map<string,T.Object3D>()
    root.traverse(object=>{if(targetPattern.test(object.name)) named.set(object.name,object)})
    for(const control of instrument.controls) {
      const object=named.get(control.node)||root.getObjectByName(control.node)
      if(!object) continue
      const anchor=control.target?(named.get(control.target)||root.getObjectByName(control.target)||object):object
      if(anchor===object && object.isGroup) {
        const b=new T.Box3().setFromObject(object)
        if(!b.isEmpty()) {
          const handle=new T.Object3D()
          handle.position.copy(object.worldToLocal(b.getCenter(new T.Vector3())))
          object.add(handle)
          this.register(control.key,control.label,object,{anchor:handle,control,instrument})
          continue
        }
      }
      // Model targets may be inside a fitted glTF root.
      const scale=anchor.getWorldScale(new T.Vector3())
      this.register(control.key,control.label,object,{anchor,control,instrument,radius:.063/Math.max(.01,Math.abs(scale.x))})
    }
  }

  rayAt(x:number,y:number) {
    const r=this.canvas.getBoundingClientRect()
    this.pointer.set((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height)
    this.ray.setFromCamera(this.pointer,this.camera)
    return this.ray.ray
  }

  pick(x:number,y:number,spots:Hotspot[]) {
    this.rayAt(x,y)
    const enabled=spots.filter(s=>s.available())
    const hits=this.ray.intersectObjects(enabled.map(s=>s.hit),false)
    return hits.length?enabled.find(s=>s.hit===hits[0].object)??null:null
  }

  select(spot:Hotspot|null) {
    if(this.current===spot) return
    for(const [mesh,m] of this.lit) {
      mesh.material=m.original
      for(const mat of Array.isArray(m.highlight)?m.highlight:[m.highlight]) mat.dispose()
    }
    this.lit.clear()
    this.current=spot
    this.canvas.style.cursor=spot?spot.control?.kind.startsWith('drag')?'grab':'pointer':''
    spot?.object.traverse(o=>{
      const mesh=o as T.Mesh
      if(!mesh.isMesh||mesh===spot.hit||this.lit.size>=12||mesh.material===this.proxyMaterial) return
      const original=mesh.material
      const reflect=(m:T.Material)=>{
        const copy=m.clone() as T.MeshStandardMaterial
        copy.emissive?.set('#58e0cf')
        if(copy.emissive) copy.emissiveIntensity=.31
        return copy
      }
      const highlight=Array.isArray(original)?original.map(reflect):reflect(original)
      this.lit.set(mesh,{original,highlight})
      mesh.material=highlight
    })
  }

  render() {
    const spot=this.current??this.focus
    this.ring.visible=!!spot&&spot.available()
    if(!this.ring.visible||!spot) return
    spot.anchor.getWorldPosition(this.ring.position)
    this.ring.quaternion.copy(this.camera.quaternion)
    this.ring.position.addScaledVector(forward.clone().applyQuaternion(this.camera.quaternion),.027)
  }

  cycle(spots:Hotspot[],direction:number) {
    const enabled=spots.filter(s=>s.available())
    if(!enabled.length) return null
    const i=this.focus?enabled.indexOf(this.focus):-1
    this.focus=enabled[(i<0?(direction>0?0:enabled.length-1):i+direction+enabled.length)%enabled.length]
    this.select(this.focus)
    return this.focus
  }

  actuate(spot:Hotspot, direction=0) {
    if(!spot.available()) return
    if(!spot.control||!spot.instrument) {spot.action?.();return}
    const c=spot.control,i=spot.instrument,value=i.values[c.key]
    if(c.kind==='click') i.set(c.key,direction?Number(direction>0):Number(value<.5))
    else if(c.kind==='hold') i.set(c.key,1)
    else i.set(c.key,value+(direction||1)*c.step)
    this.change(spot)
  }

  down(spot:Hotspot,x:number,y:number) {
    const c=spot.control
    this.drag={spot,x,y,value:spot.instrument?.values[spot.id]??0,distance:0,hold:0,toggled:false}
    if(!c?.kind.startsWith('drag')||!c.axis||!c.motion) return
    const linear=c.kind==='drag-linear'
    const pivot=spot.object.getWorldPosition(new T.Vector3())
    const anchor=spot.anchor.getWorldPosition(new T.Vector3())
    const axis=partWorldAxis(spot.object,c.axis,linear)
    const ray=this.rayAt(x,y)
    const plane=linear?linearPlane(anchor,axis,ray.direction):new T.Plane().setFromNormalAndCoplanarPoint(axis,pivot)
    const last=ray.intersectPlane(plane,new T.Vector3())
    // Linear travel is specified in the instrument's own units.
    const parentScale=spot.object.parent?.getWorldScale(new T.Vector3())[c.axis]??1
    if(last) Object.assign(this.drag,{plane,axis,pivot,last,span:c.motion*(linear?parentScale:1)})
  }

  move(x:number,y:number) {
    const d=this.drag
    if(!d) return
    d.distance+=Math.hypot(x-d.x,y-d.y)
    d.x=x;d.y=y
    const c=d.spot.control,i=d.spot.instrument
    if(!c||!i||!d.plane||!d.last||!d.axis||!d.pivot||!d.span||d.distance<3||d.toggled) return
    const next=this.rayAt(x,y).intersectPlane(d.plane,new T.Vector3())
    if(!next) return
    const linear=c.kind==='drag-linear'
    const travel=linear?slideDistance(d.last,next,d.axis):turnAngle(d.last,next,d.pivot,d.axis)
    d.last=next
    // Near an edge-on plane the intersection can briefly be very far away.
    if(!Number.isFinite(travel)||Math.abs(travel/d.span)>2) return
    const range=c.max-c.min
    const raw=d.value+travel/d.span*range
    const overshoot=raw<c.min?-1:raw>c.max?1:0
    if(overshoot&&d.end!==overshoot) {
      this.change(d.spot,'stop')
      const state=d.spot.object.userData.motion
      if(state) state.velocity-=Math.sign(overshoot*d.span)*.22
    }
    d.end=overshoot
    d.value=clamp(raw,c.min,c.max)
    const value=clamp(c.min+Math.round((d.value-c.min)/c.step)*c.step,c.min,c.max)
    if(value===i.values[c.key]) return
    i.set(c.key,value)
    if(c.unit!==undefined&&performance.now()-(d.tickAt??-Infinity)>36) {
      d.tickAt=performance.now()
      this.change(d.spot,'tick')
    }
  }

  tick(dt:number) {
    const d=this.drag
    if(!d||d.toggled||d.distance>5) return
    const kind=d.spot.control?.kind
    if(!kind||kind==='click') return
    d.hold+=dt
    if(d.hold<.65) return
    d.toggled=true
    if(kind==='hold') this.actuate(d.spot)
    else this.precision?.(d.spot)
  }

  up() {
    const d=this.drag
    this.drag=null
    if(!d||d.distance>6||d.toggled) {this.tap=null;return null}
    if(!d.spot.control||d.spot.control.kind==='click') {
      this.actuate(d.spot)
      return null
    }
    if(!d.spot.control.kind.startsWith('drag')) return null
    const time=performance.now()
    if(this.tap?.spot===d.spot&&time-this.tap.time<420) {
      this.tap=null
      return d.spot
    }
    this.tap={spot:d.spot,time}
    return null
  }

  cancel() {this.drag=null}
  get dragging() {return !!this.drag}
  moving(spot:T.Object3D) {return this.drag?.spot.object===spot}
}
