// The first instance selects a layer of the static spotlight atlas.
@vertex fn shadow(@location(0) p: vec3f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f {
  return lampProj[i].projectionView * vec4f(p, 1.0);
}
