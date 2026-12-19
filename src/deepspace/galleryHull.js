import * as T from 'three'
import { box, panel, group, cyl, m, bolt, halfPi, finish, sides, hose } from './geometry.js'
import { mark } from './markings.js'

// Powder-coated composite castings, brushed aluminium and polished pipework.
export const pearl = finish(0xe2dfdc, 0.22, 0.31)
const shell = finish(0xb3b7c3, 0.38, 0.33)
export const satin = finish(0x8996ab, 0.77, 0.25)
const chrome = finish(0xbcc7d6, 0.9, 0.15)
export const trim = finish(0x3e4455, 0.72, 0.26)
export const warm = finish(0xff912f, 0, 0.25, 8)
export const aqua = finish(0x36d8ff, 0, 0.2, 6)
const rose = finish(0xff41b0, 0, 0.2, 5)
export const vermilion = finish(0xe65327, 0.47, 0.27)
const lacquer = finish(0x697180, 0.61, 0.241)
const titanium = finish(0x737883, 0.63, 0.233)
const stripes = finish(0xb87b40, 0.61, 0.29)

export function grille(p, x, y, z, w, h, count) {
  box(p, m.gasket, x, y, z, w, h, 0.013)
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5) / count - 0.5
    box(p, satin, x + w * u, y, z + 0.005, (w / count) * 0.42, h, 0.018).rotation.y = 0.39
  }
}

// Panel coordinates on the floor are X and -Z. Keep the leading edges
// just above the backing plate to catch highlights at low viewing angles.
function flooring(root) {
  const p = group(root)
  p.rotation.x = -halfPi
  box(p, satin, 0, 1.35, -0.059, 5.3, 19.1, 0.102)
  for (let i = -6; i < 8; i++) {
    const z = (i + 0.5) * 1.35
    const cover = group(p, 0, z, 0)
    panel(cover, i % 3 ? titanium : lacquer, 0, 0, -0.018, 2.09, 1.326, 0.028, 0.068, 0.005)
    for (const s of sides) {
      if ((i + 3) % 4 === 0) {
        for (let j = 0; j < 6; j++)
          box(cover, trim, s * 0.931, 0.193 + j * 0.064, 0.003, 0.067, 0.028, 0.002).rotation.z = s * 0.5
      }
      panel(cover, satin, s * 0.97, 0.082, 0.003, 0.041, 0.102, 0.003, 0.009, 0.001)
      box(cover, trim, s * 0.97, 0.082, 0.006, 0.026, 0.077, 0.003)
      // A bronze reveal follows the chamfer around each removable sole plate.
      panel(cover, i % 3 ? stripes : satin, s * 1.399, 0, -0.017, 0.664, 1.322, 0.019, 0.068, 0.004)
      panel(cover, titanium, s * 1.415, 0, -0.02, 0.625, 1.262, 0.032, 0.141, 0.005)
      box(cover, satin, s * 1.79, 0, -0.019, 0.075, 1.341, 0.038)
      panel(cover, shell, s * 2.17, 0, -0.02, 0.64, 1.327, 0.031, 0.047, 0.006)
      panel(cover, trim, s * 2.051, 0, -0.005, 0.267, 1.116, 0.015, 0.049, 0.002)
      box(cover, m.mesh, s * 2.051, 0, 0.005, 0.23, 0.98, 0.002)
      for (const t of sides) {
        box(cover, m.gasket, s * 1.677, t * 0.212, 0.003, 0.054, 0.319, 0.006)
        const glow = (i + (s > 0 ? 1 : 0)) % 3 ? warm : aqua
        box(cover, t === 1 ? aqua : glow, s * 1.678, t * 0.212, 0.007, 0.018, 0.249, 0.004)
        box(cover, satin, s * 1.663, t * 0.212, 0.008, 0.006, 0.276, 0.006)
        bolt(cover, s * 1.878, t * 0.58, 0, 0.016)
      }
    }
    if (i === -3 || i === 5) {
      panel(cover, trim, 0, 0, 0, 1.79, 0.764, 0.002, 0.115, 0.002)
      panel(cover, lacquer, 0, 0, 0.003, 1.762, 0.742, 0.003, 0.109, 0.002)
      for (let j = -14; j <= 14; j++) {
        const x = j * 0.042
        box(cover, m.gasket, x, 0, 0.008, 0.019, 0.44, 0.002)
        box(cover, satin, x - 0.012, 0, 0.009, 0.004, 0.44, 0.003)
      }
      for (const s of sides) panel(cover, trim, s * 0.772, 0, 0.009, 0.042, 0.096, 0.003, 0.01, 0.001)
    }
  }
  p.traverse((o) => {
    o.userData.deck = true
  })
}

function ring(p, material, radius, gauge, y) {
  const rim = new T.Mesh(new T.TorusGeometry(radius, gauge, 10, 96), material)
  rim.rotation.x = halfPi
  rim.position.y = y
  p.add(rim)
}

