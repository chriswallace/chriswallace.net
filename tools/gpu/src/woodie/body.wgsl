// Woodie #1188, bent by its skeleton and lit in four flat bands, like the Woodies
// website shows one: a warm key, a soft sky and ground, and a cool rim from behind.
struct Stage { camera: mat4x4f, bones: u32, pad0: u32, pad1: u32, pad2: u32 }
@group(0) @binding(0) var<uniform> stage: Stage;
@group(0) @binding(1) var<storage, read> bones: array<mat4x4f>;
@group(0) @binding(2) var paint: texture_2d<f32>;
@group(0) @binding(3) var smooth_: sampler;

struct Out {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) uv: vec2f,
}

@vertex fn vs_main(
  @location(0) joints: vec4u,
  @location(1) place: vec4f,
  @location(2) normal: vec4f,
  @location(3) uv: vec2f,
  @location(4) weights: vec4f,
) -> Out {
  let w = weights / dot(weights, vec4f(1.0));
  let at = vec4u(stage.bones) + joints;
  let skin = bones[at.x] * w.x + bones[at.y] * w.y + bones[at.z] * w.z + bones[at.w] * w.w;
  var out: Out;
  out.position = stage.camera * skin * vec4f(place.xyz, 1.0);
  out.normal = (skin * vec4f(normal.xyz, 0.0)).xyz;
  out.uv = uv;
  return out;
}

fn band(n: vec3f, light: vec3f) -> f32 {
  let ramp = array<f32, 4>(96.0 / 255.0, 152.0 / 255.0, 212.0 / 255.0, 1.0);
  return ramp[clamp(i32((dot(n, light) * 0.5 + 0.5) * 4.0), 0, 3)];
}

fn encode(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}

@fragment fn fs_main(in: Out, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let color = textureSample(paint, smooth_, in.uv);
  if (color.a < 0.5) { discard; }
  let n = normalize(in.normal) * select(-1.0, 1.0, front);
  // Colors in linear light: #fff4e0 over #9db98a, white, and #a8f0d0.
  let sky = mix(vec3f(0.337, 0.485, 0.254), vec3f(1.0, 0.905, 0.745), n.y * 0.5 + 0.5) * 0.85;
  let key = 2.1 * band(n, normalize(vec3f(-2.5, 5.0, 4.0)));
  let rim = vec3f(0.392, 0.871, 0.631) * 1.5 * band(n, normalize(vec3f(3.5, 2.5, -4.0)));
  let light = color.rgb / 3.14159265 * (sky + key + rim);
  return vec4f(encode(clamp(light, vec3f(0.0), vec3f(1.0))), 1.0);
}
