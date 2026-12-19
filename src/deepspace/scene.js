import * as T from 'three'
import { world } from './world.js'
import { group, box, panel, cyl, bolt, hose, halfPi, sides, m } from './geometry.js'
import { deck, cabinet, workstation, serviceBench } from './hull.js'
import { ceiling, umbilicals } from './overhead.js'
import { screen, label } from './instruments.js'
import { mark, keyLegends } from './markings.js'

export async function buildScene() {
  const { root, lamps, obstacles, light, block, add } = await world(['bulkhead', 'case', 'chair', 'console'])
  const trenchLights = []
  deck(root, trenchLights)
  ceiling(root, light)
  umbilicals(root)
  for (const [i, z] of [-0.22, -4.54].entries()) {
    const bulkhead = group(root, 0, 0, z)
    bulkhead.scale.y = 1.08
    add(bulkhead, 'bulkhead', 0, 0, 0)
    for (const s of sides) {
      block(s * 1.62, z, 1.52, 0.43)
      const face = group(bulkhead, 0, 0, 0, s === 1 ? 0 : Math.PI)
      pressureDetails(face, i)
      light([s * 1.297, 0.555, z + 0.233], 0xff6421, 4.3, 2.51, [s * 1.334, 0.064, z + 0.998], 131)
      light([s * 1.23, 2.206, z + 0.276], 0xff7127, 2.43, 2.3, [s * 1.701, 1.72, z + 0.23], 138)
      light([s * 1.28, 1.66, z - 0.294], 0xff521e, 1.63, 2.17)
    }
  }
  function station(s, z, second) {
    const p = group(root, 2.389 * s, 0, z, -s * halfPi)
    add(p, 'console', 0, 0, 0)
    // Screen centres and face angles are measured from the console's mounting rail.
    for (const [program, x, y, depth, width, height, tilt = 0, roll = 0] of [
      [second ? 'wave' : 'radar', 0.183, 1.25, 0.4835, 0.976, 0.504],
      [second ? 'ring' : 'bus', -0.763, 1.168, 0.444, 0.408, 0.281, -8],
      [second ? 'spec' : 'orbit', -0.025, 2.111, 0.49, 0.585, 0.315, 19, 4],
      ['aux', 0.119, 1.737, 0.395, 0.235, 0.225],
      ['log', 0.54, 1.95, 0.391, 0.246, 0.611],
      ['standby', -0.912, 2.129, 0.453, 0.206, 0.175],
    ]) {
      const display = screen(p, program, x, y, depth, width, height)
      display.rotation.set(T.MathUtils.degToRad(tilt), 0, T.MathUtils.degToRad(roll))
    }
    mark(p, 'sensor', 0.075, 1.523, 0.505, 0.112, 0.018)
    mark(p, 'fuses', -0.698, 1.392, 0.382, 0.174, 0.032)
    mark(p, 'plate', -0.428, 0.707, 0.977, 0.145, 0.031)
    mark(p, 'relay', 0.537, 1.571, 0.413, 0.136, 0.028)
    const keys = group(p, 0, 0.743, 0.967)
    keys.rotation.x = T.MathUtils.degToRad(9.5) - halfPi
    keyLegends(keys)
    mark(keys, 'chips', 0.414, 0.067, 0.0185, 0.249, 0.08)
    mark(keys, 'scuff', -0.333, 0.052, 0.0185, 0.17, 0.057)
    mark(keys, 'caution', 0.737, 0.063, 0.0185, 0.106, 0.026)
    mark(keys, 'plate', 0.174, 0.053, 0.0185, 0.14, 0.03)
    mark(p, 'chips', 0.411, 0.687, 0.976, 0.226, 0.034)
    mark(p, 'drip', 0.782, 0.704, 0.977, 0.21, 0.065)
    mark(p, 'residue', -0.774, 0.706, 0.977, 0.179, 0.073)
    stationPipes(p)
    block(s * 1.96, z, 1.09, 2.15)
    if (!second) {
      add(root, 'chair', 0.939, 0.012, z - 0.347, halfPi - 0.54)
      block(0.939, z - 0.347, 0.784, 0.79)
    }
    light([s * 1.746, 1.322, z + 0.271], 0x57d5ff, 1.68, 2.25)
    light([s * 1.557, 1.136, z - s * 0.537], 0xff1709, 1.42, 1.27)
    light([s * 1.582, 1.008, z + s * 0.19], 0xff1504, 0.81, 1.07, null, 120, 0.12)
    light([s * 1.446, 0.316, z + 0.184], 0xff772a, 1.51, 1.75, [s * 0.55, 0.02, z + 0.811], 138, 0.105, 0.005)
    light(
      [s * 1.426, 0.552, z - s * 0.105],
      0xff8436,
      1.13,
      1.28,
      [s * 1.736, 0.235, z + s * 0.254],
      145,
      0.074,
    )
    for (let i = 0; i < 3; i++) {
      const a = i * 0.059
      hose(p, i === 1 ? m.iron : m.rubber, 0.021, [
        [0.694 + a, 0.3, 0.689],
        [0.697 + a, 0.19, 0.884],
        [0.519 + a, 0.042, 0.986],
        [0.2 + a, 0.04, 1.101],
        [-0.315, 0.04, 1.043 + a],
        [-1.043, 0.036, 0.951 + a],
        [-1.237, 0.05, 0.68 + a],
        [-1.322, 0.12, 0.217],
      ])
      cyl(p, m.steel, 0.694 + a, 0.3, 0.788, 0.043, 0.059)
    }
  }
  station(1, 2.757, false)
  station(-1, -2.23, true)
  for (const s of sides) {
    const side = group(root, 2.395 * s, 0, 0, -s * halfPi)
    const rack = (z, w, id) => cabinet(side, z * s, w, id)
    const monitor = (z, w, mode) => {
      workstation(side, z * s, w, mode)
      block(s * 2.023, z, 0.897, w)
      light([s * 1.712, 1.733, z], 0x65d5ff, 1.38, 2.23)
      light([s * 1.479, 0.211, z], 0xff8025, 1.6, 2.08, [s * 0.57, 0.033, z - 0.236], 131)
    }
    if (s === 1) {
      rack(0.931, 1.482, 3)
      rack(4.315, 0.952, 0)
      monitor(5.776, 1.948, 'orbit')
      rack(-1.039, 1.077, 0)
      monitor(-2.415, 1.66, 'bus')
      rack(-3.766, 1.023, 1)
      rack(-5.445, 1.27, 0)
      rack(-6.854, 1.524, 1)
    } else {
      rack(0.753, 1.11, 4)
      monitor(2.277, 1.919, 'wave')
      rack(3.815, 1.145, 2)
      serviceBench(group(side, -3.815, 0, 0), 1.145, true)
      block(-2.023, 3.815, 0.897, 1.145)
      rack(4.943, 1.05, 0)
      rack(6.071, 1.164, 1)
      rack(-0.803, 0.69, 2)
      rack(-3.813, 0.966, 0)
      monitor(-5.929, 2.23, 'radar')
      rack(-7.456, 0.814, 1)
    }
    block(2.27 * s, -0.7, 0.597, 15.5)
  }
  for (const [x, z, yaw, n, scale = 1] of [
    [-1.116, 1.46, 0.01, 2],
    [-1.022, 2.287, -0.25, 1, 0.875],
    [-1.012, 3.813, -0.079, 1, 1.32],
    [1.334, -1.173, -0.31, 1],
    [1.364, -3.485, 0.12, 1],
    [1.4, -5.599, -0.08, 2],
    [-1.216, -7.182, 0.04, 1],
    [1.098, 5.42, 0.23, 2],
  ]) {
    block(x, z, 0.777 * scale, 0.604 * scale)
    for (let j = 0; j < n; j++) {
      const g = add(root, 'case', x, 0.009 + 0.43 * j, z, yaw - 0.12 * j)
      g.scale.setScalar(scale)
      mark(g, 'manifest', 0, 0.427, 0, 0.148, 0.076).rotation.x = -halfPi
      mark(g, 'band', -0.201, 0.225, 0.242, 0.157, 0.042)
      mark(g, 'scuff', 0.226, 0.226, 0.242, 0.175, 0.061)
      mark(g, 'plate', 0.354, 0.351, -0.142, 0.08, 0.037).rotation.y = halfPi
    }
  }
  hose(
    root,
    m.black,
    0.018,
    [
      [-1.803, 0.231, 0.678],
      [-1.327, 0.042, 0.321],
      [-0.811, 0.032, 0.678],
      [0.16, 0.034, 0.749],
      [0.785, 0.035, 1.183],
      [1.6, 0.035, 0.873],
      [2, 0.154, 0.756],
    ],
    34,
  )
  hose(
    root,
    m.rubber,
    0.022,
    [
      [1.688, 0.176, -3.87],
      [0.777, 0.047, -3.713],
      [-0.264, 0.04, -3.872],
      [-1.832, 0.066, -3.587],
    ],
    18,
  )
  endWall(root, -8.205, false, light)
  endWall(root, 6.964, true, light)
  light([0.39, 2.65, 3.53], 0x93dcff, 5.86, 3.73, [1.03, 1.21, 2.57], 137, 0.22)
  light([-0.88, 1.78, 4.21], 0x88ccff, 2.43, 3.72, [-1.12, 0.12, 2.19], 130, 0.22)
  light([0.18, 1.9, -1.61], 0x99dfff, 3.37, 3.9, [-0.69, 0.72, -2.11], 132, 0.22)
  light([-0.6, 0.44, -2.27], 0xff2a12, 2.36, 2.6)
  light([0.36, 2.94, -0.789], 0xff611f, 1.48, 2.33)
  light([-0.14, 2.86, 1.44], 0xff6c2e, 1.31, 2.36)
  light([0.793, 0.635, 1.822], 0xff1608, 3.9, 2.37)
  light([0.146, 1.03, 1.368], 0x47cbff, 4.09, 2.71)
  light([-0.71, 0.283, -5.235], 0xff4613, 2.83, 2.71)
  light([-1.38, 1.22, 1.73], 0xff4714, 1.39, 1.37)
  light([-1.3, 2.32, 0.82], 0xffd3ad, 1.66, 2.02)
  light([0.88, 2.15, 0.73], 0xbde2ff, 1.75, 2.21)
  light([-1.05, 2.36, -4.01], 0xb6ff7a, 2.12, 1.86)
  light([1.08, 1.98, -3.06], 0x7bd5ff, 3.16, 2.73)
  light([-0.46, 0.85, 6.01], 0xff450f, 2.67, 3.56)
  lamps.sort((a, b) => Number(!!b.aim) - Number(!!a.aim))
  const navigation = {
    obstacles,
    nearZ: -7.314,
    farZ: 6.155,
    eyeHeight: 1.385,
    start: (aspect) => ({ x: -0.72, z: 5.67, yaw: aspect < 0.81 ? -0.129 : -0.214, pitch: -0.008 }),
    fov: (aspect) => T.MathUtils.clamp(78 - 16 * (aspect - 0.8), 61, 82),
    area: (z) => (z < -4.54 ? 'Observation' : z < -0.22 ? 'Telemetry' : 'Operations'),
  }
  return { root, lamps, navigation, trenchLights }
}

