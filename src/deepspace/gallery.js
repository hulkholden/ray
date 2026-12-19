import * as T from 'three'
import { world } from './world.js'
import { group, box, panel, cyl, bolt, hose, m, sides, halfPi } from './geometry.js'
import { mark } from './markings.js'
import { galleryScreen as screen } from './instruments.js'
import { galleryHull, pearl, satin, trim, aqua, warm, grille, vermilion } from './galleryHull.js'

export async function buildGallery() {
  const { root, lamps, obstacles, light, block, add } = await world(['iris', 'airlock', 'avionics'])
  // Keep shadow-casting lights in the first 36 atlas slots.
  for (const z of [0, -5.4]) {
    add(root, 'iris', 0, 0, z)
    for (const s of sides) {
      block(s * 2.029, z, 1.36, 0.43)
      light([0, 3.374, z + s * 0.337], 0x17c7ff, 4.5, 4.8, [0, 0, z + s * 1.25], 141, 0.39, 0.003)
      light([0, 3.51, z + s * 0.365], 0x00caff, 1.12, 1.14, null, 120, 0.36)
    }
    light([-2.012, 1.385, z + 0.344], 0x33caff, 1.91, 2.038, [-1.37, 1.21, z + 0.08], 145)
  }
  for (const z of [-1.736, -6.963]) {
    light([0, 3.384, z], 0x386dff, 8, 5.72, [0, 0.25, z], 138, 0.67, 0.002)
  }
  for (const [z, direction] of [
    [-10.8, 1],
    [8.1, -1],
  ]) {
    const wall = group(root, 0, 0, z, direction === 1 ? 0 : Math.PI)
    endWall(wall)
    const hatch = add(wall, 'airlock', 0, 0, 0)
    hatch.scale.set(0.94, 0.961, 1)
    screen(hatch, 'hatch', 0, 2.825, 0.287, 1.04, 0.325)
    light(
      [0, 2.111, z + direction * 0.475],
      0xff8d13,
      5.2,
      4.6,
      [0, 0.32, z + direction * 0.39],
      145,
      0.19,
      0.004,
    )
    light([0, 3.327, z + direction * 1.75], 0xff671f, 6.78, 5.16, [0, 1.1, z], 123, 0.39, 0.003)
  }
  for (const s of sides) {
    block(s * 2.51, -1.35, 0.6, 19.3)
    light(
      [s * 2.09, 0.176, 0.755],
      s < 0 ? 0xff7e30 : 0xff1184,
      1.63,
      2.9,
      [s * 1.86, 0.726, 0.124],
      142,
      0.17,
      0.005,
    )
    light([s * 1.358, 1.279, -10.337], s < 0 ? 0x389bff : 0xff2966, 2.37, 2.1)
    light([s * 2.075, 2.642, 2.941], 0xff892d, 2.24, 3.5, [s * 1.18, 1.107, 2.84], 128, 0.24)
  }
  light([-2.118, 1.804, 1.192], 0x2cbdff, 1.95, 2.79, [-0.81, 0.854, 1.362], 126, 0.216)
  light([-0.932, 1.289, -4.487], 0x535aff, 2.43, 3.12, [-1.8, 1.393, -4.986], 134, 0.17)
  light([0, 2.83, -10.339], 0x18afff, 1.83, 1.29)
  light([-0.81, 3.358, -1.421], 0x397dff, 1.89, 2.19)
  light([0.73, 3.399, -1.211], 0x338aff, 1.37, 2.15)
  light([-1.78, 3.004, 1.315], 0xff5e21, 0.93, 1.65)
  light([0.97, 2.69, -3.355], 0xff2259, 0.83, 1.88)
  galleryHull(root, light)
  // The four glass planes sit 2 mm above the pockets in models/avionics.py.
  for (const [s, z, program] of [
    [-1, 1.17, 'wave'],
    [-1, 2.365, 'orbit'],
    [-1, 3.56, 'bus'],
    [1, 1.15, 'ring'],
    [1, 2.345, 'spec'],
    [1, -4.27, 'radar'],
    [1, -8.588, 'wave'],
  ]) {
    const rack = add(root, 'avionics', s * 2.508, 0.026, z, -s * halfPi)
    screen(rack, program, 0, 1.83, 0.258, 0.882, 0.478)
    screen(rack, z < 0 ? 'log' : 'levels', 0.135, 1.218, 0.239, 0.184, 0.364)
    screen(rack, z > 2 ? 'log' : 'seal', 0.371, 1.218, 0.239, 0.184, 0.364)
    screen(rack, z > 2 ? 'aux' : 'pump', 0.244, 0.57, 0.233, 0.342, 0.284)
    light([s * 2.003, 1.814, z], 0x329aff, 0.42, 1.74)
    light([s * 2.114, 1.275, z - 0.23 * s], 0xff791c, 0.35, 1.12)
  }

  for (const [s, z] of [
    [-1, -2.391],
    [-1, -7.91],
    [1, 5.412],
  ]) {
    const wall = group(root, s * 2.6, 0, z, -s * halfPi)
    windowBay(wall)
    block(s * 2.32, z, 0.784, 3.77)
    light([s * 1.997, 1.45, z], 0x296eff, 3.61, 3.41, null, 120, 0.31)
    for (const t of sides) {
      light([s * 2.094, 1.963, z + t * 1.278], 0x2d9cff, 0.42, 1.7)
      light([s * 1.851, 0.18, z + t * 0.957], t === 1 ? 0x35aeff : 0xff5b33, 0.83, 1.47)
    }
  }
  for (const [s, z] of [
    [-1, 5.87],
    [-1, 6.969],
    [1, -1.139],
    [1, -2.316],
    [1, -7.391],
    [1, -9.811],
  ]) {
    locker(group(root, s * 2.523, 0, z, -s * halfPi))
  }
  for (const [s, z, yaw] of [
    [1, -2.572, -1.38],
    [-1, -4.72, 0.28],
    [1, -6.628, -1.18],
    [-1, 5.637, 1.12],
  ]) {
    terminal(group(root, s * 1.939, 0, z, yaw), s > 0)
    block(s * 1.975, z, 0.893, 1.226)
    light([s * 1.549, 1.295, z + 0.308], 0x21c5ff, 2.58, 2.77)
    light([s * 1.702, 0.323, z + 0.248], 0xff3c0e, 2.8, 2.013)
  }
  for (const s of sides) {
    light([s * 1.538, 0.936, -9.51], s > 0 ? 0xff1751 : 0xff6318, 5.34, 3.53)
    light([s * 1.544, 0.93, 7.19], s > 0 ? 0x6276ff : 0x42ceff, 2.2, 3.6)
  }
  for (const [x, z, yaw] of [
    [-1.822, 2.341, 0.039],
    [-1.746, -9.987, 0.138],
    [1.925, -1.134, -1.69],
  ]) {
    sampleCase(group(root, x, 0, z, yaw))
    block(x, z, 0.673, 0.648)
  }
  light([-1.303, 3.032, 2.519], 0x30aaff, 0.53, 2.05)
  light([-1.964, 2.514, 1.927], 0xff7e0d, 0.75, 1.96)
  light([1.946, 2.43, 1.671], 0xff820b, 0.63, 1.88)
  light([0.09, 3.093, 1.236], 0x437dff, 0.78, 2.07)
  light([0, 2.887, 4.909], 0x386bff, 3.19, 5.12)
  light([1.936, 0.618, 0.623], 0xff1568, 0.46, 2.485)
  light([-1.503, 2.994, -2.466], 0xff6241, 2.185, 2.437)
  light([0, 1.904, -9.545], 0xff4623, 3.54, 4.29)
  light([-1.99, 1.723, -4.456], 0x296aff, 2.96, 2.693)
  const navigation = {
    obstacles,
    nearZ: -10.226,
    farZ: 7.524,
    eyeHeight: 1.65,
    start: (aspect) => ({ x: 1.334, z: 5.644, yaw: aspect < 0.8 ? 0.198 : 0.247, pitch: -0.035 }),
    fov: (aspect) => T.MathUtils.clamp(62 + (1 - aspect) * 32, 61, 82),
    area: (z) => (z < -5.4 ? 'Airlock' : z < 0 ? 'Stargazer' : 'Gallery'),
  }
  return { root, lamps, navigation, gallery: true }
}

