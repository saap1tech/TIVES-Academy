import * as T from 'three'
import {sampleCoverage} from '../deposition'
import {randomSource} from './noise'
import {box} from './rigs'
import type {Sample} from './sample'

const foilShape=new T.BoxGeometry(.082,.006,.057)
const vialShape=new T.CylinderGeometry(.034,.036,.14,16)
const diskShape=new T.CylinderGeometry(.078,.078,.018,24)
const textures=new Map<string,T.CanvasTexture>()

function foilTexture(s:Sample) {
  const oxidized=s.history.airLeak||Math.max(25,s.history.ventTempC??25)>200
  const coverage=s.coverage??sampleCoverage(s.history)
  const key=[Math.round(coverage*10),oxidized,s.history.burned,s.history.fingerprints??0].join('/')
  const existing=textures.get(key)
  if(existing) return existing
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=96
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle=oxidized?'#69432d':'#c98858';ctx.fillRect(0,0,128,96)
  const rng=randomSource(911)
  for(let i=0;i<240;i++) {
    const x=rng()*128,y=rng()*96,r=1+rng()*5
    ctx.fillStyle=i/240<coverage?oxidized?'#503a32':'#796e66':oxidized?'#8a5c43':'#ddab76'
    ctx.globalAlpha=.3+rng()*.36
    ctx.beginPath();ctx.ellipse(x,y,r,r*.5,rng()*3,0,Math.PI*2);ctx.fill()
  }
  if(s.history.fingerprints) {
    ctx.strokeStyle='#564136';ctx.globalAlpha=.35;ctx.lineWidth=2
    for(let i=0;i<6;i++) {
      ctx.beginPath();ctx.ellipse(53,46,8+i*3,5+i*2,.5,.7,Math.PI*1.8);ctx.stroke()
    }
  }
  if(s.history.burned) {
    ctx.globalAlpha=.9;ctx.fillStyle='#352b22';ctx.beginPath();ctx.arc(62,48,9,0,Math.PI*2);ctx.fill()
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  textures.set(key,texture)
  return texture
}

export function sampleMesh(s:Sample,stock=false) {
  const foil=['copper','graphene-on-Cu','reference-graphene'].includes(s.kind)
  const geom=foil?foilShape:s.kind==='zno'&&!s.pressed?vialShape:diskShape
  const color=foil?'#ffdbb7':s.kind==='battery'?'#388e86':s.label==='White reference'?'#fffdf7':'#b8c1ae'
  const sample=new T.Mesh(geom,new T.MeshStandardMaterial({color,metalness:foil?.52:.25,roughness:.47,map:foil?foilTexture(s):null}))
  if(stock&&foil) sample.scale.setScalar(1.55)
  if(s.kind==='zno'&&!s.pressed) {
    const cap=new T.Mesh(new T.CylinderGeometry(.034,.035,.026,16),new T.MeshStandardMaterial({color:'#21666d'}))
    cap.position.y=.081;sample.add(cap)
  }
  if(s.kind==='battery') {sample.scale.set(.82,7,.57);sample.rotation.z=Math.PI/2}
  if(stock) sample.userData.stock=true
  return sample
}

export class Hands {
  private items:Sample[]=[]
  private grip=new T.Group()
  private mesh:T.Mesh|null=null
  private pouch=new T.Group()
  private ghost:T.Mesh|null=null
  private tweezers=new T.Group()
  private bounce=0
  constructor(camera:T.Camera,texture:T.Texture) {
    this.grip.position.set(.34,-.29,-.90)
    this.grip.rotation.set(.55,0,-.22)
    camera.add(this.grip)
    const shadow=new T.Mesh(new T.PlaneGeometry(.14,.08),new T.MeshBasicMaterial({map:texture,transparent:true,opacity:.24,depthWrite:false}))
    shadow.rotation.x=-Math.PI/2;shadow.position.set(0,-.022,0)
    this.grip.add(shadow,this.tweezers,this.pouch)
    const steel=new T.MeshStandardMaterial({color:'#a7babd',metalness:.8,roughness:.24})
    const plastic=new T.MeshStandardMaterial({color:'#315f61',metalness:.2,roughness:.48})
    for(const y of [-.011,.011]) {
      const arm=box(this.tweezers,'Tweezer jaw',[.105,y,0],[.14,.008,.012],steel)
      arm.rotation.z=y*8
    }
    box(this.tweezers,'Tweezer grip',[.20,0,0],[.075,.032,.024],plastic)
    box(this.pouch,'Sample box',[.15,-.047,.018],[.105,.031,.080],plastic)
    box(this.pouch,'Sample box clasp',[.15,-.040,.062],[.028,.014,.010],steel)
    this.grip.visible=false
  }
  get sample() {return this.items[0]??null}
  get count() {return this.items.length}
  get full() {return this.items.length>=2}
  get heldMesh() {return this.mesh}
  private refresh() {
    if(this.mesh) {this.mesh.removeFromParent();this.mesh.material.dispose()}
    const sample=this.sample
    this.mesh=sample?sampleMesh(sample):null
    if(this.mesh) this.grip.add(this.mesh)
    this.grip.visible=!!sample
    this.pouch.visible=this.items.length>1
    this.tweezers.visible=!!sample&&['copper','graphene-on-Cu','reference-graphene'].includes(sample.kind)
  }
  take(sample:Sample) {
    if(this.full||this.items.some(s=>s.id===sample.id)) return false
    this.items.unshift(sample)
    this.refresh()
    return true
  }
  cycle() {
    if(this.items.length<2) return
    this.items.reverse()
    this.refresh()
  }
  select(id:string) {
    const index=this.items.findIndex(s=>s.id===id)
    if(index<0) return false
    if(index) this.cycle()
    return true
  }
  give(place:(s:Sample)=>boolean) {
    if(!this.sample) return false
    if(!place(this.sample)) {this.bounce=.18;return false}
    this.items.shift()
    this.refresh()
    return true
  }
  preview(scene:T.Scene,point:T.Vector3|null,valid:boolean) {
    if(!point||!this.sample) {
      if(this.ghost) {
        this.ghost.removeFromParent()
        this.ghost.material.dispose()
        this.ghost=null
      }
      this.grip.visible=!!this.sample
      return
    }
    if(!this.ghost) {
      this.ghost=sampleMesh(this.sample)
      this.ghost.material.dispose()
      this.ghost.material=new T.MeshStandardMaterial({transparent:true,opacity:.52,depthWrite:false,emissiveIntensity:.27})
      scene.add(this.ghost)
    }
    this.ghost.position.copy(point)
    this.ghost.material.color.set(valid?'#77f1c5':'#f36770')
    this.ghost.material.emissive.copy(this.ghost.material.color)
    this.grip.visible=false
  }
  tick(dt:number) {
    this.bounce=Math.max(0,this.bounce-dt)
    this.grip.position.z=-.90-.09*Math.sin(this.bounce/.18*Math.PI)
  }
}
