import {createChatStage} from '/assets/chat-stage.js'

const $ = id => document.getElementById(id)
const el = (tag, text, cls) => {
  const n = document.createElement(tag)
  if (text) n.textContent = text
  if (cls) n.className = cls
  return n
}

const host = $('fahim-3d-host')
const feed = $('chat-feed')
const drawer = $('chat-drawer')
const form = $('chat-form')
const input = $('chat-input')
const sendBtn = $('chat-send-btn')
const micBtn = $('chat-mic-btn')
const langSel = $('chat-lang')
const voiceToggle = $('chat-voice-toggle')
const statusEl = $('stage-status')
const captionText = $('stage-caption-text')
const captionMeta = $('stage-caption-meta')
const captionCite = $('stage-caption-cite')
const replayBtn = $('stage-replay-btn')
const challengeBtn = $('chat-challenge-btn')

let stage = null
let voiceEnabled = true
let lastSpoken = ''
let activeAudio = null
let activeAudioUrl = ''
let activeAudioCtx = null
let activeTtsAbort = null
let speechToken = 0
let lipSyncRaf = 0
let activeChallenge = null
let askInFlight = false
const history = []

const STORE_KEY = 'fahim.chat.progress.v1'
let progress = {points: 0, streak: 0}
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null')
  if (saved && Number.isFinite(saved.points)) progress = saved
} catch {}

function saveProgress() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)) } catch {}
  $('chat-streak').textContent = `${progress.points} pts`
}
saveProgress()

function setStageStatus(mode, label = '') {
  statusEl.className = 'min-status' + (mode ? ` is-${mode}` : '')
  statusEl.textContent = label
  stage?.setState(mode || 'idle')
}

function appendMessage(role, text, cites = []) {
  const card = el('div', null, `min-turn ${role}`)
  card.append(el('div', text))
  if (cites.length) card.append(el('small', [...new Set(cites)].join(' · ')))
  feed.append(card)
  feed.scrollTop = feed.scrollHeight
}

function showSubtitle(text, cites = []) {
  captionText.textContent = text
  const cleanCites = [...new Set(cites)].slice(0, 2)
  captionCite.textContent = cleanCites.length ? cleanCites.join(' · ') : ''
  captionMeta.hidden = false
}

function stopSpeech() {
  speechToken += 1
  cancelAnimationFrame(lipSyncRaf)
  if (activeTtsAbort) {
    activeTtsAbort.abort()
    activeTtsAbort = null
  }
  if (activeAudio) {
    activeAudio.onended = null
    activeAudio.onerror = null
    activeAudio.pause()
    activeAudio.removeAttribute('src')
    activeAudio = null
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl)
    activeAudioUrl = ''
  }
  if (activeAudioCtx) {
    activeAudioCtx.close().catch(() => {})
    activeAudioCtx = null
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  stage?.setSpeech(0)
}

function stripForTts(text) {
  return String(text || '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1400)
}

async function speakWithLipSync(text) {
  stopSpeech()
  const myToken = speechToken
  lastSpoken = stripForTts(text)
  if (!voiceEnabled || !lastSpoken) {
    setStageStatus('idle', '')
    return
  }

  setStageStatus('speaking', 'Speaking…')
  const locale = langSel.value === 'fr' ? 'fr' : 'en'
  const controller = new AbortController()
  activeTtsAbort = controller

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      signal: controller.signal,
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({text: lastSpoken, locale, voice: 'narrator'}),
    })
    if (myToken !== speechToken) return
    if (res.ok && res.headers.get('content-type')?.includes('audio/')) {
      const blob = await res.blob()
      if (myToken !== speechToken) return
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.crossOrigin = 'anonymous'
      activeAudio = audio
      activeAudioUrl = url

      const AudioCtx = window.AudioContext || window.webkitAudioContext
      const ctx = new AudioCtx()
      activeAudioCtx = ctx
      const source = ctx.createMediaElementSource(audio)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.45
      source.connect(analyser)
      analyser.connect(ctx.destination)
      const freq = new Uint8Array(analyser.frequencyBinCount)

      const pump = () => {
        if (myToken !== speechToken || !activeAudio || activeAudio.paused || activeAudio.ended) return
        analyser.getByteFrequencyData(freq)
        let low = 0, mid = 0, high = 0
        for (let i = 1; i < 8; i++) low += freq[i]
        for (let i = 8; i < 24; i++) mid += freq[i]
        for (let i = 24; i < 52; i++) high += freq[i]
        low /= (7 * 255); mid /= (16 * 255); high /= (28 * 255)
        const energy = Math.min(1, (low * 0.45 + mid * 0.45 + high * 0.1) * 2.5)
        stage?.setSpeech(energy)
        lipSyncRaf = requestAnimationFrame(pump)
      }

      audio.onended = () => {
        if (myToken !== speechToken) return
        stopSpeech()
        setStageStatus('idle', '')
      }
      audio.onerror = () => {
        if (myToken !== speechToken) return
        stopSpeech()
        speakBrowserFallback(lastSpoken, speechToken)
      }
      await ctx.resume()
      if (myToken !== speechToken) return
      await audio.play()
      pump()
      return
    }
  } catch (err) {
    if (err?.name === 'AbortError' || myToken !== speechToken) return
  }

  if (myToken !== speechToken) return
  speakBrowserFallback(lastSpoken, myToken)
}