function endWall(p) {
  box(p, trim, 0, 1.9, -0.124, 5.31, 3.894, 0.19)
  panel(p, pearl, 0, 1.871, -0.061, 5.244, 3.812, 0.096, 0.41)
  panel(p, satin, 0, 3.365, 0.024, 2.182, 0.372, 0.151, 0.051)
  grille(p, 0, 3.407, 0.115, 1.49, 0.129, 43)
  box(p, warm, 0, 3.203, 0.117, 1.312, 0.049, 0.04)
  for (const s of sides) {
    const x = s * 2.017
    panel(p, satin, x, 1.398, 0.041, 0.632, 2.756, 0.111, 0.121)
    panel(p, pearl, x, 1.387, 0.096, 0.597, 2.719, 0.083, 0.101)
    panel(p, vermilion, x, 2.38, 0.15, 0.526, 0.336, 0.05, 0.07)
    box(p, aqua, x, 2.358, 0.177, 0.361, 0.039, 0.034)
    box(p, trim, x, 1.136, 0.143, 0.598, 0.074, 0.031)
    for (let i = 0; i < 9; i++) box(p, satin, x + (i - 4) * 0.065, 1.134, 0.169, 0.046, 0.067, 0.029)
    mark(p, 'lock', x, 1.402, 0.15, 0.293)
    panel(p, satin, s * 1.64, 1.23, 0.046, 0.08, 1.873, 0.104, 0.032)
    panel(p, pearl, s * 1.567, 2.209, 0.034, 0.201, 0.608, 0.149, 0.065).rotation.z = s * 0.66
    grille(p, x, 0.432, 0.152, 0.388, 0.228, 14)
    hose(p, m.dark, 0.037, [
      [s * 2.107, 2.578, 0.14],
      [s * 1.928, 2.923, 0.17],
      [s * 1.303, 3.222, 0.132],
      [s * 0.985, 3.263, 0.043],
    ])
  }
}

