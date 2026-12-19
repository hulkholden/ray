import { box, group, panel, cyl, hose, bolt, finish, m, pick, halfPi, sides } from './geometry.js'
import { serviceTrench } from './trench.js'
import { mark } from './markings.js'
import { screen, label } from './instruments.js'

const plates = [finish(0x646a75, 0.65, 0.31), finish(0x525e68, 0.72, 0.28), finish(0x565865, 0.74, 0.34)]
export function deck(root, trenchLights) {
  box(root, m.void, 0, -0.416, -0.7, 4.9, 0.1, 15.5)
  for (let index = 0; index < 14; index++) {
    const floor = group(root, 0, 0, 6.4 - 1.1 * index)
    floor.rotation.x = -halfPi
    for (const s of sides) {
      panel(floor, pick(plates), s * 1.76, 0, -0.029, 1.28, 1.072, 0.036, 0.036)
      panel(floor, pick(plates), s * 0.82, 0, -0.028, 0.548, 1.076, 0.038, 0.037)
      box(floor, m.black, s * 0.98, 0, -0.001, 0.092, 0.81, 0.006)
      for (let j = 0; j < 22; j++) box(floor, m.steel, s * 0.98, j * 0.036 - 0.38, 0.004, 0.079, 0.011, 0.007)
      for (const t of sides) {
        box(floor, m.black, s * 0.678, t * 0.43, 0.001, 0.162, 0.073, 0.009, 0.004)
        box(floor, m.steel, s * 0.678, t * 0.43, 0.008, 0.099, 0.03, 0.01, 0.003)
        bolt(floor, s * 1.05, t * 0.48, 0.002, 0.022)
        bolt(floor, s * 0.461, t * 0.48, 0.002, 0.017)
      }
      box(floor, m.dark, s * 1.102, 0, -0.006, 0.024, 1.1, 0.018)
      if (index % 3 !== 0)
        box(floor, index % 3 === 1 ? m.mustard : m.ash, s * 0.59, 0, -0.001, 0.022, 0.66, 0.004)
      if (index % 2 === 0) {
        box(floor, m.iron, s * 0.76, 0.52, 0.002, 0.21, 0.04, 0.012, 0.004)
        box(floor, m.amber, s * 0.76, 0.52, 0.01, 0.068, 0.02, 0.006)
      }
    }
    const plate = pick(plates)
    const threshold = index === 6 || index === 10
    if (threshold || index % 2 === 1) {
      serviceTrench(floor, plate, index, trenchLights)
    } else {
      panel(floor, plate, 0, 0, -0.034, 1.045, 1.073, 0.053, 0.069, 0.006)
    }
    if (threshold) {
      for (const side of sides) {
        box(floor, m.black, side * 0.628, 0, 0.004, 0.124, 0.808, 0.019)
        box(floor, m.steel, side * 0.628, 0, 0.013, 0.104, 0.748, 0.008)
        mark(floor, 'lime', side * 0.628, 0, 0.018, 0.69, 0.085, side * halfPi)
        mark(floor, 'route', side * 0.832, 0, 0.004, 0.393, 0.075, halfPi)
        for (const t of sides) {
          box(floor, m.nickel, side * 0.456, t * 0.402, 0.012, 0.098, 0.031, 0.01)
          box(floor, m.amber, side * 0.372, t * 0.402, 0.012, 0.043, 0.025, 0.011)
        }
      }
    } else if (index % 2 === 0) {
      for (const side of sides) {
        panel(floor, m.iron, side * 0.288, 0, 0.002, 0.335, 0.901, 0.001, 0.038, 0.001)
        panel(floor, pick(plates), side * 0.288, 0, 0.005, 0.312, 0.878, 0.002, 0.034, 0.001)
        // Folding grip, rubber boot and pinned ends set into a dark liner.
        const latch = group(floor, side * 0.218, 0, 0.009)
        panel(latch, m.dark, 0, 0, 0.001, 0.134, 0.53, 0.005, 0.035, 0.002)
        panel(latch, m.void, 0, 0, 0.004, 0.113, 0.504, 0.005, 0.031, 0.001)
        cyl(latch, m.iron, 0, 0, 0.011, 0.021, 0.401, 'y', 12)
        cyl(latch, m.rubber, 0, 0, 0.012, 0.022, 0.267, 'y', 12)
        for (const t of sides) {
          cyl(latch, m.nickel, 0, t * 0.145, 0.011, 0.023, 0.011, 'y', 12)
          box(latch, m.dark, 0, t * 0.194, 0.011, 0.057, 0.064, 0.031, 0.009)
          cyl(latch, m.steel, 0, t * 0.196, 0.013, 0.012, 0.09, 'x', 10)
          box(latch, t > 0 ? m.mustard : m.slate, 0, t * 0.197, 0.028, 0.045, 0.016, 0.004)
          for (const s of sides) box(latch, m.iron, s * 0.04, t * 0.197, 0.015, 0.017, 0.064, 0.029, 0.004)
        }
        for (const t of sides) bolt(floor, side * 0.38, t * 0.38, 0.006, 0.015)
      }
      mark(floor, 'plate', 0, -0.36, 0.001, 0.179, 0.063)
      mark(floor, 'arrow', 0.308, 0.29, 0.012, 0.076, 0.031, halfPi)
      mark(floor, 'scuff', -0.309, 0.342, 0.011, 0.258, 0.143)
    }
    // Exclude the entire deck assembly from its own reflection pass.
    floor.traverse((part) => {
      part.userData.deck = true
    })
  }
}

