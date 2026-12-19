// Each triangle record stores its two bounds and the original index offset.
// Partition these small records in place, then reorder the index buffer once.
const STRIDE = 7
const BINS = 12
const LEAF_SIZE = 5
const MAX_DEPTH = 32
const MAX_LEAF = 254

function triangleBounds(positions, indices, count) {
  const refs = new Float32Array((count / 3) * STRIDE)
  for (let i = 0, j = 0; i < count; i += 3, j += STRIDE) {
    const a = indices[i] * 8
    const b = indices[i + 1] * 8
    const c = indices[i + 2] * 8
    for (let k = 0; k < 3; k++) {
      const x = positions[a + k]
      const y = positions[b + k]
      const z = positions[c + k]
      refs[j + k] = Math.min(x, y, z)
      refs[j + k + 3] = Math.max(x, y, z)
    }
    refs[j + 6] = i
  }
  return refs
}

// Bins and their prefix/suffix unions use the same layout as a triangle
// record, with a population count replacing the index offset.
function clear(boxes) {
  for (let j = 0; j < boxes.length; j += STRIDE) {
    boxes[j] = boxes[j + 1] = boxes[j + 2] = Infinity
    boxes[j + 3] = boxes[j + 4] = boxes[j + 5] = -Infinity
    boxes[j + 6] = 0
  }
}

function include(dst, i, src, j) {
  dst[i] = Math.min(dst[i], src[j])
  dst[i + 1] = Math.min(dst[i + 1], src[j + 1])
  dst[i + 2] = Math.min(dst[i + 2], src[j + 2])
  dst[i + 3] = Math.max(dst[i + 3], src[j + 3])
  dst[i + 4] = Math.max(dst[i + 4], src[j + 4])
  dst[i + 5] = Math.max(dst[i + 5], src[j + 5])
}

function cost(box) {
  const x = box[3] - box[0]
  const y = box[4] - box[1]
  const z = box[5] - box[2]
  return (x * y + y * z + x * z) * box[6]
}

export function buildTree({ vertices, indices, traceCount }) {
  // High byte 0 denotes a child pair, 1..255 denote 0..254 triangles.
  // The low 24 bits address the first node or the first vertex index.
  if (indices.length >= 2 ** 24) throw new Error('Too many triangle indices for the BVH')
  const refs = triangleBounds(new Float32Array(vertices.buffer), indices, indices.length)
  const bounds = new Float32Array(8 * (2 + (indices.length / 3) * 2))
  const words = new Uint32Array(bounds.buffer)
  const bins = new Float32Array(STRIDE * BINS)
  const costs = new Float64Array(BINS)
  const box = new Float32Array(STRIDE)
  let nodeCount = 0

  // Evaluate candidate splits along the longest centroid axis using the
  // surface-area heuristic. Centroids here are twice the box midpoint.
  function partition(start, end, axis, lower, span) {
    clear(bins)
    const scale = (BINS - 1e-6) / span
    for (let j = start; j < end; j += STRIDE) {
      const center = refs[j + axis] + refs[j + axis + 3]
      const i = Math.floor((center - lower) * scale) * STRIDE
      include(bins, i, refs, j)
      bins[i + 6]++
    }
    clear(box)
    for (let i = 0; i < BINS - 1; i++) {
      include(box, 0, bins, i * STRIDE)
      box[6] += bins[i * STRIDE + 6]
      costs[i] = cost(box)
    }
    clear(box)
    let bestCost = Infinity
    let cut = 0
    for (let i = BINS - 1; i > 0; i--) {
      include(box, 0, bins, i * STRIDE)
      box[6] += bins[i * STRIDE + 6]
      const candidate = costs[i - 1] + cost(box)
      if (candidate < bestCost) {
        bestCost = candidate
        cut = lower + i / scale
      }
    }
    let j = start
    while (j < end) {
      if (refs[j + axis] + refs[j + axis + 3] < cut) {
        j += STRIDE
      } else {
        end -= STRIDE
        for (let k = 0; k < STRIDE; k++) {
          const tmp = refs[j + k]
          refs[j + k] = refs[end + k]
          refs[end + k] = tmp
        }
      }
    }
    return j
  }

  function build(node, start, end, depth) {
    const size = (end - start) / STRIDE
    const base = node * 8
    if (size === 0 && node >= 0) {
      words[base + 3] = (1 << 24) | ((start / STRIDE) * 3)
      words[base + 7] = (start / STRIDE) * 3
      return
    }
    clear(box)
    let x0 = Infinity,
      y0 = Infinity,
      z0 = Infinity
    let x1 = -Infinity,
      y1 = -Infinity,
      z1 = -Infinity
    for (let j = start; j < end; j += STRIDE) {
      include(box, 0, refs, j)
      const x = refs[j] + refs[j + 3]
      const y = refs[j + 1] + refs[j + 4]
      const z = refs[j + 2] + refs[j + 5]
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      z0 = Math.min(z0, z)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
      z1 = Math.max(z1, z)
    }
    if (node >= 0) {
      // Use the padding word after hi.xyz for CPU frustum culling. Every
      // subtree is a contiguous draw range ending at this exclusive offset.
      words[base + 7] = (end / STRIDE) * 3
      // Pad by ten micrometres to avoid dropping hits on coplanar faces.
      for (let axis = 0; axis < 3; axis++) {
        bounds[base + axis] = box[axis] - 1e-5
        bounds[base + axis + 4] = box[axis + 3] + 1e-5
      }
      if (size <= LEAF_SIZE || depth === MAX_DEPTH) {
        words[base + 3] = ((size + 1) << 24) | ((start / STRIDE) * 3)
        return
      }
      words[base + 3] = nodeCount
    }
    const dx = x1 - x0,
      dy = y1 - y0,
      dz = z1 - z0
    const span = Math.max(dx, dy, dz)
    const axis = span === dx ? 0 : span === dy ? 1 : 2
    const lower = axis === 0 ? x0 : axis === 1 ? y0 : z0
    let mid = span > 0 ? partition(start, end, axis, lower, span) : start
    // A median fallback also handles coincident centres and guarantees
    // the GPU traversal stack and leaf count fit for pathological inputs.
    const capacity = MAX_LEAF * 2 ** (MAX_DEPTH - depth - 1)
    if (mid === start || mid === end || Math.max(mid - start, end - mid) > STRIDE * capacity) {
      mid = start + Math.floor(size / 2) * STRIDE
    }
    const pair = nodeCount
    nodeCount += 2
    build(pair, start, mid, depth + 1)
    build(pair + 1, mid, end, depth + 1)
  }

  // The implicit root points at pair zero, even for a single triangle.
  // Camera rays also visit a small tree over the alpha-tested label films.
  // Both roots share one allocation, with absolute child and index offsets.
  const split = (traceCount / 3) * STRIDE
  build(-1, 0, split, 0)
  const decalRoot = split < refs.length ? nodeCount : 0
  if (decalRoot) build(-1, split, refs.length, 0)
  const sorted = new Uint32Array(indices.length)
  for (let j = 0, i = 0; j < refs.length; j += STRIDE, i += 3) {
    const src = refs[j + 6]
    sorted[i] = indices[src]
    sorted[i + 1] = indices[src + 1]
    sorted[i + 2] = indices[src + 2]
  }
  return { vertices, indices: sorted, nodes: words.slice(0, nodeCount * 8), traceCount, decalRoot }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const tree = buildTree(data)
    self.postMessage(tree, [tree.vertices.buffer, tree.indices.buffer, tree.nodes.buffer])
  }
}
