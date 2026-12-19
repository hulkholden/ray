// Scrambled low-discrepancy sequences. Each reflected ray gets a new
// microfacet when accumulating, even if it hits the same primary triangle.
fn sequence(pixel: vec2f, step: vec2f) -> vec2f {
  let seed = vec2f(surfaceHash(pixel),surfaceHash(pixel.yx + vec2f(17.3,27.1)));
  return fract(seed + frame.sample*step);
}

fn hemisphere(n: vec3f, xi: vec2f, alpha: f32) -> vec3f {
  let axis = select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>0.9);
  let t = normalize(cross(axis,n));
  let angle = 6.2831853*xi.x;
  let radial = alpha*sqrt(xi.y/max(1.0-xi.y,0.0001));
  return normalize(n+radial*(cos(angle)*t + sin(angle)*cross(n,t)));
}

// Evaluate the entire ship at the secondary intersection, including
// self-luminous instruments, the observation windows and direct lighting.
fn bounce(origin: vec3f, dir: vec3f, cone: f32, range: f32) -> vec4f {
  let hit = traceRay(origin, dir, range);
  if (hit.t >= range) { return vec4f(0.035,0.055,0.10,range); }
  let attr = hitAttributes(hit);
  let n = select(attr.normal, -attr.normal, dot(attr.normal,dir)>0.0);
  let p = origin + dir * hit.t;
  let m = getMaterial(p,n,attr.detail,attr.paint,attr.finish,dir,cone*hit.t+0.001,true);
  let diff = m.base*(1.0-m.metal);
  let f0 = mix(vec3f(0.04),m.base,m.metal);
  let light = directLight(p,n,-dir,diff,f0,max(m.rough,0.25),1.0);
  let fill = skylight(p,n)*(diff+f0*0.66);
  let rgb = m.emission+fill+light;
  return vec4f(rgb,hit.t);
}

// Estimate the local fill visibility with a single shadow ray. Reservoir
// sampling favours nearby, bright fixtures facing the surface. Jittering
// over the source disc resolves soft shadows from cables and trim.
fn contactShadow(p: vec3f, n: vec3f, pixel: vec2f) -> f32 {
  let cell = lightCell(p);
  let end = cells[cell+1];
  var sum = 0.0;
  var emitter = vec4f(0);
  for (var j=cells[cell]; j<end; j++) {
    let i = cells[j];
    let light = lamps[i].power;
    if (light.w >= 0.0) { continue; }
    let delta = lamps[i].center.xyz-p;
    let d2 = dot(delta,delta);
    let falloff = 1.0 - d2/lamps[i].center.w;
    let nl = dot(delta,n);
    if (falloff<=0.0 || nl<=0.0) { continue; }
    let energy = dot(light.rgb,vec3f(0.28,0.54,0.18))*falloff*falloff;
    let weight = energy*nl*inverseSqrt(d2)/(0.14+d2);
    sum += weight;
    let pick = fract(surfaceHash(pixel+f32(i))+frame.sample*0.618034);
    if (pick*sum < weight) { emitter = vec4f(delta,-light.w); }
  }
  if (emitter.w==0.0) { return 1.0; }
  let xi = sequence(pixel+37.0,vec2f(0.8191725,0.343638));
  let axis = normalize(emitter.xyz);
  let t = normalize(cross(axis,select(vec3f(0,1,0),vec3f(1,0,0),abs(axis.y)>0.9)));
  let a = 6.2831853*xi.x;
  let d = emitter.xyz+emitter.w*sqrt(xi.y)*(t*cos(a)+cross(axis,t)*sin(a));
  // Stop at the near face of the emitter to avoid hitting its own casing.
  let reach = length(d)-emitter.w;
  if (reach < 0.01) { return 1.0; }
  return select(1.0,0.0,occluded(p,normalize(d),reach));
}

struct Rays {
  @location(0) reflection: vec4f,
  @location(1) bounceLight: vec4f,
  @location(2) mist: vec4f,
}

@fragment fn trace(@builtin(position) coord: vec4f) -> Rays {
  let pixel = pixelAt(vec2i(coord.xy));
  let z = textureLoad(depthMap,pixel,0);
  let p = unproject(vec2f(pixel)+0.5,z);
  let d = p-frame.eye;
  let dist = length(d);
  let dir = d/dist;
  let xi = sequence(coord.xy,vec2f(0.754877666,0.569840291));
  let fog = inscatter(dir,dist,select(xi.x,0.5,frame.moving>0.0));
  var result = Rays(vec4f(0,0,0,dist),vec4f(0,0,0,1),vec4f(fog,1));
  if (z>=1.0) { return result; }
  let normal = textureLoad(normalMap,pixel,0);
  let n = normalize(normal.xyz*2.0-1.0);
  let rough = textureLoad(paintMap,pixel,0).w;
  let offset = p + n*(0.0012 + dist*0.00008) - dir*0.0004;
  let width = rough*rough;
  var h = n;
  if (frame.moving==0.0) {
    h = hemisphere(n,xi,0.47*width);
  }
  var r = reflect(dir,h);
  if (dot(r,n)<0.001) { r = reflect(dir,n); }
  let specular = bounce(offset,r,0.003+width*0.07,24.0);
  let cap = mix(6.0,1.35,smoothstep(0.13,0.48,rough));
  result.reflection = vec4f(min(specular.rgb,vec3f(cap)),dist);

  if (frame.moving==0.0) {
    let uv = sequence(coord.yx+53.0,vec2f(0.41421356,0.61803399));
    let outgoing = hemisphere(n,uv,1.0);
    let diffuse = bounce(offset,outgoing,0.16,5.0);
    let visible = smoothstep(0.0,0.44,diffuse.w);
    result.bounceLight = vec4f(min(diffuse.rgb,vec3f(0.72)),visible);
    result.mist.w = contactShadow(offset,n,coord.xy);
  } else {
    result.bounceLight = vec4f(skylight(p,n)*0.55,1);
  }
  return result;
}
