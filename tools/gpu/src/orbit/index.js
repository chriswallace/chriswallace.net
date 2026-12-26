// Draws the orbit on the GPU. `orbit.js` still owns every clock and every choice;
// it hands over the numbers for one frame, and this file paints them.
//
// Two passes. The first draws the planet or the keepsake by itself, as a light level
// and a depth for each pixel. The second sets it among the stars, spokes and dust,
// which share one depth buffer, and inks everything through the same dither.
import { draw, frame, storage, surface, target, uniforms } from 'vgpu'
import starShader from './stars.wgsl'
import spindleShader from './spindle.wgsl'
import dustShader from './dust.wgsl'
import planetShader from './planet.wgsl'
import ballShader from './ball.wgsl'
import boxShader from './boxes.wgsl'
import cardShader from './cards.wgsl'
import headShader from './head.wgsl'
import objectShader from './object.wgsl'

const MAX_CARDS = 160
const ART = 1 << 16
const nearest = { compare: 'greater-equal', write: true }

export async function createOrbitPainter(gpu, canvas) {
  const held = []
  const store = (data) => {
    const buffer = storage(gpu, data.byteLength, 'read')
    buffer.write(data)
    held.push(buffer)
    return buffer
  }
  const plain = () => new Float32Array(4)
  const values = {
    tones: Array.from({ length: 7 }, plain),
    belts: Array.from({ length: 6 }, () => new Float32Array([0, 1, 0, 0])),
    camera: plain(),
    size: [1, 1],
    center: [0, 0],
    object: [0, 0],
    home: 0, r: 1, clock: 0, spin: 0, far: 0, phase: 0, twist: 0, burst: 0, spread: 0, build: 1,
    spindle: 0, ringFade: 1, ambient: 1, sweep: 0, ringSpread: 0, ringHeight: 0, rings: 0, seed: 0, ready: 1,
  }
  const scene = uniforms(gpu, values)
  const view = uniforms(gpu, { x: plain(), y: plain(), z: plain() })
  const pose = uniforms(gpu, { yaw: [1, 0], pitch: [0, 1] })
  const screen = surface(gpu, canvas, {
    size: [canvas.width || 2, canvas.height || 2],
    depth: 'depth32float',
    clearColor: [0, 0, 0, 0],
    label: 'orbit',
  })
  // The object alone: how light each pixel is, and how near.
  const layer = (label) =>
    target(gpu, { size: [2, 2], format: 'rg32float', depth: 'depth32float', clearColor: [0, -20, 0, 0], label })
  const object = layer('object')
  // In a turn, a keepsake's far faces scatter too, so its cloud is as thick as it was solid.
  const behind = layer('behind')
  const paint = (shader, options = {}) => draw(gpu, { shader, depth: nearest, ...options })
  const spindle = paint(spindleShader, { blend: 'premultiplied', set: { scene } })
  const whole = paint(objectShader, {
    vertices: 6,
    entry: { vertex: 'vs_whole', fragment: 'fs_whole' },
    set: { scene, drawn: object },
  })
  const [loose, looser] = [object, behind].map((drawn) =>
    paint(objectShader, { entry: { vertex: 'vs_loose', fragment: 'fs_loose' }, set: { scene, drawn } }),
  )
  const stars = paint(starShader, { set: { scene } })
  const dust = paint(dustShader, { blend: 'premultiplied', set: { scene } })
  const planet = paint(planetShader, { vertices: 6, set: { scene } })
  const ball = paint(ballShader, { vertices: 6, set: { scene, pose } })
  // A keepsake's parts come in pairs: the near faces, and the far ones for its cloud.
  const both = (shader, options) =>
    ['greater-equal', 'less-equal'].map((compare) => paint(shader, { ...options, depth: { compare, write: true } }))
  const boxes = both(boxShader, { vertices: 6, set: { scene, view } })
  const cards = both(cardShader, { vertices: 6, set: { scene, view } })
  const head = both(headShader, { set: { scene, pose } })
  await Promise.all([
    ...[stars, spindle, dust, whole, loose, looser].map((item) => item.compile(screen)),
    ...[planet, ball, ...boxes, ...cards, ...head].map((item) => item.compile(object)),
  ])

  // The dust, the stars and the clouds change only when the reader shuffles them.
  let world, counts, worldBuffers = []
  function load(next) {
    world = next
    worldBuffers.forEach((buffer) => buffer.destroy())
    const from = held.length
    const points = new Float32Array(next.dust.length * 8)
    next.dust.forEach((p, i) => points.set([p.a, p.distance, p.belt, p.speed, p.light, p.lift, p.kick, 0], i * 8))
    const glints = []
    for (const star of next.stars) {
      glints.push(star.x, star.y, star.t, 0)
      // Twelve more pixels make a cross: the middle, then its arms outward.
      if (star.t < 0.19) for (let part = 1; part <= 13; part++) glints.push(star.x, star.y, star.t, part)
    }
    dust.set({ dust: store(points) })
    stars.set({ stars: store(new Float32Array(glints)) })
    planet.set({ gas: store(next.gas) })
    worldBuffers = held.splice(from)
    counts = { dust: next.dust.length, stars: glints.length / 4 }
  }

  // Each piece of pixel art is stored the first time it is placed. The little
  // monitor's own picture is repainted every frame, so it is sent again.
  const art = storage(gpu, ART * 4, 'read')
  const cardData = new Float32Array(MAX_CARDS * 16)
  const cardBuffer = storage(gpu, cardData.byteLength, 'read')
  for (const side of cards) side.set({ art, cards: cardBuffer })
  const shelf = new Map()
  let shelved = 0
  let cardCount = 0
  function shelve(part) {
    let at = shelf.get(part)
    if (at === undefined) {
      at = shelved
      shelf.set(part, at)
      shelved += part.pixels.length
      art.write(part.pixels, at * 4)
    } else if (part.live) art.write(part.pixels, at * 4)
    return at
  }
  const kits = new Map()
  let ballReady = false
  let headFaces = 0
  let queue = []
  const setView = ([x, y, z]) => view.set({ x: [...x, 0], y: [...y, 0], z: [...z, 0] })
  // `memories.js` calls these in place of its own pixel loops.
  const kit = {
    place(axes, trim) {
      setView(axes)
      if (!queue.some(([item]) => item === cards)) queue.push([cards])
      return (part, x, y, z, step = 0.25, angle = 0, flip = 1, u = part.width / 2, v = part.height / 2, sy = step) => {
        if (cardCount === MAX_CARDS) return
        const row = [x, y, z, angle, step, sy, flip, trim && part !== trim ? 1 : 0, u, v, part.width, part.height, shelve(part), 0, 0, 0]
        cardData.set(row, cardCount++ * 16)
      }
    },
    boxes(parts, axes) {
      let model = kits.get(parts)
      if (!model) {
        const data = parts.flatMap((p) => [p.x, p.y, p.z, p.tone, p.width, p.height, p.depth, 0])
        kits.set(parts, (model = { buffer: store(new Float32Array(data)), count: parts.length * 3 }))
      }
      setView(axes)
      for (const side of boxes) side.set({ boxes: model.buffer })
      queue.push([boxes, { instances: model.count }])
    },
    ball(yaw, pitch, lookup, stitches) {
      if (!ballReady) {
        ballReady = true
        const seam = new Float32Array(stitches.length * 8)
        stitches.forEach((s, i) => s && seam.set([s.tx, s.ty, s.tz, s.spacing, s.bx, s.by, s.bz, 0], i * 8))
        ball.set({ nearest: store(lookup), stitches: store(seam) })
      }
      pose.set({ yaw: [Math.cos(yaw), Math.sin(yaw)], pitch: [pitch, Math.sqrt(1 - pitch * pitch)] })
      queue.push([[ball]])
    },
    head(yaw, pitch, vertices, faces, texture) {
      if (!headFaces) {
        headFaces = faces.length
        const even = new Uint16Array(faces.length + (faces.length & 1))
        even.set(faces)
        const mesh = { vertices: store(vertices), faces: store(even), grain: store(texture) }
        for (const side of head) side.set(mesh)
      }
      pose.set({ yaw: [Math.cos(yaw), Math.sin(yaw)], pitch: [pitch, Math.sqrt(1 - pitch * pitch)] })
      queue.push([head, { vertices: headFaces }])
    },
  }

  let width = 0, height = 0
  function resize(w, h) {
    if (w === width && h === height) return
    width = w
    height = h
    screen.resize([w, h])
    object.resize([w, h])
    behind.resize([w, h])
  }
  const encode = (pass, side) => {
    for (const [sides, options] of queue) {
      pass.draw(sides[side], sides === cards ? { instances: cardCount } : options)
    }
  }

  // `state` is one frame of `orbit.js`; `build` fills the kit with the keepsake.
  function render(state, keepsake) {
    if (state.world !== world) load(state.world)
    const { tones, emphasis, opacity } = state
    for (let i = 0; i < 7; i++) {
      for (let k = 0; k < 3; k++) values.tones[i][k] = tones[i * 4 + k] / 255
    }
    for (let i = 0; i < 6; i++) {
      values.belts[i][0] = emphasis[i]
      values.belts[i][1] = opacity ? opacity[i] : 1
    }
    for (const name in state.scene) values[name] = state.scene[name]
    values.size[0] = width
    values.size[1] = height
    scene.set(values)
    queue = []
    cardCount = 0
    if (keepsake) keepsake(kit)
    else queue.push([[planet]])
    if (cardCount) cardBuffer.write(cardData.subarray(0, cardCount * 16))
    const { r, spread, ringFade } = values
    const side = 2 * Math.ceil(r * 1.7) + 1
    const deep = spread && queue.length > 0 && queue.every(([sides]) => sides.length > 1)
    frame(gpu, (f) => {
      if (queue.length) {
        f.pass({ target: object, clearDepth: 0 }, (pass) => encode(pass, 0))
        if (deep) f.pass({ target: behind, clearDepth: 1 }, (pass) => encode(pass, 1))
      }
      f.pass({ target: screen, clearDepth: 0 }, (pass) => {
        pass.draw(stars, { instances: counts.stars })
        if (ringFade) pass.draw(spindle, { instances: 192 * (Math.ceil(r * 0.32) + 1) })
        if (queue.length) {
          if (deep) pass.draw(looser, { instances: side * side })
          if (spread) pass.draw(loose, { instances: side * side })
          else pass.draw(whole)
        }
        if (ringFade) pass.draw(dust, { instances: counts.dust })
      })
    })
  }
  return { canvas, resize, render }
}
