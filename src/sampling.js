function halton(index, base) {
  let result = 0
  for (let weight = 1 / base; index > 0; weight /= base) {
    result += (index % base) * weight
    index = Math.floor(index / base)
  }
  return result
}

// Subpixel camera jitter plus a rotating representative pixel for each
// block of secondary rays. Every pixel is visited once per complete cycle.
export function sampleOffset(sample, stride, moving) {
  const center = Math.floor(stride / 2)
  if (moving) return [0, 0, center, center]
  const x = (center + sample) % stride
  const y = (x + Math.floor(sample / stride)) % stride
  return [halton(sample + 1, 2) - 0.5, halton(sample + 1, 3) - 0.5, x, y]
}

export function viewport(w, h, dpr) {
  const ratio = Math.min(dpr, Math.sqrt(2400000 / (w * h)), 4096 / Math.max(w, h))
  return [Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio))]
}

export class Sampler {
  constructor() {
    this.traced = false
    this.adaptive = true
    this.pixels = 820000
    this.otherPixels = 400000
    this.invalidate()
  }

  // Keep the learned navigation budget for each renderer. Never carry
  // accumulated pixels or outstanding frame measurements across modes.
  configure(traced, adaptive) {
    if (this.traced === traced && this.adaptive === adaptive) return
    if (traced !== this.traced) {
      const pixels = this.pixels
      this.pixels = this.otherPixels
      this.otherPixels = pixels
    }
    this.traced = traced
    this.adaptive = adaptive
    this.invalidate()
  }

  invalidate() {
    this.samples = 0
    this.lastMove = -Infinity
    this.costs = []
    this.epoch = (this.epoch || 0) + 1
  }

  plan(now, changed, w, h, target) {
    if (changed) this.lastMove = now
    const moving = now - this.lastMove < 95
    if (moving !== this.moving || w !== this.w || h !== this.h || target !== this.target) {
      this.samples = 0
      this.costs = []
      this.epoch++
      Object.assign(this, { moving, w, h, target })
    }
    const scale = moving && this.adaptive ? Math.min(1, Math.sqrt(this.pixels / (w * h))) : 1
    const width = Math.max(1, Math.round(w * scale))
    const height = Math.max(1, Math.round(h * scale))
    const stride = moving ? 4 : width * height > 1050000 ? 3 : 2
    return {
      width,
      height,
      stride,
      moving,
      traced: this.traced,
      epoch: this.epoch,
      sample: moving ? 0 : this.samples++,
    }
  }

  // The queue fence includes pressure from previous frames. Reject outdated
  // completions after a resize or mode change. Use the median of eight completed frames.
  complete(plan, milliseconds) {
    if (!this.adaptive || !plan.moving || plan.epoch !== this.epoch) return
    this.costs.push(milliseconds)
    if (this.costs.length < 8) return
    const ms = this.costs.sort((a, b) => a - b)[4]
    this.costs.length = 0
    const budget = 1000 / this.target
    if (ms > 0.96 * budget || ms < 0.69 * budget) {
      const ratio = Math.max(0.65, Math.min(1.22, (0.83 * budget) / ms))
      this.pixels = Math.max(145000, Math.min(this.w * this.h, Math.round(this.pixels * ratio)))
    }
  }
}
