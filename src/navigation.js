import { Euler, MathUtils, Vector2, Vector3 } from 'three'

const { clamp } = MathUtils
const radius = 0.21
const pitchLimit = Math.PI / 2 - 0.01

// Slide a circular footprint around the rectangular cabinets, crates and bulkheads.
function walk(position, delta, deck) {
  // Substeps keep the centre outside the obstacles, even during a slow frame.
  const steps = Math.ceil(delta.length() / (radius * 0.5))
  for (let i = 0; i < steps; i++) {
    position.addScaledVector(delta, 1 / steps)
    // A correction along a rounded corner can push us into the adjacent cabinet.
    for (let pass = 0; pass < 2; pass++) {
      position.z = clamp(position.z, deck.nearZ, deck.farZ)
      for (const box of deck.obstacles) {
        const x = clamp(position.x, box.x - box.w, box.x + box.w)
        const z = clamp(position.z, box.z - box.d, box.z + box.d)
        const dx = position.x - x
        const dz = position.z - z
        const distance = Math.hypot(dx, dz)
        if (distance > 0 && distance < radius) {
          position.x = x + (dx / distance) * radius
          position.z = z + (dz / distance) * radius
        }
      }
    }
  }
}

export function createNavigation(canvas, camera) {
  const doc = canvas.ownerDocument
  const view = doc.defaultView
  const { position, rotation } = camera
  const lastPosition = new Vector3()
  const lastRotation = new Euler()
  const delta = new Vector3()
  const stick = new Vector2()
  const keys = new Set()
  let lastAspect, deck, walkPose, drag, thumb
  let paused = false

  function clear() {
    keys.clear()
    drag = thumb = null
    stick.set(0, 0)
  }

  function reset() {
    if (!deck) return
    clear()
    walkPose = null
    const start = deck.start(camera.aspect)
    position.set(start.x, deck.eyeHeight, start.z)
    rotation.set(start.pitch, start.yaw, 0, 'YXZ')
  }

  function setFree(enabled) {
    if (!deck || enabled === !!walkPose) return
    clear()
    if (enabled) {
      walkPose = { position: position.clone(), rotation: rotation.clone() }
    } else {
      // A tester may have flown outside the hull, or into a solid object.
      position.copy(walkPose.position)
      rotation.copy(walkPose.rotation)
      walkPose = null
    }
  }

  function look(dx, dy, sensitivity) {
    const pitch = clamp(rotation.x - dy * sensitivity, -pitchLimit, pitchLimit)
    rotation.set(pitch, rotation.y - dx * sensitivity, 0, 'YXZ')
  }

  view.addEventListener('blur', clear)
  doc.addEventListener('visibilitychange', clear)
  view.addEventListener('keydown', (e) => {
    if (!deck || paused || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) return
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (!e.repeat) keys.add(e.code)
  })
  view.addEventListener('keyup', (e) => keys.delete(e.code))
  doc.addEventListener('pointerlockchange', () => {
    if (doc.pointerLockElement !== canvas) clear()
    else if (paused) doc.exitPointerLock()
  })
  doc.addEventListener('mousemove', (e) => {
    if (!paused && doc.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0021)
  })

  // On touchscreens the left thumb steers from wherever it landed. Swiping
  // with the other thumb looks around independently, including while walking.
  canvas.addEventListener('pointerdown', (e) => {
    if (!deck || paused || doc.pointerLockElement || e.button !== 0) return
    const point = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (e.pointerType === 'touch' && e.offsetX < canvas.clientWidth / 2) {
      if (thumb) return
      thumb = point
    } else {
      if (drag) return
      drag = { ...point, distance: 0 }
    }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (thumb?.id === e.pointerId) {
      stick.set(e.clientX - thumb.x, e.clientY - thumb.y)
      const distance = stick.length()
      stick.setLength(clamp((distance - 5) / 48, 0, 1))
    } else if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      drag.distance += Math.hypot(dx, dy)
      drag.x = e.clientX
      drag.y = e.clientY
      look(dx, dy, e.pointerType === 'touch' ? 0.0044 : 0.0038)
    }
  })
  function release(e) {
    if (drag?.id === e.pointerId) drag = null
    if (thumb?.id === e.pointerId) {
      thumb = null
      stick.set(0, 0)
    }
  }
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  canvas.addEventListener('pointerup', async (e) => {
    const capture = drag?.id === e.pointerId && drag.distance < 4 && e.pointerType === 'mouse'
    release(e)
    if (capture) {
      try {
        await canvas.requestPointerLock?.()
      } catch {
        // Dragging still works when pointer lock is denied, e.g. in an iframe.
      }
    }
  })

  const held = (key) => Number(keys.has(key))
  function move(dt) {
    const dx = held('ArrowRight') - held('ArrowLeft')
    const dy = held('ArrowDown') - held('ArrowUp')
    if (dx || dy) look(dx, dy, dt * 1.65)
    const strafe = held('KeyD') - held('KeyA') + stick.x
    const back = held('KeyS') - held('KeyW') + stick.y
    const vertical = walkPose ? held('KeyE') - held('KeyQ') : 0
    if (!strafe && !back && !vertical) return

    // Walking stays on the deck. Free flight follows the gaze, with Q/E
    // moving along world Y even when looking straight up or down.
    const pitch = walkPose ? rotation.x : 0
    const z = back * Math.cos(pitch)
    const c = Math.cos(rotation.y)
    const s = Math.sin(rotation.y)
    delta.set(strafe * c + z * s, vertical - back * Math.sin(pitch), z * c - strafe * s)
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const speed = walkPose ? 2.6 : 1.72
    delta.clampLength(0, 1).multiplyScalar(speed * (sprint ? 2 : 1) * dt)
    if (walkPose) position.add(delta)
    else walk(position, delta, deck)
  }

  function update(dt) {
    if (!deck) return false
    if (!paused) move(clamp(dt, 0, 0.1))
    const fov = deck.fov(camera.aspect)
    const resized = camera.aspect !== lastAspect || camera.fov !== fov
    if (resized) {
      lastAspect = camera.aspect
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // Only a changed view invalidates accumulated samples. Pushing against
    // a wall or holding opposite keys can leave the camera perfectly still.
    if (!resized && lastRotation.equals(rotation) && lastPosition.equals(position)) return false
    lastPosition.copy(position)
    lastRotation.copy(rotation)
    camera.updateMatrixWorld()
    return true
  }

  return {
    enter(navigation) {
      deck = navigation
      reset()
    },
    update,
    reset,
    setFree,
    get free() {
      return !!walkPose
    },
    setPaused(value) {
      paused = value
      if (paused) {
        clear()
        if (doc.pointerLockElement === canvas) doc.exitPointerLock()
      }
    },
  }
}
