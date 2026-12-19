import * as T from 'three'
import { plane, m } from './geometry.js'

function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const texture = new T.CanvasTexture(c)
  texture.anisotropy = 4
  return [c.getContext('2d'), texture]
}
const aqua = '#68e7ff',
  muted = '#35798e',
  pale = '#b9f9fb',
  green = '#71ffa8',
  warm = '#ff9e43',
  red = '#ff452c'
const tau = Math.PI * 2
const text = (ctx, x, y, s, color = pale, size = 12) => {
  ctx.fillStyle = color
  ctx.font = 'bold ' + size + 'px "Courier New", monospace'
  ctx.fillText(s, x, y)
}
const line = (ctx, c, x, y, X, Y, width = 1) => {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(X, Y)
  ctx.lineWidth = width
  ctx.strokeStyle = c
  ctx.stroke()
}
function rect(ctx, c, x, y, w, h) {
  ctx.fillStyle = c
  ctx.fillRect(x, y, w, h)
}
function ring(ctx, c, x, y, r, lw = 1, start = 0, end = tau) {
  ctx.beginPath()
  ctx.arc(x, y, r, start, end)
  ctx.strokeStyle = c
  ctx.lineWidth = lw
  ctx.stroke()
}
const panels = {
  radar: [0, 0, 768, 384, navigation, track],
  wave: [0, 384, 768, 384, analyzer, spectrum],
  orbit: [768, 0, 480, 256, astrometry, rotateOrbit],
  bus: [768, 256, 480, 276, bus, transmit],
  log: [1248, 0, 288, 496, messages, scroll],
  aux: [1248, 496, 288, 198, oxygen, sampleOxygen],
  spec: [768, 532, 480, 236, receiver, spectrum],
  env: [0, 768, 768, 256, atmosphere, pressure],
  ring: [768, 768, 512, 256, traffic, arrivals],
  standby: [1280, 768, 256, 256, repeater, beacon],
}

// The gallery's flat panels use a wider atlas with four extra programs.
const telemetry = {
  levels: [1536, 0, 224, 448, coolant, flow],
  seal: [1760, 0, 224, 448, isolation, monitorSeal],
  pump: [1536, 448, 432, 360, circulator, turbine],
  hatch: [1536, 808, 512, 160, door, status],
}

// Relative emission travels in the same
// packed attribute as the LEDs, so each bay can still be batched.
const gain = {
  radar: 1,
  wave: 1.05,
  orbit: 1.03,
  bus: 0.97,
  log: 0.91,
  aux: 1.12,
  spec: 0.94,
  env: 0.88,
  ring: 0.96,
  standby: 1.18,
  levels: 1.26,
  seal: 0.97,
  pump: 0.86,
  hatch: 1.06,
}
export function galleryScreen(p, name, x, y, z, w, h) {
  const [a, b, width, height] = panels[name] ?? telemetry[name]
  const material = { ...m.screen, glow: gain[name], roughness: 0.16 }
  return plane(p, material, x, y, z, w, h, [
    (a + 2) / 2048,
    (b + 2) / 1024,
    (width - 4) / 2048,
    (height - 4) / 1024,
  ])
}

export function screen(p, name, x, y, z, w, h) {
  const [a, b, width, height] = panels[name]
  const crt = name === 'aux' || name === 'standby'
  const sag = crt ? 0.0068 : name === 'radar' || name === 'wave' ? 0.0024 : 0.0035
  const warp = crt ? 0.024 : 0.004
  const pane = new T.PlaneGeometry(w, h, crt ? 24 : 16, crt ? 18 : 12)
  const { position, uv, normal } = pane.attributes
  const n = new T.Vector3()
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      sx = 2 * u - 1,
      sy = 2 * v - 1
    // Two parabolic sections blend into an elliptical crown. The full
    // perimeter stays flush against the gasket, including the four corners.
    const fx = 1 - sx * sx,
      fy = 1 - sy * sy
    position.setZ(i, sag * fx * fy)
    n.set((4 * sag * sx * fy) / w, (4 * sag * sy * fx) / h, 1).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    uv.setXY(
      i,
      (a + 2 + (width - 4) * (u - warp * sx * fx)) / 1536,
      1 - (b + 2 + (height - 4) * (1 - v + warp * sy * fy)) / 1024,
    )
  }
  const display = new T.Mesh(pane, {
    ...m.screen,
    color: new T.Color(0xffffff),
    glow: gain[name],
    roughness: crt ? 0.25 : 0.17,
  })
  display.position.set(x, y, z)
  p.add(display)
  return display
}

export function instruments(gallery) {
  // Bake all the scales, star charts, bezels and type in a second canvas. Only
  // the live cursors, signal traces and changing values have to be drawn again.
  const [c, displays] = canvas(gallery ? 2048 : 1536, 1024)
  const plate = document.createElement('canvas')
  plate.width = c.canvas.width
  plate.height = c.canvas.height
  const tiles = Object.values(gallery ? { ...panels, ...telemetry } : panels)
  function paint(ctx, layer, t) {
    for (const [x, y, w, h, draw, animate] of tiles) {
      ctx.save()
      ctx.translate(x, y)
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.clip()
      if (layer === 'fixed') {
        draw(ctx, w, h)
        faceplate(ctx, w, h, draw === oxygen || draw === repeater)
      } else animate(ctx, t, w, h)
      ctx.restore()
    }
  }
  paint(plate.getContext('2d'), 'fixed')
  let last = -1
  function update(t) {
    const frame = Math.floor(t * 15)
    if (last === frame) return
    last = frame
    c.drawImage(plate, 0, 0)
    paint(c, 'live', t)
    displays.needsUpdate = true
  }
  update(0)
  return { displays, update }
}

const orange = '#ff671e',
  lime = '#bdfd32',
  pink = '#ff169e'
const dark = '#04141b',
  blue = '#47befa',
  gold = '#ffe363'
const hex = (n) => (n & 65535).toString(16).toUpperCase().padStart(4, '0')

function outline(c, color, x, y, w, h, lw = 1) {
  c.strokeStyle = color
  c.lineWidth = lw
  c.strokeRect(x, y, w, h)
}

function path(c, color, points, width = 1) {
  c.beginPath()
  c.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  if (width) {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}

function oval(c, color, x, y, rx, ry, a = 0, lw = 1) {
  c.beginPath()
  c.ellipse(x, y, rx, ry, a, 0, tau)
  c.lineWidth = lw
  c.strokeStyle = color
  c.stroke()
}

function grid(c, color, x, y, w, h, step) {
  for (let i = 0; i <= w; i += step) rect(c, color, x + i, y, 1, h)
  for (let i = 0; i <= h; i += step) rect(c, color, x, y + i, w, 1)
}

function glass(c, w, h, color, rim, spacing = 14) {
  const light = c.createRadialGradient(w * 0.45, h * 0.48, 0, w * 0.45, h * 0.48, w * 0.56)
  light.addColorStop(0, color)
  light.addColorStop(1, rim)
  rect(c, light, 0, 0, w, h)
  grid(c, '#79e5ff0d', 6, 6, w - 12, h - 12, spacing)
  outline(c, '#68e7ff80', 5, 5, w - 10, h - 10)
}

// These are shallow scratches in the anti-glare coating, dim pixels,
// and shadows cast by the lip of the physical monitor. Render just once.
function faceplate(c, w, h, crt) {
  let seed = 367 * w + h
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < (w * h) / 115; i++) {
    const x = random() * w,
      y = random() * h
    rect(c, i % 3 ? '#00081577' : '#a2faff46', x, y, 0.65 + random(), 1)
    if (i % 65 === 0) line(c, '#99eaff31', x, y, x + 2 + random() * 12, y + random() * 5 - 3, 0.7)
  }
  for (const vertical of [false, true]) {
    const len = vertical ? h : w
    const g = c.createLinearGradient(0, 0, vertical ? 0 : w, vertical ? h : 0)
    const fade = Math.min(0.13, (crt ? 24 : 13) / len)
    g.addColorStop(0, '#01050be0')
    g.addColorStop(fade * 0.45, '#010c162f')
    g.addColorStop(fade, '#05122600')
    g.addColorStop(1 - fade, '#05122600')
    g.addColorStop(1 - fade * 0.44, '#06121e1f')
    g.addColorStop(1, '#01050bc8')
    rect(c, g, 0, 0, w, h)
  }
  if (crt) {
    const edge = c.createRadialGradient(
      w * 0.48,
      h * 0.49,
      h * 0.3,
      w * 0.48,
      h * 0.49,
      Math.hypot(w, h) * 0.5,
    )
    edge.addColorStop(0, '#5198af00')
    edge.addColorStop(0.68, '#5198af0c')
    edge.addColorStop(1, '#00101c9b')
    rect(c, edge, 0, 0, w, h)
  }
}

