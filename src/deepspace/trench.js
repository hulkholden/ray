import * as T from 'three'
import { box, cyl, hose, bolt, finish, m, sides } from './geometry.js'
import { mark } from './markings.js'

// The removable covers are built flat in the floor's XY plane. Z is height
// above the deck and positive Y points toward the observation bay.
const enamel = finish(0x485765, 0.61, 0.32)
const top = finish(0x647887, 0.71, 0.305)
const lining = finish(0x282729, 0.57, 0.42)
const copper = finish(0xb46738, 0.81, 0.265)
const bronze = finish(0xc99753, 0.86, 0.29)
const nickel = finish(0xa1b1bc, 0.86, 0.213)
const jacket = finish(0x241f23, 0.24, 0.48)
const red = finish(0x9b291c, 0.35, 0.35)

// One indexed plate, shared by all the sumps. Each cell has a planar top,
// a sloped annular shoulder and a cylindrical bore. The perforations also
// appear in the static shadow maps, including at grazing incidence.
function punchedPlate() {
  const verts = [],
    normals = [],
    indices = []
  const segments = 16
  const quadrant = segments / 4
  function vertex(x, y, z, nx, ny, nz) {
    normals.push(nx, ny, nz)
    return verts.push(x, y, z) / 3 - 1
  }
  const gap = 0.054,
    step = 0.05
  for (let row = 0; row < 15; row++) {
    const count = 15 - (row % 2)
    const y = (row - 7) * step
    for (let col = 0; col < count; col++) {
      const x = (col - (count - 1) * 0.5) * gap
      const x0 = col === 0 ? -0.405 : x - gap / 2,
        x1 = col === count - 1 ? 0.405 : x + gap / 2
      const y0 = y - step / 2,
        y1 = y + step / 2
      const corner = [
        vertex(x1, y1, 0.013, 0, 0, 1),
        vertex(x0, y1, 0.013, 0, 0, 1),
        vertex(x0, y0, 0.013, 0, 0, 1),
        vertex(x1, y0, 0.013, 0, 0, 1),
      ]
      const start = verts.length / 3
      // Join each corner to its own quadrant, starting on the +X axis.
      // At the four cardinal points the shoulder meets the two adjacent fans.
      for (let i = 0; i < segments; i++) {
        const ang = (i / segments) * Math.PI * 2
        const u = Math.cos(ang),
          v = Math.sin(ang)
        vertex(x + 0.023 * u, y + 0.023 * v, 0.013, 0, 0, 1)
        vertex(x + 0.0208 * u, y + 0.0208 * v, 0.0111, -0.87 * u, -0.87 * v, 0.493)
        vertex(x + 0.0208 * u, y + 0.0208 * v, 0.0072, -u, -v, 0)
      }
      for (let i = 0; i < segments; i++) {
        const a = start + i * 3,
          b = start + ((i + 1) % segments) * 3
        const q = Math.floor(i / quadrant)
        const k = corner[q]
        indices.push(k, b, a)
        if ((i + 1) % quadrant === 0) indices.push(k, corner[(q + 1) % 4], b)
        indices.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  return g
}
const plate = punchedPlate()

// Continuous, open-centred channel profiles leave space for the fittings.
const profiles = new Map()
function frame(p, mat, width, height, innerW, innerH, depth, z, cut, bevel) {
  const key = [width, height, innerW, innerH, depth, cut, bevel].join(':')
  if (!profiles.has(key)) {
    const a = width / 2,
      b = height / 2,
      c = innerW / 2,
      d = innerH / 2
    const outer = new T.Shape(
      [
        [-a + cut, -b],
        [a - cut, -b],
        [a, -b + cut],
        [a, b - cut],
        [a - cut, b],
        [-a + cut, b],
        [-a, b - cut],
        [-a, -b + cut],
      ].map((pt) => new T.Vector2(...pt)),
    )
    outer.holes.push(
      new T.Path(
        [
          [-c, -d],
          [-c, d],
          [c, d],
          [c, -d],
        ].map((pt) => new T.Vector2(...pt)),
      ),
    )
    profiles.set(
      key,
      new T.ExtrudeGeometry(outer, {
        depth,
        bevelSegments: 1,
        bevelThickness: bevel,
        bevelSize: bevel,
      }).translate(0, 0, -depth - bevel),
    )
  }
  const rim = new T.Mesh(profiles.get(key), mat)
  rim.position.z = z
  p.add(rim)
}

function cover(p, material, slatted) {
  const w = slatted ? 0.956 : 0.889,
    h = slatted ? 0.726 : 0.747
  frame(p, material, 1.045, 1.072, slatted ? 1.018 : 0.939, 0.89, 0.053, -0.001, 0.052, 0.005)
  frame(p, m.gasket, slatted ? 1.01 : 0.935, 0.887, w - 0.014, h - 0.016, 0.031, 0.002, 0.036, 0.003)
  frame(p, enamel, slatted ? 1.002 : 0.924, 0.876, w, h, 0.011, 0.012, 0.043, 0.003)
  if (slatted) {
    for (let j = -8; j <= 8; j++) {
      const x = j * 0.056
      box(p, j % 3 ? m.iron : m.steel, x, 0, -0.002, 0.025, 0.747, 0.033)
      box(p, m.dark, x, 0, 0.016, 0.019, 0.714, 0.003)
    }
  } else {
    p.add(new T.Mesh(plate, top))
    for (const s of sides) {
      // A separate return line is visible between the transverse bearing
      // bars. The raised edges protect the punched sheet from trolley wheels.
      box(p, enamel, s * 0.409, 0, 0.001, 0.013, 0.76, 0.026, 0.002)
      cyl(p, bronze, s * 0.426, 0, -0.027, 0.011, 0.87, 'y', 10)
      for (let i = -7; i <= 7; i++) {
        box(p, enamel, s * 0.428, i * 0.049, 0.004, 0.034, 0.017, 0.019, 0.002)
        if (i % 4 === 0) cyl(p, nickel, s * 0.426, i * 0.049 + 0.02, -0.027, 0.014, 0.017, 'y', 10)
      }
      mark(p, 'chips', s * 0.488, 0.04, 0.002, 0.543, 0.047, Math.PI / 2)
      mark(p, 'scuff', s * 0.224, 0.401, 0.013, 0.286, 0.054)
      mark(p, 'residue', s * 0.258, -0.406, 0.013, 0.175, 0.044)
    }
  }
  for (const s of sides)
    for (const t of sides) {
      const x = s * (slatted ? 0.447 : 0.403),
        y = t * 0.404
      cyl(p, m.gasket, x, y, 0.012, 0.021, 0.003, 'z', 8)
      bolt(p, x, y, 0.014, 0.014)
    }
  mark(p, 'plate', 0.161, -0.405, 0.013, 0.131, 0.029)
  mark(p, 'caution', -0.278, -0.405, 0.013, 0.104, 0.024)
}

// Each line is sleeved through both walls. Shoulder rings, coloured witness
// bands and the sliding saddle alternate down the length of the channel.
function pipe(p, mat, x, z, r, coupling, band, fluted = false) {
  cyl(p, mat, x, 0, z, r, 0.973, 'y', 16)
  for (const y of [coupling, coupling > 0 ? -0.32 : 0.32]) {
    cyl(p, m.gasket, x, y, z, r + 0.007, 0.086, 'y', 12)
    cyl(p, bronze, x, y, z, r + 0.009, 0.056, 'y', 8)
    cyl(p, band, x, y, z, r + 0.011, 0.034, 'y', 12)
    for (const side of sides) cyl(p, nickel, x, y + side * 0.038, z, r + 0.008, 0.007, 'y', 12)
  }
  if (fluted)
    for (let i = 0; i < 29; i++) {
      const y = (i - 14) * 0.025
      if (Math.abs(y - coupling) > 0.053) cyl(p, m.iron, x, y, z, r + 0.0028, 0.008, 'y', 12)
    }
}

const hot = finish(0xff170a, 0.04, 0.3, 3.05)
const warm = finish(0xff7d16, 0.06, 0.32, 1.84)
const cool = finish(0x53c5f2, 0.14, 0.33, 1.62)
// The lighting pass looks up the three actual tube segments in the bay
// below the current pixel. A fragment outside the deck never pays for them.
function inspectionLight(p, emit, mat, x, y, z, length, r) {
  const half = length * 0.5
  box(p, m.black, x, y, z - r - 0.008, r * 3.25, length + 0.054, 0.024)
  box(p, nickel, x, y, z - r + 0.001, r * 2.57, length - 0.019, 0.005)
  cyl(p, mat, x, y, z, r, length, 'y', 12)
  for (const s of sides) {
    const end = y + s * half
    cyl(p, m.black, x, end, z, r + 0.007, 0.039, 'y', 10)
    cyl(p, bronze, x, end - s * 0.016, z, r + 0.009, 0.009, 'y', 12)
    cyl(p, m.steel, x, end + s * 0.012, z, r + 0.008, 0.01, 'y', 10)
    cyl(p, m.iron, x + s * (r + 0.005), y, z + 0.004, 0.0035, length, 'y', 6)
  }
  box(p, m.iron, x, y - 0.27 * length, z, 0.044, 0.009, 2 * r + 0.009)
  emit.push({ x, y: z, z: p.position.z - y, half, r, color: mat.color, power: mat.glow })
}

export function serviceTrench(p, material, index, lights) {
  const threshold = index === 6 || index === 10
  const hero = index === 3
  const direction = index % 4 === 1 ? -1 : 1
  const emit = (lights[index] = [])
  cover(p, material, threshold)
  // Ribbed well with a sunken pan and two cross-members.
  box(p, lining, 0, 0, -0.351, 1.05, 1, 0.022)
  for (const s of sides) {
    box(p, m.iron, s * 0.495, 0, -0.178, 0.026, 0.97, 0.32)
    box(p, m.black, 0, s * 0.466, -0.17, 1, 0.025, 0.332)
    const y = s * 0.247
    box(p, m.iron, 0, y, -0.233, 0.98, 0.037, 0.126)
    box(p, m.dark, 0, y, -0.169, 0.967, 0.064, 0.019)
    box(p, m.black, 0, y, -0.154, 0.914, 0.041, 0.019)
    for (const t of sides) {
      cyl(p, m.brass, t * 0.417, y, -0.144, 0.016, 0.024, 'z', 6)
      cyl(p, m.iron, t * 0.417, y, -0.13, 0.008, 0.008, 'z', 6)
    }
  }
  pipe(p, copper, -0.349, -0.112, 0.036, 0.126 * direction, m.iron)
  pipe(p, nickel, -0.23, -0.123, 0.047, -0.205 * direction, m.red)
  pipe(p, jacket, 0.128, -0.108, 0.039, 0.066 * direction, m.brass, true)
  pipe(p, copper, 0.251, -0.127, 0.051, 0.175 * direction, m.gasket)
  pipe(p, m.steel, 0.365, -0.112, 0.026, -0.213 * direction, m.mustard)
  // Diverter and capillary bypass on the copper supply. Its little hex
  // unions sit just below the plate, well above the main bundle.
  for (const side of sides) {
    const y = side * 0.142
    cyl(p, bronze, 0.252, y, -0.069, 0.022, 0.027, 'z', 8)
    cyl(p, nickel, 0.252, y, -0.054, 0.016, 0.014, 'z', 6)
    cyl(p, m.gasket, 0.252, y, -0.044, 0.011, 0.009, 'z', 12)
  }
  hose(
    p,
    nickel,
    0.006,
    [
      [0.252, -0.142, -0.044],
      [0.252, -0.142, -0.034],
      [0.237, -0.132, -0.029],
      [0.219, -0.108, -0.029],
      [0.218, 0.094, -0.028],
      [0.232, 0.128, -0.03],
      [0.252, 0.142, -0.034],
      [0.252, 0.142, -0.044],
    ],
    20,
    8,
  )
  box(p, m.iron, 0.219, -0.055, -0.037, 0.025, 0.022, 0.033)
  cyl(p, m.brass, 0.219, -0.055, -0.018, 0.007, 0.005, 'z', 6)
  for (const s of sides) {
    const x = s * 0.096
    cyl(p, m.iron, x, 0, -0.271, 0.056, 0.971, 'y', 12)
    cyl(p, copper, x * 2, 0, -0.263, 0.026, 0.975, 'y', 10)
    cyl(p, m.red, x * 3.6, 0, -0.241, 0.015, 0.97, 'y', 8)
  }
  // Smaller leads change level and curve over the supply and return.
  for (let k = 0; k < 4; k++) {
    const u = k * 0.018,
      a = direction * 0.04
    const x = -0.163 + u
    hose(
      p,
      [jacket, red, bronze, jacket][k],
      0.0076,
      [
        [x, -0.472, -0.106],
        [x, -0.262, -0.093],
        [x - 0.011, -0.134, -0.078 + a * 0.2],
        [x + 0.045, 0.062, -0.091],
        [x + 0.044, 0.26, -0.116],
        [x + 0.027, 0.47, -0.131],
      ],
      17,
      7,
    )
  }
  for (const s of sides) {
    box(p, m.iron, s > 0 ? -0.088 : -0.135, s * 0.237, -0.068, 0.086, 0.028, 0.018)
    box(p, bronze, s > 0 ? -0.088 : -0.135, s * 0.237, -0.057, 0.036, 0.013, 0.006)
  }
  // A flanged elbow traverses the well, above the two large lines.
  const dy = direction * 0.28
  const elbow = [
    [-0.48, dy, -0.097],
    [-0.401, dy, -0.081],
    [-0.37, dy, -0.045],
    [-0.28, dy, -0.04],
    [-0.167, dy, -0.041],
    [-0.063, dy, -0.044],
    [0.054, dy, -0.045],
    [0.196, dy, -0.042],
    [0.331, dy, -0.044],
    [0.403, dy, -0.061],
    [0.417, dy, -0.134],
    [0.427, dy, -0.283],
  ]
  hose(p, index % 3 === 0 ? copper : nickel, 0.017, elbow, 24, 10)
  for (const x of [-0.263, 0.04, 0.213]) {
    cyl(p, m.black, x, dy, -0.043, 0.024, 0.066, 'x', 12)
    cyl(p, bronze, x, dy, -0.043, 0.026, 0.024, 'x', 8)
    cyl(p, m.steel, x + 0.019, dy, -0.043, 0.025, 0.009, 'x', 12)
  }

  inspectionLight(
    p,
    emit,
    hero || threshold ? hot : index % 3 ? warm : cool,
    0.021,
    -0.054,
    -0.097,
    hero ? 0.446 : 0.311,
    0.018,
  )
  inspectionLight(p, emit, warm, -0.293, 0.035 * direction, -0.088, hero ? 0.565 : 0.417, 0.0125)
  inspectionLight(
    p,
    emit,
    hero ? warm : threshold ? hot : cool,
    0.314,
    0.084 * direction,
    -0.084,
    0.356,
    0.011,
  )
  // Louvres on the starboard lamp keep it from reading as a solid stripe.
  for (let j = 0; j < 5; j++) {
    box(p, m.iron, 0.318, 0.084 * direction + (j - 2) * 0.055, -0.059, 0.049, 0.024, 0.006).rotation.x = 0.47
  }
  // Small caged cyan indicators at the coupler, well below the red circuit.
  for (const s of sides) {
    box(p, m.iron, 0.195, 0.047 + s * 0.017, -0.082, 0.044, 0.025, 0.052)
    box(p, s > 0 ? cool : m.brass, 0.195, 0.047 + s * 0.017, -0.052, 0.024, 0.013, 0.009)
  }
}