function fan(p, x, y, z, r) {
  cyl(p, m.nickel, x, y, z, r, 0.073, 'z', 36)
  cyl(p, m.black, x, y, z + 0.018, r * 0.94, 0.065, 'z', 36)
  cyl(p, m.void, x, y, z + 0.053, r * 0.86, 0.012, 'z', 36)
  for (let j = 0; j < 12; j++) {
    const f = group(p, x, y, z + 0.063)
    f.rotation.z = (j * Math.PI) / 6
    box(f, m.dark, 0.12 * r, 0.49 * r, 0.002, 0.15 * r, 0.69 * r, 0.036).rotation.y = 0.53
  }
  cyl(p, m.steel, x, y, z + 0.075, r * 0.31, 0.045)
  cyl(p, m.black, x, y, z + 0.097, r * 0.25, 0.018)
  for (let j = -3; j <= 3; j++)
    box(p, m.iron, x + j * r * 0.242, y, z + 0.111, 0.014, r * (1.85 - 0.095 * j * j), 0.015)
}

// Hinged power cassette. The two upper harnesses turn over the mounting
// rail, and the lower pair come back out through the strain reliefs.
function relayCassette(b) {
  const c = group(b, 0.239, 1.891, 0.323)
  panel(c, m.iron, 0, 0, 0, 0.35, 0.825, 0.112, 0.035)
  panel(c, m.black, 0, 0, 0.063, 0.299, 0.746, 0.044, 0.023)
  for (const side of sides) {
    const x = side * 0.148
    for (const t of sides) bolt(c, x, t * 0.367, 0.086, 0.013)
    box(c, m.steel, x, 0, 0.082, 0.012, 0.595, 0.026)
    for (const y of [-0.285, 0.134, 0.277]) {
      cyl(c, m.brass, x, y, 0.095, 0.015, 0.069, 'y', 10)
      cyl(c, m.dark, x, y, 0.095, 0.017, 0.038, 'y', 10)
    }
  }
  mark(c, 'relay', 0, 0.32, 0.092, 0.182, 0.037)
  box(c, m.void, 0, 0.207, 0.093, 0.228, 0.153, 0.018)
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.034
    box(c, m.iron, x, 0.211, 0.104, 0.031, 0.129, 0.031, 0.003)
    box(c, i === 3 ? m.red : m.signal, x, 0.222, 0.123, 0.021, 0.076, 0.01)
    for (let j = 0; j < 3; j++) box(c, m.gasket, x, 0.199 + j * 0.021, 0.13, 0.023, 0.004, 0.004)
    box(c, i === 3 ? m.amber : m.rubber, x, 0.167, 0.124, 0.013, 0.008, 0.008)
  }
  for (let i = 0; i < 7; i++) {
    box(c, m.iron, 0, 0.098 - i * 0.027, 0.103, 0.201, 0.017, 0.033).rotation.x = 0.45
  }
  mark(c, 'fuses', 0, -0.119, 0.094, 0.192, 0.034)
  for (let i = 0; i < 2; i++) {
    const x = (i - 0.5) * 0.117
    for (const [j, mat] of [m.gasket, m.nickel, m.iron, i ? m.ice : m.green].entries())
      cyl(c, mat, x, -0.224, 0.104 + j * 0.012, 0.056 - j * 0.009, 0.023, 'z', 20)
    cyl(c, m.black, x, -0.224, 0.152, 0.019, 0.014, 'z', 16)
    cyl(c, m.steel, x, 0.414, 0.024, 0.041, 0.057, 'y', 8)
    cyl(c, m.gasket, x, 0.454, 0.024, 0.031, 0.059, 'y')
    for (let j = 0; j < 3; j++) {
      const dx = (j - 1) * 0.019
      hose(
        c,
        [m.black, m.copper, m.rubber][j],
        0.009,
        [
          [x + dx, 0.46, 0.024],
          [x + dx, 0.508, 0.036],
          [x - 0.046 + dx, 0.557, 0.081],
          [x - 0.159 + dx, 0.616, 0.139],
          [x - 0.184 + dx, 0.683, 0.152],
          [x - 0.196 + dx, 0.828, 0.123],
        ],
        15,
      )
    }
    cyl(c, m.brass, x, -0.41, -0.005, 0.036, 0.064, 'y', 8)
    hose(c, i ? m.rubber : m.red, 0.019, [
      [x, -0.438, -0.005],
      [x, -0.52, 0.01],
      [x * 0.72, -0.603, 0.054],
      [x - 0.064, -0.751, 0.033],
      [x - 0.121, -0.957, 0.022],
      [x - 0.132, -1.027, 0.013],
      [x - 0.132, -1.061, -0.017],
    ])
    cyl(c, m.iron, x - 0.132, -1.061, -0.021, 0.043, 0.032, 'z', 12)
    cyl(c, m.brass, x - 0.132, -1.061, -0.006, 0.031, 0.018, 'z', 8)
    cyl(c, m.gasket, x - 0.132, -1.061, 0.003, 0.024, 0.015, 'z', 12)
  }
  box(c, m.iron, -0.103, -0.814, -0.018, 0.191, 0.051, 0.166, 0.012)
  for (const s of sides) bolt(c, -0.103 + s * 0.066, -0.813, 0.068, 0.012)
}

