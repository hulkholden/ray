import { Box3, Frustum, Matrix4, PerspectiveCamera, Vector3, WebGPUCoordinateSystem } from 'three'

// Store the light indices for a grid of 1 m cells in one packed table.
// The first 601 entries are offsets to each list and the end of the last.
// Also record per-cell fillStart offsets since shadow casters precede fill lights.
function cluster(lamps, frusta) {
  const bounds = new Box3()
  const expanded = new Box3()
  const positions = lamps.map(({ pos }) => new Vector3(...pos))
  const table = new Array(601)
  const splitTable = new Array(1201)
  const shadowCount = frusta.length
  for (let i = 0; i < 600; i++) {
    table[i] = table.length
    splitTable[i * 2] = splitTable.length
    bounds.min.set((i % 6) - 3, (Math.floor(i / 6) % 5) - 1, Math.floor(i / 30) - 11)
    bounds.max.copy(bounds.min).addScalar(1)
    expanded.min.copy(bounds.min).addScalar(-0.08)
    expanded.max.copy(bounds.max).addScalar(0.08)
    for (let j = 0; j < shadowCount; j++) {
      if (bounds.distanceToPoint(positions[j]) < lamps[j].range && frusta[j].intersectsBox(expanded)) {
        table.push(j)
        splitTable.push(j)
      }
    }
    splitTable[i * 2 + 1] = splitTable.length
    for (let j = shadowCount; j < lamps.length; j++) {
      if (bounds.distanceToPoint(positions[j]) < lamps[j].range) {
        table.push(j)
        splitTable.push(j)
      }
    }
  }
  table[600] = table.length
  splitTable[1200] = splitTable.length
  return { cells: new Uint32Array(table), cellTable: new Uint32Array(splitTable) }
}

export function prepareLights({ lamps, trenchLights = [] }) {
  // Beams first, then the remaining shadow casters, then omnidirectional fill.
  const rank = (lamp) => (lamp.aim ? (lamp.scatter ? 2 : 1) : 0)
  lamps.sort((a, b) => rank(b) - rank(a))
  const beams = lamps.filter((l) => rank(l) === 2).length
  const frusta = []
  const lights = new Float32Array(28 * lamps.length)
  const lampCore = new Float32Array(Math.max(8, 8 * lamps.length))
  const shadowCount = lamps.filter((l) => l.aim).length
  const lampProj = new Float32Array(Math.max(20, 20 * shadowCount))
  lamps.forEach(({ pos, rgb, range, radius, aim, fov, scatter }, i) => {
    const at = i * 28
    const coreAt = i * 8
    const signedRadius = aim ? radius : -radius
    lights.set([...pos, range * range, ...rgb, signedRadius], at)
    lampCore.set([...pos, 1 / (range * range), ...rgb, signedRadius], coreAt)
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
    const projAt = i * 20
    pv.toArray(lampProj, projAt)
    lampProj[projAt + 16] = scatter
  })

  const strips = new Float32Array(Math.max(8, trenchLights.length * 24))
  trenchLights.forEach((list, bay) => {
    list.forEach(({ x, y, z, half, color, power, r }, i) => {
      strips.set([x, y, z, half, ...color.clone().multiplyScalar(power).toArray(), r], bay * 24 + 8 * i)
    })
  })
  const { cells, cellTable } = cluster(lamps, frusta)
  return { beams, lights, lampCore, lampProj, strips, cells, cellTable, frusta }
}