// The glass sits behind the gasket, with a raised orange compression ring.
// Looking along the corridor exposes the inner edge of the far jamb.
function windowBay(p) {
  function profile(inset) {
    const a = 1.838 - inset,
      b = 0.792 - inset,
      r = 0.425 - inset
    const shape = new T.Shape()
    shape.moveTo(-a + r, -b)
    shape.absarc(a - r, -b + r, r, -halfPi, 0)
    shape.absarc(a - r, b - r, r, 0, halfPi)
    shape.absarc(-a + r, b - r, r, halfPi, Math.PI)
    shape.absarc(-a + r, -b + r, r, Math.PI, 3 * halfPi)
    return shape
  }
  function frame(material, inset, z, depth, opening) {
    const shape = profile(inset)
    if (opening) shape.holes.push(profile(opening))
    const geometry = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.007,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 7,
    })
    const o = new T.Mesh(geometry, material)
    o.position.set(0, 1.476, z)
    p.add(o)
  }
  frame(pearl, 0, 0.059, 0.124, 0.093)
  frame(trim, 0.058, 0.16, 0.071, 0.141)
  frame(vermilion, 0.077, 0.208, 0.073, 0.143)
  frame(satin, 0.136, 0.169, 0.119, 0.175)
  frame(m.gasket, 0.174, 0.11, 0.131, 0.199)
  frame(aqua, 0.195, 0.131, 0.019, 0.211)
  frame(m.space, 0.178, 0.078, 0.045)
  for (const s of sides) {
    box(p, satin, s * 1.747, 1.472, 0.26, 0.104, 0.312, 0.085, 0.017)
    for (const t of sides) {
      bolt(p, s * 1.748, 1.471 + t * 0.105, 0.308, 0.018)
      box(p, trim, s * 1.743, 1.472 + t * 0.164, 0.28, 0.102, 0.019, 0.029)
    }
    for (let j = 0; j < 12; j++) bolt(p, (j - 5.5) * 0.24, 1.476 + s * 0.746, 0.192, 0.013)
  }
  for (let j = -2; j <= 2; j++) {
    const unit = group(p, j * 0.739, 0, 0)
    panel(unit, trim, 0, 0.419, 0.307, 0.716, 0.558, 0.535, 0.066)
    panel(unit, pearl, 0, 0.424, 0.347, 0.702, 0.541, 0.537, 0.046, 0.018)
    panel(unit, satin, 0, 0.582, 0.614, 0.503, 0.073, 0.05, 0.018)
    box(unit, m.black, 0, 0.58, 0.646, 0.438, 0.031, 0.016)
    for (const s of sides) {
      box(unit, trim, s * 0.281, 0.373, 0.625, 0.029, 0.222, 0.027, 0.007)
      cyl(unit, satin, s * 0.236, 0.68, 0.416, 0.043, 0.387, 'z')
    }
    if (j % 2) grille(unit, 0, 0.374, 0.631, 0.417, 0.126, 17)
    else mark(unit, 'caution', 0, 0.372, 0.627, 0.213)
    for (const s of sides) {
      box(unit, satin, s * 0.205, 0.579, 0.655, 0.055, 0.058, 0.054, 0.005)
      box(unit, trim, s * 0.234, 0.698, 0.414, 0.095, 0.057, 0.074, 0.009)
    }
    box(unit, j % 2 ? warm : aqua, 0, 0.153, 0.597, 0.225, 0.027, 0.028)
    if (j === 0) {
      panel(unit, satin, 0, 0.758, 0.389, 0.458, 0.112, 0.133, 0.023)
      box(unit, warm, 0, 0.772, 0.462, 0.341, 0.045, 0.016)
    }
  }
}

