import { PerspectiveCamera, WebGPUCoordinateSystem } from 'three'
import { createRenderer } from './renderer.js'
import { createNavigation } from './navigation.js'
import { soundscape } from './deepspace/audio.js'
import { Sampler, viewport } from './sampling.js'

const decks = [
  {
    id: 'operations',
    name: 'Operations',
    deck: 'Deck 07',
    build: async () => (await import('./deepspace/scene.js')).buildScene(),
  },
  {
    id: 'gallery',
    name: 'Gallery',
    deck: 'Deck 03',
    build: async () => (await import('./deepspace/gallery.js')).buildGallery(),
  },
]
const $ = (id) => document.getElementById(id)
const canvas = $('view')
const body = document.body.classList
const camera = new PerspectiveCamera(68, innerWidth / innerHeight, 0.025, 80)
camera.coordinateSystem = WebGPUCoordinateSystem
camera.updateProjectionMatrix()
const navigation = createNavigation(canvas, camera)
const step = soundscape($('audio'))
const sampler = new Sampler()
const settings = { target: 60, exposure: 1, bloom: 1, fog: 1 }
let renderer, scene, requested, dialog
let failed = false
let frames = 0,
  rateStart = 0,
  last = 0,
  pending = 0,
  distance = 0

function unavailable(error) {
  console.error(error)
  if (failed) return
  failed = true
  navigation.setPaused(true)
  closeModal()
  body.add('loading', 'error')
  const unsupported = error.message === 'WebGPU unavailable'
  $('status').textContent = unsupported ? 'WebGPU unavailable' : 'Unable to render the deck'
  $('reason').textContent = unsupported
    ? 'Open this page over HTTPS or localhost in a browser with WebGPU and hardware acceleration enabled.'
    : error.message
  $('reload').hidden = false
  $('reload').onclick = () => location.reload()
}

// The native close event is deferred to a later frame. Resume input
// synchronously so a key pressed just after Escape isn't dropped.
function closeModal() {
  if (!dialog) return
  dialog.close()
  dialog = null
  navigation.setPaused(!scene || failed)
}

function showModal(id) {
  if (dialog) return closeModal()
  navigation.setPaused(true)
  dialog = $(id)
  dialog.showModal()
}

for (const element of document.querySelectorAll('dialog')) {
  const close = document.createElement('button')
  close.className = 'close icon'
  close.setAttribute('aria-label', 'Close')
  close.innerHTML = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>'
  element.append(close)
  close.onclick = closeModal
  element.oncancel = (e) => {
    e.preventDefault()
    closeModal()
  }
  element.onclick = (e) => {
    const r = element.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal()
  }
}
$('location').onclick = () => showModal('scenes')
$('help').onclick = () => showModal('controls')
$('settings').onclick = () => showModal('preferences')
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}
document.addEventListener('fullscreenchange', () => {
  const btn = $('fullscreen')
  btn.title = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen'
  btn.setAttribute('aria-pressed', !!document.fullscreenElement)
  btn.setAttribute('aria-label', btn.title)
})
document.addEventListener('pointerlockchange', () => {
  body.toggle('locked', !!document.pointerLockElement)
  if (!document.pointerLockElement) body.remove('clean')
})

function updateCamera() {
  $('camera').setAttribute('aria-pressed', navigation.free)
  $('flight').checked = navigation.free
  $('mode').textContent = navigation.free ? 'Exit free camera' : 'Free camera'
  document.querySelector('.fly').hidden = !navigation.free
  document.querySelector('.sprint').hidden = navigation.free
}
function toggleFree() {
  navigation.setFree(!navigation.free)
  updateCamera()
}
$('camera').onclick = $('flight').onchange = toggleFree
$('reset').onclick = () => {
  closeModal()
  navigation.reset()
  updateCamera()
  sampler.invalidate()
}
function togglePrimary() {
  $('primary').value = sampler.traced ? 'hybrid' : 'traced'
  preferences()
}
$('togglePrimary').onclick = togglePrimary

