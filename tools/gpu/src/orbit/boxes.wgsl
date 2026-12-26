// The keepsakes built origin boxes: three visible faces for each, in a 32-unit space.
import { Scene, clip, corner } from "./scene.wgsl";
struct View { x: vec4f, y: vec4f, z: vec4f }
struct Box { at: vec4f, size: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<uniform> view: View;
@group(0) @binding(2) var<storage, read> boxes: array<Box>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) z: f32,
  @location(1) @interpolate(flat) light: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let part = boxes[i / 3u];
  let k = i % 3u;
  let scale = scene.r / 16.0;
  let axes = array<vec3f, 3>(view.x.xyz, view.y.xyz, view.z.xyz);
  var size = part.size.xyz;
  var origin = part.at.xyz;
  let near = axes[k].z > 0.0;
  if (near) { origin[k] += size[k]; }
  size[k] = 0.0;
  let at = corner(v);
  origin[(k + 1u) % 3u] += size[(k + 1u) % 3u] * at.x;
  origin[(k + 2u) % 3u] += size[(k + 2u) % 3u] * at.y;
  let p = axes[0] * origin.x + axes[1] * origin.y + axes[2] * origin.z;
  let lights = array<f32, 3>(select(0.77, 0.48, near), 1.21, 0.96);
  var out: Out;
  out.z = p.z / 16.0;
  out.light = part.at.w * lights[k];
  // The 2D drawing samples at whole pixels, the GPU at their middles.
  out.position = clip(scene.object + p.xy * scale + 0.5, scene.size, out.z);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec2f {
  let p = floor(in.position.xy) - scene.object;
  return vec2f(in.light - (p.x + p.y) / (scene.r / 16.0 * 126.0), in.z);
}
