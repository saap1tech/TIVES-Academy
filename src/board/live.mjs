const NS = 'http://www.w3.org/2000/svg'
const COLORS = {ink:'#142631', teal:'#00786d', amber:'#885400', coral:'#b34335', muted:'#52636e'}
const SOFT_BG = {ink:'#f1f5f9', teal:'#f0fdfa', amber:'#fffbeb', coral:'#fef2f2', muted:'#f8fafc'}
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const fraction = (op, time) => op.end > op.start ? clamp((time - op.start) / (op.end - op.start), 0, 1) : 1
const easeInOut = p => p < .5 ? 4 * p * p * p : 1 - ((-2 * p + 2) ** 3) / 2

export function formatMath(tex = '') {
  return String(tex)
    .replace(/\\hat\{([a-zA-Z])\}/g, (_, c) => c === 'y' ? 'ŷ' : c + '\u0302')
    .replace(/\\bar\{([a-zA-Z])\}/g, '$1\u0304')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\nabla/g, '∇').replace(/\\partial/g, '∂').replace(/\\sum/g, '∑').replace(/\\int/g, '∫')
    .replace(/\\eta/g, 'η').replace(/\\theta/g, 'θ').replace(/\\sigma/g, 'σ').replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β').replace(/\\lambda/g, 'λ').replace(/\\mu/g, 'μ').replace(/\\pi/g, 'π')
    .replace(/\\Delta/g, 'Δ').replace(/\\infty/g, '∞').replace(/\\pm/g, '±')
    .replace(/\\leq/g, '≤').replace(/\\geq/g, '≥').replace(/\\neq/g, '≠').replace(/\\approx/g, '≈')
    .replace(/\\rightarrow|\\to/g, '→').replace(/\\leftarrow/g, '←').replace(/\\in\b/g, '∈')
    .replace(/\\cdot/g, '·').replace(/\\times/g, '×').replace(/\\,|\\;|\\!/g, ' ')
    .replace(/\^2\b/g, '²').replace(/\^3\b/g, '³').replace(/\^\{([^}]+)\}/g, '^($1)')
    .replace(/_\{([^}]+)\}/g, '_$1').replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\s+/g, ' ').trim()
}

export function element(tag, attrs = {}, content) {
  const el = document.createElementNS(NS, tag)
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (content !== undefined) el.textContent = content
  return el
}

export function xy(axes, x, y) {
  return [
    axes.x + (x - axes.xr[0]) / (axes.xr[1] - axes.xr[0]) * axes.w,
    axes.y + (axes.yr[1] - y) / (axes.yr[1] - axes.yr[0]) * axes.h
  ]
}
export const mse = (points, w, b) => points.reduce((sum, [x,y]) => sum+(y-w*x-b)**2, 0) / points.length

export function plotFunction(expr) {
  // The current course drafts use affine functions and one step. Treat their text as data.
  const s = expr.replace(/\s/g, '').replaceAll('z', 'x').replaceAll('−', '-')
  const number = '([+-]?\\d+(?:\\.\\d+)?)'
  const step = s.match(new RegExp('^x>' + number + '\\?' + number + ':' + number + '$'))
  if (step) return x => x > Number(step[1]) ? Number(step[2]) : Number(step[3])
  const affine = s.match(new RegExp('^([+-]?(?:\\d+(?:\\.\\d+)?\\*)?)x(?:([+-]\\d+(?:\\.\\d+)?))?$'))
  if (affine) {
    const slope = affine[1].replace('*','')
    return x => (slope === '-' ? -1 : slope === '' || slope === '+' ? 1 : Number(slope))*x + Number(affine[2] || 0)
  }
  const reverse = s.match(new RegExp('^' + number + '([+-])x$'))
  if (reverse) return x => Number(reverse[1]) + (reverse[2] === '+' ? x : -x)
  return null
}

const path = (points) => points.map(([x,y], i) => (i === 0 ? 'M' : 'L') + x + ' ' + y).join(' ')

export function drawAxes(a, group, make = element) {
  for (let i=0; i<=5; i++) {
    const x = a.x+a.w*i/5, y=a.y+a.h*i/5
    group.append(
      make('line', {x1:x, x2:x, y1:a.y, y2:a.y+a.h, stroke:'#dce4e9', 'stroke-width':2}),
      make('line', {x1:a.x,x2:a.x+a.w,y1:y,y2:y,stroke:'#dce4e9', 'stroke-width':2}),
      make('text', {x,y:a.y+a.h+32,'text-anchor':'middle',fill:COLORS.muted,'font-size':23}, Number((a.xr[0]+(a.xr[1]-a.xr[0])*i/5).toPrecision(3))),
      make('text', {x:a.x-10,y:y+8,'text-anchor':'end',fill:COLORS.muted,'font-size':23}, Number((a.yr[1]-(a.yr[1]-a.yr[0])*i/5).toPrecision(3)))
    )
  }
  const axes = path([[a.x,a.y],[a.x,a.y+a.h],[a.x+a.w,a.y+a.h]])
  group.append(make('path',{d:axes,fill:'none',stroke:COLORS.muted,'stroke-width':3}),
    make('text',{x:a.x+a.w/2,y:a.y+a.h+66,fill:COLORS.ink,'font-size':27,'text-anchor':'middle'},a.xlabel||''),
    make('text',{x:a.x,y:a.y-17,fill:COLORS.ink,'font-size':27},a.ylabel||''))
}

