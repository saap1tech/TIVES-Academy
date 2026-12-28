import * as Three from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Fahim} from '../lab/fahim'

export type ChatState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'celebrate'

export async function createChatStage(host: HTMLElement, modelUrl: string) {
  const asset = await new GLTFLoader().loadAsync(modelUrl)
  if (!host.isConnected) return null

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const character = new Fahim(asset, reduced.matches)

  const renderer = new Three.WebGLRenderer({alpha: true, antialias: true})
  renderer.setClearColor(0, 0)
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.outputColorSpace = Three.SRGBColorSpace
  renderer.toneMapping = Three.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06

  const scene = new Three.Scene()
  const camera = new Three.PerspectiveCamera(34, 1, 0.1, 30)
  camera.position.set(0, 0.96, 3.25)
  camera.lookAt(0, 0.84, 0)

  // Studio 3-point lighting tailored to Fahim's pearl-white + cyan crest aesthetic
  const keyLight = new Three.DirectionalLight(0xfff7ed, 2.95)
  keyLight.position.set(-2.2, 3.8, 4.2)
  const rimLight = new Three.DirectionalLight(0x38bdf8, 1.45)
  rimLight.position.set(2.8, 2.4, -2.5)
  const hemi = new Three.HemisphereLight(0xf0f9ff, 0x94a3b8, 2.05)

  const shadow = new Three.Mesh(
    new Three.CircleGeometry(0.46, 40),
    new Three.MeshBasicMaterial({color: 0x0f172a, transparent: true, opacity: 0.14, depthWrite: false})
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(0, 0.01, 0)

  // Subtle ambient halo ring on the floor that glows brighter while listening/speaking
  const haloMat = new Three.MeshBasicMaterial({color: 0x0d9488, transparent: true, opacity: 0.22, side: Three.DoubleSide})
  const halo = new Three.Mesh(new Three.RingGeometry(0.48, 0.56, 48), haloMat)
  halo.rotation.x = -Math.PI / 2
  halo.position.set(0, 0.015, 0)

  character.root.position.set(0, 0.02, 0)
  scene.add(shadow, halo, character.root, keyLight, rimLight, hemi)
  host.append(renderer.domElement)
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.dataset.ready = 'true'

  const resize = new ResizeObserver(() => {
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  })
  resize.observe(host)

  // Subtle pointer-follow gaze so Fahim feels alive and attentive
  const gazeTarget = new Three.Vector3(0, 0.92, 4.5)
  let pointerX = 0
  let pointerY = 0
  const onPointerMove = (ev: PointerEvent) => {
    const rect = host.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pointerX = ((ev.clientX - rect.left) / rect.width - 0.5) * 2
    pointerY = ((ev.clientY - rect.top) / rect.height - 0.5) * 2
  }
  window.addEventListener('pointermove', onPointerMove, {passive: true})

  let active = true
  let state: ChatState = 'idle'
  let last = performance.now()
  let elapsed = 0
  let gestureTimer = 0
  let speakGestureIdx = 0
  let lastBeat = 0
  let energyLevel = 0
  const speakCycle: Array<'explain' | 'compare' | 'invite'> = ['explain', 'compare', 'invite']

  // Greet the learner on mount
  character.play('Wave', 1.6)
  character.classroomPose('welcome')

  function applyState(next: ChatState) {
    state = next
    gestureTimer = 0
    if (next === 'idle') {
      character.releaseGesture()
      character.classroomPose('listen')
      character.setSpeech(0)
    } else if (next === 'listening') {
      character.play('Watch', 1.4)
      character.classroomPose('listen')
      character.setSpeech(0)
    } else if (next === 'thinking') {
      character.play('Think', 2.4)
      character.classroomPose('think')
      character.setSpeech(0)
    } else if (next === 'speaking') {
      speakGestureIdx = 0
      character.play('Explain', 2.4)
      character.classroomPose('explain')
    } else if (next === 'celebrate') {
      character.play('Celebrate', 2.1)
      character.classroomPose('correct')
      character.setSpeech(0.5)
    }
  }

  function draw(now: number) {
    if (!active || !host.isConnected) {
      active = false
      resize.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      renderer.dispose()
      renderer.domElement.remove()
      return
    }
    requestAnimationFrame(draw)
    const dt = Math.min(0.045, (now - last) / 1000)
    last = now
    elapsed += dt
    gestureTimer += dt

    const calm = reduced.matches
    character.reduced = calm

    // Breathing + expressive torso sway, bounce, and lean when speaking/listening
    if (!calm) {
      const breath = Math.sin(elapsed * 2.1) * 0.016
      const speakBounce = state === 'speaking' ? Math.sin(elapsed * 6.0) * 0.022 * (0.4 + energyLevel) : 0
      character.root.position.y = 0.02 + breath + speakBounce
      const targetRotY = state === 'speaking'
        ? Math.sin(elapsed * 1.45) * 0.22 + pointerX * 0.09
        : state === 'listening'
          ? pointerX * 0.16
          : Math.sin(elapsed * 0.55) * 0.06 + pointerX * 0.11
      character.root.rotation.y += (targetRotY - character.root.rotation.y) * (1 - Math.exp(-dt * 5.5))
      const targetRotX = state === 'listening'
        ? 0.07
        : state === 'speaking'
          ? 0.04 + Math.sin(elapsed * 3.4) * 0.035 * (0.3 + energyLevel)
          : 0
      character.root.rotation.x += (targetRotX - character.root.rotation.x) * (1 - Math.exp(-dt * 5.5))
      const targetRotZ = state === 'speaking' ? Math.cos(elapsed * 1.7) * 0.045 * (0.35 + energyLevel) : 0
      character.root.rotation.z += (targetRotZ - character.root.rotation.z) * (1 - Math.exp(-dt * 5.5))
    }

    // Dynamic body-language gesture cycle while speaking
    if (state === 'speaking') {
      if (gestureTimer > 2.1) {
        gestureTimer = 0
        speakGestureIdx = (speakGestureIdx + 1) % speakCycle.length
        const nextPose = speakCycle[speakGestureIdx]
        character.classroomPose(nextPose)
        character.play(nextPose === 'compare' ? 'Compare' : nextPose === 'invite' ? 'Invite' : 'Explain', 2.2)
      }
      if (energyLevel > 0.20 && now - lastBeat > 220) {
        lastBeat = now
        character.beat()
      }
      character.setSpeech(energyLevel)
    } else if (state === 'celebrate' && gestureTimer > 2.1) {
      applyState('idle')
    }

    // Floor halo pulse
    const targetOpacity = state === 'listening' ? 0.58 : state === 'speaking' ? 0.28 + energyLevel * 0.45 : state === 'celebrate' ? 0.65 : 0.18
    haloMat.opacity += (targetOpacity - haloMat.opacity) * (1 - Math.exp(-dt * 8))
    const haloScale = state === 'listening' ? 1 + Math.sin(elapsed * 5.5) * 0.08 : state === 'speaking' ? 1 + energyLevel * 0.12 : 1
    halo.scale.setScalar(haloScale)
    haloMat.color.setHex(state === 'listening' ? 0x0284c7 : state === 'celebrate' ? 0x16a34a : 0x0d9488)

    gazeTarget.set(
      Three.MathUtils.clamp(pointerX * 1.15, -1.2, 1.2),
      Three.MathUtils.clamp(0.92 - pointerY * 0.35, 0.55, 1.3),
      4.2
    )
    character.update(dt, gazeTarget, false, state === 'listening', false, state === 'thinking')
    renderer.render(scene, camera)
  }

  requestAnimationFrame(draw)

  return {
    setState: applyState,
    setSpeech(energy: number) {
      energyLevel = energy
    },
    triggerGesture(name: string) {
      character.play(name, 1.8)
      if (name === 'Wave') character.classroomPose('welcome')
      else if (name === 'Clap' || name === 'Celebrate') character.classroomPose('correct')
      else if (name === 'Think') character.classroomPose('think')
      else if (name === 'Nod') character.classroomPose('explain')
    },
    stop() {
      active = false
    },
  }
}