function stationPipes(p) {
  // Service feeds to the upper rack and a pair of long grounded return leads.
  for (const s of sides) {
    const bracket = group(p, s * 0.924, 2.5, 0.302)
    box(bracket, m.iron, 0, 0.074, 0, 0.203, 0.276, 0.269, 0.013)
    panel(bracket, m.slate, 0, 0.083, 0.144, 0.16, 0.27, 0.032, 0.021)
    for (const t of sides) bolt(bracket, 0, 0.066 + t * 0.093, 0.169, 0.018)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.914 + i * 0.059)
      cyl(p, m.rubber, x, 2.442, 0.474, 0.03, 0.106, 'y')
      cyl(p, m.steel, x, 2.493, 0.474, 0.032, 0.019, 'y', 8)
      hose(p, i === 2 ? m.black : m.gasket, 0.024, [
        [x, 2.5, 0.474],
        [x, 2.58, 0.474],
        [x, 2.697, 0.493],
        [x + s * 0.067, 2.773, 0.652],
        [x + s * 0.174, 2.891, 0.701],
        [x + s * 0.209, 3.17, 0.763],
      ])
    }
  }
  for (let j = 0; j < 2; j++) {
    const x = 0.952 - j * 0.092
    cyl(p, m.black, x, 0.248, 0.701, 0.051, 0.067)
    cyl(p, m.brass, x, 0.248, 0.748, 0.046, 0.046, 'z', 12)
    cyl(p, m.gasket, x, 0.248, 0.801, 0.036, 0.083)
    hose(
      p,
      m.gasket,
      0.033,
      [
        [x, 0.248, 0.82],
        [x, 0.21, 0.919],
        [x, 0.116, 1.001],
        [x + 0.103, 0.059, 1.124],
        [1.378, 0.053, 1.067 - j * 0.126],
        [1.72, 0.061, 0.778 - j * 0.156],
        [1.84, 0.081, 0.458 - j * 0.064],
        [1.86, 0.277, 0.222],
      ],
      32,
      12,
    )
    for (let k = 0; k < 4; k++) cyl(p, k === 0 ? m.steel : m.dark, x, 0.248, 0.772 + k * 0.018, 0.038, 0.008)
  }
  hose(
    p,
    m.black,
    0.012,
    [
      [0.692, 0.38, 0.705],
      [0.648, 0.157, 0.912],
      [0.471, 0.037, 1.357],
      [0.058, 0.031, 1.435],
      [-0.139, 0.037, 1.606],
      [-0.193, 0.03, 1.745],
      [-0.363, 0.035, 1.795],
      [-0.527, 0.034, 1.603],
      [-0.641, 0.036, 1.389],
      [-1.15, 0.03, 1.238],
      [-1.409, 0.056, 0.75],
      [-1.436, 0.213, 0.235],
    ],
    46,
  )
}

