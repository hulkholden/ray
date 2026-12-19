// Build a 3-axis binned-SAH BVH2 using sequential in-place triangle records for
// L1-cache-friendly construction. Child AABBs and centroid bounds are computed
// during partitioning so each node avoids an extra full scan.
const STRIDE = 7
const BINS = 12
const LEAF_SIZE = 2
const SAH_MAX_LEAF = 6
const MULTI_AXIS_THRESHOLD = 96
const MAX_DEPTH = 28
const MAX_LEAF = 254
const SPLIT_THRESHOLD = 0.75
const MAX_SPLIT_DEPTH = 4

function clipPoly(pts, count, axis, plane, keepAbove, out) {
  let outCount = 0
  if (count === 0) return 0
  let px = pts[(count - 1) * 3]
  let py = pts[(count - 1) * 3 + 1]
  let pz = pts[(count - 1) * 3 + 2]
  let pv = axis === 0 ? px : axis === 1 ? py : pz
  let pIn = keepAbove ? pv >= plane : pv <= plane
  for (let i = 0; i < count; i++) {
    const qx = pts[i * 3]
    const qy = pts[i * 3 + 1]
    const qz = pts[i * 3 + 2]
    const qv = axis === 0 ? qx : axis === 1 ? qy : qz
    const qIn = keepAbove ? qv >= plane : qv <= plane
    if (pIn !== qIn) {
      const denom = qv - pv
      const t = denom !== 0 ? (plane - pv) / denom : 0.5
      const o = outCount * 3
      out[o] = px + (qx - px) * t
      out[o + 1] = py + (qy - py) * t
      out[o + 2] = pz + (qz - pz) * t
      outCount++
    }
    if (qIn) {
      const o = outCount * 3
      out[o] = qx
      out[o + 1] = qy
      out[o + 2] = qz
      outCount++
    }
    px = qx; py = qy; pz = qz; pv = qv; pIn = qIn
  }
  return outCount
}

function quantizeNodes(words, nodeCount) {
  const bounds = new Float32Array(words.buffer, words.byteOffset, nodeCount * 8)
  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
  for (let i = 0; i < nodeCount; i++) {
    const b = i * 8
    if (words[b + 3] >>> 24 === 1) continue
    if (bounds[b] < minX) minX = bounds[b]
    if (bounds[b + 1] < minY) minY = bounds[b + 1]
    if (bounds[b + 2] < minZ) minZ = bounds[b + 2]
    if (bounds[b + 4] > maxX) maxX = bounds[b + 4]
    if (bounds[b + 5] > maxY) maxY = bounds[b + 5]
    if (bounds[b + 6] > maxZ) maxZ = bounds[b + 6]
  }
  if (!isFinite(minX)) {
    minX = minY = minZ = 0
    maxX = maxY = maxZ = 1
  }
  const ox = Math.fround(minX - 1e-4)
  const oy = Math.fround(minY - 1e-4)
  const oz = Math.fround(minZ - 1e-4)
  const sx = Math.fround(Math.max(maxX + 1e-4 - ox, 1e-3))
  const sy = Math.fround(Math.max(maxY + 1e-4 - oy, 1e-3))
  const sz = Math.fround(Math.max(maxZ + 1e-4 - oz, 1e-3))
  const scaleX = 65535 / sx
  const scaleY = 65535 / sy
  const scaleZ = 65535 / sz

  // +/- 1 ULP margin (~0.09–0.3 mm) guarantees conservative IEEE-754 enclosure
  // without iterative Math.fround loops.
  const qNodes = new Uint32Array(nodeCount * 4)
  for (let i = 0; i < nodeCount; i++) {
    const b = i * 8
    const d = i * 4
    const child = words[b + 3]
    if (child >>> 24 === 1) {
      qNodes[d] = 0
      qNodes[d + 1] = 0
      qNodes[d + 2] = 0
      qNodes[d + 3] = child
      continue
    }
    let lx = Math.floor((bounds[b] - ox) * scaleX) - 1
    let ly = Math.floor((bounds[b + 1] - oy) * scaleY) - 1
    let lz = Math.floor((bounds[b + 2] - oz) * scaleZ) - 1
    let hx = Math.ceil((bounds[b + 4] - ox) * scaleX) + 1
    let hy = Math.ceil((bounds[b + 5] - oy) * scaleY) + 1
    let hz = Math.ceil((bounds[b + 6] - oz) * scaleZ) + 1
    if (lx < 0) lx = 0
    else if (lx > 65535) lx = 65535
    if (ly < 0) ly = 0
    else if (ly > 65535) ly = 65535
    if (lz < 0) lz = 0
    else if (lz > 65535) lz = 65535
    if (hx < 0) hx = 0
    else if (hx > 65535) hx = 65535
    if (hy < 0) hy = 0
    else if (hy > 65535) hy = 65535
    if (hz < 0) hz = 0
    else if (hz > 65535) hz = 65535
    qNodes[d] = (lx | (ly << 16)) >>> 0
    qNodes[d + 1] = (lz | (hx << 16)) >>> 0
    qNodes[d + 2] = (hy | (hz << 16)) >>> 0
    qNodes[d + 3] = child
  }
  return { qNodes, bvhMin: [ox, oy, oz], bvhSpan: [sx, sy, sz] }
}

