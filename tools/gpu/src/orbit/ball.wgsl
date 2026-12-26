// The baseball: one continuous seam, looked up on a unit sphere.
import { Scene, clip, depthOf, corner } from "./scene.wgsl";
struct Pose { yaw: vec2f, pitch: vec2f }
struct Stitch { along: vec4f, across: vec4f }
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<uniform> pose: Pose;
@group(0) @binding(2) var<storage, read> nearest: array<u32>;
@group(0) @binding(3) var<storage, read> stitches: array<Stitch>;

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
  let middle = floor(scene.object + 0.5);
  let reach = ceil(scene.r) + 1.0;
  return clip(middle + mix(vec2f(-reach), vec2f(reach + 1.0), corner(v)), scene.size, 0.0);
}

struct Out { @location(0) object: vec2f, @builtin(frag_depth) depth: f32 }

@fragment fn fs_main(@builtin(position) position: vec4f) -> Out {
  let p = (floor(position.xy) - floor(scene.object + 0.5)) / scene.r;
  let flat2 = dot(p, p);
  if (flat2 > 1.0) { discard; }
  let z = sqrt(max(0.0, 1.0 - flat2));
  // The light stays above the viewer's left shoulder as the ball rolls.
  let key = max(0.0, 0.2 - 0.48 * p.x - 0.53 * p.y + 0.42 * z);
  let rim = 1.0 - z;
  var light = 0.32 + 0.76 * key + 0.34 * rim * rim * rim;
  let turned = p.y * pose.yaw.x - p.x * pose.yaw.y;
  let ball = vec3f(
    p.x * pose.yaw.x + p.y * pose.yaw.y,
    turned * pose.pitch.y - z * pose.pitch.x,
    turned * pose.pitch.x + z * pose.pitch.y,
  );
  let cell = vec3u(floor((ball + 1.0) * 15.0 + 0.5));
  let index = cell.x + 32u * cell.y + 1024u * cell.z;
  let id = (nearest[index / 4u] >> (8u * (index % 4u))) & 255u;
  if (id > 0u) {
    let stitch = stitches[id];
    let across = abs(dot(ball, stitch.across.xyz));
    if (across < 0.082) {
      let phase = (dot(ball, stitch.along.xyz) + across * 0.62) / stitch.along.w;
      let strand = abs(phase - floor(phase + 0.5));
      light *= 1.0 - 0.82 * max(0.0, 1.0 - 45.0 * across);
      if (strand < 0.16) { light *= 0.23 - strand; } else if (strand < 0.23) { light *= 0.7; }
    }
  }
  return Out(vec2f(light, z), depthOf(z));
}
