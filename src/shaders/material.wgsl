// The two decks share Deep Space's packed paint, alloy and instrument atlases.
// All distances (including the ray footprint used for mip selection) are metres.
struct Material {
  base: vec3f,
  metal: f32,
  normal: vec3f,
  rough: f32,
  emission: vec3f,
  opacity: f32,
}

fn surfaceHash(cell: vec2f) -> f32 {
  var h = fract(cell.xyx * 0.1031);
  h += vec3f(dot(h, h.yzx + vec3f(33.33)));
  return fract((h.x + h.y) * h.z);
}

fn skyClouds(st: vec2f) -> f32 {
  var q = st;
  var cloud = 0.0;
  var weight = 0.51;
  for (var i = 0; i < 6; i++) {
    let tile = floor(q);
    let f = smoothstep(vec2f(0), vec2f(1), fract(q));
    let lo = mix(surfaceHash(tile), surfaceHash(tile + vec2f(1, 0)), f.x);
    let hi = mix(surfaceHash(tile + vec2f(0, 1)), surfaceHash(tile + vec2f(1)), f.x);
    cloud += weight * mix(lo, hi, f.y);
    q = mat2x2f(1.73, -1.13, 1.13, 1.73) * q;
    weight *= 0.5;
  }
  return cloud;
}

// Intersect the unit sphere with a lattice of tiny Gaussian emitters. Using
// the full direction avoids seams and pinched stars in the skylights.
fn starField(d: vec3f, density: f32, radius: f32) -> vec3f {
  let p = d * density;
  let tile = floor(p);
  var h = fract(tile * vec3f(0.1031, 0.1030, 0.0973));
  h += vec3f(dot(h, h.yzx + vec3f(33.33)));
  let jitter = fract((h.xxy + h.yzz) * h.zyx);
  let delta = fract(p) - vec3f(0.21) - jitter * 0.58;
  let r2 = dot(delta, delta);
  let seed = fract((h.y + h.x) * h.y);
  let intensity = seed * seed * seed;
  let tint = mix(vec3f(0.38, 0.67, 1.0), vec3f(1.0, 0.57, 0.26), pow(fract(seed * 17.7), 4.0));
  let core = exp(-r2 / (radius * radius));
  let halo = 0.045 * exp(-r2 * 34.0);
  return tint * (core + halo) * intensity * intensity;
}

fn spaceSky(d: vec3f) -> vec3f {
  let stars = starField(d, 196.0, 0.112) * 2.6
            + starField(d, 83.0, 0.096) * 5.2
            + starField(d, 37.0, 0.079) * 8.5;
  if (isGallery()) {
    let q = vec2f(d.x + 0.56 * d.z, d.y - 0.42 * d.z);
    let dust = skyClouds(q * 4.6 + vec2f(7.1, 3.9));
    let latitude = dot(d, vec3f(0.31, 0.91, -0.247)) + 0.61 * (dust - 0.5);
    let band = exp(-4.2 * abs(latitude));
    let lane = 1.0 - 0.72 * exp(-32.0 * abs(latitude + 0.06));
    let mist = dust * dust * dust * dust * (0.21 + 1.9 * band) * lane;
    let tint = mix(vec3f(0.39, 0.12, 0.56), vec3f(0.016, 0.4, 1.0), smoothstep(0.27, 0.77, dust));
    return vec3f(0.003, 0.005, 0.019) + mist * tint + stars * (1.25 + 0.65 * band);
  }

  // Low orbit over the night side. On a sphere one unit from the eye the
  // dot product at tangency is sqrt(1 - radius^2). The near root gives the
  // foreshortening of cloud banks as they recede into the atmosphere.
  let center = normalize(vec3f(0.132, -0.915, -0.381));
  let sun = normalize(vec3f(-0.012, -0.017, -1.0));
  let axis = dot(d, center);
  let limb = 0.398;
  let altitude = limb - axis;
  let separation = length(d - sun);
  let dawn = exp(-separation * 38.0);
  let haze = mix(vec3f(0.024, 0.29, 1.0), vec3f(1.0, 0.39, 0.082), dawn);
  var sky = vec3f(0.004, 0.006, 0.019);
  if (altitude > 0.0) {
    sky += stars * smoothstep(0.001, 0.014, altitude);
    let disk = 16.0 * (1.0 - smoothstep(0.0037, 0.0045, separation));
    sky += vec3f(1.0, 0.72, 0.38) * (disk + 4.8 * exp(-separation * 215.0));
  } else {
    let hit = d * (axis - sqrt(max(0.0, axis * axis - limb * limb))) - center;
    let uv = hit.xz + hit.y * vec2f(-0.31, 0.61);
    let cloud = smoothstep(0.39, 0.8, skyClouds(uv * 32.0));
    let twilight = exp(altitude * 9.0);
    sky += twilight * (vec3f(0.029, 0.11, 0.25) + cloud * vec3f(0.32, 0.45, 0.69));
    sky += dawn * twilight * vec3f(0.91, 0.34, 0.14) * (0.14 + cloud);
  }
  let air = 1.32 * exp(-abs(altitude) * 340.0) + 0.18 * exp(-abs(altitude) * 72.0);
  return sky + haze * air * (1.0 + 1.65 * dawn);
}

