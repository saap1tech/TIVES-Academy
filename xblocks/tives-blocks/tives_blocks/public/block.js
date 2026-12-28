async function tivesRequest(runtime, element, path, data) {
    const url = runtime.handlerUrl(element, path)
    const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.split('=')[1]
    const headers = {'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest'}
    if (csrf) headers['X-CSRFToken'] = decodeURIComponent(csrf)
    const response = await fetch(url, {method:'POST', headers, credentials:'same-origin', body: JSON.stringify(data)})
    const value = await response.json().catch(() => null)
    if (!response.ok) throw Error(value?.error || 'Changes could not be saved.')
    return value
}

function TivesBoardBlock(runtime, element, options) {
    const host = element.nodeType ? element : element[0]
    const root = host.querySelector('[data-tives-board]')
    root.id = 'tives-board-' + options.lesson.id
    let save = Promise.resolve()
    const controller = new AbortController()
    const delay = setTimeout(() => controller.abort(), 1800)
    const recording = fetch('/api/academy/media/' + encodeURIComponent(options.lesson.id), {signal: controller.signal})
        .then(response => response.ok ? response.json() : null)
        .then(value => value?.revision === options.revision ? value : null)
        .catch(() => null).finally(() => clearTimeout(delay))
    const voice = async (segment, signal) => {
        const clip = (await recording)?.segments?.find(item => item.id === segment.id)?.audio
        if (clip) {
            const baked = await fetch(clip, {signal})
            if (baked.ok) return baked.blob()
        }
        const response = await fetch(options.lesson.pdf_dataset?'/api/tts':'/api/tts/speak', {
            method:'POST', headers:{'Content-Type':'application/json'}, signal,
            body:JSON.stringify({text:segment.transcript,language:options.lesson.language,voice:options.lesson.pdf_dataset?'narrator':options.lesson.voice})
        })
        if (!response.ok) throw Error('Narration is offline.')
        return response.blob()
    }
    const rock = Boolean(options.lesson.pdf_dataset)
    const tutor = async (path, data, signal) => {
        const response = await fetch('/api/tutor/' + path, {
            method:'POST', headers:{'Content-Type':'application/json'}, signal, body:JSON.stringify(data)
        })
        if (!response.ok) throw Error('Fahim could not receive this question.')
        return response.json()
    }
    Promise.all([import(options.module), recording]).then(([{mountClassroom},media]) => mountClassroom(root, options.lesson, {
        position: options.progress, voice, media, timings:media?.timings,
        rock,
        ask: (value, signal) => tutor(rock?'ask':'teach', rock?{courseId:options.courseId,...value}:value, signal),
        react: rock ? (value, signal) => tutor('react',{courseId:options.courseId,...value},signal) : undefined,
        teacherModule:options.teacher, teacherModel:options.model, teacherImage:options.image,
        answer: data => tivesRequest(runtime, element, 'submit_check', data),
        explain: data => tivesRequest(runtime, element, 'explain_check', data),
        save: data => {
            save = save.catch(() => {}).then(() => tivesRequest(runtime, element, 'save_position', data))
            return save
        },
        lab: () => '#tives-lab-' + options.lesson.id
    })).then(player => {
        const receive = event => {
            if (!root.isConnected) document.removeEventListener('tives:lab-evidence', receive)
            else if (event.detail.lesson === options.lesson.id) player.showEvidence(event.detail.evidence)
        }
        document.addEventListener('tives:lab-evidence', receive)
        document.dispatchEvent(new CustomEvent('tives:lab-recall', {detail:options.lesson.id}))
    }).catch(() => {root.textContent = 'The Classroom could not load.'})
}

function TivesStudioBlock(runtime, element) {
    const host = element.nodeType ? element : element[0]
    const form = host.querySelector('[data-tives-studio]')
    const status = form.querySelector('[role=status]')
    form.onsubmit = async event => {
        event.preventDefault()
        const title = form.querySelector('[name=title]').value
        const narration = Object.fromEntries([...form.querySelectorAll('[data-segment]')].map(input => [input.dataset.segment, input.value]))
        try {
            await tivesRequest(runtime, element, 'edit_lesson', {title, narration})
            status.textContent = 'Lesson saved.'
        } catch (error) {
            status.textContent = error.message
        }
    }
}

function TivesPlayerStudioBlock(runtime, element) {
    const host = element.nodeType ? element : element[0]
    const form = host.querySelector('[data-tives-player-editor]')
    const status = form.querySelector('[role=status]')
    form.onsubmit = async event => {
        event.preventDefault()
        try {
            const data = Object.fromEntries(new FormData(form).entries())
            await tivesRequest(runtime, element, 'edit_player', data)
            status.textContent = 'Player settings saved.'
        } catch (error) {
            status.textContent = error.message
        }
    }
}

function TivesLabBlock(runtime, element, options) {
    const host = element.nodeType ? element : element[0]
    const iframe = host.querySelector('[data-tives-lab], [data-tives-academy-player]')
    const status = host.querySelector('[data-lab-feedback]')
    const back = host.querySelector('[data-lab-board]')
    const lesson = options.task.lesson
    let evidence = options.evidence
    const share = () => {
        if (!back || !lesson || !evidence?.points?.length) return
        back.hidden = false
        document.dispatchEvent(new CustomEvent('tives:lab-evidence', {detail:{lesson,evidence}}))
    }
    if (lesson) iframe.id = 'tives-lab-' + lesson
    if (back) back.onclick = () => {
        share()
        const board = document.getElementById('tives-board-' + lesson)
        const summary = board?.querySelector('[data-part=evidence] summary')
        if (!summary) return
        summary.parentElement.open = true
        summary.focus()
    }
    const recall = event => {
        if (!host.isConnected) document.removeEventListener('tives:lab-recall', recall)
        else if (event.detail === lesson) share()
    }
    document.addEventListener('tives:lab-recall', recall)
    share()
    let queue = Promise.resolve()
    const receive = async event => {
        if (!host.isConnected) {
            window.removeEventListener('message',receive)
            return
        }
        if (event.source !== iframe.contentWindow || event.origin !== options.origin) return
        if (options.rock && typeof event.data?.type === 'string' && event.data.type.startsWith('tives-academy:')) {
            try {
                queue = queue.catch(() => {}).then(() => tivesRequest(runtime, element, 'save_player_event', event.data))
                const result = await queue
                if (event.data.type === 'tives-academy:complete') status.textContent = 'Rock lesson complete.'
                else if (event.data.type === 'tives-academy:score') status.textContent = `Score saved: ${event.data.score}/${event.data.maxScore}.`
                else status.textContent = result.saved ? 'Learning progress saved.' : 'Progress could not be saved.'
            } catch (error) {
                status.textContent = error.message
            }
            return
        }
        if (event.data?.type === 'tives-lab-ready') {
            iframe.contentWindow.postMessage({type:'tives-lab-task', task:options.task}, options.origin)
            return
        }
        if (event.data?.type !== 'tives-lab-evidence') return
        try {
            queue = queue.catch(() => {}).then(() => tivesRequest(runtime, element, 'save_lab', event.data.evidence))
            const result = await queue
            status.textContent = result.passed === false ? 'Try the protocol again.' : 'Lab evidence saved.'
            evidence = result.evidence ?? evidence
            share()
        } catch (error) {
            status.textContent = error.message
        }
    }
    window.addEventListener('message', receive)
}