function terminal(p, tall) {
  for (const s of sides) {
    box(p, satin, s * 0.396, 0.399, 0, 0.065, 0.781, 0.36, 0.029)
    box(p, trim, s * 0.396, 0.049, 0, 0.08, 0.066, 0.433, 0.013)
    const mast = tall ? 1.139 : 0.452
    cyl(p, satin, s * 0.301, 0.8 + mast / 2, -0.093, 0.027, mast, 'y')
    cyl(p, trim, s * 0.301, 0.836, -0.093, 0.039, 0.084, 'y')
  }
  panel(p, pearl, 0, 0.57, 0, 0.798, 0.374, 0.461, 0.045)
  grille(p, -0.173, 0.562, 0.242, 0.253, 0.125, 12)
  mark(p, 'plate', 0.152, 0.618, 0.244, 0.188)
  panel(p, trim, 0, 0.787, 0.019, 0.896, 0.058, 0.536, 0.015)
  box(p, m.black, 0, 0.826, 0.148, 0.512, 0.035, 0.189, 0.012)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 13; j++)
      box(p, j % 12 ? m.slate : satin, (j - 6) * 0.037, 0.85, 0.087 + 0.041 * i, 0.031, 0.016, 0.031)
  function display(y, w, h, program) {
    const arm = group(p, 0, y, -0.024)
    arm.rotation.x = -0.09
    panel(arm, pearl, 0, 0, 0, w + 0.095, h + 0.096, 0.106, 0.042)
    panel(arm, m.gasket, 0, 0, 0.058, w + 0.046, h + 0.042, 0.029, 0.021)
    screen(arm, program, 0, 0, 0.084, w, h)
    box(arm, aqua, 0.27, -h * 0.5 - 0.034, 0.066, 0.071, 0.007, 0.013)
    const back = group(arm, 0, 0, -0.061, Math.PI)
    grille(back, 0, 0.097, 0, 0.431, 0.088, 18)
    for (const s of sides) box(back, satin, 0.301 * s, 0, 0.014, 0.09, 0.135, 0.067, 0.009)
    mark(back, 'relay', 0.073, -0.063, 0.005, 0.132)
  }
  display(tall ? 1.309 : 1.2, 0.813, 0.433, tall ? 'bus' : 'env')
  if (tall) display(1.895, 0.819, 0.439, 'wave')
  for (const s of sides)
    hose(p, m.black, 0.014, [
      [s * 0.149, 1.319, -0.064],
      [s * 0.23, 1.04, -0.171],
      [s * 0.169, 0.902, -0.206],
      [s * 0.18, 0.772, -0.121],
    ])
}

