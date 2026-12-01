import assert from 'node:assert/strict'
import test from 'node:test'
import {connect,device,disconnect,displayBench,displayLicence,displayState} from '../web/device.js'

const turn = () => new Promise(resolve => setImmediate(resolve))

async function simulate(t, handshake) {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const writes = [], gestures = []
  let incoming
  const port = {
    readable: new ReadableStream({start(stream) {incoming = stream}}),
    writable: new WritableStream({write(bytes) {writes.push(decoder.decode(bytes).trim())}}),
    async open(options) {assert.equal(options.baudRate, 115200)},
    async close() {}
  }
  Object.defineProperty(navigator, 'serial', {configurable:true, value:{requestPort:async()=>port}})
  device.onSlide = gesture => gestures.push(gesture)
  t.after(async () => {
    await disconnect()
    delete navigator.serial
    device.onSlide = () => {}
  })
  await connect()
  assert.deepEqual(writes, ['HELLO'])
  const emit = text => incoming.enqueue(encoder.encode(text))
  emit('SLIDE FOCUS\n'+handshake.slice(0,12))
  emit(handshake.slice(12)+'\r\n')
  await turn()
  return {writes, gestures, emit}
}

test('reflector replays the current bench, voice and licence, then accepts gestures',async t=>{
  displayBench('cvd', 3)
  displayState('THINK')
  displayLicence('XRD')
  const {writes, gestures, emit} = await simulate(t, 'Fahim/2 READY OLED REFLECTOR')
  assert.equal(device.optic,'REFLECTOR')
  assert.equal(device.info,'Connected · reflector ready')
  assert.deepEqual(writes,['HELLO','STATE THINK','STATE LICENCE XRD','STATE BENCH CVD 3'])
  displayBench('uvvis', 4)
  displayBench('uvvis', 4)
  emit('SLIDE FOCUS\nSLIDE HOME\n')
  await turn()
  assert.deepEqual(gestures,['focus','home'])
  assert.equal(writes.filter(line=>line==='STATE BENCH UVVIS 4').length,1)
  emit('Fahim/2 READY OLED REFLECTOR\n')
  await turn()
  assert.equal(writes.at(-1),'STATE BENCH UVVIS 4')
  displayBench(null, 1)
  await turn()
  assert.equal(writes.at(-1),'STATE BENCH LAB 1')
})

test('original shuttle firmware continues to receive voice, licence and gestures',async t=>{
  displayBench('cvd', 2)
  displayState('IDLE')
  displayLicence('')
  const {writes, gestures, emit} = await simulate(t, 'Fahim/1 READY OLED')
  assert.equal(device.optic,'')
  displayBench('sem', 1)
  emit('SLIDE FOCUS\nFAULT\n')
  await turn()
  assert.deepEqual(gestures,['focus'])
  assert.deepEqual(writes,['HELLO','STATE IDLE','STATE LICENCE NONE'])
  assert.match(device.info,/Both end sensors closed/)
})


test('Mirage identifies its optics and receives the live bench without changing the focus gesture',async t=>{
  displayBench('raman', 2)
  displayState('LISTEN')
  displayLicence('CVD')
  const {writes, gestures, emit} = await simulate(t, 'Fahim/2 READY OLED AERIAL')
  assert.equal(device.optic,'AERIAL')
  assert.equal(device.info,'Connected · Mirage ready')
  assert.deepEqual(writes,['HELLO','STATE LISTEN','STATE LICENCE CVD','STATE BENCH RAMAN 2'])
  emit('SLIDE FOCUS\nSLIDE HOME\n')
  await turn()
  assert.deepEqual(gestures,['focus','home'])
})

test('Mirage Up sends the live station and retains the wrist-button gesture',async t=>{
  displayBench('xrd', 3)
  displayState('IDLE')
  displayLicence('CVD')
  const {writes, gestures, emit} = await simulate(t, 'Fahim/2 READY OLED UPWARD')
  assert.equal(device.info,'Connected · Mirage Up ready')
  assert.deepEqual(writes,['HELLO','STATE IDLE','STATE LICENCE CVD','STATE BENCH XRD 3'])
  emit('SLIDE FOCUS\nSLIDE HOME\n')
  await turn()
  assert.deepEqual(gestures,['focus','home'])
})