function buildBvh2InPlace(refs, traceRefs, totalRefs, leafSize, directTriIndex, fastSingleAxis) {
  const maxNodes = leafSize >= 64 ? Math.max(16, (totalRefs >>> 4) + 64) : 4 + totalRefs * 2
  const bounds = new Float32Array(8 * maxNodes)
  const words = new Uint32Array(bounds.buffer)
  const binCount = new Int32Array(3 * BINS)
  const binMinX = new Float32Array(3 * BINS)
  const binMinY = new Float32Array(3 * BINS)
  const binMinZ = new Float32Array(3 * BINS)
  const binMaxX = new Float32Array(3 * BINS)
  const binMaxY = new Float32Array(3 * BINS)
  const binMaxZ = new Float32Array(3 * BINS)
  const leftCosts = new Float64Array(BINS)
  const indexMul = directTriIndex ? 1 : 3
  const sahMaxLeaf = Math.max(leafSize, SAH_MAX_LEAF)
  let nodeCount = 0

  function scanBounds(startIdx, endIdx, out) {
    let bx0 = Infinity, by0 = Infinity, bz0 = Infinity
    let bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity
    let cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity
    const start = startIdx * STRIDE
    const end = endIdx * STRIDE
    for (let o = start; o < end; o += STRIDE) {
      const x0 = refs[o], y0 = refs[o + 1], z0 = refs[o + 2]
      const x1 = refs[o + 3], y1 = refs[o + 4], z1 = refs[o + 5]
      if (x0 < bx0) bx0 = x0
      if (y0 < by0) by0 = y0
      if (z0 < bz0) bz0 = z0
      if (x1 > bx1) bx1 = x1
      if (y1 > by1) by1 = y1
      if (z1 > bz1) bz1 = z1
      const cx = x0 + x1, cy = y0 + y1, cz = z0 + z1
      if (cx < cx0) cx0 = cx
      if (cy < cy0) cy0 = cy
      if (cz < cz0) cz0 = cz
      if (cx > cx1) cx1 = cx
      if (cy > cy1) cy1 = cy
      if (cz > cz1) cz1 = cz
    }
    out[0] = bx0; out[1] = by0; out[2] = bz0
    out[3] = bx1; out[4] = by1; out[5] = bz1
    out[6] = cx0; out[7] = cy0; out[8] = cz0
    out[9] = cx1; out[10] = cy1; out[11] = cz1
  }

  function build(node, startIdx, endIdx, depth, bx0, by0, bz0, bx1, by1, bz1, cx0, cy0, cz0, cx1, cy1, cz1) {
    const size = endIdx - startIdx
    const base = node * 8
    if (size === 0 && node >= 0) {
      words[base + 3] = (1 << 24) | (startIdx * indexMul)
      words[base + 7] = startIdx * indexMul
      return
    }

    if (node >= 0) {
      words[base + 7] = endIdx * indexMul
      bounds[base] = bx0 - 1e-5
      bounds[base + 1] = by0 - 1e-5
      bounds[base + 2] = bz0 - 1e-5
      bounds[base + 4] = bx1 + 1e-5
      bounds[base + 5] = by1 + 1e-5
      bounds[base + 6] = bz1 + 1e-5
      if (size <= leafSize || depth === MAX_DEPTH) {
        words[base + 3] = ((Math.min(size, MAX_LEAF) + 1) << 24) | (startIdx * indexMul)
        return
      }
    }

    const start = startIdx * STRIDE
    const end = endIdx * STRIDE
    const dx = cx1 - cx0
    const dy = cy1 - cy0
    const dz = cz1 - cz0

    let bestCost = Infinity
    let bestAxis = -1
    let bestCut = 0

    if (size <= 4 && node >= 0) {
      const span = dx >= dy ? (dx >= dz ? dx : dz) : (dy >= dz ? dy : dz)
      if (span > 0) {
        bestAxis = span === dx ? 0 : span === dy ? 1 : 2
        bestCut = (bestAxis === 0 ? cx0 + cx1 : bestAxis === 1 ? cy0 + cy1 : cz0 + cz1) * 0.5
      }
    } else if (dx > 0 || dy > 0 || dz > 0) {
      if (!fastSingleAxis && size > MULTI_AXIS_THRESHOLD) {
        const nBins = size > 512 ? BINS : 8
        const maxSpan = dx >= dy ? (dx >= dz ? dx : dz) : (dy >= dz ? dy : dz)
        const minSpan = maxSpan * 0.05
        const sx = dx > minSpan ? (nBins - 1e-6) / dx : 0
        const sy = dy > minSpan ? (nBins - 1e-6) / dy : 0
        const sz = dz > minSpan ? (nBins - 1e-6) / dz : 0
        for (let i = 0; i < nBins; i++) {
          binCount[i] = 0
          binCount[BINS + i] = 0
          binCount[2 * BINS + i] = 0
        }

        for (let o = start; o < end; o += STRIDE) {
          const x0 = refs[o], y0 = refs[o + 1], z0 = refs[o + 2]
          const x1 = refs[o + 3], y1 = refs[o + 4], z1 = refs[o + 5]
          if (sx > 0) {
            let i = ((x0 + x1 - cx0) * sx) | 0
            if (i >= nBins) i = nBins - 1
            if (binCount[i]++ === 0) {
              binMinX[i] = x0; binMinY[i] = y0; binMinZ[i] = z0
              binMaxX[i] = x1; binMaxY[i] = y1; binMaxZ[i] = z1
            } else {
              if (x0 < binMinX[i]) binMinX[i] = x0
              if (y0 < binMinY[i]) binMinY[i] = y0
              if (z0 < binMinZ[i]) binMinZ[i] = z0
              if (x1 > binMaxX[i]) binMaxX[i] = x1
              if (y1 > binMaxY[i]) binMaxY[i] = y1
              if (z1 > binMaxZ[i]) binMaxZ[i] = z1
            }
          }
          if (sy > 0) {
            let bi = ((y0 + y1 - cy0) * sy) | 0
            if (bi >= nBins) bi = nBins - 1
            const i = BINS + bi
            if (binCount[i]++ === 0) {
              binMinX[i] = x0; binMinY[i] = y0; binMinZ[i] = z0
              binMaxX[i] = x1; binMaxY[i] = y1; binMaxZ[i] = z1
            } else {
              if (x0 < binMinX[i]) binMinX[i] = x0
              if (y0 < binMinY[i]) binMinY[i] = y0
              if (z0 < binMinZ[i]) binMinZ[i] = z0
              if (x1 > binMaxX[i]) binMaxX[i] = x1
              if (y1 > binMaxY[i]) binMaxY[i] = y1
              if (z1 > binMaxZ[i]) binMaxZ[i] = z1
            }
          }
          if (sz > 0) {
            let bi = ((z0 + z1 - cz0) * sz) | 0
            if (bi >= nBins) bi = nBins - 1
            const i = 2 * BINS + bi
            if (binCount[i]++ === 0) {
              binMinX[i] = x0; binMinY[i] = y0; binMinZ[i] = z0
              binMaxX[i] = x1; binMaxY[i] = y1; binMaxZ[i] = z1
            } else {
              if (x0 < binMinX[i]) binMinX[i] = x0
              if (y0 < binMinY[i]) binMinY[i] = y0
              if (z0 < binMinZ[i]) binMinZ[i] = z0
              if (x1 > binMaxX[i]) binMaxX[i] = x1
              if (y1 > binMaxY[i]) binMaxY[i] = y1
              if (z1 > binMaxZ[i]) binMaxZ[i] = z1
            }
          }
        }

        for (let axis = 0; axis < 3; axis++) {
          const scale = axis === 0 ? sx : axis === 1 ? sy : sz
          if (scale === 0) continue
          const lower = axis === 0 ? cx0 : axis === 1 ? cy0 : cz0
          const off = axis * BINS

          let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity
          let lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity
          let lCount = 0
          for (let i = 0; i < nBins - 1; i++) {
            const idx = off + i
            const c = binCount[idx]
            if (c > 0) {
              lCount += c
              if (binMinX[idx] < lx0) lx0 = binMinX[idx]
              if (binMinY[idx] < ly0) ly0 = binMinY[idx]
              if (binMinZ[idx] < lz0) lz0 = binMinZ[idx]
              if (binMaxX[idx] > lx1) lx1 = binMaxX[idx]
              if (binMaxY[idx] > ly1) ly1 = binMaxY[idx]
              if (binMaxZ[idx] > lz1) lz1 = binMaxZ[idx]
            }
            if (lCount > 0) {
              const ex = lx1 - lx0, ey = ly1 - ly0, ez = lz1 - lz0
              leftCosts[i] = (ex * ey + ey * ez + ex * ez) * lCount
            } else {
              leftCosts[i] = 0
            }
          }

          let rx0 = Infinity, ry0 = Infinity, rz0 = Infinity
          let rx1 = -Infinity, ry1 = -Infinity, rz1 = -Infinity
          let rCount = 0
          for (let i = nBins - 1; i > 0; i--) {
            const idx = off + i
            const c = binCount[idx]
            if (c > 0) {
              rCount += c
              if (binMinX[idx] < rx0) rx0 = binMinX[idx]
              if (binMinY[idx] < ry0) ry0 = binMinY[idx]
              if (binMinZ[idx] < rz0) rz0 = binMinZ[idx]
              if (binMaxX[idx] > rx1) rx1 = binMaxX[idx]
              if (binMaxY[idx] > ry1) ry1 = binMaxY[idx]
              if (binMaxZ[idx] > rz1) rz1 = binMaxZ[idx]
            }
            if (rCount > 0 && rCount < size) {
              const ex = rx1 - rx0, ey = ry1 - ry0, ez = rz1 - rz0
              const candidate = leftCosts[i - 1] + (ex * ey + ey * ez + ex * ez) * rCount
              if (candidate < bestCost) {
                bestCost = candidate
                bestAxis = axis
                bestCut = lower + i / scale
              }
            }
          }
        }
      } else {
        const nBins = 8
        const span = dx >= dy ? (dx >= dz ? dx : dz) : (dy >= dz ? dy : dz)
        const axis = span === dx ? 0 : span === dy ? 1 : 2
        const lower = axis === 0 ? cx0 : axis === 1 ? cy0 : cz0
        const scale = (nBins - 1e-6) / span
        for (let i = 0; i < nBins; i++) binCount[i] = 0

        for (let o = start; o < end; o += STRIDE) {
          const x0 = refs[o], y0 = refs[o + 1], z0 = refs[o + 2]
          const x1 = refs[o + 3], y1 = refs[o + 4], z1 = refs[o + 5]
          const c = axis === 0 ? x0 + x1 : axis === 1 ? y0 + y1 : z0 + z1
          let i = ((c - lower) * scale) | 0
          if (i >= nBins) i = nBins - 1
          if (binCount[i]++ === 0) {
            binMinX[i] = x0; binMinY[i] = y0; binMinZ[i] = z0
            binMaxX[i] = x1; binMaxY[i] = y1; binMaxZ[i] = z1
          } else {
            if (x0 < binMinX[i]) binMinX[i] = x0
            if (y0 < binMinY[i]) binMinY[i] = y0
            if (z0 < binMinZ[i]) binMinZ[i] = z0
            if (x1 > binMaxX[i]) binMaxX[i] = x1
            if (y1 > binMaxY[i]) binMaxY[i] = y1
            if (z1 > binMaxZ[i]) binMaxZ[i] = z1
          }
        }

        let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity
        let lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity
        let lCount = 0
        for (let i = 0; i < nBins - 1; i++) {
          const c = binCount[i]
          if (c > 0) {
            lCount += c
            if (binMinX[i] < lx0) lx0 = binMinX[i]
            if (binMinY[i] < ly0) ly0 = binMinY[i]
            if (binMinZ[i] < lz0) lz0 = binMinZ[i]
            if (binMaxX[i] > lx1) lx1 = binMaxX[i]
            if (binMaxY[i] > ly1) ly1 = binMaxY[i]
            if (binMaxZ[i] > lz1) lz1 = binMaxZ[i]
          }
          if (lCount > 0) {
            const ex = lx1 - lx0, ey = ly1 - ly0, ez = lz1 - lz0
            leftCosts[i] = (ex * ey + ey * ez + ex * ez) * lCount
          } else {
            leftCosts[i] = 0
          }
        }

        let rx0 = Infinity, ry0 = Infinity, rz0 = Infinity
        let rx1 = -Infinity, ry1 = -Infinity, rz1 = -Infinity
        let rCount = 0
        for (let i = nBins - 1; i > 0; i--) {
          const c = binCount[i]
          if (c > 0) {
            rCount += c
            if (binMinX[i] < rx0) rx0 = binMinX[i]
            if (binMinY[i] < ry0) ry0 = binMinY[i]
            if (binMinZ[i] < rz0) rz0 = binMinZ[i]
            if (binMaxX[i] > rx1) rx1 = binMaxX[i]
            if (binMaxY[i] > ry1) ry1 = binMaxY[i]
            if (binMaxZ[i] > rz1) rz1 = binMaxZ[i]
          }
          if (rCount > 0 && rCount < size) {
            const ex = rx1 - rx0, ey = ry1 - ry0, ez = rz1 - rz0
            const candidate = leftCosts[i - 1] + (ex * ey + ey * ez + ex * ez) * rCount
            if (candidate < bestCost) {
              bestCost = candidate
              bestAxis = axis
              bestCut = lower + i / scale
            }
          }
        }
      }
    }

    if (node >= 0 && size > 4 && size <= sahMaxLeaf && leafSize <= MAX_LEAF) {
      const px = bx1 - bx0, py = by1 - by0, pz = bz1 - bz0
      const parentSA = px * py + py * pz + px * pz
      if (parentSA > 0 && bestCost + parentSA * 0.75 >= parentSA * size) {
        words[base + 3] = ((size + 1) << 24) | (startIdx * indexMul)
        return
      }
    }

    // Partition in place while simultaneously accumulating both children's bounds!
    let lbx0 = Infinity, lby0 = Infinity, lbz0 = Infinity
    let lbx1 = -Infinity, lby1 = -Infinity, lbz1 = -Infinity
    let lcx0 = Infinity, lcy0 = Infinity, lcz0 = Infinity
    let lcx1 = -Infinity, lcy1 = -Infinity, lcz1 = -Infinity
    let rbx0 = Infinity, rby0 = Infinity, rbz0 = Infinity
    let rbx1 = -Infinity, rby1 = -Infinity, rbz1 = -Infinity
    let rcx0 = Infinity, rcy0 = Infinity, rcz0 = Infinity
    let rcx1 = -Infinity, rcy1 = -Infinity, rcz1 = -Infinity

    let midIdx = startIdx
    if (bestAxis >= 0) {
      let left = start
      let right = end
      while (left < right) {
        const x0 = refs[left], y0 = refs[left + 1], z0 = refs[left + 2]
        const x1 = refs[left + 3], y1 = refs[left + 4], z1 = refs[left + 5]
        const c = bestAxis === 0 ? x0 + x1 : bestAxis === 1 ? y0 + y1 : z0 + z1
        if (c < bestCut) {
          if (x0 < lbx0) lbx0 = x0
          if (y0 < lby0) lby0 = y0
          if (z0 < lbz0) lbz0 = z0
          if (x1 > lbx1) lbx1 = x1
          if (y1 > lby1) lby1 = y1
          if (z1 > lbz1) lbz1 = z1
          const cx = x0 + x1, cy = y0 + y1, cz = z0 + z1
          if (cx < lcx0) lcx0 = cx
          if (cy < lcy0) lcy0 = cy
          if (cz < lcz0) lcz0 = cz
          if (cx > lcx1) lcx1 = cx
          if (cy > lcy1) lcy1 = cy
          if (cz > lcz1) lcz1 = cz
          left += STRIDE
        } else {
          if (x0 < rbx0) rbx0 = x0
          if (y0 < rby0) rby0 = y0
          if (z0 < rbz0) rbz0 = z0
          if (x1 > rbx1) rbx1 = x1
          if (y1 > rby1) rby1 = y1
          if (z1 > rbz1) rbz1 = z1
          const cx = x0 + x1, cy = y0 + y1, cz = z0 + z1
          if (cx < rcx0) rcx0 = cx
          if (cy < rcy0) rcy0 = cy
          if (cz < rcz0) rcz0 = cz
          if (cx > rcx1) rcx1 = cx
          if (cy > rcy1) rcy1 = cy
          if (cz > rcz1) rcz1 = cz
          right -= STRIDE
          if (left !== right) {
            refs[left] = refs[right]; refs[right] = x0
            refs[left + 1] = refs[right + 1]; refs[right + 1] = y0
            refs[left + 2] = refs[right + 2]; refs[right + 2] = z0
            refs[left + 3] = refs[right + 3]; refs[right + 3] = x1
            refs[left + 4] = refs[right + 4]; refs[right + 4] = y1
            refs[left + 5] = refs[right + 5]; refs[right + 5] = z1
            const t6 = refs[left + 6]; refs[left + 6] = refs[right + 6]; refs[right + 6] = t6
          }
        }
      }
      midIdx = (left / STRIDE) | 0
    }

    const maxLeafCap = Math.max(leafSize, MAX_LEAF)
    const capacity = maxLeafCap * 2 ** (MAX_DEPTH - depth - 1)
    if (midIdx === startIdx || midIdx === endIdx || Math.max(midIdx - startIdx, endIdx - midIdx) > capacity) {
      midIdx = startIdx + (size >> 1)
      const tmp = new Float64Array(12)
      scanBounds(startIdx, midIdx, tmp)
      lbx0 = tmp[0]; lby0 = tmp[1]; lbz0 = tmp[2]; lbx1 = tmp[3]; lby1 = tmp[4]; lbz1 = tmp[5]
      lcx0 = tmp[6]; lcy0 = tmp[7]; lcz0 = tmp[8]; lcx1 = tmp[9]; lcy1 = tmp[10]; lcz1 = tmp[11]
      scanBounds(midIdx, endIdx, tmp)
      rbx0 = tmp[0]; rby0 = tmp[1]; rbz0 = tmp[2]; rbx1 = tmp[3]; rby1 = tmp[4]; rbz1 = tmp[5]
      rcx0 = tmp[6]; rcy0 = tmp[7]; rcz0 = tmp[8]; rcx1 = tmp[9]; rcy1 = tmp[10]; rcz1 = tmp[11]
    }

    const pair = nodeCount
    if (node >= 0) words[base + 3] = pair
    nodeCount += 2
    build(pair, startIdx, midIdx, depth + 1, lbx0, lby0, lbz0, lbx1, lby1, lbz1, lcx0, lcy0, lcz0, lcx1, lcy1, lcz1)
    build(pair + 1, midIdx, endIdx, depth + 1, rbx0, rby0, rbz0, rbx1, rby1, rbz1, rcx0, rcy0, rcz0, rcx1, rcy1, rcz1)
  }

  const rootBox = new Float64Array(12)
  scanBounds(0, traceRefs, rootBox)
  build(
    -1, 0, traceRefs, 0,
    rootBox[0], rootBox[1], rootBox[2], rootBox[3], rootBox[4], rootBox[5],
    rootBox[6], rootBox[7], rootBox[8], rootBox[9], rootBox[10], rootBox[11],
  )
  const decalRoot = traceRefs < totalRefs ? nodeCount : 0
  if (decalRoot) {
    scanBounds(traceRefs, totalRefs, rootBox)
    build(
      -1, traceRefs, totalRefs, 0,
      rootBox[0], rootBox[1], rootBox[2], rootBox[3], rootBox[4], rootBox[5],
      rootBox[6], rootBox[7], rootBox[8], rootBox[9], rootBox[10], rootBox[11],
    )
  }
  return { nodes: words.slice(0, nodeCount * 8), nodeCount, decalRoot }
}

