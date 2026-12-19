@group(3) @binding(0) var reflections: texture_2d<f32>;
@group(3) @binding(1) var indirect: texture_2d<f32>;
@group(3) @binding(2) var scattering: texture_2d<f32>;
@group(3) @binding(3) var<storage, read_write> history: array<vec4f>;

// Screen-space crevice shadows supplement the longer cosine-weighted rays.
// Radius is in metres so seams have a consistent scale while walking.
fn crevices(pixel: vec2f, p: vec3f, n: vec3f, dist: f32, taps: i32, invTaps: f32) -> f32 {
  let a = 6.283185 * fract(52.982 * fract(dot(pixel, vec2f(0.06711, 0.00584))) + frame.sample * 0.618034);
  var v = vec2f(cos(a), sin(a));
  let extent = clamp(0.26 / (dist * frame.pixelAngle), 6.0, 132.0);
  let invSize = vec2f(2.0, -2.0) / frame.size;
  let c0 = frame.inversePV[0];
  let c1 = frame.inversePV[1];
  let c2 = frame.inversePV[2];
  let baseX = c0 * invSize.x;
  let baseY = c1 * invSize.y;
  let baseO = frame.inversePV[3] - c0 + c1;
  var obscured = 0.0;
  for (var i = 0; i < taps; i++) {
    let t = (f32(i) + 0.5) * invTaps;
    let c = floor(pixel + v * (1.6 + extent * t * t)) + 0.5;
    let z = textureLoad(depthMap, vec2i(c), 0);
    if (z < 1.0) {
      let wp = baseO + baseX * c.x + baseY * c.y + c2 * z;
      let delta = wp.xyz / wp.w - p;
      let nd = dot(n, delta);
      let d2 = dot(delta, delta);
      if (nd > 0.0 && d2 < 0.1369) {
        let len = sqrt(d2);
        let cosine = nd / (len + 0.001);
        obscured += max(0.0, cosine - 0.105) * (1.0 - smoothstep(0.048, 0.37, len));
      }
    }
    v = mat2x2f(-0.7374, 0.67549, -0.67549, -0.7374) * v;
  }
  return pow(clamp(1.0 - 2.12 * obscured * invTaps, 0.08, 1.0), 1.55);
}

fn lighting(pixel: vec2f, taps: i32, invTaps: f32) -> vec3f {
  let xy = vec2i(pixel);
  let z = textureLoad(depthMap, xy, 0);
  let p = unproject(pixel, z);
  let dist = length(frame.eye - p);
  let v = (frame.eye - p) / dist;
  if (z >= 1.0) { return spaceSky(-v); }
  let a = textureLoad(paintMap, xy, 0);
  let b = textureLoad(normalMap, xy, 0);
  let e = textureLoad(lightMap, xy, 0);
  let kind = u32(e.w * 255.0 + 0.5);
  let n = normalize(b.xyz * 2.0 - 1.0);
  let nv = saturate(dot(n, v));
  let base = a.rgb * a.rgb;
  let diff = base * (1.0 - b.w);
  let f0 = mix(vec3f(0.04), base, b.w);
  let rough = a.w;
  let ao = crevices(pixel, p, n, dist, taps, invTaps);
  let ambient = skylight(p, n);

  // Joint bilateral reconstruction uses depth and orientation to avoid
  // leaking radiance from the floor onto the grating and the chair.
  let cell = (vec2f(xy) - frame.rayOffset) / frame.stride;
  let start = vec2i(floor(cell));
  let f = fract(cell);
  var reflected = vec3f(0);
  var diffuse = vec4f(0);
  var mist = vec3f(0);
  var visible = 0.0;
  var density = 0.0;
  var weight = 0.0;
  let radius = max(0.019, dist * frame.pixelAngle * frame.stride * 2.5 / max(nv, 0.18));
  let invRadius = 1.0 / radius;
  let rayLimit = vec2i(textureDimensions(reflections)) - 1;
  for (var i = 0; i < 4; i++) {
    let tap = vec2i(i & 1, i >> 1);
    let c = clamp(start + tap, vec2i(0), rayLimit);
    let w = mix(1.0 - f, f, vec2f(tap));
    let wxy = w.x * w.y;
    let ray = textureLoad(reflections, c, 0);
    let dDist = ray.w - dist;
    let dz = dDist * invRadius;
    let tapN = textureLoad(normalMap, pixelAt(c), 0).xyz * 2.0 - 1.0;
    let alignment = saturate(dot(tapN, n));
    let fogWeight = wxy / (1.0 + 12.0 * dDist * dDist);
    density += fogWeight;
    let volume = textureLoad(scattering, c, 0);
    mist += fogWeight * volume.rgb;
    let a2 = alignment * alignment;
    let a4 = a2 * a2;
    let sw = (wxy + 0.045) * (a4 * a4 * a2) / (1.0 + dz * dz);
    reflected += ray.rgb * sw;
    diffuse += textureLoad(indirect, c, 0) * sw;
    visible += volume.w * sw;
    weight += sw;
  }
  // A soft prior for subpixel edges with no compatible indirect sample.
  let invW = 1.0 / (weight + 0.045);
  reflected = (reflected + 0.045 * ambient * 0.61) * invW;
  diffuse = (diffuse + 0.045 * vec4f(ambient * 0.55, 1.0)) * invW;
  let fill = mix(0.34, 1.0, (visible + 0.045) * invW);
  var lit = directLight(p, n, v, diff, f0, rough, fill);
  let fView = schlick(f0, nv) * (1.0 - rough * rough * 0.8);
  if (kind == 3u || kind == 5u) {
    lit = min(lit * 0.14, vec3f(0.095));
    reflected *= 0.64;
  }
  let occ = ao * (0.47 + 0.53 * diffuse.w);
  let indirectDiff = (0.56 * ambient + 0.54 * diffuse.rgb) * diff;
  let indirectSpec = (reflected * 0.86 + 0.14 * ambient) * fView;
  let emission = 16.0 * e.rgb * e.rgb;
  var color = lit * mix(0.19, 1.0, occ) + occ * (indirectDiff + indirectSpec) + emission;
  let haze = select(0.007 + 0.00135 * dist, 0.003 + 0.00054 * dist, isGallery());
  let air = select(mix(vec3f(0.049, 0.095, 0.155), vec3f(0.09, 0.069, 0.09), smoothstep(5.0, 8.0, abs(p.z))),
                   mix(vec3f(0.02, 0.045, 0.14), vec3f(0.21, 0.028, 0.054), smoothstep(4.0, 11.0, -p.z)), isGallery());
  color = mix(air, color, exp(-frame.fog * dist * haze));
  return color + mist / max(0.065, density);
}

@fragment fn resolve(@builtin(position) coord: vec4f) -> @location(0) vec4f {
  var rgb = min(lighting(coord.xy, 12, 1.0 / 12.0), vec3f(22));
  let i = u32(coord.x) + u32(frame.size.x) * u32(coord.y);
  if (frame.sample > 0.0) {
    let old = history[i].rgb;
    rgb = old + (rgb - old) / (frame.sample + 1.0);
  }
  history[i] = vec4f(rgb, 1);
  return vec4f(rgb, 1);
}

@fragment fn resolveMoving(@builtin(position) coord: vec4f) -> @location(0) vec4f {
  return vec4f(min(lighting(coord.xy, 8, 0.125), vec3f(22)), 1);
}
