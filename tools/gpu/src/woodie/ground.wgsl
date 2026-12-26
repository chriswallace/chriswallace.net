// A painted shadow under the feet: a flat disc with a hard edge.
struct Ground { camera: mat4x4f, at: vec4f, size: vec4f }
@group(0) @binding(0) var<uniform> ground: Ground;

struct Out { @builtin(position) position: vec4f, @location(0) disc: vec2f }

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> Out {
  let c = vec2f(f32((0x32u >> v) & 1u), f32((0x2cu >> v) & 1u)) * 2.0 - 1.0;
  let p = ground.at.xyz + vec3f(c.x * ground.size.x, 0.0, c.y * ground.size.y) * 0.5;
  return Out(ground.camera * vec4f(p, 1.0), c);
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let d = length(in.disc) - 127.0 / 128.0;
  let shade = 0.42 * clamp(0.5 - d / fwidth(d), 0.0, 1.0);
  return vec4f(0.0, 0.0, 0.0, shade);
}
