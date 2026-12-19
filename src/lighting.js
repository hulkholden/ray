import { Box3, Frustum, Matrix4, PerspectiveCamera, Vector3, WebGPUCoordinateSystem } from 'three'

// Store the light indices for a grid of 1 m cells in one packed table.
// The first 601 entries are offsets to each list and the end of the last.
function cluster(lamps) {
  const bounds = new Box3()
  const positions = lamps.map(({ pos }) => new Vector3(...pos))
  const table = new Array(601)
  for (let i = 0; i < 600; i++) {
    table[i] = table.length
    bounds.min.set((i % 6) - 3, (Math.floor(i / 6) % 5) - 1, Math.floor(i / 30) - 11)
    bounds.max.copy(bounds.min).addScalar(1)
    lamps.forEach(({ range }, j) => {
      if (bounds.distanceToPoint(positions[j]) < range) table.push(j)
    })
  }
  table[600] = table.length
  return new Uint32Array(table)
}

export function prepareLights({ lamps, trenchLights = [] }) {
  // Beams first, then the remaining shadow casters, then omnidirectional fill.
  const rank = (lamp) => (lamp.aim ? (lamp.scatter ? 2 : 1) : 0)
  lamps.sort((a, b) => rank(b) - rank(a))
  const beams = lamps.filter((l) => rank(l) === 2).length
  const frusta = []
  const lights = new Float32Array(28 * lamps.length)
  lamps.forEach(({ pos, rgb, range, radius, aim, fov, scatter }, i) => {
    const at = i * 28
    lights.set([...pos, range * range, ...rgb, aim ? radius : -radius], at)
    if (!aim) return
    const camera = new PerspectiveCamera(fov, 1, 0.05, range)
    camera.coordinateSystem = WebGPUCoordinateSystem
    camera.updateProjectionMatrix()
    camera.position.set(...pos)
    camera.lookAt(...aim)
    camera.updateMatrixWorld()
    const pv = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frusta.push(new Frustum().setFromProjectionMatrix(pv, WebGPUCoordinateSystem))
    pv.toArray(lights, at + 8)
    lights[at + 24] = scatter
  })

  const strips = new Float32Array(Math.max(8, trenchLights.length * 24))
  trenchLights.forEach((list, bay) => {
    list.forEach(({ x, y, z, half, color, power, r }, i) => {
      strips.set([x, y, z, half, ...color.clone().multiplyScalar(power).toArray(), r], bay * 24 + 8 * i)
    })
  })
  return { beams, lights, strips, cells: cluster(lamps), frusta }
}