// Pale service bay with a glass-faced pressure dial and a hose that
// deliberately loops over the seam between the two removable covers.
function manifold(b, w) {
  for (const y of [0.89, 1.94]) {
    panel(b, m.ash, 0, y, 0.246, w - 0.181, 1.029, 0.084, 0.051)
    for (const s of sides) for (const t of sides) bolt(b, s * (w / 2 - 0.151), y + t * 0.438, 0.297, 0.014)
  }
  const x = -0.047
  const dial = group(b, x, 1.614, 0.305)
  panel(dial, m.dark, 0, 0, 0, 0.346, 0.314, 0.069, 0.041)
  const dialLight = finish(0x50c7ff, 0.16, 0.25, 1.84)
  for (const [i, mat] of [m.void, m.nickel, m.gasket, m.steel, dialLight].entries())
    cyl(dial, mat, 0, 0, 0.053 + i * 0.012, 0.137 - 0.012 * i, 0.044, 'z', 36)
  for (let j = 0; j < 32; j++) {
    const tick = group(dial, 0, 0, 0.126)
    tick.rotation.z = (j - 15.5) * 0.147
    box(tick, m.iron, 0, 0.076, 0, 0.003, j % 4 === 0 ? 0.021 : 0.009, 0.003)
  }
  box(dial, m.black, -0.018, 0.029, 0.13, 0.008, 0.073, 0.006).rotation.z = 0.556
  cyl(dial, m.iron, 0, 0, 0.132, 0.016, 0.012)
  mark(b, 'pressure', x, 1.843, 0.297, 0.244, 0.056)
  mark(b, 'coolant', x, 2.18, 0.297, 0.211, 0.063, -0.025)
  mark(b, 'drip', x, 1.281, 0.297, 0.33, 0.2)
  mark(b, 'chips', -x, 1.985, 0.297, 0.28, 0.233, 0.49)
  mark(b, 'inlet', -0.247, 0.885, 0.297, 0.212)
  relayCassette(b)
  for (const s of sides) {
    const a = s * 0.045
    const pipe = s > 0 ? m.gasket : m.iron
    const start = w * 0.345 + a
    cyl(b, m.black, start, 2.361, 0.326, 0.051, 0.133)
    cyl(b, m.nickel, start, 2.361, 0.394, 0.035, 0.055, 'z', 8)
    hose(
      b,
      pipe,
      s > 0 ? 0.034 : 0.022,
      [
        [start, 2.36, 0.42],
        [start, 2.29, 0.477],
        [start, 2.03, 0.476],
        [start + 0.02, 1.587, 0.47],
        [w * 0.241 + a, 1.309, 0.45],
        [0.025 + a, 1.094, 0.428],
        [-0.033 + a, 0.705, 0.404],
        [-0.033 + a, 0.233, 0.383],
      ],
      24,
    )
    cyl(b, m.iron, -0.033 + a, 0.281, 0.385, 0.046, 0.16, 'y', 10)
    cyl(b, m.mustard, -0.033 + a, 0.336, 0.385, 0.047, 0.034, 'y', 10)
  }
  box(b, m.dark, w * 0.345, 1.995, 0.443, 0.187, 0.052, 0.154, 0.009)
  box(b, m.black, -0.035, 0.701, 0.398, 0.199, 0.069, 0.116, 0.008)
  panel(b, m.iron, -0.293, 1.34, 0.306, 0.233, 0.279, 0.037, 0.026)
  for (let j = -1; j < 2; j++) {
    cyl(b, m.gasket, -0.293, 1.34 + 0.076 * j, 0.347, 0.031, 0.052)
    cyl(b, j === 1 ? m.signal : m.brass, -0.293, 1.34 + 0.076 * j, 0.373, 0.017, 0.012, 'z', 10)
  }
}
// Service cabinets, breaker panels and sensor readouts between stations.
export function cabinet(p, x, w, id) {
  const b = group(p, x, 0, 0)
  box(b, m.black, 0, 1.28, 0.087, w - 0.02, 2.56, 0.17, 0.022)
  for (const side of sides) {
    const a = side * (w * 0.5 - 0.048)
    box(b, m.steel, a, 1.27, 0.194, 0.027, 2.51, 0.042)
    cyl(b, m.rubber, a, 1.35, 0.24, 0.033, 2.29, 'y')
    for (let j = 0; j < 5; j++) cyl(b, m.brass, a, 0.29 + j * 0.5, 0.24, 0.034, 0.049, 'y')
  }
  for (const y of [0.52, 1.365, 2.134]) {
    panel(b, m.iron, 0, y, 0.186, w - 0.195, 0.721, 0.102, 0.044)
    for (const s of sides) for (const t of sides) bolt(b, s * (w * 0.5 - 0.16), y + t * 0.3, 0.244)
  }
  if (id === 3) {
    manifold(b, w)
  } else if (id === 4) {
    panel(b, m.ash, 0, 1.628, 0.21, w - 0.177, 1.568, 0.101, 0.04)
    mark(b, 'seal', -0.04, 2.112, 0.27, 0.288, 0.096, -0.028)
    mark(b, 'drip', -0.037, 2, 0.272, 0.361, 0.191)
    mark(b, 'arrow', 0.224, 1.885, 0.27, 0.171)
    mark(b, 'plate', 0.221, 1.757, 0.27, 0.204)
    mark(b, 'residue', 0.24, 1.058, 0.27, 0.394, 0.31, 0.18)
    for (const x of [-0.284, -0.178]) {
      cyl(b, m.iron, x, 1.425, 0.323, 0.037, 1.235, 'y')
      for (let j = 0; j < 3; j++)
        cyl(b, j === 1 ? m.red : m.black, x, 0.949 + 0.348 * j, 0.323, 0.049, 0.047, 'y')
    }
    box(b, m.black, -0.232, 1.892, 0.307, 0.247, 0.069, 0.199, 0.017)
    box(b, m.iron, -0.232, 1.897, 0.401, 0.226, 0.042, 0.028)
  } else if (id === 0) {
    panel(b, m.slate, 0, 1.38, 0.218, w - 0.207, 1.89, 0.114, 0.042)
    panel(b, m.black, 0, 1.69, 0.277, w - 0.312, 0.465, 0.085, 0.032)
    screen(b, 'env', 0, 1.69, 0.33, w - 0.39, 0.348)
    for (const s of sides) fan(b, s * w * 0.19, 0.97, 0.28, 0.175)
    label(b, 6, 0, 2.11, 0.284, 0.447)
  } else {
    fan(b, 0, 2.13, 0.25, 0.265)
    box(b, m.black, 0, 1.33, 0.254, w - 0.278, 0.543, 0.043)
    for (let j = 0; j < 9; j++) {
      box(b, m.dark, 0, 1.106 + j * 0.055, 0.292, w - 0.359, 0.047, 0.06, 0.006)
      for (let k = 0; k < 6; k++)
        box(
          b,
          pick([m.green, m.black, m.black, m.red, m.signal, m.amber, m.ice]),
          -0.184 + k * 0.034,
          1.11 + j * 0.055,
          0.326,
          0.021,
          0.014,
          0.009,
        )
      box(b, m.iron, 0.121, 1.106 + j * 0.055, 0.327, 0.14, 0.026, 0.018)
    }
    label(b, pick([3, 4, 9, 11]), 0, 0.872, 0.246, 0.326)
  }
  box(b, m.void, 0, 0.48, 0.246, w - 0.303, 0.424, 0.021)
  for (let j = 0; j < 10; j++) box(b, m.dark, 0, 0.298 + 0.04 * j, 0.275, w - 0.335, 0.018, 0.04)
  box(b, m.iron, 0, 0.092, 0.255, w - 0.072, 0.141, 0.322, 0.027)
}