function meter(c, color, x, y, r, count, len, width = 1, major = 5) {
  c.save()
  c.translate(x, y)
  for (let i = 0; i < count; i++) {
    const long = i % major === 0
    rect(c, color, -width * 0.5, -r, width, long ? len * 1.8 : len)
    c.rotate(tau / count)
  }
  c.restore()
}

function stars(c, x, y, w, h, count) {
  let seed = 461
  const noise = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
  for (let i = 0; i < count; i++) {
    const px = x + noise() * w,
      py = y + noise() * h,
      r = 0.55 + noise() ** 4 * 1.3
    rect(c, i % 9 ? '#85fffcb0' : pale, px, py, r, r)
    if (!(i % 43)) {
      line(c, '#aeffffa0', px - 4, py, px + 4, py)
      line(c, '#aeffffa0', px, py - 4, px, py + 4)
    }
  }
}

// Fine monospaced register banks are baked once at native atlas resolution.
function bank(c, x, y, w, h, color, title, cols = 2) {
  rect(c, color + '28', x, y, w, h)
  outline(c, color + '90', x, y, w, h)
  rect(c, color + '65', x, y, w, 11)
  text(c, x + 3, y + 9, title, pale, 9)
  for (let j = 0; j < cols; j++) {
    const left = x + 3 + (j * (w - 3)) / cols
    for (let i = 0; i < h - 21; i += 9) {
      const value = hex((j + 1) * 5233 + x * 3183 + y * 1337 + i * 1573)
      text(c, left, y + 20 + i, value, (i + j) % 7 === 0 ? pale : color, 8)
    }
  }
}

function navigation(c, w, h) {
  glass(c, w, h, '#071619', '#020c12', 10)
  grid(c, '#58bed521', 6, 5, 755, 320, 40)
  stars(c, 16, 22, 724, 285, 290)
  // Residual low-energy returns and the fainter secondary deflection grid.
  grid(c, '#82bdb910', 9, 21, 748, 298, 5)
  for (let j = 0; j < 6; j++) {
    const x = 81 + 92 * j
    rect(c, '#78ccc615', x, 22, 2, 294)
    rect(c, muted, x, 314, 7, 2)
    text(c, x + 9, 317, (j * 1.25).toFixed(2), muted, 7)
  }
  line(c, aqua, 10, 20, 757, 20)
  for (let i = 0; i < 124; i++) rect(c, i % 10 ? muted : pale, 14 + i * 6, 18, 1, i % 10 ? 5 : 10)
  text(c, 13, 16, 'N01  ORBITAL NAVIGATION   /   EUROPA    37.28°N   128.44°W', aqua, 10)
  text(c, 625, 16, 'PRIME  •  INRTL    1:200', pale, 9)

  // Projected orbital mesh and crossing ground tracks.
  const x = 198,
    y = 168
  for (const r of [38, 69, 108, 143]) ring(c, '#5abcb5a6', x, y, r, 1.2)
  for (const rx of [64, 125]) oval(c, '#69beb5ac', x, y, rx, 143, -0.19)
  for (const dy of [-86, 0, 86]) {
    const dx = Math.sqrt(143 * 143 - dy * dy)
    line(c, '#5dc7cfad', x - dx, y + dy, x + dx, y + dy)
  }
  line(c, '#67b4b9aa', x - 28, y - 141, x + 28, y + 141)
  line(c, '#67b4b9aa', 10, 243, x, y)
  meter(c, '#7be7d184', x, y, 144, 120, 3)
  c.setLineDash([4, 5])
  line(c, warm, 12, y, 690, y)
  line(c, pale, 21, 249, 363, 249)
  c.setLineDash([])
  path(c, '#73e0fa95', [156, 103, 178, 108, 221, 126, 232, 148, 214, 150, x, y], 1.5)
  path(c, '#e58c4899', [x, y, 177, 215, 158, 222, 149, 213], 1.5)
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 16,
      u = x + 137 * Math.cos(a),
      v = y + 137 * Math.sin(a)
    text(c, u - 6, v + 3, String(j * 225).padStart(4, '0'), muted, 7)
  }
  // Ground-track predictions in the tangent plane of each pass.
  c.setLineDash([4, 3, 1, 4])
  for (let j = 0; j < 4; j++) {
    const a = (j - 2) * 0.35
    oval(c, j % 2 ? '#6eeea45c' : '#6497ab80', 193, 163, 129 - j * 9, 27 + 11 * j, a, 0.84)
  }
  c.setLineDash([])
  for (const [x, y, w, code] of [
    [93, 87, 24, 'H12'],
    [226, 61, 29, 'L04'],
    [252, 208, 20, 'S39'],
    [152, 223, 31, 'D30'],
  ]) {
    path(c, '#89ff9e8d', [x, y, x + 7, y - 11, x + w, y - 11])
    text(c, x + 9, y - 14, code, '#87cda9', 7)
    rect(c, green, x - 1, y - 1, 3, 3)
  }
  path(
    c,
    '#5bc5f9a6',
    [158, 102, 167, 104, 177, 95, 186, 99, 194, 116, 213, 125, 219, 137, 220, 151, 198, 168],
  )
  path(c, warm, [317, 265, 326, 257, 330, 244], 2)
  // Two-dimensional ship silhouette indicating approach vector.
  path(c, aqua, [278, 285, 297, 278, 305, 267, 310, 277, 331, 287, 309, 285, 306, 290, 299, 285], 0)
  text(c, 273, 301, 'RCS / +3.8', pale, 9)
  for (let i = 0; i < 4; i++) {
    const a = 30 + i * 77,
      col = i === 2 ? gold : aqua
    rect(c, col + '49', 12, a, 39, 13)
    text(c, 14, a + 10, ['AZ +1', 'GND', 'REF', 'VEL'][i], col, 10)
    text(c, 14, a + 22, ['142.3', '1.06', '00.0', '+0.13'][i], pale, 9)
  }

  // Orange azimuth tape. Keep each band individually readable at oblique angles.
  const u = 520,
    v = 166
  for (const [r, col, lw] of [
    [141, orange, 3.5],
    [134, warm, 1.2],
    [118, red, 1.3],
    [107, '#11669d', 5],
    [91, red, 2.3],
    [65, '#b655374f', 1],
  ])
    ring(c, col, u, v, r, lw)
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    ring(c, j % 3 ? '#ff361e65' : '#437aba79', u, v, 111, 10, a + 0.04, a + 0.24)
    if (j % 2) ring(c, '#e7bca4ae', u, v, 147, 1, a + 0.07, a + 0.12)
    ring(c, '#ff4c173e', u, v, 138, 12, a + 0.004, a + 0.335)
  }
  meter(c, orange, u, v, 146, 72, 5, 3, 9)
  meter(c, '#ff391d', u, v, 116, 60, 9, 5, 10)
  meter(c, '#ffaa4c', u, v, 133, 180, 3, 1)
  meter(c, '#f76c3490', u, v, 98, 120, 2, 1)
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12 - Math.PI / 2
    text(
      c,
      u + 125 * Math.cos(a) - 7,
      v + 125 * Math.sin(a) + 3,
      String(j * 30).padStart(3, '0'),
      j % 3 ? warm : pale,
      8,
    )
    if (j % 3 === 0)
      line(
        c,
        '#f4915f91',
        u + 19 * Math.cos(a),
        v + 19 * Math.sin(a),
        u + 114 * Math.cos(a),
        v + 114 * Math.sin(a),
      )
  }
  ring(c, '#e74420', u, v, 104, 14, -0.17, 0.19)
  ring(c, gold, u, v, 107, 3, -0.1, 0.08)
  path(c, red, [398, 171, 439, 173, 470, 150, 488, 118], 1.5)
  for (let j = 0; j < 15; j++) {
    const x = 445 + j * 10
    rect(c, '#ff8c355e', x, 214, 3, 5 * Math.sin(j * 1.3))
    rect(c, '#ffb3679e', 500, 91 + j * 6, Math.cos(j) * 3, 2)
  }
  // Offset pitch ladder, interrupted heading index and target diamonds.
  for (let i = -4; i <= 4; i++) {
    const y = v + i * 12
    const s = 6 + (i % 2 ? 0 : 8)
    line(c, '#df772e58', u - s - 18, y, u - 18, y)
    line(c, '#df772e58', u + s + 18, y, u + 18, y)
  }
  for (const [x, y] of [
    [562, 209],
    [476, 130],
    [580, 143],
  ]) {
    path(c, '#ff8a4499', [x, y - 4, x + 4, y, x, y + 4, x - 4, y, x, y - 4])
    rect(c, warm, x - 1, y - 1, 2, 2)
  }
  text(c, 463, 214, 'Z +19', orange, 8)
  text(c, 532, 100, 'P-01', warm, 9)
  bank(c, 685, 36, 68, 77, aqua, 'TRK / 01')
  bank(c, 685, 124, 68, 50, orange, 'AZ / 07')
  bank(c, 685, 243, 68, 66, '#67c9e9', 'INRTL')
  // Continuous strip of data, status lamps, caution flags and spectral histogram.
  line(c, blue, 7, 321, 760, 321, 2)
  for (const [left, width, name] of [
    [12, 155, 'VEC   /   RELATIVE'],
    [209, 143, 'RANGE    /    M'],
    [529, 106, 'DOPPLER'],
    [644, 110, 'PHASE   03'],
  ]) {
    // A mix of variable-length readouts and registers breaks up the uniform
    // density of the lower strip, even when approaching from down the passage.
    bank(c, left, 327, width, 47, aqua, name, 2)
    for (let i = 0; i < 4; i++) {
      const x = left + 26,
        y = 340 + i * 9,
        span = width * 0.46 - 26
      rect(c, muted, x, y, span, 4)
      rect(c, i === 1 ? pale : aqua, x, y, span * (0.54 + 0.41 * Math.sin(i * 5 + left)), 4)
      rect(c, i === 2 ? warm : aqua, left + width * 0.5 + 27, y, width * 0.49 - 29, 2.3)
      rect(c, blue, left + width * 0.5 + 27, y + 4, width * 0.43 - 26, 1)
    }
  }
  for (let i = 0; i < 5; i++) {
    rect(c, green, 177, 329 + i * 10, 6, 5)
    rect(c, aqua, 187, 329 + i * 10, 15, 5)
  }
  for (let i = 0; i < 2; i++) {
    rect(c, i ? orange : warm, 362 + i * 43, 328, 37, 45)
    rect(c, '#834221', 365 + i * 43, 330, 31, 28)
    text(c, 369 + i * 43, 350, i ? 'II' : 'I', pale, 18)
    text(c, 365 + i * 43, 370, i ? 'GYRO' : 'LOCK', dark, 10)
  }
  outline(c, green, 450, 328, 71, 45)
  text(c, 454, 339, 'SPECTRUM', green, 9)
}