function preferences() {
  const adaptive = $('resolution').value === 'adaptive'
  sampler.configure($('primary').value === 'traced', adaptive)
  $('primaryMode').textContent = sampler.traced ? 'Ray traced' : 'Hybrid'
  $('target').disabled = !adaptive
  for (const key of ['fog', 'bloom', 'exposure', 'target']) {
    const el = $(key)
    const value = Number(el.value)
    if (key === 'fog' && settings.fog !== value) sampler.invalidate()
    if (el.type === 'range') el.nextElementSibling.value = value.toFixed(2)
    settings[key] = key === 'exposure' ? 2 ** value : value
  }
}
$('preferences').oninput = preferences
$('defaults').onclick = () => {
  for (const el of document.querySelectorAll('input[type=range]')) el.value = el.defaultValue
  $('primary').value = 'hybrid'
  $('resolution').value = 'adaptive'
  $('target').value = '60'
  navigation.setFree(false)
  updateCamera()
  preferences()
}
function select(deck) {
  closeModal()
  location.hash = deck.id
}
for (const [i, deck] of decks.entries()) {
  const button = document.createElement('button')
  button.innerHTML =
    '<span class="preview"></span><span><small>' +
    deck.deck +
    '</small>' +
    deck.name +
    '</span><kbd>' +
    (i + 1) +
    '</kbd>'
  button.dataset.scene = deck.id
  button.onclick = () => select(deck)
  $('decks').append(button)
  deck.button = button
}
window.addEventListener('keydown', (e) => {
  if (failed || !scene || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const shortcut = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
  if (shortcut && decks[shortcut[1] - 1]) return select(decks[shortcut[1] - 1])
  if (e.code === 'KeyH') return showModal('controls')
  if (dialog) return
  if (e.code === 'KeyP') togglePrimary()
  if (e.code === 'KeyC') toggleFree()
  if (e.code === 'KeyI') body.toggle('clean')
  if (e.code === 'KeyM') $('audio').click()
  if (e.code === 'KeyR') $('reset').click()
  if (e.code === 'Escape') body.remove('clean')
})

async function changeScene() {
  closeModal()
  const deck = decks.find((item) => item.id === location.hash.slice(1)) || decks[0]
  requested = deck
  scene = null
  navigation.setPaused(true)
  body.add('loading')
  $('status').textContent = 'Loading ' + deck.name
  $('deck').textContent = deck.deck
  $('level').textContent = deck.name
  for (const item of decks) item.button.setAttribute('aria-pressed', deck === item)
  try {
    deck.ready ??= deck.build().then((world) => renderer.prepare(world))
    const active = await deck.ready
    if (requested !== deck || failed) return
    scene = active
    camera.aspect = innerWidth / innerHeight
    navigation.enter(scene.navigation)
    navigation.setPaused(false)
    updateCamera()
    sampler.invalidate()
    frames = rateStart = last = distance = 0
    $('fps').textContent = '—'
    canvas.setAttribute('aria-label', deck.name + ', ' + deck.deck)
    document.title = 'Ray · ' + deck.name
  } catch (error) {
    deck.ready = null
    if (requested === deck) unavailable(error)
  }
}

function tick(now) {
  if (failed) return
  requestAnimationFrame(tick)
  if (!scene || pending >= 1 || document.hidden || !innerWidth || !innerHeight) return
  submit(now).catch(unavailable)
}

let measuredEpoch = 0
let measuredSize = ''
const timings = []
function recordPrimaryTime(ms, epoch, width, height) {
  if (failed || epoch !== sampler.epoch || width + '×' + height !== measuredSize) return
  timings.push(ms)
  if (timings.length > 7) timings.shift()
  const median = [...timings].sort((a, b) => a - b)[Math.floor(timings.length / 2)]
  $('primaryTime').textContent = median.toFixed(1) + ' ms'
  $('primaryTime').hidden = false
}

async function submit(now) {
  const [width, height] = viewport(innerWidth, innerHeight, devicePixelRatio)
  if (width !== canvas.width || height !== canvas.height) {
    canvas.width = width
    canvas.height = height
  }
  camera.aspect = innerWidth / innerHeight
  const { x, z } = camera.position
  const changed = navigation.update(last ? (now - last) * 0.001 : 0)
  if (!navigation.free) {
    distance += Math.hypot(camera.position.x - x, camera.position.z - z)
    if (distance >= 0.71) {
      step()
      distance = 0
    }
  }
  last = now
  const plan = sampler.plan(now, changed, width, height, settings.target)
  if (plan.epoch !== measuredEpoch) {
    measuredEpoch = plan.epoch
    frames = rateStart = timings.length = 0
    $('fps').textContent = '—'
    $('primaryTime').hidden = true
  }
  const dimensions = plan.width + '×' + plan.height
  if (measuredSize !== dimensions) {
    measuredSize = dimensions
    timings.length = 0
    $('primaryTime').hidden = true
  }
  const start = performance.now()
  const active = scene
  pending++
  try {
    await renderer.draw(scene, camera, plan, settings)
  } finally {
    pending--
  }
  if (scene !== active || failed || plan.epoch !== sampler.epoch) return
  body.remove('loading')
  sampler.complete(plan, performance.now() - start)
  if ($('renderSize').textContent !== dimensions) $('renderSize').textContent = dimensions
  if (!rateStart) rateStart = now
  else frames++
  if (now - rateStart > 500) {
    $('fps').textContent = Math.round((1000 * frames) / (now - rateStart))
    frames = 0
    rateStart = now
  }
  $('samples').textContent = (plan.sample + 1).toLocaleString('en-US')
  $('unit').textContent = plan.sample ? 'samples' : 'sample'
  body.toggle('moving', plan.moving)
}

document.addEventListener('visibilitychange', () => {
  frames = rateStart = last = 0
})

async function start() {
  if (location.hash === '#gallery') $('status').textContent = 'Loading Gallery'
  renderer = await createRenderer(canvas, unavailable, recordPrimaryTime)
  window.addEventListener('hashchange', changeScene)
  changeScene()
  requestAnimationFrame(tick)
}
start().catch(unavailable)
