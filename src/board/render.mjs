import {boardState,geometry} from './live.mjs'

const xml = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

function node(tag, attrs = {}, content = '') {
  return {
    tag, attrs, content, children:[],
    append(...children) {this.children.push(...children)},
    toString() {
      const attributes=Object.entries(this.attrs).map(([key,value])=>` ${key}="${xml(value)}"`).join('')
      return `<${tag}${attributes}>${xml(content)}${this.children.join('')}</${tag}>`
    },
  }
}

function pointsBox(points) {
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1])
  return {x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)}
}

function box(op,axes) {
  if(op.op==='circle')return {x:op.x-op.r,y:op.y-op.r,w:2*op.r,h:2*op.r}
  if(op.op==='rect'||op.op==='axes')return {x:op.x,y:op.y,w:op.w,h:op.h}
  if(op.from&&op.to)return pointsBox([op.from,op.to])
  if(op.op==='path') {
    const coords=op.d.match(/-?\d+(?:\.\d+)?/g)?.map(Number)??[]
    const points=[]
    for(let i=0;i+1<coords.length;i+=2)points.push([coords[i],coords[i+1]])
    return points.length?pointsBox(points):null
  }
  if(op.op==='plot'&&axes.has(op.axes))return box(axes.get(op.axes),axes)
  if(op.op==='graph'&&op.nodes?.length)return pointsBox(op.nodes.map(n=>[n.x,n.y]))
  if(op.op==='write'||op.op==='math'){
    const size=op.size??40, content=op.display??op.text??op.tex
    const w=[...content].length*size*.54
    return {x:op.x-(op.align==='center'?w/2:op.align==='right'?w:0),y:op.y-size*.82,w,h:size}
  }
  return null
}

export function boardFrame(model,time,index,width=1600,height=900,rtl=false) {
  const {visible,camera}=boardState(model,time,index)
  const doc=node('svg',{xmlns:'http://www.w3.org/2000/svg',width,height,viewBox:camera.join(' '),
    'font-family':'DejaVu Sans','direction':rtl?'rtl':'ltr'})
  const defs=node('defs'), base=node('g'), accents=node('g')
  const arrow=node('marker',{id:'arrow',viewBox:'0 0 10 10',refX:8,refY:5,markerWidth:6,markerHeight:6,orient:'auto'})
  arrow.append(node('path',{d:'M0 0 L10 5 L0 10z',fill:'#142631'}))
  defs.append(arrow)
  doc.append(defs,node('rect',{x:camera[0],y:camera[1],width:camera[2],height:camera[3],fill:'#f9fbfc'}),base,accents)
  const axes=new Map(model.segments.flatMap(s=>s.operations).filter(op=>op.op==='axes').map(op=>[op.id,op]))
  const bounds=new Map()
  let clip=0
  const elements=[]
  for(const [id,{op,opacity,reveal,dx,dy}] of visible) {
    if (op.op==='point') continue
    if (op.op==='highlight'||op.op==='ring') {
      const b=bounds.get(op.target)
      if(!b)continue
      const alpha=Math.min(opacity,visible.get(op.target).opacity)
      accents.append(op.op==='highlight'?
        node('rect',{x:b.x-5,y:b.y+b.h*.61,width:b.w+10,height:b.h*.38,rx:8,fill:'#885400',opacity:alpha*.25}):
        node('ellipse',{cx:b.x+b.w/2,cy:b.y+b.h/2,rx:b.w/2+14,ry:b.h/2+13,fill:'none',stroke:'#885400','stroke-width':4,opacity:alpha}))
      bounds.set(id,b)
      if(id&&alpha>0)elements.push({id,kind:op.op,text:op.target,box:b})
      continue
    }
    const b=box(op,axes)
    if(b)bounds.set(id,{...b,x:b.x+dx,y:b.y+dy})
    const group=node('g',{opacity,transform:`translate(${dx} ${dy})`})
    geometry(op,group,axes,'arrow',node)
    if(reveal<1&&b&&op.op!=='axes') {
      const name='ink-'+(++clip), clipping=node('clipPath',{id:name})
      clipping.append(node('rect',{x:b.x+(rtl?b.w*(1-reveal):0)-3,y:b.y-3,width:b.w*reveal+6,height:b.h+6}))
      defs.append(clipping)
      group.attrs['clip-path']=`url(#${name})`
    } else group.attrs.opacity=opacity*reveal
    base.append(group)
    if(id&&b&&opacity>0&&reveal>0)elements.push({id,kind:op.op,text:op.display??op.text??op.tex??op.xlabel??op.id,
      box:bounds.get(id)})
  }
  return {svg:String(doc),elements}
}
