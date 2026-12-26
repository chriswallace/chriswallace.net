// Sparse glints. They stay still while the orbital plane rotates.
import { Scene, TAU, tone, grain, NOWHERE } from "./scene.wgsl";
@group(0) @binding(0) var<uniform> scene: Scene;
// x and y across the canvas, its phase, and which pixel of the glint this is.
@group(0) @binding(1) var<storage, read> stars: array<vec4f>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) value: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let star = stars[i];
  let part = i32(star.w);
  let scale = 1.0 - scene.far * (0.12 + star.z * 0.06);
  let at = vec2f(
    scene.center.x + (star.x * scene.size.x - scene.center.x) * scale,
    scene.center.y + (star.y * scene.size.y - scene.home) * scale,
  );
  let h = scene.size.y;
  let fade = min(1.0, min((h - at.y) / (h * 0.22), at.y / (h * 0.14)));
  var out: Out;
  out.position = NOWHERE;
  if (part == 0) {
    let a = fade * (0.22 + 0.17 * sin(scene.clock * 1.3 + star.z));
    out.value = a;
    if (a > 0.09) { out.position = grain(v, at, scene.size, -9.0); }
    return out;
  }
  if (fade < 1.0) { return out; }
  // 1 is the middle; then the four arms, outward.
  var offset = vec2f(0.0);
  out.value = 0.93;
  if (part > 1) {
    let arm = (part - 2) / 4;
    let reach = f32(arm + 1);
    let side = (part - 2) % 4;
    let ways = array<vec2f, 4>(vec2f(0, 1), vec2f(0, -1), vec2f(1, 0), vec2f(-1, 0));
    offset = ways[side] * reach;
    out.value = select(0.74 - reach * 0.2, 0.75 - reach * 0.18, side < 2);
    if (side > 1 && arm == 2) { return out; }
  }
  out.position = grain(v, at + offset, scene.size, -8.0);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  return vec4f(scene.tones[tone(in.value, vec2i(in.position.xy))].rgb, 1.0);
}