export function geometry(op, group, axes, marker, make = element) {
  const color = COLORS[op.color] || COLORS.ink
  const stroke = {
    fill:'none',stroke:color,'stroke-width':op.width??5,'stroke-linecap':'round','stroke-linejoin':'round',
    ...(op.dashed?{'stroke-dasharray':'10 8'}:{})
  }
  const {x,y} = op
  switch (op.op) {
    case 'write':
    case 'math': {
      const text = op.display ?? op.text ?? formatMath(op.tex)
      group.append(make('text',{x,y,fill:color,'font-size':op.size ?? 40,
        'text-anchor':({center:'middle',right:'end'})[op.align] || 'start',
        class:op.op==='math'?'board-equation':'board-ink'},text))
      break
    }
    case 'line':
    case 'arrow':
      group.append(make('path',{...stroke, d:path([op.from,op.to]),...(op.op==='arrow'?{'marker-end':`url(#${marker})`}:{})}))
      break
    case 'circle':
      group.append(make('circle',{...stroke,cx:x,cy:y,r:op.r,fill:COLORS[op.fill]||'none',...(op.fillOpacity!=null?{'fill-opacity':op.fillOpacity}:{})}))
      break
    case 'rect':
      group.append(make('rect',{...stroke,x,y,width:op.w,height:op.h,rx:op.rx??10,fill:COLORS[op.fill]||'none',...(op.fillOpacity!=null?{'fill-opacity':op.fillOpacity}:{})}))
      break
    case 'callout': {
      const bg = SOFT_BG[op.color] || SOFT_BG.teal
      group.append(
        make('rect',{x,y,width:op.w,height:op.h,rx:14,fill:bg,stroke:'#dbe4ea','stroke-width':2}),
        make('rect',{x,y,width:9,height:op.h,rx:4,fill:color}),
        make('text',{x:x+26,y:y+42,fill:color,'font-size':26,'font-weight':'700',class:'board-ink'},op.title)
      )
      const body = String(op.body ?? '').trim()
      if (body) {
        const maxChars = Math.max(22, Math.floor((op.w - 44) / 14))
        const words = body.split(/\s+/)
        const lines = []
        let line = ''
        for (const w of words) {
          if ((line + ' ' + w).trim().length > maxChars && line) { lines.push(line); line = w }
          else line = (line + ' ' + w).trim()
        }
        if (line) lines.push(line)
        lines.slice(0, 3).forEach((ln, idx) => {
          group.append(make('text',{x:x+26,y:y+82+idx*34,fill:COLORS.ink,'font-size':25,class:'board-ink'},ln))
        })
      }
      break
    }
    case 'bars': {
      const items = op.items ?? []
      const maxVal = Math.max(1e-6, ...items.map(it => Math.abs(Number(it.value) || 0)))
      const rowH = Math.min(72, Math.floor((op.h - 24) / Math.max(1, items.length)))
      const labelW = Math.min(200, Math.floor(op.w * 0.34))
      const trackW = Math.max(120, op.w - labelW - 95)
      const palette = [COLORS.teal, COLORS.ink, COLORS.amber, COLORS.coral, COLORS.muted]
      items.forEach((it, idx) => {
        const ry = y + 12 + idx * rowH
        const bh = Math.max(24, rowH - 22)
        const frac = clamp((Number(it.value) || 0) / maxVal, 0, 1)
        const fill = COLORS[it.color] || palette[idx % palette.length]
        group.append(
          make('text',{x:x+labelW-14,y:ry+bh*0.72,'text-anchor':'end',fill:COLORS.ink,'font-size':23,class:'board-ink'},String(it.label ?? '').slice(0,22)),
          make('rect',{x:x+labelW,y:ry,width:trackW,height:bh,rx:8,fill:'#e8eff3'}),
          make('rect',{x:x+labelW,y:ry,width:Math.max(8, frac*trackW),height:bh,rx:8,fill,'data-bar-w':String(Math.max(8, frac*trackW))}),
          make('text',{x:x+labelW+trackW+14,y:ry+bh*0.72,fill:COLORS.muted,'font-size':22,class:'board-ink'},it.display ?? String(it.value))
        )
      })
      break
    }
    case 'path':
      group.append(make('path',{...stroke,d:op.d}))
      break
    case 'axes':
      drawAxes(op,group,make)
      break
    case 'plot': {
      const a=axes.get(op.axes)
      if (!a) break
      let rows=op.segments ?? [op.points ?? []]
      const fn=op.fn ? plotFunction(op.fn) : null
      if (fn) rows=[Array.from({length:100},(_,i)=>{
        const value=a.xr[0]+(a.xr[1]-a.xr[0])*i/99
        return [value,fn(value)]
      })]
      for (const points of rows) {
        const mapped=points.map(([px,py])=>xy(a,px,clamp(py,...a.yr)))
        if (op.style==='dots') group.append(...mapped.map(([cx,cy])=>make('circle',{cx,cy,r:7.5,fill:color})))
        else if(mapped.length) group.append(make('path',{...stroke,d:path(mapped)}))
      }
      break
    }
    case 'graph': {
      const nodes=new Map((op.nodes ?? []).map(node=>[node.id,node]))
      for (const edge of op.edges ?? []) {
        const from=nodes.get(edge.from ?? edge[0]),to=nodes.get(edge.to ?? edge[1])
        if (from&&to) group.append(make('path',{...stroke,d:path([[from.x,from.y],[to.x,to.y]])}))
      }
      for (const node of nodes.values()) group.append(make('circle',{...stroke,cx:node.x,cy:node.y,r:node.r??20}),
        make('text',{x:node.x,y:node.y+7,fill:color,'text-anchor':'middle','font-size':22},node.label??node.id))
      break
    }
  }
}

