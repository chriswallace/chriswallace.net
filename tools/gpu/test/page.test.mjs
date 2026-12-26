// What stays true round the pictures: the fallback, the weight, and the files themselves.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { bundle } from '../build.mjs'
import { openPage, root } from './page.mjs'
import { openNew, orbitOf, openingOf, compare, blue, paper } from './pictures.mjs'

after(() => setTimeout(() => process.exit(), 20))
const ids = (page) => [...page.document.querySelectorAll('canvas.gpu')].length

test('a browser without WebGPU keeps the 2D drawing', async () => {
  const page = await openPage({ hash: '#terminal' })
  page.run(3000)
  assert.equal(ids(page), 0)
  const picture = await orbitOf(page)
  assert.ok(compare(picture, { ...picture, data: picture.data.map((_, i) => [...blue, 255][i % 4]) }, blue).drawn > 30000)
})

test('if the GPU goes away, the 2D drawing comes back', async () => {
  const page = await openNew({ hash: '#terminal' })
  page.run(1000)
  assert.ok(ids(page) > 7)
  page.contexts.get(page.document.querySelector('#orbit-gpu')).context.options.device.destroy()
  await page.until(() => ids(page) === 0)
  page.run(500)
  const picture = await orbitOf(page)
  assert.ok(picture.width > 1000, 'the 2D canvas has its size back')
  assert.ok(compare(picture, { ...picture, data: picture.data.map((_, i) => [...blue, 255][i % 4]) }, blue).drawn > 30000)
  assert.equal(page.document.querySelector('#ink').hidden, false)
})

test('reduced motion shows one still picture', async () => {
  const page = await openNew({ hash: '#terminal', reducedMotion: true })
  page.run(500)
  const before = await orbitOf(page)
  page.run(2000)
  assert.equal(compare(before, await orbitOf(page), blue).changed, 0)
  page.site.choose(3, 1)
  page.run(100)
  assert.ok(compare(before, await orbitOf(page), blue).changed > 0.5, 'the next chapter is there at once')
})

test('the marks and the name are drawn, and flecks fly', async () => {
  const page = await openNew({ hash: '#terminal' })
  const mark = page.document.querySelector('#timeline button:nth-child(3) canvas.gpu')
  const inked = async () => (await page.readGpu(mark)).data.filter((v, i) => i % 4 === 3 && v > 8).length
  const still = await inked()
  assert.ok(still > 400, `${still} pixels`)
  page.site.choose(2, 1)
  await page.settle()
  page.run(250)
  assert.ok((await inked()) > still + 40, 'no flecks')
})

test('the Woodie stands, walks and turns', async () => {
  const page = await openNew({ hash: '#terminal' })
  const canvas = page.document.createElement('canvas')
  canvas.className = 'model'
  page.document.body.append(canvas)
  const folder = 'assets/models/woodie-'
  const model = await page.site.graphics.woodie(canvas, {
    model: folder + '1188.glb', idle: folder + 'idle.glb', walk: folder + 'walk.glb',
  })
  await model.ready
  const shot = async () => {
    model.once()
    return page.readGpu(canvas)
  }
  const solid = ({ data }) => data.filter((v, i) => i % 4 === 3 && v === 255).length / (data.length / 4)
  const front = await shot()
  assert.ok(solid(front) > 0.1 && solid(front) < 0.4, `covers ${solid(front)}`)
  model.turn(1.6)
  assert.ok(compare(front, await shot(), [0, 0, 0]).changed > 0.2, 'it did not turn')
  const before = await shot()
  model.start()
  page.run(400)
  model.stop()
  assert.ok(compare(before, await page.readGpu(canvas), [0, 0, 0]).changed > 0.1, 'it did not walk')
})

test('the built files match their sources', async () => {
  const { outputFiles } = await bundle({ write: false })
  for (const { path, text } of outputFiles) {
    assert.ok(readFileSync(path, 'utf8') === text, `${path} is out of date: run npm run build`)
  }
})

test('the first screen stays light', () => {
  const page = readFileSync(join(root, 'index.html'), 'utf8')
  assert.ok(!page.includes('gpu.js'), 'gpu.js must load after the first screen, from site.js')
  const size = gzipSync(readFileSync(join(root, 'assets/folio/gpu.js')), { level: 9 }).length
  assert.ok(size < 76 * 1024, `gpu.js is ${(size / 1024).toFixed(1)} KB gzipped`)
})
