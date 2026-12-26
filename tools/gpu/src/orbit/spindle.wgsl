// The compass divisions round the object: 192 spokes, drawn a pixel at a time.
import { Scene, TAU, tone, grain, NOWHERE } from "./scene.wgsl";
@group(0) @binding(0) var<uniform> scene: Scene;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) value: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let steps = u32(ceil(scene.r * 0.32)) + 1u;
  let spoke = i / steps;
  let a = f32(spoke) * TAU / 192.0;
  let odd = (spoke & 1u) == 1u;
  let end = 1.29 + cos(8.0 * a) * 0.12 + select(0.1, 0.0, odd);
  let j = scene.r * 1.1 + f32(i % steps);
  var out: Out;
  out.position = NOWHERE;
  out.value = scene.spindle * select(0.75, 0.45, odd);
  if (j < scene.r * end) {
    out.position = grain(v, scene.center + vec2f(cos(a), sin(a)) * j, scene.size, -7.0);
  }
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let ink = scene.tones[tone(in.value, vec2i(in.position.xy))].rgb;
  return vec4f(ink, 1.0) * scene.ringFade;
}
