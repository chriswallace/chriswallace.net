// Each chapter is a small printing plate. Sample its ink once so every particle
// launches from the drawn symbol, including its cutouts, at any display scale.
// Every print here draws in 2D until `gpu.js` is ready, then `site.js` gives each one a
// painter (tools/gpu/src/marks), which takes the same print and the same flecks.
window.prints = []
;(() => {
  const plates = [
    'M5 2V27L12 21L17 31L22 28L17 19H28Z',
    'M15 1h2v4q6 2 3 8l9 17L17 15h-2L3 30l9-17q-3-6 3-8ZM14 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 19q0 5 5 5-5 0-5 6 0-6-5-6 5 0 5-5Z',
    'M16 1l8 10h-4l7 7h-5l8 8H18v5h-4v-5H2l8-8H5l7-7H8Z',
    'M16 1a15 15 0 1 0 0 30a15 15 0 1 0 0-30ZM6 7L8 6Q10 8 11 10L13 9L14 11L12 12Q13 16 12 20L14 21L13 23L11 22Q10 24 8 26L6 25Q8 23 9 21L7 20L8 18L10 19Q11 16 10 13L8 14L7 12L9 11Q8 9 6 7ZM26 7L24 6Q22 8 21 10L19 9L18 11L20 12Q19 16 20 20L18 21L19 23L21 22Q22 24 24 26L26 25Q24 23 23 21L25 20L24 18L22 19Q21 16 22 13L24 14L25 12L23 11Q24 9 26 7Z',
    'M7 1 31 7 25 31 1 25ZM14 12l6 1.5-1.5 6-6-1.5Z',
  ]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  document.querySelectorAll('#timeline button').forEach((button, index) => {
    const canvas = document.createElement('canvas')
    canvas.width = 184
    canvas.height = 124
    canvas.setAttribute('aria-hidden', 'true')
    button.prepend(canvas)
    const ctx = canvas.getContext('2d')
    const stamp = new Path2D(plates[index] || '')
    if (!plates[index]) {
      for (let i = 0; i < 8; i++) {
        const loop = new Path2D()
        loop.ellipse(16, 16, 5.3, 14.5, (i * Math.PI) / 8, 0, Math.PI * 2)
        stamp.addPath(loop)
      }
    }
    ctx.fillStyle = ctx.strokeStyle = '#fffdf2'
    ctx.lineWidth = 1.12
    ctx.translate(92, 62)
    ctx.scale(1.6, 1.6)
    ctx.translate(-16, -16)
    const particles = []
    const inMark = (x, y) =>
      plates[index] ? ctx.isPointInPath(stamp, x, y, 'evenodd') : ctx.isPointInStroke(stamp, x, y)
    for (let x = 66; x <= 118; x += 2) {
      for (let y = 36; y <= 88; y += 2) {
        const side = x < 92 ? -1 : 1
        if (!inMark(x, y) || inMark(x + 2 * side, y)) continue
        particles.push({
          x: (x - 92) / 1.6 + 16,
          y: (y - 62) / 1.6 + 16,
          side,
        })
      }
    }
    let frame
    let hovering = false
    let painter = null
    const flecks = new Float32Array(particles.length * 4)
    window.prints.push({
      canvas,
      color: [255, 253, 242],
      most: particles.length,
      upgrade(next) {
        cancelAnimationFrame(frame)
        painter = null
        draw()
        painter = next
        painter?.load(ctx.getImageData(0, 0, canvas.width, canvas.height))
        draw()
      },
    })
    function launch(p, start) {
      p.start = start
      p.life = 420 + Math.random() * 220
      p.vx = p.side * (6 + Math.random() * 35)
      p.vy = Math.random() * 34 - 27
    }
    function draw(now) {
      frame = null
      if (!painter) {
        ctx.clearRect(-42, -23, 116, 78)
        ctx.globalAlpha = 1
        if (plates[index]) ctx.fill(stamp, 'evenodd')
        else ctx.stroke(stamp)
      }
      if (now === undefined || reduced.matches) return painter?.render(1, flecks, 0)
      let count = 0
      const held = hovering || button.matches(':focus-visible')
      let active = false
      for (const p of particles) {
        // Recycle flecks individually to keep the stream free of loop seams.
        if (now >= p.start + p.life) {
          if (!held) continue
          launch(p, now)
        }
        active = true
        const t = (now - p.start) / p.life
        if (t < 0) continue
        let x = p.x + p.vx * t
        let y = p.y + p.vy * t + 12 * t * t
        if (painter) {
          // The 2D drawing steps a fleck a whole unit at a time. Here it can glide.
          flecks.set([(x - 16) * 1.6 + 92, (y - 16) * 1.6 + 62, 2.4, 1 - t], 4 * count++)
          continue
        }
        ctx.globalAlpha = 1 - t
        ctx.fillRect(Math.round(x), Math.round(y), 1.5, 1.5)
      }
      painter?.render(1, flecks, count)
      if (active) frame = requestAnimationFrame(draw)
    }
    function scatter() {
      if (frame !== null || reduced.matches) return
      const start = performance.now()
      for (const p of particles) launch(p, start + Math.random() * 200)
      frame = requestAnimationFrame(draw)
    }
    draw()
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return
      hovering = true
      scatter()
    })
    button.addEventListener('pointerleave', () => {
      hovering = false
    })
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) scatter()
    })
    new MutationObserver(() => {
      if (
        button.hasAttribute('aria-current') &&
        !document.querySelector('#terminal').classList.contains('loading')
      )
        scatter()
    }).observe(button, { attributes: true, attributeFilter: ['aria-current'] })
  })
})()

