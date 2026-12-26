// A drawn mark or a line of type, as it stands in its 2D canvas.
@group(0) @binding(0) var<uniform> strength: f32;
@group(0) @binding(1) var ink: texture_2d<f32>;

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
  return vec4f(f32(v & 1u) * 4.0 - 1.0, f32(v >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  return textureLoad(ink, vec2i(position.xy), 0) * strength;
}
