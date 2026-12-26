import { init } from 'vgpu'

// One device for the whole page. Resolves to null where WebGPU is missing, or where
// it would run on the processor: the 2D drawing is quicker there.
export async function openDevice() {
  if (!globalThis.navigator?.gpu) return null
  try {
    const gpu = await init({ powerPreference: 'low-power' })
    const info = gpu.device.adapterInfo
    if (info?.isFallbackAdapter && !globalThis.allowSoftwareGpu) {
      gpu.dispose()
      return null
    }
    return gpu
  } catch {
    return null
  }
}