function decoder(p, x, width, side) {
  const chassis = group(p, x, 1.166, 0.438)
  panel(chassis, m.steel, 0, 0, 0, width, 0.259, 0.137, 0.022)
  panel(chassis, m.black, 0, 0, 0.071, width - 0.023, 0.232, 0.033, 0.017)
  box(chassis, m.void, 0, 0.004, 0.091, width - 0.052, 0.187, 0.011)
  const end = width * 0.5 - 0.077
  for (let j = 0; j < 5; j++) {
    const y = 0.069 - j * 0.034
    const z = 0.122 + j * 0.002
    for (const s of sides) {
      cyl(chassis, m.brass, s * end, y, 0.112, 0.019, 0.049, 'z', 8)
      cyl(chassis, j === 2 ? m.red : m.nickel, s * end, y, 0.139, 0.016, 0.007, 'z', 12)
    }
    hose(
      chassis,
      [m.rubber, m.black, m.copper, m.rubber, m.dark][j],
      0.014,
      [
        [-end, y, 0.133],
        [-end + 0.041, y - 0.003, z + 0.037],
        [-0.36 * end, y - 0.015, z + 0.043],
        [0.42 * end, y - 0.014, z + 0.042],
        [end - 0.038, y, z + 0.025],
        [end, y, 0.127],
      ],
      12,
    )
  }
  for (const s of sides) {
    box(chassis, m.iron, s * width * 0.335, 0, 0.171, 0.031, 0.221, 0.024, 0.004)
    for (const t of sides) bolt(chassis, s * width * 0.335, t * 0.091, 0.184, 0.008)
    box(chassis, m.dark, s * (end + 0.028), 0, 0.116, 0.039, 0.211, 0.054, 0.008)
    for (const t of sides) bolt(chassis, s * (end + 0.026), t * 0.084, 0.144, 0.009)
  }
  box(chassis, m.iron, 0, 0.142, 0.032, width, 0.038, 0.099, 0.008)
  mark(chassis, side === 1 ? 'relay' : 'sensor', 0, 0.142, 0.083, 0.155, 0.026)
}

