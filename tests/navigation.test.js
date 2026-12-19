import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { createNavigation } from '../src/navigation.js'

const deck = {
  eyeHeight: 1.5,
  start: () => ({ x: 0, z: 0, yaw: 0, pitch: 0 }),
  fov: (aspect) => (aspect < 1 ? 80 : 66),
  nearZ: -3,
  farZ: 2,
  obstacles: [{ x: 0, z: -1, w: 0.6, d: 0.05 }],
}

function setup() {
  const view = new EventTarget()
  const doc = new EventTarget()
  const canvas = new EventTarget()
  doc.defaultView = view
  canvas.ownerDocument = doc
  canvas.clientWidth = 800
  canvas.setPointerCapture = () => {}
  canvas.requestPointerLock = () => {
    doc.pointerLockElement = canvas
  }
  doc.exitPointerLock = () => {
    doc.pointerLockElement = null
  }
  const send = (target, type, props = {}) => target.dispatchEvent(Object.assign(new Event(type), props))
  const key = (code, down = true) => send(view, down ? 'keydown' : 'keyup', { code })
  const pointer = (type, id, x, y, device = 'touch') =>
    send(canvas, 'pointer' + type, {
      pointerId: id,
      pointerType: device,
      clientX: x,
      offsetX: x,
      clientY: y,
      button: 0,
    })
  const camera = new PerspectiveCamera()
  const nav = createNavigation(canvas, camera)
  nav.enter(deck)
  assert.ok(nav.update(0))
  return { nav, camera, key, pointer, view, doc, send }
}

test('only a changed pose or projection invalidates samples, even across a resize or pause', () => {
  const { nav, camera, key } = setup()
  assert.equal(nav.update(0.02), false)
  key('KeyA')
  key('KeyD')
  assert.equal(nav.update(0.02), false)
  nav.setPaused(true)
  camera.aspect = 2
  assert.equal(nav.update(0.02), true)
  assert.equal(camera.fov, 66)
  camera.aspect = 0.8
  assert.equal(nav.update(0.02), true)
  assert.equal(camera.fov, 80)
  assert.equal(nav.update(0.02), false)
})

test('walking normalizes diagonals, supports sprint and stops on release, pause or focus loss', () => {
  const { nav, key, camera, send, view } = setup()
  const start = camera.position.clone()
  key('KeyW')
  key('KeyA')
  key('ShiftRight')
  assert.equal(nav.update(0.1), true)
  assert.ok(camera.position.x < 0 && camera.position.z < 0)
  assert.ok(Math.abs(camera.position.distanceTo(start) - 0.344) < 1e-8)
  key('KeyA', false)
  key('KeyW', false)
  assert.equal(nav.update(0.1), false)
  key('KeyD')
  send(view, 'blur')
  assert.equal(nav.update(0.1), false)
  key('KeyS')
  nav.setPaused(true)
  key('ArrowUp')
  nav.setPaused(false)
  assert.equal(nav.update(0.1), false)
})

test('thin obstacles block sprinting, allow sliding, and the far door stops walking', () => {
  const { nav, key, camera } = setup()
  key('KeyW')
  key('ShiftLeft')
  for (let i = 0; i < 10; i++) nav.update(0.1)
  assert.ok(Math.abs(camera.position.z + 0.74) < 1e-8)
  assert.equal(nav.update(0.1), false)
  key('KeyD')
  for (let i = 0; i < 6; i++) nav.update(0.1)
  assert.ok(camera.position.x > 1 && camera.position.z < -1)
  key('KeyD', false)
  for (let i = 0; i < 10; i++) nav.update(0.1)
  assert.equal(camera.position.z, deck.nearZ)
  assert.equal(camera.position.y, deck.eyeHeight)
})

test('flight follows gaze and allows vertical movement and clipping, then restores walking pose', () => {
  const { nav, key, camera } = setup()
  key('ArrowUp')
  nav.update(0.1)
  key('ArrowUp', false)
  key('KeyW')
  nav.update(0.1)
  assert.equal(camera.position.y, deck.eyeHeight)
  const start = camera.position.clone()
  const direction = camera.getWorldDirection(new Vector3())
  nav.setFree(true)
  key('KeyW')
  for (let i = 0; i < 15; i++) nav.update(0.1)
  assert.ok(camera.position.z < deck.nearZ)
  assert.ok(camera.position.y > start.y)
  assert.ok(camera.position.clone().sub(start).normalize().distanceTo(direction) < 1e-8)
  key('KeyW', false)
  const before = camera.position.y
  key('KeyQ')
  nav.update(0.1)
  assert.ok(camera.position.y < before)
  key('KeyQ', false)
  key('KeyE')
  key('ArrowRight')
  nav.update(0.1)
  assert.equal(camera.position.y, before)
  nav.setFree(false)
  assert.ok(nav.update(0.1))
  assert.deepEqual(camera.position, start)
  assert.deepEqual(camera.getWorldDirection(new Vector3()), direction)
  assert.equal(nav.update(0.1), false)
  nav.setFree(true)
  nav.enter({ ...deck, eyeHeight: 1.65 })
  assert.equal(nav.free, false)
  assert.equal(camera.position.y, 1.65)
})

test('touch steering and look work simultaneously and release independently', () => {
  const { nav, pointer, camera } = setup()
  pointer('down', 1, 100, 300)
  pointer('down', 2, 600, 300)
  pointer('move', 1, 100, 240)
  pointer('move', 2, 660, 280)
  nav.update(0.05)
  assert.ok(camera.rotation.x > 0 && camera.rotation.y < 0)
  assert.ok(camera.position.z < 0 && camera.position.x > 0)
  pointer('up', 2, 660, 280)
  assert.equal(nav.update(0.05), true)
  pointer('cancel', 1, 100, 240)
  assert.equal(nav.update(0.05), false)
})

test('a mouse drag rotates without capture, a click locks the pointer and pausing releases it', () => {
  const { nav, pointer, doc, send } = setup()
  pointer('down', 1, 100, 100, 'mouse')
  pointer('move', 1, 200, 100, 'mouse')
  pointer('up', 1, 200, 100, 'mouse')
  assert.equal(nav.update(0.02), true)
  assert.ok(!doc.pointerLockElement)
  pointer('down', 1, 200, 100, 'mouse')
  pointer('up', 1, 200, 100, 'mouse')
  assert.ok(doc.pointerLockElement)
  send(doc, 'mousemove', { movementX: 10, movementY: -20 })
  assert.equal(nav.update(0.02), true)
  nav.setPaused(true)
  assert.ok(!doc.pointerLockElement)
  assert.equal(nav.update(0.02), false)
})
