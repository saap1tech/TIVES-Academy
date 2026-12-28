import * as T from 'three'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {rigHand,moveHand} from './hand-rig.mjs'
import {teachingArms} from './teaching-pose.mjs'

const localArm=new T.Vector3(.86,.23,.34).normalize()
const localOtherArm=new T.Vector3(-.66,-.30,.27).normalize()
const normalAngle=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const limit=T.MathUtils.clamp

export class Fahim {
  root=new T.Group()
  private mixer:T.AnimationMixer
  private clips:Map<string,T.AnimationAction>
  private playing:T.AnimationAction|null=null
  private neck:T.Object3D|undefined
  private arm:T.Object3D|undefined
  private otherArm:T.Object3D|undefined
  private rightHand:ReturnType<typeof rigHand>=null
  private leftHand:ReturnType<typeof rigHand>=null
  private marker:T.Group|undefined
  private neckRest=new T.Quaternion()
  private armRest=new T.Quaternion()
  private otherArmRest=new T.Quaternion()
  private gestureDirty=false
  private gaze=new T.Euler(0,0,0,'YXZ')
  private neckPose=new T.Quaternion()
  private armPose=new T.Quaternion()
  private point:T.Vector3|null=null
  private clipboard=new T.Group()
  private idleTime=0
  private paper:T.Mesh
  private event=''
  private until=0
  private syllable=0
  private classroom=''
  private classroomSeconds=0
  private teachingRight=new T.Quaternion()
  private teachingLeft=new T.Quaternion()
  private aimAxis=new T.Vector3()
  private aimRotation=new T.Quaternion()
  private rollRotation=new T.Quaternion()
  private headObj:T.Object3D|undefined
  private headRestScale=new T.Vector3(1,1,1)
  private speechEnergy=0
  private targetEnergy=0
  private speakPhase=0
  constructor(asset:GLTF, public reduced:boolean) {
    const model=asset.scene.clone(true)
    const b=new T.Box3().setFromObject(model)
    const center=b.getCenter(new T.Vector3())
    model.position.set(-center.x,-b.min.y,-center.z)
    this.root.scale.setScalar(1.22/Math.max(.01,b.max.y-b.min.y))
    this.root.add(model)
    const file=new T.Mesh(new T.BoxGeometry(.75,.86,.045),new T.MeshStandardMaterial({color:'#494939',roughness:.66}))
    this.paper=new T.Mesh(new T.PlaneGeometry(.62,.71), new T.MeshStandardMaterial({color:'#e4ede4',roughness:.77}))
    this.paper.position.z=.031
    const clip=new T.Mesh(new T.BoxGeometry(.25,.095,.05),new T.MeshStandardMaterial({color:'#7e9292',metalness:.65,roughness:.35}))
    clip.position.set(0,.38,.04)
    const pencil=new T.Mesh(new T.CylinderGeometry(.018,.018,.45,8),new T.MeshStandardMaterial({color:'#f5c66e'}))
    pencil.position.set(.38,.07,.09);pencil.rotation.z=-.35
    this.clipboard.add(file,this.paper,clip,pencil)
    this.clipboard.position.set(.61,1.25,.94)
    this.clipboard.rotation.x=-.43
    this.root.add(this.clipboard)
    this.clipboard.visible=false
    this.neck=model.getObjectByName('Neck_pivot')??model.getObjectByName('Neck pivot')
    this.arm=model.getObjectByName('Wave_pivot')??model.getObjectByName('Wave pivot')
    this.otherArm=model.getObjectByName('Hip_arm_pivot')??model.getObjectByName('Hip arm pivot')
    this.headObj=model.getObjectByName('Head')
    if(this.headObj)this.headRestScale.copy(this.headObj.scale)
    if(this.arm)this.rightHand=rigHand(this.arm,true)
    if(this.otherArm)this.leftHand=rigHand(this.otherArm,false)
    if(this.arm && this.rightHand) {
      this.marker=new T.Group()
      const barrel=new T.Mesh(new T.CylinderGeometry(.034,.034,.46,12),new T.MeshStandardMaterial({color:'#164566'}))
      const nib=new T.Mesh(new T.ConeGeometry(.025,.049,8),new T.MeshStandardMaterial({color:'#142631'}))
      const cap=new T.Mesh(new T.CylinderGeometry(.026,.026,.045,8),new T.MeshStandardMaterial({color:'#e4f3f6'}))
      nib.position.y=.25;cap.position.y=-.214
      this.marker.add(barrel,nib,cap)
      this.marker.position.set(.20,.12,.139)
      this.marker.rotation.z=-1.12
      this.marker.visible=false
      this.rightHand.wrist.add(this.marker)
    }
    this.neckRest.copy(this.neck?.quaternion??new T.Quaternion())
    this.armRest.copy(this.arm?.quaternion??new T.Quaternion())
    this.otherArmRest.copy(this.otherArm?.quaternion??new T.Quaternion())
    this.mixer=new T.AnimationMixer(model)
    this.clips=new Map(asset.animations.map(c=>[c.name,this.mixer.clipAction(c)]))
  }
  play(name:string,seconds=1.35) {
    this.event=['Explain','Compare','Invite'].includes(name)?'Idle':name
    this.until=seconds
    this.gestureDirty=true
  }
  showMarker(visible:boolean) {if(this.marker)this.marker.visible=visible}
  releaseGesture() {this.until=0;this.gestureDirty=false}
  classroomPose(action:string) {
    if(action===this.classroom)return
    this.classroom=action
    this.classroomSeconds=0
    if (this.arm) this.teachingRight.copy(this.arm.quaternion)
    if (this.otherArm) this.teachingLeft.copy(this.otherArm.quaternion)
  }
  pointing(target:T.Vector3|null) {
    if(target&&!this.point&&this.arm)this.armPose.copy(this.arm.quaternion)
    this.point=target
  }
  beat() {this.syllable=1}
  setSpeech(energy:number) {
    this.targetEnergy=limit(energy, 0, 1)
  }
  head() {
    return this.neck?.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.57,0))
      ??this.root.position.clone().add(new T.Vector3(0,1.28,0))
  }
  private act(name:string,repeat:boolean,reset=false) {
    const action=this.clips.get(name)||((name==='Wave')?this.clips.get('Wave pivotAction'):undefined)
    if(!action||(action===this.playing&&!reset)) return
    if(action!==this.playing)this.playing?.fadeOut(.23)
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).setLoop(repeat?T.LoopRepeat:T.LoopOnce,repeat?Infinity:1)
    action.clampWhenFinished=!repeat
    action.fadeIn(.23).play()
    this.playing=action
  }
  update(dt:number,target:T.Vector3,moving=false,listening=false,proctor=false,watching=false) {
    this.until=Math.max(0,this.until-dt)
    this.classroomSeconds+=dt
    this.syllable=Math.max(0,this.syllable-dt*4)
    this.idleTime=moving?0:this.idleTime+dt
    this.clipboard.visible=proctor
    const note=proctor&&!moving&&this.idleTime%9>6
    this.clipboard.rotation.z=!this.reduced&&note?.055*Math.sin(this.idleTime*8):-.08
    const action=this.until?this.event:moving?'Walk':proctor?note?'Write':'Proctor':
      watching?'Watch':this.idleTime%14>11?'IdleLook':'Idle'
    if(!this.reduced) {
      this.act(action,!this.until,this.gestureDirty)
      this.gestureDirty=false
      this.mixer.update(dt)
    }

    const handAction=this.classroom || (moving?'walk':this.point?'point':listening?'listen':
      action==='Wave'?'welcome':note?'write':action==='Point'?'point':this.syllable>.1?'explain':'idle')
    if(!this.reduced){
      moveHand(this.rightHand,true,handAction,this.classroomSeconds,this.syllable,dt)
      moveHand(this.leftHand,false,handAction,this.classroomSeconds,this.syllable,dt)
    }

    const aim=note?this.clipboard.getWorldPosition(new T.Vector3()):this.point??target
    this.speechEnergy+=(this.targetEnergy-this.speechEnergy)*(1-Math.exp(-dt*16))
    if(this.speechEnergy>0.04)this.speakPhase+=dt*(6.5+this.speechEnergy*5.0)
    if(this.neck?.parent) {
      const direction=this.neck.parent.worldToLocal(aim.clone()).sub(this.neck.position)
      const talkYaw=!this.reduced&&this.speechEnergy>0.04?Math.sin(this.speakPhase*0.65)*0.11*this.speechEnergy:0
      const talkPitch=!this.reduced&&this.speechEnergy>0.04?Math.sin(this.speakPhase*1.3)*0.09*this.speechEnergy:0
      const talkRoll=!this.reduced&&this.speechEnergy>0.04?Math.cos(this.speakPhase*0.85)*0.08*this.speechEnergy:0
      const yaw=limit(normalAngle(Math.atan2(direction.x,direction.z))+talkYaw,-.55,.55)
      const pitch=limit(-Math.atan2(direction.y,Math.hypot(direction.x,direction.z))+talkPitch,-.30,.30)
      this.gaze.set(pitch-this.syllable*.075+(watching?.09:0),yaw,(listening?.14:0)+talkRoll,'YXZ')
      const animated=!this.reduced&&this.clips.get(action)?.getClip().tracks.some(t=>t.name.startsWith(this.neck!.name+'.'))
      const desired=(animated?this.neck.quaternion:this.neckRest).clone().multiply(new T.Quaternion().setFromEuler(this.gaze))
      this.neckPose.slerp(desired,1-Math.exp(-dt*11))
      this.neck.quaternion.copy(this.neckPose)
    }
    if(this.headObj&&!this.reduced) {
      // Subtle expressive squash-and-stretch on the head synced to voice cadence (no glued-on mouth)
      const pulse=this.speechEnergy*0.032*Math.sin(this.speakPhase*1.5)
      this.headObj.scale.set(
        this.headRestScale.x*(1-pulse*0.45),
        this.headRestScale.y*(1+pulse),
        this.headRestScale.z*(1-pulse*0.35)
      )
    }
    if(this.arm?.parent && this.point) {
      const desired=this.arm.parent.worldToLocal(this.point.clone()).sub(this.arm.position).normalize()
      if(desired.lengthSq()>.01) {
        this.armPose.slerp(new T.Quaternion().setFromUnitVectors(localArm,desired).multiply(this.armRest),1-Math.exp(-dt*10))
        this.arm.quaternion.copy(this.armPose)
      }
    }
    if(this.classroom&&!this.reduced) {
      const pose=teachingArms(this.classroom,this.classroomSeconds,this.syllable)
      const mix=1-Math.exp(-dt*8.1)
      if(this.arm&&pose.right&&!this.point) {
        this.poseArm(this.arm,localArm,this.armRest,this.teachingRight,pose.right,pose.roll[0],mix)
      }
      if(this.otherArm) {
        this.poseArm(this.otherArm,localOtherArm,this.otherArmRest,this.teachingLeft,pose.left,pose.roll[1],mix)
      }
    }
  }
  private poseArm(arm:T.Object3D,restDirection:T.Vector3,rest:T.Quaternion,
    previous:T.Quaternion, target:number[], roll:number,mix:number) {
    this.aimAxis.fromArray(target).normalize()
    this.aimRotation.setFromUnitVectors(restDirection,this.aimAxis).multiply(rest)
    this.rollRotation.setFromAxisAngle(this.aimAxis,roll)
    this.aimRotation.premultiply(this.rollRotation)
    previous.slerp(this.aimRotation,mix)
    arm.quaternion.copy(previous)
  }
}