function portBreakers(mount, x) {
  const unit = group(mount, x, 0, 0.433)
  panel(unit, m.slate, 0, 0, 0, 0.141, 0.83, 0.074, 0.027)
  panel(unit, m.black, 0, 0, 0.042, 0.127, 0.774, 0.025, 0.018)
  for (let i = 0; i < 9; i++) {
    const y = 0.318 - i * 0.076
    box(unit, m.iron, 0, y, 0.061, 0.098, 0.061, 0.028, 0.005)
    cyl(unit, m.nickel, -0.016, y, 0.079, 0.021, 0.019, 'z', 8)
    cyl(unit, m.gasket, -0.016, y, 0.092, 0.014, 0.014, 'z', 12)
    const lever = group(unit, -0.016, y, 0.098)
    lever.rotation.x = i === 2 || i === 6 ? 0.69 : -0.65
    cyl(lever, m.steel, 0, 0, 0.015, 0.006, 0.036)
    cyl(lever, i % 3 === 0 ? m.red : m.bone, 0, 0, 0.032, 0.009, 0.014)
    box(
      unit,
      [m.amber, m.amber, m.iron, m.green, m.signal, m.signal, m.iron, m.signal, m.red][i],
      0.026,
      y,
      0.079,
      0.014,
      0.034,
      0.009,
    )
    box(unit, m.bone, 0.025, y - 0.023, 0.078, 0.018, 0.003, 0.007)
  }
  for (const s of sides) {
    cyl(unit, m.iron, 0.06, s * 0.294, 0.074, 0.013, 0.133, 'y', 8)
    cyl(unit, m.nickel, 0.06, s * 0.294, 0.074, 0.014, 0.038, 'y', 8)
  }
}

