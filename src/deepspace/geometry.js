import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const halfPi = Math.PI / 2
export const sides = [-1, 1]
export function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = yaw
  parent.add(g)
  return g
}
export const finish = (color, metalness = 0.65, roughness = 0.36, glow = 0, kind = 0) => ({
  color: new T.Color(color),
  metalness,
  roughness,
  glow,
  kind,
})
export const m = {
  void: finish(0x080d13, 0.22, 0.7),
  gasket: finish(0x151a20, 0.15, 0.58),
  rubber: finish(0x21232a, 0.18, 0.5),
  iron: finish(0x343d48, 0.74, 0.39),
  black: finish(0x212833, 0.66, 0.38),
  dark: finish(0x454b55, 0.8, 0.28),
  steel: finish(0x808992, 0.85, 0.29),
  nickel: finish(0xa1a4a4, 0.93, 0.25),
  pipe: finish(0x565560, 0.77, 0.28),
  slate: finish(0x5b6a76, 0.54, 0.43),
  ash: finish(0x929a9e, 0.45, 0.41),
  bone: finish(0xb3b3a7, 0.38, 0.39),
  navy: finish(0x354757, 0.55, 0.4),
  mustard: finish(0xd28b28, 0.49, 0.39),
  red: finish(0xa33822, 0.42, 0.43),
  brass: finish(0x976744, 0.81, 0.32),
  copper: finish(0x83462d, 0.65, 0.4),
  white: finish(0x9ae6ff, 0, 0.3, 10),
  ice: finish(0x48cfff, 0.1, 0.32, 6),
  amber: finish(0xff922b, 0.2, 0.31, 7),
  signal: finish(0xff3214, 0.14, 0.35, 5),
  green: finish(0x67ffb0, 0.18, 0.32, 3),
  mesh: finish(0x475564, 0.68, 0.35, 0, 2),
  screen: finish(0xeeeeee, 0.05, 0.24, 0, 3),
  label: finish(0xeeeeee, 0.35, 0.45, 0, 4),
  space: finish(0xffffff, 0.1, 0.3, 0, 5),
}
let state = 71309
export const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
export const pick = (a) => a[Math.floor(rand() * a.length)]
const cache = new Map()
const cached = (id, fn) => {
  if (!cache.has(id)) cache.set(id, fn())
  return cache.get(id)
}
function mesh(p, geo, material, x, y, z) {
  const o = new T.Mesh(geo, material)
  o.position.set(x, y, z)
  p.add(o)
  return o
}
const cube = new T.BoxGeometry()
export function box(p, mat, x, y, z, w, h, d, r = 0) {
  if (r > 0) {
    const geo = cached([w, h, d, r].join(':'), () => new RoundedBoxGeometry(w, h, d, 1, r))
    return mesh(p, geo, mat, x, y, z)
  }
  const o = mesh(p, cube, mat, x, y, z)
  o.scale.set(w, h, d)
  return o
}
// Prism with a clipped-corner profile facing local +Z
export function panel(p, mat, x, y, z, w, h, d, c = 0.05, bevel = 0.007) {
  const geo = cached('p' + [w, h, d, c, bevel].join(':'), () => {
    const a = w / 2,
      b = h / 2
    const pts = [
      [-a + c, -b],
      [a - c, -b],
      [a, -b + c],
      [a, b - c],
      [a - c, b],
      [-a + c, b],
      [-a, b - c],
      [-a, -b + c],
    ]
    const s = new T.Shape(pts.map((pt) => new T.Vector2(...pt)))
    return new T.ExtrudeGeometry(s, {
      depth: d,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    }).translate(0, 0, -d / 2)
  })
  return mesh(p, geo, mat, x, y, z)
}
export function cyl(p, mat, x, y, z, r, len, axis = 'z', n = 16) {
  const obj = mesh(
    p,
    cached('c' + n, () => new T.CylinderGeometry(1, 1, 1, n)),
    mat,
    x,
    y,
    z,
  )
  obj.scale.set(r, len, r)
  if (axis === 'x') obj.rotation.z = halfPi
  if (axis === 'z') obj.rotation.x = halfPi
  return obj
}
export function hose(p, mat, r, points, n = 18, sides = 8) {
  const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)))
  return mesh(p, new T.TubeGeometry(curve, n, r, sides, false), mat, 0, 0, 0)
}
export function plane(p, mat, x, y, z, w, h, region = [0, 0, 1, 1]) {
  const geo = new T.PlaneGeometry(w, h),
    uv = geo.attributes.uv
  const [u, v, s, t] = region
  for (let i = 0; i < 4; i++) uv.setXY(i, u + s * uv.getX(i), 1 - v - t * (1 - uv.getY(i)))
  return mesh(p, geo, mat, x, y, z)
}
export function bolt(p, x, y, z, r = 0.016) {
  cyl(p, m.black, x, y, z, r, 0.007, 'z', 10)
  cyl(p, m.steel, x, y, z + 0.004, r * 0.72, 0.009, 'z', 6)
  cyl(p, m.void, x, y, z + 0.009, r * 0.35, 0.001, 'z', 6)
}

