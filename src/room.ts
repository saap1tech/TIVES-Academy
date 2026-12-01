import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {Interactions,setPart,type Hotspot} from './lab/interact'
import {Hands,sampleMesh} from './lab/hands'
import {Fahim} from './lab/fahim'
import {emitter,gasTrail,heatColor,heatGlow,Sound} from './lab/fx'
import {instrumentScreen,mountScreen,textScreen} from './lab/screens'
import {addMonitor,anchor,box as partBox,buildRig,controlPart,controlPlate,cylinder as partCylinder} from './lab/rigs'
import {CVD} from './lab/instruments/cvd'
import {Raman} from './lab/instruments/raman'
import {XRD} from './lab/instruments/xrd'
import {SEM} from './lab/instruments/sem'
import {ALD} from './lab/instruments/ald'
import {Wind} from './lab/instruments/wind'
import {selectGuideSpot} from './lab/motion'
import type {LogEntry,Pose} from './lab/log'
import type {Instrument,Run} from './lab/instruments/types'
import {loadFoilRack,powders,saveFoilRack,saveSample,specimen,type Sample} from './lab/sample'
const locations=[
 ['cvd',-4.35,3.4,'cvd_system'],['ald',-4.35,-.3,'ald_reactor'],['raman',-4.35,-4,'microscope'],['sem',-4.35,-7.7,'sem'],['xrd',0,-10.45,'xrd'],
 ['uvvis',4.35,-7.7,'uvvis'],['ftir',4.35,-4,'ftir'],['solar',4.35,-.3,'solar'],['wind',4.35,3.4,'wind'],['battery',2,9.9,'battery'],['thermal',-2,9.9,'thermal']
]
export function createRoom(host,{onUse,onFailure,onChat,onProtocols,names,instruments,reduced}){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(1.65,devicePixelRatio));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.91;host.append(renderer.domElement);renderer.domElement.setAttribute('aria-label','Interactive 3D lab')
 const scene=new T.Scene();scene.background=new T.Color(0x8099aa);scene.fog=new T.FogExp2(0x8099aa,.022)
 const camera=new T.PerspectiveCamera(62,1,.04,70);camera.rotation.order='YXZ';camera.position.set(.3,1.73,6.2);scene.add(camera)
 const pm=new T.PMREMGenerator(renderer),environment=new RoomEnvironment(),env=pm.fromScene(environment,.04);scene.environment=env.texture;scene.environmentIntensity=.55
 scene.add(new T.HemisphereLight(0xe5f7ff,0x47505e,1.15));const sun=new T.DirectionalLight(0xffefdc,1.7);sun.position.set(2,7,-3);scene.add(sun)
 const palette=new Map(),cubeG=new T.BoxGeometry(1,1,1)
 function mat(color,metal=.08,rough=.46){const key=[color,metal,rough].join();if(!palette.has(key))palette.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:rough}));return palette.get(key)}
 function box(parent,x,y,z,w,h,d,m){const o=new T.Mesh(cubeG,m);o.position.set(x,y,z);o.scale.set(w,h,d);parent.add(o);return o}
 const porcelain=mat('#abb9ba'),floor=mat('#52696d',.29,.43),edge=mat('#344949',.5),metal=mat('#93a7a7',.7),dark=mat('#273a40'),glass=new T.MeshPhysicalMaterial({color:'#90d6dd',transparent:true,opacity:.22,metalness:.18,roughness:.13,depthWrite:false})
 const strip=new T.MeshBasicMaterial({color:'#e6fff9'}),teal=mat('#55ad9a'),copper=mat('#bf855f',.55),blue=mat('#244f7d',.4)
 box(scene,0,-.12,0,12,.22,24,floor);box(scene,0,4.25,0,12,.22,24,mat('#c9d3d3'));box(scene,0,2.05,-11.9,12,4.1,.22,porcelain);box(scene,0,2.05,11.9,12,4.1,.22,porcelain)
 for(const side of [-1,1]){box(scene,side*5.95,.59,0,.14,1.18,24,porcelain);box(scene,side*5.95,3.77,0,.14,.9,24,porcelain)
 for(let z=-11;z<=11;z+=2){box(scene,side*5.95,2.22,z,.10,2.2,.065,metal);box(scene,side*5.96,2.22,z+.95,.05,2.2,1.83,glass)}
 for(const y of [1.12,2.55,3.3])box(scene,side*5.9,y,0,.16,.06,24,metal)
 box(scene,side*2.4,.008,0,.035,.009,20.4,teal)}
 for(let z=-10;z<=10;z+=2.4){box(scene,0,4.08,z,9.8,.07,.1,strip);box(scene,0,-.002,z,12,.008,.018,mat('#627a7a'))}
 for(let x=-4;x<=4;x+=2)box(scene,x,-.002,0,.017,.008,24,mat('#627a7a'))
 // Finned exterior elevations behind the glass give depth and daylight.
 for(const side of [-1,1])for(let k=0;k<14;k++){const h=3+Math.sin(k*7)*1.1;box(scene,side*(8+k%3),h*.42,k*2-13,1.5,h,1.4,mat('#97b1ba'))}
 const loader=new GLTFLoader(),cache=new Map()
 function asset(n){if(!cache.has(n))cache.set(n,loader.loadAsync('/assets/'+n+'.glb'));return cache.get(n)}
 function load(n){return asset(n).then(x=>x.scene)}
 function fit(obj,maxW,maxH,maxD){const bounds=new T.Box3().setFromObject(obj),d=bounds.getSize(new T.Vector3()),c=bounds.getCenter(new T.Vector3()),k=Math.min(maxW/d.x,maxH/d.y,maxD/d.z);const wrap=new T.Group();obj.scale.multiplyScalar(k);obj.position.set(-c.x*k,-bounds.min.y*k,-c.z*k);wrap.add(obj);return wrap}
 function cylinder(g,x,y,z,r,h,m){const o=new T.Mesh(new T.CylinderGeometry(r,r,h,32),m);o.position.set(x,y,z);g.add(o);return o}
 function placard(title){const c=document.createElement('canvas');c.width=700;c.height=96;let g=c.getContext('2d');g.fillStyle='#173c42';g.fillRect(0,0,700,96);g.fillStyle='#e1f6ed';g.font='42px sans-serif';g.fillText(title,20,63);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.Mesh(new T.PlaneGeometry(1.8,.25),new T.MeshBasicMaterial({map:tex}))}
 const soft=document.createElement('canvas');soft.width=soft.height=128
 const ctx=soft.getContext('2d'),grad=ctx.createRadialGradient(64,64,5,64,64,64);grad.addColorStop(0,'rgba(10,20,29,.64)');grad.addColorStop(.62,'rgba(10,21,28,.43)');grad.addColorStop(1,'rgba(10,20,28,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const shade=new T.MeshBasicMaterial({map:new T.CanvasTexture(soft),transparent:true,depthWrite:false})
 function contact(g,x,y,z,w,d){const o=new T.Mesh(new T.PlaneGeometry(w,d),shade);o.position.set(x,y,z);o.rotation.x=-Math.PI/2;g.add(o)}
 for(const side of [-1,1])for(let z=-9;z<10;z+=3.5){
   box(scene,side*5.55,3.47,z,.6,.09,3,edge);box(scene,side*5.52,3.40,z,.54,.025,2.85,strip)
   box(scene,side*5.84,1.05,z,.22,.18,3.2,edge)
 }
 const can=renderer.domElement
 const hands=new Hands(camera,shade.map!)
 const sound=new Sound()
 const worldRay=new T.Raycaster()
 const interact=new Interactions(can,camera,scene,(spot,cue)=>sound.click(cue==='tick'||spot.id==='shutter',cue==='stop'))
 type Bench={
   id:string,zone:T.Group,instrument:Instrument,spots:Hotspot[],approach:T.Vector3,look:T.Vector3,
   model:T.Object3D|null,inputs:{node:T.Object3D,control:Instrument['controls'][number]}[],
   displays:(()=>void)[], socket?:T.Object3D,sampleMesh?:T.Mesh,sampleKey?:string,
   sign?:T.Mesh, licenceSign?:T.Mesh, prep?:T.Object3D,prepMesh?:T.Mesh,prepKey?:string,trail?:(time:number,flows:number[])=>void
 }
 const zones:Bench[]=[]
 const obstacles:T.Box3[]=[]
 const roomBounds={minX:-5.65,maxX:5.65,minZ:-11.62,maxZ:11.62}
 let status='home', selected:Bench|null=null,near:Bench|null=null,lastBench:Bench|null=null
 let guide:Fahim|null=null,guideReady=false,guideGreeted=false,guidePoint='',guideVoice='IDLE',pointUntil=0
 let time=0, yaw=.49,pitch=-.03,lookYaw=0,lookPitch=0,lean=1.10,strafe=0
 let focusTarget:T.Object3D|null=null,transition=0, pointerLock=false, sceneAwake=true
 let macro=false,panY=0,strafeSpeed=0,guideTarget:T.Vector3|null=null,guideSpeed=0
 let tier=1,labels=true,replayEntry:LogEntry|null=null,poseBeforeReplay:Pose|null=null,replayRun:Run|undefined
 let unknown:Sample|null=null
 let unknownMesh:T.Mesh|null=null,unknownSign:T.Mesh|null=null
 let travelPlan:{route:T.Vector3[],bench:Bench,enter:boolean}|null=null
 const keys=new Set<string>()
 let stick=[0,0]

 function board(parent:T.Object3D,text:string,point:number[],w=1.8) {
   const label=placard(text)
   label.position.fromArray(point);label.scale.setScalar(w/1.8);parent.add(label)
   return label
 }
 const placedItems=new Map<string,{sample:Sample,mesh:T.Mesh,spot:Hotspot}>()
 const stockSlots=new Map<string,boolean>()
 const foilRack=loadFoilRack()
 const protectedFoil=(b:Bench|null,s:Sample)=>{
   if(b?.instrument instanceof CVD&&s.kind==='copper') b.instrument.markFoil(s)
 }
 function grab(b:Bench|null,s:Sample,where:string) {
   if(hands.full) {onFailure('Sample box is full');return false}
   protectedFoil(b,s)
   if(!hands.take(s)) return false
   const instrument=(b??selected??lastBench)?.instrument
   instrument?.record('pick',where,s.id)
   instrument?.record('event','picked:'+s.kind,s.id)
   return true
 }
 function lay(b:Bench|null,sample:Sample,world:T.Vector3,where:string) {
   if(where==='floor'&&['copper','graphene-on-Cu'].includes(sample.kind)) sample.history.fingerprints=Math.max(2,sample.history.fingerprints??0)
   const mesh=sampleMesh(sample),parent=b?.zone??scene
   mesh.position.copy(parent.worldToLocal(world.clone()))
   parent.add(mesh)
   const spot=interact.register('loose',sample.label,mesh,{radius:.067,available:()=>placedItems.has(sample.id),
     action:()=>{if(grab(b,sample,where)) {
       mesh.removeFromParent()
       mesh.material.dispose()
       placedItems.delete(sample.id)
     }}})
   placedItems.set(sample.id,{sample,mesh,spot})
   ;(b??selected??lastBench)?.instrument.record('put',where,sample.id)
   return true
 }
 function stock(b:Bench,get:()=>Sample,where:number[],width=.22) {
   const initial=get()
   const mesh=sampleMesh(initial,true)
   mesh.position.fromArray(where);b.zone.add(mesh)
   board(b.zone,initial.label,[where[0],where[1]-.08,where[2]+.072],width)
   b.spots.push(interact.register('stock',initial.label,mesh,{radius:.074,action:()=>grab(b,get(),'rack')}))
 }
 function rack(b:Bench) {
   partBox(b.zone,'Foil inventory rack',[-.94,1.028,-.27],[.71,.062,.25],dark)
   foilRack.forEach((_,index)=>{
     const x=-1.215+index*.18
     const base=anchor(b.zone,'Foil_Rack_'+(index+1),[x,1.081,-.22])
     let foil:T.Mesh|null=null,sign:T.Mesh|null=null
     const refresh=()=>{
       foil?.removeFromParent();foil?.material.dispose()
       sign?.removeFromParent();sign?.material.map?.dispose();sign?.material.dispose();sign?.geometry.dispose()
       const sample=foilRack[index]
       foil=sample?sampleMesh(sample):null
       if(foil) base.add(foil)
       const label=sample?`Foil ${sample.id.slice(0,4)}`:`Slot ${index+1}`
       sign=board(b.zone,label,[x,1.026,-.127],.164)
       spot.label=label
     }
     const spot=interact.register('rack','Foil rack',base,{radius:.067,action:()=>{
       const current=foilRack[index]
       if(current) {
         if(!grab(b,current,'rack')) return
         foilRack[index]=null
       } else if(!hands.give(sample=>{
         if(sample.kind!=='graphene-on-Cu') return false
         foilRack[index]=sample
         saveSample(sample)
         b.instrument.record('put','rack',sample.id)
         return true
       })) {onFailure('Use grown foil');return}
       saveFoilRack(foilRack)
       refresh()
     }})
     b.spots.push(spot)
     refresh()
   })
 }
 async function prop(name:string,b:Bench,point:number[]) {
   try {
     const model=(await load(name)).clone(true)
     model.position.fromArray(point)
     b.zone.add(model)
     return model
   } catch {return null}
 }
 async function supplies(b:Bench) {
   const {id,zone}=b
   if(id==='cvd') {
     partBox(zone,'Copper tray',[-.90,1.013,.39],[.44,.035,.27],metal)
     stock(b,()=>specimen('copper','Copper foil'),[-.95,1.048,.39],.42)
     const ppe=await prop('ppe_hook',b,[-1.16,1.46,.29])
     if(ppe) anchor(ppe,'PPE_Hook',[.09,.16,.102])
     const [cylinders]=await Promise.all([
       prop('gas_cylinders',b,[-.98,.012,-.85]),
       prop('tweezers',b,[-1.04,1.038,.525])
     ])
     if(cylinders) {
       cylinders.scale.setScalar(1.5)
       partBox(cylinders,'Cylinder restraint',[.30,.57,.100],[.78,.026,.023],metal)
       for(let j=0;j<14;j++) {
         const link=new T.Mesh(new T.TorusGeometry(.025,.004,7,13),metal)
         link.position.set(-.027+j*.050,.58,.126);link.rotation.y=j%2?0:Math.PI/2
         cylinders.add(link)
       }
     }
   }
   if(id==='raman') {
     partBox(zone,'Reference foil tray',[-1.00,1.025,.33],[.36,.042,.20],metal)
     stock(b,()=>specimen('reference-graphene','Reference graphene',{history:{growthC:1000,time_min:22,ch4_sccm:8,h2_sccm:40,annealed:true}}),[-1.01,1.057,.33],.46)
     rack(b)
   }
   if(id==='xrd') {
     const cabinet=await prop('sample_cabinet',b,[-.88,1.99,-.075])
     if(!cabinet) partBox(zone,'Vial shelf',[-.88,1.99,-.005],[.93,.035,.33],metal)
     powders.forEach((v,i)=>stock(b,()=>specimen('zno',v.label,{size:v.size,strain:v.strain,height:.48}),[-1.20+i*.212,2.085,.06],.212))
     await prop('powder_prep',b,[-.96,1.002,.35])
     b.prep=anchor(zone,'Prep_Tray',[-.96,1.088,.37])
     b.spots.push(interact.register('prep','Powder holder',b.prep,{radius:.076,action:()=>{
       const i=b.instrument as XRD
       if(i.prep) {
         if(hands.full) {onFailure('Sample box is full');return}
         const ready=i.takePrep()
         if(ready) grab(b,ready,'prep')
         else onFailure('Press powder first')
       } else {
         if(!hands.give(s=>i.prepare(s))) onFailure('Use a ZnO vial')
         else i.record('put','prep',i.prep?.id??null)
       }
     }}))
   }
   if(id==='sem') stock(b,()=>specimen('sem','Nanoparticle disk',{size:45}),[-.98,1.04,.49],.42)
   if(id==='ald') stock(b,()=>specimen('ald','Silicon substrate'),[-.98,1.04,.49],.42)
   if(id==='ftir') {
     stock(b,()=>specimen('ftir','Dry ZnO',{size:12,strain:14}),[-.98,1.04,.36],.29)
     stock(b,()=>specimen('ftir','Hydrated ZnO',{size:90,strain:14}),[-.98,1.04,.56],.36)
   }
   if(id==='uvvis') {
     stock(b,()=>specimen('uvvis','White reference'),[-1.04,1.04,.33],.36)
     stock(b,()=>specimen('uvvis','ZnO powder',{size:3.28,strain:32}),[-.94,1.04,.54],.36)
     stock(b,()=>specimen('uvvis','Reduced ZnO',{size:3.05,strain:43}),[-.70,1.04,.54],.36)
   }
   if(id==='battery') stock(b,()=>specimen('battery','LFP test cell'),[-1.14,1.085,.47],.39)
 }
 function mount(b:Bench,model:T.Object3D) {
   const {id,zone,instrument:i}=b
   b.model=model;model.position.y=1;zone.add(model)
   zone.updateMatrixWorld(true)
   const node=(name:string)=>model.getObjectByName(name)??zone.getObjectByName(name)
   const by=(name:string)=>node(name)?.getWorldPosition(new T.Vector3())
   function beside(name:string,target:string,offset:number[],kind='drag-rotary') {
     const p=by(target)
     if(p) controlPart(zone,name,kind,zone.worldToLocal(p).add(new T.Vector3().fromArray(offset)).toArray())
   }
   function follow(target:string,mover:string) {
     const a=node(target),m=node(mover)
     if(a&&m&&a.parent!==m) m.attach(a)
   }
   if(i instanceof CVD) {
     const boat=node('Boat_Carrier')!
     boat.position.x+=.63
     partBox(boat,'Ceramic boat',[.04,.006,.004],[.27,.022,.05],porcelain)
     partBox(boat,'Boat extension',[.10,-.013,.035],[.48,.019,.02],metal)
     partBox(boat,'Boat handle',[.31,-.01,.035],[.026,.04,.086],teal)
     anchor(boat,'Boat_Handle',[.31,-.017,.071])
     const lid=node('Furnace_Lid')!
     for(const name of ['Furnace_Lid_Shell','Furnace_Lid_Insul']) {
       const solid=node(name)
       if(solid) solid.visible=false
     }
     for(const x of [-.18,.18]) partBox(lid,'Viewport side',[x,.06,.16],[.12,.12,.32],porcelain)
     partBox(lid,'Lid rear',[0,.06,.052],[.25,.12,.104],porcelain)
     partBox(lid,'Lid lintel',[0,.105,.301],[.25,.035,.04],porcelain)
     partBox(lid,'Lid sill',[0,.014,.301],[.25,.027,.04],porcelain)
     partBox(lid,'Quartz viewport',[0,.059,.318],[.246,.066,.008],glass)
     partBox(lid,'Quartz roof',[0,.12,.2],[.246,.006,.19],glass)
     const clampPart=node('End_Cap_Clamp')!
     anchor(clampPart,'Clamp_Target',[0,.035,-.038])
     follow('Cap_Target','End_Cap')
     follow('Lid_Target','Furnace_Lid')
     for(const gas of ['H2','Ar','CH4']) beside('MFC_'+gas+'_Knob','MFC_'+gas+'_Display',[0,-.047,.011])
     beside('Controller_Knob','Controller_Display',[.133,-.011,.014])
     const read=(name:string,lines:()=>string[],w=256,h=100)=>{
       const o=node(name)
       if(!o?.isMesh) return
       const d=mountScreen(o,w,h)
       if(d) b.displays.push(()=>{textScreen(d.canvas,lines());d.texture.needsUpdate=true})
     }
     const saved=()=>replayEntry?.station===id?replayEntry.snapshot:null
     read('Controller_Display',()=>[`PV  ${Number(saved()?.state.temperature??i.temperature).toFixed(0)} °C`,
       `SP  ${saved()?.values.setpoint??i.values.setpoint} °C`],300,115)
     for(const gas of ['H2','Ar','CH4']) read('MFC_'+gas+'_Display',()=>[gas,`${Number(saved()?.state['flow'+gas]??i.flow(gas)).toFixed(0)} sccm`])
     const gauge=node('Gauge_Needle')
     if(gauge) {
       const gd=partBox(zone,'Pressure Display',zone.worldToLocal(gauge.getWorldPosition(new T.Vector3())).add(new T.Vector3(0,.082,.028)).toArray(),[.13,.035,.018],dark)
       const d=mountScreen(gd,252,65)
       if(d)b.displays.push(()=>{
         const pressure=Number(saved()?.state.pressure??i.pressure)
         textScreen(d.canvas,[`${pressure.toFixed(pressure<10?2:1)} kPa`]);d.texture.needsUpdate=true
       })
     }
     const paths=['Ar','H2','CH4'].map(gas=>{
       const m=zone.worldToLocal(by('Valve_'+gas)!)
       const h=zone.worldToLocal(by('Quartz_Tube')!)
       return [m.clone().add(new T.Vector3(0,-.02,.018)),m.clone().add(new T.Vector3(0,-.08,.018)),new T.Vector3(h.x-.36,m.y-.08,h.z+.023),h.clone().add(new T.Vector3(.44,0,.024))]
     })
     b.trail=gasTrail(zone,paths)
   }
   if(i instanceof XRD) {
     const p=node('Panel')
     if(p) {
       const screen=addMonitor(zone,[0,1.43,.36],.52,.25)
       screen.name='Screen'
     }
     partBox(zone,'Scan panel',[.015,1.17,.48],[.62,.18,.051],dark)
     partBox(zone,'Generator panel',[.53,1.17,.48],[.45,.18,.051],dark)
     board(zone,'SCAN  ·  2θ',[-.03,1.292,.518],.36)
     board(zone,'GENERATOR  ·  kV / mA',[.54,1.292,.518],.48)
     i.controls.find(c=>c.key==='left')!.target='Door_L_Grip'
     i.controls.find(c=>c.key==='right')!.target='Door_R_Grip'
   }
   if(i.id==='ald'||i.id==='uvvis') follow('Lid_Target','Lid')
   if(i.id==='ftir') follow('Arm_Target','ATR_Arm')
   if(i.id==='sem') follow('Door_Target','Door')

   for(const c of i.controls) if(!node(c.node)&&c.position) controlPart(zone,c.node,c.kind,c.position)
   zone.updateMatrixWorld(true)
   const short:Record<string,string>={kv:'kV',ma:'mA',from:'START',to:'END',step:'STEP',dwell:'DWELL',zero:'TRIM',
     focus:'FOCUS',power:'POWER',scans:'SCANS',setpoint:'SETPOINT',minutes:'TIMER',irradiance:'LAMP',
     H2:'H₂ MFC',Ar:'Ar MFC',CH4:'CH₄ MFC',cylinderH2:'H₂ REG',cylinderAr:'Ar REG',cylinderCH4:'CH₄ REG'}
   for(const c of i.controls) {
     const part=node(c.node)
     if(!part||c.kind!=='drag-rotary'||c.unit===undefined) continue
     const point=zone.worldToLocal(part.getWorldPosition(new T.Vector3()))
     controlPlate(zone,point,short[c.key]??c.label.toUpperCase(),c.min,c.max)
     const lcd=partBox(zone,'LCD '+c.label,[point.x,point.y+.064,point.z+.009],[.106,.033,.014],dark)
     const d=mountScreen(lcd,192,54)
     if(d) {
       let last=''
       b.displays.push(()=>{
         const values=replayEntry?.station===i.id?replayEntry.snapshot.values:i.values
         const value=`${Number(values[c.key].toFixed(3))} ${c.unit??''}`.trim()
         if(last===value) return
         last=value
         textScreen(d.canvas,[value]);d.texture.needsUpdate=true
       })
     }
   }
   const start=interact.spots.length
   interact.controls(zone,i)
   b.spots.push(...interact.spots.slice(start))
   for(const c of i.controls) {
     const part=node(c.node)
     if(part&&(c.motion!==undefined||c.kind==='drag-linear')) b.inputs.push({node:part,control:c})
   }

   const socketName:Record<string,string>={cvd:'Boat_Slot',raman:'Sample_Stage',xrd:'Sample_Stage',ald:'Chuck_Plate',sem:'Stage_Disk',ftir:'Crystal',uvvis:'Port',battery:'Cell_Socket'}
   const target=node(socketName[id])
   if(target) {
     const vessel=target.parent??zone
     const pt=target.getWorldPosition(new T.Vector3())
     pt.y+=id==='raman'?.028:.017
     b.socket=anchor(vessel,'Sample_Socket',vessel.worldToLocal(pt).toArray())
     const handle=anchor(b.socket,'Sample_Target',[0,0,.016])
     const r=.071/Math.max(.01,Math.abs(handle.getWorldScale(new T.Vector3()).x))
     b.spots.push(interact.register('sample','Sample socket',b.socket,{anchor:handle,radius:r,action:()=>{
       if(i.sample) {
         if(hands.full) {onFailure('Sample box is full');return}
         const sample=i.take()
         if(sample) grab(b,sample,'socket')
         else onFailure('Open instrument first')
       } else {
         if(!hands.give(s=>i.place(s))) onFailure('Sample cannot go here')
         else i.record('put','socket',i.sample?.id??null)
       }
     }}))
   }
   let display=node('Screen')||node('Display')
   if(!display && i.id==='cvd') display=addMonitor(zone,[.56,1.70,-.23],.62,.35)
   if((i.id==='ftir'||i.id==='uvvis')&&display) {
     const main=mountScreen(display,320,96)
     if(main)b.displays.push(()=>{textScreen(main.canvas,i.readout());main.texture.needsUpdate=true})
     display=addMonitor(zone,[.72,1.74,-.27],.66,.40)
   }
   if(display?.isMesh) {
     const d=mountScreen(display,i instanceof SEM?500:480,i instanceof SEM?320:274)
     if(d) {
       b.displays.push(()=>{
         const replay=replayEntry?.station===i.id?{snapshot:replayEntry.snapshot,run:replayRun}:undefined
         instrumentScreen(d.canvas,i,replay);d.texture.needsUpdate=true
       })
       b.spots.push(interact.register('screen','Instrument screen',display,{radius:.095,action:()=>focus(display!)}))
       if(i instanceof SEM) {
         d.surface.userData.caliper=i
         b.zone.userData.screen=d.surface
       }
     }
   }
 }
 for(const [id,x,z,file] of locations) {
   const zone=new T.Group()
   zone.position.set(x,0,z);zone.rotation.y=z<-9?0:z>9?Math.PI:x<0?Math.PI/2:-Math.PI/2
   scene.add(zone)
   const bench=box(zone,0,.46,0,2.58,.88,1.06,porcelain)
   const top=box(zone,0,.94,0,2.78,.10,1.22,dark)
   box(zone,0,.14,.54,2.58,.14,.03,edge)
   for(let j=-1;j<=1;j++) {
     box(zone,j*.8,.53,.55,.76,.57,.023,mat('#b3c4c1'))
     box(zone,j*.8,.72,.585,.31,.025,.045,metal)
   }
   contact(zone,0,.012,.12,3.85,2.25);contact(zone,0,.999,.05,2.65,1.07)
   zone.updateMatrixWorld(true)
   obstacles.push(new T.Box3().setFromObject(bench).union(new T.Box3().setFromObject(top)))
   const sign=board(zone,names[id],[-.53,.79,.626],1.12)
   if(!['wind','solar','thermal','xrd'].includes(id)) {
     load('wall_cabinet').then(proto=>{
       const shelf=fit(proto.clone(true),1.75,.52,.42)
       shelf.position.set(0,2.66,-.64);zone.add(shelf)
     }).catch(()=>{})
   }
   const b:Bench={id,zone,sign,instrument:instruments.get(id),spots:[],displays:[],inputs:[],model:null,
     approach:zone.localToWorld(new T.Vector3(0,1.66,2.15)),look:zone.localToWorld(new T.Vector3(0,id==='xrd'?1.64:1.40,.04))}
   zones.push(b)
   if(id==='ftir') void prop('fume_hood',b,[-.05,.997,-.28])
   const accessories=supplies(b)
   if(['raman','solar','wind','battery','thermal'].includes(id)) void accessories.then(()=>mount(b,buildRig(id)))
   else Promise.all([load(file),accessories]).then(([proto])=>{
     const width=id==='sem'?2.31:id==='cvd'?1.93:2.23
     const height=id==='xrd'?1.43:id==='sem'?1.43:1.32
     mount(b,fit(proto.clone(true),width,height,.91))
   }).catch(error=>{console.error('Instrument model',id,error);onFailure(names[id]+' unavailable')})
 }
 board(scene,'SIMULATION',[2.40,2.95,-11.76],1.18)
 const clockFace=partBox(scene,'Clock display',[2.40,2.57,-11.74],[1.16,.35,.067],dark)
 const roomClock=mountScreen(clockFace,360,102)
 board(scene,'MATERIALS LAB',[0,3.10,-11.75],3.5)
 board(scene,'PPE REQUIRED',[-2.45,2.66,11.74],1.5).rotation.y=Math.PI

 function clear(p:T.Vector3,r=.21) {
   if(p.x<roomBounds.minX||p.x>roomBounds.maxX||p.z<roomBounds.minZ||p.z>roomBounds.maxZ) return false
   return obstacles.every(b=>p.x<b.min.x-r||p.x>b.max.x+r||p.z<b.min.z-r||p.z>b.max.z+r)
 }
 function walk(p:T.Vector3,dx:number,dz:number,r=.21) {
   const test=p.clone()
   test.x+=dx;if(clear(test,r)) p.x=test.x
   test.x=p.x;test.z+=dz;if(clear(test,r)) p.z=test.z
 }
 function visiblePath(a:T.Vector3,b:T.Vector3,r=.24) {
   const count=Math.max(1,Math.ceil(a.distanceTo(b)/.21)),p=new T.Vector3()
   for(let i=1;i<=count;i++) if(!clear(p.lerpVectors(a,b,i/count),r)) return false
   return true
 }
 function route(from:T.Vector3,to:T.Vector3,r=.25):T.Vector3[] {
   if(visiblePath(from,to,r)) return [to.clone()]
   const grid=.40
   const point=(x:number,z:number)=>new T.Vector3(x*grid,from.y,z*grid)
   const key=(x:number,z:number)=>x+'/'+z
   const sx=Math.round(from.x/grid),sz=Math.round(from.z/grid)
   const ex=Math.round(to.x/grid),ez=Math.round(to.z/grid)
   const nodes=[[sx,sz]],best=new Map<string,number>([[key(sx,sz),-1]])
   let end=-1
   for(let i=0;i<nodes.length;i++) {
     const [x,z]=nodes[i]
     if(Math.abs(x-ex)+Math.abs(z-ez)<=2&&visiblePath(point(x,z),to,r)) {end=i;break}
     for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
       const next=key(x+dx,z+dz)
       if(best.has(next)||!clear(point(x+dx,z+dz),r)) continue
       best.set(next,i);nodes.push([x+dx,z+dz])
     }
   }
   if(end<0) return []
   const path=[to.clone()]
   for(let j=end;j>=0;) {
     const [x,z]=nodes[j];path.unshift(point(x,z));j=best.get(key(x,z))??-1
   }
   let i=0, now=from
   const optimized:T.Vector3[]=[]
   while(i<path.length) {
     let index=path.length-1
     while(index>i&&!visiblePath(now,path[index],r)) index--
     now=path[index];optimized.push(now);i=index+1
   }
   return optimized
 }

 const hint=document.createElement('div')
 hint.className='part-hint';hint.hidden=true;host.append(hint)
 const entrance=document.createElement('button')
 entrance.className='spatial-label';entrance.hidden=true;host.append(entrance)
 entrance.onclick=()=>{if(near)onUse(near.id)}
 const pop=document.createElement('div')
 pop.className='dial-pop glasspanel';pop.hidden=true;host.append(pop)
 let dialSpot:Hotspot|null=null
 const bubble=document.getElementById('fahim-bubble') as HTMLButtonElement
 const guideMarker=new T.Group();scene.add(guideMarker)
 const binder=new T.Group()
 binder.position.set(1.55,0,7.2);scene.add(binder)
 partBox(binder,'Pedestal',[0,.54,0],[.38,1.06,.36],dark)
 partBox(binder,'Protocols binder',[0,1.12,0],[.45,.054,.33],teal).rotation.x=.22
 const binderLabel=board(binder,'PROTOCOLS',[0,1.124,.177],.40)
 binderLabel.rotation.x=-.16
 const binderSpot=interact.register('protocols','Protocols binder',binderLabel,{radius:.19,action:onProtocols})
 const guideSpot=interact.register('fahim','Talk to Fahim',guideMarker,{radius:.38,available:()=>guideReady&&tier<3,action:onChat})
 let guidePath:T.Vector3[]=[],guideRouteAge=0,guidePlanAge=0
 const shirt=new T.Vector3(-1.72,0,1.65)
 asset('guide').then(gltf=>{
   guide=new Fahim(gltf,reduced.matches);guide.root.position.copy(shirt);scene.add(guide.root);guideReady=true
 }).catch(()=>{})
 function project(pos:T.Vector3,el:HTMLElement,hide=true) {
   const q=pos.project(camera)
   const shown=q.z>-1&&q.z<1&&Math.abs(q.x)<.98&&Math.abs(q.y)<.98
   if(hide) el.hidden=!shown
   if(shown||!hide) {
     el.style.left=`${(q.x+1)*50}%`
     el.style.top=`${(1-q.y)*50}%`
   }
   return shown
 }
 const lookAt=(pos:T.Vector3)=>{
   const v=pos.clone().sub(camera.position)
   return [-Math.atan2(v.x,-v.z),Math.atan2(v.y,Math.hypot(v.x,v.z))]
 }
 const angleDelta=(target:number,base:number)=>Math.atan2(Math.sin(target-base),Math.cos(target-base))
 const available=()=>[...(selected?.spots??[]),...Array.from(placedItems.values(),v=>v.spot).filter(h=>h.anchor.getWorldPosition(new T.Vector3()).distanceTo(camera.position)<3),guideSpot,...(selected?[]:[binderSpot])]
 function focus(part:T.Object3D) {focusTarget=part;lookYaw=lookPitch=0}
 function closeDial() {
   const wasFocused=pop.contains(document.activeElement)
   dialSpot=null
   pop.hidden=true
   if(wasFocused) can.focus({preventScroll:true})
 }
 function macroFocus(part:T.Object3D) {
   transition=.45
   macro=true
   focus(part)
 }
 function showDial(h:Hotspot) {
   if(dialSpot===h) {closeDial();return}
   closeDial()
   if(!h.control||!h.instrument) return
   macroFocus(h.anchor)
   const c=h.control,i=h.instrument
   dialSpot=h
   const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
   label.textContent=h.label;label.htmlFor='instrument-dial'
   input.id='instrument-dial';input.type='range';input.min=String(c.min);input.max=String(c.max);input.step=String(c.step)
   input.value=String(i.values[h.id])
   const read=()=>out.value=`${Number(i.values[h.id].toFixed(3))} ${c.unit??''}`
   input.oninput=()=>{i.set(h.id,Number(input.value));read()}
   const close=document.createElement('button')
   close.textContent='Done';close.onclick=closeDial
   pop.replaceChildren(label,out,input,close)
   pop.style.left='50%'
   pop.style.top='50%'
   pop.hidden=false
   read()
 }
 interact.precision=showDial
 let pointer:null|{id:number,x:number,y:number,distance:number,pan?:boolean,carry?:boolean,source?:Hotspot}=null
 let partTap:{object:T.Object3D,at:number}|null=null
 let lastBenchAction=0,guideWatchUntil=0
 let dropped:null|{point:T.Vector3,zone:Bench|null,destination:string,spot?:Hotspot,valid:boolean}=null
 function sampleDrop(x:number,y:number) {
   const ray=interact.rayAt(x,y)
   const b=selected
   const spot=b?interact.pick(x,y,b.spots.filter(s=>s.id==='sample'||s.id==='prep'||s.id==='rack')):null
   if(spot&&b) {
     const sample=hands.sample
     const rackIndex=b.spots.filter(s=>s.id==='rack').indexOf(spot)
     const valid=!!sample&&(spot.id==='sample'?!b.instrument.sample&&b.instrument.accepts(sample):
       spot.id==='rack'?!foilRack[rackIndex]&&sample.kind==='graphene-on-Cu':
       b.instrument instanceof XRD&&!b.instrument.prep&&sample.kind==='zno'&&!sample.pressed)
     return {point:spot.anchor.getWorldPosition(new T.Vector3()),zone:b,destination:spot.id,spot,valid}
   }
   const surface=b?ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-1.013),new T.Vector3()):null
   if(surface&&b) {
     const local=b.zone.worldToLocal(surface.clone())
     if(Math.abs(local.x)<1.37&&Math.abs(local.z)<.59) return {point:surface,zone:b,destination:'bench',valid:true}
   }
   const floorPoint=ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.028),new T.Vector3())
   if(floorPoint&&floorPoint.distanceTo(camera.position)<4&&clear(floorPoint,.06))
     return {point:floorPoint,zone:null,destination:'floor',valid:true}
   return {point:ray.at(1.4,new T.Vector3()),zone:null,destination:'invalid',valid:false}
 }
 function finishSampleDrag() {
   if(dropped?.valid) {
     if(dropped.spot) dropped.spot.action?.()
     else {const {zone,point,destination}=dropped;hands.give(s=>lay(zone,s,point,destination))}
   } else onFailure('Choose a clear surface')
   dropped=null
   hands.preview(scene,null,true)
 }
 let pointers=new Map<number,{x:number,y:number}>(),pinch=0,pinchUsed=false
 const rectCenter=()=>{
   const r=can.getBoundingClientRect()
   return [r.left+r.width/2,r.top+r.height/2]
 }
 function adjustLook(dx:number,dy:number) {
   if(status==='bench') {
     focusTarget=null;macro=false
     lookYaw=T.MathUtils.clamp(lookYaw-dx*.004,-1.05,1.05)
     lookPitch=T.MathUtils.clamp(lookPitch-dy*.004,-1.02,1.02)
   } else {
     yaw-=dx*.004
     pitch=T.MathUtils.clamp(pitch-dy*.004,-1.00,1.02)
     travelPlan=null
   }
 }
 function clickWorld(x:number,y:number) {
   const bounds=can.getBoundingClientRect()
   worldRay.setFromCamera(new T.Vector2(2*(x-bounds.left)/bounds.width-1,1-2*(y-bounds.top)/bounds.height),camera)
   const raster=selected?.zone.userData.screen
   const hit=raster?worldRay.intersectObject(raster)[0]:null
   if(hit?.uv) {
     const sem=raster.userData.caliper as SEM
     if(sem.particles.length) sem.measure(hit.uv.x,1-hit.uv.y)
     else focus(raster)
     return
   }
   if(selected) {
     if(dialSpot) closeDial()
     const hits=worldRay.intersectObject(selected.model??selected.zone,true)
     const object=hits.find(h=>h.object.isMesh&&h.object.material?.visible!==false)?.object
     if(object) {
       if(partTap?.object===object&&time-partTap.at<.42) {macroFocus(object);partTap=null}
       else {focus(object);partTap={object,at:time}}
     }
     return
   }
   const hits=worldRay.intersectObjects(zones.map(s=>s.zone),true)
   if(!hits.length) return
   let object:T.Object3D|null=hits[0].object
   while(object&&!zones.some(b=>b.zone===object)) object=object.parent
   const bench=zones.find(b=>b.zone===object)
   if(bench&&camera.position.distanceTo(bench.approach)<1.27) onUse(bench.id)
 }
 can.addEventListener('pointerdown',e=>{
   if((status!=='room'&&status!=='bench')||(e.button!==0&&e.button!==2)||replayEntry) return
   lastBenchAction=time
   const [x,y]=pointerLock?rectCenter():[e.clientX,e.clientY]
   if(e.pointerType!=='mouse') pointers.set(e.pointerId,{x,y})
   if(pointers.size>1) {
     const [a,b]=[...pointers.values()]
     pinch=Math.hypot(a.x-b.x,a.y-b.y);pinchUsed=true;interact.cancel();pointer=null;hands.preview(scene,null,true)
   } else {
     pinchUsed=false
     pointer={id:e.pointerId,x,y,distance:0,pan:e.button===2}
     if(pointer.pan) {if(!pointerLock)can.setPointerCapture(e.pointerId);return}
     const held=hands.heldMesh
     interact.rayAt(x,y)
     const bounds=can.getBoundingClientRect()
     worldRay.setFromCamera(new T.Vector2((x-bounds.x)*2/bounds.width-1,1-(y-bounds.y)*2/bounds.height),camera)
     if(held&&worldRay.intersectObject(held,true).length) {
       pointer.carry=true
       if(!pointerLock)can.setPointerCapture(e.pointerId)
       return
     }
     const h=interact.pick(x,y,available())
     const live=selected?.instrument
     const fromRack=h?.id==='rack'&&!!foilRack[selected?.spots.filter(s=>s.id==='rack').indexOf(h)??-1]
     if(h&&(['stock','loose'].includes(h.id)||fromRack||h.id==='sample'&&live?.sample||
       h.id==='prep'&&live instanceof XRD&&live.prep)) pointer.source=h
     const sem=selected?.instrument
     if(h&&!(h.id==='screen'&&sem instanceof SEM&&sem.particles.length)) {
       interact.select(h)
       interact.down(h,x,y)
     }
   }
   if(!pointerLock) can.setPointerCapture(e.pointerId)
 })
 can.addEventListener('pointermove',e=>{
   if(status!=='room'&&status!=='bench') return
   if(pointers.has(e.pointerId)) pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(pointers.size>1&&selected) {
     const [a,b]=[...pointers.values()]
     const next=Math.hypot(a.x-b.x,a.y-b.y)
     lean=T.MathUtils.clamp(lean-(next-pinch)*.005,.45,1.60);pinch=next;return
   }
   if(pointer&&pointer.id===e.pointerId) {
     const dx=pointerLock?e.movementX:e.clientX-pointer.x,dy=pointerLock?e.movementY:e.clientY-pointer.y
     pointer.x+=dx;pointer.y+=dy;pointer.distance+=Math.hypot(dx,dy)
     if(pointer.pan&&selected) {
       focusTarget=null;macro=false
       strafe=T.MathUtils.clamp(strafe-dx*.0038,-1.27,1.27)
       panY=T.MathUtils.clamp(panY+dy*.0032,-.40,.28)
     } else if(pointer.carry||pointer.source&&pointer.distance>8) {
       if(!pointer.carry&&pointer.source) {
         const previous=hands.sample?.id
         const h=pointer.source
         pointer.source=undefined
         h.action?.()
         pointer.carry=!!hands.sample&&hands.sample.id!==previous
         interact.cancel()
       }
       if(pointer.carry) {
         dropped=sampleDrop(pointer.x,pointer.y)
         hands.preview(scene,dropped.point,dropped.valid)
       }
     } else if(interact.dragging) interact.move(pointer.x,pointer.y)
     else adjustLook(dx,dy)
   } else if(pointerLock) {
     adjustLook(e.movementX,e.movementY)
     const [x,y]=rectCenter()
     interact.select(interact.pick(x,y,available()))
   } else interact.select(interact.pick(e.clientX,e.clientY,available()))
 })
 can.addEventListener('pointerup',e=>{
   pointers.delete(e.pointerId)
   const p=pointer
   pointer=null
   if(!p||pinchUsed||p.pan) return
   if(p.carry) {
     interact.cancel()
     if(p.distance>6) finishSampleDrag()
     else hands.cycle()
     return
   }
   if(interact.dragging) {
     const h=interact.up()
     if(h) showDial(h)
   } else if(p.distance<6) clickWorld(...(pointerLock?rectCenter() as [number,number]:[e.clientX,e.clientY]))
 })
 can.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);pointer=null;interact.cancel();hands.preview(scene,null,true)})
 can.addEventListener('contextmenu',e=>{if(selected)e.preventDefault()})
 can.addEventListener('pointerleave',()=>{if(!interact.dragging&&!pointerLock)interact.select(null)})
 can.addEventListener('wheel',e=>{
   if(!selected||status!=='bench') return
   e.preventDefault();lean=T.MathUtils.clamp(lean+e.deltaY*.0014,.45,1.60)
 },{passive:false})
 const blocked=()=>!!document.querySelector('dialog[open]')||!!document.activeElement?.matches('input,textarea,select')
 const tracked=['KeyW','KeyA','KeyS','KeyD','KeyE','Enter','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
 function key(e:KeyboardEvent,down:boolean) {
   if(!down) {keys.delete(e.code);return}
   if(selected&&!blocked()&&['Enter','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) lastBenchAction=time
   if((status!=='bench'&&status!=='room')||blocked()||e.ctrlKey||e.metaKey||e.altKey) return
   if(selected&&e.code==='Tab'&&(e.target===document.body||e.target===can)) {
     const spots=available().filter(s=>s.available())
     const end=e.shiftKey?spots.at(0):spots.at(-1)
     if(interact.focus===end) {
       interact.focus=null
       interact.select(null)
       return
     }
     e.preventDefault()
     const h=interact.cycle(spots,e.shiftKey?-1:1)
     if(h) {focus(h.anchor);can.focus({preventScroll:true})}
     return
   }
   if(!tracked.includes(e.code)||e.target instanceof HTMLButtonElement&&e.code!=='KeyE') return
   e.preventDefault()
   if(selected&&interact.focus&&e.code==='Enter') {
     const item=interact.focus
     if(item.control?.kind.startsWith('drag')) {
       showDial(item)
       pop.querySelector('input')?.focus()
     } else interact.actuate(item)
     return
   }
   if(selected&&interact.focus&&(e.code.startsWith('Arrow')||e.code==='KeyE')) {
     const direction=e.code==='KeyE'?0:e.code==='ArrowUp'||e.code==='ArrowRight'?1:-1
     interact.actuate(interact.focus,direction*(e.shiftKey?5:1))
     return
   }
   if(!selected&&e.code==='KeyE'&&near&&!e.repeat) onUse(near.id)
   else keys.add(e.code)
 }
 can.tabIndex=0
 window.addEventListener('keydown',e=>key(e,true))
 window.addEventListener('keyup',e=>key(e,false))
 window.addEventListener('blur',()=>{keys.clear();stick=[0,0]})
 document.addEventListener('pointerlockchange',()=>{
   pointerLock=document.pointerLockElement===can
   document.body.classList.toggle('pointer-locked',pointerLock)
   if(!pointerLock) {pointer=null;interact.cancel()}
 })
 const size=new ResizeObserver(()=>{
   const {clientWidth:w,clientHeight:h}=host
   if(w&&h) {
     renderer.setSize(w,h,false)
     camera.aspect=w/h
     const fit=2*T.MathUtils.radToDeg(Math.atan(Math.tan(T.MathUtils.degToRad(45))/camera.aspect))
     camera.fov=T.MathUtils.clamp(fit,62,80)
     camera.updateProjectionMatrix()
   }
 })
 size.observe(host)

 function animateModel(b:Bench,dt:number) {
   const i=b.instrument
   const saved=replayEntry?.station===i.id?replayEntry.snapshot:null
   if(b.sign) b.sign.visible=b!==selected
   for(const {node,control:c} of b.inputs) {
     let value=saved?.values[c.key]??i.values[c.key]
     if(i instanceof ALD&&!saved) {
       if(c.key==='a') value=i.valveA
       if(c.key==='b') value=i.valveB
     }
     setPart(node,c.axis??'z',(value-c.min)/((c.max-c.min)||1)*(c.motion??0),c.kind==='drag-linear',reduced.matches?0:dt,interact.moving(node))
   }
   const part=(name:string)=>b.model?.getObjectByName(name)
   if(i instanceof CVD) {
     setPart(part('Gauge_Needle'),'z',-2.18+.95*Math.log10(Math.max(.04,Number(saved?.state.pressure??i.pressure))*25),false,dt)
     const temperature=Number(saved?.state.temperature??i.temperature)
     const color=heatColor(temperature),glow=heatGlow(temperature)
     for(let n=0;n<4;n++) {
       emitter(part('Element_Low_'+n),color,glow)
       emitter(part('Element_Up_'+n),color,glow)
     }
     emitter(part('Furnace_Lamp'),0xff8c41,glow+.06)
     emitter(part('Quartz_Tube'),color,glow*.12)
     emitter(b.sampleMesh,color,glow*.37)
     setPart(part('Pump_Motor'),'y',(saved?.values.pump??i.values.pump)?.0018*Math.sin(time*85):0,true)
     b.trail?.(time,['Ar','H2','CH4'].map(g=>Number(saved?.state['flow'+g]??i.flow(g))))
   }
   if(i instanceof XRD) {
     const angle=T.MathUtils.degToRad(Number(saved?.state.angle??i.angle)-25)/2
     setPart(part('Tube_Arm'),'z',angle)
     setPart(part('Detector_Arm'),'z',-angle)
     emitter(part('Xray_Lamp'),0xff9827,(saved?.state.active??i.active)?4:.03)
   }
   if(i instanceof ALD) {
     emitter(part('LED_A_Bulb'),0xffab54,i.valveA?3:.04)
     emitter(part('LED_B_Bulb'),0x74f3d7,i.valveB?3:.04)
   }
   if(i instanceof Wind) {
     const rotor=part('Rotor')
     if(rotor) rotor.rotation.z+=dt*i.rotorSpeed
   }
   const sample=i.sample
   const sampleKey=sample?[sample.id,sample.kind,sample.history.airLeak,sample.history.burned,sample.history.fingerprints,Math.round((sample.coverage??0)*10),Math.round((sample.history.ventTempC??0)/200)].join('/'):''
   if(b.socket&&sampleKey!==b.sampleKey) {
     b.sampleKey=sampleKey
     b.sampleMesh?.removeFromParent();b.sampleMesh?.material.dispose()
     if(sample) {
       const mesh=sampleMesh(sample);mesh.scale.divideScalar(b.socket.getWorldScale(new T.Vector3()).x||1)
       // Socket position follows the instrument; its rotation does not tilt the foil.
       const rotation=b.socket.getWorldQuaternion(new T.Quaternion())
       const upright=b.zone.getWorldQuaternion(new T.Quaternion())
       mesh.quaternion.premultiply(rotation.invert().multiply(upright))
       b.socket.add(mesh);b.sampleMesh=mesh
     }
   }
   if(i instanceof XRD&&b.prep) {
     const key=i.prep?`${i.prep.id}/${i.prep.pressed}`:''
     if(b.prepKey!==key) {
       b.prepKey=key
       b.prepMesh?.removeFromParent();b.prepMesh?.material.dispose()
       if(i.prep) {b.prepMesh=sampleMesh(i.prep);b.prep.add(b.prepMesh)}
     }
   }
 }

 function updateGuide(dt:number) {
   if(!guide) return
   guide.reduced=reduced.matches
   let target:T.Vector3,looking=camera.position
   guidePlanAge+=dt
   if(selected&&(guidePlanAge>.18||!guideTarget)) {
     const active=interact.current?.id,retreat=interact.dragging||tier>=3
     const protectedParts=selected.spots.filter(s=>s.available()).map(s=>{
       const point=s.anchor.getWorldPosition(new T.Vector3()).project(camera)
       return {x:point.x,y:point.y,priority:s.id===active?8:s.id==='boat'||s.id==='cap'||s.id==='pump'?4:1}
     })
     guideTarget=selectGuideSpot(camera,protectedParts,guide.root.position,p=>clear(p,.29),
       selected.id==='cvd',retreat,selected.zone)?.position??null
     guidePlanAge=0
   }
   if(selected) {
     target=guideTarget??guide.root.position.clone()
   } else {
     const forward=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw))
     const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw))
     const offset=camera.position.clone().addScaledVector(forward,3.35).addScaledVector(right,.92)
     const alternate=camera.position.clone().addScaledVector(forward,3.35).addScaledVector(right,-.92)
     target=clear(offset,.27)?offset:clear(alternate,.27)?alternate:camera.position.clone().addScaledVector(forward,2.5)
   }
   target.y=0
   guide.root.position.y=0
   const dist=guide.root.position.distanceTo(target)
   let moved=false
   guideRouteAge+=dt
   if(dist>.25&&clear(target,.26)) {
     if(visiblePath(guide.root.position,target,.26)) guidePath=[target]
     else if(guideRouteAge>.8) {guidePath=route(guide.root.position,target,.26);guideRouteAge=0}
     const next=guidePath[0]
     if(next) {
       const dir=next.clone().sub(guide.root.position)
       const d=dir.length()
       if(d<.15) guidePath.shift()
       else {
         guideSpeed+=(3-guideSpeed)*(1-Math.exp(-dt*5))
         const amount=Math.min(d,dt*guideSpeed)
         walk(guide.root.position,dir.x/d*amount,dir.z/d*amount,.26)
         moved=true
       }
     }
   }
   if(!moved) guideSpeed*=Math.exp(-dt*7)
   const dir=looking.clone().sub(guide.root.position)
   guide.root.rotation.y+=angleDelta(Math.atan2(dir.x,dir.z),guide.root.rotation.y)*(1-Math.exp(-dt*8))
   const watching=tier===1&&selected?.instrument instanceof CVD&&time<guideWatchUntil&&guideVoice!=='TALK'
   const gauge=watching?selected?.model?.getObjectByName('Gauge_Needle'):null
   const h=tier===1&&time<pointUntil&&guideVoice!=='LISTEN' ? selected?.spots.find(s=>s.id===guidePoint) : null
   guide.pointing(h?.anchor.getWorldPosition(new T.Vector3())??null)
   if(interact.current&&guideVoice!=='TALK'&&tier<3) looking=interact.current.anchor.getWorldPosition(new T.Vector3())
   else if(gauge) looking=gauge.getWorldPosition(new T.Vector3())
   const hesitant=tier===1&&selected&&time-lastBenchAction>20&&guideVoice!=='TALK'
   if(!guideGreeted&&!selected&&!travelPlan&&tier===1&&guideVoice==='IDLE'&&dist<.35) {
     guideGreeted=true
     if(!reduced.matches)guide.play('Wave',1.6)
   }
   guide.classroomPose(tier<3&&!moved&&!h&&guideVoice==='TALK'?'explain':'')
   guide.update(dt,looking,moved,guideVoice==='LISTEN'||!!hesitant,tier>=3,!!gauge)
   guideMarker.position.copy(guide.root.position).y+=.68
   guideMarker.updateMatrixWorld()
   if(bubble&&tier>=3) bubble.hidden=true
   else if(bubble) {
     if(project(guide.head(),bubble)) {
       const width=host.clientWidth
       const half=bubble.offsetWidth/2+10
       if(half<width/2) {
         const x=parseFloat(bubble.style.left)*width/100
         bubble.style.left=`${T.MathUtils.clamp(x,half,width-half)}px`
       }
     } else if(status==='bench') {
       bubble.hidden=false
       bubble.style.left='82%'
       bubble.style.top='33%'
     }
   }
 }
 let last=performance.now(),screenAge=0
 function frame(now:number) {
   requestAnimationFrame(frame)
   const dt=Math.min(.08,(now-last)/1000);last=now
   if(status==='home'||!sceneAwake) return
   time+=dt
   let walking=false
   if(replayEntry) {
     const stored=replayEntry.pose
     if(stored) {
       camera.position.fromArray(stored.position)
       pitch=stored.rotation[0];yaw=stored.rotation[1]
     }
   } else if(travelPlan) {
     const next=travelPlan.route[0]
     const d=next?.clone().sub(camera.position)
     if(d&&Math.hypot(d.x,d.z)>.05) {
       const length=Math.hypot(d.x,d.z),f=Math.min(1,dt*7.2/length)
       walk(camera.position,d.x*f,d.z*f)
       const goalYaw=-Math.atan2(d.x,-d.z)
       yaw+=angleDelta(goalYaw,yaw)*(1-Math.exp(-dt*8));pitch*=Math.exp(-dt*5)
       walking=true
     } else {
       travelPlan.route.shift()
       if(!travelPlan.route.length) {
         const {bench,enter}=travelPlan;travelPlan=null
         if(enter) onUse(bench.id)
       }
     }
   } else if(selected) {
     const strafeDirection=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
     strafeSpeed+=(strafeDirection*1.75-strafeSpeed)*(1-Math.exp(-dt*10))
     strafe=T.MathUtils.clamp(strafe+dt*strafeSpeed,-1.27,1.27)
     const move=Number(keys.has('KeyS'))-Number(keys.has('KeyW'))
     lean=T.MathUtils.clamp(lean+dt*move*.7,.45,1.60)
     const base=selected.zone.localToWorld(new T.Vector3(strafe,(selected.id==='xrd'?1.78:1.64)+panY,.62+lean))
     const look=selected.zone.localToWorld(new T.Vector3(strafe,(selected.id==='xrd'?1.64:1.40)+panY,.04))
     const focusPoint=focusTarget?.getWorldPosition(new T.Vector3())
     if(macro&&focusPoint) {
       const local=selected.zone.worldToLocal(focusPoint.clone())
       base.copy(selected.zone.localToWorld(new T.Vector3(T.MathUtils.clamp(local.x,-1.56,1.56),local.y+.16,Math.max(1.07,local.z+.52))))
     }
     transition=Math.max(0,transition-dt)
     const blend=reduced.matches?1:1-Math.exp(-dt*(transition>0?7:12))
     camera.position.lerp(base,blend)
     const [a,p]=lookAt(focusPoint??look)
     yaw+=angleDelta(a+lookYaw,yaw)*blend
     pitch+=(p+lookPitch-pitch)*blend
   } else if(!blocked()) {
     const w=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))+stick[0]
     const a=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))
     const speed=(keys.has('ShiftLeft')||keys.has('ShiftRight')?1.05:2.84)*dt/Math.max(1,Math.hypot(a,w))
     yaw+=dt*(1.63*(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))+stick[1]*1.8)
     walking=Math.abs(a)+Math.abs(w)>0
     walk(camera.position,(a*Math.cos(yaw)-w*Math.sin(yaw))*speed,(-w*Math.cos(yaw)-a*Math.sin(yaw))*speed)
     camera.position.y+=(1.70-camera.position.y)*(1-Math.exp(-dt*7))
   }
   camera.rotation.set(T.MathUtils.clamp(pitch,-1.42,1.42),yaw,0,'YXZ')
   camera.updateMatrixWorld()
   hands.tick(dt);interact.tick(dt)
   screenAge+=dt
   for(const b of zones) {
     if(b===selected||camera.position.distanceToSquared(b.approach)<38) animateModel(b,dt)
     if(screenAge>.125&&(b===selected||camera.position.distanceToSquared(b.approach)<21)) for(const update of b.displays) update()
   }
   if(screenAge>.125) {
     if(roomClock) {
       const seconds=Math.floor(instruments.simSeconds||0)
       textScreen(roomClock.canvas,[`SIM  ${String(Math.floor(seconds/60)).padStart(3,'0')}:${String(seconds%60).padStart(2,'0')}`])
       roomClock.texture.needsUpdate=true
     }
     screenAge=0
   }
   near=null
   if(!selected&&!travelPlan) {
     let best=2.0
     for(const b of zones) {
       const p=b.look.clone().project(camera),d=camera.position.distanceTo(b.approach)
       if(p.z<1&&Math.abs(p.x)<.85&&Math.abs(p.y)<.79&&d<best) {near=b;best=d}
     }
   }
   if(near) {
     entrance.textContent=names[near.id]+' · E'
     project(near.look.clone().add(new T.Vector3(0,.28,0)),entrance)
   } else entrance.hidden=true
   const h=interact.current??interact.focus
   if(labels&&h&&h.available()&&h!==guideSpot&&!interact.dragging&&!dialSpot) {
     hint.textContent=h.label+(h.control?.kind==='hold'?' · Hold':'')
     project(h.anchor.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.065,0)),hint)
   } else hint.hidden=true
   if(dialSpot) {
     const pos=dialSpot.anchor.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-.045,0)).project(camera)
     const width=host.clientWidth,height=host.clientHeight
     if(pos.z>-1&&pos.z<1&&width>184&&height>168) {
       pop.style.left=`${T.MathUtils.clamp((pos.x+1)*width/2,92,width-92)}px`
       pop.style.top=`${T.MathUtils.clamp((1-pos.y)*height/2,52,height-145)}px`
     }
   }
   interact.render()
   if(!replayEntry) updateGuide(dt)
   const i=selected?.instrument
   sound.tick(dt,walking,i instanceof CVD?!!i.values.pump:i instanceof SEM||i?.id==='ald'?!!i.values.pump:false,i instanceof CVD&&i.temperature>100)
   renderer.render(scene,camera)
 }
 requestAnimationFrame(frame)
 function enterStation(id:string) {
   const b=zones.find(b=>b.id===id)
   if(!b) return false
   selected=lastBench=b;guideTarget=null;travelPlan=null;lookYaw=lookPitch=strafe=panY=strafeSpeed=0;lean=1.10;focusTarget=null;macro=false;transition=.6
   partTap=null;lastBenchAction=time;guideWatchUntil=0
   interact.focus=null;interact.select(null);closeDial()
   can.focus({preventScroll:true})
   return true
 }
 return {
   travel(id:string,enter=false) {
     const bench=zones.find(b=>b.id===id)
     if(!bench) return false
     const path=route(camera.position,bench.approach)
     if(!path.length) return false
     travelPlan={route:path,bench,enter}
     return true
   },
   station:enterStation,
   setMode(mode:string) {
     if(status==='bench'&&mode!=='bench') {
       if(selected) {
         const pose=selected.zone.localToWorld(new T.Vector3(strafe,1.70,Math.max(1.57,.62+lean)))
         if(clear(pose)) camera.position.copy(pose)
       }
       selected=null;interact.focus=null;interact.select(null);closeDial()
     }
     status=mode;keys.clear();stick=[0,0]
     if(mode==='home') {
       bubble.hidden=true;travelPlan=null
       if(pointerLock) document.exitPointerLock?.()
     }
   },
   move(f:number,y:number) {stick=[f,y]},
   capture() {
     if(pointerLock) document.exitPointerLock?.()
     else if(can.requestPointerLock) {
       try {void Promise.resolve(can.requestPointerLock()).catch(()=>onFailure('Drag to look'))} catch {onFailure('Drag to look')}
     }
   },
   mute:()=>sound.toggle(),
   point(key:string) {
     if(key===guidePoint) return
     guidePoint=key
     pointUntil=time+4.5
   },
   dismissDial() {
     if(dialSpot) {closeDial();return true}
     if(macro) {macro=false;focusTarget=null;transition=.4;return true}
     return false
   },
   mode(value:number,showLabels:boolean) {
     tier=value;labels=showLabels
     guideTarget=null
     if(value>1) guidePoint=''
   },
   pose():Pose|undefined {
     if(!selected) return undefined
     return {station:selected.id,position:camera.position.toArray(),rotation:[pitch,yaw,0]}
   },
   replay(entry:LogEntry,run?:Run) {
     poseBeforeReplay=this.pose()??null
     if(!enterStation(entry.station)) return
     if(!entry.pose&&selected) {
       camera.position.copy(selected.approach)
       ;[yaw,pitch]=lookAt(selected.look)
     }
     replayEntry=entry;replayRun=run
   },
   endReplay() {
     replayEntry=null;replayRun=undefined
     if(poseBeforeReplay) {
       enterStation(poseBeforeReplay.station)
       camera.position.fromArray(poseBeforeReplay.position)
       pitch=poseBeforeReplay.rotation[0];yaw=poseBeforeReplay.rotation[1]
     } else if(status!=='bench') selected=null
     poseBeforeReplay=null
   },
   setUnknown(sample:Sample|null) {
     unknownMesh?.removeFromParent()
     unknownSign?.removeFromParent()
     unknownMesh=unknownSign=null
     unknown=sample
     const b=zones.find(bench=>bench.id==='xrd')
     if(!b||!sample) return
     const mesh=unknownMesh=sampleMesh(sample,true)
     mesh.position.set(-1.06,2.22,.11)
     b.zone.add(mesh)
     const sign=unknownSign=board(b.zone,'Vial X',[-1.06,2.15,.168],.21)
     const available=()=>unknown?.id===sample.id&&!stockSlots.has(sample.id)
     b.spots.push(interact.register('stock','Vial X',mesh,{radius:.072,available,action:()=>{
       if(grab(b,sample,'rack')) {stockSlots.set(sample.id,true);mesh.visible=false;sign.visible=false}
     }}))
     mesh.visible=sign.visible=available()
   },
   licences(qualified:string[]) {
     for(const b of zones) {
       const has=qualified.includes(b.id)
       if(has&&!b.licenceSign) b.licenceSign=board(b.zone,'LICENCED',[.89,.86,.63],.36)
       if(b.licenceSign) b.licenceSign.visible=has
     }
   },
   handCount:()=>hands.count,
   nextSample:()=>hands.cycle(),
   voice(mode:string) {
     guideVoice=mode
     if(mode==='THINK') guide?.play('Think')
   },
   beat:()=>guide?.beat(),
   react(clip:string) {
     if(clip==='WatchGauge') {guideWatchUntil=time+7;return}
     if(clip==='Point') pointUntil=time+4.5
     guide?.play(clip)
   },
   parts:()=>selected?.spots.filter(s=>s.available()).map(s=>({id:s.id,label:s.label}))??[],
   held:()=>hands.sample,
   carry(sample:Sample) {
     if(hands.select(sample.id)) return true
     if(placedItems.has(sample.id)||foilRack.some(s=>s?.id===sample.id)||zones.some(b=>b.instrument.sample?.id===sample.id)) return false
     return hands.take(sample)
   },
   access(key:string) {
     const h=selected?.spots.find(s=>(s.id===key||s.label===key)&&s.available())
     if(!h) return false
     if(h.control?.kind.startsWith('drag')) showDial(h)
     else interact.actuate(h)
     return true
   }
 }
}

