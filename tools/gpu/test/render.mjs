// Pictures of the page without a browser: npm run render -- [desktop|large|phone] [folder]
// Each file shows the 2D drawing on the left and the GPU's on the right.
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { blue, compare, openBoth, openingOf, orbitOf, paper, toPng, together } from './pictures.mjs'

const [screen = 'desktop', folder = 'pictures'] = process.argv.slice(2)
Math.random = () => 0.3719 // both pages scatter the same way
mkdirSync(resolve(folder), { recursive: true })

async function save(name, read, ground) {
  const [before, after] = [await read(pages[0]), await read(pages[1])]
  const gap = Math.round(before.width / 60)
  const sheet = createCanvas(before.width * 2 + gap, before.height)
  const pen = sheet.getContext('2d')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, sheet.width, sheet.height)
  pen.drawImage(await loadImage(toPng(before)), 0, 0)
  pen.drawImage(await loadImage(toPng(after)), before.width + gap, 0)
  writeFileSync(resolve(folder, `${screen}-${name}.png`), sheet.toBuffer('image/png'))
  const { changed, mean } = compare(before, after, ground)
  console.log(`${name}: ${(changed * 100).toFixed(2)}% of the drawn pixels differ, by ${mean.toFixed(2)} of 255 on average`)
}

let pages = await openBoth({ screen })
together(pages, 1500)
await save('opening', openingOf, paper)
for (const page of pages) page.tap('#boot')
together(pages, 1200)
await save('flight', openingOf, paper)
for (const page of pages) page.close()

pages = await openBoth({ screen, hash: '#terminal' })
for (const [index, name] of ['computer', 'television', 'arden', 'baseball', 'shirt', 'planet'].entries()) {
  for (const page of pages) page.site.choose(index, 1)
  together(pages, 1800)
  await save(name, orbitOf, blue)
}
process.exit()
