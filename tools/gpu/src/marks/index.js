// The timeline's symbols and the name in the header: a print, and the ink that flies
// off it or gathers into it. `marks.js` decides where each fleck is.
import { draw, frame, storage, surface, texture } from 'vgpu'
import stampShader from './stamp.wgsl'
import fleckShader from './flecks.wgsl'

export async function createPrintPainter(gpu, canvas, { width, height, color, most }) {
  const screen = surface(gpu, canvas, { size: [width, height], clearColor: [0, 0, 0, 0], label: 'print' })
  const ink = texture(gpu, { kind: '2d', size: [width, height], format: 'rgba8unorm', usage: ['texture_binding', 'copy_dst'], label: 'ink' })
  const buffer = storage(gpu, most * 16, 'read')
  const stamp = draw(gpu, { shader: stampShader, vertices: 3, blend: 'premultiplied', set: { ink, strength: 1 } })
  const flecks = draw(gpu, {
    shader: fleckShader, vertices: 6, blend: 'premultiplied',
    set: { flecks: buffer, sheet: { color: [...color.map((v) => v / 255), 1], size: [width, height], pad: [0, 0] } },
  })
  await Promise.all([stamp.compile(screen), flecks.compile(screen)])
  return {
    canvas,
    // Takes the 2D canvas's picture as the print.
    load({ data }) {
      const premultiplied = new Uint8Array(data.length)
      for (let i = 0; i < data.length; i += 4) {
        for (let k = 0; k < 3; k++) premultiplied[i + k] = (data[i + k] * data[i + 3]) / 255
        premultiplied[i + 3] = data[i + 3]
      }
      gpu.gpu.queue.writeTexture({ texture: ink.gpu }, premultiplied, { bytesPerRow: width * 4 }, [width, height])
    },
    render(strength, data, count) {
      const instances = Math.min(count, most)
      if (instances) buffer.write(data.subarray(0, instances * 4))
      stamp.set({ strength })
      frame(gpu, (f) =>
        f.pass(screen, (pass) => {
          if (strength) pass.draw(stamp)
          if (instances) pass.draw(flecks, { instances })
        }),
      )
    },
  }
}
