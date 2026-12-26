// What every part of the orbit shares: one projection, one dither, one depth scale.
export struct Scene {
  tones: array<vec4f, 7>,
  // Per belt: how strongly it is highlighted, and its opacity during the flight.
  belts: array<vec4f, 6>,
  // cos and sin of the camera's roll, then of its pitch.
  camera: vec4f,
  size: vec2f,
  center: vec2f,
  // The object's own center. Arden floats above the orbit's.
  object: vec2f,
  home: f32,
  r: f32,
  clock: f32,
  spin: f32,
  far: f32,
  phase: f32,
  twist: f32,
  burst: f32,
  spread: f32,
  build: f32,
  spindle: f32,
  ringFade: f32,
  ambient: f32,
  sweep: f32,
  ringSpread: f32,
  ringHeight: f32,
  rings: f32,
  seed: i32,
  ready: f32,
}

export const TAU = 6.283185307179586;

export fn bayer(p: vec2i) -> f32 {
  let order = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return order[(p.x & 3) + (p.y & 3) * 4];
}

// One of the seven inks, chosen by an ordered dither on the pixel grid.
export fn tone(value: f32, pixel: vec2i) -> i32 {
  return clamp(i32(floor(value * 6.0 + 0.9 - bayer(pixel) / 16.0)), 0, 6);
}

// Nearer is larger, as in the 2D drawing. The clear value of 0 is z = -10.
export fn depthOf(z: f32) -> f32 {
  return (z + 10.0) / 16.0;
}

export fn clip(pixel: vec2f, size: vec2f, z: f32) -> vec4f {
  return vec4f(pixel.x / size.x * 2.0 - 1.0, 1.0 - pixel.y / size.y * 2.0, depthOf(z), 1.0);
}

// A triangle that covers the center of one pixel and no other.
export fn grain(vertex: u32, at: vec2f, size: vec2f, z: f32) -> vec4f {
  let corner = array<vec2f, 3>(vec2f(-0.4, -0.35), vec2f(0.4, -0.35), vec2f(0.0, 0.45));
  // Rounds halves up, as Math.round does.
  return clip(floor(at + 0.5) + 0.5 + corner[vertex], size, z);
}

export fn corner(vertex: u32) -> vec2f {
  let c = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(0, 1), vec2f(0, 1), vec2f(1, 0), vec2f(1, 1));
  return c[vertex];
}

export const NOWHERE = vec4f(2.0, 2.0, 0.0, 1.0);