function locker(p) {
  panel(p, trim, 0, 1.236, 0.033, 1.042, 2.115, 0.085, 0.088)
  panel(p, pearl, 0, 1.237, 0.085, 1.003, 2.079, 0.085, 0.073, 0.012)
  panel(p, satin, 0, 1.814, 0.139, 0.777, 0.749, 0.012, 0.077, 0.002)
  panel(p, pearl, 0, 1.813, 0.15, 0.757, 0.729, 0.011, 0.074, 0.003)
  grille(p, 0, 1.614, 0.167, 0.504, 0.103, 20)
  mark(p, 'pressure', -0.068, 1.992, 0.166, 0.263)
  for (const s of sides) {
    box(p, trim, s * 0.449, 1.321, 0.14, 0.043, 0.122, 0.048)
    box(p, trim, s * 0.449, 0.431, 0.14, 0.043, 0.122, 0.048)
    cyl(p, satin, s * 0.449, 0.867, 0.172, 0.016, 0.953, 'y')
    bolt(p, s * 0.309, 2.113, 0.163, 0.017)
  }
}

// Sample boxes are kept clear of the central walking path.
function sampleCase(p) {
  for (const s of sides)
    for (const t of sides) box(p, m.gasket, s * 0.24, 0.025, t * 0.192, 0.117, 0.041, 0.114, 0.009)
  panel(p, trim, 0, 0.071, 0, 0.618, 0.082, 0.516, 0.026)
  panel(p, pearl, 0, 0.303, 0, 0.638, 0.432, 0.534, 0.043, 0.018)
  box(p, trim, 0, 0.53, 0, 0.662, 0.028, 0.552, 0.011)
  box(p, pearl, 0, 0.574, 0, 0.675, 0.077, 0.563, 0.027)
  for (const s of sides) {
    const face = group(p, 0, 0, 0, s > 0 ? 0 : Math.PI)
    panel(face, satin, 0, 0.317, 0.284, 0.515, 0.327, 0.016, 0.016)
    panel(face, pearl, 0, 0.317, 0.296, 0.483, 0.309, 0.014, 0.016)
    mark(face, 'manifest', -0.036, 0.293, 0.313, 0.263)
    box(face, vermilion, 0.171, 0.313, 0.312, 0.062, 0.296, 0.004)
    for (const t of sides) {
      box(face, trim, t * 0.195, 0.504, 0.286, 0.067, 0.117, 0.042, 0.006)
      box(face, satin, t * 0.195, 0.507, 0.311, 0.051, 0.082, 0.028, 0.006)
    }
    const end = group(p, 0.339 * s, 0.282, 0, s * halfPi)
    box(end, trim, 0, 0.109, 0, 0.29, 0.094, 0.026, 0.01)
    cyl(end, satin, 0, 0.128, 0.023, 0.016, 0.241, 'x')
    mark(end, 'arrow', 0, -0.043, 0.002, 0.197)
  }
}