const DECORATIONS = new Set(['highlight', 'ring', 'point'])

export function boardState(lesson, time, cut = lesson.segments.length - 1, reduced = false) {
  const visible = new Map()
  let camera = [0, 0, 1600, 900], widget = null

  for (const segment of lesson.segments.slice(0, cut + 1)) {
    if (segment.start > time) break
    if (segment.keep) {
      const kept = new Set(segment.keep)
      for (const key of visible.keys()) if (!kept.has(key)) visible.delete(key)
      if (widget && !kept.has(widget.id)) widget = null
    }
    for (const op of segment.operations) {
      if (op.start > time) break
      const p = reduced ? 1 : fraction(op, time)
      if (op.op === 'widget') {
        widget = op
      } else if (op.op === 'camera') {
        const zoom = clamp(op.zoom ?? 1, 1, 4)
        const targetCam = [op.x, op.y, 1600 / zoom, 900 / zoom]
        const t = easeInOut(p)
        camera = camera.map((v, i) => v + (targetCam[i] - v) * t)
      } else if (op.op === 'erase' || op.op === 'fade') {
        if (widget && (op.target === 'all' || widget.id === op.target)) widget = null
        const ids = op.target === 'all' ? visible.keys() : [op.target]
        for (const id of ids) {
          const mark = visible.get(id)
          if (p >= 1) visible.delete(id)
          else if (mark) mark.opacity *= 1 - p
        }
      } else if (op.op === 'move') {
        const mark = visible.get(op.target)
        if (mark) {
          mark.dx += (op.dx ?? 0) * p
          mark.dy += (op.dy ?? 0) * p
        }
      } else if (op.op !== 'point' || (time <= op.end && !reduced)) {
        const key = op.id ?? op
        visible.set(key, {op, reveal: p, opacity: DECORATIONS.has(op.op) ? p : 1, dx: 0, dy: 0})
      }
    }
  }

  // Marks attached to deleted ink must disappear too, including marks on other marks.
  for (const [key, {op}] of visible) {
    if (DECORATIONS.has(op.op) && !visible.has(op.target)) visible.delete(key)
  }
  return {visible, widget, camera}
}