function pressureDetails(face, i) {
  // The two sides are fitted with different interlock drives.
  label(face, i, -2.018, 2.333, 0.094, 0.256, 0.109)
  mark(face, 'seal', -1.839, 2.545, 0.097, 0.186, 0.068, 1.52)
  mark(face, 'arrow', -1.75, 2.474, 0.097, 0.162, 0.052)
  mark(face, 'interlock', -2.127, 1.752, 0.1, 0.307, 0.057)
  mark(face, 'pressure', -1.771, 2.337, 0.095, 0.135, 0.054)
  mark(face, 'coolant', 2.101, 2.338, 0.095, 0.17, 0.071, -0.017)
  mark(face, 'pump', 2.029, 0.751, 0.098, 0.236)
  mark(face, 'jack', -2.064, 0.743, 0.094, 0.182)
  // Numbered inspection covers and compression pads around the stepped lip.
  for (const deg of [3, 29, 59, 119, 151, 177, 204, -24]) {
    const angle = T.MathUtils.degToRad(deg)
    const shoe = group(face, Math.cos(angle) * 1.798, 1.36 + Math.sin(angle) * 1.798, 0.182)
    shoe.rotation.z = angle - halfPi
    mark(shoe, deg % 3 ? 'plate' : 'access', 0, 0, 0, 0.11, 0.049)
    bolt(shoe, 0.074, 0.003, -0.004, 0.011)
  }
  for (const [k, deg] of [7, 14, 21, 28, 35, 42, 49, 129, 136, 143, 150, 157, 164, 171].entries()) {
    const a = T.MathUtils.degToRad(deg)
    const pad = group(face, 1.575 * Math.cos(a), 1.36 + 1.575 * Math.sin(a), 0.08)
    pad.rotation.z = a
    const gold = deg < 44
    box(pad, m.gasket, 0, 0, 0, 0.091, 0.183, 0.151)
    box(pad, gold ? m.mustard : m.dark, 0, 0, 0.076, 0.089, 0.178, 0.028)
    box(pad, gold ? m.brass : m.iron, -0.044, 0, 0.009, 0.016, 0.171, 0.145)
    for (const side of sides) {
      box(pad, m.black, -0.053, side * 0.04, 0.01, 0.01, 0.059, 0.116)
      box(pad, m.dark, -0.055, side * 0.04, 0.009, 0.012, 0.047, 0.088)
      box(pad, m.iron, 0, side * 0.041, 0.09, 0.051, 0.056, 0.009)
    }
    if (k % 3 === 1) {
      box(pad, m.steel, 0.06, 0.076, 0.091, 0.217, 0.029, 0.028)
      bolt(pad, 0.084, 0.076, 0.109, 0.011)
    }
    if (k === 10 || k === 1) {
      box(pad, m.black, 0.034, 0, 0.109, 0.074, 0.19, 0.033, 0.011)
      box(pad, gold ? m.amber : m.ice, 0.029, 0, 0.13, 0.029, 0.143, 0.014, 0.004)
    }
  }
  for (const s of sides) {
    mark(face, 'residue', s * 1.758, 2.24, 0.098, 0.346, 0.176, -s * 0.4)
    mark(face, 'drip', s * 2.032, 2.619, 0.095, 0.246, 0.23)
    mark(face, 'chips', s * 1.912, 0.38, 0.094, 0.33, 0.312, s * 0.68)
    mark(face, 'caution', s * 1.19, 0.039, 0.241, 0.268, 0.052)
    mark(face, 'scuff', s * 1.275, 0.172, 0.231, 0.269, 0.076, -s * 0.47)
    const drive = group(face, s * 1.925, 1.948, 0.241)
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6
      cyl(drive, m.gasket, 0.134 * Math.cos(a), 0.134 * Math.sin(a), -0.01, 0.006, 0.005, 'z', 6)
    }
    if (s < 0) {
      for (let j = 0; j < 4; j++)
        cyl(drive, [m.black, m.steel, m.iron, m.void][j], 0, 0, j * 0.004, 0.083 - j * 0.014, 0.007, 'z', 36)
      cyl(drive, m.nickel, 0, 0, 0.017, 0.023, 0.011, 'z', 8)
      cyl(drive, m.black, 0, 0, 0.023, 0.012, 0.004, 'z', 6)
    }
    // A continuous hydraulic feed and return, with narrow compression collars.
    for (let j = 0; j < 2; j++) {
      const x = s * (1.854 + j * 0.042)
      cyl(face, j ? m.rubber : m.steel, x, 1.307, 0.209, 0.016, 0.942, 'y')
      for (const y of [0.86, 1.38, 1.47, 1.729]) {
        cyl(face, m.black, x, y, 0.209, 0.023, 0.044, 'y', 10)
        cyl(face, j ? m.red : m.brass, x, y, 0.209, 0.024, 0.011, 'y', 10)
      }
    }
    for (let k = 0; k < 3; k++) {
      const a = group(face, s * 1.613, 1.33 + k * 0.132, 0.081)
      box(a, m.iron, 0, 0, 0, 0.073, 0.081, 0.161, 0.009)
      box(a, k === 0 ? m.ice : m.amber, -s * 0.015, 0, 0.087, 0.021, 0.05, 0.008)
    }
  }
}

