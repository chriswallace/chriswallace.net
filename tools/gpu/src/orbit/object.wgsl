// Sets the drawn object among the stars and rings. At rest, or while it is being
// laid down, every pixel stays where it was drawn. In a turn each one follows its
// own path, so the same drawing becomes a cloud of particles.
import { Scene, tone, bayer, clip, grain, depthOf, corner, NOWHERE } from "./scene.wgsl";
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var drawn: texture_2d<f32>;

@vertex fn vs_whole(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
  return clip(corner(v) * scene.size, scene.size, 0.0);
}

struct Whole { @location(0) color: vec4f, @builtin(frag_depth) depth: f32 }

@fragment fn fs_whole(@builtin(position) position: vec4f) -> Whole {
  let pixel = vec2i(position.xy);
  let object = textureLoad(drawn, pixel, 0).xy;
  if (object.y < -15.0) { discard; }
  var value = object.x;
  if (scene.build < 1.0) {
    // Lay the object down from the bottom up, a dithered layer at a time, with a
    // lit edge where it is being laid, like a print being pulled.
    let height = clamp((scene.center.y + scene.r * 1.15 - f32(pixel.y)) / (scene.r * 2.3), 0.0, 1.0);
    let level = height * 0.82 + bayer(pixel) / 16.0 * 0.18;
    if (level > scene.build || scene.build == 0.0) { discard; }
    if (scene.build - level < 0.035) { value += 0.55; }
  }
  return Whole(vec4f(scene.tones[tone(value, pixel)].rgb, 1.0), depthOf(object.y));
}

struct Loose {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) value: f32,
}

@vertex fn vs_loose(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Loose {
  let reach = i32(ceil(scene.r * 1.7));
  let side = 2 * reach + 1;
  let d = vec2i(i32(i) % side, i32(i) / side) - reach;
  let pixel = vec2i(scene.center) + d;
  var out: Loose;
  out.position = NOWHERE;
  if (any(pixel < vec2i(0)) || any(pixel >= vec2i(scene.size))) { return out; }
  let object = textureLoad(drawn, pixel, 0).xy;
  if (object.y < -15.0) { return out; }
  // Seed once per turn so each pixel follows one path throughout the exchange.
  let key = (bitcast<u32>(d.x + d.y * 4099) * 0x9e3779b1u) ^ bitcast<u32>(scene.seed);
  let hash = (key ^ (key >> 16u)) * 0x45d9f3bu;
  let group = (key ^ (hash >> 16u)) & 255u;
  let dissolve = pow(scene.phase, 4.0);
  if (f32(group) < dissolve * 177.0) { return out; }
  let t = f32(group) / 255.0;
  let expansion = max(scene.phase * 0.84, scene.burst * 2.6);
  let angle = scene.twist * (0.42 + 1.32 * t) + scene.burst * t;
  let scale = (1.0 - dissolve) * (1.0 + expansion * t * t);
  let a = cos(angle) * scale;
  let b = sin(angle) * scale;
  let drift = pow(scene.phase, 3.0) * scene.r * 1.8 / 255.0;
  let kick = drift * (0.5 + f32(key >> 24u) / 510.0);
  let sx = f32(i32(hash & 255u) - i32((hash >> 8u) & 255u)) * kick;
  let sy = f32(i32((hash >> 16u) & 255u) - i32(hash >> 24u)) * kick * 0.8;
  let perspective = 1.0 / (1.0 - 0.18 * object.y * scene.phase);
  let p = vec2f(d);
  let c = scene.camera.x;
  let s = scene.camera.y;
  let at = scene.center + vec2f(
    (p.x * a - p.y * b) * perspective + sx * c - sy * s,
    (p.y * a + p.x * b) * perspective + sx * s + sy * c,
  );
  out.value = object.x + (0.76 - object.x) * dissolve;
  out.position = grain(v, at, scene.size, object.y);
  return out;
}

@fragment fn fs_loose(in: Loose) -> @location(0) vec4f {
  return vec4f(scene.tones[tone(in.value, vec2i(in.position.xy))].rgb, 1.0);
}
