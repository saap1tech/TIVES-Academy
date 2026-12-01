// Fetch up to two clips and schedule their buffers on a shared clock.
export async function speakSentences(lines, voice, context, signal, progress = ()=>{}) {
  if(!voice||!context||context.state!=='running'||signal.aborted||!lines.length)return false
  const slots=new Map()
  const unload=index=>voice({transcript:lines[index]},signal).then(async payload=>{
    if(!payload)return null
    return context.decodeAudioData(await payload.arrayBuffer())
  }).catch(()=>null)
  const nodes=new Map()
  const timers=[]
  const stop=()=>{
    for(const id of timers)clearTimeout(id)
    for(const node of nodes.keys())try{node.stop()}catch{}
  }
  signal.addEventListener('abort',stop,{once:true})
  for(let i=0;i<Math.min(2,lines.length);i++)slots.set(i,unload(i))
  let end=context.currentTime+.035, completed=false
  try{
    for(let i=0;i<lines.length&&!signal.aborted;i++){
      const buffer=await slots.get(i)
      slots.delete(i)
      if(i+2<lines.length&&!signal.aborted)slots.set(i+2,unload(i+2))
      if(!buffer||signal.aborted)break
      const source=context.createBufferSource()
      source.buffer=buffer;source.connect(context.destination)
      const started=Math.max(context.currentTime+.018,end)
      end=started+buffer.duration
      const done=new Promise(resolve=>source.onended=()=>{nodes.delete(source);resolve()})
      nodes.set(source,done)
      timers.push(setTimeout(()=>{if(!signal.aborted)progress(i)},(started-context.currentTime)*1000))
      source.start(started)
      completed=true
    }
    await Promise.all(nodes.values())
    return completed
  }finally{signal.removeEventListener('abort',stop);stop()}
}