function track(c, t) {
  // Ground track is always anchored on the central return.
  const tilt = 0.35 * Math.sin(t * 0.22)
  c.beginPath()
  for (let j = 40; j < 446; j += 2) {
    const d = j - 186
    const y = 168 + 54 * (Math.sin(d * 0.008 + tilt) - Math.sin(tilt)) + 1.2 * Math.sin(j * 3.7)
    c.lineTo(12 + j, y)
    if (j % 32 === 0) rect(c, j % 64 ? lime : green, 10 + j, y - 2, 4, 4)
    else if (j % 8 === 0) rect(c, '#8de06796', 12 + j, y - 2, 1, 5)
  }
  c.strokeStyle = '#55ff6439'
  c.lineWidth = 4
  c.stroke()
  c.strokeStyle = '#7eff70cb'
  c.lineWidth = 1.2
  c.stroke()
  for (let i = 0; i < 9; i++) {
    const a = 2.4 * i + t * 0.024,
      r = 39 + 12 * i
    const x = 198 + r * Math.cos(a),
      y = 168 + r * Math.sin(a)
    const color = i % 2 ? aqua : warm
    rect(c, color, x - 2, y - 2, 4, 4)
    line(c, color, x, y, x - Math.sin(a) * 12, y + Math.cos(a) * 12)
    if (i % 2) ring(c, '#74dfca6d', 198, 168, r, 0.9, a - 0.53, a)
    if (i % 3 === 0) {
      ring(c, color, x, y, 5 + Math.sin(t * 3 + i))
      text(c, x + 7, y - 4, '0' + (i + 1), color, 8)
    }
  }
  ring(c, warm, 198, 168, 7 + Math.sin(t * 4), 2)
  rect(c, pale, 195, 165, 6, 6)
  c.save()
  c.translate(520, 166)
  c.rotate(0.22 * Math.sin(t * 0.37) - 0.32)
  path(c, '#ff43193b', [-162, 0, 155, 0], 8)
  path(c, orange, [-160, -3, -72, 0, -20, -6, 0, 0, 56, 6, 161, 5], 2.4)
  path(c, warm, [0, 1, 21, -4, 93, -6, 144, 0], 1.4)
  path(c, warm, [124, -5, 137, 1, 124, 8], 2)
  path(c, red, [-96, -7, -107, 1, -96, 10], 1.5)
  for (let i = 0; i < 8; i++) rect(c, i % 2 ? red : orange, -2, 24 + i * 8, 5, 4)
  path(c, orange, [-17, 1, 0, -20, 18, 0, 0, 17], 0)
  path(c, warm, [-17, 1, 0, -20, 0, 17], 0)
  c.restore()
  for (let i = 0; i < 3; i++) {
    const a = t * (i % 2 ? -0.31 : 0.23) + i * 2.25
    ring(c, i === 0 ? orange : red, 520, 166, 144, 3, a, a + 0.32)
    ring(c, red, 520, 166, 112, 6, -a, -a + 0.38)
  }
  for (let i = 0; i < 31; i++)
    rect(
      c,
      i % 5 ? green : lime,
      454 + 2 * i,
      370,
      1.4,
      -3 - 26 * Math.abs(Math.sin(i * 0.29 + t * 2) * Math.cos(i * 5 + t * 4)),
    )
  const heading = 179 + 9 * Math.sin(t * 0.37)
  text(c, 688, 207, heading.toFixed(1) + '°', warm, 16)
  text(c, 688, 224, 'HDG / REF', pale, 10)
  rect(c, red, 379 + Math.sin(t * 0.37) * 24, 8, 5, 16)
}

