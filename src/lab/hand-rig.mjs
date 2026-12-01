import * as T from 'three'

// Landmarks are in shoulder space, in the authored pearl-shell model.
export function rigHand(shoulder, right) {
  const surfaces=[]
  shoulder.traverse(object=>{
    if(object instanceof T.Mesh && !(object instanceof T.SkinnedMesh))surfaces.push(object)
  })
  if(!surfaces.length)return null
  const upper=new T.Bone(), elbow=new T.Bone(), wrist=new T.Bone(), thumb=new T.Bone()
  const wristAt=right?new T.Vector3(.72,.05,.12):new T.Vector3(-.31,-.49,.14)
  if (right) elbow.position.set(.43,-.045,.12)
  else elbow.position.set(-.43,-.29,.14)
  wrist.position.copy(wristAt).sub(elbow.position)
  thumb.position.set(.72,.19,.12).sub(wristAt)
  upper.add(elbow);elbow.add(wrist);wrist.add(thumb);shoulder.add(upper)
  shoulder.updateWorldMatrix(true,true)
  const skeleton=new T.Skeleton([upper,elbow,wrist,thumb])
  const local=new T.Vector3()
  const smooth=T.MathUtils.smoothstep
  for(const surface of surfaces){
    const geometry=surface.geometry.clone()
    const vertices=geometry.getAttribute('position')
    const indices=new Uint16Array(vertices.count*4), weights=new Float32Array(vertices.count*4)
    const transform=new T.Matrix4().copy(shoulder.matrixWorld).invert().multiply(surface.matrixWorld)
    for(let i=0;i<vertices.count;i++){
      local.fromBufferAttribute(vertices,i).applyMatrix4(transform)
      const along=right?local.x:-local.y
      const forearm=right?smooth(along,.30,.56):smooth(along,.15,.41)
      const hand=right?smooth(along,.59,.86):smooth(along,.39,.60)
      const digit=right?smooth(local.y,.21,.36)*(1-smooth(Math.abs(local.x-.77),.07,.17)):0
      indices.set([0,1,2,3],4*i)
      weights.set([1-forearm,forearm*(1-hand),forearm*hand*(1-digit),forearm*hand*digit],4*i)
    }
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    const mesh=new T.SkinnedMesh(geometry,surface.material)
    mesh.name=surface.name
    mesh.position.copy(surface.position);mesh.scale.copy(surface.scale);mesh.quaternion.copy(surface.quaternion)
    mesh.castShadow=surface.castShadow;mesh.receiveShadow=surface.receiveShadow
    mesh.frustumCulled=false
    surface.parent.add(mesh)
    mesh.bind(skeleton,surface.matrixWorld)
    surface.removeFromParent()
  }
  return {elbow,wrist,thumb}
}

export function moveHand(rig, right, action, seconds, beat, dt){
  if(!rig)return
  const side=right?1:-1
  const stroke=Math.sin(seconds*8.3)
  const accent=Math.sin(Math.min(seconds/.9,1)*Math.PI)
  let curl=.09, tilt=.03, turn=.04, grip=.06
  switch(action){
    case 'write':
      if(right){curl=.22;tilt=.12+.09*stroke;turn=-.17+.055*Math.sin(seconds*4.15);grip=.48}
      else{curl=.30;turn=.16}
      break
    case 'point':
      curl=right?.055:.28;tilt=right?-.13:.06;turn=right?-.11:.13
      break
    case 'invite':
    case 'explain':
    case 'compare': {
      const offer=action==='compare'?(1+side*Math.cos(Math.min(seconds/1.55,1)*Math.PI))*.5:
        action==='invite'?(right?.88:.65):(right?.76:.39)
      curl=.13+.34*offer+.08*accent
      turn=.12+.52*offer
      tilt=-.11*offer+.07*beat
      break
    }
    case 'walk': curl=.14+.10*Math.sin(seconds*9.3)*side;turn=.03;break
    case 'welcome': tilt=.18*stroke;turn=.19;break
    case 'listen':case 'retry':case 'think':curl=right?.22:.32;turn=.16;break
    case 'correct':curl=right?.33:.18;turn=.25;tilt=-.12*accent;break
  }
  const follow=1-Math.exp(-dt*10)
  rig.elbow.rotation.y=T.MathUtils.lerp(rig.elbow.rotation.y,-side*curl,follow)
  rig.elbow.rotation.x=T.MathUtils.lerp(rig.elbow.rotation.x,right?0:-.65*curl,follow)
  rig.wrist.rotation.x=T.MathUtils.lerp(rig.wrist.rotation.x,side*turn,follow)
  rig.wrist.rotation.z=T.MathUtils.lerp(rig.wrist.rotation.z,side*tilt,follow)
  rig.thumb.rotation.z=T.MathUtils.lerp(rig.thumb.rotation.z,-grip,follow)
}