function observationBay(wall) {
  // The window is offset to leave room for an instrument stack and
  // a maintenance chase between the shutter mechanism and the wall.
  cabinet(wall, -1.872, 0.858, 0)
  cabinet(wall, 1.75, 1.063, 2)
  const service = group(wall, 0.787, 0, 0)
  box(service, m.slate, 0, 1.36, 0.069, 0.846, 2.717, 0.189, 0.024)
  for (let j = 0; j < 3; j++) {
    const y = 0.53 + j * 0.788
    panel(service, m.iron, 0, y, 0.182, 0.687, 0.766, 0.063, 0.051)
    panel(service, m.black, 0, y, 0.221, 0.616, 0.654, 0.052, 0.055)
    for (const s of sides) for (const t of sides) bolt(service, s * 0.294, y + t * 0.303, 0.258, 0.02)
    if (j === 2) {
      panel(service, m.slate, 0, y, 0.253, 0.515, 0.546, 0.04, 0.072)
      panel(service, m.dark, 0, y, 0.283, 0.441, 0.476, 0.035, 0.065)
      screen(service, 'standby', 0, y, 0.316, 0.359, 0.338)
    } else if (j === 1) {
      for (let k = 0; k < 9; k++) {
        box(service, m.iron, 0, y + (k - 4) * 0.06, 0.268, 0.486, 0.029, 0.069)
        box(service, k === 7 ? m.signal : m.brass, -0.18, y + (k - 4) * 0.06, 0.304, 0.09, 0.024, 0.014)
      }
    } else {
      panel(service, m.iron, 0, y + 0.068, 0.285, 0.269, 0.35, 0.063, 0.068)
      panel(service, m.red, 0, y + 0.068, 0.32, 0.177, 0.259, 0.042, 0.046)
      box(service, m.signal, 0, y + 0.062, 0.352, 0.068, 0.17, 0.018)
      mark(service, 'live', 0, y - 0.198, 0.253, 0.25, 0.082)
    }
  }
  for (let j = 0; j < 4; j++) {
    const u = j * 0.047
    hose(
      wall,
      j === 2 ? m.copper : m.gasket,
      0.022,
      [
        [0.581 + u, 2.797, 0.069],
        [0.62 + u, 2.632, 0.418],
        [0.726 + u, 2.519, 0.539],
        [1.073 + u, 2.483, 0.564],
        [1.252 + u, 2.291, 0.464],
        [1.302 + u, 1.32, 0.455],
        [1.354 + u, 0.916, 0.296],
      ],
      26,
    )
  }
  const repeat = group(wall, -0.9, 2.602, 0.364)
  repeat.rotation.x = 0.177
  box(repeat, m.black, 0, 0, -0.053, 0.917, 0.394, 0.217, 0.038)
  panel(repeat, m.steel, 0, 0.018, 0.061, 0.823, 0.284, 0.029, 0.029)
  panel(repeat, m.iron, 0, 0.018, 0.082, 0.789, 0.264, 0.023, 0.022)
  screen(repeat, 'env', 0, 0.018, 0.114, 0.756, 0.235)
  for (let j = 0; j < 7; j++)
    box(repeat, j % 2 ? m.signal : m.amber, j * 0.045 + 0.489, -0.14, 0.003, 0.021, 0.046, 0.033)
  box(repeat, m.dark, 0.606, -0.12, -0.081, 0.418, 0.194, 0.137, 0.011)
  // Painted locker suspended at the side of the observation hatch.
  const storage = group(wall, -1.665, 0.82, 0.416)
  panel(storage, m.black, 0, 0, 0.002, 0.791, 0.57, 0.26, 0.064)
  panel(storage, m.mustard, 0, 0, 0.137, 0.762, 0.531, 0.046, 0.042)
  mark(storage, 'caution', 0, 0.202, 0.168, 0.293, 0.048)
  mark(storage, 'chips', -0.139, -0.111, 0.168, 0.37, 0.164, -0.19)
  for (const s of sides) {
    box(storage, m.iron, s * 0.185, -0.067, 0.177, 0.218, 0.062, 0.073, 0.016)
    box(storage, m.black, s * 0.185, -0.069, 0.214, 0.138, 0.037, 0.028)
    for (const t of sides) bolt(storage, s * 0.324, t * 0.196, 0.167, 0.018)
  }
}