function keypad(p, x, width, side, utility) {
  // Modular service switches, each with a raised metal guard, plungers and
  // individual contacts. Keep the side indicator a separate piece of glass.
  const g = group(p, x, 0, 0.135)
  const size = width / 2
  panel(g, utility ? m.slate : m.ash, 0, 0, 0, width, 0.598, 0.055, 0.026)
  for (const s of sides) for (const t of sides) bolt(g, s * (size - 0.037), t * 0.248, 0.036, 0.012)
  const a = side * size * 0.32
  const w = width * 0.542
  panel(g, m.black, a, 0.019, 0.039, w, 0.324, 0.022, 0.019)
  panel(g, m.dark, a, 0.04, 0.049, w - 0.024, 0.244, 0.013, 0.012)
  const slots = width > 0.72 ? 9 : 6
  for (let j = 0; j < slots; j++) {
    const u = a + ((j - (slots - 1) * 0.5) * (w - 0.05)) / slots
    box(g, m.void, u, 0.047, 0.06, 0.033, 0.165, 0.015)
    const pos = (((j * 7 + side + 3) % 5) - 2) * 0.022
    box(g, j === 3 ? m.mustard : m.iron, u, 0.049 + pos, 0.082, 0.028, 0.078, 0.044).rotation.x = pos * 4
    box(g, j === 3 ? m.signal : m.steel, u, 0.053 + pos, 0.107, 0.016, 0.005, 0.009)
    for (let k = 0; k < 3; k++) box(g, m.nickel, u, 0.144 - k * 0.011, 0.059, 0.014, 0.003, 0.006)
    box(g, (j + side) % 5 === 0 ? m.signal : m.red, u, -0.091, 0.062, 0.019, 0.021, 0.013)
  }
  mark(g, 'fuses', a, -0.191, 0.036, 0.177, 0.035)
  mark(g, side > 0 ? 'chips' : 'scuff', -0.18 * size, -0.21, 0.037, size, 0.097, 0.11)
  const post = -side * size * 0.61
  if (side < 0) {
    for (const j of sides) {
      cyl(g, m.iron, post + j * 0.033, 0.136, 0.056, 0.031, 0.044)
      cyl(g, m.copper, post + j * 0.033, 0.136, 0.087, 0.027, 0.027, 'z', 8)
      cyl(g, m.iron, post + j * 0.026, -0.12, 0.042, 0.024, 0.019, 'z', 10)
      cyl(g, m.brass, post + j * 0.026, -0.12, 0.053, 0.018, 0.009, 'z', 8)
      cyl(g, m.gasket, post + j * 0.026, -0.12, 0.06, 0.014, 0.009, 'z', 10)
      hose(
        g,
        m.gasket,
        0.011,
        [
          [post + j * 0.033, 0.136, 0.093],
          [post + j * 0.033, 0.12, 0.146],
          [post + j * 0.041, -0.025, 0.163],
          [post + j * 0.025, -0.114, 0.102],
          [post + j * 0.026, -0.12, 0.034],
        ],
        16,
      )
    }
    mark(g, 'caution', post, 0.221, 0.037, 0.136, 0.036)
  } else {
    panel(g, m.black, post, 0.001, 0.045, 0.119, 0.303, 0.02, 0.013)
    for (let j = 0; j < 3; j++) {
      const y = 0.094 - j * 0.092
      cyl(g, m.steel, post, y, 0.064, 0.037, 0.02, 'z', 20)
      cyl(g, j === 2 ? m.red : m.black, post, y, 0.091, 0.032, 0.046, 'z', 14)
      box(g, j === 2 ? m.signal : m.bone, post, y, 0.116, 0.035, 0.007, 0.004).rotation.z = 0.7 + j * 0.84
    }
    mark(g, 'jack', post, 0.199, 0.036, 0.123, 0.034)
  }
}

