// The walking Woodie in the Woodies window. It takes the place of woodie-viewer.min.js,
// which carries three.js, where the browser has WebGPU: same model, light, camera and
// walk, and the same handful of functions for `woodie.js` to call.
import bodyShader from './body.wgsl'
import groundShader from './ground.wgsl'
import { clip, multiply, play, readGlb, skeleton } from './glb.js'

const FOV = (50 * Math.PI) / 180
const TILT = -0.18

// Fills in a texture's smaller copies, in linear light, by drawing each from the last.
function shrink(device, picture, format) {
  const module = device.createShaderModule({
    code: `@group(0) @binding(0) var from_: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
struct O { @builtin(position) p: vec4f, @location(0) uv: vec2f }
@vertex fn v(@builtin(vertex_index) i: u32) -> O {
  let c = vec2f(f32(i & 1u) * 2.0, f32(i >> 1u) * 2.0);
  return O(vec4f(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0), c);
}
@fragment fn f(o: O) -> @location(0) vec4f { return textureSample(from_, s, o.uv); }`,
  })
  const pipeline = device.createRenderPipeline({
    layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] },
  })
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
  const encoder = device.createCommandEncoder()
  for (let level = 1; level < picture.mipLevelCount; level++) {
    const view = (baseMipLevel) => picture.createView({ baseMipLevel, mipLevelCount: 1 })
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: view(level), loadOp: 'clear', storeOp: 'store' }] })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: view(level - 1) }, { binding: 1, resource: sampler }],
    }))
    pass.draw(3)
    pass.end()
  }
  device.queue.submit([encoder.finish()])
}

