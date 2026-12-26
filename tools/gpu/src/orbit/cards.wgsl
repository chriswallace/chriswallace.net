// The pixel art on the two screens: cards that turn, slide and overlap.
import { Scene, clip, corner } from "./scene.wgsl";
struct View { x: vec4f, y: vec4f, z: vec4f }
struct Card {
  at: vec4f, // x, y, z, angle
  step: vec4f, // across, down, flip, trimmed to the TV's screen
  pin: vec4f, // the art's own point that sits at `at`, then its size
  art: vec4f, // where its tones start
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<uniform> view: View;
@group(0) @binding(2) var<storage, read> cards: array<Card>;
@group(0) @binding(3) var<storage, read> art: array<f32>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) texel: vec2f,
  @location(1) local: vec2f,
  @location(2) z: f32,
  @location(3) @interpolate(flat) id: u32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let card = cards[i];
  let scale = scene.r / 16.0;
  let texel = corner(v) * card.pin.zw;
  let across = (texel.x - card.pin.x) * card.step.x * card.step.z;
  let down = (texel.y - card.pin.y) * card.step.y;
  let c = cos(card.at.w);
  let s = sin(card.at.w);
  let a = across * c - down * s;
  let b = across * s + down * c;
  let world = vec3f(card.at.x + a, card.at.y + b, card.at.z);
  var out: Out;
  out.texel = texel;
  out.local = world.xy;
  let p = view.x.xyz * world.x + view.y.xyz * world.y + view.z.xyz * world.z;
  out.z = p.z / 16.0;
  out.id = i;
  out.position = clip(scene.object + p.xy * scale + 0.5, scene.size, out.z);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec2f {
  let card = cards[in.id];
  if (card.step.w > 0.0 && (abs(in.local.x) > 14.0 || in.local.y < -8.5 || in.local.y > 7.75)) { discard; }
  let size = vec2i(card.pin.zw);
  let texel = clamp(vec2i(floor(in.texel)), vec2i(0), size - 1);
  let value = art[i32(card.art.x) + texel.y * size.x + texel.x];
  if (value < 0.0) { discard; }
  return vec2f(value, in.z);
}
