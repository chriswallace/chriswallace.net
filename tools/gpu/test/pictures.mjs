// Reads what the page shows, and says how far two pictures are apart.
import { createCanvas } from '@napi-rs/canvas'
import { openPage } from './page.mjs'
import { withGpu } from './gpu.mjs'

export const paper = [31, 33, 32]
export const blue = [16, 30, 240]

// Two copies of the page on the same clock: one that stays with the 2D drawing, which is
// the look Chris approved, and one that has handed everything over to the GPU.
export async function openBoth(options) {
  const next = await openNew(options)
  const live = await openPage(options)
  // Handing a drawing over restarts its clock, so the 2D page does that at the same steps.
  for (let i = 0; i <= next.steps; i++) {
    for (const { step, name } of next.log) {
      if (step === i) name === 'orbit' ? live.site.upgrade(null) : live.window.openingPlate.upgrade(null)
    }
    if (i < next.steps) live.step(33)
  }
  return [live, next]
}
// The page with WebGPU, once every drawing has been handed over.
export async function openNew(options = {}) {
  const page = await openPage({ ...options, before: withGpu })
  const { document } = page
  const after = page.window.Element.prototype.after
  page.window.Element.prototype.after = function (sheet) {
    if (this.id === 'orbit' || this.id === 'ink') page.log.push({ step: page.steps, name: this.id })
    return after.call(this, sheet)
  }
  await page.until(() => document.querySelector('#identity canvas.gpu') && document.querySelector('#orbit-gpu'))
  return page
}

function flatten(ground, width, height) {
  const data = new Float32Array(width * height * 4)
  for (let i = 0; i < data.length; i += 4) data.set([...ground, 255], i)
  return { width, height, data }
}
function lay(picture, { data }, { premultiplied = false, opacity = 1, filter } = {}) {
  const out = picture.data
  for (let i = 0; i < out.length; i += 4) {
    const alpha = (data[i + 3] / 255) * opacity
    if (!alpha) continue
    let color = [data[i], data[i + 1], data[i + 2]]
    if (filter) color = filter(color)
    for (let k = 0; k < 3; k++) out[i + k] = out[i + k] * (1 - alpha) + color[k] * (premultiplied ? opacity : alpha)
  }
  return picture
}
// The CSS filter on #dividers in site.css.
function print([r, g, b]) {
  let light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  light = Math.min(1, Math.max(0, (light - 0.5) * 1.04 + 0.5)) * 0.82
  return [1.351, 1.203, 0.937].map((k) => 255 * Math.min(1, light * (0.92 + 0.08 * k)))
}
const pixels = (page, selector) => {
  const canvas = page.canvasOf(page.document.querySelector(selector))
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
}

export async function orbitOf(page, ground = blue) {
  const sheet = page.document.querySelector('#orbit-gpu')
  if (sheet) {
    const drawn = await page.readGpu(sheet)
    return lay(flatten(ground, drawn.width, drawn.height), drawn, { premultiplied: true })
  }
  const drawn = pixels(page, '#orbit')
  return lay(flatten(ground, drawn.width, drawn.height), drawn)
}
export async function openingOf(page) {
  const sheet = page.document.querySelector('#ink-gpu')
  if (sheet) {
    const drawn = await page.readGpu(sheet)
    return lay(flatten(paper, drawn.width, drawn.height), drawn, { premultiplied: true })
  }
  const ink = pixels(page, '#ink')
  const picture = lay(flatten(paper, ink.width, ink.height), ink)
  const hand = page.document.querySelector('#dividers')
  return lay(picture, pixels(page, '#dividers'), { opacity: Number(hand.style.opacity || 1), filter: print })
}

// `drawn` is how many pixels either picture has marked, `changed` the share of those
// that are not the same color, and `mean` the average distance over the whole picture.
export function compare(a, b, ground) {
  if (a.width !== b.width || a.height !== b.height) throw new Error('The pictures have different sizes')
  let drawn = 0, changed = 0, sum = 0, marks = [0, 0]
  for (let i = 0; i < a.data.length; i += 4) {
    let apart = 0, one = false, two = false
    for (let k = 0; k < 3; k++) {
      apart = Math.max(apart, Math.abs(a.data[i + k] - b.data[i + k]))
      one ||= Math.abs(a.data[i + k] - ground[k]) > 0.6
      two ||= Math.abs(b.data[i + k] - ground[k]) > 0.6
    }
    marks[0] += one
    marks[1] += two
    if (one || two) drawn++
    if (apart > 0.6) changed++
    sum += apart
  }
  return { drawn, changed: changed / Math.max(1, drawn), mean: sum / (a.data.length / 4), marks }
}
export function toPng({ width, height, data }) {
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  const image = context.createImageData(width, height)
  image.data.set(data)
  context.putImageData(image, 0, 0)
  return canvas.toBuffer('image/png')
}
// Turn two pages' clocks together.
export function together(pages, ms, dt = 33) {
  for (let t = 0; t < ms; t += dt) for (const page of pages) page.step(dt)
}
