struct LampCore {
  center: vec4f, // xyz, 1 / (range * range)
  power: vec4f,  // linear intensity, signed source radius (negative for fill)
}
struct LampProj {
  projectionView: mat4x4f,
  scatter: vec4f,
}
struct Strip { center: vec4f, power: vec4f }

@group(0) @binding(6) var<storage, read> lamps: array<LampCore>;
@group(0) @binding(7) var maps: texture_depth_2d_array;
@group(0) @binding(8) var compare: sampler_comparison;
@group(0) @binding(9) var<storage, read> cells: array<u32>;
@group(0) @binding(10) var<storage, read> strips: array<Strip>;
@group(0) @binding(11) var<storage, read> lampProj: array<LampProj>;

@group(2) @binding(0) var paintMap: texture_2d<f32>;
@group(2) @binding(1) var normalMap: texture_2d<f32>;
@group(2) @binding(2) var lightMap: texture_2d<f32>;
@group(2) @binding(3) var depthMap: texture_depth_2d;

fn pixelAt(cell: vec2i) -> vec2i {
  return clamp(cell * i32(frame.stride) + vec2i(frame.rayOffset), vec2i(0), vec2i(frame.size)-1);
}

fn visibility(i: u32, ndc: vec3f) -> f32 {
  return textureSampleCompareLevel(maps, compare, ndc.xy * vec2f(0.5, -0.5) + 0.5, i, ndc.z - 0.00012);
}

fn shadowLight(i: u32, p: vec3f) -> f32 {
  let q = lampProj[i].projectionView * vec4f(p, 1);
  if (q.w <= 0.02) { return 0.0; }
  let ndc = q.xyz / q.w;
  let edge = max(abs(ndc.x), abs(ndc.y));
  if (edge >= 1.0) { return 0.0; }
  return (1.0 - smoothstep(0.68, 1.0, edge)) * visibility(i, ndc);
}

fn schlick(f0: vec3f, c: f32) -> vec3f {
  let t = 1.0 - saturate(c);
  let t2 = t * t;
  return mix(f0, vec3f(1), t2 * t2 * t);
}

// Cook-Torrance, broadening the GGX lobe by the angular size of each fixture.
fn brdf(l: vec3f, v: vec3f, n: vec3f, nv: f32, nl: f32, diff: vec3f, f0: vec3f, r2: f32, radius: f32) -> vec3f {
  let h = normalize(l + v);
  let nh = saturate(dot(n, h));
  let a = min(1.0, r2 + radius);
  let a2 = a * a;
  let d = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 / (3.141593 * d * d);
  let vis = 0.5 / (nl * mix(nv, 1.0, a) + nv * mix(nl, 1.0, a) + 0.0001);
  let f = schlick(f0, dot(v, h));
  return nl * (diff * 0.31831 * (1.0 - f) + D * vis * f);
}

// The corridor is divided into metre cubes. Each cube lists shadow casters in
// [cells[cell*2], cells[cell*2+1]) and fill fixtures in [cells[cell*2+1], cells[cell*2+2]).
fn lightCell(p: vec3f) -> u32 {
  let c = clamp(vec3i(floor(p)) + vec3i(3, 1, 11), vec3i(0), vec3i(5, 4, 19));
  return u32(c.x + c.y * 6 + c.z * 30);
}