function buildRefsFromIndices(positions, indices, triCount) {
  const refs = new Float32Array(triCount * STRIDE)
  for (let t = 0, i = 0, o = 0; t < triCount; t++, i += 3, o += STRIDE) {
    const ia = indices[i] * 8
    const ib = indices[i + 1] * 8
    const ic = indices[i + 2] * 8
    const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2]
    const bx = positions[ib], by = positions[ib + 1], bz = positions[ib + 2]
    const cx = positions[ic], cy = positions[ic + 1], cz = positions[ic + 2]
    refs[o] = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx)
    refs[o + 1] = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy)
    refs[o + 2] = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz)
    refs[o + 3] = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx)
    refs[o + 4] = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy)
    refs[o + 5] = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz)
    refs[o + 6] = i
  }
  return refs
}

function buildPresplitGpuBvh(positions, sortedIndices, sortedRefs, traceTris, triCount) {
  const splitRecords = []
  const isSplit = new Uint8Array(traceTris)
  const polyA = new Float64Array(48)
  const polyB = new Float64Array(48)

  function splitTri(pts, count, origTri, depth) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity
    for (let i = 0; i < count; i++) {
      const o = i * 3
      const x = pts[o], y = pts[o + 1], z = pts[o + 2]
      if (x < x0) x0 = x
      if (y < y0) y0 = y
      if (z < z0) z0 = z
      if (x > x1) x1 = x
      if (y > y1) y1 = y
      if (z > z1) z1 = z
    }
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0
    const span = dx >= dy ? (dx >= dz ? dx : dz) : (dy >= dz ? dy : dz)
    if (depth >= MAX_SPLIT_DEPTH || span <= SPLIT_THRESHOLD) {
      splitRecords.push(x0 - 1e-4, y0 - 1e-4, z0 - 1e-4, x1 + 1e-4, y1 + 1e-4, z1 + 1e-4, origTri)
      return
    }
    const axis = span === dx ? 0 : span === dy ? 1 : 2
    const mid = axis === 0 ? (x0 + x1) * 0.5 : axis === 1 ? (y0 + y1) * 0.5 : (z0 + z1) * 0.5
    const nL = clipPoly(pts, count, axis, mid, false, polyA)
    const leftCopy = nL > 0 ? polyA.slice(0, nL * 3) : null
    const nR = clipPoly(pts, count, axis, mid, true, polyB)
    const rightCopy = nR > 0 ? polyB.slice(0, nR * 3) : null
    if (leftCopy) splitTri(leftCopy, nL, origTri, depth + 1)
    if (rightCopy) splitTri(rightCopy, nR, origTri, depth + 1)
  }

  let unsplitCount = 0
  for (let t = 0, o = 0; t < traceTris; t++, o += STRIDE) {
    const dx = sortedRefs[o + 3] - sortedRefs[o]
    const dy = sortedRefs[o + 4] - sortedRefs[o + 1]
    const dz = sortedRefs[o + 5] - sortedRefs[o + 2]
    if (dx > SPLIT_THRESHOLD || dy > SPLIT_THRESHOLD || dz > SPLIT_THRESHOLD) {
      isSplit[t] = 1
      const ia = sortedIndices[t * 3] * 8
      const ib = sortedIndices[t * 3 + 1] * 8
      const ic = sortedIndices[t * 3 + 2] * 8
      const triPts = new Float64Array([
        positions[ia], positions[ia + 1], positions[ia + 2],
        positions[ib], positions[ib + 1], positions[ib + 2],
        positions[ic], positions[ic + 1], positions[ic + 2],
      ])
      splitTri(triPts, 3, t, 0)
    } else {
      unsplitCount++
    }
  }

  const extraRefs = (splitRecords.length / STRIDE) | 0
  const traceRefs = unsplitCount + extraRefs
  const decalCount = triCount - traceTris
  const totalRefs = traceRefs + decalCount
  const gpuRefs = new Float32Array(totalRefs * STRIDE)

  let dst = 0
  for (let t = 0, s = 0; t < traceTris; t++, s += STRIDE) {
    if (isSplit[t]) continue
    gpuRefs[dst] = sortedRefs[s]
    gpuRefs[dst + 1] = sortedRefs[s + 1]
    gpuRefs[dst + 2] = sortedRefs[s + 2]
    gpuRefs[dst + 3] = sortedRefs[s + 3]
    gpuRefs[dst + 4] = sortedRefs[s + 4]
    gpuRefs[dst + 5] = sortedRefs[s + 5]
    gpuRefs[dst + 6] = t
    dst += STRIDE
  }
  for (let i = 0; i < splitRecords.length; i++) {
    gpuRefs[dst++] = splitRecords[i]
  }
  for (let i = 0; i < decalCount; i++) {
    const t = traceTris + i
    const s = t * STRIDE
    gpuRefs[dst] = sortedRefs[s]
    gpuRefs[dst + 1] = sortedRefs[s + 1]
    gpuRefs[dst + 2] = sortedRefs[s + 2]
    gpuRefs[dst + 3] = sortedRefs[s + 3]
    gpuRefs[dst + 4] = sortedRefs[s + 4]
    gpuRefs[dst + 5] = sortedRefs[s + 5]
    gpuRefs[dst + 6] = t
    dst += STRIDE
  }

  const { nodes: rawNodes, nodeCount, decalRoot: gpuDecalRoot } = buildBvh2InPlace(
    gpuRefs,
    traceRefs,
    totalRefs,
    LEAF_SIZE,
    true,
    false,
  )
  const { qNodes: gpuNodes, bvhMin, bvhSpan } = quantizeNodes(rawNodes, nodeCount)

  // Compact 40-byte precomputed triangle: a.xyz, e1.xyz, e2.xyz, origTriIndex
  const triangles = new Float32Array(Math.max(1, totalRefs) * 10)
  const triWords = new Uint32Array(triangles.buffer)
  for (let r = 0, ro = 0, o = 0; r < totalRefs; r++, ro += STRIDE, o += 10) {
    const t = gpuRefs[ro + 6] | 0
    const ia = sortedIndices[t * 3] * 8
    const ib = sortedIndices[t * 3 + 1] * 8
    const ic = sortedIndices[t * 3 + 2] * 8
    const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2]
    triangles[o] = ax
    triangles[o + 1] = ay
    triangles[o + 2] = az
    triangles[o + 3] = positions[ib] - ax
    triangles[o + 4] = positions[ib + 1] - ay
    triangles[o + 5] = positions[ib + 2] - az
    triangles[o + 6] = positions[ic] - ax
    triangles[o + 7] = positions[ic + 1] - ay
    triangles[o + 8] = positions[ic + 2] - az
    triWords[o + 9] = t
  }

  return { gpuNodes, bvhMin, bvhSpan, triangles, gpuDecalRoot }
}