export function mount(canvas, urls, { gpu, draw, frame, sampler, storage, surface, texture }) {
  const device = gpu.gpu
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
  const measure = () => [
    Math.max(1, Math.floor(canvas.clientWidth * dpr)),
    Math.max(1, Math.floor(canvas.clientHeight * dpr)),
  ]
  const screen = surface(gpu, canvas, {
    size: measure(), depth: 'depth24plus', msaa: true, clearColor: [0, 0, 0, 0], label: 'woodie',
  })
  let model, bones, matrices, parts, floor, box
  let walk, rest
  let raf = 0, last = 0, time = 0, turn = 0, drag = 0, width = 0, height = 0, gone = false
  const camera = new Float32Array(16)
  gpu.lost.then(() => {
    gone = true
    cancelAnimationFrame(raf)
  })

  function animate() {
    play(rest.tracks, rest.duration, model, time)
    play(walk.tracks, walk.duration, model, time)
  }

  // How much room the figure takes through one whole step, facing forward.
  function room(meshes) {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    const was = time
    for (let step = 0; step < 12; step++) {
      time = (walk.duration * step) / 12
      animate()
      model.pose(matrices, 0)
      for (const { data, stride, offset } of meshes) {
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
        for (let at = 0; at + stride <= data.byteLength; at += stride) {
          const p = [4, 6, 8].map((o) => Math.max(-1, view.getInt16(at + o, true) / 32767))
          const total = data[at + 24] + data[at + 25] + data[at + 26] + data[at + 27]
          for (let k = 0; k < 3; k++) {
            let value = 0
            for (let j = 0; j < 4; j++) {
              const weight = data[at + 24 + j] / total
              if (!weight) continue
              const m = (offset + data[at + j]) * 16 + k
              value += weight * (matrices[m] * p[0] + matrices[m + 4] * p[1] + matrices[m + 8] * p[2] + matrices[m + 12])
            }
            if (value < low[k]) low[k] = value
            if (value > high[k]) high[k] = value
          }
        }
      }
    }
    time = was
    return { low, high }
  }

  // Fit the camera to this Woodie, with the same tilt, and room for it to turn.
  function fit() {
    const { low, high } = box
    const tall = Math.max(high[1] - low[1], 0.5)
    // The shadow under the feet counts as part of the figure.
    const bottom = low[1] - (high[1] - low[1]) * 0.04
    const size = Math.max(high[1] - bottom, 0.5)
    const reach = Math.max(-low[0], high[0], -low[2], high[2], Math.abs(low[0]), Math.abs(low[2]))
    const aspect = width / height
    const f = 1 / Math.tan(FOV / 2)
    const distance = Math.max((size * 1.36 * f) / 2, (reach * 1.18 * f) / aspect, 1.2)
    const c = Math.cos(TILT), s = Math.sin(TILT)
    // Aim a little high, so the spare room is above the head.
    const y = (high[1] + bottom) / 2 + size * 0.05 - s * distance
    const z = c * distance
    const near = 0.1, far = 100
    const lens = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, far / (near - far), -1, 0, 0, (near * far) / (near - far), 0]
    const eye = [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, -(c * y + s * z), s * y - c * z, 1]
    multiply(camera, 0, lens, 0, eye, 0)
    for (const { item, offset } of parts) item.set({ stage: { camera, bones: offset, pad0: 0, pad1: 0, pad2: 0 } })
    floor.set({ ground: { camera, at: [0, low[1], tall * 0.012, 0], size: [tall * 0.44, tall * 0.21, 0, 0] } })
  }

  function render(now = performance.now()) {
    if (gone || !parts) return
    const [w, h] = measure()
    if (w !== width || h !== height) {
      width = w
      height = h
      screen.resize([w, h])
      fit()
    }
    if (last) time += Math.min((now - last) / 1000, 0.1)
    last = now
    animate()
    model.pose(matrices, turn + drag)
    bones.write(matrices)
    frame(gpu, (f) =>
      f.pass(screen, (pass) => {
        for (const { item } of parts) pass.draw(item)
        pass.draw(floor)
      }),
    )
  }
  function tick(now) {
    raf = requestAnimationFrame(tick)
    render(now)
  }

  async function load() {
    const [body, idle, step] = await Promise.all([urls.model, urls.idle, urls.walk].map(readGlb))
    model = skeleton(body)
    matrices = new Float32Array(model.size * 16)
    bones = storage(gpu, matrices.byteLength, 'read')
    // The walk's hips bob about the stock avatar's hip height, which sits a little lower
    // than this Woodie's, so their track is moved to start from this Woodie's own hips.
    walk = clip(step)
    const hips = walk.tracks.find((track) => track.name === 'Avatar_Hips' && track.path === 'translation')
    const stock = step.json.nodes.find((node) => node.name === 'Avatar_Hips')
    if (hips) hips.keys.forEach((_, i, keys) => (keys[i] += model.find('Avatar_Hips').t[i % 3] - stock.translation[i % 3]))
    // The idle keeps moving what the walk leaves alone: the fingers.
    const taken = new Set(walk.tracks.map((track) => track.name + track.path))
    rest = clip(idle)
    rest.tracks = rest.tracks.filter((track) => !taken.has(track.name + track.path))
    for (const motion of [walk, rest]) {
      for (const track of motion.tracks) track.bone = model.find(track.name)
      motion.tracks = motion.tracks.filter((track) => track.bone)
    }

    const { json } = body
    const paints = await Promise.all(
      json.images.map(async ({ bufferView, mimeType }) => {
        const picture = await createImageBitmap(new Blob([body.slice(bufferView)], { type: mimeType }), {
          premultiplyAlpha: 'none', colorSpaceConversion: 'none',
        })
        const { width, height } = picture
        const paint = texture(gpu, {
          kind: '2d', size: [width, height], format: 'rgba8unorm-srgb', label: 'paint',
          mipLevelCount: 1 + Math.floor(Math.log2(Math.max(width, height))),
          usage: ['texture_binding', 'copy_dst', 'render_attachment'],
        })
        device.queue.copyExternalImageToTexture({ source: picture }, { texture: paint.gpu }, [width, height])
        picture.close()
        shrink(device, paint.gpu, 'rgba8unorm-srgb')
        return paint
      }),
    )
    const smooth_ = sampler(gpu, {
      minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat',
    })
    const buffer = (data, usage) => {
      const made = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage, mappedAtCreation: true })
      new Uint8Array(made.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
      made.unmap()
      return made
    }
    const figures = json.nodes.filter((node) => node.mesh !== undefined)
    const offsets = model.skins.map((_, i) => model.skins.slice(0, i).reduce((sum, skin) => sum + skin.joints.length, 0))
    const meshes = []
    parts = figures.map(({ mesh, skin }) => {
      const [{ attributes, indices, material }] = json.meshes[mesh].primitives
      const at = json.accessors[attributes.POSITION].bufferView
      const data = body.slice(at)
      const stride = body.stride(at)
      const faces = body.values(indices)
      meshes.push({ data, stride, offset: offsets[skin] })
      const { index } = json.materials[material].pbrMetallicRoughness.baseColorTexture
      const paint = paints[json.textures[index].extensions.EXT_texture_webp.source]
      const item = draw(gpu, {
        shader: bodyShader,
        label: 'woodie',
        geometry: {
          vertexCount: data.byteLength / stride,
          vertexBuffers: [buffer(data, GPUBufferUsage.VERTEX)],
          vertexBufferLayouts: [{
            arrayStride: stride,
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'uint8x4' },
              { shaderLocation: 1, offset: 4, format: 'snorm16x4' },
              { shaderLocation: 2, offset: 12, format: 'snorm16x4' },
              { shaderLocation: 3, offset: 20, format: 'unorm16x2' },
              { shaderLocation: 4, offset: 24, format: 'unorm8x4' },
            ],
          }],
          indexBuffer: buffer(faces, GPUBufferUsage.INDEX),
          indexFormat: 'uint16',
          indexCount: faces.length,
        },
        set: { bones, paint, smooth_ },
      })
      return { item, offset: offsets[skin] }
    })
    floor = draw(gpu, { shader: groundShader, vertices: 6, blend: 'premultiplied', depth: { write: false, compare: 'less-equal' } })
    box = room(meshes)
    await Promise.all([...parts.map((part) => part.item), floor].map((item) => item.compile(screen)))
  }

  return {
    ready: load(),
    start() {
      if (raf) return
      last = 0
      raf = requestAnimationFrame(tick)
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
      last = 0
    },
    once() {
      if (raf) return
      last = 0
      render()
    },
    turn(angle) {
      turn = angle
    },
    drag(angle) {
      drag += angle
    },
  }
}