fn directLight(p: vec3f, n: vec3f, v: vec3f, diff: vec3f, f0: vec3f, r: f32, fillVisibility: f32) -> vec3f {
  let nv = max(dot(n, v), 0.001);
  let r2Rough = r * r;
  let cell = lightCell(p) * 2u;
  var sum = vec3f(0);
  let start = cells[cell];
  let mid = cells[cell + 1u];
  let end = cells[cell + 2u];

  // Shadow-casting spotlights
  for (var j = start; j < mid; j++) {
    let i = cells[j];
    let lamp = lamps[i];
    let delta = lamp.center.xyz - p;
    let d2 = dot(delta, delta);
    let falloff = 1.0 - d2 * lamp.center.w;
    let nd = dot(n, delta);
    if (falloff <= 0.0 || nd <= 0.0) { continue; }
    let invD = inverseSqrt(max(d2, 1e-8));
    let d = d2 * invD;
    let l = delta * invD;
    let nl = saturate(nd * invD);
    let bias = (0.0025 + d * 0.0028) * (1.25 - nl);
    let vis = shadowLight(i, p + n * bias);
    if (vis > 0.0) {
      let energy = falloff * falloff * vis / (d2 + 0.14);
      sum += brdf(l, v, n, nv, nl, diff, f0, r2Rough, lamp.power.w / (d + 0.32)) * lamp.power.rgb * energy;
    }
  }

  // Omnidirectional fill fixtures (32-byte LampCore only, no matrix fetch)
  for (var j = mid; j < end; j++) {
    let i = cells[j];
    let lamp = lamps[i];
    let delta = lamp.center.xyz - p;
    let d2 = dot(delta, delta);
    let falloff = 1.0 - d2 * lamp.center.w;
    let nd = dot(n, delta);
    if (falloff <= 0.0 || nd <= 0.0) { continue; }
    let invD = inverseSqrt(max(d2, 1e-8));
    let d = d2 * invD;
    let l = delta * invD;
    let nl = saturate(nd * invD);
    let energy = falloff * falloff * fillVisibility / (d2 + 0.14);
    sum += brdf(l, v, n, nv, nl, diff, f0, r2Rough, -lamp.power.w / (d + 0.32)) * lamp.power.rgb * energy;
  }

  // Closest point on the three luminous tubes in the current trench bay.
  if (!isGallery() && p.y < 0.022 && abs(p.x) < 0.54) {
    let bay = i32(floor((6.4 - p.z) / 1.1 + 0.5));
    sum *= mix(0.13, 1.0, smoothstep(-0.055, 0.012, p.y));
    if (bay >= 0 && u32(bay * 3 + 2) < arrayLength(&strips)) {
      for (var t = 0; t < 3; t++) {
        let bar = strips[bay * 3 + t];
        if (bar.center.w <= 0.0) { break; }
        var dp = bar.center.xyz - p;
        dp.z -= clamp(dp.z, -bar.center.w, bar.center.w);
        let d2 = dot(dp, dp);
        let invD = inverseSqrt(d2 + 0.000001);
        let d = (d2 + 0.000001) * invD;
        let l = dp * invD;
        let nl = saturate(dot(n, l));
        if (nl > 0.0) {
          let energy = 0.042 * (1.0 - smoothstep(0.18, 0.46, d)) / (0.003 + d2);
          sum += brdf(l, v, n, nv, nl, diff, f0, r2Rough, bar.power.w / (d + 0.017)) * energy * bar.power.rgb;
        }
      }
    }
  }
  return sum;
}

fn skylight(p: vec3f, n: vec3f) -> vec3f {
  let aft = smoothstep(4.0, 11.0, -p.z);
  let tint = mix(vec3f(0.057, 0.077, 0.16), vec3f(0.195, 0.072, 0.102), aft);
  return select(vec3f(0.118, 0.147, 0.19), tint, isGallery()) * (0.87 + 0.24 * n.y);
}

// Integrate the visible chord through each participating light volume.
// A depth comparison per step carves the light shafts through pipework.
fn inscatterSteps(dir: vec3f, dist: f32, phase: f32, steps: i32, invSteps: f32) -> vec3f {
  var sum = vec3f(0);
  if (frame.fog <= 0.0) { return sum; }
  for (var i = 0u; i < u32(frame.beams); i++) {
    let lamp = lamps[i];
    let origin = lamp.center.xyz - frame.eye;
    let axis = dot(dir, origin);
    let r2 = 0.56 / lamp.center.w;
    let closest = dot(origin, origin) - axis * axis;
    if (closest >= r2) { continue; }
    let halfLen = sqrt(r2 - closest);
    let start = max(0.0, axis - halfLen);
    let stop = min(dist, axis + halfLen);
    if (stop <= start) { continue; }
    let proj = lampProj[i];
    let m = proj.projectionView;
    let a = m * vec4f(frame.eye, 1);
    let b = m * vec4f(dir, 0);
    if (a.w + start * b.w < 0.05 && a.w + stop * b.w < 0.05) { continue; }
    let dt = (stop - start) * invSteps;
    let invR2 = lamp.center.w * (1.0 / 0.56);
    var t = start + phase * dt;
    var q = a + t * b;
    let dq = dt * b;
    var density = 0.0;
    for (var j = 0; j < steps; j++) {
      if (q.w >= 0.05 && q.z > 0.0 && q.z < q.w) {
        let invW = 1.0 / q.w;
        let ndcXY = q.xy * invW;
        let radial = dot(ndcXY, ndcXY);
        if (radial < 0.49) {
          let ndc = vec3f(ndcXY, q.z * invW);
          let vis = visibility(i, ndc);
          if (vis > 0.0) {
            let dtAxis = axis - t;
            let d2 = max(0.0, closest + dtAxis * dtAxis);
            let angular = 1.0 - smoothstep(0.0, 0.49, radial);
            let falloff = 1.0 - d2 * invR2;
            let cosTheta = max(0.0, dtAxis) * inverseSqrt(d2 + 0.01);
            let c2 = cosTheta * cosTheta;
            let forward = 1.0 + 1.5 * c2 * c2;
            density += vis * angular * falloff * falloff * forward / (d2 + 0.175);
          }
        }
      }
      t += dt;
      q += dq;
    }
    if (density > 0.0) {
      sum += lamp.power.rgb * (proj.scatter.x * density * dt);
    }
  }
  return frame.fog * sum;
}