function speakBrowserFallback(text, token = speechToken) {
  if (token !== speechToken || !('speechSynthesis' in window)) {
    if (token === speechToken) setStageStatus('idle', '')
    return
  }
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(text)
  utter.lang = langSel.value === 'fr' ? 'fr-FR' : langSel.value === 'ar' ? 'ar-SA' : 'en-US'
  const startMs = performance.now()
  let speaking = true

  const syntheticPump = () => {
    if (!speaking || token !== speechToken) return
    const t = (performance.now() - startMs) / 1000
    const energy = Math.max(0, Math.sin(t * 11.5) * 0.45 + 0.55) * (0.5 + 0.5 * Math.abs(Math.sin(t * 3.8)))
    stage?.setSpeech(energy)
    lipSyncRaf = requestAnimationFrame(syntheticPump)
  }

  utter.onstart = () => { syntheticPump() }
  utter.onend = utter.onerror = () => {
    speaking = false
    if (token !== speechToken) return
    stopSpeech()
    setStageStatus('idle', '')
  }
  window.speechSynthesis.speak(utter)
}

async function askFahim(question) {
  const q = question.trim()
  if (!q || askInFlight) return
  askInFlight = true
  stopSpeech()
  appendMessage('user', q)
  sendBtn.disabled = true
  setStageStatus('thinking', 'Thinking…')

  const wasChallenge = Boolean(activeChallenge)
  try {
    const locale = langSel.value || 'en'
    let promptText = q
    if (activeChallenge) {
      promptText = `The learner is answering my quick challenge: "${activeChallenge}". Learner answered: "${q}". As Fahim, evaluate gently in 2-3 spoken sentences (start with "Correct!" if accurate).`
      activeChallenge = null
    }
    const res = await fetch('/api/academy/chat', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        question: promptText,
        locale,
        history: history.slice(-4),
      }),
    })
    const data = await res.json().catch(() => ({error: 'Service offline'}))
    if (!res.ok) throw Error(data.error || 'Service offline')
    const answer = data.answer || "I'm Fahim, and I didn't catch that clearly — could you ask again?"
    const cites = (data.citations || []).map(c => c.source || c).concat(data.cite || [])
    history.push({role: 'user', content: q}, {role: 'assistant', content: answer})
    appendMessage('fahim', answer, cites)
    showSubtitle(answer, cites)

    const correct = /^correct\b/i.test(answer)
    progress.points += correct ? 15 : 5
    progress.streak += 1
    saveProgress()

    if (correct) {
      stage?.setState('celebrate')
      setTimeout(() => void speakWithLipSync(answer), 750)
    } else {
      await speakWithLipSync(answer)
    }
  } catch (err) {
    const isOffline = /offline|unavailable|fetch|503|network/i.test(err.message || '')
    if (isOffline) {
      const greeting = /^(hi|hello|hey|salam|bonjour|who are you)/i.test(q)
      const demoReply = wasChallenge
        ? "Correct! I'm Fahim, and I love how you reasoned through that. Watch my celebration and gestures!"
        : greeting
          ? "Hi! I'm Fahim, your AI learning companion at TIVES Academy. On Ubuntu, I connect directly to all your Dify files through SADL-RAG."
          : `I'm Fahim in local preview mode. You asked "${q}". On Ubuntu, I search across all your Dify files with SADL-RAG and answer with Kokoro voice.`
      history.push({role: 'user', content: q}, {role: 'assistant', content: demoReply})
      appendMessage('fahim', demoReply, ['Local preview'])
      showSubtitle(demoReply, ['Local preview'])
      progress.points += wasChallenge ? 15 : 5
      progress.streak += 1
      saveProgress()
      if (wasChallenge) {
        stage?.setState('celebrate')
        setTimeout(() => void speakWithLipSync(demoReply), 700)
      } else {
        await speakWithLipSync(demoReply)
      }
    } else {
      showSubtitle(err.message || 'Temporarily unavailable.')
      setStageStatus('idle', '')
    }
  } finally {
    askInFlight = false
    sendBtn.disabled = false
  }
}

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
let recognition = null
let isRecording = false

