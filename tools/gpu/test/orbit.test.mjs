// The planet, the rings and the five keepsakes: the GPU's picture against the 2D one.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { openBoth, orbitOf, compare, blue, together } from './pictures.mjs'

Math.random = () => 0.3719 // both pages scatter the same way
const both = await openBoth({ hash: '#terminal' })
after(() => setTimeout(() => process.exit(), 20))
const apart = async () => compare(await orbitOf(both[0]), await orbitOf(both[1]), blue)

for (const [index, name] of ['computer', 'television', 'Arden', 'baseball', 'shirt', 'planet'].entries()) {
  test(name, async () => {
    for (const page of both) page.site.choose(index, 1)
    together(both, 600)
    // In a turn the 2D code also scatters the faces that the front ones hide, so for a
    // keepsake only the size of the cloud is the same.
    const { marks } = await apart()
    assert.ok(marks[0] > 20000, 'nothing was drawn mid-turn')
    assert.ok(Math.abs(marks[0] - marks[1]) / marks[0] < 0.2, `mid-turn clouds of ${marks} grains`)
    together(both, 1200)
    const rest = await apart()
    assert.ok(rest.drawn > 30000, 'nothing was drawn at rest')
    assert.ok(rest.changed < 0.015, `${(rest.changed * 100).toFixed(2)}% of its pixels differ at rest`)
  })
}

test('the opening builds the planet in layers', async () => {
  for (const page of both) page.site.buildTo(5, true)
  together(both, 1000)
  const { changed, marks } = await apart()
  assert.ok(marks[1] > 10000 && marks[1] < 60000, `${marks[1]} pixels drawn halfway`)
  assert.ok(changed < 0.02, `${(changed * 100).toFixed(2)}% differ halfway`)
})
