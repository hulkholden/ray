struct Lamp {
  center: vec4f, // xyz, range squared
  power: vec4f,  // linear intensity, signed source radius (negative for fill)
  projectionView: mat4x4f,
  scatter: vec4f,
}
struct Strip { center: vec4f, power: vec4f }

@group(0) @binding(6) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(7) var maps: texture_depth_2d_array;
@group(0) @binding(8) var compare: sampler_comparison;
@group(0) @binding(9) var<storage, read> cells: array<u32>;
@group(0) @binding(10) var<storage, read> strips: array<Strip>;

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
  let q = lamps[i].projectionView * vec4f(p, 1);
  if (q.w <= 0.02) { return 0.0; }
  let ndc = q.xyz / q.w;
  let edge = max(abs(ndc.x), abs(ndc.y));
  if (edge >= 1.0) { return 0.0; }
  return (1.0 - smoothstep(0.68, 1.0, edge)) * visibility(i, ndc);
}

fn schlick(f0: vec3f, c: f32) -> vec3f {
  let t = 1.0 - saturate(c);
  return mix(f0, vec3f(1), t*t*t*t*t);
}

// Cook-Torrance, broadening the GGX lobe by the angular size of each fixture.
fn brdf(l: vec3f, v: vec3f, n: vec3f, nv: f32, diff: vec3f, f0: vec3f, r: f32, radius: f32) -> vec3f {
  let h = normalize(l+v);
  let nl = saturate(dot(n, l));
  let nh = saturate(dot(n, h));
  let a = min(1.0, r*r + radius);
  let a2 = a*a;
  let d = nh*nh*(a2-1.0) + 1.0;
  let D = a2 / (3.141593 * d*d);
  let vis = 0.5 / (nl*mix(nv,1.0,a) + nv*mix(nl,1.0,a) + 0.0001);
  let f = schlick(f0, dot(v, h));
  return nl * (diff * 0.31831 * (1.0-f) + D*vis*f);
}

// The corridor is divided into metre cubes. Each cube lists only the
// fixtures with influence overlapping it, including the recessed fills.
fn lightCell(p: vec3f) -> u32 {
  let c = clamp(vec3i(floor(p))+vec3i(3,1,11), vec3i(0), vec3i(5,4,19));
  return u32(c.x + c.y*6 + c.z*30);
}

fn directLight(p: vec3f, n: vec3f, v: vec3f, diff: vec3f, f0: vec3f, r: f32, fillVisibility: f32) -> vec3f {
  let nv = max(dot(n,v),0.001);
  let cell = lightCell(p);
  var sum = vec3f(0);
  let end = cells[cell+1];
  for (var j=cells[cell]; j<end; j++) {
    let i = cells[j];
    let delta = lamps[i].center.xyz-p;
    let d2 = dot(delta,delta);
    let r2 = lamps[i].center.w;
    if (d2 >= r2 || dot(n,delta) <= 0.0) { continue; }
    let power = lamps[i].power;
    let d = sqrt(d2);
    let l = delta / max(d, 0.0001);
    let falloff = 1.0 - d2/r2;
    var energy = falloff*falloff/(d2+0.14);
    if (power.w > 0.0) {
      let bias = (0.0025 + d*0.0028)*(1.25-dot(n,l));
      energy *= shadowLight(i,p + n*bias);
    } else {
      energy *= fillVisibility;
    }
    if (energy > 0.0) {
      sum += brdf(l,v,n,nv,diff,f0,r,abs(power.w)/(d+0.32)) * power.rgb * energy;
    }
  }
  // Closest point on the three luminous tubes in the current trench bay.
  if (!isGallery() && p.y < 0.022 && abs(p.x) < 0.54) {
    let bay = i32(floor((6.4-p.z)/1.1+0.5));
    sum *= mix(0.13, 1.0, smoothstep(-0.055, 0.012, p.y));
    if (bay>=0 && u32(bay*3+2)<arrayLength(&strips)) {
      for (var t=0; t<3; t++) {
        let bar = strips[bay*3+t];
        if (bar.center.w <= 0.0) { break; }
        var dp = bar.center.xyz-p;
        dp.z -= clamp(dp.z,-bar.center.w,bar.center.w);
        let d2 = dot(dp,dp);
        let d = sqrt(d2+0.000001);
        let energy = 0.042*(1.0-smoothstep(0.18,0.46,d))/(0.003+d2);
        sum += brdf(dp/d,v,n,nv,diff,f0,r,bar.power.w/(d+0.017)) * energy * bar.power.rgb;
      }
    }
  }
  return sum;
}

fn skylight(p: vec3f, n: vec3f) -> vec3f {
  let aft = smoothstep(4.0,11.0,-p.z);
  let tint = mix(vec3f(0.057,0.077,0.16),vec3f(0.195,0.072,0.102),aft);
  return select(vec3f(0.118,0.147,0.19),tint,isGallery()) * (0.87+0.24*n.y);
}

// Integrate the visible chord through each participating light volume.
// A depth comparison per step carves the light shafts through pipework.
fn inscatter(dir: vec3f, dist: f32, phase: f32) -> vec3f {
  var sum = vec3f(0);
  if (frame.fog <= 0.0) { return sum; }
  for (var i=0u; i<u32(frame.beams); i++) {
    let origin = lamps[i].center.xyz-frame.eye;
    let axis = dot(dir,origin);
    let r2 = lamps[i].center.w*0.56;
    let closest = dot(origin,origin)-axis*axis;
    if (closest >= r2) { continue; }
    let halfLen = sqrt(r2-closest);
    let start = max(0.0,axis-halfLen);
    let stop = min(dist,axis+halfLen);
    if (stop<=start) { continue; }
    let m = lamps[i].projectionView;
    let a = m * vec4f(frame.eye,1);
    let b = m * vec4f(dir,0);
    let steps = select(10,5,frame.moving>0.0);
    let dt = (stop-start)/f32(steps);
    var density = 0.0;
    for (var j=0; j<steps; j++) {
      let t = start+(f32(j)+phase)*dt;
      let q = a+t*b;
      if (q.w<0.05) { continue; }
      let ndc = q.xyz/q.w;
      let radial = dot(ndc.xy,ndc.xy);
      if (radial>0.86) { continue; }
      let d2 = max(0.0,closest+(axis-t)*(axis-t));
      let angular = 1.0-smoothstep(0.0,0.49,radial);
      let falloff = 1.0-d2/r2;
      let cosTheta = max(0.0,axis-t)*inverseSqrt(d2+0.01);
      let forward = 1.0+1.5*cosTheta*cosTheta*cosTheta*cosTheta;
      density += visibility(i,ndc)*angular*falloff*falloff*forward/(d2+0.175);
    }
    sum += lamps[i].power.rgb * (lamps[i].scatter.x * density * dt);
  }
  return frame.fog * sum;
}
