import { draw, frame, sampler, storage, surface, texture } from 'vgpu'
import { openDevice } from './device.js'
import { createOrbitPainter } from './orbit/index.js'
import { createLandingPainter } from './landing/index.js'
import { createPrintPainter } from './marks/index.js'

// The page draws itself in 2D from the first moment, and hands each picture over
// once its shaders are ready. Nothing waits for this file.
export async function open() {
  const gpu = await openDevice()
  if (!gpu) return null
  return {
    lost: gpu.lost,
    settled: () => gpu.settled(),
    onError: (listener) => gpu.onError(listener),
    dispose: () => gpu.dispose(),
    orbit: (canvas) => createOrbitPainter(gpu, canvas),
    // Its own file, fetched when the reader opens the Woodies window. It borrows vgpu.
    async woodie(canvas, urls) {
      const { mount } = await import('./woodie-gpu.js')
      return mount(canvas, urls, { gpu, draw, frame, sampler, storage, surface, texture })
    },
    print: (canvas, sheet) => createPrintPainter(gpu, canvas, sheet),
    landing: (canvas, plate) => createLandingPainter(gpu, canvas, plate),
  }
}
