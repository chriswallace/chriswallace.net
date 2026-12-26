// WebGPU for the page in page.mjs: Dawn, with Mesa's software renderer where there is
// no graphics card. A canvas gets a context that keeps its picture, so a test can read it.
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { root } from './page.mjs'

const require = createRequire(import.meta.url)
const { create, globals } = await import(
  pathToFileURL(require.resolve('webgpu', { paths: [require.resolve('vgpu/package.json'), join(require.resolve('vgpu/package.json'), '../../@vgpu/adapter-node')] })).href
)
for (const name of Object.keys(globals)) globalThis[name] ??= globals[name]
const native = create([])
globalThis.allowSoftwareGpu = true

class Context {
  constructor(canvas) {
    this.canvas = canvas
  }
  configure(options) {
    this.options = options
    this.texture?.destroy()
    this.texture = null
  }
  unconfigure() {
    this.options = null
  }
  getCurrentTexture() {
    const { width, height } = this.canvas
    if (!this.texture || this.texture.width !== width || this.texture.height !== height) {
      this.texture?.destroy()
      this.texture = this.options.device.createTexture({
        size: [width, height],
        format: this.options.format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING,
      })
    }
    return this.texture
  }
  // The canvas as RGBA bytes, with alpha as the page's compositor would see it.
  async read() {
    const { texture } = this
    const { device, format } = this.options
    const { width, height } = texture
    const stride = Math.ceil((width * 4) / 256) * 256
    const buffer = device.createBuffer({ size: stride * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride }, [width, height])
    device.queue.submit([encoder.finish()])
    await buffer.mapAsync(GPUMapMode.READ)
    const bytes = new Uint8Array(buffer.getMappedRange())
    const data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0; y < height; y++) data.set(bytes.subarray(y * stride, y * stride + width * 4), y * width * 4)
    buffer.destroy()
    if (format.startsWith('bgra')) {
      for (let i = 0; i < data.length; i += 4) [data[i], data[i + 2]] = [data[i + 2], data[i]]
    }
    return { width, height, data }
  }
}

const gpu = {
  requestAdapter: (options) => native.requestAdapter(options),
  getPreferredCanvasFormat: () => 'bgra8unorm',
  wgslLanguageFeatures: native.wgslLanguageFeatures ?? new Set(),
}

// Pass as openPage's `before`.
export function withGpu(page) {
  page.webgpu = (canvas) => new Context(canvas)
  page.scope.navigator.gpu = gpu
  Object.defineProperty(globalThis, 'navigator', { value: { gpu, userAgent: 'test' }, configurable: true })
  page.readGpu = (canvas) => page.contexts.get(canvas).context.read()
}
export const loadGpu = (file = join(root, 'assets/folio/gpu.js')) => import(pathToFileURL(file).href)
