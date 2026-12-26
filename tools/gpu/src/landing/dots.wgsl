// Loose spray. It lands on whole pixels, which keeps its grain.
import { Plate, TAU, NOWHERE, corner, clip, round2 } from "./plate.wgsl";
@group(0) @binding(0) var<uniform> plate: Plate;
@group(0) @binding(1) var<storage, read> grains: array<vec4f>;
// Dust round the globe: angle, distance, speed, flux.
@group(0) @binding(2) var<storage, read> haze: array<vec4f>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) power: f32,
}

fn dot2(v: u32, center: vec2f, at: vec2f, side: f32, power: f32) -> Out {
  var out: Out;
  out.power = power;
  out.position = clip(center + round2(at) + corner(v) * side, plate.size);
  if (power == 0.0) { out.position = NOWHERE; }
  return out;
}

@vertex fn vs_haze(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let p = haze[i];
  let r = plate.globeRadius;
  let time = plate.eclipseTime;
  let a = p.x + time * (0.07 + 0.1 * p.z);
  let jet = 0.8 + 0.2 * sin(a * 16.0 + time);
  let distance = r * (1.0 + p.y * jet * (1.3 + plate.energy));
  let strength = 0.55 + 0.45 * cos(a - plate.phase);
  let angle = a + p.y * 0.68;
  return dot2(v, plate.globe, vec2f(cos(angle), sin(angle)) * distance, 1.0,
    plate.eclipse * (0.2 + strength) * (1.0 - p.y) * p.w * (48.0 + 55.0 * plate.energy) * min(1.0, r / 90.0));
}

// Ink jets where the two needles touch the dial.
@vertex fn vs_spray(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let j = i % 1900u;
  let side = select(-1.0, 1.0, i >= 1900u);
  let p = grains[j + select(0u, 1200u, i >= 1900u)];
  let age = fract(p.x / TAU + plate.sprayTime * (0.43 + p.w));
  let r = plate.sprayRadius;
  let distance = age * r * (0.6 + p.z * 0.6 + plate.focus * 0.23);
  let height = (p.y - 0.2 + 0.11 * sin(f32(j) * 8.0)) * sin(age * TAU / 2.0);
  let at = vec2f(
    side * (plate.sprayReach + distance) + p.y * age * r,
    r * (height * (0.7 + plate.focus * 0.45) + 0.2 * age * age),
  );
  return dot2(v, plate.center, at, select(1.0, 2.0, j % 5u == 0u), plate.spray * (1.0 - age) * (64.0 + p.w * 324.0));
}

// The four cardinal points of the instrument.
@vertex fn vs_cardinal(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let r = plate.dial.x;
  let step = f32(i / 4u);
  let reach = r * 0.18;
  if (step >= reach) { return Out(NOWHERE, 0.0); }
  let d = (r * 1.08 + step) * select(-1.0, 1.0, (i & 1u) == 1u);
  return dot2(v, plate.center, select(vec2f(d, 0.0), vec2f(0.0, d), (i & 2u) == 2u), 1.0,
    plate.dial.z * (1.0 - step / reach) * 170.0);
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  return vec4f(in.power, 0.0, 0.0, 0.0);
}