function analyzer(c, w, h) {
  glass(c, w, h, '#071724', '#01101c', 17)
  // Stacked filter bank, calibration wheels and patch status.
  rect(c, '#123747', 6, 7, 169, 371)
  rect(c, aqua, 8, 9, 65, 13)
  rect(c, lime, 8, 25, 65, 11)
  text(c, 82, 21, 'FT 07 / MIX', pale, 12)
  text(c, 14, 19, 'TRACK  A', dark, 11)
  text(c, 14, 34, 'GAIN  HI', dark, 10)
  for (let i = 0; i < 2; i++) {
    const y = 102 + i * 124
    ring(c, blue, 43, y, 31, 4)
    ring(c, aqua, 43, y, 22, 2)
    meter(c, pale, 43, y, 29, 36, 5, 2)
    ring(c, '#5fc2d785', 43, y, 14, 11)
    text(c, 25, y + 4, i ? '12.8' : '45.7', pale, 12)
    text(c, 17, y + 49, i ? 'CH 02-B' : 'CH 01-A', aqua, 11)
  }
  bank(c, 11, 286, 60, 85, aqua, 'FREQ')
  for (let j = 0; j < 29; j++) {
    const y = 35 + j * 10
    rect(c, aqua, 81, y, 5, 5)
    text(c, 93, y + 5, hex(5989 + j * 1297), j % 3 ? green : lime, 9)
    rect(c, j % 4 ? green : aqua, 119, y, 13 + ((j * 17) % 36), 4)
  }
  for (let i = 0; i < 4; i++) {
    const x = 126 + (i % 2) * 31,
      y = 95 + Math.floor(i / 2) * 103
    ring(c, dark, x, y, 14, 16)
    ring(c, [green, lime, warm, red][i], x, y, 12, 5, -1, 3.8)
  }
  // Segmented mode strip and etched navigation ticks along the frequency axis.
  for (const [i, title] of ['SPECTRA', 'FFT 1024', '432 MHz', '450 MHz', 'PHASE', 'AUTO'].entries()) {
    const x = 183 + i * 96
    path(c, i % 3 ? '#116583' : '#45a8c7', [x, 10, x + 78, 10, x + 86, 17, x + 77, 25, x, 25, x + 6, 17], 0)
    text(c, x + 11, 22, title, pale, 12)
    line(c, aqua, x + 9, 10, x + 72, 10, 2)
  }
  for (let i = 0; i < 11; i++) {
    const y = 48 + i * 15
    line(c, i % 3 ? '#3b98bf29' : '#6ebddc4a', 184, y, 750, y)
  }
  text(c, 239, 67, 'RAW   /   PHASE A    +0.155   -1.417', muted, 8)
  text(c, 493, 250, 'NOISE     -32.61 dB', muted, 8)
  grid(c, '#4788aa38', 181, 32, 566, 316, 34)
  for (let i = 0; i < 72; i++) rect(c, muted, 184 + 8 * i, 34, 1, i % 5 ? 4 : 10)
  for (let i = 0; i < 5; i++) text(c, 186, 69 + i * 63, '-' + (12 + i * 18) + ' dB', muted, 9)
  for (let i = 0; i < 12; i++)
    oval(c, i % 3 ? '#4470988a' : '#709fb9aa', 605, 150, 66 + i * 6, 27 + i * 3, -0.23, 1.5)
  text(c, 547, 63, 'PHASE CONTOUR    /   Y-07', muted, 9)
  c.setLineDash([2, 4])
  oval(c, blue, 603, 151, 132, 47, -0.45)
  oval(c, muted, 605, 147, 104, 83, -0.15)
  c.setLineDash([])
  for (let i = 0; i < 45; i++) {
    const a = i * 0.14
    rect(c, '#88e6f69f', 606 + 95 * Math.cos(a), 151 + 45 * Math.sin(a) - 22 * Math.cos(a), 2, 2)
  }
  line(c, green, 503, 131, 727, 191)
  line(c, aqua, 602, 77, 617, 222)
  path(c, '#248cef42', [185, 220, 418, 220, 555, 224, 742, 232], 10)
  line(c, blue, 181, 222, 753, 222, 2)
  for (let i = 0; i < 37; i++) {
    const x = 187 + i * 15
    rect(c, i % 3 ? blue : aqua, x, 221, i % 3 ? 1 : 2, i % 3 ? 4 : 8)
    if (!(i % 8)) text(c, x + 3, 236, (432 + i * 0.5).toFixed(1), aqua, 8)
  }
  path(c, pale, [181, 226, 345, 227, 480, 231, 565, 221, 620, 220, 746, 233], 1.5)
  text(c, 552, 203, '1.617   /   POLAR', aqua, 10)
  for (let i = 0; i < 6; i++) {
    const x = 185 + i * 94
    rect(c, [aqua, pink, blue, green, lime, warm][i] + '75', x, 354, 88, 18)
    rect(c, [aqua, pink, blue, green, lime, warm][i], x, 354, 5, 18)
    text(
      c,
      x + 10,
      367,
      ['CH.1  AVG', 'CH.2  PK', 'HOLD  -09', 'REF   A-4', 'OUT   02', 'LOW  CUT'][i],
      pale,
      11,
    )
  }
}

function receiver(c, w, h) {
  glass(c, w, h, '#142330', dark)
  grid(c, '#7ce7ff22', 12, 30, 458, 194, 21)
  text(c, 12, 21, 'AUDIO   115.80 MHz   /   RELAY  04', aqua, 14)
  text(c, 356, 21, 'VHF   STEREO', pale, 12)
  for (let j = 0; j < 2; j++) {
    text(c, 14, 41 + j * 84, j ? 'LOW    /    8.20' : 'HIGH    /    11.64', j ? blue : green, 8)
    for (let i = 0; i < 72; i++) rect(c, muted, 18 + i * 6, 104 + j * 74, 1, i % 6 ? 4 : 8)
  }
  line(c, aqua, 12, 112, 468, 112)
  for (let i = 0; i < 12; i++) text(c, 14 + i * 38, 224, (i * 1.4).toFixed(1), muted, 10)
}

// Narrow harmonic bursts with separate carrier, noise and clipping envelopes.
function signal(c, x, y, w, amp, color, t) {
  c.beginPath()
  for (let i = 0; i <= w; i++) {
    const pos = i / w
    const phase = i * (0.09 + w * 0.00014) + t * 1.9
    const env = Math.sin(Math.PI * pos) ** 0.6 * (0.16 + 0.84 * Math.sin(phase * 0.23 + t * 0.7) ** 2)
    const carrier = 0.62 * Math.sin(phase) + 0.26 * Math.cos(phase * 3.63) + 0.18 * Math.sin(phase * 9.9)
    const spike = Math.sin(i * 0.119 - t * 1.1) ** 24 * Math.sin(i * 3 + t)
    const signal = env * carrier + spike * 0.54
    c.lineTo(x + i, y + amp * Math.max(-1, Math.min(1, signal)))
  }
  c.strokeStyle = color + '45'
  c.lineWidth = 6
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = 2
  c.stroke()
}

