// How smooth the page is: npm run speed -- [desktop|large|phone] [path to an older copy]
//
// Runs the real scripts at 60 frames a second and times how long each frame keeps the
// main thread. A phone is taken as four times slower than this machine, the rate that
// Lighthouse uses. When a frame runs over, the next one waits for the display, as it
// would in a browser. It doesn't time the graphics card, which this machine lacks.
process.env.DAWN = 'backend=null'
const { openPage, root } = await import('./page.mjs')
const { openNew } = await import('./pictures.mjs')
const { join } = await import('node:path')
const { writeFileSync } = await import('node:fs')

const [screen = 'desktop', older] = process.argv.slice(2)
const slower = screen === 'phone' ? 4 : 1
const vsync = 1000 / 60
const files = older ? { folio: join(older, 'assets/folio'), html: join(older, 'index.html') } : {}

async function watch(page, ms) {
  const drawn = []
  let gap = 0, longest = 0, t = 0
  while (t < ms) {
    const { frame } = page.step(vsync)
    await page.settle()
    const cost = frame * slower
    const took = Math.max(1, Math.ceil(cost / vsync - 0.02))
    // Time that the page lost: its clock goes on, but nothing new shows.
    page.skip((took - 1) * vsync)
    t += took * vsync
    gap += took * vsync
    // The 2D drawing skips display frames on purpose; those cost next to nothing.
    if (frame > 0.12) {
      drawn.push(cost)
      longest = Math.max(longest, gap)
      gap = 0
    }
  }
  const sorted = [...drawn].sort((a, b) => a - b)
  const at = (share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
  return {
    'frames a second': Math.round((drawn.length / t) * 1000),
    'typical ms': +at(0.5).toFixed(1),
    'slow ms (95%)': +at(0.95).toFixed(1),
    'longest wait ms': Math.round(longest),
  }
}

// Lets the page get on with things, off the record.
async function glide(ms) {
  for (let t = 0; t < ms; t += vsync) {
    page.step(vsync)
    await page.settle()
  }
}

const page = older ? await openPage({ screen, ...files }) : await openNew({ screen })
await glide(4000)
const table = {}
table['opening, at rest'] = await watch(page, 2000)
page.tap('#boot')
table['the flight'] = await watch(page, 3100)
await glide(2500)
table['planet, at rest'] = await watch(page, 2000)
const names = ['computer', 'television', 'Arden', 'baseball', 'shirt', 'planet']
for (const [i, name] of names.entries()) {
  page.site.choose(i, 1)
  table['to the ' + name] = await watch(page, 860)
  if (i < 5) table[name + ', at rest'] = await watch(page, 1000)
}
console.log(`\n${screen}, ${older ? 'before' : 'now'}`)
console.table(table)
if (process.env.SAVE) writeFileSync(process.env.SAVE, JSON.stringify(table))
process.exit()
