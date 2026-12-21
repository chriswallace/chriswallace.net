// The eight loops of the monogram are circles viewed at an angle.
// Powering on unfolds them into a common orbital plane, then carries us through it.
;(() => {
  const screen = document.querySelector('#machine')
  const boot = document.querySelector('#boot')
  const skip = document.querySelector('#skip-flight')
  const ink = document.querySelector('#ink')
  const ctx = ink.getContext('2d')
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
  // Cobalt and paper give way to the vermilion of the first chapter.
  const stops = [
    [0, 16, 30, 240, 177, 42, 16],
    [62, 63, 77, 241, 210, 85, 53],
    [156, 170, 178, 248, 249, 165, 110],
    [255, 247, 246, 237, 255, 248, 227],
  ]
  let previousWarmth
  function setPalette(warmth) {
    if (warmth === previousWarmth) return
    previousWarmth = warmth
    const blend = (stop, k) => stop[k] + warmth * (stop[k + 3] - stop[k])
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      for (let j = a[0]; j <= b[0]; j++) {
        const f = (j - a[0]) / (b[0] - a[0])
        const channel = (k) => round(blend(a, k) * (1 - f) + blend(b, k) * f)
        ramp[j] = 0xff000000 | channel(1) | (channel(2) << 8) | (channel(3) << 16)
      }
    }
  }

  let w, h, cx, cy, radius, light, bitmap, pixels
  let frame,
    sound,
    running = false
  let seed = 19
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const stars = Array.from({ length: 1050 }, () => ({
    x: rand() * 2 - 1,
    y: rand() * 2 - 1,
    z: rand(),
    flux: rand() ** 4,
  }))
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
    const size = max(1 / min(devicePixelRatio, 1.5), screen.clientWidth / 1440, screen.clientHeight / 1080)
    w = ink.width = round(screen.clientWidth / size)
    h = ink.height = round(screen.clientHeight / size)
    cx = w >> 1
    cy = round(h * 0.52)
    radius = min(h * 0.184, w * 0.31)
    const resolution = min(2, devicePixelRatio, 2560 / screen.clientWidth)
    tool.width = round(screen.clientWidth * resolution)
    tool.height = round(screen.clientHeight * resolution)
    drawn = ''
    light = new Float32Array(w * h)
    bitmap = ctx.createImageData(w, h)
    pixels = new Uint32Array(bitmap.data.buffer)
  }
  function dot(x, y, power) {
    x = cx + round(x)
    y = cy + round(y)
    if (x >= 0 && x < w && y >= 0 && y < h) light[x + y * w] += power
  }
  function glint(x, y, size, power) {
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
  function expose() {
    for (let y = 0, i = 0; y < h; y++) {
      const row = (y & 3) * 4
      for (let x = 0; x < w; x++, i++) {
        const v = light[i]
        if (!v) pixels[i] = ramp[0]
        else {
          const grain = (bayer[row + (x & 3)] - 7.5) * min(1.75, v * 0.065)
          pixels[i] = ramp[min(255, floor(v + grain))]
        }
      }
    }
    ctx.putImageData(bitmap, 0, 0)
  }

  function starfield(time, speed, hole) {
    for (const p of stars) {
      const z = 1.06 - ((p.z + speed) % 1)
      const x = (p.x * w * 0.45) / z,
        y = (p.y * h * 0.45) / z
      if (abs(x) > cx || abs(y) > cy || x * x + y * y < hole * hole) continue
      const value = (29 + 139 * p.flux + 62 * speed) * (0.83 + 0.17 * sin(time + p.z * 54))
      const steps = floor(min(speed, 1) * sqrt(x * x + y * y) * (1.2 - z) * 0.2)
      if (p.flux > 0.86 && !steps) glint(x, y, 5, value)
      else dot(x, y, value)
      for (let i = 1; i < steps; i++) {
        const k = 1 + (i / steps) * (1.2 - z) * 0.18
        dot(x * k, y * k, value * (1 - i / steps))
      }
    }
  }

  // Fine divisions and the four cardinal points of the instrument.
  function dial(r, angle, power) {
    if (!power) return
    const samples = round(tau * r * 1.5)
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * tau
      const x = cos(a) * r,
        y = sin(a) * r
      dot(x, y, power * 29)
      dot(x * 1.063, y * 1.063, power * 14)
      if (sin(a * 8 + angle * 8) > 0.34) dot(x * 0.98, y * 0.98, power * 53)
    }
    for (let i = 0; i < 240; i++) {
      const a = (i * tau) / 240 + angle
      const x = cos(a),
        y = sin(a)
      const major = i % 10 === 0
      const length = r * (major ? 0.048 : i % 5 ? 0.012 : 0.025)
      for (let j = 0; j < length; j++) {
        const d = r * 1.008 + j
        dot(x * d, y * d, power * (major ? 126 : 57))
      }
      if (i % 30 === 0) glint(x * r * 0.98, y * r * 0.98, 5, power * 176)
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < r * 0.18; i++) {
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
    'M0 0H1448V730H780V424H570V483H483V424H0Z' +
      'M587 246Q605 253 633 249Q645 262 667 274L644 291L625 302L604 310L582 325' +
      'L564 311Q570 289 561 272Q579 264 587 246Z' +
      'M514 306L520 307L526 336Q527 345 554 363L549 382L521 379L513 345Q517 320 514 306Z',
  )
  const jaws = [new Path2D('M0 495H526V1086H0Z'), new Path2D('M526 495H750V660H1448V1086H526Z')]
  const pin = new Path2D()
  pin.arc(526, 491, 52, 0, tau)
  // The engraving only moves when the reader points at Boot or the flight starts.
  // Repaint its 4-megapixel canvas only then, not on every frame of the idle loop.
  let drawn = ''
  function compass(t, power) {
    if (!power || !print.naturalWidth) {
      if (drawn) pen.clearRect(0, 0, tool.width, tool.height)
      drawn = ''
      return
    }
    const unit = radius / 374
    const lift = ease(t, 0.32, 1.45)
    const stance = 0.05 + 0.21 * ease(w / h, 0.5, 0.94)
    const angle = (stance + 0.05 * focus + 0.12 * sin(t * 6) * ease(t, 0, 0.4)) * (1 - lift)
    const tip = 374 * cos(angle) + 542 * sin(angle)
    const pivot = -(542 * cos(angle) - 374 * sin(angle)) - lift * 1600
    const pose = [angle.toFixed(5), lift.toFixed(5), tool.width, tool.height, w, h].join()
    if (pose !== drawn) {
      drawn = pose
      engrave(unit, angle, pivot)
    }
    sprays(t, power, unit, tip, lift)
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
    const reach = max(1, (cy / unit - 390) / 610)
    pen.scale(reach, reach)
    piece(hand, -0.98 + angle * 0.08)
    pen.restore()
    piece(jaws[0], angle)
    piece(jaws[1], -angle)
    piece(pin, 0)
    pen.restore()
  }
  function sprays(t, power, unit, tip, lift) {
    const spray = power * (1 + focus * 0.5 + t)
    for (const side of [-1, 1]) {
      const x = side * tip * unit,
        y = -lift * 1600 * unit
      glint(x, y, radius * 0.11, 370 * spray)
      for (let j = 0; j < 1900; j++) {
        const p = grains[j + (side === 1 ? 1200 : 0)]
        const age = (p.a / tau + (clock + t * 2) * (0.43 + p.flux)) % 1
        const distance = age * radius * (0.6 + p.z * 0.71 + focus * 0.35)
        const height = (p.offset - 0.24 + 0.11 * sin(j * 8)) * sin(age * PI)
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

  // A woodcut sun. Its curved hatching follows the surface as it turns.
  function engraving(r, time, power) {
    const n = floor(r)
    for (let j = -n; j <= n; j++) {
      const y = j / r
      const edge = floor(sqrt(1 - y * y) * r)
      for (let i = -edge; i <= edge; i++) {
        const x = i / r
        const z = sqrt(max(0, 1 - x * x - y * y))
        const lit = max(0, -x * 0.68 - y * 0.56 + z * 0.38)
        const line = y * 0.96 + x * 0.28 + 0.35 * z
        const hatch = 0.5 + 0.5 * sin(line * 145 + 1.2 * sin(x * 7 + time) + time)
        const texture = min(1, max(0, 0.11 + (lit - hatch) * 2.8))
        const value = 290 * texture + 115 * lit + 235 * (1 - z) ** 5
        light[cx + i + (cy + j) * w] = power * value
      }
    }
  }
  function rays(power) {
    if (!power) return
    for (let i = 0; i < 224; i++) {
      const a = (i * tau) / 224
      const x = cos(a),
        y = sin(a)
      const end = radius * (1.23 + 0.33 * (0.5 + cos(a * 8) * 0.5) + (i % 2) * 0.12)
      for (let j = radius * 1.18; j < end; j++) {
        dot(j * x, j * y, power * (i % 2 ? 80 : 52))
      }
    }
  }

  function eclipse(r, phase, energy, time) {
    const dx = cos(phase),
      dy = sin(phase)
    const bound = min(cy, h - cy, round(r * 2.8))
    for (let y = -min(cy, bound); y < min(cy, bound); y++) {
      let i = (cy + y) * w + cx - min(cx, bound)
      for (let x = -min(cx, bound); x < min(cx, bound); x++, i++) {
        const d = sqrt(x * x + y * y) - r
        if (d < -1 || d > r * 1.8) continue
        const k = max(0, (x * dx + y * dy) / (r + d))
        const rim = max(0, d) / r
        const value = (37 + 58 * k ** 4 + energy * 54) / (1 + rim * 9)
        light[i] += value * (1 - rim / 1.8) + (78 + 100 * k) / (1 + d * d)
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
        (0.2 + strength) * (1 - p.r) * p.flux * (48 + 55 * energy) * min(1, r / 90),
      )
    }
    glint(dx * r, dy * r, r * (0.24 + energy * 0.25), 276)
  }

  function orbits(t, hole, orbit, dive, energy) {
    const pitch = 1.29 * orbit * (1 - ease(t, 3.44, 4.64))
    const c = cos(pitch),
      s = sin(pitch)
    const bank = -0.38 * orbit + 0.72 * ease(t, 3.55, 5.64)
    const co = cos(bank),
      so = sin(bank)
    const open = ease(t, 0.34, 1.75)
    const speed = clock * 0.037 + t * 0.21 + open * 0.58
    for (let i = 0; i < 8; i++) {
      const k = i / 7
      // The rings fan out on separate axes and lock together from inside out.
      const angle = speed + (i * PI) / 8 + (1 - k) * t * 0.86
      const a = cos(angle),
        b = sin(angle)
      const tip = (1 - ease(t, 0.46 + k * 0.65, 2 + k * 0.64)) * (1.17 - focus * 0.032)
      const u = cos(tip),
        v = sin(tip)
      const r = 1 + (0.8 * k - 0.24) * open - 0.09 * sin(PI * open)
      const depth = 1 - dive * (1 + k * 1.8)
      if (depth < 0.04) continue
      const size = (radius * r) / depth
      const density = min(1, size / 210)
      const phase = clock * 0.062 + k * 42 + t * (0.45 + (1 - k) * 0.62)
      const pulse = ease(t, 0.11 * i, 0.11 * i + 0.45) * (1 - orbit)
      const brightness = 1.08 + focus * 0.26 + pulse + orbit * 0.68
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
        dot(px, py, flux * (1 + z * 0.42))
      }
      const samples = min(3000, round(size * tau * 1.45))
      for (let j = 0; j < samples; j++) {
        const angle = (j / samples) * tau
        const x = cos(angle),
          y = sin(angle)
        const gleam = 0.55 + 0.45 * cos(angle - phase)
        const value = (36 + 90 * gleam ** 2) * brightness
        project(x, y, value)
        if (j % 3 && gleam > 0.3) project(x * 0.978, y * 0.978, value * 0.46)
      }
      const count = floor(grains.length * (0.32 + orbit * 0.68) * density)
      for (let j = 0; j < count; j++) {
        const p = grains[(j + 379 * i) % grains.length]
        const spray = p.offset * (0.38 + 0.35 * energy + dive * 0.65)
        const angle = p.a + phase - spray * 1.4
        const d = 1 + spray
        project(cos(angle) * d, sin(angle) * d, (9 + p.flux * 106) * brightness, p.z * energy * size * 0.025)
      }
      const x = cos(phase),
        y = sin(phase)
      const px = xx * x + yx * y,
        py = xy * x + yy * y
      if (px * px + py * py > hole * hole || xz * x + yz * y > 0)
        glint(px, py, min(18, size * 0.035), 135 * brightness)
    }
  }

  // The corona streams past the camera as the last ring clears the lens.
  function crossing(t, hole, dive) {
    const flare = ease(t, 4.35, 5.34)
    const surge = ease(t, 5.26, 5.86)
    for (const p of haze) {
      const z = 1.03 - ((p.speed + dive * 0.89) % 1)
      const a = p.a + 0.26 * sin(p.a * 8) * (1 - p.r) + z * 1.2 - dive * 1.6
      const r = (radius * (0.028 + 0.22 * p.r + surge * 0.18)) / z
      if (r < hole || r > max(w, h)) continue
      const x = r * cos(a),
        y = r * sin(a)
      const value = flare * (0.25 + p.flux) * (50 + surge * 92)
      dot(x, y, value)
      if (p.flux < 0.65) continue
      const tail = min(68, round(r * dive * 0.14))
      for (let i = 1; i < tail; i++) {
        const k = 1 + i / r
        dot(x * k, y * k, value * (1 - i / tail))
      }
    }
    glint(0, 0, radius * (0.13 + surge * 0.78) * flare, (260 + 310 * surge) * flare)
  }

  let last = 0,
    clock = 0,
    focus = 0,
    start = 0
  function draw(now) {
    frame = null
    if (screen.hidden || document.hidden) return
    const dt = min(0.1, (now - last) / 1000)
    if (dt < (running ? 0.014 : 0.04) && !reduced.matches) {
      frame = requestAnimationFrame(draw)
      return
    }
    last = now
    if (!bitmap) resize()
    if (!running && !reduced.matches) {
      clock += dt
      const lit = boot.matches(':hover, :focus-visible')
      focus += ((lit ? 1 : 0) - focus) * (1 - Math.exp(-dt * 6))
    }
    const t = running ? max(0, (now - start) / 1000) : 0
    const orbit = ease(t, 0.91, 2.62)
    const energy = ease(t, 0, 0.52) * (1 - ease(t, 3.68, 4.9))
    const dive = min(1, max(0, (t - 4.1) / 1.77)) ** 2
    const hole =
      radius * (0.335 - 0.09 * sin(PI * ease(t, 0, 1.5)) + orbit * 0.14) * (1 - ease(t, 3.74, 5.01))
    const phase = -2.18 + clock * 0.07 + tau * ease(t, 0, 1.47) + t * 0.46
    setPalette(ease(t, 4.94, 5.72))
    const printPower = 1 - ease(t, 0.52, 1.48)
    light.fill(0)
    rays(printPower)
    starfield(clock + t, dive * 1.64, hole)
    dial(
      radius * (1.074 + orbit * 0.61),
      -clock * 0.024 - t * 0.27,
      (1 + 0.32 * focus + energy * 0.6) * (1 - ease(t, 0.93, 2.49)),
    )
    if (hole > 1) {
      eclipse(hole, phase, energy, clock + t * 4)
      if (printPower) engraving(hole, clock * 0.35 + t, printPower)
    }
    compass(t, printPower)
    orbits(t, hole, orbit, dive, energy)
    if (t > 4.35) crossing(t, hole, dive)
    expose()
    if (t >= 5.79) finish(true)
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

  function silence() {
    sound?.stop()
    sound = null
  }
  function reset() {
    silence()
    cancelAnimationFrame(frame)
    if (screen.hidden) {
      ink.width = 0
      bitmap = pixels = light = null
      tool.width = 0
      drawn = ''
    }
    screen.classList.remove('running')
    screen.inert = false
    skip.hidden = true
    running = false
    focus = 0
    refresh()
  }
  function finish(intro = false) {
    if (intro) document.querySelector('#terminal').setAttribute('data-intro', '')
    // Leave the last warm frame on screen until the route swaps both scenes
    // in the same paint. The first chapter continues the particle motion.
    cancelAnimationFrame(frame)
    location.hash = 'terminal'
  }
  function launch(e) {
    e.preventDefault()
    if (running || screen.hidden) return
    running = true
    if (reduced.matches || !ctx) return finish(true)
    sound = window.startBootAudio?.()
    screen.inert = true
    screen.classList.add('running')
    skip.hidden = false
    skip.focus({ preventScroll: true, focusVisible: false })
    start = performance.now()
    refresh()
  }
  reduced.addEventListener('change', () => {
    if (running && reduced.matches) finish(true)
    else refresh()
  })
  window.addEventListener('hashchange', reset)
  window.addEventListener('pagehide', silence)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence()
    refresh()
  })
  print.addEventListener('load', refresh)
  refresh()
  boot.onclick = launch
  skip.onclick = () => finish()
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.isComposing) return
    if (running && e.key === 'Escape') finish()
    else if (!screen.hidden && e.key === 'Enter' && e.target === document.body) launch(e)
  })
})()
