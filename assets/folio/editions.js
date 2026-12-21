// One continuous print. Chapter boundaries are shared with the score.
// The desktop stays on the press as it connects to the web.
function createEditions(ctx, atlas, caption) {
  const cues = { manuscript: 1.05, print: 4.35, desktop: 7.95, web: 11.05, ai: 14.6, end: 18.7 }
  const chapters = [
    [cues.manuscript, 'The manuscript', 'We drew each letter by hand.'],
    [cues.print, 'Movable type', 'One page of type could make a thousand copies.'],
    [cues.desktop, 'The desktop', 'Cut and paste moved to the keyboard.'],
    [cues.web, 'The web', 'I got my start designing pages you could visit.'],
    [cues.ai, 'Artificial intelligence', 'Now I can sketch with words.'],
  ]
  const era = caption.querySelector('.era')
  const line = caption.querySelector('.line')
  const { min, max, sin, cos, PI, floor, abs } = Math
  const tau = 2 * PI
  function ease(t, a, b) {
    const f = max(0, min(1, (t - a) / (b - a)))
    return f * f * (3 - 2 * f)
  }

  const size = 622
  const half = size / 2
  const plates = [
    { x: 0, y: 0, start: cues.manuscript, end: cues.print, tip: [377, 497] },
    { x: 639, y: 0, start: cues.print, end: cues.desktop, tip: [163, 389] },
    { x: 0, y: 625, start: cues.desktop, end: cues.ai, tip: [343, 171] },
    { x: 639, y: 625, start: cues.ai, end: cues.end - 0.18, tip: [252, 167] },
  ]
  const page = document.createElement('canvas')
  const pen = page.getContext('2d', { willReadFrequently: true })
  let raster, pixels, hatch, wave
  const ivory = 0x00e8f6ff
  // Bake the print's fibres and contours once. Only vary ink coverage
  // along them. The engraved lines themselves stay registered throughout.
  function prepare() {
    if (raster || !atlas.naturalWidth || !pen) return
    page.width = page.height = size
    raster = pen.createImageData(size, size)
    pixels = new Uint32Array(raster.data.buffer)
    for (const p of plates) {
      pen.drawImage(atlas, p.x, p.y, size, size, 0, 0, size, size)
      const data = pen.getImageData(0, 0, size, size).data
      p.ink = new Uint8Array(size * size)
      for (let i = 0; i < p.ink.length; i++) p.ink[i] = max(0, data[i * 4 + 1] - 8)
    }
    let seed = 42
    hatch = new Uint8Array(pixels.length)
    wave = new Int16Array(pixels.length)
    for (let y = 0, i = 0; y < size; y++) {
      const bend = 17 * sin(y * 0.029) + 4 * sin(y * 0.146)
      for (let x = 0; x < size; x++, i++) {
        seed = (1664525 * seed + 1013904223) >>> 0
        const grain = seed >>> 24
        hatch[i] = x + y * 2 + floor(bend + 8 * sin(x * 0.023 + 0.015 * y))
        wave[i] = x + 0.27 * y + bend + 11 * sin(x * 0.052 + y * 0.024) + 0.42 * (grain - 128)
      }
    }
  }
  // Release a few grains from the moving boundary of each impression.
  // Sample actual ink so no particles lift from the blank paper.
  function shed(p, t) {
    const age = t - p.end
    if (abs(age) > 1.1) return
    const reach = sin(PI * ease(age, -1.1, 1.1))
    ctx.save()
    for (let i = 0; i < 5400; i++) {
      const pos = (i * 71879) % pixels.length
      if (p.ink[pos] < 92) continue
      const life = (age + 0.73 - wave[pos] * 0.00117) * 1.45
      if (life < 0 || life > 1) continue
      const a = sin(PI * life)
      const x = (pos % size) - half + life * (68 + 106 * sin(i * 19))
      const y = floor(pos / size) - half - life * (43 + 68 * cos(i * 7)) + 9 * a * sin(life * 4 + i)
      ctx.globalAlpha = a * reach * 0.72
      const r = 1 + (i % 4) * 0.65
      ctx.fillRect(x, y, r, r)
    }
    ctx.restore()
  }
  const flow = new Float32Array(256)
  function impression(p, t) {
    const enter = ease(t, p.start - 0.68, p.start + 0.72)
    const exit = ease(t, p.end - 0.7, p.end + 0.69)
    const lead = enter * 1110 - 157
    const trail = exit * 1110 - 157
    const ink = p.ink
    const sweep = enter < 1 || exit > 0
    const phase = t * 1.9
    for (let j = 0; j < 256; j++) {
      const a = (j * tau) / 256
      flow[j] = 0.92 + 0.095 * sin(phase - a) + 0.05 * cos(a * 3 + phase) + 0.043 * sin(a * 32 - phase)
    }
    // Both plates meet at the same travelling, dithered edge.
    for (let i = 0; i < ink.length; i++) {
      if (!ink[i]) {
        pixels[i] = 0
        continue
      }
      let v = ink[i] * flow[hatch[i]]
      if (sweep) {
        const d = min(lead - wave[i], wave[i] - trail)
        if (d < -48) {
          pixels[i] = 0
          continue
        }
        v = (v + min(1, v * 0.023) * max(0, 115 - abs(d) * 1.55)) * ease(d, -48, 67)
      }
      pixels[i] = ivory | (min(255, v) << 24)
    }
    pen.putImageData(raster, 0, 0)
    ctx.drawImage(page, -half, -half)
  }

  function sparkle(x, y, r, alpha) {
    if (alpha <= 0) return
    ctx.globalAlpha = alpha
    ctx.beginPath()
    ctx.moveTo(x - r, y)
    for (let j = 1; j < 8; j++) {
      const a = (j * PI) / 4
      const s = j % 2 ? r * 0.135 : r
      ctx.lineTo(x - s * cos(a), y - s * sin(a))
    }
    ctx.fill()
  }

  // The same graduated circle surrounds each instrument. A continuous
  // change in the engraving lathe's ratio takes it from ribbons to a grid.
  function border(t, ai) {
    const type = ease(t, cues.print - 0.9, cues.print + 0.95)
    const digital = ease(t, cues.desktop - 0.85, cues.desktop + 0.85)
    const leaves = 6 + 2 * type + 4 * digital - 6 * ai
    const reveal = ease(t, 0.44, 2.25)
    const span = reveal * tau
    ctx.save()
    ctx.rotate(-PI / 2 + t * 0.021)
    for (let j = 0; j < 15; j++) {
      ctx.globalAlpha = j === 0 ? 0.46 : 0.18
      ctx.lineWidth = j === 0 ? 1 : 0.74
      ctx.beginPath()
      const phase = (j * tau) / 15 + t * 0.25
      for (let k = 0; k <= 880 * reveal; k++) {
        const a = (k * tau) / 880
        const flute = cos(6 * a + phase + (leaves - 6) * sin(a * 2)) * 0.5 + 0.5
        const shape = flute * flute * (0.65 + 0.35 * cos(4 * a - t * 0.29))
        const r = 379 + (j === 0 ? 0 : 7 + (64 - 33 * digital + 45 * ai) * shape + 9 * sin(phase + 4 * a))
        ctx.lineTo(r * cos(a), r * sin(a))
      }
      ctx.stroke()
    }
    ctx.rotate(-t * 0.059)
    ctx.beginPath()
    ctx.arc(0, 0, 357, 0, span)
    ctx.globalAlpha = 0.32
    ctx.stroke()
    for (let j = 0; j < 240 * reveal; j++) {
      const a = (tau * j) / 240
      const major = j % 20 === 0
      const len = major ? 19 : j % 5 ? 4 : 10
      ctx.globalAlpha = major ? 0.84 : 0.5
      ctx.beginPath()
      ctx.moveTo(362 * cos(a), 362 * sin(a))
      ctx.lineTo((362 + len) * cos(a), (362 + len) * sin(a))
      ctx.stroke()
      if (major) sparkle(380 * cos(a), 380 * sin(a), j % 60 ? 6 : 13, 0.95)
    }
    ctx.restore()
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(side * 332, 0)
      ctx.lineTo(side * 545, 0)
      ctx.globalAlpha = 0.26 * reveal
      ctx.stroke()
      sparkle(side * 451, 0, 13, 0.86 * reveal)
      sparkle(side * 507, 0, 5, 0.77 * reveal)
    }
  }

  // A pulse leaves the cursor, drawing connections between distant pages.
  function network(t, progress) {
    if (!progress) return
    const from = [28, -122]
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? -1 : 1
      const y = (floor(i / 2) - 1.5) * 153
      const x = side * (478 - abs(y) * 0.38)
      const span = ease(progress, 0.042 * i, 0.68 + 0.042 * i)
      const phase = (t * 0.46 + i * 0.317) % 1
      const point = (u) => [
        from[0] + u * (x - from[0]),
        from[1] + u * (y - from[1]) + sin(PI * u) * (y * 0.68 - 60),
      ]
      ctx.beginPath()
      for (let j = 0; j <= 80; j++) ctx.lineTo(...point((span * j) / 80))
      ctx.globalAlpha = 0.54 * span
      ctx.setLineDash([2.5, 5])
      ctx.stroke()
      ctx.setLineDash([])
      sparkle(...point(span * phase), 9, span)
      if (span < 0.9) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.globalAlpha = (span - 0.9) * 8
      ctx.lineWidth = 1.6
      ctx.strokeRect(-27, -21, 54, 42)
      ctx.fillRect(-27, -13, 54, 1.8)
      ctx.fillRect(-20, -6, 14, 19)
      ctx.fillRect(0, -6, 19, 2)
      ctx.fillRect(0, 1, 16, 2)
      ctx.fillRect(0, 8, 11, 2)
      ctx.restore()
    }
  }

  function detail(p, t) {
    const [tx, ty] = p.tip
    const x = tx - half,
      y = ty - half
    const life = ease(t, p.start, p.start + 0.62) * (1 - ease(t, p.end - 0.68, p.end))
    if (!life) return
    if (p === plates[2]) {
      // CRT phosphor and an expanding click.
      ctx.globalAlpha = 0.19 * life
      for (let j = 0; j < 40; j++) ctx.fillRect(-71, -189 + j * 3.9, 182, 1.1)
      const click = ease(t, cues.web - 0.18, cues.web + 0.65)
      ctx.globalAlpha = life * sin(PI * click)
      ctx.beginPath()
      ctx.arc(x, y, 7 + 44 * click, 0, tau)
      ctx.stroke()
    }
    const strength = p === plates[3] ? 1.8 : 1
    const r = (28 + 8 * sin(t * 3.7)) * strength
    const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 1.7)
    halo.addColorStop(0, '#fffdf4')
    halo.addColorStop(0.18, '#fff8dc77')
    halo.addColorStop(1, '#fff0cc00')
    ctx.save()
    ctx.fillStyle = halo
    ctx.globalAlpha = life * 0.7
    ctx.fillRect(x - 2 * r, y - 2 * r, 4 * r, 4 * r)
    ctx.restore()
    sparkle(x, y, r, life)
  }

  function write(t) {
    let index = 0
    while (index + 1 < chapters.length && t >= chapters[index + 1][0]) index++
    const [start, label, text] = chapters[index]
    const end = chapters[index + 1]?.[0] ?? cues.end - 0.32
    const visibility = ease(t, start, start + 0.43) * (1 - ease(t, end - 0.44, end))
    caption.hidden = visibility <= 0
    if (!visibility) return
    if (era.textContent !== label) {
      era.textContent = label
      line.textContent = text
    }
    caption.style.opacity = visibility
  }

  function draw(t, w, h, scale) {
    if (t < 0.34) return
    prepare()
    write(t)
    const short = h / scale <= 540
    const unit = min(w / 1040, h / (short ? 1580 : 1430))
    const web = ease(t, cues.web - 0.16, cues.web + 1.2)
    const ai = ease(t, cues.ai - 0.84, cues.ai + 0.7)
    const fade = 1 - ease(t, cues.end - 1.42, cues.end)
    ctx.save()
    ctx.translate(w / 2, h * (short ? 0.37 : 0.425))
    ctx.scale(unit, unit)
    ctx.strokeStyle = ctx.fillStyle = '#fff9e8'
    ctx.lineWidth = 1
    ctx.globalCompositeOperation = 'lighter'
    ctx.save()
    ctx.scale(1 + 0.055 * (1 - fade), 1 + 0.055 * (1 - fade))
    ctx.strokeStyle = ctx.fillStyle = 'rgba(255,249,232,' + fade + ')'
    border(t, ai)
    network(t, web * (1 - ai))
    ctx.restore()
    ctx.globalCompositeOperation = 'source-over'
    for (const p of plates) {
      if (t < p.start - 0.68 || t > p.end + 1.1) continue
      ctx.save()
      const ratio = p === plates[2] ? 1 - 0.13 * web : 1
      ctx.scale(ratio, ratio)
      ctx.globalAlpha = p === plates[3] ? fade : 1
      if (raster) {
        if (t < p.end + 0.69) impression(p, t)
        shed(p, t)
        detail(p, t)
      }
      ctx.restore()
    }
    ctx.restore()
  }
  function stop() {
    caption.hidden = true
    era.textContent = line.textContent = ''
    page.width = 0
    for (const p of plates) p.ink = null
    raster = pixels = hatch = wave = null
  }
  return { prepare, draw, stop, cues, ai: cues.ai, duration: cues.end }
}
