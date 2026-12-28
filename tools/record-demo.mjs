#!/usr/bin/env node
/**
 * Automated TIVES Academy Demo Video Recorder (zero npm dependencies!)
 * Uses Google Chrome + Chrome DevTools Protocol (Page.startScreencast) + ffmpeg
 * to record a smooth 1440x900 H.264 MP4 walkthrough of all screens on http://localhost:8784/.
 *
 * Usage:
 *   node tools/record-demo.mjs [--base http://localhost:8784] [--out dist/demo/fahim-demo.mp4]
 */
import {spawn} from 'node:child_process'
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join, resolve} from 'node:path'

const args = process.argv.slice(2)
const getArg = (flag, fallback) => {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const BASE = getArg('--base', 'http://localhost:8784').replace(/\/+$/, '')
const OUT = resolve(getArg('--out', 'dist/demo/fahim-demo.mp4'))
const PORT = Number(getArg('--cdp-port', '9229'))
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const WIDTH = 1440
const HEIGHT = 900

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function waitForCdp(port, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      if (res.ok) {
        const pages = await res.json()
        const page = pages.find(p => p.type === 'page' && p.webSocketDebuggerUrl)
        if (page) return page.webSocketDebuggerUrl
      }
    } catch {}
    await sleep(250)
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol')
}

function createCdpClient(wsUrl) {
  return new Promise((resolveClient, reject) => {
    const ws = new WebSocket(wsUrl)
    let id = 0
    const pending = new Map()
    const listeners = new Map()

    ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data))
      if (msg.id && pending.has(msg.id)) {
        const {resolve, reject} = pending.get(msg.id)
        pending.delete(msg.id)
        if (msg.error) reject(new Error(msg.error.message || 'CDP error'))
        else resolve(msg.result)
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params)
      }
    })
    ws.addEventListener('open', () => {
      resolveClient({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const reqId = ++id
            pending.set(reqId, {resolve: res, reject: rej})
            ws.send(JSON.stringify({id: reqId, method, params}))
          })
        },
        on(method, fn) {
          if (!listeners.has(method)) listeners.set(method, [])
          listeners.get(method).push(fn)
        },
        close() { ws.close() },
      })
    })
    ws.addEventListener('error', err => reject(err))
  })
}

