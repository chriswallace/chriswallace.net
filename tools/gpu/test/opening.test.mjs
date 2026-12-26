// The engraved instrument at rest, and the flight through it into the orbit.
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { openBoth, openingOf, orbitOf, compare, paper, together } from './pictures.mjs'

Math.random = () => 0.3719
// One device pixel for each of CSS's keeps the pictures small.
const screen = { width: 1000, height: 700, dpr: 1, top: 70, sky: 400 }
const both = await openBoth({ screen })
after(() => setTimeout(() => process.exit(), 20))
const apart = async (of) => compare(await of(both[0]), await of(both[1]), paper)

test('the compass at rest', async () => {
  together(both, 1500)
  const { mean, marks } = await apart(openingOf)
  assert.ok(marks[0] > 40000, 'nothing was drawn')
  assert.ok(mean < 1, `${mean.toFixed(2)} levels apart on average`)
})

test('the flight', async () => {
  for (const page of both) page.tap('#boot')
  for (const at of [0.5, 1, 1.5, 2, 2.5]) {
    together(both, 500)
    const { mean } = await apart(openingOf)
    assert.ok(mean < 1, `${mean.toFixed(2)} levels apart after ${at} s`)
  }
  const { mean, marks } = await apart(orbitOf)
  assert.ok(marks[0] > 20000, 'the planet is missing')
  assert.ok(mean < 1, `the planet is ${mean.toFixed(2)} levels apart`)
})
