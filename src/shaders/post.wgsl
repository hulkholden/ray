@group(0) @binding(0) var linearClamp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var glowA: texture_2d<f32>;
@group(0) @binding(3) var glowB: texture_2d<f32>;
@group(0) @binding(4) var glowC: texture_2d<f32>;
@group(0) @binding(5) var glowD: texture_2d<f32>;
@group(0) @binding(6) var glowE: texture_2d<f32>;
@group(0) @binding(7) var<uniform> grade: vec4f;

struct Varying {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn vertex(@builtin(vertex_index) i: u32) -> Varying {
  let uv = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0;
  return Varying(vec4f(uv*vec2f(2,-2)+vec2f(-1,1),0,1),uv);
}

@fragment fn mip(v: Varying) -> @location(0) vec4f {
  return textureSampleLevel(src,linearClamp,v.uv,0);
}

fn tap(uv: vec2f, highlight: bool) -> vec3f {
  let c = textureSampleLevel(src,linearClamp,uv,0).rgb;
  let hot = smoothstep(0.32,1.25,max(max(c.r,c.g),c.b));
  return select(c,c*hot,highlight);
}

fn reduce(uv: vec2f, highlight: bool) -> vec4f {
  let stepUV = 1.0/vec2f(textureDimensions(src));
  let u = vec2f(stepUV.x,0);
  let v = vec2f(0,stepUV.y);
  let near = tap(uv+u+v,highlight)+tap(uv+u-v,highlight)+tap(uv-u+v,highlight)+tap(uv-u-v,highlight);
  let far = tap(uv+2.0*u,highlight)+tap(uv-2.0*u,highlight)+tap(uv+2.0*v,highlight)+tap(uv-2.0*v,highlight);
  return vec4f(near*0.15+far*0.06+tap(uv,highlight)*0.16,1);
}

@fragment fn bright(v: Varying) -> @location(0) vec4f { return reduce(v.uv,true); }
@fragment fn blur(v: Varying) -> @location(0) vec4f { return reduce(v.uv,false); }

fn film(c: vec3f) -> vec3f {
  let lum = dot(c,vec3f(0.2126,0.7152,0.0722));
  let x = max(c-0.0018,vec3f(0)) * mix(vec3f(0.91,1.01,1.09),vec3f(1.03,0.99,0.95),smoothstep(0.025,0.48,lum));
  let stock = (x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14);
  return pow(saturate(stock),vec3f(0.457));
}

// Follow the local edge tangent for a single-sample preview. After the
// camera settles the true subpixel coverage replaces this spatial filter.
fn preview(uv: vec2f, pixel: vec2f, center: vec3f) -> vec3f {
  let u = vec2f(pixel.x,0.0);
  let v = vec2f(0.0,pixel.y);
  let luma = vec3f(0.27,0.59,0.14);
  let n = dot(textureSampleLevel(src,linearClamp,uv-v,0).rgb,luma);
  let s = dot(textureSampleLevel(src,linearClamp,uv+v,0).rgb,luma);
  let w = dot(textureSampleLevel(src,linearClamp,uv-u,0).rgb,luma);
  let e = dot(textureSampleLevel(src,linearClamp,uv+u,0).rgb,luma);
  let c = dot(center,luma);
  let hi = max(max(n,s),max(e,w));
  let lo = min(min(n,s),min(e,w));
  let contrast = max(hi,c)-min(lo,c);
  if (contrast<max(0.012,0.2*hi)) { return center; }
  let edge = vec2f(n-s,e-w);
  let d = edge * pixel / (max(abs(edge.x),abs(edge.y))+0.001);
  let a = textureSampleLevel(src,linearClamp,uv+d*0.54,0).rgb;
  let b = textureSampleLevel(src,linearClamp,uv-d*0.54,0).rgb;
  let blend = smoothstep(0.08,0.8,abs(0.25*(n+s+e+w)-c)/contrast);
  return mix(center,0.5*(a+b),0.27+0.45*blend);
}

@fragment fn present(v: Varying) -> @location(0) vec4f {
  let uv = v.uv;
  let q = uv-0.5;
  let radial = dot(q,q);
  let size = vec2f(textureDimensions(src));
  var c = textureSampleLevel(src,linearClamp,uv,0).rgb;
  if (grade.z > 0.0) { c = preview(uv,1.0/size,c); }
  let tight = textureSampleLevel(glowA,linearClamp,uv,0).rgb*0.145+
              textureSampleLevel(glowB,linearClamp,uv,0).rgb*0.12;
  let wide = textureSampleLevel(glowC,linearClamp,uv,0).rgb*0.168+
             textureSampleLevel(glowD,linearClamp,uv,0).rgb*0.235+
             textureSampleLevel(glowE,linearClamp,uv,0).rgb*0.31;
  var flare = vec3f(0);
  for (var i=1; i<=4; i++) {
    let d = vec2f(0.006*size.y/size.x*f32(i*i),0);
    flare += (textureSampleLevel(glowC,linearClamp,uv+d,0).rgb+
              textureSampleLevel(glowC,linearClamp,uv-d,0).rgb)/f32(i);
  }
  let bloom = tight*0.24+wide*vec3f(0.26,0.228,0.226)+flare*vec3f(0.003,0.0035,0.0045);
  let rgb = film((c+grade.y*bloom)*(grade.x*(1.12-radial*1.39)));
  let grain = fract(52.982*fract(dot(v.position.xy,vec2f(0.06711,0.00584))))-0.5;
  return vec4f(rgb+vec3f(0.008,0.01,0.019)+grain*0.01,1);
}
