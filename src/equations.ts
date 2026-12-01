import {grapheneModel, grapheneCoverage, aldModel} from './deposition'
import {moduleIV, tank, dischargeCurve, windPower, rotorCp} from './energy'
import reflections from './reflections.json'
import bands from './bands.json'
const trace=(start:number,end:number,n:number,fn:(x:number)=>number)=>Array.from({length:n},(_,i)=>{const x=start+(end-start)*i/(n-1);return {x,y:fn(x)}})
const lor=(x:number,c:number,w:number)=>1/(1+((x-c)/(w/2))**2)
const graphene=(temp:number,time:number,gas=8)=>grapheneModel({growthC:temp,time_min:time,ch4_sccm:gas,h2_sccm:40,annealed:true})
function signal(title:string,value:number,unit:string,xlabel:string,ylabel:string,points:{x:number,y:number}[]){return {title,value,unit,xlabel,ylabel,points}}
export function calculate(id:string,a:number,b:number, growthMinutes=22, methane=8, hydrogen=40, displacement=0){
  if(id==='cvd'){
    const g=grapheneModel({growthC:a,time_min:b,ch4_sccm:methane,h2_sccm:hydrogen,annealed:true})
    return signal('Surface coverage',g.coverage*100,'%', 'Growth time · min','Coverage · %',trace(0,b,100,t=>100*grapheneCoverage(a,t,methane/Math.max(1,hydrogen))))
  }
  if(id==='raman'){
    const g=graphene(a,growthMinutes,b)
    return signal('2D / G ratio',g.i2dOverIg,'','Raman shift · cm⁻¹','Intensity · a.u.',g.raman)
  }
  if(id==='ald'){
    const thickness=(cycles:number)=>aldModel({cycles,temperatureC:200,tmaPulse_s:b/1000,h2oPulse_s:.15,purge1_s:5,purge2_s:5,surface:'native_oxide'}).thickness_nm
    return signal('Film thickness',thickness(a),'nm','Cycles','Thickness · nm',trace(0,a,Math.max(2,a+1),n=>thickness(Math.round(n))))
  }
  if(id==='xrd'){
    return signal('Peak width (101)', xrdWidth(36.26138,a,b).fwhm,'°','Diffraction angle 2θ · °','Relative intensity · %',trace(25,75,1501,x=>xrdIntensity(x,a,b,displacement)))
  }
  if(id==='uvvis'){
    const pts=trace(270,650,381,nm=>reflectance(nm,a,b))
    return signal('Gap wavelength',1239.84193/a,'nm','Wavelength · nm','Reflectance · %',pts)
  }
  if(id==='ftir'){
    const trans=(x:number)=>infraredTransmission(x,a,b)
    return signal('O–H transmittance',trans(3420),'%','Wavenumber · cm⁻¹','Transmittance · %',trace(4000,400,901,trans))
  }
  if(id==='sem'){
    const sg=1.35,s=Math.log(sg)
    return signal('Field of view',127e6/(b*1000),'nm','Diameter · nm','Relative frequency',trace(2,250,210,x=>Math.exp(-.5*(Math.log(x/a)/s)**2)/(x*s)))
  }
  if(id==='solar'){
    const r=moduleIV({G:a,Tc:25,Rs:.3,Rsh:800,shade:b/100})
    return signal('Peak power',r.mpp.p,'W','Voltage · V','Power · W',r.points.map(p=>({x:p.v,y:p.p})))
  }
  if(id==='wind'){
    const power=(v:number)=>windPower(v,12,rotorCp(7,b))/1000
    return signal('Rotor power',power(a),'kW','Wind speed · m/s','Power · kW',trace(0,15,100,power))
  }
  if(id==='battery'){
    const r=dischargeCurve('lfp',a)
    return signal('Terminal voltage',r.pts[Math.round(b)].y,'V','Capacity discharged · Ah','Terminal voltage · V',r.pts)
  }
  const t=tank('water',1,85,25,b)
  return signal('Water temperature',t.tempAfter(a),'°C','Storage time · d','Temperature · °C',trace(0,a,120,t.tempAfter))
}

export const zincite = reflections.map(([angle, height], i) => ({
  angle, height, label: ['100','002','101','102','110','103','200','112','201','004'][i]
}))

export function xrdWidth(angle: number, sizeNm: number, strainPercent = 0) {
  const th = angle * Math.PI / 360
  const lorentz = .9 * 1.540562 / (sizeNm * 10 * Math.cos(th)) * 180 / Math.PI
  const tg = Math.tan(th)
  const gaussian = Math.sqrt(.004 * tg ** 2 - .002 * tg + .003 + (4 * strainPercent / 100 * tg * 180 / Math.PI) ** 2)
  const fwhm = .5346 * lorentz + Math.sqrt(.2166 * lorentz ** 2 + gaussian ** 2)
  const r = lorentz / fwhm
  return {fwhm, eta: Math.min(1, 1.36603*r - .47719*r*r + .11116*r*r*r)}
}

export function displacementShift(angle: number, heightMm: number) {
  return -2 * heightMm * Math.cos(angle * Math.PI / 360) / 240 * 180 / Math.PI
}

export function xrdIntensity(x: number, sizeNm: number, strainPercent: number, heightMm: number) {
  return zincite.reduce((sum, {angle, height}) => {
    const {fwhm, eta} = xrdWidth(angle, sizeNm, strainPercent)
    const u = (x - angle - displacementShift(angle, heightMm)) / (fwhm / 2)
    return sum + height * (eta / (1 + u*u) + (1-eta) * Math.exp(-Math.LN2*u*u))
  }, 0)
}

export function scherrerSize(width: number, angle: number, strainPercent: number) {
  let low = 1, high = 1000
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2
    if (xrdWidth(angle, mid, strainPercent).fwhm > width) low = mid
    else high = mid
  }
  return (low + high) / 2
}

export {grapheneCoverage, grapheneModel} from './deposition'
export {windPower} from './energy'

export function reflectance(nm:number,gap:number,tail:number) {
  const e=1239.84193/nm,eu=tail/1000
  let k=0,n=0
  for(let i=-32;i<=32;i++) {
    const de=i*eu/4,w=Math.exp(-Math.abs(i)/4)
    k+=w*Math.sqrt(Math.max(0,e-de-gap))/(e-de)
    n+=w
  }
  const F=15*(k/n/(Math.sqrt(.3)/(gap+.3))+.008*Math.exp(-.5*((e-2.95)/.35)**2))/1.33+.006
  return 100/(1+F+Math.sqrt(F*F+2*F))
}

export function infraredTransmission(x:number,hydration:number,residue:number) {
  const amps:Record<string,number>={OH:.15+.6*hydration/100,water:.3+.7*hydration/100,
    organic:residue/100,acetate:residue/100,ZnO:1,ZnO_defect:.08}
  return 100*10**-(.03+.00002*(x-400)+bands.reduce((s,row)=>
    s+.5*Number(row[4])*(amps[String(row[3])]||0)*lor(x,Number(row[0]),Number(row[1])),0))
}
