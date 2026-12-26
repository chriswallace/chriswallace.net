// Orthographic pixel renderer. Planet and rings share a depth buffer. This file keeps
// every clock and choice, and draws in 2D. Once `gpu.js` has its shaders ready, `render`
// hands each frame to it instead (see `upgrade`), and both draw the same picture.
function createOrbit(canvas, describe, present) {
  // Redraw a still frame once a late model arrives; a running loop picks it up itself.
  let painter = null
  const drawMemory = makeMemories(() => {
    if (paused || !active) render()
  })
  let chapter = present,
    visible = present,
    turn = 1,
    direction = 1,
    rings = present + 1
  let yaw = 0,
    highlighted = -1

  const ctx = canvas.getContext('2d')
  const sky = canvas.parentElement
  const { sin, cos, sqrt, abs, min, max, PI, random } = Math
  const tau = 2 * PI
  const clamp = (x, lo, hi) => max(lo, min(x, hi))
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  // One ramp per timeline entry, from the computer's warm glow to today's blue.
  const palettes = [
    ['b12a10', 'bc351b', 'd9592c', 'ee8155', 'ffb083', 'ffdaad', 'fff9e7'],
    ['4b18b9', '602cc5', '8150d4', '9e77ea', 'caaaff', 'e7d3ff', 'fffaf0'],
    ['07553b', '116b4a', '288a5c', '59ad77', '9bd69d', 'd3efbc', 'ffffed'],
    ['794006', '98520c', 'bf7111', 'ec9a22', 'ffc450', 'ffe299', 'fffae8'],
    ['9c0042', 'b11257', 'd2376c', 'fc7199', 'ffa3be', 'ffd1db', 'fff9ee'],
    ['101ef0', '2536f3', '4656f8', '818dfd', 'acb7ff', 'd9e1ff', 'f8f7ef'],
  ].map((ramp) =>
    Uint8ClampedArray.from(
      ramp.flatMap((hex) =>
        hex
          .match(/../g)
          .map((v) => parseInt(v, 16))
          .concat(255),
      ),
    ),
  )
  const rgba = palettes[present].slice()
  // Radius limits and grain count for each chapter. The outer edge doubles
  // as the anchor for the chapter's links.
  const belts = [
    [1.22, 1.41, 1400],
    [1.44, 1.76, 5600],
    [1.91, 2.1, 2800],
    [2.16, 2.18, 520],
    [2.23, 2.27, 720],
    [2.33, 2.34, 250],
  ]
  const colors = new Uint32Array(rgba.buffer)
  const emphasis = new Float32Array(palettes.length)
  let paletteBlend = null
  let ringBlend = null
  let frame,
    bitmap,
    pixels,
    depth,
    w,
    h,
    cx,
    homeY,
    extent,
    active = false,
    paused = reduce.matches
  let last = 0,
    clock = 0,
    spin = 0,
    tilt = 0.33,
    roll = -0.38,
    velocity = 0,
    variant = 0,
    growth = 5,
    // The opening builds each keepsake in place instead of swinging it in:
    // 1 is whole, 0 is nothing; `building` is +1 while it grows, -1 while it clears.
    build = 1,
    building = 0,
    pointer,
    burst = 0,
    impulse = 0
  let seed = 847,
    scatterSeed = 0
  const dust = [],
    stars = []
  // The three together, as a new object each time they are remade.
  let world
  const gas = new Float32Array(512 * 256)
  const spiralX = new Float32Array(256),
    spiralY = new Float32Array(256)
  // A hover can move between rings while a selected chapter's colors are still settling.
  function changePalette() {
    paletteBlend = {
      from: rgba.slice(),
      to: palettes[(chapter + variant) % palettes.length],
      elapsed: 0,
    }
    if (paused || !active) updateLight(1)
  }
  function updateLight(dt) {
    if (ringBlend) {
      ringBlend.elapsed += dt
      const focus = 1 - (1 - min(1, ringBlend.elapsed / 0.4)) ** 3
      for (let i = 0; i < emphasis.length; i++) {
        emphasis[i] = ringBlend.from[i] * (1 - focus) + (i === highlighted ? focus : 0)
      }
      if (focus === 1) ringBlend = null
    }
    if (!paletteBlend) return
    paletteBlend.elapsed += dt
    const tint = 1 - (1 - min(1, paletteBlend.elapsed / 0.56)) ** 2
    const { from, to } = paletteBlend
    for (let i = 0; i < rgba.length; i++) {
      rgba[i] = from[i] + (to[i] - from[i]) * tint
    }
    const style = sky.parentElement.style
    style.setProperty('--orbit-ink', rgba.subarray(0, 3).join(' '))
    style.setProperty('--orbit-light', rgba.subarray(12, 15).join(' '))
    style.setProperty('--orbit-glow', rgba.subarray(16, 19).join(' '))
    if (tint === 1) paletteBlend = null
  }
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // Seamless cylindrical turbulence, sampled as the surface turns.
  function clouds() {
    const table = Float32Array.from({ length: 256 * 256 }, () => rand() - 0.5)
    function noise(u, period, y) {
      const x = u * period
      const i = Math.floor(x),
        j = Math.floor(y)
      let a = x - i,
        b = y - j
      a = a * a * (3 - 2 * a)
      b = b * b * (3 - 2 * b)
      // Wrap the last cell back to the first at this layer's own frequency.
      const at = (m, n) => table[(m % period) + ((n & 255) << 8)]
      return (
        (1 - b) * (at(i, j) * (1 - a) + at(i + 1, j) * a) +
        b * (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a)
      )
    }
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 512; x++) {
        const u = x / 512,
          v = y / 256
        const curl = noise(u, 8, v * 9) * 0.05 + noise(u, 32, v * 38) * 0.016 + noise(u, 64, v * 106) * 0.008
        const lat = v + curl
        const bands = 0.15 * sin(lat * 42) + 0.065 * sin(lat * 125) + 0.035 * cos(lat * 310)
        gas[y * 512 + x] =
          0.84 +
          bands +
          0.3 * noise(u, 16, lat * 42) +
          0.2 * noise(u, 64, lat * 91) +
          0.12 * noise(u, 256, lat * 180)
      }
  }
  function system() {
    clouds()
    dust.length = 0
    for (const [belt, [low, high, count]] of belts.entries()) {
      const drift = variant ? (rand() - 0.5) * 0.1 : 0
      for (let i = 0; i < count; i++) {
        const a = rand() * tau,
          distance = low + rand() * (high - low) + drift
        dust.push({
          a,
          distance,
          belt,
          speed: 0.4 / distance ** 1.5,
          light: 0.27 + rand() * 0.68 + sin(distance * 86) * 0.12,
          lift: (rand() - 0.5) * 0.027,
          kick: rand() ** 2,
        })
      }
    }
    stars.length = 0
    for (let i = 0; i < 290; i++) stars.push({ x: rand(), y: rand(), t: rand() * tau })
    world = { dust, stars, gas }
  }
  // Keep one projection for the mesh, its orbit and the glass links.
  let camera = roll,
    radius,
    unit
  function frameOrbit() {
    if (!w) return
    const portrait = clamp(((2 * extent) / w - 0.64) / 0.7, 0, 1)
    camera = roll - portrait * 0.59
    const c = cos(camera),
      s = sin(camera)
    const pitch = sin(abs(tilt) + 0.035)
    const horizontal = sqrt(c * c + s * s * pitch * pitch)
    const vertical = sqrt(s * s + c * c * pitch * pitch)
    radius = min(w * 0.308, (w * 0.2) / horizontal, extent * 0.56, (extent * 0.395) / vertical)
    const style = sky.parentElement.style
    style.setProperty('--sky-center', homeY * unit + 'px')
    style.setProperty('--sky-half', extent * unit + 'px')
    const arm = belts[chapter][1] * radius * unit
    style.setProperty('--arm-x', Math.round(max(radius * unit + 90, arm * c)) + 'px')
    style.setProperty('--arm-y', Math.round(arm * s) + 'px')
  }
  function resize() {
    // Reframe the paused scene behind an open project on rotation too.
    if (!active && !bitmap && !flight) return
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const size = max(width < 700 ? 0.95 : 1.18, width / 1300, height / 920)
    w = Math.round(width / size)
    h = Math.round(height / size)
    cx = w >> 1
    // Render the stars and spray behind the glass but frame the globe in the clear area.
    extent = sky.clientHeight / (2 * size)
    homeY = Math.round(sky.offsetTop / size + extent)

    unit = size
    frameOrbit()
    if (painter) {
      bitmap = true
      painter.resize(w, h)
    } else {
      canvas.width = w
      canvas.height = h
      bitmap = ctx.createImageData(w, h)
      pixels = new Uint32Array(bitmap.data.buffer)
      depth = new Float32Array(w * h)
    }
    render()
  }
  // In both directions the compass drives both canvases on one clock. The planet
  // starts inside its engraving and comes to rest in the live chapter frame.
  let flight = null
  const silver = [0, 32, 68, 106, 140, 169, 193]
  const developing = new Uint32Array(7)
  const developing8 = new Uint8Array(developing.buffer)
  function approach({ travel, blue, reveal, ringFade, dt, engraving }) {
    const first = !flight
    if (first && active) {
      // Take over from the live orbit without resetting the current chapter,
      // even if the user reboots mid-turn.
      dt = min(dt, (performance.now() - last) / 1000)
      active = false
      pointer = null
      schedule()
    } else if (first) {
      prepare()
      turn = build = 1
      visible = chapter
      rings = chapter + 1
      burst = impulse = velocity = building = 0
    }
    advance(dt, performance.now())
    flight = { travel, ringFade, engraving }
    for (let i = 0; i < silver.length; i++) {
      const mix = (channel, paper) => Math.round(paper + (rgba[i * 4 + channel] - paper) * blue)
      const shade = silver[i]
      developing[i] = 0xff000000 | mix(0, 31 + shade) | (mix(1, 33 + shade) << 8) | (mix(2, 32 + shade) << 16)
    }
    const ground = new Uint8Array(developing.buffer, 0, 3)
    sky.parentElement.style.setProperty('--ground', 'rgb(' + ground.join(' ') + ')')
    canvas.style.opacity = reveal
    if (painter) painter.canvas.style.opacity = reveal
    if (first) resize()
    else render()
    return flight
  }
  function render() {
    if (!bitmap) return
    // Open the orbit around the stage so dust clears the actors' faces.
    const agency = visible === 1
    const stage = agency || visible === 0 ? cos(PI * turn) ** 2 : 0
    const far = flight ? 1 - flight.travel : 0
    const pitch = tilt + 0.035 * sin(clock * 0.55) + stage * 0.49 + far * 0.32
    const c = cos(camera + far * 0.18),
      s = sin(camera + far * 0.18),
      p = sin(pitch),
      q = cos(pitch)
    const cy = flight ? homeY + (flight.engraving.y / unit - homeY) * far : homeY
    const r = far ? radius * (flight.engraving.r / (unit * radius)) ** far : radius
    if (flight) {
      // Return the projected silhouette in CSS pixels to register the fading engraving.
      flight.y = cy * unit
      flight.r = r * unit
    }
    // Each chapter leaves a band of particles behind. Scatter the outgoing
    // object, then pull the same field of pixels into the next one.
    const phase = turn === 1 ? 0 : sin(PI * turn) ** 2
    const spread = max(burst, phase)
    const twist = direction * phase * (turn < 0.5 ? 1 : -1)
    // The compass divisions stay registered to the object as each impression scatters.
    const ringFade = flight?.ringFade ?? 1
    const spindle = (1 - min(spread, 1)) * 0.45 * build ** 3
    // Each whole belt fades in place. Reading the same progress backwards
    // on reboot makes the outermost visible belt the first to disappear.
    const opacity = ringFade < 1 ? belts.map((_, index) => {
      const t = clamp((ringFade - index * 0.11) / (1 - chapter * 0.11), 0, 1)
      return t * t * (3 - 2 * t)
    }) : null
    const ambient = 1 - 0.65 * emphasis.reduce((sum, weight) => sum + weight, 0)
    const sweep = direction * phase * (1 - 2 * turn) * 2.4
    const ringSpread = max(phase * 0.37, burst * 1.65)
    const ringHeight = max(phase * 0.74, burst) * r
    // The chapter's keepsake, drawn with whatever `plot` it is given. Today has the planet.
    let hover = 0,
      keepsake = null
    if (visible !== present) {
      const arden = visible === 2
      const motion = visible === 3 ? spin * tau * 1.75 : (arden ? 0.14 : 0.24) * sin(clock * 0.72)
      const angle = (agency ? -0.09 : arden ? -0.095 : visible === 0 ? -0.18 : -0.35) + yaw + motion + twist * 1.32
      const view = agency ? 0.09 + 0.025 * sin(clock * 0.62) : visible === 0 ? 0.19 : 0.24
      hover = arden ? r * (0.18 + 0.045 * sin(clock * 1.48)) : 0
      keepsake = (plot) =>
        drawMemory(visible, angle, cx, cy - hover, r / 16, plot, view, { width: w, height: h }, clock)
    }
    if (painter) {
      return painter.render(
        {
          world,
          tones: flight ? developing8 : rgba,
          emphasis,
          opacity,
          scene: {
            camera: [c, s, p, q],
            center: [cx, cy],
            object: [cx, cy - hover],
            home: homeY,
            seed: scatterSeed,
            r, clock, spin, far, phase, twist, burst, spread, build,
            spindle, ringFade, ambient, sweep, ringSpread, ringHeight, rings,
          },
        },
        keepsake,
      )
    }
    pixels.fill(0)
    depth.fill(-10)
    const tones = flight ? developing : colors
    const put = (x, y, z, value, opacity = 1) => {
      x = Math.round(x)
      y = Math.round(y)
      if (x < 0 || x >= w || y < 0 || y >= h) return
      const i = y * w + x
      if (depth[i] > z) return
      depth[i] = z
      const tone = clamp(Math.floor(value * 6 + 0.9 - bayer[(x & 3) + (y & 3) * 4] / 16), 0, 6)
      if (opacity === 1) {
        pixels[i] = tones[tone]
        return
      }
      // Blend with the surface already under the ring, including the lit planet.
      const under = pixels[i] || tones[0]
      const over = tones[tone]
      for (let channel = 0; channel < 3; channel++) {
        const before = (under >>> (channel * 8)) & 255
        const after = (over >>> (channel * 8)) & 255
        bitmap.data[4 * i + channel] = before + (after - before) * opacity
      }
      bitmap.data[4 * i + 3] = 255
    }
    // Sparse glints stay still while the orbital plane rotates.
    for (const star of stars) {
      const depthScale = 1 - far * (0.12 + star.t * 0.06)
      const x = cx + (star.x * w - cx) * depthScale,
        y = cy + (star.y * h - homeY) * depthScale
      const fade = min(1, (h - y) / (h * 0.22), y / (h * 0.14))
      const a = fade * (0.22 + 0.17 * sin(clock * 1.3 + star.t))
      if (a > 0.09) put(x, y, -9, a)
      if (star.t < 0.19 && fade === 1) {
        put(x, y, -8, 0.93)
        for (let i = 1; i <= 3; i++) {
          put(x, y + i, -8, 0.75 - i * 0.18)
          put(x, y - i, -8, 0.75 - i * 0.18)
          if (i < 3) {
            put(x + i, y, -8, 0.74 - i * 0.2)
            put(x - i, y, -8, 0.74 - i * 0.2)
          }
        }
      }
    }
    // Keep the swirl close to the object. As the outgoing shape dissolves,
    // its pixels drift toward a shared cloud, then settle onto the next shape.
    const dissolve = phase ** 4
    const drift = (phase ** 3 * r * 1.8) / 255
    const expansion = max(phase * 0.84, burst * 2.6)
    if (spread) {
      for (let i = 0; i < 256; i++) {
        const t = i / 255
        const angle = twist * (0.42 + 1.32 * t) + burst * t
        const scale = (1 - dissolve) * (1 + expansion * t * t)
        spiralX[i] = cos(angle) * scale
        spiralY[i] = sin(angle) * scale
      }
    }
    function fragment(x, y, z, value) {
      if (build < 1) {
        // Lay the object down from the bottom up, a dithered layer at a time,
        // with a lit edge where it is being laid, like a print being pulled.
        const height = clamp((cy + r * 1.15 - y) / (r * 2.3), 0, 1)
        const level = height * 0.82 + (bayer[(x & 3) + (y & 3) * 4] / 16) * 0.18
        if (level > build || !build) return
        if (build - level < 0.035) value += 0.55
      }
      if (!spread) return put(x, y, z, value)
      const dx = x - cx,
        dy = y - cy
      // Seed once per turn so each pixel follows one path throughout the
      // exchange. Differences of random bytes bias the spray toward the center.
      const key = Math.imul(dx + dy * 4099, 0x9e3779b1) ^ scatterSeed
      const hash = Math.imul(key ^ (key >>> 16), 0x45d9f3b)
      const group = (key ^ (hash >>> 16)) & 255
      if (group < dissolve * 177) return
      const a = spiralX[group],
        b = spiralY[group]
      const kick = drift * (0.5 + (key >>> 24) / 510)
      const sx = ((hash & 255) - ((hash >>> 8) & 255)) * kick
      const sy = (((hash >>> 16) & 255) - (hash >>> 24)) * kick * 0.8
      const perspective = 1 / (1 - 0.18 * z * phase)
      put(
        cx + (dx * a - dy * b) * perspective + sx * c - sy * s,
        cy + (dy * a + dx * b) * perspective + sx * s + sy * c,
        z,
        value + (0.76 - value) * dissolve,
      )
    }
    for (let i = 0; ringFade && i < 192; i++) {
      const a = (i * tau) / 192
      const dx = cos(a),
        dy = sin(a)
      const end = 1.29 + cos(8 * a) * 0.12 + (i % 2 ? 0 : 0.1)
      for (let j = r * 1.1; j < r * end; j++) {
        put(cx + dx * j, cy + dy * j, -7, spindle * (i % 2 ? 0.45 : 0.75), ringFade)
      }
    }
    if (keepsake) {
      keepsake(fragment)
    } else {
      const n = Math.floor(r)
      for (let j = -n; j <= n; j++) {
        const y = j / r
        const edge = Math.floor(r * sqrt(max(0, 1 - y * y)))
        for (let i = -edge; i <= edge; i++) {
          const x = i / r
          const z = sqrt(max(0, 1 - x * x - y * y))
          const lat = (-x * s + y * c) * q - z * p
          const lon = Math.atan2(x * c + y * s, z * q + (-x * s + y * c) * p)
          const u = (lon / tau + spin + twist * 0.23) * 512
          const left = Math.floor(u)
          const row = clamp(Math.floor(128 + lat * 128), 0, 255) * 512
          const a = gas[row + (left & 511)]
          const shade = a + (gas[row + ((left + 1) & 511)] - a) * (u - left)
          const lit = max(0, -0.6 * x - 0.68 * y + 0.39 * z)
          const hatch = sin((lat + shade * 0.08) * r * 1.32)
          const light = 0.025 + lit ** 0.7 * shade * 1.18 + 0.63 * (1 - z) ** 4 + hatch * 0.15
          fragment(cx + i, cy + j, z, light)
        }
      }
    }
    if (!ringFade) {
      ctx.putImageData(bitmap, 0, 0)
      return
    }
    for (const point of dust) {
      if (opacity && !opacity[point.belt]) continue
      const weight = emphasis[point.belt]
      // A future chapter materializes grain by grain before its ring is unlocked.
      if (point.belt + point.kick > rings && point.kick >= weight * weight) continue
      const d = point.distance
      const a =
        point.a + clock * point.speed + spin * 2 + burst * point.kick + sweep * (0.76 + point.kick * 1.6)
      const x = cos(a) * d,
        z = sin(a) * d,
        y = z * p + point.lift
      const size = r * (1 + ringSpread * point.kick)
      const px = cx + (x * c - y * s) * size
      const py = cy + (x * s + y * c) * size + (point.light - 0.6) * ringHeight
      // The dark core widens slightly behind the planet. The penumbra
      // spreads much faster, so the outer rings return to sunlight gradually.
      const along = 0.73 * x - 0.684 * z
      const across = abs(0.684 * x + 0.73 * z)
      const core = 0.44 + 0.05 * along
      const penumbra = 0.54 + 0.46 * along
      const edge = along > 0 ? clamp((across - core) / penumbra, 0, 1) : 1
      const sun = 0.15 + 0.85 * edge * edge * (3 - 2 * edge)
      const light = point.light * ambient + 0.68 * weight
      put(px, py, z * q, sun * light, opacity ? opacity[point.belt] : 1)
    }
    ctx.putImageData(bitmap, 0, 0)
  }
  function advance(dt, now) {
    if (!paused) {
      turn = min(1, turn + dt / 0.86)
      if (building) {
        build = clamp(build + (building * dt) / (building > 0 ? 1.9 : 0.6), 0, 1)
        if (build === 0) {
          visible = chapter
          building = 1
        } else if (build === 1) building = 0
      }
      if (turn >= 0.5 && building >= 0) visible = chapter
      rings += clamp(chapter + 1 - rings, -dt * growth, dt * growth)
      if (abs(rings - chapter - 1) < 0.001) {
        rings = chapter + 1
        growth = 5
      }
      if (!pointer) yaw *= Math.exp(-3 * dt)
      clock += dt
      spin += dt * (0.017 + velocity)
      velocity *= Math.exp(-3 * dt)
      const target = pointer && !pointer.moved && now - pointer.start > 200 ? 1 : 0
      impulse += (target - burst) * dt * 62
      impulse *= Math.exp(-8 * dt)
      burst = clamp(burst + impulse * dt, 0, 1.2)
    }
    updateLight(dt)
  }
  function tick(now) {
    frame = null
    if (!active || document.hidden) return
    // The 2D drawing holds to 36 frames a second. The GPU keeps up with the display.
    if (painter || now - last >= 1000 / 36) {
      const dt = min(0.065, (now - last) / 1000)
      last = now
      advance(dt, now)
      render()
    }
    if (!paused) frame = requestAnimationFrame(tick)
  }
  function schedule() {
    if (frame) cancelAnimationFrame(frame)
    frame = null
    if (!active || document.hidden) return
    last = performance.now() - 35
    frame = requestAnimationFrame(tick)
  }
  function setPaused(value) {
    paused = value
    if (paused) {
      updateLight(1)
      burst = impulse = velocity = 0
      turn = 1
      visible = chapter
      rings = chapter + 1
      yaw = 0
      build = 1
      building = 0
    }
    schedule()
  }
  function scatter() {
    if (!paused) impulse = 11
  }
  function select(index, initial = false, travel = index < chapter ? -1 : 1) {
    if (index === chapter && !initial) return
    build = 1
    building = 0
    chapter = index
    frameOrbit()
    changePalette()
    describe(index, travel)
    if (paused || initial || !active) {
      direction = travel
      visible = index
      turn = initial && !paused ? 0.5 : 1
      yaw = 0
      rings = initial && !paused ? 0 : index + 1
      if (!active && !initial) render()
    } else if (turn === 1) {
      direction = travel
      scatterSeed = (random() * 0x100000000) | 0
      turn = 0
    } else if (turn >= 0.5) {
      // Scrubbing again while the next shape is forming sends its particles
      // back along their current paths, without snapping to the finished shape.
      direction *= -1
      turn = 1 - turn
    }
    schedule()
  }
  // Only deliberate navigation makes a sound. Intro and route changes use select directly.
  function choose(index, travel) {
    if (index === chapter) return
    select(index, false, travel)
    window.playTimelineTick?.(index)
  }
  function step(direction) {
    choose((chapter + direction + present + 1) % (present + 1), direction)
  }
  canvas.onpointerdown = (e) => {
    if (pointer || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    pointer = {
      anchor: e.clientX,
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      start: performance.now(),
      moved: false,
    }
  }
  canvas.onpointermove = (e) => {
    if (pointer?.id !== e.pointerId) return
    const dx = e.clientX - pointer.x,
      dy = e.clientY - pointer.y
    if (!pointer.moved && abs(dx) + abs(dy) < 4) return
    pointer.moved = true
    pointer.x = e.clientX
    pointer.y = e.clientY
    yaw += dx * 0.009
    const travel = e.clientX - pointer.anchor
    if (abs(travel) >= clamp(canvas.clientWidth / 6, 64, 150)) {
      step(travel < 0 ? 1 : -1)
      pointer.anchor = e.clientX
    }
    spin += dx * 0.0017
    tilt = clamp(tilt + dy * 0.005, -0.92, 0.92)
    frameOrbit()
    velocity = clamp(dx * 0.09, -1.5, 1.5)
    if (paused) schedule()
  }
  canvas.onpointerup = (e) => {
    if (pointer?.id !== e.pointerId) return
    if (!pointer.moved) step(1)
    if (paused) {
      yaw = 0
      schedule()
    }
    pointer = null
  }
  canvas.onlostpointercapture = () => {
    pointer = null
  }
  canvas.onkeydown = (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    if (!e.repeat && e.key.toLowerCase() === 'p') return setPaused(!paused)
    if (!e.repeat && e.key.toLowerCase() === 's') return shuffle()
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) return
    e.preventDefault()
    if (e.key === ' ' || e.key === 'ArrowRight') step(1)
    else if (e.key === 'ArrowLeft') step(-1)
    else tilt = clamp(tilt + (e.key === 'ArrowUp' ? -0.08 : 0.08), -0.92, 0.92)
    frameOrbit()
    if (paused) schedule()
  }
  function shuffle() {
    variant = (variant + 1) % palettes.length
    changePalette()
    tilt = 0.22 + random() * 0.36
    roll = (random() - 0.5) * 0.92
    frameOrbit()
    system()
    scatter()
    schedule()
  }
  reduce.onchange = () => setPaused(reduce.matches)
  document.addEventListener('visibilitychange', schedule)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(sky)
  setPaused(paused)
  function run(enabled) {
    if (flight) {
      flight = null
      canvas.style.removeProperty('opacity')
      painter?.canvas.style.removeProperty('opacity')
      sky.parentElement.style.removeProperty('--ground')
    }
    active = enabled
    if (!active && (paletteBlend || ringBlend)) {
      updateLight(1)
      render()
    }
    if (!active && !bitmap && canvas.clientWidth) {
      active = true
      prepare()
      resize()
      active = false
    }
    if (active) {
      if (!dust.length) system()
      resize()
    } else pointer = null
    schedule()
  }
  // The opening's way from one keepsake to the next: clear the one shown from
  // the top down, then build the next from the bottom up, with no spin.
  function buildTo(index, first = false) {
    if (paused) return select(index, true)
    if (index === chapter && !first) return
    direction = 1
    turn = 1
    yaw = 0
    chapter = index
    frameOrbit()
    changePalette()
    describe(index, 1)
    if (first) {
      visible = index
      build = 0
      building = 1
      rings = 0
      growth = 1.2
      if (!active) render()
    } else building = -1
    schedule()
  }
  function prepare() {
    if (!dust.length) system()
    // The opening print and the Now planet share the same band pattern.
    return gas
  }
  // Lay the rings down one chapter at a time, starting after a pause.
  function count(perSecond, delay = 0) {
    if (paused) return
    growth = perSecond
    rings = Math.min(rings, -delay * perSecond)
    schedule()
  }
  function highlight(index) {
    if (index === highlighted) return
    highlighted = index
    ringBlend = { from: emphasis.slice(), elapsed: 0 }
    if (paused || !active) {
      updateLight(1)
      schedule()
    }
  }
  // Take over from the 2D drawing between two frames, or give the work back to it if
  // the GPU goes away. Both draw the same pixels, so the change does not show.
  function upgrade(next) {
    painter = next
    if (bitmap) {
      bitmap = null
      if (painter) painter.canvas.style.opacity = canvas.style.opacity
      if (!dust.length) system()
      const running = active
      active = true
      resize()
      active = running
    }
    // Keep the 2D canvas for the pointer and the keys, but not its pixels.
    if (painter) canvas.width = canvas.height = 1
    schedule()
  }
  return { run, select, choose, highlight, prepare, count, buildTo, approach, upgrade }
}
