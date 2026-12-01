const form = document.querySelector('form')
const ask = form.querySelector('button[type="submit"]')
const stop = document.querySelector('#stop')
const status = document.querySelector('#status')
const answer = document.querySelector('#answer')
const audio = document.querySelector('audio')
let active = null
let audioUrl = null

async function request(path, signal, text) {
  const options = text === undefined ? {signal} : {
    method: 'POST', signal,
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({text})
  }
  const response = await fetch(path, options)
  if (response.status === 401) throw new Error('Sign in to Open edX again, then reload this page.')
  if (response.status === 429) throw new Error('You’ve reached the request limit. Try again in a minute.')
  if (!response.ok) throw new Error('Fahim’s service is unavailable.')
  return response
}

async function refresh() {
  let services = {}
  try {
    const response = await request('/api/ai/status', AbortSignal.timeout(5000))
    services = await response.json()
  } catch {
    // An unreachable gateway leaves all four statuses unknown.
  }
  const names = {ready: 'Ready', unavailable: 'Unavailable', unconfigured: 'Unconfigured'}
  for (const display of document.querySelectorAll('[data-service]')) {
    const state = services[display.dataset.service]
    display.dataset.state = state ?? 'unknown'
    display.textContent = names[state] ?? 'Unknown'
  }
}

function clearAudio() {
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
  audio.hidden = true
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  audioUrl = null
}

async function readReply(response) {
  let pending = ''
  let completed = false
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      pending += value
      const records = pending.split('\n\n')
      pending = records.pop()
      for (const record of records) {
        const [event, data] = record.split('\n')
        if (event === 'event: delta') answer.textContent += JSON.parse(data.slice(6)).text
        if (event === 'event: done') completed = true
        if (event === 'event: error') throw new Error('The language model couldn’t finish its reply.')
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  if (!completed || !answer.textContent.trim()) throw new Error('The language model returned no reply.')
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (active) return
  clearAudio()
  const controller = new AbortController()
  active = controller
  ask.disabled = true
  stop.disabled = false
  answer.textContent = ''
  status.textContent = 'Waiting for Fahim…'
  try {
    const response = await request('/api/llm/chat', controller.signal, document.querySelector('#prompt').value)
    await readReply(response)
    status.textContent = 'Preparing the voice…'
    const voice = await request('/api/tts/speak', controller.signal, answer.textContent)
    const recording = await voice.blob()
    controller.signal.throwIfAborted()
    audioUrl = URL.createObjectURL(recording)
    audio.src = audioUrl
    audio.hidden = false
    status.textContent = ''
    audio.play().catch(() => {
      if (!controller.signal.aborted) status.textContent = 'Press Play to hear the reply.'
    })
  } catch (error) {
    if (controller.signal.aborted) status.textContent = 'Stopped.'
    else if (answer.textContent && status.textContent === 'Preparing the voice…') status.textContent = 'Voice unavailable. The reply is above.'
    else status.textContent = error.message
  } finally {
    active = null
    ask.disabled = false
    stop.disabled = audio.hidden
  }
})

stop.addEventListener('click', () => {
  active?.abort()
  clearAudio()
  stop.disabled = true
  status.textContent = 'Stopped.'
})
audio.addEventListener('ended', () => { stop.disabled = true })
audio.addEventListener('play', () => { stop.disabled = false })
refresh()
setInterval(refresh, 15000)
