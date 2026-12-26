// Draws the opening on the GPU: the engraved instrument, its loose spray, and the hand
// that holds the compass. `spray.js` keeps the clock and the story. Its drawing functions
// call these instead of filling pixels, once a frame: begin, the parts, then present.
import { draw, frame, sampler, storage, surface, target, texture, uniforms } from 'vgpu'
import { breath, levelsOf, premultiply } from '../levels.js'
import strokeShader from './strokes.wgsl'
import dotShader from './dots.wgsl'
import glintShader from './glints.wgsl'
import globeShader from './globe.wgsl'
import developShader from './develop.wgsl'
import handShader from './hand.wgsl'

const TAU = Math.PI * 2
const MAX_GLINTS = 64

export async function createLandingPainter(gpu, canvas, { grains, haze, pieces }) {
  const pair = () => [0, 0]
  const values = {
    rings: Array.from({ length: 8 }, () => ({
      across: pair(), down: pair(), lean: 0, size: 0, brightness: 0, phase: 0, samples: 0, grains: 0, flight: 0, pad: 0,
    })),
    size: [1, 1], center: pair(), globe: pair(), rays: pair(), dial: [0, 0, 0, 0],
    globeRadius: 1, engraving: 0, engravingTime: 0, progress: 0, eclipse: 0, eclipseTime: 0, phase: 0, energy: 0,
    hole: 0, perRing: 1, sprayRadius: 0, sprayReach: 0, spray: 0, sprayTime: 0, focus: 0, silver: 0,
  }
  const plate = uniforms(gpu, values)
  const store = (rows) => {
    const data = new Float32Array(rows.flat())
    const buffer = storage(gpu, data.byteLength, 'read')
    buffer.write(data)
    return buffer
  }
  const loose = store(grains.map((p) => [p.a, p.offset, p.z, p.flux]))
  const dust = store(haze.map((p) => [p.a, p.r, p.speed, p.flux]))
  const glintData = new Float32Array(MAX_GLINTS * 4)
  const glintBuffer = storage(gpu, glintData.byteLength, 'read')
  const screen = surface(gpu, canvas, { size: [2, 2], clearColor: [0, 0, 0, 0], label: 'opening' })
  // Light adds up here, past what a canvas can hold.
  const sheet = target(gpu, { size: [2, 2], format: 'r16float', clearColor: [0, 0, 0, 0], label: 'sheet' })

  const light = (shader, vertex, set = {}) =>
    draw(gpu, { shader, vertices: 6, blend: 'additive', entry: { vertex, fragment: 'fs_main' }, set: { plate, ...set } })
  const strokes = Object.fromEntries(
    ['vs_rings', 'vs_loose', 'vs_dial', 'vs_divisions', 'vs_rays', 'vs_outline'].map((entry) => [
      entry.slice(3),
      light(strokeShader, entry, { grains: loose }),
    ]),
  )
  const dots = Object.fromEntries(
    ['vs_haze', 'vs_spray', 'vs_cardinal'].map((entry) => [
      entry.slice(3),
      light(dotShader, entry, { grains: loose, haze: dust }),
    ]),
  )
  const glints = light(glintShader, 'vs_main', { glints: glintBuffer })
  const globe = light(globeShader, 'vs_main')
  const develop = draw(gpu, { shader: developShader, vertices: 3, set: { plate, sheet } })
  const fine = sampler(gpu, { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' })
  const parts = []
  for (const cut of pieces) {
    await breath()
    const { picture, x, y } = cut()
    const { width, height } = picture
    await breath()
    const levels = await levelsOf(premultiply(picture))
    const print = texture(gpu, {
      kind: '2d', size: [width, height], format: 'rgba8unorm', mipLevelCount: levels.length,
      usage: ['texture_binding', 'copy_dst'], label: 'print',
    })
    levels.forEach((level, mipLevel) =>
      gpu.gpu.queue.writeTexture(
        { texture: print.gpu, mipLevel }, level.data, { bytesPerRow: level.width * 4 }, [level.width, level.height],
      ),
    )
    const item = draw(gpu, { shader: handShader, vertices: 6, blend: 'premultiplied', set: { print, smooth_: fine } })
    parts.push({ item, x, y, width, height })
  }
  await Promise.all([
    ...[...Object.values(strokes), ...Object.values(dots), glints, globe].map((item) => item.compile(sheet)),
    ...[develop, ...parts.map((part) => part.item)].map((item) => item.compile(screen)),
  ])

  let queue, glintCount, ringCount, hand, developed
  const add = (item, instances = 1) => queue.push([item, { instances: Math.max(0, Math.ceil(instances)) }])
  return {
    canvas,
    resize(w, h) {
      values.size = [w, h]
      screen.resize([w, h])
      sheet.resize([w, h])
    },
    begin(cx, cy) {
      queue = []
      glintCount = ringCount = 0
      hand = null
      developed = false
      values.center = [cx, cy]
    },
    glint(x, y, size, power) {
      if (glintCount < MAX_GLINTS) glintData.set([x, y, size, power], 4 * glintCount++)
    },
    rays(radius, power) {
      values.rays = [radius, power]
      add(strokes.rays, 256 * (Math.ceil(radius * 0.37) + 1))
    },
    dial(radius, angle, power) {
      values.dial = [radius, angle, power, 0]
      add(strokes.dial, 2 * Math.round(TAU * radius * 1.5))
      add(strokes.divisions, 240 * (Math.ceil(radius * 0.048) + 1))
      add(dots.cardinal, 4 * Math.ceil(radius * 0.18))
    },
    sprays(radius, reach, power, time, focus) {
      Object.assign(values, { sprayRadius: radius, sprayReach: reach, spray: power, sprayTime: time, focus })
      add(dots.spray, 3800)
    },
    engraving(x, y, radius, time, power, progress) {
      Object.assign(values, { globe: [x, y], globeRadius: radius, engravingTime: time, engraving: power, progress, eclipse: 0 })
      add(strokes.outline, Math.round(TAU * radius * 1.5))
      add(globe)
    },
    // Always follows the engraving it glows behind, so one quad draws both.
    eclipse(phase, energy, time, power) {
      Object.assign(values, { phase, energy, eclipseTime: time, eclipse: power })
      add(dots.haze, haze.length)
    },
    ring(ring) {
      Object.assign(values.rings[ringCount++], ring)
    },
    orbits(hole, energy) {
      if (!ringCount) return
      for (let i = ringCount; i < 8; i++) values.rings[i].samples = values.rings[i].grains = 0
      values.hole = hole
      values.energy = energy
      values.perRing = Math.max(1, ...values.rings.map((ring) => ring.samples))
      add(strokes.rings, 8 * values.perRing)
      add(strokes.loose, 8 * 434)
    },
    hand(matrices, power) {
      hand = { matrices, power }
    },
    develop(silver) {
      values.silver = silver ? 1 : 0
      developed = true
    },
    present() {
      if (developed) {
        plate.set(values)
        if (glintCount) {
          glintBuffer.write(glintData.subarray(0, glintCount * 4))
          add(glints, glintCount)
        }
      }
      if (hand) {
        parts.forEach(({ item, x, y, width, height }, i) => {
          const [a, b, c, d, e, f] = hand.matrices[i]
          item.set({
            piece: {
              across: [a, b], down: [c, d], origin: [a * x + c * y + e, b * x + d * y + f],
              size: [width, height], sheet: values.size, power: hand.power, pad: 0,
            },
          })
        })
      }
      frame(gpu, (f) => {
        if (developed) {
          f.pass(sheet, (pass) => {
            for (const [item, options] of queue) pass.draw(item, options)
          })
        }
        f.pass(screen, (pass) => {
          if (developed) pass.draw(develop)
          if (hand) for (const { item } of parts) pass.draw(item)
        })
      })
    },
  }
}
