import {grapheneCoverage} from '../../../deposition'
import {event,within} from '../predicates'
import type {Criterion,Protocol,Step} from '../schema'

const eventStep=(id:string,label:string,station:string,after?:string[]):Step=>({id:id+'-'+station,label,after,done:event(id,station)})
const checkRun=(station:string,label:string):Criterion=>({
  id:'complete-'+station,label,dimension:'Data quality',test:({runs})=>!!runs[station]?.complete&&runs[station].points.length>0
})
const safety=(station:string,key:string,label:string,question:string,unsafe:(value:unknown)=>boolean=()=>true):Criterion=>{
  const locate:NonNullable<Criterion['locate']>=input=>input.log.find(e=>event(key,station)(e,{})&&unsafe(e.value))
  return {id:key,label,dimension:'Critical steps',critical:true,test:i=>!locate(i),locate,question}
}
const cu:Step[]=[
  {id:'load-cvd',label:'Mount copper foil',done:e=>e.station==='cvd'&&e.kind==='place'&&e.key==='socket'},
  {id:'seal-cvd',label:'Seal the tube',after:['load-cvd'],done:e=>e.station==='cvd'&&e.snapshot.state.sealed===true},
  eventStep('gasAdmitted','Admit carrier gas','cvd',['seal-cvd']),
  eventStep('annealed','Complete hydrogen anneal','cvd',['gasAdmitted-cvd']),
  eventStep('measured','Record foil growth','cvd',['annealed-cvd']),
  eventStep('released','Recover the grown foil','cvd',['measured-cvd'])
]
const proofCu:Criterion[]=[
  safety('cvd','gasAdmitted','Evacuate before admitting gas','What was still in the tube?',v=>Number(v)>=1),
  safety('cvd','hotVent','Keep hot foil sealed','What changed during the vent?'),
  {id:'gloves',label:'Gloves before foil contact',dimension:'Safety & PPE',test:i=>!i.log.some(e=>event('bareFoil','cvd')(e,{})),
    locate:i=>i.log.find(e=>event('bareFoil','cvd')(e,{})),question:'How could handling change the spectrum?'},
  checkRun('cvd','Record a complete growth trace')
]
const conditions:Criterion={
  id:'parameters',label:'Meet assigned growth settings',dimension:'Data quality',test:({targets,runs})=>{
    const p=runs.cvd?.parameters
    return !!p&&within(p.meanTemperatureC,targets.setpoint,5)&&within(p.minutes,targets.minutes,0)&&
      within(p.meanHydrogenSccm,40,2)&&within(p.meanMethaneSccm,targets.methane??8,1)
  },question:'Which instrument readings differ from the recipe?'
}
const recordsCu:Protocol['records']=[
  {key:'pressure',label:'Pressure before gas',unit:'kPa',tolerance:.15,truth:i=>{
    const value=i.log.find(e=>event('gasAdmitted','cvd')(e,{}))?.value
    return typeof value==='number'?value:null
  }},
  {key:'temperature',label:'Growth temperature',unit:'°C',tolerance:8,truth:i=>i.runs.cvd?.parameters.meanTemperatureC}
]
const prep:Step[]=[
  {id:'fill-xrd',label:'Load the powder well',done:e=>e.station==='xrd'&&e.kind==='place'&&e.key==='prep'},
  {id:'press-xrd',label:'Press the powder',after:['fill-xrd'],done:e=>e.station==='xrd'&&e.snapshot.state.pressed===true},
  {id:'level-xrd',label:'Level the powder',after:['press-xrd'],done:e=>e.station==='xrd'&&Number(e.snapshot.state.prepHeight??1)<=.06},
  {id:'mount-xrd',label:'Mount the holder',after:['level-xrd'],done:e=>e.station==='xrd'&&e.kind==='place'&&e.key==='socket'},
  eventStep('measured','Complete diffraction scan','xrd',['mount-xrd'])
]
const proofXrd:Criterion[]=[
  safety('xrd','shutterOpenDoor','Close doors before opening shutter','Which door was still open?'),
  safety('xrd','shutterTrip','Leave doors shut during the sweep','What keeps the shutter open?'),
  checkRun('xrd','Record a diffraction pattern'),
  {id:'resolution',label:'Resolve the (101) peak',dimension:'Data quality',test:({runs})=>{
    const r=runs.xrd
    return r?.analysis?.trueFwhm!=null&&r.parameters.step<=.15&&r.parameters.dwell*r.parameters.kv*r.parameters.ma>=130
  }}
]
const recordsXrd:Protocol['records']=[
  {key:'fwhm',label:'Measured (101) FWHM',unit:'°',tolerance:.08,truth:i=>i.runs.xrd?.analysis?.trueFwhm},
  {key:'center',label:'Measured (101) center',unit:'°',tolerance:.12,truth:i=>i.runs.xrd?.value}
]
const cvd:Protocol={
  id:'cvd-01',title:'Monolayer graphene sign-off',tier:3,stations:['cvd'],timeBudget:65*60,
  objective:'Grow graphene on copper with the assigned recipe.',
  params:{setpoint:[960,1020,5],minutes:[8,20,1],methane:[8,12,1]},labels:{setpoint:'Setpoint (°C)',minutes:'Growth (min)',methane:'CH₄ (sccm)'},
  materials:['Copper foil','H₂ 40 sccm','Ar 20 sccm'],
  steps:cu,criteria:[...proofCu,conditions,{
    id:'coverage',label:'Coverage matches this recipe',dimension:'Data quality',test:({runs,targets})=>{
      const measured=runs.cvd?.value??0
      return measured>=100*grapheneCoverage(targets.setpoint,targets.minutes,targets.methane/40)-8
    }
  }],records:recordsCu,
  report:{label:'What can limit growth as coverage rises?',options:['Uncovered copper runs out','The viewport filters the display','The pump changes the timer'],answer:0},
  licence:['cvd']
}
const xrd:Protocol={
  id:'xrd-01',title:'Powder preparation and Scherrer sign-off',tier:3,stations:['xrd'],timeBudget:18*60,
  objective:'Prepare a level ZnO holder and measure the (101) peak.',
  params:{end:[42,50,1]},labels:{end:'Scan endpoint (° 2θ)'},materials:['Any labelled ZnO vial','Glass slide'],
  steps:prep,criteria:[...proofXrd,{
    id:'range',label:'Use the assigned scan endpoint',dimension:'Data quality',test:({targets,runs})=>runs.xrd?.parameters.to===targets.end
  }],records:recordsXrd,report:{label:'What can narrow the (101) peak?',options:['A raised holder','Larger coherent domains','Opening an enclosure door'],answer:1},licence:['xrd']
}
export const protocols:Protocol[]=[cvd,xrd,{
  ...cvd,id:'cvd-raman-01',title:'Grow and verify graphene',tier:4,stations:['cvd','raman'],
  objective:'Reach 95% coverage and 2D/G ≥ 2 within 60 furnace minutes.',
  requires:['cvd'],licence:['raman'],params:{},labels:{},timeBudget:65*60,
  materials:['Copper foil','Raman microscope'],
  steps:[...cu,eventStep('measured','Measure grown foil','raman',['released-cvd'])],
  criteria:[...proofCu,safety('raman','laserPPE','Wear goggles before laser','What stopped the laser?'),checkRun('raman','Acquire a Raman spectrum'),{
    id:'same-foil',label:'Measure the foil you grew',dimension:'Procedure',
    test:({runs})=>!!runs.cvd?.sampleId&&runs.cvd.sampleId===runs.raman?.sampleId
  },{
    id:'target',label:'Meet coverage and spectrum targets',dimension:'Data quality',
    test:({runs,log})=>{
      const heat=log.find(e=>e.station==='cvd'&&e.kind==='set'&&e.key==='setpoint'&&Number(e.value)>200)
      const finish=log.find(e=>event('measured','cvd')(e,{}))
      return (runs.cvd?.value??0)>=95&&(runs.raman?.value??0)>=2&&
        (runs.raman?.analysis?.sharpness??0)>=.75&&!!heat&&!!finish&&finish.sim-heat.sim<=3600
    }
  }],report:{label:'Which Raman bands give the layer indicator?',options:['D and G','D and 2D','2D and G'],answer:2}
},{
  ...xrd,id:'xrd-fault-01',title:'Troubleshoot a shifted diffraction peak',tier:4,requires:['xrd'],licence:undefined,
  objective:'Diagnose and correct the (101) peak shift.',fault:'height',params:{},labels:{},
  criteria:[...proofXrd,{
    id:'corrected',label:'Restore the (101) peak center',dimension:'Data quality',test:({runs})=>within(runs.xrd?.value,36.26,.10),
    locate:i=>i.log.find(e=>event('measured','xrd')(e,{})),question:'Which other peaks moved with (101)?'
  }],report:{label:'What would shift several peaks in one direction?',options:['The holder height changed','More counts were collected','The slit was narrowed'],answer:0}
},{
  ...cvd,id:'cvd-fault-01',title:'Find the source of poor vacuum',tier:4,requires:['cvd'],licence:undefined,
  objective:'Recover a stable base pressure below 1 kPa and grow a film.',fault:'gasket',
  criteria:[...proofCu,conditions,{
    id:'repair',label:'Recover base pressure after the fault',dimension:'Data quality',
    test:({log})=>log.some(e=>event('faultCorrected','cvd')(e,{}))&&log.some(e=>event('vacuum','cvd')(e,{})),
    locate:({log})=>log.find(e=>e.station==='cvd'&&e.snapshot.values.pump>.5&&
      Number(e.snapshot.state.pressure)>=4&&Number(e.snapshot.state.pressure)<=6),question:'What held the pressure above base?'
  }],report:{label:'What explains a stable vacuum plateau above target?',options:['A leak replenishing gas','A shorter growth timer','A wider temperature range'],answer:0}
},{
  ...xrd,id:'unknown-01',title:'Identify Vial X',tier:4,stations:['xrd','uvvis'],requires:['xrd'],licence:['uvvis'],
  objective:'Use diffraction and diffuse reflectance to identify Vial X.',fault:'unknown',params:{},labels:{},materials:['Vial X','White reference'],
  steps:[...prep,eventStep('measured','Measure diffuse reflectance','uvvis',['measured-xrd'])],
  criteria:[...proofXrd,checkRun('uvvis','Record a reflectance spectrum'),{
    id:'same-powder',label:'Measure Vial X at both instruments',dimension:'Procedure',
    test:({runs,requiredSampleId})=>!!requiredSampleId&&requiredSampleId===runs.xrd?.sampleId&&requiredSampleId===runs.uvvis?.sampleId
  }],records:[...recordsXrd,
    {key:'size',label:'Scherrer size',unit:'nm',tolerance:12,truth:i=>i.runs.xrd?.parameters.sizeNm},
    {key:'gap',label:'Optical gap',unit:'eV',tolerance:.18,truth:i=>i.runs.uvvis?.parameters.gap}
  ],report:{label:'Which phase fits the pattern from Vial X?',options:['Graphene','Zincite (ZnO)','Copper metal'],answer:1}
}]
