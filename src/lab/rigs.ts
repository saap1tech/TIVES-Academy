import * as T from 'three'

const material=(color:string,metalness=.25,roughness=.42)=>new T.MeshStandardMaterial({color,metalness,roughness})
const metal=material('#9fb2b5',.55),dark=material('#22323b'),teal=material('#477d81'),pane=material('#173962',.5),ceramic=material('#b5cace')
const glass=new T.MeshPhysicalMaterial({color:'#73aeb2',roughness:.1,metalness:.1,transparent:true,opacity:.19,depthWrite:false})
const copper=material('#b97c54',.68)
const block=new T.BoxGeometry(1,1,1)

export function box(root:T.Object3D,name:string,xyz:number[],dimensions:number[],m:T.Material=metal) {
  // Geometry holds its dimensions so screens and handles inherit an unscaled pivot.
  const geometry=block.clone().scale(dimensions[0],dimensions[1],dimensions[2])
  const item=new T.Mesh(geometry,m)
  item.name=name;item.position.fromArray(xyz);root.add(item)
  return item
}

export function cylinder(root:T.Object3D,name:string,xyz:number[],r:number,h:number,m:T.Material=metal,front=false) {
  const item=new T.Mesh(new T.CylinderGeometry(r,r,h,24),m)
  item.name=name;item.position.fromArray(xyz);root.add(item)
  if(front) item.geometry.rotateX(Math.PI/2)
  return item
}

export function anchor(root:T.Object3D,name:string,point:number[]) {
  const node=new T.Object3D()
  node.name=name;node.position.fromArray(point);root.add(node)
  return node
}

export function controlPart(root:T.Object3D,name:string,kind:string,p:number[]) {
  if(kind==='hold'||kind==='click') {
    const item=box(root,name,p,[.087,.047,.052],name.includes('Acquire')||name.includes('acquire')?teal:dark)
    box(item,'Switch marking',[0,0,.028],[.021,.006,.004],ceramic)
    return item
  }
  const part=cylinder(root,name,p,.038,.039,dark,true)
  box(part,'Dial index',[0,.020,.021],[.006,.022,.004],ceramic)
  return part
}

export function addMonitor(root:T.Object3D,point:number[],width=.46,height=.31) {
  box(root,'Monitor housing',point,[width+.04,height+.04,.054],dark)
  return box(root,'Screen',[point[0],point[1],point[2]+.029],[width,height,.004],dark)
}

