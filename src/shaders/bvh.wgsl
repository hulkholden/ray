// The raster pass reads the same 32-byte vertices and index stream.
struct Vertex {
  position: vec3f,
  normal: u32,
  detailXY: u32,
  detailZ: u32,
  paint: u32,
  surface: u32,
}

// 16-byte globally quantized BVH2 node (32 bytes per sibling pair — half the
// bandwidth of float32 bounds):
//   x = loX | (loY << 16), y = loZ | (hiX << 16), z = hiY | (hiZ << 16), w = child.
// Compact 40-byte precomputed triangle in BVH leaf order.
struct Tri {
  ax: f32, ay: f32, az: f32,
  e1x: f32, e1y: f32, e1z: f32,
  e2x: f32, e2y: f32, e2z: f32,
  origTri: u32,
}

@group(1) @binding(0) var<storage, read> vertices: array<Vertex>;
@group(1) @binding(1) var<storage, read> indices: array<u32>;
@group(1) @binding(2) var<storage, read> nodes: array<vec4u>;
@group(1) @binding(3) var<storage, read> tris: array<Tri>;

fn decodeNormal(value: u32) -> vec3f {
  let xy = unpack2x16snorm(value);
  let z = 1.0 - abs(xy.x) - abs(xy.y);
  let fold = select(vec2f(-1), vec2f(1), xy < vec2f(0));
  return normalize(vec3f(xy + fold * max(-z, 0.0), z));
}

struct Hit {
  t: f32,
  tri: u32, // triangle index in tris[]
  uv: vec2f, // barycentric weights of the second and third vertices
}

fn safeInv(direction: vec3f) -> vec3f {
  return 1.0 / select(direction, vec3f(1e-20), abs(direction) < vec3f(1e-20));
}

fn boxEntryQ(node: vec4u, qInv: vec3f, qOrigin: vec3f, minDist: f32) -> f32 {
  let xy0 = unpack2x16unorm(node.x);
  let z0x1 = unpack2x16unorm(node.y);
  let yz1 = unpack2x16unorm(node.z);
  let a = fma(vec3f(xy0, z0x1.x), qInv, qOrigin);
  let b = fma(vec3f(z0x1.y, yz1), qInv, qOrigin);
  let lo = min(a, b);
  let hi = max(a, b);
  let t0 = max(max(lo.x, lo.y), max(lo.z, minDist));
  let t1 = min(min(hi.x, hi.y), hi.z);
  return select(1e30, t0, t0 <= t1);
}

// Front-face culled closest-hit traversal for primary rays on a single BVH2 root.
// Shares a single 96-byte stack (MAX_DEPTH = 24) across main and decal trees.
fn traceCameraBvh(origin: vec3f, direction: vec3f, minDist: f32, maxDist: f32,
                  root: u32, stack: ptr<function, array<u32, 28>>) -> Hit {
  let inv = safeInv(direction);
  let qInv = frame.bvhSpan * inv;
  let qOrigin = (frame.bvhMin - origin) * inv;
  var hit = Hit(maxDist, 0u, vec2f(0));
  var top = 0u;
  var child = root;
  loop {
    let tag = child >> 24u;
    if (tag == 0u) {
      let left = nodes[child];
      let right = nodes[child + 1u];
      let a = boxEntryQ(left, qInv, qOrigin, minDist);
      let b = boxEntryQ(right, qInv, qOrigin, minDist);
      if (min(a, b) < hit.t) {
        if (max(a, b) < hit.t) {
          (*stack)[top] = select(left.w, right.w, a < b);
          top++;
        }
        child = select(right.w, left.w, a < b);
        continue;
      }
    } else {
      let first = child & 0xffffffu;
      let end = first + (tag - 1u);
      for (var i = first; i < end; i++) {
        let e2 = vec3f(tris[i].e2x, tris[i].e2y, tris[i].e2z);
        let h = cross(direction, e2);
        let e1 = vec3f(tris[i].e1x, tris[i].e1y, tris[i].e1z);
        let det = dot(e1, h);
        if (det < 1e-12) { continue; }
        let s = origin - vec3f(tris[i].ax, tris[i].ay, tris[i].az);
        let u = dot(s, h);
        if (u < 0.0 || u > det) { continue; }
        let q = cross(s, e1);
        let v = dot(direction, q);
        if (v < 0.0 || u + v > det) { continue; }
        let invDet = 1.0 / det;
        let hitT = dot(e2, q) * invDet;
        if (hitT > minDist && hitT < hit.t) {
          hit = Hit(hitT, i, vec2f(u, v) * invDet);
        }
      }
    }
    if (top == 0u) { return hit; }
    top--;
    child = (*stack)[top];
  }
}

