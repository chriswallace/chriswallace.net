// Star-shaped highlights: a cross that fades outward, over a soft disc.
import { Plate, corner, clip, round2 } from "./plate.wgsl";
@group(0) @binding(0) var<uniform> plate: Plate;
// Where it is on the sheet, its size and its strength.
@group(0) @binding(1) var<storage, read> glints: array<vec4f>;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) glint: vec4f,
}

@vertex fn vs_main(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let glint = glints[i];
  let reach = ceil(max(glint.z, min(48.0, glint.z * 1.1)));
  var out: Out;
  out.glint = glint;
  out.position = clip(glint.xy + mix(vec2f(-reach), vec2f(reach + 1.0), corner(v)), plate.size);
  return out;
}

@fragment fn fs_main(in: Out) -> @location(0) vec4f {
  let p = floor(in.position.xy) - in.glint.xy;
  let size = in.glint.z;
  let power = in.glint.w;
  var value = 0.0;
  let along = max(abs(p.x), abs(p.y));
  if (along == 0.0) { value = power * 2.0; }
  else if (min(abs(p.x), abs(p.y)) == 0.0 && along < size) { value = power * pow(1.0 - along / size, 2.0); }
  let r = min(48.0, size * 1.1);
  let d = dot(p, p) / (r * r);
  if (d < 1.0) { value += power * 0.43 * pow(1.0 - d, 4.0); }
  return vec4f(value, 0.0, 0.0, 0.0);
}
