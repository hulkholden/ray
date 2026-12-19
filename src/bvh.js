import { Box3 } from 'three'
import { batch } from './deepspace/geometry.js'

// Fold a unit octahedron onto a square. This leaves two full 16-bit channels
// for smooth normals, including shallow grazing angles on the polished deck.
function encodeNormal(x, y, z) {
  const scale = 32767 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1)
  let u = x * scale
  let v = y * scale
  if (z < 0) {
    u = (32767 - Math.abs(y * scale)) * (x < 0 ? -1 : 1)
    v = (32767 - Math.abs(x * scale)) * (y < 0 ? -1 : 1)
  }
  return (Math.round(u) & 65535) | (Math.round(v) << 16)
}

export function packGeometry(root) {
  const { children } = batch(root, null)
  let nv = 0
  let ni = 0
  for (const { geometry } of children) {
    nv += geometry.attributes.position.count
    ni += geometry.index.count
  }
  const vertices = new Uint32Array(nv * 8)
  const coords = new Float32Array(vertices.buffer)
  const indices = new Uint32Array(ni)
  let firstVertex = 0
  let traceCount = 0
  for (const { geometry } of children) {
    const { position, normal, detail, paint, surface } = geometry.attributes
    const color = new Uint32Array(paint.array.buffer)
    const finish = new Uint32Array(surface.array.buffer)
    const p = position.array
    const n = normal.array
    const d = detail.array
    for (let i = 0; i < position.count; i++) {
      const dst = (firstVertex + i) * 8
      const src = i * 3
      coords[dst] = p[src]
      coords[dst + 1] = p[src + 1]
      coords[dst + 2] = p[src + 2]
      vertices[dst + 3] = encodeNormal(n[src], n[src + 1], n[src + 2])
      vertices[dst + 4] = d[src] | (d[src + 1] << 16)
      vertices[dst + 5] = d[src + 2]
      vertices[dst + 6] = color[i]
      vertices[dst + 7] = finish[i]
    }
    // Each batch contains one material kind. Draw alpha-tested lettering
    // last and give it a camera-only BVH so clear film casts no shadow.
    const kind = surface.array[2]
    const decal = kind === 4 || kind === 6
    const src = geometry.index.array
    if (decal) ni -= src.length
    const start = decal ? ni : traceCount
    for (let i = 0; i < src.length; i++) indices[start + i] = firstVertex + src[i]
    if (!decal) traceCount += src.length
    firstVertex += position.count
  }
  return { vertices, indices, traceCount }
}

export async function buildGeometry(root) {
  const data = packGeometry(root)
  const worker = new Worker(new URL('./bvh-worker.js', import.meta.url), { type: 'module' })
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data)
      worker.onerror = (event) => reject(new Error(event.message))
      worker.postMessage(data, [data.vertices.buffer, data.indices.buffer])
    })
  } finally {
    worker.terminate()
  }
}

// Stop near the top of the BVH. Clusters of up to 2048 triangles keep the
// CPU frustum test cheap while skipping whole bays and banks of equipment.
function collectChunks(nodes) {
  const bounds = new Float32Array(nodes.buffer, nodes.byteOffset, nodes.length)
  const chunks = []
  let start = 0
  function collect(pair) {
    for (let n = pair; n <= pair + 1; n++) {
      const base = n * 8
      const child = nodes[base + 3]
      const end = nodes[base + 7]
      if (end === start) continue
      if (end - start > 2048 * 3 && child >>> 24 === 0) {
        collect(child)
      } else {
        const box = new Box3()
        box.min.fromArray(bounds, base)
        box.max.fromArray(bounds, base + 4)
        chunks.push({ box, start })
        start = end
      }
    }
  }
  collect(0)
  return chunks
}

export function createDrawList(nodes, traceCount) {
  // Keep just the coarse boxes alive once the full tree is on the GPU.
  const chunks = collectChunks(nodes)
  return (frustum, draw) => {
    let first = -1
    for (const chunk of chunks) {
      if (frustum.intersectsBox(chunk.box)) {
        if (first < 0) first = chunk.start
      } else if (first >= 0) {
        draw(first, chunk.start - first)
        first = -1
      }
    }
    if (first >= 0) draw(first, traceCount - first)
  }
}
