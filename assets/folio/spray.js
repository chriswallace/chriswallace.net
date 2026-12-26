// The idle compass opens onto the orbit. ?intro=history plays the longer film.
// The drawing functions fill pixels in 2D until `gpu.js` is ready. After that each one
// hands its numbers to `painter` (tools/gpu/src/landing), which draws the same picture.
;(() => {
  const screen = document.querySelector('#machine')
  const boot = document.querySelector('#boot')
  const skip = document.querySelector('#skip-flight')
  const ink = document.querySelector('#ink')
  const caption = document.querySelector('#prologue')
  const ctx = ink.getContext('2d')
  const editions = new URLSearchParams(location.search).get('intro') === 'history'
    ? createEditions(ctx, caption)
    : null
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const { min, max, abs, cos, sin, sqrt, round, floor, PI } = Math
  const tau = PI * 2
  function ease(t, start, end) {
    const x = min(1, max(0, (t - start) / (end - start)))
    return x * x * (3 - 2 * x)
  }

  // Work in light levels so that crossings brighten like overlapping phosphor.
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
  const ramp = new Uint32Array(256)
  const silver = new Uint32Array(256)
  // Silver ink on the unpowered display.
  const stops = [
    [0, 31, 33, 32],
    [62, 77, 78, 75],
    [156, 149, 148, 142],
    [255, 204, 202, 195],
  ]
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1],
      b = stops[i]
    for (let j = a[0]; j <= b[0]; j++) {
      const f = (j - a[0]) / (b[0] - a[0])
      const channel = (k) => round(a[k] * (1 - f) + b[k] * f)
      ramp[j] = 0xff000000 | channel(1) | (channel(2) << 8) | (channel(3) << 16)
      // The ink sits over a changing sky during the push through the dial.
      silver[j] = (j << 24) | 0xc3cacc
    }
  }

  let w, h, cx, cy, radius, scale, light, bitmap, pixels
  let painter = null
  let frame,
    sound,
    returning = false,
    running = false
  let seed = 19
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const haze = Array.from({ length: 13200 }, () => ({
    a: rand() * tau,
    r: rand() ** 3,
    speed: rand(),
    flux: rand() ** 3,
  }))
  const grains = Array.from({ length: 3100 }, () => ({
    a: rand() * tau,
    offset: (rand() - 0.5) * rand() ** 3,
    z: rand() - 0.5,
    flux: rand() ** 3,
  }))

  function resize() {
    // Match the display up to a 4K backing store. Supersample hairlines on 1x panels.
    const width = screen.clientWidth,
      height = screen.clientHeight
    scale = min(3, max(1.5, devicePixelRatio), sqrt(8294400 / (width * height)))
    w = round(width * scale)
    h = round(height * scale)
    cx = w >> 1
    cy = round(h * 0.51)
    drawn = ''
    if (painter) {
      bitmap = true
      return painter.resize(w, h)
    }
    ink.width = w
    ink.height = h
    tool.width = w
    tool.height = h
    pen.imageSmoothingQuality = 'high'
    light = new Float32Array(w * h)
    bitmap = ctx.createImageData(w, h)
    pixels = new Uint32Array(bitmap.data.buffer)
  }
  function dot(x, y, power) {
    x = cx + round(x)
    y = cy + round(y)
    if (x >= 0 && x < w && y >= 0 && y < h) light[x + y * w] += power
  }
  // Split moving hairlines between adjacent samples. Loose spray still lands
  // on whole pixels to retain its grain.
  function stroke(x, y, power) {
    x += cx
    y += cy
    if (x < 0 || x >= w - 1 || y < 0 || y >= h - 1) return
    const i = floor(x) + floor(y) * w
    const fx = x - floor(x),
      fy = y - floor(y)
    light[i] += power * (1 - fx) * (1 - fy)
    light[i + 1] += power * fx * (1 - fy)
    light[i + w] += power * (1 - fx) * fy
    light[i + w + 1] += power * fx * fy
  }
  function glint(x, y, size, power) {
    if (painter) return painter.glint(cx + round(x), cy + round(y), size, power)
    dot(x, y, power * 2)
    for (let i = 1; i < size; i++) {
      const value = power * (1 - i / size) ** 2
      dot(x + i, y, value)
      dot(x - i, y, value)
      dot(x, y + i, value)
      dot(x, y - i, value)
    }
    const r = min(48, size * 1.1)
    for (let j = -floor(r); j <= r; j++)
      for (let i = -floor(r); i <= r; i++) {
        const d = (i * i + j * j) / (r * r)
        if (d < 1) dot(x + i, y + j, power * 0.43 * (1 - d) ** 4)
      }
  }
  function expose(lift, extent) {
    const tones = running && (returning || !editions) ? silver : ramp
    if (painter) return painter.develop(tones === silver)
    // Only the print moves at rest. Leave the surrounding paper untouched.
    const left = max(0, floor(cx - extent * 2.78))
    const top = lift ? 0 : max(0, floor(cy - extent * 1.65))
    const right = w - left,
      bottom = min(h, 2 * cy - top)
    for (let y = top; y < bottom; y++) {
      const row = (y & 3) * 4
      for (let x = left, i = y * w + left; x < right; x++, i++) {
        const v = light[i]
        if (!v) pixels[i] = 0
        else {
          const grain = (bayer[row + (x & 3)] - 7.5) * min(1.75, v * 0.065)
          pixels[i] = tones[min(255, floor(v + grain))]
          light[i] = 0
        }
      }
    }
    ctx.putImageData(bitmap, 0, 0, left, top, right - left, bottom - top)
  }

  // Fine divisions and the four cardinal points of the instrument.
  function dial(r, angle, power) {
    if (!power) return
    painter?.dial(r, angle, power)
    const samples = painter ? 0 : round(tau * r * 1.5)
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * tau
      const x = cos(a) * r,
        y = sin(a) * r
      stroke(x, y, power * 41)
      if (sin(a * 8 + angle * 8) > 0.64) stroke(x * 0.98, y * 0.98, power * 68)
    }
    const divisions = 240
    for (let i = 0; i < divisions; i++) {
      const a = (i * tau) / divisions + angle
      const x = cos(a),
        y = sin(a)
      const major = i % 20 === 0
      const length = painter ? 0 : r * (major ? 0.048 : i % 5 ? 0.012 : 0.025)
      for (let j = 0; j < length; j++) {
        const d = r * 1.008 + j
        stroke(x * d, y * d, power * (major ? 166 : 84))
      }
      if (i % 30 === 0) glint(x * r * 0.98, y * r * 0.98, 4 * scale, power * 176)
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; !painter && i < r * 0.18; i++) {
        const value = power * (1 - i / (r * 0.18))
        const d = (r * 1.08 + i) * sign
        dot(d, 0, value * 170)
        dot(0, d, value * 170)
      }
      glint(sign * r * 1.08, 0, 8, power * 186)
      glint(0, sign * r * 1.08, 8, power * 186)
    }
  }

  // Keep the hand, hinge and both needles in the engraving's 1448 x 1086 units.
  // Each jaw pivots around the pin. The ink jets use its transformed tip.
  const print = document.querySelector('#plate')
  const tool = document.querySelector('#dividers')
  const pen = tool.getContext('2d')
  // Cut through the paper between the fingers in the hand's coordinate space.
  // The two inner paths include the antialiased edges of the print.
  const hand = new Path2D(
    'M0 0H1448V730H780V424H570V428H551V446Q526 437 501 446V428H483V424H0Z' +
      'M587 246Q605 253 633 249Q645 262 667 274L644 291L625 302L604 310L582 325' +
      'L564 311Q570 289 561 272Q579 264 587 246Z' +
      'M514 306L520 307L526 336Q527 345 554 363L549 382L521 379L513 345Q517 320 514 306Z',
  )
  const jaws = [new Path2D('M0 495H526V1086H0Z'), new Path2D('M526 495H750V660H1448V1086H526Z')]
  const pin = new Path2D()
  pin.arc(526, 491, 52, 0, tau)
  // At rest both needles touch the dial. Solve for the angle of the
  // engraved arm (374 across, 542 down) and keep the hinge centred.
  const dialRatio = 1.074
  const restAngle = Math.asin((374 * dialRatio) / Math.hypot(374, 542)) - Math.atan2(374, 542)
  let drawn = ''
  function compass(t, power) {
    if (!power || !print.naturalWidth) {
      if (drawn && !painter) pen.clearRect(0, 0, tool.width, tool.height)
      drawn = ''
      return
    }
    if (!painter && (running || !drawn)) tool.style.opacity = power
    const unit = radius / 374
    const lift = ease(t, 0.32, 1.45)
    const extended = 0.09 + 0.21 * ease(w / h, 0.5, 0.94)
    const stance = restAngle + (extended - restAngle) * focus
    const angle = (stance + 0.062 * ease(t, 0, 0.58)) * (1 - lift)
    const tip = 374 * cos(angle) + 542 * sin(angle)
    const pivot = -(542 * cos(angle) - 374 * sin(angle)) - lift * 1600
    const pose = [angle.toFixed(5), lift.toFixed(5), unit, tool.width, tool.height, w, h].join()
    if (painter) painter.hand(handPieces(unit, angle, pivot), power)
    else if (pose !== drawn) engrave(unit, angle, pivot)
    drawn = pose
    sprays(t, power, unit, tip, lift)
  }
  // The same four placements as `engrave`, as one matrix each: [a, b, c, d, e, f].
  function handPieces(unit, angle, pivot) {
    const turned = ([a, b, c, d, e, f], rotation) => {
      const u = cos(rotation),
        v = sin(rotation)
      return [a * u + c * v, b * u + d * v, c * u - a * v, d * u - b * v, e, f]
    }
    const moved = ([a, b, c, d, e, f], x, y) => [a, b, c, d, a * x + c * y + e, b * x + d * y + f]
    const pinned = (matrix, rotation) => moved(turned(matrix, rotation), -526, -491)
    const base = moved([unit, 0, 0, unit, cx, cy], 0, pivot)
    const reach = max(1, (cy / unit - 390) / 610)
    const arm = moved(turned(base, -0.98 + angle * 0.08), 0, 48 * (reach - 1))
    const long = arm.map((n, i) => (i < 4 ? n * reach : n))
    return [pinned(long, 0), pinned(base, angle), pinned(base, -angle), pinned(base, 0)]
  }
  // Cut the print into its moving parts once. The GPU turns and scales them from then on.
  // Each cut waits until it is asked for, so that no frame has to hold all four.
  function cutPieces() {
    const cuts = [
      [hand, 0, 0, 1448, 730],
      [jaws[0], 0, 495, 526, 591],
      [jaws[1], 526, 495, 922, 591],
      [pin, 472, 437, 108, 108],
    ]
    return cuts.map(([path, x, y, width, height]) => () => {
      const sheet = document.createElement('canvas')
      sheet.width = width
      sheet.height = height
      const cut = sheet.getContext('2d', { willReadFrequently: true })
      cut.translate(-x, -y)
      cut.clip(path, 'evenodd')
      cut.drawImage(print, 0, 0)
      return { x, y, picture: cut.getImageData(0, 0, width, height) }
    })
  }
  function engrave(unit, angle, pivot) {
    pen.clearRect(0, 0, tool.width, tool.height)
    pen.save()
    pen.scale(tool.width / w, tool.height / h)
    pen.translate(cx, cy)
    pen.scale(unit, unit)
    pen.translate(0, pivot)
    function piece(path, rotation) {
      pen.save()
      pen.rotate(rotation)
      pen.translate(-526, -491)
      pen.clip(path, 'evenodd')
      pen.drawImage(print, 0, 0)
      pen.restore()
    }
    pen.save()
    // Extend the sleeve on tall screens, keeping the grip fastened to the
    // top of the pin. Scaling about its centre would draw a second hinge.
    const reach = max(1, (cy / unit - 390) / 610)
    pen.rotate(-0.98 + angle * 0.08)
    pen.translate(0, 48 * (reach - 1))
    pen.scale(reach, reach)
    piece(hand, 0)
    pen.restore()
    piece(jaws[0], angle)
    piece(jaws[1], -angle)
    piece(pin, 0)
    pen.restore()
  }
  function sprays(t, power, unit, tip, lift) {
    const spray = power * (0.82 + focus * 0.38 + t)
    painter?.sprays(radius, tip * unit, spray, clock, focus)
    for (const side of [-1, 1]) {
      const x = side * tip * unit,
        y = -lift * 1600 * unit
      glint(x, y, radius * 0.082, 315 * spray)
      if (painter) continue
      for (let j = 0; j < 1900; j++) {
        const p = grains[j + (side === 1 ? 1200 : 0)]
        const age = (p.a / tau + (clock + t * 2) * (0.43 + p.flux)) % 1
        const distance = age * radius * (0.6 + p.z * 0.6 + focus * 0.23)
        const height = (p.offset - 0.2 + 0.11 * sin(j * 8)) * sin(age * PI)
        const dx = side * distance + p.offset * age * radius
        const dy = radius * (height * (0.7 + focus * 0.45) + 0.2 * age * age)
        const v = spray * (1 - age) * (64 + p.flux * 324)
        dot(x + dx, y + dy, v)
        if (j % 5 === 0) {
          dot(x + dx + 1, y + dy, v)
          dot(x + dx, y + dy + 1, v)
          dot(x + dx + 1, y + dy + 1, v)
        }
      }
    }
  }

  // Trace the limb, then sweep a pen along successive lines of latitude.
  function engraving(r, time, power, progress) {
    if (painter) return painter.engraving(cx, cy, r, time, power, progress)
    const n = floor(r)
    const outline = ease(progress, 0, 0.6)
    const samples = round(tau * r * 1.5)
    for (let i = 0; i < samples * outline; i++) {
      const a = (i / samples) * tau
      stroke(r * sin(a), -r * cos(a), 92 * power)
    }
    for (let j = -n; j <= n; j++) {
      const y = j / r
      const edge = floor(sqrt(1 - y * y) * r)
      for (let i = -edge; i <= edge; i++) {
        const x = i / r
        const z = sqrt(max(0, 1 - x * x - y * y))
        const lit = max(0, -x * 0.68 - y * 0.56 + z * 0.38)
        const latitude = (y * 0.96 + x * 0.28 + 0.35 * z) * 0.94
        const line = latitude * 8 + 0.12 * sin(x * 7 + time) + time / tau
        const distance = abs(line - round(line))
        const hatch = 1 - ease(distance, 0.015 + lit * 0.055, 0.16 + lit * 0.065)
        const start = 0.1 + (latitude + 1) * 0.33 + (x * 0.96 - y * 0.28 + 1) * 0.09
        const drawn = ease(progress, start, start + 0.045)
        const value = hatch * (58 + 155 * lit) + 8 * lit
        light[cx + i + (cy + j) * w] += power * drawn * value
      }
    }
  }
  function rays(power) {
    if (!power) return
    if (painter) return painter.rays(radius, power)
    const count = 256
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count
      const x = cos(a),
        y = sin(a)
      const end = radius * (1.22 + 0.23 * (0.5 + cos(a * 8) * 0.5) + (i % 2) * 0.09)
      for (let j = radius * 1.18; j < end; j++) {
        stroke(j * x, j * y, power * (i % 2 ? 115 : 70))
      }
    }
  }

  function eclipse(r, phase, energy, time, power) {
    const dx = cos(phase),
      dy = sin(phase)
    if (painter) {
      painter.eclipse(phase, energy, time, power)
      return glint(dx * r, dy * r, r * (0.24 + energy * 0.25), power * 276)
    }
    const bound = min(cy, h - cy, round(r * 2.8))
    for (let y = -min(cy, bound); y < min(cy, bound); y++) {
      let i = (cy + y) * w + cx - min(cx, bound)
      for (let x = -min(cx, bound); x < min(cx, bound); x++, i++) {
        const d = sqrt(x * x + y * y) - r
        if (d < -1 || d > r * 1.8) continue
        const k = max(0, (x * dx + y * dy) / (r + d))
        const rim = max(0, d) / r
        const value = (37 + 58 * k ** 4 + energy * 54) / (1 + rim * 9)
        light[i] += power * (value * (1 - rim / 1.8) + (78 + 100 * k) / (1 + d * d))
      }
    }
    for (const p of haze) {
      const a = p.a + time * (0.07 + 0.1 * p.speed)
      const jet = 0.8 + 0.2 * sin(a * 16 + time)
      const distance = r * (1 + p.r * jet * (1.3 + energy))
      const strength = 0.55 + 0.45 * cos(a - phase)
      const angle = a + p.r * 0.68
      dot(
        distance * cos(angle),
        distance * sin(angle),
        power * (0.2 + strength) * (1 - p.r) * p.flux * (48 + 55 * energy) * min(1, r / 90),
      )
    }
    glint(dx * r, dy * r, r * (0.24 + energy * 0.25), power * 276)
  }

  function orbits(t, hole, orbit, energy, power, travel = 0) {
    const pitch = 1.29 * orbit * (1 - ease(t, 3.44, 4.64))
    const c = cos(pitch),
      s = sin(pitch)
    const bank = -0.38 * orbit + 0.72 * ease(t, 3.55, 5.64)
    const co = cos(bank),
      so = sin(bank)
    const open = ease(t, 0.34, 1.75)
    const speed = clock * 0.037 + t * 0.21 + open * 0.58
    for (let i = 0; i < 8; i++) {
      // The four finer orbits gain weight as the instrument opens.
      const reveal = i % 2 ? 0.42 + 0.58 * ease(t, 0.04 * i, 0.88 + 0.04 * i) : 1
      const k = i / 7
      // Separate depths let the etched ellipses slip past the camera in turn.
      const depth = 1 - travel * (1.14 + k * 0.68)
      if (depth < 0.09) continue
      // The rings fan out on separate axes and lock together from inside out.
      const angle = speed + (i * PI) / 8 + (1 - k) * t * 0.86
      const a = cos(angle),
        b = sin(angle)
      const tip = (1 - ease(t, 0.46 + k * 0.65, 2 + k * 0.64)) * (1.17 - focus * 0.032)
      const u = cos(tip),
        v = sin(tip)
      const r = 1 + (0.8 * k - 0.24) * open - 0.09 * sin(PI * open)
      const size = radius * r / depth
      const density = min(1, size / 210)
      const phase = clock * 0.062 + k * 42 + t * (0.45 + (1 - k) * 0.62)
      const pulse = ease(t, 0.11 * i, 0.11 * i + 0.45) * (1 - orbit)
      const brightness = (1.27 + focus * 0.23 + pulse + orbit * 0.68) * reveal * power * ease(depth, 0.09, 0.62)
      // Project the two basis vectors once per ring, then reuse them for all its grains.
      const xx = (a * co - b * c * so) * size
      const xy = (a * so + b * c * co) * size
      const xz = b * s
      const yx = (-b * u * co - (a * u * c - v * s) * so) * size
      const yy = (-b * u * so + (a * u * c - v * s) * co) * size
      const yz = a * u * s + v * c
      const project = (x, y, flux, lift = 0) => {
        const z = xz * x + yz * y
        const px = xx * x + yx * y - lift * so
        const py = xy * x + yy * y + lift * co
        if (z < 0 && px * px + py * py < hole * hole) return
        stroke(px, py, flux * (1 + z * 0.42))
      }
      const samples = min(9000, round(size * tau * 1.65))
      const count = floor(grains.length * (0.14 + orbit * 0.86) * density)
      painter?.ring({ across: [xx, xy], down: [yx, yy], lean: yz, size, brightness, phase, samples, grains: count })
      for (let j = 0; !painter && j < samples; j++) {
        const angle = (j / samples) * tau
        const x = cos(angle),
          y = sin(angle)
        const gleam = 0.55 + 0.45 * cos(angle - phase)
        const value = (36 + 90 * gleam ** 2) * brightness
        project(x, y, value)
        if (open && j % 3 && gleam > 0.3) project(x * 0.978, y * 0.978, value * 0.46 * open)
      }
      for (let j = 0; !painter && j < count; j++) {
        const p = grains[(j + 379 * i) % grains.length]
        const spray = p.offset * (0.38 + 0.35 * energy)
        const angle = p.a + phase - spray * 1.4
        const d = 1 + spray
        project(cos(angle) * d, sin(angle) * d, (9 + p.flux * 106) * brightness, p.z * energy * size * 0.025)
      }
      const x = cos(phase),
        y = sin(phase)
      const px = xx * x + yx * y,
        py = xy * x + yy * y
      if (px * px + py * py > hole * hole || xz * x + yz * y > 0) {
        glint(px, py, min(18, size * 0.035), 135 * brightness)
      }
    }
    painter?.orbits(hole, energy)
  }

  function instrument(elapsed, base) {
    const t = (elapsed * elapsed) / 4.8
    const open = ease(t, 0.1, 2.55)
    radius = base * (1 + 0.21 * open)
    const orbit = ease(t, 0.91, 2.62)
    const energy = ease(t, 0, 0.52)
    const hole = base * 0.26
    const phase = -2.18 + clock * 0.07 + tau * ease(t, 0, 1.47)
    const printPower = 1 - ease(elapsed, 0.32, 1.48)
    const fade = 1 - ease(elapsed, 0.24, 1.52)
    rays(printPower * 0.8)
    dial(radius * (dialRatio + orbit * 0.61), -clock * 0.024 - t * 0.27, (1 + 0.32 * focus + energy * 0.6) * fade)
    const progress = reduced.matches ? 1 : min(1, clock / 2.15)
    const etched = 1 - ease(elapsed, 0.14, 1.02)
    if (etched) {
      engraving(hole, clock * 0.35 + t, etched, progress)
      const corona = ease(progress, 0.6, 1) * (0.3 + 0.7 * energy) * etched
      if (corona) eclipse(hole, phase, energy, clock + t * 4, corona)
    }
    compass(t, printPower)
    orbits(t, hole, orbit, energy, fade)
  }

  // Fade the bands during the second half of the move. Reversing this
  // clock starts the pullback and the outer ring fade together.
  const dollyCues = { ringStart: 1.65, end: 3.12 }
  function dolly(elapsed, dt) {
    // Reverse the camera, but let the orbit, hand and dust keep moving in time.
    const { ringStart, end } = dollyCues
    const seconds = returning ? max(0, end - elapsed) : elapsed
    if (returning) {
      focus = ease(seconds, 0, 1.52)
      screen.style.setProperty('--texture', 0.7 * (1 - ease(seconds, 0, 2.6)))
    }
    const travel = ease(seconds, 0, end)
    const ringFade = min(1, max(0, (seconds - ringStart) / (end - ringStart)))
    const reveal = ease(seconds, 0.12, 0.93)
    const base = min(h * 0.151, w * 0.267)
    const hole = base * 0.26
    const globe = approach({
      travel,
      blue: ease(seconds, 0.55, end),
      reveal,
      ringFade,
      dt,
      engraving: { y: cy / scale, r: hole / scale },
    })
    // The hand is nearest, followed by the dial, then the fine orbital paths.
    const handDepth = 1 - travel * 2.42
    radius = base / max(0.21, handDepth)
    compass(0, ease(handDepth, 0.21, 0.79))
    const dialDepth = 1 - travel * 1.94
    if (dialDepth > 0.14) {
      const opacity = ease(dialDepth, 0.14, 0.78)
      radius = base / dialDepth
      rays(opacity * 0.8)
      dial(radius * dialRatio, -clock * 0.024 - travel * 0.15, (1 + 0.32 * focus) * opacity)
    }
    if (reveal < 1) {
      const progress = min(1, clock / 2.15)
      const origin = cy
      cy = round(globe.y * scale)
      engraving(globe.r * scale, clock * 0.35, 1 - reveal, progress)
      eclipse(globe.r * scale, -2.18 + clock * 0.07, 0, clock, 0.3 * ease(progress, 0.6, 1) * (1 - reveal))
      cy = origin
    }
    if (travel < 0.8) {
      radius = base
      orbits(0, hole, 0, travel, 1, travel)
      expose(true, base / max(0.1, dialDepth))
    }
    if (elapsed >= end) finish()
    else frame = requestAnimationFrame(draw)
  }

  let last = 0,
    clock = 0,
    focus = 0,
    start = 0
  function draw(now) {
    frame = null
    if (screen.hidden || document.hidden) return
    const dt = min(0.1, (now - last) / 1000)
    if (!painter && dt < (running ? 0.012 : 0.031) && !reduced.matches) {
      frame = requestAnimationFrame(draw)
      return
    }
    last = now
    if (!bitmap) resize()
    // Keep the instrument moving continuously through ignition.
    if (!reduced.matches) clock += dt
    if (!reduced.matches && !returning && (!running || now - start < 1520)) {
      const target = running || boot.matches(':hover, :focus-visible') ? 1 : 0
      focus += (target - focus) * (1 - Math.exp(-dt * 6))
      if (abs(target - focus) < 0.001) focus = target
    }
    const seconds = running ? max(0, (now - start) / 1000) : 0
    // Clear enlarged arcs on the same frame that restores the idle print.
    if (painter) painter.begin(cx, cy)
    else if (running || !drawn) ctx.clearRect(0, 0, w, h)
    if (running && (returning || !editions)) {
      dolly(seconds, dt)
      return painter?.present()
    }
    if (seconds < 1.52) {
      instrument(seconds, min(h * 0.151, w * 0.267))
      expose(running, radius)
    } else if (drawn) compass(0, 0)
    if (running) {
      const light = ease(seconds, 0, 1.7)
      const blue = ease(seconds, editions.ai - 0.8, editions.duration - 0.3)
      screen.style.setProperty(
        '--ground',
        'rgb(' +
          [31 - light * 18 + blue * 3, 33 - light * 17 + blue * 14, 32 - light * 13 + blue * 221]
            .map(round)
            .join(' ') +
          ')',
      )
      editions.draw(seconds, w, h, scale)
    }
    painter?.present()
    if (running && seconds >= editions.duration) finish(true)
    else if (!reduced.matches) frame = requestAnimationFrame(draw)
  }

  function refresh() {
    cancelAnimationFrame(frame)
    if (!ctx || screen.hidden || document.hidden) return
    last = 0
    frame = requestAnimationFrame(draw)
  }
  new ResizeObserver(() => {
    bitmap = null
    refresh()
  }).observe(screen)

  // Hand the drawing over once the shaders are ready, or take it back if the GPU goes
  // away. The film keeps its own 2D drawing, and a flight under way is left to finish.
  window.openingPlate = {
    wanted: !editions && !!ctx,
    get busy() {
      return running
    },
    parts: () => ({ grains, haze, pieces: cutPieces() }),
    upgrade(next) {
      painter = next
      bitmap = null
      drawn = ''
      if (painter) ink.width = tool.width = 0
      if (!screen.hidden) {
        cancelAnimationFrame(frame)
        last = 0
        draw(performance.now())
      }
    },
  }

  function silence() {
    sound?.stop()
    sound = null
  }
  function reset() {
    silence()
    editions?.stop()
    screen.style.removeProperty('--ground')
    screen.style.removeProperty('--texture')
    cancelAnimationFrame(frame)
    if (screen.hidden) {
      clock = 0
      ink.width = 0
      bitmap = pixels = light = null
      tool.width = 0
      // Give the memory back until the reader reboots.
      painter?.resize(1, 1)
      drawn = ''
    } else if (returning) {
      drawn = ''
      clock = max(clock, 2.15)
    }
    screen.classList.remove('running', 'diving', 'returning')
    screen.inert = false
    skip.hidden = true
    running = false
    returning = false
    focus = 0
    refresh()
  }
  function finish(intro = false) {
    if (intro) document.querySelector('#terminal').setAttribute('data-intro', '')
    cancelAnimationFrame(frame)
    location.hash = returning ? 'top' : 'terminal'
  }
  resetButton.onclick = (event) => {
    if (!ctx || reduced.matches || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    if (running || terminal.inert) return
    stopRipple()
    terminal.inert = true
    terminal.classList.add('receding')
    screen.inert = true
    screen.classList.add('diving', 'returning')
    screen.hidden = false
    returning = running = true
    start = performance.now()
    syncScore()
    refresh()
  }
  function launch(e) {
    e.preventDefault()
    if (running || screen.hidden || screen.inert) return
    window.machineSound?.start()
    running = true
    if (reduced.matches || !ctx) return finish()
    if (!editions) {
      screen.classList.add('diving')
      beginApproach()
    }
    sound = window.startBootAudio?.(0, editions?.cues ?? dollyCues)
    screen.inert = true
    screen.classList.add('running')
    skip.hidden = false
    skip.focus({ preventScroll: true, focusVisible: false })
    start = performance.now()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
  reduced.addEventListener('change', () => {
    if (running && reduced.matches) finish()
    else refresh()
  })
  window.addEventListener('hashchange', reset)
  window.addEventListener('pagehide', silence)
  function syncScore() {
    if (!running) return
    silence()
    if (!document.hidden && window.machineSound?.playing) {
      const cues = returning ? dollyCues : editions?.cues ?? dollyCues
      sound = window.startBootAudio?.((performance.now() - start) / 1000, cues, returning)
    }
  }
  window.addEventListener('machine-sound-change', syncScore)
  document.addEventListener('visibilitychange', () => {
    syncScore()
    refresh()
  })
  print.addEventListener('load', refresh)
  refresh()
  idle(() => {
    if (!screen.hidden && !reduced.matches) editions?.prepare()
  })
  boot.onclick = launch
  skip.onclick = () => finish()
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.isComposing) return
    if (running && e.key === 'Escape') finish()
    else if (!screen.hidden && e.key === 'Enter' && e.target === document.body) launch(e)
  })
})()
