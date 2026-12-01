import * as T from 'three'

export function spring(position:number, velocity:number, target:number, dt:number, frequency=17) {
  const offset=position-target
  const decay=Math.exp(-frequency*dt)
  const impulse=velocity+frequency*offset
  return {
    position:target+(offset+impulse*dt)*decay,
    velocity:(velocity-frequency*impulse*dt)*decay
  }
}

export function linearPlane(anchor:T.Vector3,axis:T.Vector3,view:T.Vector3) {
  const normal=view.clone().addScaledVector(axis,-view.dot(axis))
  if(normal.lengthSq()<1e-8) {
    normal.set(Math.abs(axis.y)<.9?0:1,Math.abs(axis.y)<.9?1:0,0)
    normal.addScaledVector(axis,-normal.dot(axis))
  }
  return new T.Plane().setFromNormalAndCoplanarPoint(normal.normalize(),anchor)
}

export function slideDistance(from:T.Vector3,to:T.Vector3,axis:T.Vector3) {
  return to.clone().sub(from).dot(axis)
}

export function turnAngle(from:T.Vector3,to:T.Vector3,pivot:T.Vector3,axis:T.Vector3) {
  const a=from.clone().sub(pivot).projectOnPlane(axis), b=to.clone().sub(pivot).projectOnPlane(axis)
  if(Math.min(a.lengthSq(),b.lengthSq())<1e-9) return 0
  return Math.atan2(axis.dot(a.clone().cross(b)),a.dot(b))
}

export function partWorldAxis(part:T.Object3D,axis:'x'|'y'|'z',linear:boolean) {
  const direction=new T.Vector3()
  direction[axis]=1
  if(linear&&part.parent) {
    part.parent.updateWorldMatrix(true,false)
    return direction.transformDirection(part.parent.matrixWorld)
  }
  return direction.applyQuaternion(part.getWorldQuaternion(new T.Quaternion())).normalize()
}

export type ProjectedBox={left:number,right:number,bottom:number,top:number}
export function hotspotOverlap(bounds:ProjectedBox,points:{x:number,y:number,priority?:number}[],padding=.055) {
  return points.reduce((cost,p)=>cost+(
    p.x>=bounds.left-padding&&p.x<=bounds.right+padding&&p.y>=bounds.bottom-padding&&p.y<=bounds.top+padding
      ?p.priority??1:0
  ),0)
}

export function projectStandingAvatar(foot:T.Vector3,camera:T.Camera,height:number,width:number) {
  const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion).multiplyScalar(width/2)
  const points=[foot.clone().add(right),foot.clone().sub(right),foot.clone().add(right).add(new T.Vector3(0,height,0)),
    foot.clone().sub(right).add(new T.Vector3(0,height,0))].map(p=>p.project(camera))
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
  return {left:Math.min(...xs),right:Math.max(...xs),bottom:Math.min(...ys),top:Math.max(...ys)}
}

export function selectGuideSpot(
  camera:T.Camera,points:{x:number,y:number,priority?:number}[],origin:T.Vector3,
  clear:(point:T.Vector3)=>boolean,avoidServiceEnd=false,retreat=false,zone?:T.Object3D
) {
  let best:{position:T.Vector3,bounds:ProjectedBox,score:number}|null=null
  for(const [x,z] of [[-1.72,-.63],[-1.90,.37],[1.89,-.72],[1.82,.35],[-1.98,1.22],[1.98,1.22]]) {
    const position=new T.Vector3(x,0,z+(retreat?.4:0))
    zone?.localToWorld(position)
    if(!clear(position)) continue
    const bounds=projectStandingAvatar(position,camera,1.24,.77)
    const center=(bounds.left+bounds.right)/2
    const serviceEnd=avoidServiceEnd&&x>0?9:0
    const score=hotspotOverlap(bounds,points)*5+Math.max(0,Math.abs(center)-1)*1.8+
      Math.max(0,.62-Math.abs(center))*4+position.distanceTo(origin)*.12+serviceEnd
    if(!best||score<best.score) best={position,bounds,score}
  }
  return best
}
