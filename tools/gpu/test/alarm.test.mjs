// Proof that these tests can fail: break one number in one shader, and they must notice.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bundle } from '../build.mjs'
import { openBoth, orbitOf, compare, blue, together } from './pictures.mjs'

const outdir = mkdtempSync(join(fileURLToPath(new URL('.', import.meta.url)), 'broken-'))
after(() => {
  rmSync(outdir, { recursive: true })
  setTimeout(() => process.exit(), 20)
})
// Each break is small: the picture still looks like a planet with rings.
const breaks = {
  'the light comes from a little lower': ['planet', '0.68', '0.60'],
  'one ink is darker': ['dust', '0.15+0.85', '0.05+0.85'],
  'the bands of cloud run finer': ['planet', '1.32', '1.40'],
}
for (const [name, [file, was, now]] of Object.entries(breaks)) {
  test(name, async () => {
    let broken = 0
    const folder = join(outdir, String(Object.keys(breaks).indexOf(name)))
    await bundle({
      outdir: folder,
      edit(text, entry) {
        if (!entry.endsWith(file + '.wgsl')) return text
        broken += text.split(was).length - 1
        return text.replace(was, now)
      },
    })
    assert.ok(broken > 0, 'nothing was broken, so this proves nothing')
    const both = await openBoth({ hash: '#terminal', graphics: join(folder, 'gpu.js') })
    together(both, 1500)
    const { changed } = compare(await orbitOf(both[0]), await orbitOf(both[1]), blue)
    // orbit.test.mjs allows 0.015.
    assert.ok(changed > 0.03, `only ${(changed * 100).toFixed(2)}% of the pixels changed`)
  })
}