export function workstation(p, x, w, mode) {
  const g = group(p, x, 0, 0)
  const port = mode === 'wave'
  const front = w - (port ? 0.355 : 0.138)
  box(g, m.black, 0, 1.28, 0.117, w - 0.04, 2.56, 0.23, 0.039)
  panel(g, m.iron, 0, 1.659, 0.239, w - 0.053, 1.355, 0.19, 0.037)
  const mount = group(g, port ? 0.041 : 0, 1.835, port ? 0.046 : 0)
  if (port) {
    portBreakers(mount, front * 0.5 + 0.072)
    box(g, m.dark, -0.221, 1.405, 0.51, 0.434, 0.079, 0.091, 0.013)
    for (let i = 0; i < 13; i++)
      box(g, i === 10 ? m.amber : m.iron, -0.4 + 0.03 * i, 1.406, 0.56, 0.021, 0.039, 0.015)
    mount.position.y += 0.059
    mount.scale.y = 0.929
  }
  panel(mount, m.dark, 0, 0, 0.356, front + 0.043, 1.023, 0.171, 0.046)
  panel(mount, m.black, 0, 0, 0.415, front, 1.002, 0.115, 0.038)
  panel(mount, m.steel, 0, 0, 0.477, front - 0.043, 0.954, 0.021, 0.028)
  panel(mount, m.gasket, 0, 0, 0.491, front - 0.056, 0.938, 0.015, 0.025)
  screen(mount, mode, 0, 0, 0.507, front - 0.122, 0.864)
  for (const s of sides) {
    for (const t of sides) {
      bolt(mount, s * (front * 0.5 - 0.046), t * 0.443, 0.501)
      box(mount, m.dark, s * front * 0.389, t * 0.476, 0.494, 0.086, 0.036, 0.023, 0.006)
    }
    const edge = s * (front * 0.5 + 0.012)
    cyl(mount, m.iron, edge, 0, 0.373, 0.052, 1.131, 'y')
    cyl(mount, m.gasket, edge, 0, 0.447, 0.019, 0.965, 'y')
    for (const y of [-0.46, -0.39, 0.356, 0.423]) {
      cyl(mount, m.brass, edge, y, 0.447, 0.021, 0.021, 'y')
      cyl(mount, m.black, edge, y, 0.373, 0.058, 0.053, 'y')
    }
    for (let j = 0; j < 6; j++) {
      box(mount, m.dark, edge, 0.139 - j * 0.05, 0.445, 0.061, 0.044, 0.044)
      box(mount, j === 1 ? m.ice : m.iron, edge, 0.139 - j * 0.05, 0.469, 0.035, 0.018, 0.009)
    }
    decoder(g, s * (w - 0.096) * 0.25, (w - 0.129) * 0.5, s)
  }
  mark(mount, 'plate', 0, -0.46, 0.501, 0.193, 0.035)
  if (!port) {
    cyl(g, m.pipe, 0, 2.449, 0.369, 0.078, front, 'x')
    for (const s of sides) {
      cyl(g, m.black, s * front * 0.408, 2.449, 0.369, 0.095, 0.097, 'x')
      cyl(g, m.brass, s * front * 0.389, 2.449, 0.369, 0.097, 0.024, 'x')
    }
  }
  serviceBench(g, w, port)
}