// Faint patches of skin oil soften reflections on glass and enamel within
// arm's reach. Fade out the ridges before they alias at walking distance.
fn fingerOil(plane: vec2f, width: f32) -> f32 {
  let cell = plane * vec2f(7.2, 6.4);
  let seed = surfaceHash(floor(cell));
  let offset = fract(cell) - vec2f(0.5) + (vec2f(seed, fract(seed * 13.0)) - vec2f(0.5)) * 0.52;
  var tip = mat2x2f(0.88, 0.475, -0.475, 0.88) * offset * vec2f(11.0, 7.8);
  tip.y += 0.19 * tip.x * tip.x;
  let ridge = length(tip - vec2f(0.22, -0.27)) + 0.15 * tip.y;
  let ridges = cos(ridge * 65.0) * (1.0 - smoothstep(0.00032, 0.0009, width));
  return smoothstep(0.6, 0.82, seed) * (1.0 - smoothstep(0.58, 1.0, length(tip))) * (0.63 + 0.28 * ridges);
}

// Lightweight secondary-bounce material evaluator: avoids dragging triplanar
// alloy, finger oil, decals, markings, and wear code into the ray bounce shader.
fn getSecondaryMaterial(n: vec3f, detail: vec3f, paint: vec4f, finish: vec4f,
                        rayDir: vec3f, footprint: f32) -> Material {
  let kind = u32(finish.b * 255.0 + 0.5);
  let gain = 16.0 * paint.a * paint.a;
  let base = paint.rgb * paint.rgb;
  var m = Material(base, finish.r, n, finish.g, base * gain, 1.0);
  if (kind == 5u) {
    return Material(vec3f(0.0), 0.0, n, 0.13, spaceSky(rayDir), 1.0);
  }
  if (kind == 3u) {
    let width = footprint * inverseSqrt(max(abs(dot(rayDir, n)), 0.08));
    let lod = log2(max(1.0, width * 700.0));
    let pixel = textureSampleLevel(displays, linearRepeat, detail.xy, clamp(lod - 1.5, 0.0, 3.4)).rgb;
    let lines = sin(detail.y * 6433.982) * (1.0 - smoothstep(0.00036, 0.0011, width));
    m.emission = pixel * pixel * gain * (1.68 + 0.24 * lines);
    if (isGallery()) {
      let peak = max(max(m.emission.r, m.emission.g), m.emission.b);
      m.emission = mix(m.emission, vec3f(0.33, 0.78, 1.4) * peak, 0.58) * 0.93;
    }
    m.base = vec3f(0.004, 0.008, 0.012);
  }
  return m;
}

