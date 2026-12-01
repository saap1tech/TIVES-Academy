import * as Three from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Fahim} from '../lab/fahim'

type BoardPoint = {x:number,y:number}
type Cue = {key:string, action:string, mark?:number, target?:BoardPoint|null, speaking?:boolean}
const LOOK_AT_STUDENTS = new Three.Vector3(0,.87,6)
const HEIGHT = 3.28
const NEUTRAL = .90
const BOARD_ACTIONS = new Set(['approach','write','point','observe'])

export async function createTeacher(host:HTMLElement, url:string) {
  const asset=await new GLTFLoader().loadAsync(url)
  if(!host.isConnected)return null
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const character=new Fahim(asset,reduced.matches)
  const renderer=new Three.WebGLRenderer({alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
  renderer.outputColorSpace=Three.SRGBColorSpace
  renderer.toneMapping=Three.ACESFilmicToneMapping
  const stage=new Three.Scene()
  const camera=new Three.OrthographicCamera(-2,2,HEIGHT/2,-HEIGHT/2,.1,20)
  camera.position.z=8
  const keyLight=new Three.DirectionalLight(0xfff6ea,3.15)
  keyLight.position.set(-2,4,4)
  const shadow=new Three.Mesh(new Three.CircleGeometry(.39,36),
    new Three.MeshBasicMaterial({color:0x657c87,transparent:true,opacity:.13,depthWrite:false}))
  shadow.scale.y=.13
  stage.add(shadow,character.root,keyLight,new Three.HemisphereLight(0xf4f9ff,0x8597a6,2.25))
  host.append(renderer.domElement)
  renderer.domElement.setAttribute('aria-hidden','true')
  host.dataset.ready='true'
  let aspect=1
  const resize=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    aspect=w/h
    const half=HEIGHT*aspect/2
    camera.left=-half; camera.right=half; camera.updateProjectionMatrix()
    renderer.setSize(w,h,false)
  })
  resize.observe(host)
  const onBoard=new Three.Vector3()
  let cue:Cue={key:'ready',action:'listen'}
  let current='', queued='', pose='listen', last=performance.now(), beat=0, level:number|null=null, envelope=0
  let position=NEUTRAL, target=NEUTRAL, turn=0, velocity=0, active=true, paused=false, wasMoving=false
  const animation:Record<string,string>={
    welcome:'Wave', write:'Write', point:'Point', explain:'Explain', compare:'Compare',
    invite:'Invite', think:'Think', listen:'Watch', observe:'Watch', correct:'Nod', retry:'Watch',
  }

  function draw(now:number) {
    if(!active||!host.isConnected) {
      active=false
      resize.disconnect()
      renderer.dispose()
      renderer.domElement.remove()
      return
    }
    requestAnimationFrame(draw)
    const dt=Math.min(.045,(now-last)/1000)
    last=now
    const calm=reduced.matches
    character.reduced=calm
    const rtl=Boolean(host.closest('[dir="rtl"]'))
    if(cue.key!==current) {
      current=cue.key
      pose=cue.action
      queued=animation[pose]??''
      target=cue.mark??(rtl?1-NEUTRAL:NEUTRAL)
      if(calm||paused)target=position
    }
    const difference=target-position
    const maxSpeed=.32
    velocity+=(Three.MathUtils.clamp(difference*3.8,-maxSpeed,maxSpeed)-velocity)*(1-Math.exp(-dt*12))
    if(paused||calm)velocity=0
    position+=velocity*dt
    const moving=Math.abs(velocity)>.021&&!calm
    if(moving&&!wasMoving)character.releaseGesture()
    wasMoving=moving
    const width=HEIGHT*aspect
    character.root.position.set((position-.5)*width,-HEIGHT*.43,.1)
    shadow.position.set(character.root.position.x,character.root.position.y+.016,-.6)
    const engaging=BOARD_ACTIONS.has(pose)&&cue.target
    const boardSide=engaging?Math.sign(cue.target!.x-position):(rtl?1:-1)
    const indicating=Boolean(engaging&&(pose==='write'||pose==='point'))
    const facing=indicating?boardSide*1.12:moving?Math.sign(velocity)*.97:engaging?boardSide*.95:0
    turn+=(facing-turn)*(1-Math.exp(-dt*7.5))
    character.root.rotation.y=turn
    if(queued&&!moving) {
      character.play(queued,pose==='write'?1.25:pose==='explain'||pose==='compare'?2.45:1.25)
      queued=''
    }
    if(engaging)onBoard.set((cue.target!.x-.5)*width,(.5-cue.target!.y)*HEIGHT,-.16)
    const raised=indicating&&!calm
    character.showMarker(raised&&pose==='write')
    character.pointing(raised?onBoard:null)
    character.classroomPose(moving&&!raised?'walk':pose)
    const accent=level===null?now-beat>820:level>.035&&level>envelope*1.25&&now-beat>260
    if(cue.speaking&&accent){
      beat=now
      character.beat()
    }
    envelope+=((level??0)-envelope)*(1-Math.exp(-dt*4))
    character.update(dt,engaging?onBoard:LOOK_AT_STUDENTS,moving,pose==='listen'||pose==='retry')
    renderer.render(stage,camera)
  }
  requestAnimationFrame(draw)
  return {
    cue(next:Cue){cue=next;paused=false},
    pause(){paused=true;cue={key:'pause',action:'listen'}},
    level(next:number|null){level=next},
    stop(){active=false},
  }
}
