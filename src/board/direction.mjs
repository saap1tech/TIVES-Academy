const INK = new Set(['write','math','line','arrow','circle','rect','path','axes','plot','graph','bars','callout'])
const SIGNALS = new Set(['highlight','ring','point','widget'])
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function teacherDirection(segment, time, state) {
  if (state.coach) return {
    key:'coach-'+state.coach,
    action:state.coach,
    op:state.coach==='observe'?segment.operations.findLast(op=>op.op==='widget'&&op.start<=time):undefined,
  }
  if (!state.playing) {
    return {key:segment.id+'-waiting', action:state.question ? 'invite' : 'listen'}
  }
  const detail = segment.operations.findLast(op => (
    op.start<=time && time<=op.end+.58 && (INK.has(op.op)||SIGNALS.has(op.op))
  ))
  // A near-future mark can explain a move to the board, but cannot interrupt active ink.
  const incoming = !detail && segment.operations.find(op => (
    op.start>time && op.start-time<=.70 && (INK.has(op.op)||SIGNALS.has(op.op))
  ))
  const op = detail || incoming
  if (op) {
    const action = incoming ? 'approach' : INK.has(op.op) ? 'write' : 'point'
    const progress = clamp((time-op.start)/Math.max(.12,op.end-op.start), 0, 1)
    return {key:segment.id+'-'+op.start+'-'+action, action, op, progress, speaking:true}
  }
  if (state.welcome) return {key:'welcome',action:'welcome',speaking:true}
  const action = /[?؟]\s*$/u.test(state.caption) ? 'invite' : state.sentence % 2 ? 'compare' : 'explain'
  return {key:segment.id+'-'+state.sentence+'-'+action,action,speaking:true}
}

export function teacherMark(target, obstacles, rtl = false) {
  const edge = rtl ? .10 : .90
  if (!target) return edge
  const mirror = x => rtl ? 1-x : x
  const candidates = [.60,.69,.76,.83,.90,.94].map(mirror)
  const preferred = clamp(target.x + (rtl ? -.16 : .16), mirror(rtl ? .94 : .60), mirror(rtl ? .60 : .94))
  function score(x) {
    const near = Math.abs(x-preferred)
    let cover = 0
    for (const r of obstacles) {
      const w = Math.max(0,Math.min(x+.078,r.right)-Math.max(x-.078,r.left))
      const h = Math.max(0,Math.min(.94,r.bottom)-Math.max(.52,r.top))
      cover += w*h
    }
    return near+12*cover
  }
  return candidates.reduce((best, x) => score(x) < score(best) ? x : best, edge)
}