// Two-sided closest-hit traversal for secondary reflection and diffuse rays.
fn traceRay(origin: vec3f, direction: vec3f, maxDist: f32,
            stack: ptr<function, array<u32, 28>>) -> Hit {
  let inv = safeInv(direction);
  let qInv = frame.bvhSpan * inv;
  let qOrigin = (frame.bvhMin - origin) * inv;
  var hit = Hit(maxDist, 0u, vec2f(0));
  var top = 0u;
  var child = 0u;
  loop {
    let tag = child >> 24u;
    if (tag == 0u) {
      let left = nodes[child];
      let right = nodes[child + 1u];
      let a = boxEntryQ(left, qInv, qOrigin, 0.0001);
      let b = boxEntryQ(right, qInv, qOrigin, 0.0001);
      if (min(a, b) < hit.t) {
        if (max(a, b) < hit.t) {
          (*stack)[top] = select(left.w, right.w, a < b);
          top++;
        }
        child = select(right.w, left.w, a < b);
        continue;
      }
    } else {
      let first = child & 0xffffffu;
      let end = first + (tag - 1u);
      for (var i = first; i < end; i++) {
        let e2 = vec3f(tris[i].e2x, tris[i].e2y, tris[i].e2z);
        let h = cross(direction, e2);
        let e1 = vec3f(tris[i].e1x, tris[i].e1y, tris[i].e1z);
        let det = dot(e1, h);
        if (abs(det) < 1e-12) { continue; }
        let invDet = 1.0 / det;
        let s = origin - vec3f(tris[i].ax, tris[i].ay, tris[i].az);
        let u = dot(s, h) * invDet;
        if (u < 0.0 || u > 1.0) { continue; }
        let q = cross(s, e1);
        let v = dot(direction, q) * invDet;
        if (v < 0.0 || u + v > 1.0) { continue; }
        let hitT = dot(e2, q) * invDet;
        if (hitT > 0.0001 && hitT < hit.t) {
          hit = Hit(hitT, i, vec2f(u, v));
        }
      }
    }
    if (top == 0u) { return hit; }
    top--;
    child = (*stack)[top];
  }
}

// Two-sided any-hit traversal for contact shadows sharing the same 96-byte stack.
fn occluded(origin: vec3f, direction: vec3f, maxDist: f32,
            stack: ptr<function, array<u32, 28>>) -> bool {
  let inv = safeInv(direction);
  let qInv = frame.bvhSpan * inv;
  let qOrigin = (frame.bvhMin - origin) * inv;
  var top = 0u;
  var child = 0u;
  loop {
    let tag = child >> 24u;
    if (tag == 0u) {
      let left = nodes[child];
      let right = nodes[child + 1u];
      let a = boxEntryQ(left, qInv, qOrigin, 0.0001);
      let b = boxEntryQ(right, qInv, qOrigin, 0.0001);
      if (min(a, b) < maxDist) {
        if (max(a, b) < maxDist) {
          (*stack)[top] = select(left.w, right.w, a < b);
          top++;
        }
        child = select(right.w, left.w, a < b);
        continue;
      }
    } else {
      let first = child & 0xffffffu;
      let end = first + (tag - 1u);
      for (var i = first; i < end; i++) {
        let e2 = vec3f(tris[i].e2x, tris[i].e2y, tris[i].e2z);
        let h = cross(direction, e2);
        let e1 = vec3f(tris[i].e1x, tris[i].e1y, tris[i].e1z);
        let det = dot(e1, h);
        if (abs(det) < 1e-12) { continue; }
        let invDet = 1.0 / det;
        let s = origin - vec3f(tris[i].ax, tris[i].ay, tris[i].az);
        let u = dot(s, h) * invDet;
        if (u < 0.0 || u > 1.0) { continue; }
        let q = cross(s, e1);
        let v = dot(direction, q) * invDet;
        if (v < 0.0 || u + v > 1.0) { continue; }
        let hitT = dot(e2, q) * invDet;
        if (hitT > 0.0001 && hitT < maxDist) { return true; }
      }
    }
    if (top == 0u) { return false; }
    top--;
    child = (*stack)[top];
  }
}

struct HitAttributes {
  normal: vec3f,
  detail: vec3f,
  paint: vec4f,
  finish: vec4f,
}

fn hitAttributes(hit: Hit) -> HitAttributes {
  let base = tris[hit.tri].origTri * 3u;
  let a = vertices[indices[base]];
  let b = vertices[indices[base + 1u]];
  let c = vertices[indices[base + 2u]];
  let w = vec3f(1.0 - hit.uv.x - hit.uv.y, hit.uv);
  let n = normalize(decodeNormal(a.normal)*w.x + decodeNormal(b.normal)*w.y + decodeNormal(c.normal)*w.z);
  let detail = partCoords(a.detailXY,a.detailZ)*w.x + partCoords(b.detailXY,b.detailZ)*w.y
              + partCoords(c.detailXY,c.detailZ)*w.z;
  return HitAttributes(n,detail,unpack4x8unorm(a.paint),unpack4x8unorm(a.surface));
}
