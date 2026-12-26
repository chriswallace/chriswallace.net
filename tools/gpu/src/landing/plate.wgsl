// The opening's instrument. Everything on it adds light to one sheet, so crossings
// brighten like overlapping phosphor, and the sheet is developed at the end.
export struct Ring {
  // The ring's two basis vectors on the screen, in pixels.
  across: vec2f,
  down: vec2f,
  lean: f32,
  size: f32,
  brightness: f32,
  phase: f32,
  samples: f32,
  grains: f32,
  flight: f32,
  pad: f32,
}

export struct Plate {
  rings: array<Ring, 8>,
  size: vec2f,
  center: vec2f,
  globe: vec2f,
  // Radius, then strength.
  rays: vec2f,
  // Radius, angle, strength.
  dial: vec4f,
  globeRadius: f32,
  engraving: f32,
  engravingTime: f32,
  progress: f32,
  eclipse: f32,
  eclipseTime: f32,
  phase: f32,
  energy: f32,
  hole: f32,
  perRing: f32,
  sprayRadius: f32,
  sprayReach: f32,
  spray: f32,
  sprayTime: f32,
  focus: f32,
  silver: f32,
}

export const TAU = 6.283185307179586;
export const NOWHERE = vec4f(2.0, 2.0, 0.0, 1.0);

export fn ease(t: f32, start: f32, end: f32) -> f32 {
  let x = clamp((t - start) / (end - start), 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

export fn corner(vertex: u32) -> vec2f {
  let c = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1));
  return c[vertex];
}

export fn clip(pixel: vec2f, size: vec2f) -> vec4f {
  return vec4f(pixel.x / size.x * 2.0 - 1.0, 1.0 - pixel.y / size.y * 2.0, 0.0, 1.0);
}

export fn round2(p: vec2f) -> vec2f {
  return floor(p + 0.5);
}