export function mountBoard(svg, lesson, onAsk) {
  const marker = 'arrow-' + Math.random().toString(36).slice(2)
  const defs = element('defs')
  const arrow = element('marker', {id:marker,viewBox:'0 0 10 10',refX:8,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'})
  arrow.append(element('path', {d:'M0 0 L10 5 L0 10z',fill:'context-stroke'}))
  defs.append(arrow)
  const base = element('g',{'data-layer':'ink'}), decor = element('g',{'data-layer':'ink'}), interactive = element('g')
  const teachingDot=element('circle',{r:7,fill:'#00668b',stroke:'#fff','stroke-width':2.5,'pointer-events':'none',visibility:'hidden'})
  svg.append(defs, base, decor, interactive, teachingDot)
  svg.addEventListener('click', event => {
    const target = event.target.closest('[data-ink]')
    if (target) onAsk?.(target.dataset.ink)
  })
  const ops = lesson.segments.flatMap(item => item.operations)
  const axes = new Map(ops.filter(op => op.op === 'axes').map(op => [op.id, op]))
  const groups = new Map()
  const wipes = new Map()
  const lengths = new WeakMap()
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const bounds = new Map()
  function draw(time, cut) {
    const {visible, widget, camera} = boardState(lesson, time, cut, media.matches)
    bounds.clear()
    decor.replaceChildren()
    for (const [id, group] of groups) if (!visible.has(id)) group.remove()
    for (const [id, mark] of visible) {
      const {op, opacity, reveal, dx, dy} = mark
      if (!DECORATIONS.has(op.op)) {
        if (!groups.has(id)) {
          const group = element('g', {'data-ink':op.display ?? op.text ?? op.tex ?? op.id})
          geometry(op, group, axes, marker)
          groups.set(id, group)
          if (op.op === 'write' || op.op === 'math') {
            const clipId = marker + '-ink-' + groups.size
            const clip = element('clipPath', {id:clipId})
            const wipe = element('rect')
            clip.append(wipe)
            defs.append(clip)
            wipes.set(id, {clipId, wipe})
          }
          if (['line','arrow','path','circle','rect','plot'].includes(op.op)) {
            for (const stroke of group.querySelectorAll('[stroke]')) stroke.setAttribute('pathLength', '1')
          }
        }
        const group = groups.get(id)
        if (group.parentNode !== base) base.append(group)
        group.setAttribute('opacity', wipes.has(id) || group.querySelector('[pathLength]') ? opacity : opacity * reveal)
        group.setAttribute('transform', `translate(${dx} ${dy})`)
        const box = group.getBBox()
        const animation = wipes.get(id)
        if (animation) {
          if (reveal < 1) {
            animation.wipe.setAttribute('x', box.x + (svg.closest('[dir="rtl"]') ? (1-reveal)*box.width : 0))
            animation.wipe.setAttribute('y', box.y-2)
            animation.wipe.setAttribute('width', reveal*box.width)
            animation.wipe.setAttribute('height', box.height+4)
            group.setAttribute('clip-path', `url(#${animation.clipId})`)
          } else group.removeAttribute('clip-path')
        }
        for (const bar of group.querySelectorAll('[data-bar-w]')) {
          const fullW = Number(bar.getAttribute('data-bar-w')) || 0
          bar.setAttribute('width', (fullW * easeInOut(reveal)).toFixed(1))
        }
        for (const stroke of group.querySelectorAll('[pathLength]')) {
          if (reveal < 1) {
            stroke.setAttribute('stroke-dasharray','1 1')
            stroke.setAttribute('stroke-dashoffset',1-reveal)
          } else {
            stroke.removeAttribute('stroke-dasharray')
            stroke.removeAttribute('stroke-dashoffset')
          }
        }
        bounds.set(id, {x:box.x + dx, y:box.y + dy, width:box.width, height:box.height})
        continue
      }
      const box = bounds.get(op.target)
      if (!box) continue
      const color = COLORS[op.color] ?? COLORS.amber
      const alpha = Math.min(opacity, visible.get(op.target).opacity)
      if (op.op === 'highlight') decor.append(element('rect', {x:box.x-5,y:box.y+box.height*.61,width:box.width+10,height:box.height*.38,rx:8,fill:color,opacity:.25*alpha}))
      else decor.append(element('ellipse', {cx:box.x+box.width/2,cy:box.y+box.height/2,rx:box.width/2+14,ry:box.height/2+13,stroke:color,'stroke-width':4,opacity:alpha,fill:'none'}))
      bounds.set(id, box)
    }
    svg.setAttribute('viewBox', camera.join(' '))
    return widget
  }
  return {draw, interactive, axes, box(id) {return bounds.get(id)}, inkBounds() {return [...bounds.values()]},
    strokeTip(id,progress) {
      const group=groups.get(id)
      if(!group?.isConnected)return null
      const stroke=group.querySelector('[pathLength]')
      let point
      if(stroke){
        if(!lengths.has(stroke))lengths.set(stroke,stroke.getTotalLength())
        point=stroke.getPointAtLength(progress*lengths.get(stroke))
      }else{
        const dots=group.querySelectorAll('circle')
        if(!dots.length)return null
        const dot=dots[Math.round(progress*(dots.length-1))]
        point=new DOMPoint(dot.cx.baseVal.value,dot.cy.baseVal.value)
      }
      return point.matrixTransform(group.transform.baseVal.getItem(0).matrix)
    },
    highlight(point) {
      teachingDot.setAttribute('visibility',point?'visible':'hidden')
      if(point){teachingDot.setAttribute('cx',point.x);teachingDot.setAttribute('cy',point.y)}
    }
  }
}
