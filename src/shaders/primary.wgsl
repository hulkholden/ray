// Rasterizing the first intersection keeps all the sub-millimetre label
// geometry and performs early depth rejection before shading any rays.
struct Varyings {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) detail: vec3f,
  @location(3) @interpolate(flat) paint: vec4f,
  @location(4) @interpolate(flat) finish: vec4f,
}
@vertex fn primary(@location(0) pos: vec3f, @location(1) normal: u32,
                   @location(2) xy: u32, @location(3) z: u32,
                   @location(4) paint: vec4f, @location(5) finish: vec4f) -> Varyings {
  return Varyings(frame.projectionView * vec4f(pos, 1), pos, decodeNormal(normal),
                  partCoords(xy, z), paint, finish);
}

struct Surface {
  @location(0) paint: vec4f,
  @location(1) normal: vec4f,
  @location(2) light: vec4f,
}
fn encodeSurface(m: Material, kind: f32) -> Surface {
  return Surface(vec4f(sqrt(m.base), m.rough), vec4f(m.normal * 0.5 + 0.5, m.metal),
                 vec4f(0.25 * sqrt(m.emission), kind));
}

@fragment fn surfaceOpaque(v: Varyings) -> Surface {
  let ray = v.world - frame.eye;
  let m = getMaterial(v.world, normalize(v.normal), v.detail, v.paint, v.finish,
                      normalize(ray), frame.pixelAngle * length(ray), false);
  return encodeSurface(m, v.finish.z);
}

@fragment fn surface(v: Varyings) -> Surface {
  let ray = v.world - frame.eye;
  let m = getMaterial(v.world, normalize(v.normal), v.detail, v.paint, v.finish,
                      normalize(ray), frame.pixelAngle * length(ray), false);
  if (m.opacity < 0.5) { discard; }
  return encodeSurface(m, v.finish.z);
}

struct CameraSurface {
  @location(0) paint: vec4f,
  @location(1) normal: vec4f,
  @location(2) light: vec4f,
  @builtin(frag_depth) depth: f32,
}

// Shoot through the same jittered pixel and clip planes as the triangle
// pass. A miss leaves the cleared depth of 1 for the sky in the resolve.
@fragment fn tracePrimary(@builtin(position) coord: vec4f) -> CameraSurface {
  let clip = (coord.xy / frame.size - 0.5) * vec2f(2.0, -2.0);
  let p0 = frame.inversePV * vec4f(clip, 0.0, 1.0);
  let p1 = p0 + frame.inversePV[2];
  let far = p1.xyz / p1.w - frame.eye;
  let end = length(far);
  let dir = far / end;
  let nearDist = length(p0.xyz / p0.w - frame.eye);

  var stack: array<u32, 28>;
  var start = nearDist;
  var mainHit = Hit(end, 0u, vec2f(0));
  var mainMat: Material;
  var mainKind = 0.0;
  var hasMainMat = false;
  loop {
    mainHit = traceCameraBvh(frame.eye, dir, start, end, 0u, &stack);
    if (mainHit.t >= end) { break; }
    let firstVert = vertices[indices[tris[mainHit.tri].origTri * 3u]];
    let kind = (firstVert.surface >> 16u) & 255u;
    if (kind != 2u) { break; }
    let p = frame.eye + dir * mainHit.t;
    let attr = hitAttributes(mainHit);
    let m = getMaterial(p, attr.normal, attr.detail, attr.paint, attr.finish,
                        dir, frame.pixelAngle * mainHit.t, false);
    if (m.opacity >= 0.5) {
      mainMat = m;
      mainKind = attr.finish.z;
      hasMainMat = true;
      break;
    }
    start = mainHit.t;
  }

  let decalRoot = u32(frame.decalRoot);
  if (decalRoot != 0u) {
    var dStart = nearDist;
    let dEnd = mainHit.t;
    loop {
      let dHit = traceCameraBvh(frame.eye, dir, dStart, dEnd, decalRoot, &stack);
      if (dHit.t >= dEnd) { break; }
      let p = frame.eye + dir * dHit.t;
      let attr = hitAttributes(dHit);
      let m = getMaterial(p, attr.normal, attr.detail, attr.paint, attr.finish,
                          dir, frame.pixelAngle * dHit.t, false);
      if (m.opacity >= 0.5) {
        let s = encodeSurface(m, attr.finish.z);
        let clipPos = frame.projectionView * vec4f(p, 1.0);
        return CameraSurface(s.paint, s.normal, s.light, clipPos.z / clipPos.w);
      }
      dStart = dHit.t;
    }
  }

  if (mainHit.t >= end) { return CameraSurface(vec4f(0), vec4f(0), vec4f(0), 1.0); }
  let p = frame.eye + dir * mainHit.t;
  if (!hasMainMat) {
    let attr = hitAttributes(mainHit);
    mainMat = getMaterial(p, attr.normal, attr.detail, attr.paint, attr.finish,
                          dir, frame.pixelAngle * mainHit.t, false);
    mainKind = attr.finish.z;
  }
  let s = encodeSurface(mainMat, mainKind);
  let clipPos = frame.projectionView * vec4f(p, 1.0);
  return CameraSurface(s.paint, s.normal, s.light, clipPos.z / clipPos.w);
}
