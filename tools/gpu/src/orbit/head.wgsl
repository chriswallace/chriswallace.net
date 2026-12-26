// Arden's head: a textured mesh lit at its corners.
import { Scene, clip } from "./scene.wgsl";
struct Pose { yaw: vec2f, pitch: vec2f }
struct Vertex { place: vec4f, rest: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<uniform> pose: Pose;
@group(0) @binding(2) var<storage, read> vertices: array<Vertex>;
@group(0) @binding(3) var<storage, read> faces: array<u32>;
@group(0) @binding(4) var<storage, read> grain: array<u32>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) skin: vec2f,
  @location(1) light: f32,
  @location(2) z: f32,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> Out {
  let id = (faces[v / 2u] >> (16u * (v % 2u))) & 65535u;
  // Position and normal share the first six numbers, the texture has the last two.
  let place = vertices[id].place;
  let rest = vertices[id].rest;
  let c = pose.yaw.x;
  let s = pose.yaw.y;
  let pitch = pose.pitch.x;
  let q = pose.pitch.y;
  let factor = 2.62;
  let depth = place.z * c - place.x * s;
  let at = scene.object + vec2f(
    (place.x * c + place.z * s) * scene.r * factor,
    (place.y * q + depth * pitch) * scene.r * factor - scene.r * 0.065,
  );
  let nx = place.w * c + rest.y * s;
  let ny = rest.x;
  let nz = rest.y * c - place.w * s;
  let key = max(0.0, -0.58 * nx - 0.68 * ny + 0.46 * nz);
  let rim = pow(1.0 - abs(nz), 3.0);
  var out: Out;
  out.skin = rest.zw;
  out.light = 0.44 + key * 0.84 + rim * 0.52;
  out.z = (depth * q - place.y * pitch) * factor;
  out.position = clip(at + 0.5, scene.size, out.z);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec2f {
  let t = clamp(vec2u(in.skin), vec2u(0u), vec2u(511u));
  let index = t.y * 512u + t.x;
  let value = (grain[index / 4u] >> (8u * (index % 4u))) & 255u;
  return vec2f(f32(value) * in.light / 220.0, in.z);
}