// Send flecks from the star in the seal into the actual strokes of each label.
;(() => {
  const seal = document.querySelector('#identity')
  const screen = seal.querySelector('canvas')
  const ctx = screen.getContext('2d')
  const ink = screen.cloneNode()
  const plate = ink.getContext('2d', { willReadFrequently: true })
  const { width, height } = screen
  const desktop = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 641px)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const labels = ['Chris Wallace', 'AI Builder', 'Product Designer', 'Creative Technologist']
  let next = 0
  let dots = []
  let frame
  let hovering = false
  let focused = false
  let progress = 0
  let painter = null
  let flecks = new Float32Array(0)
  window.prints.push({
    canvas: screen,
    color: [248, 247, 239],
    most: Math.ceil(width / 3) * Math.ceil(height / 3),
    upgrade(next) {
      painter = next
      ctx.clearRect(0, 0, width, height)
      painter?.load(plate.getImageData(0, 0, width, height))
      draw(progress)
    },
  })

  function typeset(label) {
    plate.clearRect(0, 0, width, height)
    plate.font = '440 56px Shoulders, sans-serif'
    plate.fillStyle = ctx.fillStyle = '#f8f7ef'
    const metrics = plate.measureText(label)
    plate.fillText(
      label,
      72,
      (height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
      width - 84,
    )
    const print = plate.getImageData(0, 0, width, height)
    painter?.load(print)
    const pixels = print.data
    dots = []
    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
        const alpha = pixels[(y * width + x) * 4 + 3] / 255
        if (!alpha) continue
        dots.push({
          x,
          y,
          alpha,
          delay: ((x - 72) / metrics.width) * 0.42 + Math.random() * 0.12,
        })
      }
    }
  }
  function draw(t) {
    if (!painter) ctx.clearRect(0, 0, width, height)
    if (t <= 0) return painter?.render(0, flecks, 0)
    // Settle into the unsampled letterforms for sharp type at rest.
    const crisp = Math.max(0, (t - 0.68) / 0.32)
    if (crisp > 0 && !painter) {
      ctx.globalAlpha = crisp
      ctx.drawImage(ink, 0, 0)
    }
    if (t >= 1) return painter?.render(1, flecks, 0)
    if (flecks.length < dots.length * 4) flecks = new Float32Array(dots.length * 4)
    let count = 0
    for (const dot of dots) {
      const u = Math.min(1, (t - dot.delay) / 0.46)
      if (u <= 0) continue
      const flow = 1 - (1 - u) ** 3
      const x = dot.x - Math.min(98, dot.x) * (1 - flow)
      const y = height / 2 + (dot.y - height / 2) * flow
      const alpha = dot.alpha * Math.min(1, 5 * u) * (1 - crisp)
      if (painter) {
        flecks.set([x, y, 3, alpha], 4 * count++)
        continue
      }
      ctx.globalAlpha = alpha
      ctx.fillRect(x, y, 3, 3)
    }
    painter?.render(crisp, flecks, count)
  }
  function flow(show) {
    cancelAnimationFrame(frame)
    if (show) {
      const label = labels[next]
      next = (next + 1) % labels.length
      seal.setAttribute('aria-label', label + ', show next role')
      typeset(label)
      progress = 0
    } else seal.setAttribute('aria-label', 'Chris Wallace, show next role')
    const start = performance.now()
    const from = progress
    const target = show ? 1 : 0
    function step(now) {
      const elapsed = Math.max(0, now - start)
      if (reduced.matches || !desktop.matches) progress = target
      else if (show) progress = Math.min(1, elapsed / 620)
      else progress = Math.max(0, from - elapsed / 310)
      draw(progress)
      if (progress !== target) frame = requestAnimationFrame(step)
    }
    step(start)
  }

  function configure() {
    hovering = focused = false
    seal.disabled = !desktop.matches
    // The heading already identifies Chris when the seal is decorative.
    seal.setAttribute('aria-hidden', String(seal.disabled))
    flow(false)
  }
  desktop.addEventListener('change', configure)
  configure()
  seal.onpointerenter = (e) => {
    if (seal.disabled || e.pointerType !== 'mouse') return
    hovering = true
    if (!focused) flow(true)
  }
  seal.onpointerleave = () => {
    hovering = false
    if (!focused) flow(false)
  }
  seal.onfocus = () => {
    focused = seal.matches(':focus-visible')
    if (focused && !hovering) flow(true)
  }
  seal.onblur = () => {
    focused = false
    if (!hovering) flow(false)
  }
  seal.onclick = (e) => {
    if (focused && !e.detail) flow(true)
  }
})()