// Phase reversals in the analog sweep briefly double the trace back on itself.
function sweep(c, x, y, w, amp, color, t, phase) {
  const n = Math.round(w * 0.65)
  const drift = Math.sin(t * 0.6 + phase)
  c.beginPath()
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const a = u * (15 + phase) + 0.7 * drift
    const pulse = Math.sin(u * Math.PI) * (0.18 + 0.82 * Math.sin(a * 0.52 + phase + t * 0.34) ** 2)
    const peak = Math.cos(a * 0.66 + t * 0.41) ** 18
    const dy =
      pulse *
      (0.76 * Math.sin(a * 1.7 + t) + 0.19 * Math.sin(a * 6.48) + 0.23 * Math.sin(i * 2.28 + t * 0.84))
    const dx = pulse * (12 * Math.cos(a * 2.44 + t) + 6 * Math.sin(a * 5.1 + phase))
    const px = x + (i * w) / n + dx
    const level = dy + 0.54 * peak * Math.sin(i * 0.28 + t)
    // Soft saturation keeps the highest peaks clear of the readout strip.
    const py = y + (amp * 1.27 * level) / (1 + 0.45 * level * level)
    c.lineTo(px, py)
    if (i % 19 === 12) rect(c, color, px - 2, py - 2, 4, 4)
  }
  c.lineJoin = 'round'
  c.strokeStyle = color + '36'
  c.lineWidth = 8
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = color === pink ? 3 : color === blue ? 1.8 : 2.3
  c.stroke()
}

function spectrum(c, t, w) {
  if (w === 768) {
    sweep(c, 255, 142, 130, 67, blue, t, 2.3)
    sweep(c, 185, 157, 260, 59, pink, t, 0)
    sweep(c, 351, 157, 112, 32, green, t, 5.1)
    sweep(c, 194, 299, 411, 37, gold, t, 1.75)
    sweep(c, 220, 287, 258, 49, lime, t, 7.83)
    sweep(c, 286, 292, 193, 53, pink, t, 4.1)
    sweep(c, 414, 288, 194, 49, lime, t, 2.92)
    for (let i = 0; i < 5; i++) {
      const x = 205 + 48 * i,
        h = 5 + Math.sin(t * 2 + i) ** 2 * 17
      rect(c, i % 2 ? pink : warm, x, 216, 3, -h)
      rect(c, red, x + 6, 216, 2, -h * 0.51)
    }
    const a = t * 0.53
    ring(c, aqua, 605 + 95 * Math.cos(a), 150 + 45 * Math.sin(a) - 22 * Math.cos(a), 6, 2)
    for (let j = 0; j < 4; j++) {
      const x = 92 + j * 17
      rect(c, [blue, aqua, pink, green][j], x, 369, 11, -15 - 25 * Math.sin(t * 1.7 + j) ** 2)
    }
    for (let j = 0; j < 27; j++) {
      const v = Math.sin(j * 0.11)
      const a = v * (35 + 67 * Math.cos(t * 0.94 - j * 0.18) ** 2 + 40 * Math.sin(t * 3 + j * 0.4) ** 4)
      rect(c, [red, orange, warm, lime][Math.floor(j / 7)], 664 + j * 3, 193, 2.4, -a)
      rect(c, pale, 664 + j * 3, 189 - a, 2.3, 2)
    }
    for (let i = 0; i < 10; i++) {
      const h = 2 + Math.floor(9 * Math.cos(t * 1.3 + i * 0.67) ** 4)
      for (let k = 0; k < h; k++)
        rect(c, k > 5 ? pale : k > 1 ? gold : orange, 602 + i * 14, 344 - k * 6, 10, 5)
    }
  } else {
    signal(c, 12, 74, 454, 38, green, t)
    signal(c, 12, 145, 454, 35, blue, t + 1)
    for (let i = 0; i < 113; i++)
      rect(
        c,
        i % 13 ? warm : green,
        15 + i * 4,
        209,
        3,
        -3 - 28 * Math.sin(i * 0.092 - t * 2) ** 4 * Math.abs(Math.cos(i * 8 + t)),
      )
  }
}

// Oblique wheel station, service gantries and illuminated docking spines.
function wheel(c, x, y, r) {
  c.save()
  c.translate(x, y)
  c.rotate(-0.53)
  c.scale(0.74, 1)
  for (let i = 0; i < 8; i++) {
    const u = -i * 1.35
    ring(c, [muted, pale, blue, aqua][i % 4], u, 0, r, 0.8)
    ring(c, '#488cb4', u, 0, r * 0.81, 0.8)
    meter(c, i % 2 ? muted : pale, u, 0, r, 44, 3, 1)
  }
  c.translate(-9, 0)
  meter(c, blue, 0, 0, r + 2, 72, 4)
  meter(c, pale, 0, 0, r * 0.64, 36, 4)
  for (let i = 0; i < 8; i++) {
    outline(c, muted, r * 0.56, -4, r * 0.45, 8)
    path(c, '#76abd4', [r * 0.5, -2, r * 0.84, -11, r * 0.81, -4])
    line(c, aqua, r * 0.35, 4, r * 0.95, 6)
    rect(c, i % 2 ? blue : aqua, r * 0.84, -3, r * 0.18, 5)
    line(c, muted, 0, 0, r * 0.85, 0, 4)
    line(c, pale, 0, 0, r * 0.85, 0)
    rect(c, i % 3 ? warm : red, r * 0.74, -2, 4, 4)
    c.rotate(tau / 8)
  }
  ring(c, pale, 0, 0, r * 0.44, 2)
  ring(c, orange, 0, 0, r * 0.33, 4, 0, 4.6)
  ring(c, blue, 0, 0, r * 0.19, 6)
  c.restore()
  for (let i = 0; i < 9; i++) {
    const s = 1 - i * 0.072
    rect(c, i % 2 ? red : warm, x + i * 6, y - i * 0.86, 5, s * 11)
  }
  line(c, pale, x - 15, y + 4, x + 52, y - 8)
  for (let i = 0; i < 6; i++) {
    const xx = x + 8 * i - 18
    outline(c, i % 3 ? muted : pale, xx, y + 4 - 0.16 * i * 8, 7, 6)
    if (i % 2) line(c, warm, xx, y + 4 - 0.16 * i * 8, xx + 7, y + 10 - 0.16 * i * 8)
  }
}

