// Everything is synthesized locally. No audio context until sound is enabled.
export function soundscape(button) {
  let ctx,
    master,
    noise,
    enabled = false
  const gain = (level, destination) => {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(destination)
    return g
  }
  const oscillator = (hz, level, to) => {
    const osc = ctx.createOscillator()
    osc.frequency.value = hz
    osc.connect(gain(level, to))
    osc.start()
    return osc
  }
  const start = () => {
    ctx = new AudioContext()
    master = gain(0, ctx.destination)
    noise = ctx.createBuffer(1, 3 * ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const hum = gain(0.16, master)
    for (const f of [43, 43.17, 86.2, 127, 171.9, 216]) {
      const o = oscillator(f, 42 / f, hum)
      oscillator(0.073, 0.22, o.frequency)
    }
    const fan = ctx.createBufferSource()
    fan.buffer = noise
    fan.loop = true
    const filter = ctx.createBiquadFilter()
    filter.frequency.value = 480
    oscillator(0.11, 65, filter.frequency)
    fan.connect(filter)
    filter.connect(gain(0.36, master))
    fan.start()
  }
  button.onclick = () => {
    if (!ctx) start()
    enabled = !enabled
    if (enabled) ctx.resume()
    master.gain.setTargetAtTime(enabled ? 0.46 : 0, ctx.currentTime, 0.12)
    button.setAttribute('aria-pressed', enabled)
    const title = enabled ? 'Mute sound' : 'Enable sound'
    button.setAttribute('aria-label', title)
    button.title = title + ' (M)'
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend()
    else if (enabled) ctx.resume()
  })
  return () => {
    if (!enabled || !ctx) return
    const now = ctx.currentTime,
      level = gain(0.37, master)
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
    const step = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter()
    step.buffer = noise
    step.playbackRate.value = 0.82 + Math.random() * 0.4
    filter.frequency.value = 1100
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.12)
    step.connect(filter)
    filter.connect(level)
    step.start(now, Math.random(), 0.27)
    const thud = oscillator(105, 0.48, level)
    thud.frequency.exponentialRampToValueAtTime(41, now + 0.15)
    thud.stop(now + 0.25)
  }
}
