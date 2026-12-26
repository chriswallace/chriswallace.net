// Moving hairlines. Each sample is split between the four pixels round it, so a line
// glides instead of stepping. One entry point for each kind of line.
import { Plate, Ring, TAU, NOWHERE, ease, corner, clip } from "./plate.wgsl";
@group(0) @binding(0) var<uniform> plate: Plate;
// Loose grains along the rings: angle, offset, height, flux.
@group(0) @binding(1) var<storage, read> grains: array<vec4f>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) offset: vec2f,
  @location(1) @interpolate(flat) power: f32,
}

fn stroke(v: u32, at: vec2f, power: f32) -> Out {
  var out: Out;
  out.offset = corner(v) * 2.0 - 1.0;
  out.power = power;
  out.position = clip(at + 0.5 + out.offset, plate.size);
  if (power == 0.0) { out.position = NOWHERE; }
  return out;
}

fn blank() -> Out {
  return Out(NOWHERE, vec2f(0.0), 0.0);
}

// A point on a ring, dimmer as it goes behind, and hidden there by the globe.
fn project(v: u32, ring: Ring, p: vec2f, flux: f32, lift: f32) -> Out {
  let z = ring.lean * p.y;
  let at = ring.across * p.x + ring.down * p.y + vec2f(0.0, lift);
  if (z < 0.0 && dot(at, at) < plate.hole * plate.hole) { return blank(); }
  return stroke(v, plate.center + at, flux * (1.0 + z * 0.42));
}

@vertex fn vs_rings(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let each = u32(plate.perRing);
  let ring = plate.rings[i / each];
  let j = f32(i % each);
  if (j >= ring.samples) { return blank(); }
  let angle = j / ring.samples * TAU;
  let gleam = 0.55 + 0.45 * cos(angle - ring.phase);
  return project(v, ring, vec2f(cos(angle), sin(angle)), (36.0 + 90.0 * gleam * gleam) * ring.brightness, 0.0);
}

@vertex fn vs_loose(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let r = i / 434u;
  let ring = plate.rings[r];
  let j = i % 434u;
  if (f32(j) >= ring.grains) { return blank(); }
  let p = grains[(j + 379u * r) % 3100u];
  let spray = p.y * (0.38 + 0.35 * plate.energy);
  let angle = p.x + ring.phase - spray * 1.4;
  let d = 1.0 + spray;
  return project(v, ring, vec2f(cos(angle), sin(angle)) * d, (9.0 + p.w * 106.0) * ring.brightness,
    p.z * plate.energy * ring.size * 0.025);
}

// The outer circle, with an inner one that comes and goes round it.
@vertex fn vs_dial(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let r = plate.dial.x;
  let a = f32(i / 2u) / floor(TAU * r * 1.5 + 0.5) * TAU;
  let at = vec2f(cos(a), sin(a)) * r;
  if ((i & 1u) == 0u) { return stroke(v, plate.center + at, plate.dial.z * 41.0); }
  if (sin(a * 8.0 + plate.dial.y * 8.0) <= 0.64) { return blank(); }
  return stroke(v, plate.center + at * 0.98, plate.dial.z * 68.0);
}

@vertex fn vs_divisions(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let r = plate.dial.x;
  let steps = u32(ceil(r * 0.048)) + 1u;
  let id = i / steps;
  let j = f32(i % steps);
  let major = id % 20u == 0u;
  let length = r * select(select(0.012, 0.025, id % 5u == 0u), 0.048, major);
  if (j >= length) { return blank(); }
  let a = f32(id) * TAU / 240.0 + plate.dial.y;
  return stroke(v, plate.center + vec2f(cos(a), sin(a)) * (r * 1.008 + j), plate.dial.z * select(84.0, 166.0, major));
}

@vertex fn vs_rays(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let r = plate.rays.x;
  let steps = u32(ceil(r * 0.37)) + 1u;
  let id = i / steps;
  let odd = f32(id & 1u);
  let a = f32(id) * TAU / 256.0;
  let j = r * 1.18 + f32(i % steps);
  if (j >= r * (1.22 + 0.23 * (0.5 + cos(a * 8.0) * 0.5) + odd * 0.09)) { return blank(); }
  return stroke(v, plate.center + vec2f(cos(a), sin(a)) * j, plate.rays.y * (70.0 + 45.0 * odd));
}

// The globe's edge is traced first, before its lines are swept in.
@vertex fn vs_outline(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let samples = floor(TAU * plate.globeRadius * 1.5 + 0.5);
  if (f32(i) >= samples * ease(plate.progress, 0.0, 0.6)) { return blank(); }
  let a = f32(i) / samples * TAU;
  return stroke(v, plate.globe + vec2f(sin(a), -cos(a)) * plate.globeRadius, 92.0 * plate.engraving);
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let w = max(1.0 - abs(in.offset), vec2f(0.0));
  return vec4f(in.power * w.x * w.y, 0.0, 0.0, 0.0);
}
