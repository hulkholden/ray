import { CanvasTexture } from 'three'
import { plane, finish } from './geometry.js'

// A shared silk-screen atlas. Keep the films separate from the live displays
// so these mip levels only need to be generated once.
const ink = finish(0xffffff, 0.18, 0.57, 0, 6)
const names = [
  'seal',
  'purge',
  'live',
  'coolant',
  'plate',
  'manifest',
  'band',
  'fuses',
  'inlet',
  'sensor',
  'relay',
  'return',
  'caution',
  'lime',
  'route',
  'arrow',
  'interlock',
  'jack',
  'pressure',
  'pump',
  'remove',
  'lock',
  'access',
  'rotate',
  'residue',
  'scuff',
  'drip',
  'chips',
  'numbers',
  'upper',
  'lower',
  'symbols',
]
const W = 512,
  H = 128,
  columns = 4,
  rows = names.length / columns
const keys = ['1234567890-', 'QWERTYUIOP/', 'ASDFGHJKL+=', 'ZXCVBNM.,<>']
// Align with the staggered key rows in models/console.py.
export function keyLegends(p) {
  keys.forEach((line, row) => {
    const y = 0.392 - row * 0.047
    for (let index = 0; index < line.length; index++) {
      const x = 0.106 + index * 0.04 + (row % 2) * 0.009
      plane(p, ink, x, y, 0.0515, 0.019, 0.019, [
        (row + (index + 0.04) / 11) / columns,
        (rows - 1 + 0.34) / rows,
        0.92 / 11 / columns,
        0.32 / rows,
      ])
    }
  })
}
export function mark(p, name, x, y, z, width, height = width * 0.25, angle = 0) {
  const i = names.indexOf(name)
  if (i < 0) throw new Error('Unknown stencil ' + name)
  const decal = plane(p, ink, x, y, z, width, height, [
    ((i % columns) + 0.004) / columns,
    (Math.floor(i / columns) + 0.015) / rows,
    0.992 / columns,
    0.97 / rows,
  ])
  decal.rotation.z = angle
  return decal
}
export function lettering() {
  const atlas = document.createElement('canvas')
  atlas.width = columns * W
  atlas.height = rows * H
  const c = atlas.getContext('2d')
  const white = '#dedaca',
    red = '#d13717',
    navy = '#182329',
    yellow = '#ffbd37'
  const blue = '#1d5166',
    green = '#b6d843'
  const rect = (fill, x, y, w, h) => {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function print(s, color, x, y, size, width, mono = false) {
    c.fillStyle = color
    c.font = '900 ' + size + 'px ' + (mono ? '"Courier New", monospace' : 'Arial, sans-serif')
    c.fillText(s, x, y, width)
  }
  let seed = 767
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function code(x, y, h, w, fill) {
    for (let i = 0; i < w; i += 6) rect(fill, x + i, y, random() * 4 + 1, h)
  }
  function chevrons(x, n, color) {
    c.save()
    c.transform(1, 0, -0.43, 1, x + 42, 0)
    for (let j = 0; j < n; j++) rect(color, j * 49, 14, 23, 99)
    c.restore()
  }
  names.forEach((name, i) => {
    c.save()
    c.translate((i % columns) * W, Math.floor(i / columns) * H)
    c.beginPath()
    c.rect(6, 6, W - 12, H - 12)
    c.clip()
    if (i < 4) {
      const accent = [red, red, yellow, blue][i]
      rect(white, 7, 7, 498, 114)
      rect(accent, 7, 7, 128, 114)
      print(['01', 'P', 'ϟ', 'C'][i], i === 2 ? navy : white, 27, 96, 89, 87)
      print(['CHECK SEAL', 'PURGE VALVE', 'HIGH VOLTAGE', 'COOLANT'][i], navy, 149, 57, 47, 340)
      print(
        ['BEFORE CYCLING', 'VENT TO ZERO', 'ISOLATE DC BUS', 'LOOP B  •  RETURN'][i],
        navy,
        150,
        86,
        23,
        330,
        true,
      )
      rect(accent, 150, 99, 201, 9)
      code(359, 95, 18, 128, navy)
    } else if (i < 8) {
      const bg = [navy, white, yellow, navy][i - 4],
        fg = bg === navy ? white : navy
      rect(bg, 7, 7, 498, 114)
      print(['DS  /  7C – 036', 'FREIGHT   481', 'STOW  •  07', 'DC   28 V'][i - 4], fg, 20, 59, 47, 273)
      print(
        ['MOD. II     S/N 009687', 'SEALED  •  22 KG  /  48 L', 'NET  17.8 KG    BAY 02', 'CIRCUIT BREAKERS'][
          i - 4
        ],
        fg,
        20,
        99,
        21,
        270,
        true,
      )
      code(312, 21, 63, 176, fg)
      print('840  11  9251  5', fg, 318, 108, 17, 179, true)
    } else if (i < 12) {
      const fg = i === 8 ? red : white
      print(['O₂  INLET', 'SENSOR ARRAY', 'RELAY  02', 'RETURN'][i - 8], fg, 15, 67, 68, 365)
      rect(fg, 17, 78, 348, 5)
      print('LINE   00' + (i + 2) + '    •    TYPE  A', fg, 18, 109, 21, 354, true)
      chevrons(372, 2, fg)
    } else if (i < 16) {
      const color = [yellow, green, white, red][i - 12]
      if (i < 14) {
        rect(color, 7, 7, 498, 114)
        chevrons(-42, i === 13 ? 5 : 12, navy)
        if (i === 13) print('STEP', navy, 258, 94, 76, 232)
      } else {
        rect(color, 11, 46, 406, 32)
        c.beginPath()
        c.moveTo(385, 10)
        c.lineTo(505, 62)
        c.lineTo(385, 114)
        c.fill()
      }
    } else if (i < 20) {
      const fg = i === 18 ? red : white
      print(['INTERLOCK', 'TEST PORT', 'PRESSURE', 'PUMP  B'][i - 16], fg, 12, 64, 58, 373)
      print(
        ['RELEASE   •   PULL', 'ACTUATOR   02', 'DIFFERENTIAL', 'HYDRAULIC   04'][i - 16],
        fg,
        13,
        104,
        30,
        356,
        true,
      )
      rect(fg, 404, 10, 10, 108)
      rect(fg, 432, 10, 26, 108)
      rect(fg, 477, 10, 10, 108)
    } else if (i < 24) {
      const fg = i === 20 ? white : navy
      if (i > 20) rect([red, yellow, white, yellow][i - 20], 7, 7, 498, 114)
      print(['REMOVE BEFORE USE', 'LOCK', 'SERVICE', 'OPEN'][i - 20], fg, 22, 90, 78, 355)
      print(['×', '◼', '+', '↻'][i - 20], fg, 400, 93, 80, 85)
    } else if (i >= 28) {
      c.textAlign = 'center'
      for (const [j, letter] of [...keys[i - 28]].entries()) {
        print(letter, '#0c1216', ((j + 0.5) * W) / 11, 77, 36, 36, true)
      }
    } else {
      // Rust freckles, brush marks, chipped paint and directional fluid runs.
      for (let j = 0; j < 300; j++) {
        const x = 256 + (random() + random() - 1) * 253
        const y = 64 + (random() + random() - 1) * 61
        const r = 1 + random() ** 6 * 8
        c.globalAlpha = 0.4 + random() * 0.57
        c.fillStyle = j % 7 ? '#141517' : i === 27 ? '#c1b9a0' : '#71321d'
        c.beginPath()
        if (name === 'drip')
          c.ellipse(x, 17 + random() * 23, r * 0.35, r * (random() * 9 + 0.5), 0, 0, Math.PI * 2)
        else c.ellipse(x, y, r * (i === 25 ? 6 : 1), r * (i === 25 ? 0.13 : 0.84), -0.15, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.restore()
  })
  const texture = new CanvasTexture(atlas)
  texture.anisotropy = 8
  return texture
}