export function buildTree({ vertices, indices, traceCount, forGpu = false }) {
  if (indices.length >= 2 ** 24) throw new Error('Too many triangle indices for the BVH')
  const positions = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 4)
  const triCount = indices.length / 3
  const traceTris = traceCount / 3

  const refs = buildRefsFromIndices(positions, indices, triCount)
  const rasterLeaf = forGpu ? 1024 : LEAF_SIZE
  const { nodes, decalRoot } = buildBvh2InPlace(refs, traceTris, triCount, rasterLeaf, false, forGpu)

  const sorted = new Uint32Array(indices.length)
  for (let t = 0, ro = 0, i = 0; t < triCount; t++, ro += STRIDE, i += 3) {
    const src = refs[ro + 6] | 0
    sorted[i] = indices[src]
    sorted[i + 1] = indices[src + 1]
    sorted[i + 2] = indices[src + 2]
  }

  if (!forGpu) {
    return { vertices, indices: sorted, nodes, traceCount, decalRoot }
  }

  const { gpuNodes, bvhMin, bvhSpan, triangles, gpuDecalRoot } = buildPresplitGpuBvh(
    positions,
    sorted,
    refs,
    traceTris,
    triCount,
  )
  return {
    vertices,
    indices: sorted,
    nodes,
    gpuNodes,
    bvhMin,
    bvhSpan,
    triangles,
    traceCount,
    decalRoot: gpuDecalRoot,
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const tree = buildTree({ ...data, forGpu: true })
    self.postMessage(tree, [
      tree.vertices.buffer,
      tree.indices.buffer,
      tree.nodes.buffer,
      tree.gpuNodes.buffer,
      tree.triangles.buffer,
    ])
  }
}
