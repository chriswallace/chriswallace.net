// Small squares of ink. Their edges fall between pixels, so each pixel takes the
// share that it covers, and a fleck slides instead of stepping.
struct Sheet { color: vec4f, size: vec2f, pad: vec2f }
@group(0) @binding(0) var<uniform> sheet: Sheet;
// Left, top, side, opacity.
@group(0) @binding(1) var<storage, read> flecks: array<vec4f>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) fleck: vec4f,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let fleck = flecks[i];
  let c = vec2f(f32((0x32u >> v) & 1u), f32((0x2cu >> v) & 1u));
  let low = floor(fleck.xy);
  let high = ceil(fleck.xy + fleck.z);
  let at = mix(low, high, c);
  return Out(vec4f(at.x / sheet.size.x * 2.0 - 1.0, 1.0 - at.y / sheet.size.y * 2.0, 0.0, 1.0), fleck);
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let pixel = floor(in.position.xy);
  let covered = clamp(min(pixel + 1.0, in.fleck.xy + in.fleck.z) - max(pixel, in.fleck.xy), vec2f(0.0), vec2f(1.0));
  return vec4f(sheet.color.rgb, 1.0) * covered.x * covered.y * in.fleck.w;
}
