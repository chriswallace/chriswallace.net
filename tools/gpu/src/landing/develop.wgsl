// Turns the light on the sheet into silver ink on charcoal, through the page's dither.
import { Plate } from "./plate.wgsl";
@group(0) @binding(0) var<uniform> plate: Plate;
@group(0) @binding(1) var sheet: texture_2d<f32>;

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
  return vec4f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(position.xy);
  let light = textureLoad(sheet, pixel, 0).x;
  // Half floats leave a trace where hairlines cancel; the 2D sheet is empty there.
  if (light < 0.004) { discard; }
  let order = array<f32, 16>(0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  let grain = (order[(pixel.x & 3) + (pixel.y & 3) * 4] - 7.5) * min(1.75, light * 0.065);
  let level = min(255.0, floor(light + grain));
  if (plate.silver > 0.5) {
    // The ink sits over a changing sky during the push through the dial.
    return vec4f(vec3f(204.0, 202.0, 195.0) / 255.0, 1.0) * level / 255.0;
  }
  let stops = array<vec4f, 4>(vec4f(0, 31, 33, 32), vec4f(62, 77, 78, 75), vec4f(156, 149, 148, 142), vec4f(255, 204, 202, 195));
  var i = 1;
  if (level > 62.0) { i = 2; }
  if (level > 156.0) { i = 3; }
  let f = (level - stops[i - 1].x) / (stops[i].x - stops[i - 1].x);
  return vec4f(floor(mix(stops[i - 1].yzw, stops[i].yzw, f) + 0.5) / 255.0, 1.0);
}