export function buildRig(id:string) {
  const rig=new T.Group()
  if(id==='raman') {
    box(rig,'Optical breadboard',[-.26,.065,0],[1.39,.12,.79],dark)
    box(rig,'Enclosure frame',[-.28,.39,-.29],[.97,.63,.11],metal)
    box(rig,'Microscope support',[-.42,.42,-.12],[.16,.67,.15],ceramic)
    box(rig,'Microscope head',[-.34,.66,.01],[.36,.16,.37],ceramic)
    cylinder(rig,'Objective',[-.28,.49,.13],.071,.19,metal)
    box(rig,'Stage support',[-.28,.21,.13],[.48,.11,.37],metal)
    cylinder(rig,'Sample_Stage',[-.28,.28,.13],.10,.025,dark)
    const lid=new T.Group()
    lid.name='Lid';lid.position.set(-.28,.70,-.20);rig.add(lid)
    box(lid,'Enclosure glass',[0,-.27,.47],[.95,.56,.018],glass)
    for(const x of [-.476,.476]) box(lid,'Enclosure trim',[x,-.27,.47],[.022,.57,.026],dark)
    box(lid,'Enclosure grip',[0,-.31,.497],[.21,.037,.061],teal)
    anchor(lid,'Lid_Target',[0,-.31,.52])
    controlPart(rig,'Focus_Knob','drag-rotary',[-.53,.42,.23])
    addMonitor(rig,[.69,.51,.02],.74,.47)
    box(rig,'Screen stand',[.69,.16,-.04],[.12,.31,.13],dark)
    controlPart(rig,'Power_Knob','drag-rotary',[.44,.16,.41])
    controlPart(rig,'Scans_Knob','drag-rotary',[.62,.16,.41])
    controlPart(rig,'Acquire_Switch','click',[.83,.16,.41])
  }
  if(id==='solar') {
    box(rig,'Power analyzer',[.78,.09,.16],[.67,.18,.48],dark)
    box(rig,'PV supports',[-.37,.22,-.15],[1.02,.40,.12],metal)
    const p=box(rig,'PV module',[-.36,.43,-.05],[1.44,.058,.74],dark)
    p.rotation.x=.30
    for(let row=0;row<4;row++) for(let col=0;col<10;col++)
      box(p,'PV cell',[-.643+col*.142,.038,-.27+row*.18],[.132,.013,.163],pane)
    const shade=box(p,'Shade_Card',[-1.02,.058,0],[.53,.022,.70],metal)
    box(shade,'Shade pull',[-.13,.034,.27],[.15,.047,.053],teal)
    box(rig,'Lamp stand',[-.91,.43,-.42],[.1,.79,.1],metal)
    box(rig,'Lamp head',[-.62,.85,-.42],[.65,.11,.18],ceramic)
    addMonitor(rig,[.83,.32,.12],.45,.27)
  }
  if(id==='wind') {
    box(rig,'Tunnel bed',[-.24,.09,-.05],[1.70,.18,.78],dark)
    box(rig,'Tunnel top',[-.25,.84,-.05],[1.70,.041,.79],glass)
    box(rig,'Tunnel back',[-.25,.49,-.43],[1.70,.71,.034],glass)
    box(rig,'Fan housing',[-.98,.47,-.1],[.20,.72,.71],teal)
    cylinder(rig,'Fan motor',[-.83,.50,.23],.13,.11,metal,true)
    const rotor=new T.Group();rotor.name='Rotor';rotor.position.set(-.13,.52,.03);rig.add(rotor)
    cylinder(rig,'Rotor tower',[-.13,.29,-.015],.038,.56,metal)
    cylinder(rotor,'Rotor hub',[0,0,.05],.069,.11,ceramic,true)
    for(let i=0;i<3;i++) {
      const blade=new T.Group();blade.rotation.z=2*Math.PI*i/3;rotor.add(blade)
      box(blade,'Rotor blade',[.013,.152,.04],[.061,.28,.021],ceramic)
    }
    addMonitor(rig,[.78,.37,.06],.56,.34)
  }
  if(id==='battery') {
    box(rig,'Tester housing',[-.12,.15,-.06],[2.08,.30,.62],dark)
    box(rig,'Cell well',[-.69,.29,.09],[.47,.04,.36],metal)
    for(const x of [-.83,-.55]) cylinder(rig,'Terminal',[x,.34,.11],.045,.05,copper)
    anchor(rig,'Cell_Socket',[-.69,.37,.10])
    addMonitor(rig,[.29,.54,-.06],.91,.39)
  }
  if(id==='thermal') {
    cylinder(rig,'Tank foot',[-.32,.067,0],.34,.13,dark)
    cylinder(rig,'Water tank',[-.32,.43,0],.285,.69,copper)
    const lid=anchor(rig,'Tank_Lid',[-.32,.789,-.24])
    cylinder(lid,'Tank lid',[0,0,.235],.301,.048,metal)
    box(lid,'Lid bar',[0,.036,.36],[.18,.033,.036],teal)
    const probe=anchor(rig,'Thermocouple',[-.13,.87,.14])
    cylinder(probe,'Probe shaft',[0,-.09,0],.012,.25,metal)
    cylinder(probe,'Probe grip',[0,.052,0],.03,.084,teal)
    const jacket=new T.Mesh(new T.CylinderGeometry(.31,.31,.59,32,1,true,0,5.44),new T.MeshStandardMaterial({color:'#7b9a9c',metalness:.22,roughness:.68,side:T.DoubleSide}))
    jacket.name='Insulation_Jacket';jacket.position.set(-.32,1.01,0);rig.add(jacket)
    box(jacket,'Jacket grip',[.17,0,.28],[.13,.10,.08],teal)
    addMonitor(rig,[.64,.35,.08],.67,.38)
  }
  return rig
}

export function controlPlate(root:T.Object3D,point:T.Vector3,label:string,min:number,max:number){
  const canvas=document.createElement('canvas')
  canvas.width=192;canvas.height=156
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#243639';ctx.fillRect(0,0,192,156)
  ctx.strokeStyle='#829996';ctx.lineWidth=2;ctx.strokeRect(2,2,188,152)
  ctx.fillStyle='#e1f0e8';ctx.textAlign='center';ctx.font='600 20px system-ui'
  ctx.fillText(label,96,147,176)
  for(let i=0;i<=12;i++) {
    const angle=-Math.PI*.68+i*Math.PI*1.36/12
    const inner=i%3===0?46:51
    ctx.strokeStyle=i%3===0?'#b8ddd1':'#608580'
    ctx.beginPath();ctx.moveTo(96+inner*Math.sin(angle),70-inner*Math.cos(angle))
    ctx.lineTo(96+56*Math.sin(angle),70-56*Math.cos(angle));ctx.stroke()
  }
  ctx.font='14px ui-monospace,monospace';ctx.fillStyle='#adc5c0';ctx.textAlign='left'
  ctx.fillText(String(min),9,118);ctx.textAlign='right';ctx.fillText(String(max),183,118)
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  const plate=new T.Mesh(new T.PlaneGeometry(.136,.110),new T.MeshBasicMaterial({map:texture,toneMapped:false}))
  plate.name=label+' scale';plate.position.copy(point);plate.position.z-=.013
  root.add(plate)
  return plate
}
