import type {Point} from './instruments/types'

function ordered(points:Point[]) {
  const clean=points.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))
  return [...new Map(clean.map(p=>[p.x,p])).values()].sort((a,b)=>a.x-b.x)
}
function at(points:Point[],x:number) {
  for(let j=1;j<points.length;j++) {
    if(x>points[j].x) continue
    const [a,b]=[points[j-1],points[j]]
    return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)
  }
  return points.at(-1)!.y
}
export function sketchFeatures(points:Point[]) {
  const data=ordered(points)
  if(data.length<2) return null
  const first=data[0],last=data.at(-1)!,span=last.x-first.x
  const range=Math.max(1e-6,...data.map(p=>p.y))-Math.min(...data.map(p=>p.y))
  const noise=Math.max(.001,range*.012)
  let rising=0,falling=0
  for(let i=1;i<data.length;i++) {
    const delta=data[i].y-data[i-1].y
    if(delta>noise) rising+=delta
    else if(delta<-noise) falling-=delta
  }
  const q1=at(data,first.x+span*.25),q3=at(data,first.x+span*.75)
  const early=q1-first.y,late=last.y-q3
  const plateau=Math.abs(early)>noise&&Math.abs(late)<Math.abs(early)*.35
  const curvature=range<noise||Math.abs(early-late)<.1*range?'linear':early>late?'concave-down':'concave-up'
  return {start:first,end:last,monotonicity:rising<noise&&falling<noise?'flat':falling<.1*rising?'rising':rising<.1*falling?'falling':'mixed',
    curvature,plateau}
}
export function compareSketch(sketch:Point[],measured:Point[]) {
  const a=ordered(sketch),b=ordered(measured)
  if(a.length<2||b.length<2) return null
  const selected=b.filter(p=>p.x>=a[0].x&&p.x<=a.at(-1)!.x)
  if(!selected.length) return null
  const differences=selected.map(p=>({x:p.x,y:p.y,error:at(a,p.x)-p.y}))
  const worst=differences.reduce((best,next)=>Math.abs(next.error)>Math.abs(best.error)?next:best)
  const rmse=Math.sqrt(differences.reduce((sum,p)=>sum+p.error**2,0)/differences.length)
  return {...worst,rmse}
}
