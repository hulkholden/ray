import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Vector3 } from 'three'
import { prepareLights } from '../src/lighting.js'

test('beam, depth layer and fill indices agree with the shader clusters', () => {
  const point = { pos: [0, 2, 0], rgb: [0.4, 0.1, 0.02], radius: 0.12, range: 2.5, fov: 90 }
  const spot = { ...point, aim: [0, 0, 0] }
  const { beams, lights, lampCore, lampProj, frusta, cells, cellTable, strips } = prepareLights({
    lamps: [point, spot, { ...spot, scatter: 0.005 }],
    trenchLights: [[{ x: 0.1, y: 0, z: 0, half: 0.4, color: new Color(0xff0000), power: 3, r: 0.04 }]],
  })
  assert.equal(beams, 1)
  assert.equal(frusta.length, 2)
  assert.ok(frusta[0].containsPoint(new Vector3(0, 0, 0)))
  assert.equal(lights.length, 28 * 3)
  assert.ok(lights[24] > 0 && lights[7] > 0 && lights[2 * 28 + 7] < 0)
  assert.equal(lampCore.length, 8 * 3)
  assert.ok(Math.abs(lampCore[3] - 1 / (2.5 * 2.5)) < 1e-6)
  assert.equal(lampProj.length, 20 * 2)
  assert.ok(lampProj[16] > 0)
  const index = 3 + 6 * 3 + 30 * 11
  assert.deepEqual([...cells.slice(cells[index], cells[index + 1])], [0, 1, 2])
  // cellTable splits shadow casters [start, mid) from fill lights [mid, end)
  assert.deepEqual([...cellTable.slice(cellTable[index * 2], cellTable[index * 2 + 1])], [0, 1])
  assert.deepEqual([...cellTable.slice(cellTable[index * 2 + 1], cellTable[index * 2 + 2])], [2])
  // A cell behind the downward-aimed spotlight (y in [3,4]) keeps only the omnidirectional fill
  const above = 3 + 6 * 4 + 30 * 11
  assert.deepEqual([...cellTable.slice(cellTable[above * 2], cellTable[above * 2 + 1])], [])
  assert.deepEqual([...cellTable.slice(cellTable[above * 2 + 1], cellTable[above * 2 + 2])], [2])
  assert.equal(cells[0], cells[1])
  assert.equal(cells[600], cells.length)
  assert.equal(cellTable[1200], cellTable.length)
  assert.equal(strips[4], 3)
  assert.equal(strips[11], 0)
})
