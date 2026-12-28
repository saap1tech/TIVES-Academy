// The player and bake pipeline can consume the same resolved schedule.
const MARKER = /\[#([a-zA-Z0-9_-]+)\]/g
const PALETTE = new Set(['ink', 'teal', 'amber', 'coral', 'muted'])
const DEFAULT_SECONDS = Object.freeze({
  write: 0.65, math: 0.7, line: 0.3, arrow: 0.4,
  circle: 0.5, rect: 0.5, path: 0.6, axes: 0.7, plot: 0.55, graph: 0.7,
  bars: 0.75, callout: 0.55,
  highlight: 0.3, ring: 0.35, move: 0.4, fade: 0.35, erase: 0.35,
  camera: 0.55, point: 0.25, widget: 0
})
const WITHOUT_ID = new Set(['move', 'fade', 'erase', 'camera', 'point'])
const REQUIRED_TARGET = new Set(['point', 'ring', 'highlight', 'fade', 'move', 'erase'])
const CHECK_TYPES = new Set(['mcq', 'multi', 'numeric', 'order', 'sketch', 'open'])
const validId = value => typeof value === 'string' && /^[\w-]+$/.test(value)
const finite = Number.isFinite

export function narration(source) {
  if (typeof source !== 'string') throw new TypeError('Narration must be text')
  const markers = new Map()
  let transcript = ''
  let end = 0
  for (const match of source.matchAll(MARKER)) {
    transcript += source.slice(end, match.index)
    const id = '#' + match[1]
    if (markers.has(id)) throw new Error('Duplicate narration marker ' + id)
    markers.set(id, transcript.replace(/\s+/g, '').length)
    end = match.index + match[0].length
  }
  transcript = (transcript + source.slice(end)).replace(/\s+/g, ' ').trim()
  const length = Math.max(1, transcript.replace(/\s+/g, '').length)
  for (const [id, offset] of markers) markers.set(id, offset / length)
  return {transcript, markers}
}

function uniqueIds(items, kind) {
  const seen = new Set()
  for (const item of items) {
    if (!validId(item.id) || seen.has(item.id)) throw new Error('Invalid or duplicate ' + kind + ' ID ' + item.id)
    seen.add(item.id)
  }
  return seen
}

function point(value, maxX = 1600, maxY = 900) {
  return Array.isArray(value) && value.length === 2 &&
    value.every(finite) && value[0] >= 0 && value[0] <= maxX && value[1] >= 0 && value[1] <= maxY
}

function range(value) {
  return Array.isArray(value) && value.length === 2 && value.every(finite) && value[0] < value[1]
}

function validateGeometry(op, fail) {
  const {x, y, r, w, h} = op
  if (['write', 'math', 'circle', 'rect', 'axes', 'camera', 'bars', 'callout'].includes(op.op) && !point([x, y])) {
    fail('Origin must be on the 1600 × 900 board')
  }
  if (['line', 'arrow'].includes(op.op) && (!point(op.from) || !point(op.to))) {
    fail('Stroke endpoints must be on the board')
  }
  if (op.op === 'circle' && (!finite(r) || r <= 0 || !point([x - r, y - r]) || !point([x + r, y + r]))) {
    fail('Circle must fit on the board')
  }
  if (['rect', 'axes', 'bars', 'callout'].includes(op.op) && (!finite(w) || !finite(h) || w <= 0 || h <= 0 || !point([x + w, y + h]))) {
    fail('Rectangle must fit on the board')
  }
  if (op.op === 'bars' && (!Array.isArray(op.items) || !op.items.length || op.items.length > 8)) {
    fail('Bars need 1–8 items')
  }
  if (op.op === 'callout' && (typeof op.title !== 'string' || !op.title.trim())) {
    fail('Callout needs a title')
  }
  if (op.op === 'axes' && (!range(op.xr) || !range(op.yr))) fail('Axes need increasing finite bounds')
  if (op.op === 'write' && (typeof op.text !== 'string' || !op.text.trim() || op.text.length > 180)) {
    fail('Write must contain 1–180 characters')
  }
  if (op.op === 'math' && (typeof op.tex !== 'string' || !op.tex.trim() || op.tex.length > 240)) {
    fail('Math must contain 1–240 characters')
  }
  if (op.op === 'path' && (typeof op.d !== 'string' || !op.d.trim())) fail('Path needs SVG path data')
}

function segmentTiming(segment, timing, spoken) {
  const words = spoken.transcript ? spoken.transcript.split(/\s+/).length : 0
  const duration = timing?.duration ?? words / 2.45
  if (!finite(duration) || duration < 0) throw new Error(segment.id + ' has an invalid audio duration')
  const markers = new Map([...spoken.markers].map(([id, fraction]) => [id, fraction * duration]))
  for (const [id, second] of Object.entries(timing?.markers ?? {})) {
    if (!markers.has(id) || !finite(second) || second < 0 || second > duration) {
      throw new Error(segment.id + ' has invalid timing for ' + id)
    }
    markers.set(id, second)
  }
  return {markers, duration}
}

export function resolveTimeline(lesson, timings = {}) {
  const segments = lesson.segments
  if (!Array.isArray(segments) || !segments.length) throw new Error('Lesson requires at least one segment')
  if (!validId(lesson.id)) throw new Error('Invalid lesson ID')
  const segmentIds = uniqueIds(segments, 'segment')
  for (const id of Object.keys(timings)) {
    if (!segmentIds.has(id)) throw new Error('Unknown timing segment ' + id)
  }
  const checks = lesson.checks ?? []
  const checkIds = uniqueIds(checks, 'check')
  for (const check of checks) {
    if (!CHECK_TYPES.has(check.type) || typeof check.prompt !== 'string' || !check.prompt.trim()) {
      throw new Error('Invalid check ' + check.id)
    }
  }

  const objectIds = new Set()
  const resolved = []
  let offset = 0
  for (const segment of segments) {
    const spoken = narration(segment.say)
    const timing = segmentTiming(segment, timings[segment.id], spoken)
    if (!Array.isArray(segment.board)) throw new Error(segment.id + ' needs a board array')
    if (segment.check && !checkIds.has(segment.check)) throw new Error(segment.id + ' references unknown check ' + segment.check)

    if (segment.keep !== undefined && (!Array.isArray(segment.keep) || segment.keep.some(id => !objectIds.has(id)))) {
      throw new Error(segment.id + ' keeps an unknown board object')
    }
    let previousEnd = 0
    let end = timing.duration
    const operations = segment.board.map((op, index) => {
      const fail = message => { throw new Error(lesson.id + '/' + segment.id + ' operation ' + (index + 1) + ': ' + message) }
      if (!op || !Object.hasOwn(DEFAULT_SECONDS, op.op)) fail('Unknown board operation')
      if (op.id !== undefined || !WITHOUT_ID.has(op.op)) {
        if (!validId(op.id) || objectIds.has(op.id)) fail('Invalid or duplicate board ID ' + op.id)
        objectIds.add(op.id)
      }
      if (op.color !== undefined && !PALETTE.has(op.color)) fail('Unknown colour ' + op.color)
      validateGeometry(op, fail)
      const target = op.op === 'plot' ? op.axes : op.op === 'widget' ? op.props?.axes : op.target
      if (op.op === 'plot' || REQUIRED_TARGET.has(op.op) || target !== undefined) {
        const allowAll = ['erase', 'fade'].includes(op.op) && target === 'all'
        if (!allowAll && (target === op.id || !objectIds.has(target))) fail('Unknown board target ' + target)
      }
      if (op.at !== undefined && !timing.markers.has(op.at)) fail('Unknown narration marker ' + op.at)
      const start = op.at === undefined ? previousEnd : timing.markers.get(op.at)
      const duration = op.dur ?? DEFAULT_SECONDS[op.op]
      if (!finite(duration) || duration < 0) fail('Invalid operation duration')
      previousEnd = start + duration
      end = Math.max(end, previousEnd)
      return {...op, start: offset + start, end: offset + previousEnd}
    }).sort((a, b) => a.start - b.start)

    resolved.push({
      id: segment.id, transcript: spoken.transcript, start: offset, end: offset + end,
      audioDuration: timing.duration, operations, keep: segment.keep, check: segment.check, lab: segment.lab
    })
    offset += end
  }
  return {id: lesson.id, duration: offset, segments: resolved}
}