function endWall(root, z, aft, light) {
  const wall = group(root, 0, 0, z, aft ? Math.PI : 0)
  box(wall, m.black, 0, 1.8, -0.136, 4.91, 3.61, 0.249)
  const offset = aft ? 0 : -0.583
  const p = group(wall, offset, 0, 0)
  if (!aft) observationBay(wall)
  for (const s of sides) {
    if (aft) cabinet(wall, s * 1.69, 1.081, s + 1)
    for (let i = 0; i < 3; i++) {
      const x = s * (1.049 + 0.049 * i)
      hose(p, [m.rubber, m.iron, m.copper][i], 0.025, [
        [x, 0.05, 0.237],
        [x, 2.561, 0.237],
        [x * 0.82, 2.78, 0.241],
        [x * 0.68, 2.861, 0.237],
        [x * 0.68, 3.6, 0.248],
      ])
    }
    for (let i = 0; i < 6; i++) box(p, m.dark, s * 1.095, 0.25 + i * 0.45, 0.221, 0.198, 0.056, 0.152)
    panel(wall, m.iron, s * 1.72, 2.847, 0.119, 1.177, 0.472, 0.196, 0.06)
    for (let i = 0; i < 12; i++)
      box(wall, m.black, s * 1.72 + (i - 5.5) * 0.081, 2.847, 0.228, 0.046, 0.28, 0.021)
  }
  panel(p, m.slate, 0, 1.276, 0.048, 1.961, 2.49, 0.167, 0.226)
  panel(p, m.black, 0, 1.271, 0.171, 1.85, 2.353, 0.086, 0.24)
  panel(p, m.iron, 0, 1.334, 0.204, 1.733, 2.144, 0.097, 0.19)
  for (const s of sides) {
    panel(p, aft ? m.slate : m.ash, s * 0.42, 1.331, 0.229, 0.804, 2.058, 0.073, 0.14)
    box(p, m.amber, s * 0.922, 1.226, 0.18, 0.026, 1.502, 0.012)
    box(p, m.mustard, s * 0.695, 0.801, 0.286, 0.093, 0.492, 0.022)
    for (let j = 0; j < 9; j++)
      box(p, m.black, s * 0.695, 0.613 + 0.047 * j, 0.302, 0.107, 0.023, 0.015).rotation.z = -0.43
    for (let j = 0; j < 5; j++) box(p, m.gasket, s * 0.368, 0.45 + 0.044 * j, 0.28, 0.51, 0.019, 0.042)
    for (let j = 0; j < 5; j++) bolt(p, s * 0.817, 0.596 + 0.348 * j, 0.266, 0.025)
  }
  if (!aft) {
    panel(p, m.black, 0, 1.318, 0.332, 1.536, 1.174, 0.142, 0.21)
    panel(p, m.copper, 0, 1.318, 0.401, 1.406, 1.035, 0.089, 0.166)
    panel(p, m.iron, 0, 1.318, 0.455, 1.323, 0.94, 0.078, 0.154)
    panel(p, m.black, 0, 1.318, 0.502, 1.203, 0.826, 0.047, 0.117)
    panel(p, m.space, 0, 1.318, 0.535, 1.144, 0.748, 0.018, 0.103, 0.003)
    for (const s of sides) {
      for (let j = 0; j < 8; j++) bolt(p, (j - 3.5) * 0.139, 1.318 + s * 0.433, 0.501, 0.013)
    }
    panel(p, m.dark, 0, 0.984, 0.559, 0.325, 0.119, 0.059, 0.02)
    mark(p, 'lock', 0, 0.983, 0.596, 0.176, 0.055)
    for (const s of sides) {
      panel(p, m.black, s * 0.472, 0.709, 0.338, 0.352, 0.123, 0.066, 0.016)
      box(p, m.steel, s * 0.472, 0.712, 0.39, 0.231, 0.032, 0.027)
      mark(p, 'rotate', s * 0.474, 0.59, 0.287, 0.225, 0.075)
      mark(p, 'scuff', s * 0.63, 1.999, 0.282, 0.26, 0.161)
      mark(p, 'drip', s * 0.684, 0.922, 0.289, 0.22, 0.261)
      bolt(p, s * 0.129, 0.99, 0.598, 0.016)
    }
    light([offset, 1.41, z + 0.62], 0xff622b, 1.48, 2.56)
    light([0.831, 1.82, z + 0.92], 0x79baff, 3.5, 2.41)
    light([-1.22, 2.394, z + 0.951], 0x89ffcb, 2.52, 2.52)
  } else {
    label(p, 1, -0.428, 1.576, 0.281, 0.523, 0.225)
    label(p, 5, -0.434, 1.342, 0.282, 0.53)
    label(p, 9, 0.401, 1.475, 0.282, 0.44)
    panel(p, m.black, 0.224, 1.151, 0.286, 0.25, 0.263, 0.098, 0.039)
    for (let j = 0; j < 3; j++) box(p, m.signal, 0.224, 1.106 + j * 0.05, 0.343, 0.174, 0.023, 0.012)
  }
  box(p, m.gasket, 0, 2.278, 0.344, 1.301, 0.137, 0.183, 0.021)
  box(p, m.signal, 0, 2.28, 0.441, 1.118, 0.065, 0.047, 0.018)
  box(p, m.amber, 0, 2.28, 0.465, 1.094, 0.017, 0.005)
  for (let i = -2; i <= 2; i++) box(p, m.black, i * 0.26, 2.28, 0.443, 0.014, 0.123, 0.067)
  box(p, m.dark, 0, 2.603, 0.208, 1.29, 0.232, 0.199, 0.024)
  label(p, aft ? 5 : 15, 0, 2.603, 0.31, 0.761, 0.14)
  light(
    [offset, 2.204, z + (aft ? -0.574 : 0.574)],
    0xff280e,
    9.1,
    4.11,
    [offset, 0.011, z + (aft ? -1.407 : 1.407)],
    126,
    0.29,
    0.0052,
  )
  light([offset + 0.212, 0.47, z + (aft ? -0.572 : 0.572)], 0xff5214, 3.4, 3.71)
}