function astrometry(c, w, h) {
  glass(c, w, h, '#072322', '#001218', 8)
  stars(c, 10, 14, 309, 215, 675)
  rect(c, '#126144', 8, 8, 307, 12)
  text(c, 12, 18, 'TRACK   043-S      /    HERMES   •   RELATIVE ATTITUDE', green, 9)
  grid(c, '#72ffc714', 12, 26, 296, 154, 22)
  bank(c, 12, 28, 61, 32, warm, 'AOS 04')
  for (let i = 0; i < 5; i++) {
    rect(c, '#206535', 18 + 6 * i, 73, 4, 117)
    line(c, lime, 19 + 6 * i, 76, 19 + 6 * i, 188)
  }
  text(c, 12, 204, 'V 02.61', green, 9)
  text(c, 12, 218, 'H 12.38', pale, 9)
  text(c, 12, 232, 'P 47.07', green, 9)
  wheel(c, 177, 105, 42)
  c.setLineDash([3, 3])
  oval(c, '#60ffa05f', 174, 104, 88, 55)
  ring(c, '#97e6d690', 174, 104, 61, 1, 0.3, 2.4)
  line(c, '#afe7ff86', 129, 27, 231, 183)
  line(c, '#a6eaff9c', 74, 138, 275, 78)
  c.setLineDash([])
  path(c, '#9cffff8f', [105, 149, 117, 149, 130, 132, 149, 132])
  path(c, '#9cffff8f', [186, 68, 212, 42, 247, 42])
  text(c, 213, 39, 'PORT  04', aqua, 7)
  text(c, 70, 151, 'R.032', pale, 8)
  text(c, 228, 102, 'L4', orange, 10)
  text(c, 193, 159, '23.17°', pale, 9)
  // Dock profile along the bottom of the star chart.
  outline(c, green, 73, 190, 219, 50)
  grid(c, '#68ffc12f', 76, 193, 213, 44, 10)
  line(c, lime, 77, 216, 289, 216)
  for (let i = 0; i < 14; i++) {
    const x = 95 + 12 * i,
      h = 7 + 16 * Math.sin(i * 4) ** 2
    rect(c, '#236864', x, 216 - h / 2, 10, h)
    outline(c, i % 2 ? green : pale, x, 216 - h / 2, 10, h)
    if (i % 4 === 0) rect(c, warm, x + 4, 208, 3, 17)
  }
  for (let i = 0; i < 5; i++) {
    oval(c, i % 2 ? green : aqua, 245 + i * 4, 216, 8, 12 + i)
    rect(c, warm, 233 + i * 6, 212, 4, 2)
  }
  path(
    c,
    green,
    [85, 226, 103, 217, 134, 207, 166, 205, 184, 209, 212, 209, 227, 197, 263, 196, 281, 220, 271, 232],
    1.1,
  )
  text(c, 79, 201, 'DOCK  02   /   AXIS  Y', green, 8)
  text(c, 203, 237, 'ROLL  +0.35°', pale, 8)
  rect(c, '#7e3d22', 310, 12, 96, 58)
  bank(c, 310, 12, 96, 58, orange, 'LOCK  /  AUTO', 4)
  outline(c, warm, 306, 9, 104, 64, 2)
  rect(c, '#06afbd', 416, 56, 54, 13)
  text(c, 417, 24, 'D-072', gold, 12)
  text(c, 417, 39, 'U / V', pale, 11)
  text(c, 419, 66, 'INERTIAL', pale, 9)
  const x = 386,
    y = 158
  ring(c, muted, x, y, 72, 7)
  ring(c, orange, x, y, 71, 4.5)
  ring(c, aqua, x, y, 63)
  ring(c, '#41677e', x, y, 41, 3)
  meter(c, green, x, y, 73, 48, 5, 1.5)
  meter(c, pale, x, y, 56, 36, 4, 2)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    ring(c, i % 2 ? blue : pale, x, y, 52, 5, a + 0.12, a + 0.95)
    ring(c, i % 2 ? gold : dark, x, y, 70, 7, a, a + 0.14)
  }
  meter(c, muted, x, y, 34, 36, 4, 2)
  meter(c, pale, x, y, 66, 120, 2)
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12
    ring(c, j % 2 ? '#94b1b4' : '#669199', x, y, 47, 1, a + 0.12, a + 0.42)
    ring(c, j % 3 ? muted : orange, x, y, 76, 3, a, a + 0.15)
  }
  ring(c, green, x, y, 20, 6, 1.1, 4.1)
  ring(c, '#4efff3', x, y, 8, 15)
  ring(c, pale, x, y, 6, 10)
  text(c, 329, 244, 'RANGE    0.1287 km', green, 10)
}

function rotateOrbit(c, t) {
  const a = t * 0.47
  ring(c, orange, 386, 158, 62, 5, a, a + 0.81)
  ring(c, pale, 386, 158, 43, 3, -a, -a + 0.46)
  ring(c, green, 386, 158, 23, 8, -a, -a + 0.57)
  const x = 174 + 88 * Math.cos(a),
    y = 104 + 55 * Math.sin(a)
  ring(c, gold, x, y, 5)
  rect(c, pale, x - 1, y - 1, 3, 3)
  line(c, green, 184 + 67 * Math.sin(t * 0.3), 192, 184 + 67 * Math.sin(t * 0.3), 239, 2)
  text(c, 416, 51, (21 + 0.05 * Math.sin(t)).toFixed(3), aqua, 11)
  for (let i = 0; i < 5; i++) rect(c, green, 18 + 6 * i, 188, 4, -64 + 45 * Math.sin(i * 0.5 + t))
}

