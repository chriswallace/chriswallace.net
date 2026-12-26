// The etched globe: lines of latitude swept in by a pen, and the glow behind its limb.
import { Plate, TAU, ease, corner, clip } from "./plate.wgsl";
@group(0) @binding(0) var<uniform> plate: Plate;

fn reach() -> f32 {
  let edge = min(plate.globe.y, plate.size.y - plate.globe.y);
  return max(min(edge, floor(plate.globeRadius * 2.8 + 0.5)), ceil(plate.globeRadius));
}

@vertex fn vs_main(@builtin(vertex_index) v: u32) -> @builtin(position) vec4f {
  return clip(plate.globe + mix(vec2f(-reach()), vec2f(reach() + 1.0), corner(v)), plate.size);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let r = plate.globeRadius;
  let p = floor(position.xy) - plate.globe;
  var light = 0.0;
  let q = p / r;
  let flat2 = dot(q, q);
  if (plate.engraving > 0.0 && flat2 <= 1.0) {
    let z = sqrt(max(0.0, 1.0 - flat2));
    let lit = max(0.0, -q.x * 0.68 - q.y * 0.56 + z * 0.38);
    let latitude = (q.y * 0.96 + q.x * 0.28 + 0.35 * z) * 0.94;
    let time = plate.engravingTime;
    let row = latitude * 8.0 + 0.12 * sin(q.x * 7.0 + time) + time / TAU;
    let distance = abs(row - floor(row + 0.5));
    let hatch = 1.0 - ease(distance, 0.015 + lit * 0.055, 0.16 + lit * 0.065);
    let start = 0.1 + (latitude + 1.0) * 0.33 + (q.x * 0.96 - q.y * 0.28 + 1.0) * 0.09;
    let drawn = ease(plate.progress, start, start + 0.045);
    light += plate.engraving * drawn * (hatch * (58.0 + 155.0 * lit) + 8.0 * lit);
  }
  let far = length(p);
  let d = far - r;
  if (plate.eclipse > 0.0 && d >= -1.0 && d <= r * 1.8) {
    let k = max(0.0, dot(p, vec2f(cos(plate.phase), sin(plate.phase))) / far);
    let rim = max(0.0, d) / r;
    let value = (37.0 + 58.0 * pow(k, 4.0) + plate.energy * 54.0) / (1.0 + rim * 9.0);
    light += plate.eclipse * (value * (1.0 - rim / 1.8) + (78.0 + 100.0 * k) / (1.0 + d * d));
  }
  return vec4f(light, 0.0, 0.0, 0.0);
}