export async function createHomeGuide(host:HTMLElement, reduced:MediaQueryList) {
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
 renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace
 host.append(renderer.domElement)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.1,20)
 camera.position.set(0,.74,3.44);camera.lookAt(0,.58,0)
 const hemi=new T.HemisphereLight(0xf1fbff,0x758bb7,2.16)
 const light=new T.DirectionalLight(0xffefdf,2.1);light.position.set(1.4,2.8,4)
 scene.add(hemi,light)
 let asset
 try {asset=await new GLTFLoader().loadAsync('/assets/guide.glb')}
 catch(err) {renderer.dispose();renderer.domElement.remove();throw err}
 const character=new Fahim(asset,reduced.matches)
 scene.add(character.root)
 const aim=new T.Vector3(0,.9,3)
 const size=new ResizeObserver(()=>{
   const w=host.clientWidth,h=host.clientHeight
   if(w&&h) {renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
 })
 size.observe(host)
 document.addEventListener('pointermove',e=>aim.set((e.clientX/innerWidth-.5)*2.1,1+(1-e.clientY/innerHeight)*.8,2.7))
 host.addEventListener('pointerenter',()=>character.play('Wave',1.6))
 let last=performance.now(),exit=0
 function draw(now:number) {
   requestAnimationFrame(draw)
   const dt=Math.min(.08,(now-last)/1000);last=now
   if(document.body.dataset.space!=='home') {exit=0;character.root.position.x=0;return}
   character.reduced=reduced.matches
   if(exit>0) {character.root.position.x+=dt*2;character.root.rotation.y=.65;exit-=dt}
   else character.root.rotation.y=0
   character.update(dt,aim,exit>0)
   renderer.render(scene,camera)
 }
 requestAnimationFrame(draw)
 return {depart() {if(!reduced.matches)exit=.5}, voice(mode:string){
   character.classroomPose(mode==='TALK'?'explain':'')
   if(mode==='THINK')character.play('Think')
 },beat:()=>character.beat()}
}
export {createInstruments} from './lab/instruments/index'
export {Clock,timeScales} from './lab/clock'
export {Socratic} from './lab/socratic'
export {chartAxes, chartPoint, drawChart, snap, taucPoints} from './lab/chart'
export {migrateRuns} from './lab/notebook'
export {scherrerSize} from './equations'

export {counted,randomSource} from './lab/noise'

export {EventLog} from './lab/log'
export {protocols} from './lab/protocols/library/index'
export {evaluate,parameterise} from './lab/protocols/evaluate'
export {injectFault,unknownSample} from './lab/protocols/faults'
export {hotspotOverlap,linearPlane,selectGuideSpot,slideDistance,spring,turnAngle} from './lab/motion'
export {before,event,held,never,reached,within} from './lab/protocols/predicates'
