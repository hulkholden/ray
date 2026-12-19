import assert from 'node:assert/strict'
import test from 'node:test'
import { Frustum, Group, Matrix4, Vector3 } from 'three'
import { createDrawList, packGeometry } from '../src/bvh.js'
import { buildTree } from '../src/bvh-worker.js'
import { box, finish, m, plane } from '../src/deepspace/geometry.js'

function unpackNormal(word) {
  const x = ((word << 16) >> 16) / 32767
  const y = (word >> 16) / 32767
  const z = 1 - Math.abs(x) - Math.abs(y)
  const fold = Math.max(0, -z)
  return new Vector3(x + (x < 0 ? fold : -fold), y + (y < 0 ? fold : -fold), z).normalize()
}

test('vertex data keeps world normals, atlas UVs, emission and finish in the shader layout', () => {
  const root = new Group()
  const panel = plane(root, finish(0xff0000, 0.5, 0.25, 4, 3), 1, 2, 3, 2, 3, [0.25, 0.5, 0.1, 0.1])
  panel.rotation.set(0.7, 2.2, -0.3)
  const { vertices } = packGeometry(root)
  assert.equal(vertices.byteLength, 4 * 32)
  const normal = new Vector3(0, 0, 1).applyQuaternion(panel.quaternion)
  assert.ok(unpackNormal(vertices[3]).distanceTo(normal) < 0.0001)
  assert.equal(vertices[4] & 65535, 16384)
  assert.equal(vertices[4] >>> 16, 32768)
  assert.equal(vertices[6], 0x800000ff)
  assert.equal(vertices[7], 0x00034080)
})

test('the camera-only decal tree and main BVH bound disjoint ranges in the shared index buffer', () => {
  const root = new Group()
  for (let i = 0; i < 10; i++) plane(root, m.label, i, 2, 0, 1, 1)
  for (let i = 0; i < 100; i++) {
    box(root, m.steel, (i * 17) % 7, i % 3, i % 11, 0.5, 2, 1).rotation.y = i
  }
  plane(root, finish(0xffffff, 0.2, 0.4, 0, 6), 1, 1, 1, 1, 1)
  const input = packGeometry(root)
  const { vertices, indices, nodes, traceCount, decalRoot } = buildTree(input)
  assert.equal(traceCount, 100 * 36)
  assert.equal(indices.length, traceCount + 11 * 6)
  for (let i = traceCount; i < indices.length; i++) {
    const kind = (vertices[indices[i] * 8 + 7] >>> 16) & 255
    assert.ok(kind === 4 || kind === 6)
  }
  const triangles = (items) => {
    const list = []
    for (let i = 0; i < items.length; i += 3) list.push(items.subarray(i, i + 3).join())
    return list.sort()
  }
  assert.deepEqual(triangles(indices), triangles(input.indices))

  const positions = new Float32Array(vertices.buffer)
  const bounds = new Float32Array(nodes.buffer)
  let cursor = 0
  function check(pair, depth) {
    assert.ok(depth <= 32)
    for (const node of [pair, pair + 1]) {
      const start = cursor
      const base = node * 8
      const descriptor = nodes[base + 3]
      const count = (descriptor >>> 24) - 1
      if (count < 0) {
        assert.ok(descriptor > node)
        check(descriptor, depth + 1)
      } else {
        assert.equal(descriptor & 0xffffff, start)
        cursor += count * 3
      }
      assert.equal(nodes[base + 7], cursor)
      for (let j = start; j < cursor; j++) {
        for (let k = 0; k < 3; k++) {
          const p = positions[indices[j] * 8 + k]
          assert.ok(bounds[base + k] <= p && p <= bounds[base + 4 + k])
        }
      }
    }
  }
  check(0, 1)
  assert.equal(cursor, traceCount)
  assert.ok(decalRoot > 0 && decalRoot < nodes.length / 8)
  check(decalRoot, 1)
  assert.equal(cursor, indices.length)
})

test('frustum culling keeps all visible triangles and merges adjacent draw calls', () => {
  const root = new Group()
  for (let i = 0; i < 750; i++) {
    box(root, m.iron, ((i % 3) - 1) * 10, (i % 10) * 0.1, -1 - (i % 25) * 0.1, 1, 1, 1)
  }
  plane(root, m.label, 0, 0, -1, 1, 1)
  const { vertices, indices, nodes, traceCount } = buildTree(packGeometry(root))
  const draws = createDrawList(nodes, traceCount)
  function ranges(left, right) {
    const projection = new Matrix4().makeOrthographic(left, right, 2, -2, 0.1, 5)
    const calls = []
    draws(new Frustum().setFromProjectionMatrix(projection), (start, n) => calls.push([start, n]))
    return calls
  }
  assert.deepEqual(ranges(-12, 12), [[0, traceCount]])
  assert.deepEqual(ranges(20, 22), [])
  const selected = ranges(-1, 1)
  const coords = new Float32Array(vertices.buffer)
  const visible = new Uint8Array(traceCount)
  let end = -1
  for (const [start, count] of selected) {
    assert.ok(start > end)
    end = start + count
    visible.fill(1, start, end)
  }
  for (let i = 0; i < traceCount; i++) {
    if (Math.abs(coords[indices[i] * 8]) < 1) assert.equal(visible[i], 1)
  }
  assert.ok(visible.includes(0))
})

test('an empty mesh, one triangle and coincident triangles produce valid leaf counts', () => {
  for (const count of [0, 1, 500]) {
    const vertices = new Uint32Array(8)
    const indices = new Uint32Array(count * 3)
    const { nodes, decalRoot } = buildTree({ vertices, indices, traceCount: indices.length })
    assert.equal(decalRoot, 0)
    let total = 0
    for (let i = 3; i < nodes.length; i += 8) total += Math.max(0, (nodes[i] >>> 24) - 1)
    assert.ok(nodes.length >= 16)
    assert.equal(total, count)
  }
})

test('a single decal can be traced without adding geometry to the shadow pass', () => {
  const root = new Group()
  plane(root, m.label, 0, 0, -1, 1, 1)
  const { nodes, traceCount, decalRoot } = buildTree(packGeometry(root))
  assert.equal(traceCount, 0)
  assert.equal(decalRoot, 2)
  assert.equal(nodes[(decalRoot + 1) * 8 + 7], 6)
  createDrawList(nodes, traceCount)(new Frustum(), () => assert.fail('unexpected shadow geometry'))
})
