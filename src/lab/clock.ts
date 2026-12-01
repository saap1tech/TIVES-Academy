export const timeScales=[1,10,60,600,3600] as const
export type TimeScale=typeof timeScales[number]

export class Clock {
  speed:TimeScale=1
  paused=false
  seconds=0
  skipping=false

  advance(realSeconds:number,integrate:(seconds:number)=>void,done=()=>false) {
    if(this.paused) return
    const until=performance.now()+9
    let remaining=this.skipping?28800:Math.min(Math.max(0,realSeconds),1)*this.speed
    while(remaining>0) {
      const dt=Math.min(1,remaining)
      this.seconds+=dt
      integrate(dt)
      remaining-=dt
      if(this.skipping&&(done()||remaining%128===0&&performance.now()>=until)) {
        if(done()) this.skipping=false
        break
      }
    }
  }
}
