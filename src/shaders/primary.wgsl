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
  let far = unproject(coord.xy, 1.0) - frame.eye;
  let dir = normalize(far);
  let end = length(far);
  var start = length(unproject(coord.xy, 0.0) - frame.eye);
  loop {
    let hit = traverseBvh(frame.eye, dir, start, end, true, false);
    if (hit.t >= end) { return CameraSurface(vec4f(0), vec4f(0), vec4f(0), 1.0); }
    let p = frame.eye + dir * hit.t;
    let attr = hitAttributes(hit);
    let m = getMaterial(p, attr.normal, attr.detail, attr.paint, attr.finish,
                        dir, frame.pixelAngle * hit.t, false);
    if (m.opacity >= 0.5) {
      let s = encodeSurface(m, attr.finish.z);
      let clip = frame.projectionView * vec4f(p,1);
      return CameraSurface(s.paint, s.normal, s.light, clip.z / clip.w);
    }
    // Strictly increase the lower bound without skipping the surface a
    // fraction of a millimetre beneath a transparent label or grille.
    start = hit.t;
  }
}