function skylight(root, z) {
  const p = group(root, 0, 3.69, z)
  cyl(p, trim, 0, -0.026, 0, 1.048, 0.12, 'y', 96)
  cyl(p, satin, 0, -0.072, 0, 1.013, 0.087, 'y', 96)
  cyl(p, chrome, 0, -0.11, 0, 0.94, 0.058, 'y', 96)
  cyl(p, m.space, 0, -0.146, 0, 0.893, 0.022, 'y', 96)
  ring(p, pearl, 1.011, 0.032, -0.065)
  ring(p, chrome, 0.968, 0.046, -0.128)
  ring(p, trim, 0.903, 0.038, -0.156)
  ring(p, aqua, 0.902, 0.012, -0.194)
  ring(p, finish(0xff5542, 0.32, 0.24, 0.91), 0.84, 0.028, -0.18)
  ring(p, chrome, 0.919, 0.021, -0.186)
  ring(p, satin, 0.837, 0.011, -0.204)
  // Bridge spanning the viewport, with the lamp recessed into its lip.
  panel(p, chrome, 0, -0.239, 0.539, 1.686, 0.062, 0.092, 0.027)
  panel(p, aqua, 0, -0.256, 0.584, 1.414, 0.031, 0.025, 0.012, 0.003)
  for (let j = 0; j < 12; j++) {
    const latch = group(p, 0, 0, 0, (j * Math.PI) / 6)
    box(latch, shell, 0, -0.084, 1.024, 0.17, 0.117, 0.131, 0.016)
    for (const s of sides) cyl(latch, trim, s * 0.05, -0.145, 1.028, 0.015, 0.012, 'y', 6)
  }
}

function extractor(root, z) {
  const p = group(root, 0, 3.677, z)
  for (const [material, r, y] of [
    [shell, 0.61, -0.018],
    [trim, 0.589, -0.064],
    [chrome, 0.581, -0.112],
    [satin, 0.571, -0.177],
    [shell, 0.5, -0.212],
  ]) {
    cyl(p, material, 0, y, 0, r, 0.066, 'y', 64)
  }
  ring(p, chrome, 0.473, 0.03, -0.231)
  ring(p, pearl, 0.336, 0.066, -0.214)
  cyl(p, m.gasket, 0, -0.241, 0, 0.279, 0.016, 'y', 64)
  for (let j = 0; j < 48; j++) {
    const blade = group(p, 0, 0, 0, (j * Math.PI) / 24)
    box(blade, satin, 0, -0.255, 0.181, 0.008, 0.024, 0.175).rotation.y = 0.34
    if (j % 6 === 0) cyl(blade, m.dark, 0, -0.249, 0.411, 0.016, 0.019, 'y', 6)
  }
  cyl(p, trim, 0, -0.26, 0, 0.115, 0.029, 'y', 40)
}

function conduits(root, z, length, light) {
  for (const [x, y, radius, material] of [
    [-1.976, 3.049, 0.123, chrome],
    [-1.802, 3.219, 0.105, satin],
    [-1.6, 3.367, 0.138, chrome],
    [-1.367, 3.48, 0.07, satin],
    [-1.219, 3.518, 0.057, chrome],
    [1.131, 3.536, 0.079, chrome],
  ]) {
    const p = group(root, x, y, z)
    cyl(p, material, 0, 0, 0, radius, length, 'z', 32)
    for (const s of sides) {
      const end = s * (length / 2 - 0.244)
      cyl(p, m.rubber, 0, 0, end, radius + 0.023, 0.119, 'z', 28)
      cyl(p, satin, 0, 0, end - s * 0.064, radius + 0.016, 0.041, 'z', 28)
      const clamp = s * length * 0.192
      cyl(p, trim, 0, 0, clamp, radius + 0.011, 0.16, 'z', 28)
      for (const t of sides) cyl(p, chrome, 0, 0, clamp + t * 0.041, radius + 0.016, 0.039, 'z', 28)
    }
  }
  for (const s of sides) {
    const cove = group(root, s * 2.1, 3.22, z, -s * halfPi)
    cove.rotation.x = Math.PI / 4
    cove.rotation.order = 'YXZ'
    const count = Math.round(length / 1.35)
    box(cove, m.black, 0, 0, -0.108, length, 1.52, 0.16)
    for (let i = 0; i < count; i++) {
      const x = (i - count * 0.5 + 0.5) * 1.35
      const p = group(cove, x, 0, 0)
      panel(p, shell, 0, 0, -0.043, 1.319, 1.408, 0.091, 0.063)
      panel(p, pearl, 0, -0.399, 0.015, 1.253, 0.557, 0.057, 0.09)
      if (s === 1) {
        panel(p, trim, 0, 0.306, 0.062, 1.243, 0.732, 0.156, 0.087)
        panel(p, pearl, 0, 0.286, 0.126, 1.222, 0.689, 0.113, 0.087, 0.018)
        panel(p, shell, 0.398, 0.267, 0.19, 0.247, 0.431, 0.043, 0.052)
        mark(p, 'access', -0.27, 0.353, 0.193, 0.214)
        for (let j = 0; j < 3; j++) box(p, trim, -0.486, 0.26 + j * 0.048, 0.193, 0.061, 0.02, 0.01)
      }
      if (i % 2 === 0) {
        grille(p, -0.087, -0.415, 0.056, 0.677, 0.131, 19)
        mark(p, 'coolant', 0.027, -0.558, 0.052, 0.235)
        box(p, trim, 0, -0.216, 0.052, 0.502, 0.062, 0.071)
        box(p, i % 4 ? satin : warm, 0, -0.214, 0.091, 0.393, 0.014, 0.014)
      } else {
        panel(p, trim, 0, -0.397, 0.062, 1.008, 0.114, 0.038, 0.04)
        box(p, warm, 0, -0.397, 0.09, 0.886, 0.035, 0.029)
        for (const t of sides) cyl(p, chrome, t * 0.46, -0.397, 0.082, 0.05, 0.078, 'x')
        light([2.21 * s, 2.683, z + x * s], 0xff6017, 0.84, 2.09)
      }
      for (const t of sides) {
        bolt(p, t * 0.529, -0.529, 0.056, 0.014)
        box(p, trim, t * 0.537, -0.372, 0.057, 0.014, 0.124, 0.012)
      }
    }
  }
}

