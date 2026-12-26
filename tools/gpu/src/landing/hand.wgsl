// The engraved hand and its compass, cut into the parts that move.
import { corner, clip } from "./plate.wgsl";
struct Piece {
  // Where the print's own axes land on the sheet, in pixels.
  across: vec2f,
  down: vec2f,
  origin: vec2f,
  size: vec2f,
  sheet: vec2f,
  power: f32,
  pad: f32,
}
@group(0) @binding(0) var<uniform> piece: Piece;
@group(0) @binding(1) var print: texture_2d<f32>;
@group(0) @binding(2) var smooth_: sampler;

struct Out { @builtin(position) position: vec4f, @location(0) uv: vec2f }

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> Out {
  let uv = corner(v);
  let p = uv * piece.size;
  return Out(clip(piece.origin + piece.across * p.x + piece.down * p.y, piece.sheet), uv);
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let ink = textureSampleBias(print, smooth_, in.uv, -0.5);
  if (ink.a == 0.0) { return vec4f(0.0); }
  // #dividers' own filter in site.css: grayscale, contrast, brightness, sepia.
  var c = vec3f(dot(ink.rgb / ink.a, vec3f(0.2126, 0.7152, 0.0722)));
  c = clamp((c - 0.5) * 1.04 + 0.5, vec3f(0.0), vec3f(1.0)) * 0.82;
  let sepia = c.x * vec3f(1.351, 1.203, 0.937);
  c = clamp(mix(c, sepia, 0.08), vec3f(0.0), vec3f(1.0));
  return vec4f(c * ink.a, ink.a) * piece.power;
}