export function serviceBench(g, w, port) {
  box(g, m.slate, 0, 0.365, 0.327, w - 0.031, 0.692, 0.649, 0.04)
  const slope = group(g, 0, 0.792, 0.513)
  slope.rotation.x = -0.784
  box(slope, m.iron, 0, 0, 0, w - 0.03, 0.687, 0.232, 0.035)
  for (const s of sides) {
    const a = s * (w * 0.25 - 0.014)
    keypad(slope, a, w * 0.5 - 0.063, s, port)
    panel(g, m.dark, a, 0.317, 0.645, w * 0.5 - 0.083, 0.398, 0.055, 0.029)
    panel(g, port ? m.slate : m.iron, a, 0.319, 0.668, w * 0.5 - 0.126, 0.352, 0.046, 0.022)
    box(g, m.black, a, 0.406, 0.699, 0.224, 0.039, 0.036)
    box(g, m.nickel, a, 0.406, 0.721, 0.163, 0.016, 0.019)
    for (let j = 0; j < 6; j++) box(g, m.gasket, a, 0.309 - 0.024 * j, 0.7, w * 0.5 - 0.314, 0.011, 0.007)
    mark(g, 'access', a, 0.344, 0.701, 0.122, 0.028)
    mark(g, 'drip', a, 0.235, 0.703, 0.167, 0.111)
    for (const t of sides) bolt(g, a + t * (w * 0.25 - 0.114), 0.405, 0.701, 0.014)
  }
  // Shrouded amber footlight and perforated kick guard.
  cyl(g, m.dark, 0, 0.135, 0.709, 0.088, w - 0.056, 'x')
  cyl(g, m.amber, 0, 0.137, 0.785, 0.029, w - 0.18, 'x')
  for (const s of sides) cyl(g, m.steel, 0, 0.137 + s * 0.032, 0.794, 0.009, w - 0.123, 'x')
  for (let k = 0; k < 14; k++) {
    const x = (k / 13 - 0.5) * (w - 0.144)
    cyl(g, k % 6 ? m.iron : m.brass, x, 0.137, 0.785, 0.045, k % 6 ? 0.009 : 0.041, 'x')
  }
}
