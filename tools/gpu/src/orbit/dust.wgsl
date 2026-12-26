// Six belts of particles, one for each chapter. Each grain is one pixel.
import { Scene, tone, grain, NOWHERE } from "./scene.wgsl";
@group(0) @binding(0) var<uniform> scene: Scene;
struct Grain { a: f32, distance: f32, belt: f32, speed: f32, light: f32, lift: f32, kick: f32, pad: f32 }
@group(0) @binding(1) var<storage, read> dust: array<Grain>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) value: f32,
  @location(1) @interpolate(flat) opacity: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let p = dust[i];
  let belt = scene.belts[u32(p.belt)];
  let weight = belt.x;
  var out: Out;
  out.position = NOWHERE;
  out.opacity = belt.y;
  if (out.opacity == 0.0) { return out; }
  // A future chapter materializes grain by grain before its ring is unlocked.
  if (p.belt + p.kick > scene.rings && p.kick >= weight * weight) { return out; }
  let a = p.a + scene.clock * p.speed + scene.spin * 2.0 + scene.burst * p.kick
    + scene.sweep * (0.76 + p.kick * 1.6);
  let x = cos(a) * p.distance;
  let z = sin(a) * p.distance;
  let y = z * scene.camera.z + p.lift;
  let size = scene.r * (1.0 + scene.ringSpread * p.kick);
  let at = scene.center + vec2f(
    (x * scene.camera.x - y * scene.camera.y) * size,
    (x * scene.camera.y + y * scene.camera.x) * size + (p.light - 0.6) * scene.ringHeight,
  );
  // The dark core widens slightly behind the planet. The penumbra spreads much
  // faster, so the outer rings return to sunlight gradually.
  let along = 0.73 * x - 0.684 * z;
  let across = abs(0.684 * x + 0.73 * z);
  let core = 0.44 + 0.05 * along;
  let penumbra = 0.54 + 0.46 * along;
  let edge = select(1.0, clamp((across - core) / penumbra, 0.0, 1.0), along > 0.0);
  let sun = 0.15 + 0.85 * edge * edge * (3.0 - 2.0 * edge);
  out.value = sun * (p.light * scene.ambient + 0.68 * weight);
  out.position = grain(v, at, scene.size, z * scene.camera.w);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  return vec4f(scene.tones[tone(in.value, vec2i(in.position.xy))].rgb, 1.0) * in.opacity;
}
