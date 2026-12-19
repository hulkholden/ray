struct Frame {
  projectionView: mat4x4f,
  inversePV: mat4x4f,
  eye: vec3f,
  sample: f32,
  size: vec2f,
  pixelAngle: f32,
  gallery: f32,
  moving: f32,
  stride: f32,
  fog: f32,
  beams: f32,
  rayOffset: vec2f,
  decalRoot: f32,
  pad0: f32,
  bvhMin: vec3f,
  pad1: f32,
  bvhSpan: vec3f,
  pad2: f32,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var linearRepeat: sampler;
@group(0) @binding(2) var alloy: texture_2d<f32>;
@group(0) @binding(3) var displays: texture_2d<f32>;
@group(0) @binding(4) var decals: texture_2d<f32>;
@group(0) @binding(5) var markings: texture_2d<f32>;

fn isGallery() -> bool { return frame.gallery > 0.5; }

@vertex fn fullscreen(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = vec2f(f32(i & 1u), f32(i >> 1u)) * 4.0 - 1.0;
  return vec4f(xy, 0.0, 1.0);
}

fn unproject(pixel: vec2f, z: f32) -> vec3f {
  let clip = (pixel / frame.size - 0.5) * vec2f(2, -2);
  let p = frame.inversePV * vec4f(clip, z, 1.0);
  return p.xyz / p.w;
}

fn partCoords(xy: u32, z: u32) -> vec3f {
  return vec3f(unpack2x16unorm(xy), unpack2x16unorm(z).x);
}