fn getMaterial(p: vec3f, n: vec3f, detail: vec3f, paint: vec4f, finish: vec4f,
               rayDir: vec3f, footprint: f32, secondary: bool) -> Material {
  let kind = u32(finish.b * 255.0 + 0.5);
  let gain = 16.0 * paint.a * paint.a;
  let base = paint.rgb * paint.rgb;
  var m = Material(base, finish.r, n, finish.g, base * gain, 1.0);

  if (kind == 5u) {
    return Material(vec3f(0.0), 0.0, n, 0.13, spaceSky(rayDir), 1.0);
  }
  if (secondary && kind != 3u) {
    return m;
  }

  // A geometric mean of the projected footprint axes keeps lettering and
  // brushed metal in focus at grazing angles without screen derivatives.
  let width = footprint * inverseSqrt(max(abs(dot(rayDir, n)), 0.08));
  let lod = log2(max(1.0, width * 700.0));
  let plane = select(select(p.xy, p.zy, abs(n.x) > abs(n.z)), p.xz, abs(n.y) > 0.7);
  var oil = 0.0;
  if (!secondary && p.y > 0.57 && p.y < 2.24 && (kind == 3u || gain == 0.0)) {
    oil = fingerOil(plane, width) * select(1.0, 0.45, isGallery());
  }

  if (kind == 3u) {
    let pixel = textureSampleLevel(displays, linearRepeat, detail.xy, clamp(lod - 1.5, 0.0, 3.4)).rgb;
    let lines = sin(detail.y * 6433.982) * (1.0 - smoothstep(0.00036, 0.0011, width));
    m.emission = pixel * pixel * gain * (1.68 + 0.24 * lines);
    if (isGallery()) {
      let peak = max(max(m.emission.r, m.emission.g), m.emission.b);
      m.emission = mix(m.emission, vec3f(0.33, 0.78, 1.4) * peak, 0.58) * 0.93;
    }
    m.base = vec3f(0.004, 0.008, 0.012) + vec3f(0.006 * oil);
    m.rough += 0.19 * oil;
    return m;
  }
  if (kind == 4u || kind == 6u) {
    let printLod = clamp(log2(max(1.0, width * 1540.0)), 0.0, 4.0);
    var ink: vec4f;
    if (kind == 4u) {
      ink = textureSampleLevel(decals, linearRepeat, detail.xy, printLod);
    } else {
      ink = textureSampleLevel(markings, linearRepeat, detail.xy, printLod);
    }
    let grain = textureSampleLevel(alloy, linearRepeat, plane * 0.69, lod).b;
    m.opacity = select(0.0, 1.0, ink.a >= 0.4 && grain > 0.31 && grain < 0.81);
    m.base = ink.rgb * ink.rgb * (grain + 0.58);
    m.emission = 0.012 * m.base;
    return m;
  }
  if (kind == 2u) {
    // Staggered perforations fall back to average coverage in the distance.
    var st = plane / 0.016;
    st.x += fract(floor(st.y) * 0.5);
    let radius = length(fract(st) - vec2f(0.5));
    let distant = smoothstep(0.0024, 0.0055, width);
    m.opacity = select(0.0, 1.0, radius >= 0.30 || distant > 0.5);
    m.base *= mix(0.12 + 0.88 * smoothstep(0.28, 0.4, radius), 0.56, distant);
    return m;
  }
  if (gain > 0.0) {
    return m;
  }

  // Triplanar alloy. RG encodes the bump slope, B the tarnish and A the
  // roughness. The projection stays continuous over elbows and bevels.
  let q = p * 0.69;
  let n2 = n * n;
  let n8 = n2 * n2 * n2 * n2;
  let w = n8 / max(0.0001, n8.x + n8.y + n8.z);
  var dirt = vec4f(0.0);
  var bump = vec3f(0.0);
  if (w.x > 0.001) {
    let tx = textureSampleLevel(alloy, linearRepeat, q.zy, lod);
    dirt += w.x * tx;
    bump += w.x * vec3f(0.0, tx.g - 0.5, tx.r - 0.5);
  }
  if (w.y > 0.001) {
    let ty = textureSampleLevel(alloy, linearRepeat, q.xz, lod);
    dirt += w.y * ty;
    bump += w.y * vec3f(ty.r - 0.5, 0.0, ty.g - 0.5);
  }
  if (w.z > 0.001) {
    let tz = textureSampleLevel(alloy, linearRepeat, q.xy, lod);
    dirt += w.z * tz;
    bump += w.z * vec3f(tz.r - 0.5, tz.g - 0.5, 0.0);
  }
  let deck = (1.0 - smoothstep(0.014, 0.035, abs(p.y))) * max(0.0, n.y);
  let brushUV = mat2x2f(0.997, 0.077, -0.077, 0.997) * plane * vec2f(3.8, 0.39);
  let brush = textureSampleLevel(alloy, linearRepeat, brushUV, lod + 0.65).b;
  if (isGallery()) {
    // Lacquered panels and bare brushed alloy, with polished sole plates.
    m.base *= 1.0 + 0.43 * (dirt.b - 0.5) + 0.32 * (brush - 0.5) * m.metal;
    m.rough += (dirt.a - 0.5) * mix(0.15, 0.14, deck) + 0.08 * (brush - 0.5) - deck * 0.074;
    bump *= mix(0.105, 0.050, deck);
  } else {
    // The second-largest local extent picks out edges of individual parts,
    // even after batching. Chips expose the substrate of painted metal.
    let extent = abs(detail * 2.0 - vec3f(1));
    let rim = max(min(extent.x, extent.y), min(max(extent.x, extent.y), extent.z));
    let edge = smoothstep(0.91, 1.0, rim);
    let rub = smoothstep(0.59, 0.73, brush) * smoothstep(0.38, 0.61, dirt.a);
    let scratch = max(smoothstep(0.65, 0.85, dirt.b), rub);
    let chips = smoothstep(0.60, 0.74, dirt.b + 0.2 * edge - 0.12 * dirt.a);
    let wear = min(1.0, chips + 0.38 * scratch) * smoothstep(0.2, 0.47, m.metal);
    m.base = mix(m.base, vec3f(0.31, 0.295, 0.28), wear);
    m.metal = mix(m.metal, 0.87, wear);
    m.rough = mix(m.rough, 0.22, wear);
    let oxide = smoothstep(0.57, 0.79, 1.0 - dirt.b + 0.12 * edge + 0.077 * dirt.a);
    m.base *= mix(vec3f(1), vec3f(0.49, 0.43, 0.37), oxide);
    let polish = deck * smoothstep(0.45, 0.66, brush + dirt.b * 0.09);
    m.base *= max(0.12, 1.0 + (dirt.b - 0.5) * mix(1.55, 2.8, deck) + 0.12 * polish);
    m.rough += 0.15 * oxide - 0.057 * rub - 0.09 * polish + mix(0.34, 0.49, deck) * (dirt.a - 0.5);
    bump *= mix(0.32, 0.57, deck);
  }
  m.normal = normalize(n + bump);
  m.rough = clamp(m.rough + 0.17 * oil * dirt.a * 2.0, 0.12, 0.93);
  m.base = min(m.base, vec3f(0.98));
  return m;
}
