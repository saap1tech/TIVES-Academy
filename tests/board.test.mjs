import {strict as assert} from 'node:assert'
import {readFile, readdir} from 'node:fs/promises'
import {test} from 'node:test'
import {narration, resolveTimeline} from '../src/board/timeline.mjs'

const lesson = {
  id: 'fixture',
  checks: [{id: 'c1', type: 'numeric', prompt: 'How many?'}],
  segments: [{
    id: 's1',
    say: 'One [#draw] two [#point] three.',
    board: [
      {op: 'write', id: 'label', at: '#draw', x: 120, y: 200, text: 'Two', dur: .5},
      {op: 'point', target: 'label', at: '#point', dur: 0},
      {op: 'line', id: 'guide', from: [0, 0], to: [150, 200], dur: 2},
    ],
    check: 'c1',
  }, {
    id: 's2', say: 'Now hide it.', board: [{op: 'fade', target: 'label', dur: 1}],
  }],
}

test('resolved narration uses audio cues, carries state between segments and retains tails', () => {
  const plan = resolveTimeline(lesson, {
    s1: {duration: 3, markers: {'#draw': 1, '#point': 2}},
    s2: {duration: 2},
  })
  assert.equal(plan.duration, 6)
  assert.equal(plan.segments[0].transcript, 'One two three.')
  assert.equal(plan.segments[0].check, 'c1')
  assert.deepEqual(plan.segments[0].operations.map(op => [op.op, op.start, op.end]),
    [['write', 1, 1.5], ['point', 2, 2], ['line', 2, 4]])
  assert.equal(plan.segments[1].start, 4)
  assert.equal(plan.segments[1].operations[0].start, 4)
  assert.equal(narration('abc [#here] xyz').markers.get('#here'), .5)
})

test('invalid timelines report broken marks, references and geometry', () => {
  assert.throws(() => resolveTimeline(lesson, {s1: {duration: 2, markers: {'#draw': 6}}}), /invalid timing/)
  assert.throws(() => narration('[#tag] text [#tag]'), /Duplicate narration marker/)
  for (const [change, error] of [
    [{at: '#missing'}, /Unknown narration marker/],
    [{x: 2400}, /Origin must be on/],
    [{op: 'point', target: 'unknown'}, /Unknown board target/],
  ]) {
    const broken = structuredClone(lesson)
    Object.assign(broken.segments[0].board[0], change)
    assert.throws(() => resolveTimeline(broken), error)
  }
})

test('all four course manuscripts resolve with estimated audio timing', async () => {
  const courses = new URL('../courses/', import.meta.url)
  let count = 0
  for (const folder of (await readdir(courses, { withFileTypes: true })).filter(file => file.isDirectory())) {
    const directory = new URL(folder.name + '/lessons/', courses)
    for (const name of (await readdir(directory)).filter(file => file.endsWith('.json'))) {
      const draft = JSON.parse(await readFile(new URL(name, directory), 'utf8'))
      const result = resolveTimeline(draft)
      assert.equal(result.segments.length, draft.segments.length)
      assert.ok(result.duration > 0)
      assert.ok(result.segments.every(segment => !segment.transcript.includes('[#')))
      count++
    }
  }
  assert.ok(count >= 4)
})

test('clearing a board removes annotations attached to erased ink', async () => {
  const {boardState} = await import('../src/board/live.mjs')
  const plan = {segments:[
    {start:0,operations:[
      {op:'write',id:'a',start:0,end:1},
      {op:'highlight',id:'h',target:'a',start:1,end:2},
      {op:'ring',id:'r',target:'h',start:2,end:3},
    ]},
    {start:4,operations:[
      {op:'erase',target:'a',start:4,end:5},
      {op:'write',id:'b',start:5,end:6},
    ]},
  ]}
  assert.deepEqual([...boardState(plan,3).visible.keys()],['a','h','r'])
  assert.deepEqual([...boardState(plan,6).visible.keys()],['b'])
  assert.deepEqual([...boardState(plan,3).visible.keys()],['a','h','r'])
  plan.segments[1].operations[0].target='all'
  assert.deepEqual([...boardState(plan,6).visible.keys()],['b'])
})

test('the live fitting exercise retains axes and data without prior model lines', async () => {
  const {boardState} = await import('../src/board/live.mjs')
  const path = new URL('../courses/intro-to-ai/lessons/ai-2-2-fitting-a-line.json', import.meta.url)
  const lesson = JSON.parse(await readFile(path))
  const plan = resolveTimeline(lesson)
  const state = boardState(plan,plan.duration)
  assert.deepEqual([...state.visible.keys()],['ax','pts'])
  assert.equal(state.widget?.id,'fit-widget')
  assert.equal(plan.segments.at(-1).check,'c4')
})

test('teaching cues lead the mark and turn back to invite a response', async () => {
  const {teacherDirection,teacherMark} = await import('../src/board/direction.mjs')
  const segment={id:'s2',operations:[{id:'formula',op:'math',start:4,end:4.8}]}
  const playing={playing:true,caption:'What will change?',sentence:1}
  assert.equal(teacherDirection(segment,3.5,playing).action,'approach')
  assert.equal(teacherDirection(segment,4.4,playing).action,'write')
  assert.equal(teacherDirection(segment,7,playing).action,'invite')
  assert.equal(teacherDirection(segment,7,{playing:false,question:true}).action,'invite')
  const actorsClear=teacherMark({x:.60,y:.63},[{left:.5,right:.79,top:.5,bottom:.97}])
  assert.ok(actorsClear>=.87)
  assert.ok(Math.abs(teacherMark(null,[],true)-.1)<1e-12)
})

test('teaching arm poses distinguish explanation, comparison, writing and invitation', async () => {
  const {teachingArms} = await import('../src/lab/teaching-pose.mjs')
  const explain=teachingArms('explain',.5,.8)
  const invite=teachingArms('invite',.5)
  const early=teachingArms('compare',0)
  const late=teachingArms('compare',1.6)
  assert.ok(explain.left[0]<-.8&&explain.right[0]>.8)
  assert.ok(invite.left[2]>.8&&invite.right[2]>.8)
  assert.ok(early.right[1]>early.left[1]&&late.right[1]<late.left[1])
  assert.equal(teachingArms('write',1).right,null)
  assert.notDeepEqual(teachingArms('write',1).left,teachingArms('point',1).left)
})
