import * as T from 'three'

export function heatColor(celsius:number) {
  const t=Math.max(0,Math.min(1,(celsius-420)/620))
  return new T.Color().setRGB(.29+t*.71,.015+t*t*.40,.008+t**3*.20)
}
export function heatGlow(celsius:number) {return 2.8*Math.max(0,(celsius-424)/616)**1.7}

export function emitter(mesh:T.Object3D|undefined,color:T.Color|number,intensity:number) {
  const m=mesh as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined
  if(!m?.isMesh||!m.material?.emissive) return
  if(!m.userData.emitter) {
    m.material=m.material.clone()
    m.userData.emitter=true
  }
  m.material.emissive.set(color)
  m.material.emissiveIntensity=intensity
}

export class Sound {
  muted=true
  private context:AudioContext|null=null
  private full:GainNode|null=null
  private pumps:{tone:OscillatorNode,gain:GainNode}[]=[]
  private walking=0
  toggle() {
    this.muted=!this.muted
    if(!this.muted&&!this.context) {
      try {this.setup()} catch {this.muted=true}
    }
    if(this.context&&this.full) {
      if(!this.muted) void this.context.resume()
      this.full.gain.setTargetAtTime(this.muted?0:.28,this.context.currentTime,.05)
    }
    return this.muted
  }
  private setup() {
    const context=this.context=new AudioContext()
    const full=this.full=context.createGain()
    full.gain.value=0;full.connect(context.destination)
    for(const [type,pitch,volume] of [['sine',41,.014],['triangle',57,0],['sine',118,0]] as const) {
      const tone=context.createOscillator(),gain=context.createGain()
      tone.type=type;tone.frequency.value=pitch
      gain.gain.value=volume;tone.connect(gain).connect(full);tone.start()
      this.pumps.push({tone,gain})
    }
  }
  click(shutter=false,step=false) {
    if(this.muted||!this.context||!this.full) return
    const ctx=this.context,tone=ctx.createOscillator(),gain=ctx.createGain()
    tone.type=step?'sine':'triangle';tone.frequency.setValueAtTime(step?105:shutter?440:240,ctx.currentTime)
    tone.frequency.exponentialRampToValueAtTime(step?43:58,ctx.currentTime+.09)
    gain.gain.setValueAtTime(step?.11:.16,ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.10)
    tone.connect(gain).connect(this.full);tone.start();tone.stop(ctx.currentTime+.11)
  }
  tick(dt:number,walking:boolean,pump:boolean,hot:boolean) {
    if(!this.context) return
    this.pumps[1].gain.gain.setTargetAtTime(pump?.065:0,this.context.currentTime,.1)
    this.pumps[2].gain.gain.setTargetAtTime(hot?.026:0,this.context.currentTime,.1)
    this.walking=walking?this.walking+dt:0
    if(this.walking>.47) {this.walking=0;this.click(false,true)}
  }
}

export function gasTrail(parent:T.Object3D,paths:T.Vector3[][]) {
  const count=12,geometry=new T.BufferGeometry()
  const buffer=new T.BufferAttribute(new Float32Array(count*paths.length*3),3)
  geometry.setAttribute('position',buffer)
  const cloud=new T.Points(geometry,new T.PointsMaterial({color:'#80e9c8',size:.018,transparent:true,opacity:.64,depthWrite:false}))
  cloud.frustumCulled=false
  parent.add(cloud)
  const p=new T.Vector3()
  return (time:number,flows:number[])=>{
    paths.forEach((path,i)=>{
      const flow=flows[i]
      for(let j=0;j<count;j++) {
        if(flow<.1) {buffer.setXYZ(i*count+j,0,-5,0);continue}
        const t=((j/count+time*(.3+Math.min(flow,50)*.016))%1)*(path.length-1)
        const index=Math.floor(t)
        p.lerpVectors(path[index],path[index+1],t-index)
        buffer.setXYZ(i*count+j,p.x,p.y,p.z)
      }
    })
    buffer.needsUpdate=true
  }
}
