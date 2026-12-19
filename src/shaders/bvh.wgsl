// The raster pass reads the same 32-byte vertices and index stream.
struct Vertex {
  position: vec3f,
  normal: u32,
  detailXY: u32,
  detailZ: u32,
  paint: u32,
  surface: u32,
}

struct BvhNode {
  lo: vec3f,
  child: u32,
  hi: vec3f,
}

@group(1) @binding(0) var<storage, read> vertices: array<Vertex>;
@group(1) @binding(1) var<storage, read> indices: array<u32>;
@group(1) @binding(2) var<storage, read> nodes: array<BvhNode>;

fn decodeNormal(value: u32) -> vec3f {
  let xy = unpack2x16snorm(value);
  let z = 1.0 - abs(xy.x) - abs(xy.y);
  let fold = select(vec2f(-1), vec2f(1), xy < vec2f(0));
  return normalize(vec3f(xy + fold * max(-z, 0.0), z));
}

struct Hit {
  t: f32,
  index: u32, // first of the three indices, valid for t < maxDist
  uv: vec2f, // barycentric weights of the second and third vertices
}

fn boxEntry(node: BvhNode, origin: vec3f, inv: vec3f) -> f32 {
  let a = (node.lo - origin) * inv;
  let b = (node.hi - origin) * inv;
  let lo = min(a, b);
  let hi = max(a, b);
  let t0 = max(max(lo.x, lo.y), max(lo.z, 0.0));
  let t1 = min(min(hi.x, hi.y), hi.z);
  return select(1e30, t0, t0 <= t1);
}

fn traverseBvh(origin: vec3f, direction: vec3f, minDist: f32, maxDist: f32,
               cameraRay: bool, anyHit: bool) -> Hit {
  // Parallel rays must not multiply an infinite reciprocal by zero.
  let inv = 1.0 / select(direction, vec3f(1e-20), abs(direction) < vec3f(1e-20));
  var hit = Hit(maxDist, 0u, vec2f(0));
  // The builder caps tree depth at 32. Store entry distances to prune
  // postponed branches as soon as a closer hit turns up.
  var stack: array<vec2u, 32>;
  var top = 0u;
  var child = 0u;
  var nextRoot = select(0u, u32(frame.decalRoot), cameraRay);
  loop {
    let tag = child >> 24u;
    if (tag == 0u) {
      let left = nodes[child];
      let right = nodes[child + 1u];
      let a = boxEntry(left, origin, inv);
      let b = boxEntry(right, origin, inv);
      if (min(a, b) < hit.t) {
        if (max(a, b) < hit.t) {
          stack[top] = vec2u(select(left.child, right.child, a < b), bitcast<u32>(max(a, b)));
          top++;
        }
        child = select(right.child, left.child, a < b);
        continue;
      }
    } else {
      let first = child & 0xffffffu;
      let end = first + 3u * (tag - 1u);
      for (var i = first; i < end; i += 3u) {
        let a = vertices[indices[i]].position;
        let e1 = vertices[indices[i + 1u]].position - a;
        let e2 = vertices[indices[i + 2u]].position - a;
        let h = cross(direction, e2);
        let det = dot(e1, h);
        // Match raster back-face culling on camera rays only.
        if (select(abs(det), det, cameraRay) < 1e-12) { continue; }
        let s = origin - a;
        let q = cross(s, e1);
        let uvt = vec3f(dot(s, h), dot(direction, q), dot(e2, q)) / det;
        if (all(uvt.xy >= vec2f(0)) && uvt.z > minDist && uvt.x + uvt.y <= 1.0 && uvt.z < hit.t) {
          hit = Hit(uvt.z, i, uvt.xy);
          if (anyHit) { return hit; }
        }
      }
    }
    loop {
      if (top == 0u) {
        if (nextRoot == 0u) { return hit; }
        child = nextRoot;
        nextRoot = 0u;
        break;
      }
      top--;
      let deferred = stack[top];
      if (bitcast<f32>(deferred.y) < hit.t) {
        child = deferred.x;
        break;
      }
    }
  }
}

fn traceRay(origin: vec3f, direction: vec3f, maxDist: f32) -> Hit {
  return traverseBvh(origin, direction, 0.0001, maxDist, false, false);
}

fn occluded(origin: vec3f, direction: vec3f, maxDist: f32) -> bool {
  return traverseBvh(origin, direction, 0.0001, maxDist, false, true).t < maxDist;
}

struct HitAttributes {
  normal: vec3f,
  detail: vec3f,
  paint: vec4f,
  finish: vec4f,
}

fn hitAttributes(hit: Hit) -> HitAttributes {
  let a = vertices[indices[hit.index]];
  let b = vertices[indices[hit.index+1u]];
  let c = vertices[indices[hit.index+2u]];
  let w = vec3f(1.0 - hit.uv.x - hit.uv.y, hit.uv);
  let n = normalize(decodeNormal(a.normal)*w.x + decodeNormal(b.normal)*w.y + decodeNormal(c.normal)*w.z);
  let detail = partCoords(a.detailXY,a.detailZ)*w.x + partCoords(b.detailXY,b.detailZ)*w.y
              + partCoords(c.detailXY,c.detailZ)*w.z;
  return HitAttributes(n,detail,unpack4x8unorm(a.paint),unpack4x8unorm(a.surface));
}
