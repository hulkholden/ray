import test from 'node:test'
import assert from 'node:assert/strict'
import { Sampler, sampleOffset, viewport } from '../src/sampling.js'

test('navigation repeatedly clears history, stopping begins a new full-resolution average', () => {
  const s = new Sampler()
  const plan = (time, moved = false, w = 1920, h = 1080) => s.plan(time, moved, w, h, 60)
  assert.equal(plan(0).sample, 0)
  assert.equal(plan(16).sample, 1)
  for (const ms of [32, 48, 64]) {
    const p = plan(ms, true)
    assert.equal(p.sample, 0)
    assert.ok(p.moving && p.width < 1920)
  }
  assert.equal(plan(80).sample, 0)
  const still = plan(180)
  assert.equal(still.moving, false)
  assert.equal(still.width, 1920)
  assert.equal(still.sample, 0)
  assert.equal(plan(196).sample, 1)
  assert.equal(plan(212, false, 1080, 1920).sample, 0)
  assert.equal(plan(228, false, 1080, 1920).sample, 1)
  s.invalidate()
  assert.equal(plan(244, false, 1080, 1920).sample, 0)
})

test('secondary rays cover every pixel of a block while the primary jitter stays subpixel', () => {
  for (const stride of [2, 3, 4]) {
    const pixels = new Set()
    for (let i = 0; i < stride ** 2; i++) {
      const [dx, dy, x, y] = sampleOffset(i, stride, false)
      assert.ok(Math.max(Math.abs(dx), Math.abs(dy)) <= 0.5)
      assert.ok(x >= 0 && x < stride && y >= 0 && y < stride)
      pixels.add(x + y * stride)
    }
    assert.equal(pixels.size, stride ** 2)
  }
})

test('the moving pixel budget follows measured cost, rejects stale completions and respects target FPS', () => {
  const s = new Sampler()
  const initial = s.pixels
  const slow = s.plan(0, true, 1600, 900, 60)
  const feed = (plan, ms) => {
    for (let i = 0; i < 8; i++) s.complete(plan, ms)
  }
  feed(slow, 26)
  assert.ok(s.pixels < initial)
  const reduced = s.pixels
  const relaxed = s.plan(20, true, 1600, 900, 30)
  feed(slow, 50)
  assert.equal(s.pixels, reduced)
  feed(relaxed, 20)
  assert.ok(s.pixels > reduced)
  const stable = s.pixels
  feed(relaxed, 27)
  assert.equal(s.pixels, stable)
  feed(s.plan(200, false, 1600, 900, 30), 65)
  assert.equal(s.pixels, stable)
})

test('the drawing buffer fits the display and the GPU pixel budget', () => {
  assert.deepEqual(viewport(900, 600, 1), [900, 600])
  assert.deepEqual(viewport(600, 400, 2), [1200, 800])
  const [w, h] = viewport(3840, 2160, 2)
  assert.ok(w * h < 2403000)
  assert.ok(Math.abs(w / h - 16 / 9) < 0.001)
})

test('changing primary visibility clears history and keeps independent adaptive budgets', () => {
  const s = new Sampler()
  const plan = (moving = false) => s.plan(1000, moving, 1920, 1080, 60)
  const hybrid = plan()
  assert.equal(hybrid.traced, false)
  assert.equal(plan().sample, 1)
  const budget = s.pixels
  s.configure(true, true)
  const traced = plan()
  assert.equal(traced.traced, true)
  assert.equal(traced.sample, 0)
  assert.notEqual(traced.epoch, hybrid.epoch)
  assert.equal(traced.width, hybrid.width)
  assert.equal(traced.stride, hybrid.stride)
  s.configure(true, true)
  assert.equal(plan().sample, 1)
  const moving = plan(true)
  for (let i = 0; i < 8; i++) s.complete(moving, 45)
  const trained = s.pixels
  s.configure(false, true)
  for (let i = 0; i < 8; i++) s.complete(moving, 45)
  assert.equal(s.pixels, budget)
  s.configure(true, true)
  assert.equal(s.pixels, trained)
})

test('full moving resolution compares both renderers at the same size regardless of frame cost', () => {
  const s = new Sampler()
  for (const traced of [false, true]) {
    s.configure(traced, false)
    const budget = s.pixels
    const p = s.plan(0, true, 1920, 1080, 60)
    assert.equal(p.moving, true)
    assert.equal(p.width, 1920)
    assert.equal(p.height, 1080)
    for (let i = 0; i < 8; i++) s.complete(p, 50)
    assert.equal(s.pixels, budget)
    s.configure(traced, true)
    assert.ok(s.plan(10, true, 1920, 1080, 60).width < 1920)
  }
})
