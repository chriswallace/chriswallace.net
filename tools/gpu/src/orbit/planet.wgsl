// Today's planet: bands of cloud on a sphere, shaded for every pixel it covers.
import { Scene, TAU, clip, depthOf, corner } from "./scene.wgsl";
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read> gas: array<f32>;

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
  let c = scene.camera.x;
  let s = scene.camera.y;
  let across = -p.x * s + p.y * c;
  let lat = across * scene.camera.w - z * scene.camera.z;
  let lon = atan2(p.x * c + p.y * s, z * scene.camera.w + across * scene.camera.z);
  let u = (lon / TAU + scene.spin + scene.twist * 0.23) * 512.0;
  let left = i32(floor(u));
  let row = clamp(i32(floor(128.0 + lat * 128.0)), 0, 255) * 512;
  let a = gas[row + (left & 511)];
  let shade = a + (gas[row + ((left + 1) & 511)] - a) * (u - f32(left));
  let lit = max(0.0, -0.6 * p.x - 0.68 * p.y + 0.39 * z);
  let hatch = sin((lat + shade * 0.08) * scene.r * 1.32);
  let light = 0.025 + pow(lit, 0.7) * shade * 1.18 + 0.63 * pow(1.0 - z, 4.0) + hatch * 0.15;
  return Out(vec2f(light, z), depthOf(z));
}