export function galleryHull(root, light) {
  flooring(root)
  box(root, trim, 0, 3.806, -1.35, 3.52, 0.184, 19)
  for (let i = -6; i < 8; i++) {
    const z = (i + 0.5) * 1.35
    const p = group(root, 0, 3.69, z)
    p.rotation.x = halfPi
    panel(p, pearl, 0, 0, -0.027, 3.213, 1.324, 0.073, 0.078)
    for (const s of sides) {
      box(p, trim, s * 1.291, 0, 0.022, 0.021, 1.31, 0.011)
      grille(p, s * 0.943, 0.446, 0.02, 0.18, 0.168, 9)
      for (const t of sides) bolt(p, s * 1.099, t * 0.56, 0.02, 0.015)
    }
    box(p, satin, 0, -0.63, 0.012, 1.402, 0.018, 0.021)
  }
  for (const s of sides) {
    box(root, trim, s * 2.696, 1.364, -1.35, 0.204, 2.768, 19)
    const wall = group(root, 2.6 * s, 0, 0, -s * halfPi)
    for (let i = -6; i < 8; i++) {
      const x = (i + 0.5) * 1.35 * s
      panel(wall, shell, x, 1.366, 0.014, 1.324, 2.68, 0.11, 0.064)
      panel(wall, pearl, x, 2.506, 0.103, 1.314, 0.364, 0.081, 0.055)
      if (i % 2) grille(wall, x, 2.547, 0.154, 0.633, 0.091, 23)
      else mark(wall, 'caution', x + 0.23, 2.5, 0.155, 0.255)
      box(wall, m.dark, x, 2.322, 0.147, 1.34, 0.024, 0.056)
      box(wall, shell, x, 0.088, 0.234, 1.343, 0.169, 0.238)
      box(wall, trim, x, 0.069, 0.357, 0.458, 0.061, 0.014)
      box(wall, i % 3 === 0 ? rose : i % 2 ? warm : aqua, x, 0.071, 0.368, 0.341, 0.026, 0.022)
    }
  }
  // The starboard power feeds turn down into the service racks.
  for (const z of [0.453, -4.971, -9.553]) {
    const rail = group(root, 2.6, 0, z, -halfPi)
    panel(rail, trim, 0, 2.327, 0.123, 0.178, 0.65, 0.127, 0.043)
    for (const s of sides) {
      const x = s * 0.048
      hose(rail, s > 0 ? chrome : m.copper, 0.024, [
        [x, 2.12, 0.133],
        [x, 2.19, 0.257],
        [x, 2.632, 0.287],
        [x, 2.797, 0.361],
        [x, 3.087, 0.628],
        [x, 3.217, 0.679],
      ])
      cyl(rail, trim, x, 2.29, 0.266, 0.04, 0.098, 'y')
    }
    hose(rail, m.gasket, 0.017, [
      [0.13, 1.958, 0.191],
      [0, 1.933, 0.318],
      [-0.028, 2.148, 0.371],
      [0.019, 2.27, 0.268],
    ])
  }
  conduits(root, 4.05, 8.1, light)
  conduits(root, -2.7, 5.4, light)
  conduits(root, -8.1, 5.4, light)
  for (const z of [6.2, 1.899, -4.01, -8.82]) extractor(root, z)
  for (const z of [-1.736, -6.963]) skylight(root, z)
}