async function main() {
  // Check server reachability first
  try {
    const probe = await fetch(`${BASE}/api/academy/courses`)
    if (!probe.ok) throw new Error(`HTTP ${probe.status}`)
  } catch (err) {
    console.error(`Cannot reach ${BASE} (${err.message}). Make sure TIVES Academy is running or SSH-tunneled to localhost:8784.`)
    process.exit(1)
  }

  mkdirSync(dirname(OUT), {recursive: true})
  const profileDir = mkdtempSync(join(tmpdir(), 'fahim-demo-chrome-'))
  const framesDir = mkdtempSync(join(tmpdir(), 'fahim-demo-frames-'))

  const chrome = spawn(CHROME, [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profileDir}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    'about:blank',
  ], {stdio: 'ignore'})

  let cdp = null
  const timeline = [] // {file, ts}
  let frameCount = 0

  try {
    const wsUrl = await waitForCdp(PORT)
    cdp = await createCdpClient(wsUrl)
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
    })

    const evalJs = async expr => {
      const r = await cdp.send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true})
      return r?.result?.value
    }

    const goto = async url => {
      await cdp.send('Page.navigate', {url})
      await sleep(1800)
    }

    const smoothScroll = async (targetY, steps = 18, stepMs = 70) => {
      await evalJs(`(async()=>{
        const start=window.scrollY, delta=${targetY}-start
        for(let i=1;i<=${steps};i++){
          window.scrollTo(0, start + delta*(i/${steps}))
          await new Promise(r=>setTimeout(r, ${stepMs}))
        }
      })()`)
    }

    // Start continuous screencast
    const startTs = Date.now()
    cdp.on('Page.screencastFrame', async params => {
      const idx = frameCount++
      const file = join(framesDir, `f-${String(idx).padStart(5, '0')}.jpg`)
      writeFileSync(file, Buffer.from(params.data, 'base64'))
      timeline.push({file, ts: (Date.now() - startTs) / 1000})
      try { await cdp.send('Page.screencastFrameAck', {sessionId: params.sessionId}) } catch {}
    })
    await cdp.send('Page.startScreencast', {
      format: 'jpeg', quality: 90, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1,
    })

    console.log('1/5 Recording academy.html…')
    await goto(`${BASE}/academy.html`)
    await sleep(2200)
    await smoothScroll(520, 20, 75)
    await sleep(2200)
    await smoothScroll(1050, 18, 75)
    await sleep(2000)

    console.log('2/5 Recording ai-foundations.html…')
    await goto(`${BASE}/ai-foundations.html`)
    await sleep(3000)
    await evalJs(`document.querySelector('[data-part="p2-ai-family-and-llms"]')?.click()`)
    await sleep(2600)
    await evalJs(`document.getElementById('lang-fr')?.click()`)
    await sleep(2200)
    await evalJs(`document.getElementById('lang-en')?.click()`)
    await sleep(1400)
    await smoothScroll(580, 16, 70)
    await sleep(2000)

    console.log('3/5 Recording author.html…')
    await goto(`${BASE}/author.html`)
    await sleep(2200)
    await smoothScroll(600, 18, 70)
    await sleep(1800)
    await smoothScroll(1400, 20, 70)
    await sleep(2600)

    console.log('4/5 Recording Studio-generated course…')
    const courses = await fetch(`${BASE}/api/academy/courses`).then(r => r.json()).catch(() => [])
    const generated = courses.find(c => !['neural-networks-from-farms', 'ai-foundations-interactive'].includes(c.id))
    if (generated) {
      await goto(`${BASE}/academy.html?course=${encodeURIComponent(generated.id)}`)
      await sleep(2200)
      const firstLesson = generated.modules?.flatMap(m => m.lessons || []).find(l => l.available)
      if (firstLesson) {
        await goto(`${BASE}/academy.html?lesson=${encodeURIComponent(firstLesson.id)}`)
        await sleep(3000)
        // Click Play if present to showcase 3D Fahim + whiteboard animation
        await evalJs(`document.querySelector('button[aria-label="Play"], .board-play, button')?.click()`)
        await sleep(4500)
        await smoothScroll(560, 16, 75)
        await sleep(2000)
      }
    } else {
      // Fallback: show Rock course if no generated course exists yet on this host
      await goto(`${BASE}/rock.html`)
      await sleep(3500)
    }

    console.log('5/5 Recording chat.html (3D Fahim minimalist voice chat)…')
    await goto(`${BASE}/chat.html`)
    await sleep(2600)
    // Type a greeting cleanly and submit so Fahim replies and animates
    await evalJs(`(async()=>{
      const inp=document.getElementById('chat-input')
      if(!inp)return
      const text='Hi Fahim, introduce yourself!'
      inp.focus()
      for(let i=1;i<=text.length;i++){
        inp.value=text.slice(0,i)
        await new Promise(r=>setTimeout(r,38))
      }
      document.getElementById('chat-send-btn')?.click()
    })()`)
    await sleep(5500)
    await evalJs(`document.getElementById('chat-history-btn')?.click()`)
    await sleep(2400)
    await evalJs(`document.getElementById('chat-drawer-close')?.click()`)
    await sleep(1200)

    await cdp.send('Page.stopScreencast')
    console.log(`Captured ${timeline.length} screencast frames. Encoding MP4…`)

    if (timeline.length < 2) throw new Error('Too few frames captured')

    // Build ffmpeg concat demuxer file with exact frame durations so timing matches real playback!
    const listPath = join(framesDir, 'concat.txt')
    const lines = []
    for (let i = 0; i < timeline.length; i++) {
      const dur = i < timeline.length - 1
        ? Math.max(0.03, Math.min(2.0, timeline[i + 1].ts - timeline[i].ts))
        : 0.5
      lines.push(`file '${timeline[i].file}'`)
      lines.push(`duration ${dur.toFixed(4)}`)
    }
    lines.push(`file '${timeline[timeline.length - 1].file}'`)
    writeFileSync(listPath, lines.join('\n') + '\n')

    await new Promise((res, rej) => {
      const ff = spawn('ffmpeg', [
        '-y', '-f', 'concat', '-safe', '0', '-i', listPath,
        '-vf', `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2:white,fps=24`,
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'fast',
        '-movflags', '+faststart', OUT,
      ], {stdio: 'inherit'})
      ff.on('exit', code => code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}`)))
    })
    console.log(`Saved demo video -> ${OUT}`)
  } finally {
    try { cdp?.close() } catch {}
    try { chrome.kill('SIGTERM') } catch {}
    await sleep(300)
    rmSync(profileDir, {recursive: true, force: true})
    rmSync(framesDir, {recursive: true, force: true})
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