function bus(c, w, h) {
  glass(c, w, h, '#09273c', '#00131b', 9)
  text(c, 9, 17, 'SYS BUS    /    I/O MATRIX    08.24.03  UTC', aqua, 11)
  text(c, 383, 16, 'CORE   2B', pale, 10)
  bank(c, 9, 22, 70, 77, green, 'PACKET 3', 3)
  bank(c, 84, 22, 110, 77, aqua, 'ADDRESS', 4)
  bank(c, 199, 22, 77, 77, blue, 'TRACE', 3)
  // Hardware interconnect. Individual routes run to the controller pins.
  grid(c, '#6fdef33c', 283, 22, 108, 153, 8)
  for (let i = 0; i < 12; i++) {
    const x = 283 + (i % 4) * 27,
      y = 22 + 51 * Math.floor(i / 4)
    const top = y + 13 + (i % 3) * 4
    path(c, blue, [x + 3, y, x + 3, top - 4, x + 13, top, x + 13, y + 45, x + 30, y + 51])
    rect(c, i % 4 ? '#316995' : '#338ac3', x + 4, top, 16, 21)
    outline(c, aqua, x + 4, top, 16, 21)
    for (let j = 0; j < 5; j++) line(c, pale, x + 1, top + j * 4 + 2, x + 7, top + j * 4 + 2)
    text(c, x + 8, top + 11, hex(i + 24).slice(-2), pale, 8)
  }
  for (let i = 0; i < 4; i++) {
    const x = 287 + i * 27
    path(c, '#7ad1ff98', [x, 41, x - 3, 67, x + 19, 79, x + 19, 147, x + 25, 157])
    rect(c, blue, x + 18, 93, 4, 5)
    rect(c, pale, x + 18, 98, 2, 3)
  }
  rect(c, '#651b25', 397, 22, 73, 156)
  bank(c, 397, 22, 73, 55, red, 'CRC', 3)
  bank(c, 397, 83, 73, 95, '#ff563e', 'RETRY', 3)
  for (let i = 0; i < 8; i++) rect(c, i % 3 ? red : orange, 401 + i * 8, 149, 6, 4)
  rect(c, '#2c6083', 9, 107, 267, 12)
  text(c, 12, 116, 'ROUTING   /   A   B   C   D   E   F   G   H', pale, 9)
  for (let j = 0; j < 3; j++) {
    text(c, 11, 134 + 17 * j, ['TX', 'RX', 'IO'][j], aqua, 11)
    for (let i = 0; i < 12; i++) {
      const x = 34 + i * 20,
        y = 121 + 17 * j
      rect(c, '#1b5c88', x, y, 17, 14)
      text(c, x + 2, y + 11, hex(i * 277 + j * 85).slice(-2), aqua, 10)
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = 9 + 93 * i
    bank(c, x, 184, 89, 84, i % 2 ? blue : aqua, ['LANE 1', 'LANE 2', 'DMA', 'FIFO', 'OUT'][i], i % 2 ? 2 : 4)
    if (i % 2) {
      for (let j = 0; j < 7; j++) {
        const y = 198 + j * 9
        rect(c, aqua, x + 25, y, 7 + ((i * 39 + j * 7) % 14), 4)
        rect(c, j % 3 ? blue : green, x + 69, y, 6 + ((i * 35 + j * 7) % 12), 4)
      }
    }
  }
}

function transmit(c, t) {
  const n = Math.floor(t * 5)
  for (let j = 0; j < 3; j++) {
    const x = 34 + ((n + 3 * j) % 12) * 20,
      y = 121 + 17 * j
    rect(c, j === 0 ? lime : pale, x, y, 17, 14)
    text(c, x + 2, y + 11, hex(n * 277 + j * 85).slice(-2), dark, 10)
    const i = (n + j) % 4
    rect(c, j === 0 ? warm : pale, 291 + i * 27, 38 + j * 51 + 4 * ((i + j * 4) % 3), 7, 5)
  }
  rect(c, '#8dfaf548', 9, 196 + (n % 7) * 9, 458, 9)
  text(c, 318, 16, hex(n), green, 10)
}

const events = [
  'PHASE SYNC',
  'LINK AOS',
  'ATT HOLD',
  'CORE CHECK',
  'DATA RELAY',
  'NAV UPDATE',
  'RANGE LOCK',
  'RX PACKET',
  'DATA SAVED',
  'ORBIT FIT',
]
function messages(c, w, h) {
  glass(c, w, h, '#102130', '#08131e', 16)
  rect(c, '#511308', 8, 9, 272, 201)
  outline(c, orange, 8, 9, 272, 201, 2)
  text(c, 35, 29, 'EVENT   /   SEQUENCE  03', warm, 15)
  text(c, 34, 232, 'LINK   /   UPLINK  02', aqua, 13)
  for (let i = 0; i < 21; i++) {
    const y = i < 11 ? 39 + 15 * i : 244 + 14 * (i - 11)
    rect(c, i < 11 ? red : muted, 12, y - 3, 17, 15)
    rect(c, aqua, 15, y, 11, 9)
  }
  for (let j = 0; j < 2; j++) {
    const y = j ? 238 : 35,
      h = j ? 146 : 167
    for (const x of [87, 224, 269]) line(c, j ? '#77beea53' : '#ffa66861', x, y, x, y + h)
    for (let i = 0; i < 10; i++) rect(c, i % 3 ? aqua : orange, 266, y + i * h * 0.1, 5, 2)
  }
  line(c, muted, 12, 394, 273, 394, 2)
  text(c, 13, 486, 'RX    /    CH 04     11.36 kB', pale, 13)
}

function scroll(c, t) {
  for (let j = 0; j < 21; j++) {
    const tick = Math.floor(t * 0.8) + j
    const y = j < 11 ? 48 + j * 15 : 253 + (j - 11) * 14
    const color = j < 11 ? warm : aqua
    text(c, 36, y, '7.' + ((1740 + tick) % 10000), color, 12)
    text(c, 104, y, events[(tick * 7) % 10], tick % 5 ? pale : color, 12)
    text(c, 235, y, hex(tick * 719), color, 12)
  }
  for (let j = 0; j < 24; j++)
    rect(
      c,
      (Math.floor(t * 1.3) + j) % 8 === 0 ? '#522423' : red,
      38 + (j % 6) * 39,
      403 + Math.floor(j / 6) * 16,
      33,
      12,
    )
}

function oxygen(c, w, h) {
  glass(c, w, h, '#08afb8', '#047794', 13)
  for (let i = 0; i < 24; i++) line(c, '#5fffff68', 10, 9 + i * 8, 266, 9 + i * 8)
  text(c, 12, 18, 'ATM  //  O2   04', pale, 11)
  bank(c, 12, 28, 114, 54, '#55eaff', 'MANIFOLD', 4)
  bank(c, 209, 12, 66, 70, '#47efef', 'RESERVE')
  bank(c, 12, 91, 68, 95, aqua, 'INTAKE')
  bank(c, 215, 91, 60, 95, aqua, 'VENT')
  text(c, 135, 55, 'O2  %', pale, 11)
  c.save()
  c.translate(136, 80)
  c.rotate(-0.08)
  c.fillStyle = '#ecffff'
  c.font = 'bold italic 13px "Bradley Hand", "Segoe Print", cursive'
  c.fillText('ΔP +0.003', 0, 0, 67)
  c.restore()
  for (let i = 0; i < 2; i++) {
    const y = 91 + 52 * i
    rect(c, '#186c879e', 88, y, 119, 43)
    outline(c, '#53f8fd', 88, y, 119, 43)
    text(c, 93, y + 10, i ? 'PUMP B' : 'PUMP A', pale, 9)
    for (let j = 0; j < 7; j++) line(c, '#5dfaff91', 91, y + 14 + j * 4, 203, y + 14 + j * 4)
  }
}

function sampleOxygen(c, t) {
  c.save()
  c.transform(1, 0, -0.12, 1, 0, 0)
  text(c, 136, 41, (20.91 + 0.04 * Math.sin(t)).toFixed(2), '#ebffff', 21)
  c.restore()
  signal(c, 92, 119, 108, 11, '#baffff', t)
  signal(c, 92, 172, 108, 10, '#65feff', t + 1)
  rect(c, '#ccffff48', 10, 7 + ((t * 38) % 175), 265, 5)
}

function atmosphere(c, w, h) {
  glass(c, w, h, '#09503b', '#052b28', 18)
  text(c, 16, 26, 'ENVIRONMENT   /   PRESSURE   03', green, 15)
  const x = 118,
    y = 137
  meter(c, green, x, y, 94, 80, 9, 3)
  ring(c, green, x, y, 77, 2)
  ring(c, green, x, y, 68, 5, 0.7, 4.6)
  text(c, 57, 143, '101.3', pale, 39)
  text(c, 101, 167, 'kPa', green, 16)
  for (let j = 0; j < 3; j++)
    text(c, 245, 84 + j * 59, ['O2   20.9%', 'CO2  341 ppm', 'H2O  43%'][j], pale, 18)
  bank(c, 561, 17, 188, 115, green, 'PUMP STATUS   /   08', 7)
  bank(c, 561, 139, 188, 96, '#85ffac', 'PRESSURE  /  03', 7)
}

function pressure(c, t) {
  const a = t * 0.3
  ring(c, pale, 118, 137, 101, 5, a, a + 0.53)
  for (let j = 0; j < 3; j++) {
    const v = [0.87, 0.52, 0.42][j] + Math.sin(t * 1.31 + j) * 0.045
    for (let k = 0; k < 21; k++) rect(c, k / 21 < v ? green : muted, 391 + 7 * k, 67 + j * 59, 5, 19)
  }
}

function traffic(c, w, h) {
  glass(c, w, h, '#082535', '#020a11')
  stars(c, 8, 8, 240, 236, 340)
  text(c, 10, 19, 'TRAFFIC   /   INBOUND', aqua, 13)
  wheel(c, 126, 136, 49)
  for (let i = 0; i < 3; i++) oval(c, muted, 126, 136, 119, 48 + i * 21, -0.42)
  bank(c, 264, 14, 232, 101, aqua, 'INBOUND    /    VECTOR    01', 9)
  bank(c, 264, 125, 232, 68, green, 'DOCKING CLEARANCE', 9)
  text(c, 267, 226, 'RANGE   /   KM', pale, 15)
}

function arrivals(c, t) {
  for (let i = 0; i < 3; i++) {
    const a = i * 3 + t * 0.21
    c.save()
    c.translate(126, 136)
    c.rotate(-0.42)
    const x = 119 * Math.cos(a),
      y = (48 + i * 21) * Math.sin(a)
    ring(c, i % 2 ? green : warm, x, y, 7)
    rect(c, pale, x - 2, y - 2, 4, 4)
    c.restore()
  }
  text(c, 417, 227, (47.3 + 8 * Math.sin(t * 0.21)).toFixed(3), warm, 20)
}

function repeater(c, w, h) {
  glass(c, w, h, '#275f6b', '#0e3848', 13)
  const tint = c.createLinearGradient(18, 0, 181, 231)
  tint.addColorStop(0, '#4b9db568')
  tint.addColorStop(0.21, '#8dbab635')
  tint.addColorStop(0.26, '#5fa9bd11')
  tint.addColorStop(0.41, '#11243419')
  tint.addColorStop(0.85, '#5198c12c')
  tint.addColorStop(1, '#07182b6e')
  rect(c, tint, 0, 0, w, h)
  // Residual blue-green signal, fading to the rounded bezel.
  for (let j = 0; j < 4; j++) {
    ring(c, '#43b3ab36', 125, 76, 8 + j * 4, 3)
    rect(c, '#72b9b646', 44 + 3 * j, 129 + 5 * j, 80 - 7 * j, 1)
  }
  text(c, 62, 96, 'RX  04', '#8ecac7a4', 8)
  text(c, 158, 88, '0.01', '#8ecac7a4', 8)
  line(c, '#c5d9bf87', 133, 66, 150, 47)
  line(c, '#c5d9bf91', 155, 47, 179, 47)
  for (let j = 0; j < 13; j++)
    rect(c, '#71c6b444', 48 + 9 * Math.sin(j), 42 + j * 5, 116 + 19 * Math.cos(j), 2)
  c.shadowColor = '#eeff3677'
  c.shadowBlur = 6
  const yellow = '#efff62'
  ring(c, gold, 124, 74, 13, 5)
  ring(c, yellow, 124, 74, 7, 5)
  path(
    c,
    yellow,
    [
      47, 152, 38, 139, 38, 125, 46, 117, 197, 117, 208, 124, 208, 137, 193, 164, 193, 189, 180, 204, 56, 204,
      43, 192, 43, 167,
    ],
    3,
  )
  path(c, yellow, [165, 116, 184, 122, 157, 165], 5)
  path(c, gold, [76, 193, 157, 193], 4)
  c.shadowBlur = 0
  text(c, 76, 170, 'STANDBY', pale, 16)
  text(c, 78, 222, 'AUX  /  03', aqua, 10)
}

function beacon(c, t) {
  const phase = (t * 0.55) % 1
  ring(c, '#f6ff7999', 124, 74, 14 + 11 * phase, 2)
  rect(c, gold, 38, 159, 29, 7)
  rect(c, aqua, 78, 176, 87 * phase, 4)
}

function coolant(c, w, h) {
  glass(c, w, h, '#196486', '#051628')
  text(c, 16, 32, 'COOLANT / 03', pale, 23)
  for (let i = 0; i < 4; i++) {
    const x = 21 + i * 48
    outline(c, aqua, x, 68, 37, 188, 2)
    text(c, x + 4, 280, '0' + (i + 1), aqua, 19)
  }
  text(c, 21, 325, 'FLOW     kg/s', pale, 17)
  line(c, aqua, 14, 300, 211, 300, 2)
}
function flow(c, t) {
  for (let i = 0; i < 4; i++) {
    const n = 19 + 4 * Math.cos(t + i * 4) + Math.sin(2.7 * t + i)
    for (let j = 0; j < 25; j++)
      rect(c, j < n ? (j > 21 ? pale : aqua) : '#184468', 25 + i * 48, 247 - 7 * j, 29, 4)
  }
  text(c, 18, 379, (14 + 0.27 * Math.sin(t)).toFixed(3), pale, 49)
  for (let i = 0; i < 66; i++) rect(c, aqua, 14 + i * 3, 410 + 8 * Math.sin(t * 4 - i * 0.25), 3, 3)
}
function isolation(c, w, h) {
  glass(c, w, h, '#0e4875', '#061b2b')
  text(c, 18, 32, 'ISOLATION', pale, 24)
  for (let i = 0; i < 3; i++) {
    const y = 107 + i * 109
    meter(c, aqua, 60, y, 39, 40, 5, 2)
    ring(c, muted, 60, y, 30, 2)
    text(c, 116, y - 4, ['PORT', 'STBD', 'AFT'][i], aqua, 18)
    line(c, muted, 12, y + 49, 212, y + 49)
  }
  rect(c, aqua, 15, 388, 194, 41)
  text(c, 34, 416, 'SEALED', dark, 26)
}
function monitorSeal(c, t) {
  for (let i = 0; i < 3; i++) {
    const y = 107 + i * 109
    const kPa = 101.3 + 0.12 * Math.sin(t * 0.9 + i)
    ring(c, pale, 60, y, 28, 7, -2.45, 1.6 + (kPa - 101.3) * 3)
    text(c, 110, y + 27, kPa.toFixed(2), pale, 23)
  }
}
function circulator(c, w, h) {
  glass(c, w, h, '#102f48', '#040810', 20)
  text(c, 22, 36, 'CIRCULATION   /   PRIMARY', warm, 23)
  meter(c, pale, 158, 195, 127, 96, 9, 2)
  ring(c, aqua, 158, 195, 104, 2)
  ring(c, muted, 158, 195, 58, 2)
  for (let i = 0; i < 11; i++) {
    text(c, 308, 83 + i * 23, 'V' + String(i + 1).padStart(2, '0'), pale, 14)
    rect(c, muted, 343, 73 + i * 23, 68, 10)
  }
  text(c, 308, 338, 'R / MIN', warm, 17)
}
function turbine(c, t) {
  for (let i = 0; i < 11; i++) {
    const a = t * 0.44 + (i * tau) / 11
    ring(c, i % 3 ? aqua : warm, 158, 195, 81, 31, a, a + 0.31)
    rect(c, i % 3 ? aqua : warm, 343, 73 + i * 23, 42 + 22 * Math.sin(t * 1.7 + i), 10)
  }
  text(c, 114, 207, String(Math.floor(1490 + 12 * Math.sin(t))), pale, 36)
}
function door(c, w, h) {
  glass(c, w, h, '#65c1ff', '#234993', 16)
  text(c, 24, 52, '03   /   TRANSFER', pale, 36)
  text(c, 24, 121, 'INTERLOCK', pale, 63)
  meter(c, pale, 427, 80, 61, 48, 8, 3)
}
function status(c, t) {
  ring(c, pale, 427, 80, 44, 7, t, t + 4.7)
  text(c, 404, 94, '03', pale, 41)
}

const labels = [
  '07',
  '06',
  'CAUTION',
  'S-18  //  04',
  'ACCESS',
  'AIRLOCK',
  'OXYGEN',
  'DEEP SPACE',
  'MAINTENANCE',
  'DANGER',
  'NO STEP',
  'CARGO',
  'B-12',
  'OPS    /    07',
  'POWER',
  'OBSERVATION',
]
export function signage() {
  const [c, atlas] = canvas(1024, 1024)
  labels.forEach((s, i) => {
    c.save()
    c.translate((i % 2) * 512, Math.floor(i / 2) * 128)
    if (i < 2) {
      c.scale(1.9, 1)
      c.fillStyle = '#eeeecc'
      c.font = '900 141px Arial'
      c.fillText(s, 4, 114)
      for (let k = 0; k < 4; k++) rect(c, '#ee8626', 180 + k * 16, 20, 10, 90)
    } else {
      const danger = i === 2 || i === 9 || i === 10
      rect(c, danger ? '#da461e' : i === 6 ? '#43718a' : '#dcb873', 5, 5, 502, 118)
      rect(c, '#151923', 11, 10, 490, 108)
      c.fillStyle = danger ? '#ff6a26' : '#f2e4c8'
      c.font = '900 60px Arial'
      c.fillText(s, 25, 75, 457)
      for (let k = 0; k < 76; k++) rect(c, '#efe4c4', 25 + k * 4, 89, Math.random() * 3, 13)
      text(c, 353, 103, 'DS-0' + i + '  /  PR', pale, 15)
    }
    c.restore()
  })
  return atlas
}
export function label(p, idx, x, y, z, w, h = w / 4) {
  return plane(p, m.label, x, y, z, w, h, [(idx % 2) * 0.5, Math.floor(idx / 2) * 0.125, 0.5, 0.125])
}
