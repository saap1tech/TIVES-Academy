import {readFileSync} from 'node:fs'
import {resolveTimeline} from '../src/board/timeline.mjs'
import {boardFrame} from '../src/board/render.mjs'

const {script,timings,fps=30,width=1600,height=900,timelineOnly=false}=JSON.parse(readFileSync(0,'utf8'))
const model=resolveTimeline(script,timings)
if(timelineOnly)process.stdout.write(JSON.stringify(model))
else {
  // Include only changes in each manifest. The service holds a frame until its next change.
  for (const [index,segment] of model.segments.entries()) {
    const frames=Math.max(1,Math.ceil((segment.end-segment.start)*fps))
    let previous=''
    const output=[]
    const tracked=new Map(), firstSeen=[]
    for(let frame=0;frame<frames;frame++) {
      const {svg,elements}=boardFrame(model,segment.start+frame/fps,index,width,height,script.dir==='rtl')
      const time=frame/fps
      const active=new Set(elements.map(item=>item.id))
      for(const [id,item] of tracked)if(!active.has(id)){item.until=time;tracked.delete(id)}
      for(const item of elements) {
        if(tracked.has(item.id))continue
        const visible={...item,from:time,until:segment.end-segment.start}
        tracked.set(item.id,visible);firstSeen.push(visible)
      }
      if(svg!==previous){output.push({frame,svg});previous=svg}
    }
    const poster=boardFrame(model,segment.end,index,width,height,script.dir==='rtl')
    process.stdout.write(JSON.stringify({id:segment.id,start:segment.start,end:segment.end,frames,images:output,poster,elements:firstSeen})+'\n')
  }
}