// Flatten the static scene into indexed batches, retaining the individual PBR
// finishes as vertex data. Split by bay so that frustum culling stays useful.
export function batch(root, shader) {
  root.updateMatrixWorld(true)
  const chunks = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    const { geometry: g, material: mat } = o
    const pos = g.attributes.position
    const z = Math.round(o.matrixWorld.elements[14] / 2)
    const key = z + ':' + (mat.kind || 0) + (o.userData.deck ? ':deck' : '')
    if (!chunks.has(key)) chunks.set(key, { parts: [], nv: 0, ni: 0 })
    const b = chunks.get(key)
    b.parts.push(o)
    b.nv += pos.count
    b.ni += g.index?.count ?? pos.count
  })
  const world = new T.Group()
  for (const { parts, nv, ni } of chunks.values()) {
    const geo = new T.BufferGeometry()
    function attribute(key, stride, format = Float32Array) {
      const a = new T.BufferAttribute(new format(nv * stride), stride, format !== Float32Array)
      geo.setAttribute(key, a)
      return a
    }
    const position = attribute('position', 3),
      normal = attribute('normal', 3),
      detail = attribute('detail', 3, Uint16Array)
    const paint = attribute('paint', 4, Uint8Array),
      surface = attribute('surface', 4, Uint8Array)
    const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni)
    const pt = new T.Vector3(),
      local = new T.Vector3(),
      size = new T.Vector3(),
      nmat = new T.Matrix3(),
      color = new T.Color(),
      em = new T.Color()
    let v = 0,
      k = 0
    for (const { geometry: g, material: mat, matrixWorld: matrix } of parts) {
      nmat.getNormalMatrix(matrix)
      const { position: pos, normal: n, uv: tc } = g.attributes
      const kind = mat.kind || 0
      // Normalized part coordinates survive the batch. They let the paint
      // shader wear the exposed lips of each casing individually.
      if (!kind) {
        if (!g.boundingBox) g.computeBoundingBox()
        g.boundingBox.getSize(size)
        size.set(1 / (size.x || 1), 1 / (size.y || 1), 1 / (size.z || 1))
      }
      color.copy(mat.color)
      if (mat.emissive) em.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity)
      else em.copy(color).multiplyScalar(mat.glow || 0)
      const r = Math.sqrt(color.r),
        green = Math.sqrt(color.g),
        b = Math.sqrt(color.b)
      const light = Math.min(1, Math.sqrt(Math.max(em.r, em.g, em.b) / 16))
      // Preserve the hue of the emissive pass on the instrument LEDs.
      if (light > 0) {
        em.multiplyScalar(1 / (16 * light * light))
        color.setRGB(Math.sqrt(em.r), Math.sqrt(em.g), Math.sqrt(em.b))
      } else color.setRGB(r, green, b)
      const indicator =
        mat === m.green || mat === m.signal || /console_led(Red|Gold|Mint)|rack_(red|aqua)/.test(mat.name)
      const pulse = indicator && rand() < 0.53 ? 0.05 + 0.95 * rand() : 0
      const start = v
      for (let j = 0; j < pos.count; j++, v++) {
        pt.fromBufferAttribute(pos, j).applyMatrix4(matrix)
        position.setXYZ(v, pt.x, pt.y, pt.z)
        pt.fromBufferAttribute(n, j).applyNormalMatrix(nmat)
        normal.setXYZ(v, pt.x, pt.y, pt.z)
        if (!kind) {
          local.fromBufferAttribute(pos, j).sub(g.boundingBox.min).multiply(size)
          detail.setXYZ(v, local.x, local.y, local.z)
        } else if (tc) detail.setXY(v, tc.getX(j), tc.getY(j))
        paint.setXYZW(v, color.r, color.g, color.b, light)
        surface.setXYZW(v, mat.metalness, mat.roughness, kind / 255, pulse)
      }
      if (g.index) for (const j of g.index.array) idx[k++] = start + j
      else for (let i = start; i < v; i++) idx[k++] = i
    }
    geo.setIndex(new T.BufferAttribute(idx, 1))
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, shader)
    if (!parts[0].userData.deck) mesh.layers.enable(1)
    world.add(mesh)
  }
  cache.clear()
  // The next deck should have the same details whichever one loaded first.
  state = 71309
  return world
}