if (!SpeechRec) {
  micBtn.disabled = true
  micBtn.title = 'Microphone requires Chrome, Edge, or Safari'
} else {
  recognition = new SpeechRec()
  recognition.continuous = false
  recognition.interimResults = true

  recognition.onstart = () => {
    isRecording = true
    stopSpeech()
    micBtn.classList.add('is-recording')
    setStageStatus('listening', 'Listening…')
  }
  recognition.onresult = event => {
    let interim = '', finalText = ''
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript
      if (event.results[i].isFinal) finalText += t
      else interim += t
    }
    input.value = (finalText || interim).trim()
    if (finalText.trim()) {
      const spokenQ = finalText.trim()
      input.value = ''
      void askFahim(spokenQ)
    }
  }
  recognition.onerror = () => {
    isRecording = false
    micBtn.classList.remove('is-recording')
    setStageStatus('idle', '')
  }
  recognition.onend = () => {
    isRecording = false
    micBtn.classList.remove('is-recording')
    if (statusEl.classList.contains('is-listening')) setStageStatus('idle', '')
  }

  micBtn.onclick = () => {
    if (isRecording) { recognition.stop(); return }
    recognition.lang = langSel.value === 'fr' ? 'fr-FR' : langSel.value === 'ar' ? 'ar-SA' : 'en-US'
    try { recognition.start() } catch {}
  }
}

challengeBtn.onclick = async () => {
  challengeBtn.disabled = true
  stopSpeech()
  setStageStatus('thinking', 'Preparing challenge…')
  try {
    const locale = langSel.value === 'fr' ? 'fr' : 'en'
    const res = await fetch('/api/academy/quiz', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({course: null, chapter: 'General Dify Knowledge', count: 1, locale}),
    })
    const data = await res.json().catch(() => null)
    activeChallenge = data?.questions?.[0]?.prompt || 'Why can a single straight line fail to separate curved data patterns?'
  } catch {
    activeChallenge = 'Why do neural networks need non-linear activation functions?'
  } finally {
    challengeBtn.disabled = false
  }
  appendMessage('fahim', activeChallenge)
  showSubtitle(activeChallenge, ['Challenge'])
  await speakWithLipSync(activeChallenge)
}

form.onsubmit = ev => {
  ev.preventDefault()
  const q = input.value.trim()
  if (!q) return
  input.value = ''
  void askFahim(q)
}

voiceToggle.onclick = () => {
  voiceEnabled = !voiceEnabled
  voiceToggle.classList.toggle('is-active', voiceEnabled)
  voiceToggle.setAttribute('aria-pressed', String(voiceEnabled))
  if (!voiceEnabled) stopSpeech()
}

$('chat-history-btn').onclick = () => { drawer.hidden = !drawer.hidden }
$('chat-drawer-close').onclick = () => { drawer.hidden = true }
replayBtn.onclick = () => { if (lastSpoken) void speakWithLipSync(lastSpoken) }

createChatStage(host, '/assets/guide.glb')
  .then(s => { stage = s })
  .catch(() => { host.append(el('p', '3D stage unavailable.', 'meta')) })
