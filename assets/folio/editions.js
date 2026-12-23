// Five instruments made of light share a dial and a clock.
function createEditions(ctx, caption) {
  const cues = { manuscript: 1.05, print: 5.25, desktop: 9.75, web: 13.75, ai: 18.2, end: 23.2 }
  const chapters = [
    [cues.manuscript, '1200s', 'The manuscript', 'People drew each letter by hand.'],
    [cues.print, '1450s', 'Movable type', 'One page of type could make a thousand copies.'],
    [cues.desktop, '1980s', 'The desktop', 'Cut and paste moved to the keyboard.'],
    [cues.web, '1990s–2000s', 'The web', 'I got my start designing pages you could visit.'],
    [cues.ai, '2020s', 'Artificial intelligence', 'Now I can sketch with words.'],
  ]
  const period = caption.querySelector('.period')
  const era = caption.querySelector('.era-name')
  const line = caption.querySelector('.line')
  const { min, max, sin, cos, PI, floor, abs } = Math
  const tau = 2 * PI
  function ease(t, a, b) {
    const f = max(0, min(1, (t - a) / (b - a)))
    return f * f * (3 - 2 * f)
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
      if (j % 3 === 0) {
        const r = 416 + 12 * sin(a * 6 + t * 1.5)
        ctx.globalAlpha = 0.64
        ctx.fillRect(r * cos(a) - 1.6, r * sin(a) - 1.6, 3.2, 3.2)
      }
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

  // Build the instruments once in object space. Each strand consists of
  // individual beads, with a separate light level for edges and interior.
  function model(build) {
    const points = []
    let group = 0
    function bead(x, y, z, light) {
      points.push(x, y, z, light, group)
    }
    function line(a, b, light = 1, spacing = 1.5) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2]
      const n = Math.ceil(Math.sqrt(dx * dx + dy * dy + dz * dz) / spacing)
      for (let i = 0; i < n; i++) bead(a[0] + (dx * i) / n, a[1] + (dy * i) / n, a[2] + (dz * i) / n, light)
    }
    function path(vertices, light = 1, spacing) {
      for (let i = 1; i < vertices.length; i++) line(vertices[i - 1], vertices[i], light, spacing)
    }
    // Parallel strands define the sides of a casting. Only the front,
    // right and top face the camera during these small changes in yaw.
    function panel(x, y, z, w, h, r = 0, light = 1) {
      r = min(r, w / 2, h / 2)
      const right = x + w,
        bottom = y + h
      if (!r)
        return path(
          [
            [x, y, z],
            [right, y, z],
            [right, bottom, z],
            [x, bottom, z],
            [x, y, z],
          ],
          light,
        )
      line([x + r, y, z], [right - r, y, z], light)
      line([x + r, bottom, z], [right - r, bottom, z], light)
      line([x, y + r, z], [x, bottom - r, z], light)
      line([right, y + r, z], [right, bottom - r, z], light)
      for (let i = 0; i <= r; i++) {
        const a = (PI * i) / (2 * r),
          dx = r * (1 - cos(a)),
          dy = r * (1 - sin(a))
        bead(x + dx, y + dy, z, light)
        bead(right - dx, y + dy, z, light)
        bead(x + dx, bottom - dy, z, light)
        bead(right - dx, bottom - dy, z, light)
      }
    }
    function casing(x, y, z, w, h, depth, r, light = 1) {
      panel(x, y, z, w, h, r, light)
      panel(x + 4, y + 4, z, w - 8, h - 8, max(0, r - 3), light * 0.57)
      const n = Math.ceil(depth / 5)
      for (let i = 1; i <= n; i++) {
        const d = z - (depth * i) / n
        const edge = i === n ? 1 : i % 7 === 0 ? 0.44 : 0.16
        line([x + r, y, d], [x + w - r, y, d], light * edge)
        line([x + w, y + r, d], [x + w, y + h - r, d], light * edge * 0.8)
        if (r)
          for (let k = 0; k <= r; k++) {
            const a = (PI * k) / (2 * r)
            bead(x + w - r + r * cos(a), y + r - r * sin(a), d, light * edge)
          }
      }
      for (const [u, v] of [
        [x + r, y],
        [x + w, y + h - r],
        [x + w, y + r],
        [x + w - r, y],
      ])
        line([u, v, z], [u, v, z - depth], light * 0.85)
    }
    // The same pen strokes become metal, then small letters on glass.
    function initial(x, y, z, w, h, weight, depth, edgeOnly = false) {
      const nodes = [
        [0.08, 0],
        [0.29, 1],
        [0.5, 0.08],
        [0.71, 1],
        [0.92, 0],
      ]
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = nodes[i],
          [bx, by] = nodes[i + 1]
        const width = weight * (i % 2 ? 0.52 : 1)
        const n = Math.ceil(width / 2.8)
        for (let j = 0; j <= n; j++) {
          if (edgeOnly && j !== 0 && j !== n) continue
          const offset = width * (j / n - 0.5)
          const v = j / n
          const ridge = depth * sin(PI * v)
          line(
            [x + w * ax + offset, y + ay * h, z + ridge],
            [x + w * bx + offset, y + by * h, z + ridge],
            j === 0 || j === n ? 1.45 : 0.38 + 0.52 * (1 - v),
          )
        }
      }
      for (const u of [0.08, 0.5, 0.92]) {
        const top = y + (u === 0.5 ? 0.08 * h : 0)
        for (let k = 0; k < (edgeOnly ? 1 : weight * 0.28); k += 2)
          line([x + w * u - weight + k, top + k, z], [x + w * u + weight - k, top + k, z], 1)
      }
    }
    build({
      bead,
      line,
      path,
      panel,
      casing,
      initial,
      part: (id) => {
        group = id
      },
    })
    return new Float32Array(points)
  }

  function manuscript({ bead, initial }) {
    initial(-212, -135, 14, 424, 292, 56, 22)
    // Twisting illuminated leaves, in opposing pairs around the initial.
    function leaf(side, a, b, c, d, width, depth) {
      for (let i = 0; i <= 220; i++) {
        const t = i / 220,
          u = 1 - t
        const x = u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0]
        const y = u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]
        const dx = u * u * (b[0] - a[0]) + 2 * u * t * (c[0] - b[0]) + t * t * (d[0] - c[0])
        const dy = u * u * (b[1] - a[1]) + 2 * u * t * (c[1] - b[1]) + t * t * (d[1] - c[1])
        const len = Math.sqrt(dx * dx + dy * dy) || 1
        const open = sin(PI * t)
        const strands = Math.ceil(width / 3)
        for (let j = 0; j <= strands; j++) {
          const v = (2 * j) / strands - 1
          const r = width * 0.5 * open * v
          bead(
            side * (x + (r * dy) / len),
            y - (r * dx) / len,
            depth * open + 12 * v * sin(t * tau),
            j % 4 === 0 ? 0.83 : 0.34,
          )
        }
      }
    }
    for (const s of [-1, 1]) {
      leaf(s, [2, -118], [4, -180], [-56, -210], [9, -248], 21, 56)
      leaf(s, [171, -137], [255, -143], [283, -66], [239, -52], 12, 21)
      leaf(s, [239, -52], [205, -44], [210, -86], [236, -73], 12, 8)
      leaf(s, [12, -94], [45, -254], [190, -298], [245, -189], 14, 41)
      leaf(s, [245, -189], [286, -104], [145, -155], [217, -186], 10, 36)
      leaf(s, [19, -101], [0, -192], [20, -237], [78, -268], 32, 38)
      leaf(s, [44, -159], [58, -234], [130, -233], [156, -208], 42, 42)
      leaf(s, [41, -153], [86, -197], [142, -201], [177, -166], 28, 45)
      leaf(s, [0, 233], [123, 162], [262, 235], [253, 53], 13, 42)
      leaf(s, [253, 53], [231, -49], [146, 92], [216, 84], 12, 51)
      leaf(s, [46, 214], [143, 126], [168, 151], [195, 73], 35, 31)
      leaf(s, [54, 211], [128, 179], [191, 226], [196, 256], 38, 37)
      leaf(s, [0, 233], [35, 209], [98, 232], [109, 271], 24, 30)
      leaf(s, [231, 146], [230, 74], [282, 87], [266, -36], 31, 28)
    }
  }

  function typeBlock({ line, panel, casing, initial }) {
    casing(-174, -175, 169, 348, 350, 338, 12)
    for (const z of [145, 44, 35, -111]) {
      line([-164, -177, z], [168, -177, z], 0.94)
      line([175, -163, z], [175, 165, z], 0.85)
    }
    for (let k = -150; k < 155; k += 6) {
      line([k, -176, 138], [k, -176, 56], k % 30 === 0 ? 0.75 : 0.18)
      line([175, k, -102], [175, k, 24], 0.26)
    }
    panel(-155, -156, 172, 310, 312, 8, 0.78)
    for (let inset = 0; inset < 105; inset += 6) {
      panel(-148 + inset, -149 + inset, 170, 296 - 2 * inset, 298 - 2 * inset, 8, 0.135)
    }
    for (let j = 0; j < 6; j++) initial(-125, -116, 175 + j * 5, 250, 242, 37, 0, true)
    initial(-125, -116, 209, 250, 242, 40, 8)
  }

  function desktop({ bead, line, panel, casing, initial, part }) {
    // Bezel, curved glass, vents, drive and foot.
    casing(-186, -204, 66, 324, 324, 225, 22)
    for (let x = -182; x < 137; x += 5) {
      const edge = x < -157 || x > 109
      const light = 0.16 + 0.08 * cos(0.07 * x)
      line([x, -181, 66], [x, edge ? 97 : -174, 66], light)
      if (!edge) line([x, 27, 66], [x, 103, 66], light)
    }
    for (let k = 0; k < 8; k++)
      panel(-158 + k * 2, -174 + k * 2, 66 - k * 1.3, 268 - k * 4, 201 - k * 4, 27 - k, k % 3 === 0 ? 1 : 0.3)
    for (let y = -151; y < 7; y += 5) {
      for (let x = -133; x < 86; x += 2) {
        const r = ((x + 24) / 114) ** 2 + ((y + 72) / 86) ** 2
        bead(x, y, 61 - 7 * r, 0.13)
      }
    }
    for (let j = 0; j < 12; j++) {
      line([139, -154 + j * 7, 22], [139, -154 + j * 7, -130], 0.9)
      line([-126, -205, -50 - j * 6], [74, -205, -50 - j * 6], 0.8)
    }
    panel(-34, 64, 68, 128, 11, 4, 1.1)
    panel(67, 80, 68, 27, 10, 2, 0.85)
    panel(-153, 60, 68, 29, 29, 5, 0.87)
    for (let j = 0; j < 5; j++) line([-147, 67 + j * 4, 69], [-130, 67 + j * 4, 69], 0.72)
    casing(-173, 123, 55, 299, 34, 208, 5, 0.85)
    // Keyboard on a shallow wedge, with the spacebar on its own row.
    casing(-201, 164, 323, 352, 27, 139, 6)
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 13; col++) {
        if (row === 4 && col > 3 && col < 10) continue
        const x = -188 + col * 25,
          z = 193 + row * 26
        const w = row === 4 && col === 3 ? 171 : 20
        for (let i = 0; i <= 20; i += 4) line([x, 156, z + i], [x + w, 156, z + i], i % 20 === 0 ? 1.1 : 0.31)
        line([x, 156, z], [x, 156, z + 20], 0.88)
        line([x + w, 156, z], [x + w, 156, z + 20], 0.88)
      }
    }
    // Mouse and cord.
    for (let k = 0; k < 30; k++) {
      const a = (PI * k) / 29
      for (let j = 0; j < 120; j++) {
        const u = (PI * j) / 119
        bead(
          231 + 38 * cos(u) * sin(a),
          187 - 39 * sin(u) * sin(a),
          239 + 58 * cos(a),
          k === 11 || k % 5 === 0 ? 0.86 : 0.34,
        )
      }
    }
    for (let i = 0; i < 310; i++) {
      const f = i / 310
      bead(231 + 49 * sin(f * PI) - 114 * f * f, 178 - 104 * f, 181 - 252 * f, 1.1)
    }
    for (let k = 0; k < 3; k++) {
      part(k + 1)
      initial(-109 + 60 * k, -100, 72, 50, 49, 6, 0)
    }
    part(4)
    for (let j = 0; j < 5; j++) line([j - 119, -107, 72], [j - 119, -39, 72], 0.9)
    part(5)
    for (let row = -120; row < -29; row += 3) line([-72, row, 69], [24, row, 69], 0.5)
  }

  function web({ bead, line, path, panel, casing, part }) {
    casing(-227, -226, 0, 454, 450, 30, 9)
    panel(-215, -214, 1, 430, 39, 3, 0.85)
    for (let x = -209; x < -108; x += 34) panel(x, -208, 2, 26, 26, 2)
    for (let k = 0; k < 14; k++)
      line([-103, -210 + 2 * k, 2], [206, -210 + 2 * k, 2], k % 4 === 0 ? 0.42 : 0.18)
    for (const x of [-215, -170, -125]) panel(x, -164, 0, 40, 39, 2)
    for (const s of [-1, 1]) {
      const x = s === -1 ? -195 : -150
      line([x - 11, -145, 2], [x + 11, -145, 2])
      path([
        [x, -155, 2],
        [x + 11 * s, -145, 2],
        [x, -135, 2],
      ])
    }
    path([
      [-118, -144, 2],
      [-105, -156, 2],
      [-92, -144, 2],
      [-96, -144, 2],
      [-96, -133, 2],
      [-114, -133, 2],
      [-114, -144, 2],
      [-118, -144, 2],
    ])
    panel(-76, -164, 1, 290, 39, 4)
    for (let j = 0; j < 3; j++) {
      part(3 + j)
      const x = -56 + 28 * j
      path(
        [
          [x, -153, 3],
          [x + 5, -137, 3],
          [x + 10, -149, 3],
          [x + 15, -137, 3],
          [x + 20, -153, 3],
        ],
        1.1,
      )
    }
    part(0)
    panel(-215, -113, 0, 430, 325, 2)
    panel(179, -109, 1, 33, 318, 2, 0.74)
    panel(184, -72, 3, 23, 82, 4, 0.92)
    for (let y = -66; y < 6; y += 4) line([186, y, 3], [205, y, 3], 0.35)
    // Longitudes rotate independently of the browser window.
    part(1)
    for (let i = 0; i < 24; i++) {
      for (let j = 0; j <= 340; j++) {
        const a = (tau * i) / 24,
          b = (PI * j) / 340
        bead(141 * sin(b) * cos(a), 141 * cos(b), 141 * sin(b) * sin(a), i % 3 === 0 ? 1.12 : 0.47)
      }
    }
    // A gauze of fine latitudes behind the bright main wirework.
    for (let i = 1; i < 80; i++) {
      const b = (PI * i) / 80
      for (let j = 0; j < 320; j++) {
        const a = (tau * j) / 320
        bead(141 * sin(b) * cos(a), 141 * cos(b), 141 * sin(b) * sin(a), 0.21)
      }
    }
    for (let i = 1; i < 24; i++) {
      const b = (PI * i) / 24,
        n = Math.ceil(655 * sin(b))
      for (let j = 0; j < n; j++) {
        const a = (tau * j) / n
        bead(141 * sin(b) * cos(a), 141 * cos(b), 141 * sin(b) * sin(a), i % 3 === 0 ? 1.05 : 0.34)
      }
    }
    part(2)
    for (let j = 0; j < 1150; j++) bead(141 * cos((tau * j) / 1150), 141 * sin((tau * j) / 1150), 0, 1)
  }
  const instruments = [
    { build: manuscript, yaw: 0.1, turn: 0.28, tilt: 0.05, scale: 0.95 },
    { build: typeBlock, yaw: -0.49, turn: 0.23, tilt: 0.39, scale: 1 },
    { build: desktop, yaw: -0.4, turn: 0.18, tilt: 0.37, scale: 0.89 },
    { build: web, yaw: -0.19, turn: 0.16, tilt: -0.045, scale: 1 },
  ]
  const samples = 1400,
    strands = 64
  const paths = []
  let current, next, blended
  const models = []
  const size = 768,
    half = size / 2
  const inkColor = 0x00fff5ef
  let surface
  function prepare() {
    if (surface) return
    const layer = document.createElement('canvas')
    layer.width = layer.height = size
    const pen = layer.getContext('2d')
    const image = pen.createImageData(size, size)
    surface = {
      layer,
      pen,
      image,
      rgba: new Uint32Array(image.data.buffer),
      depth: new Float32Array(size * size),
    }
    for (const { build } of instruments) models.push(model(build))
    const counts = [...models.map((m) => m.length / 5), samples * strands]
    const length = max(...counts) * 4
    current = new Float32Array(length)
    next = new Float32Array(length)
    blended = new Float32Array(length)
    for (let i = 0; i < models.length; i++) paths.push(connect(i))
  }

  function project(index, t, output) {
    const age = t - chapters[index][0]
    const turn = sin((age - 1.9) * 0.76)
    const form = instruments[index]
    const yaw = form.yaw + turn * form.turn
    const tilt = form.tilt + 0.1 * cos(0.96 * age)
    const scale = form.scale
    const cy = cos(yaw),
      sy = sin(yaw),
      ct = cos(tilt),
      st = sin(tilt)
    const press = max(0, 1 - abs(age - 1.64) * 4)
    const count = age < 0.63 ? 0 : age < 1.78 ? 1 : age < 2.02 ? 2 : 3
    const compact = ease(age, 1.26, 1.78)
    const globe = age * 0.56,
      cg = cos(globe),
      sg = sin(globe)
    const selected = ease(age, 1.02, 1.14) * (1 - ease(age, 1.26, 1.48))
    const points = models[index]
    for (let i = 0, j = 0; i < points.length; i += 5, j += 4) {
      let x = points[i],
        y = points[i + 1],
        z = points[i + 2],
        light = points[i + 3]
      const part = points[i + 4]
      if (index === 0) {
        z += 14 * sin(x * 0.016 + age * 1.4) * cos(y * 0.012 + age)
      } else if (index === 1) {
        if (z >= 175) z -= press * 28
      } else if (index === 2) {
        // Select the first W, move it to the left and paste two copies.
        if (part === 5) {
          light *= selected
        } else if (part === 4) {
          if ((age * 2.6) % 2 > 1) light = 0
          x += count === 1 ? 145 - 85 * compact : 60 * count
        } else if (part) {
          if (part > count) light = 0
          if (part === 1) {
            x = (x + 84) * (1.5 - 0.5 * compact) - 24 - 60 * compact
            y = (y + 76) * (1.5 - 0.5 * compact) - 76
          }
          light *= 1.5
        }
      } else if (part === 1) {
        const xx = x * cg + z * sg,
          depth = z * cg - x * sg
        x = xx - 18
        z = depth * 0.68 + 4
        y += 48
        light *= 0.28 + 0.72 * ease(depth, -34, 0)
      } else if (part === 2) {
        x -= 18
        y += 48
      } else if (part >= 3) {
        light *= ease(age, 0.2 + (part - 3) * 0.16, 0.38 + (part - 3) * 0.16)
      }
      const d = cy * z - sy * x
      const depth = d * ct - y * st
      const px = x * cy + z * sy,
        py = y * ct + st * d
      output[j] = scale * (px + (index === 2 ? 46 : 0))
      output[j + 1] = scale * (py - (index === 2 ? 20 : 0))
      output[j + 2] = depth
      // Keep each bead's tone anchored to its original layer as the model turns.
      output[j + 3] = light * (0.79 + points[i + 2] * 0.0012)
    }
    // A few beads lift from each contour into the surrounding space.
    for (let j = 0; j < points.length / 5; j += 19) {
      const phase = t * 1.8 + j * 0.19
      const spread = 4 + 12 * sin(phase)
      output[j * 4] += spread * cos(j)
      output[j * 4 + 1] += spread * sin(j)
      output[j * 4 + 3] *= 0.47
    }
    return points.length / 5
  }
  // A trefoil of filaments winding around a 3D centreline.
  function synthesis(t, output) {
    const age = t - cues.ai
    const turn = age * 0.5 - 0.48
    const tilt = 0.48 * sin(age * 1.03)
    const ct = cos(tilt),
      st = sin(tilt)
    const open = ease(age, 0, 2.65)
    for (let j = 0; j < samples; j++) {
      const a = (tau * j) / samples
      const r = 173 + 59 * cos(3 * a + age * 0.4)
      const z = 110 * sin(3 * a + age * 0.4)
      const b = 2 * a + turn
      const c = cos(b),
        s = sin(b)
      const pulse = 0.5 + 0.5 * cos(4 * a - age * 3)
      const radius = 42 + 24 * pulse + 7 * open
      for (let k = 0; k < strands; k++) {
        const id = j * strands + k
        const f = (k * tau) / strands + 3 * a + age * 0.57
        const ripple = sin(f * 6 + age * 1.4 - 7 * a)
        const band = radius * (1 + 0.095 * ripple)
        const ca = cos(f),
          sa = sin(f)
        const radial = r + band * ca
        const h = z + band * sa
        const d = h * ct + s * radial * st
        output[id * 4] = c * radial
        output[id * 4 + 1] = s * radial * ct - st * h
        output[id * 4 + 2] = d
        output[id * 4 + 3] = (k % 6 === 0 ? 0.61 : 0.33) * (1 + d * 0.0018)
      }
    }
    return samples * strands
  }
  // Sort into equal-population columns, then top to bottom within each.
  // Matching spatial neighbours keeps edges together as they change shape.
  function spatialOrder(points, count) {
    const columns = 24
    const offsets = new Uint32Array(columns * size)
    const order = new Uint32Array(count)
    const bins = new Uint32Array(count)
    for (let axis = 0; axis < 2; axis++) {
      offsets.fill(0)
      for (let i = 0; i < count; i++) {
        const id = axis ? order[i] : i * 4
        const column = axis ? floor((i * columns) / count) : 0
        // Feather the column boundaries in the lookup only. The rendered
        // particles keep their exact coordinates at both ends of the move.
        const feather = axis ? 0 : 38 * (((id * 16807) % 65521) / 65521 - 0.5)
        const pixel = min(size - 1, max(0, floor(points[id + axis] + feather + half)))
        const key = column * size + pixel
        bins[id / 4] = key
        offsets[key]++
      }
      let start = 0
      for (let i = 0; i < offsets.length; i++) {
        const length = offsets[i]
        offsets[i] = start
        start += length
      }
      for (let i = 0; i < count; i++) order[offsets[bins[i]]++] = i * 4
    }
    return order
  }

  // Only the pairings are fixed. Read both moving poses on every frame.
  function connect(index) {
    const time = chapters[index + 1][0]
    const n = project(index, time, current)
    const m = index + 1 === models.length ? synthesis(time, next) : project(index + 1, time, next)
    const from = spatialOrder(current, n)
    const to = spatialOrder(next, m)
    const count = max(n, m)
    const path = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = from[floor((i * n) / count)]
      const b = to[floor((i * m) / count)]
      const wave = (current[a] * 0.68 + current[a + 1] * 0.32 + half) / size
      const grain = ((i * 16807) % 65521) / 65521
      path[i * 3] = a
      path[i * 3 + 1] = b
      path[i * 3 + 2] = 0.26 * wave + 0.06 * grain
    }
    return path
  }

  function flowTo(path, progress) {
    for (let k = 0, j = 0; k < path.length; k += 3, j += 4) {
      const a = path[k],
        b = path[k + 1]
      const f = ease(progress - path[k + 2], 0, 0.68)
      const dx = next[b] - current[a],
        dy = next[b + 1] - current[a + 1]
      const bend = 0.52 * f * (1 - f)
      blended[j] = current[a] + f * dx - bend * dy
      blended[j + 1] = current[a + 1] + f * dy + bend * dx
      blended[j + 2] = current[a + 2] * (1 - f) + next[b + 2] * f
      blended[j + 3] = current[a + 3] * (1 - f) + next[b + 3] * f
    }
  }
  function disperse(points, n, opacity) {
    const drift = 1 - opacity
    for (let i = 0; i < n; i++) {
      const rand = ((i * 16807) % 65521) / 65521
      const angle = (i / n) * tau * 12 + drift * 2 + rand
      const spread = drift * drift * (140 + 155 * rand)
      points[i * 4] += spread * cos(angle)
      points[i * 4 + 1] += spread * sin(angle)
      points[i * 4 + 3] *= opacity
    }
  }
  const transition = 1.12
  function particles(t, fade) {
    let index = 0
    while (index < models.length && t >= chapters[index + 1][0] + transition / 2) index++
    const n = index === models.length ? synthesis(t, current) : project(index, t, current)
    const progress = index < models.length ? (t - chapters[index + 1][0]) / transition + 0.5 : 0
    if (progress > 0) {
      if (index + 1 === models.length) synthesis(t, next)
      else project(index + 1, t, next)
      flowTo(paths[index], progress)
      paint(blended, paths[index].length / 3)
    } else {
      const opacity = ease(t, 0.4, 1.74) * fade
      if (opacity < 1) disperse(current, n, opacity)
      paint(current, n)
    }
  }
  function paint(points, count) {
    const { image, layer, pen, rgba, depth } = surface
    depth.fill(-1000)
    rgba.fill(0)
    for (let i = 0; i < count * 4; i += 4) {
      const light = points[i + 3]
      if (light <= 0.01) continue
      const px = floor(points[i] + half),
        py = floor(points[i + 1] + half)
      const z = points[i + 2]
      if (px < 0 || py < 0 || px >= size - 3 || py >= size - 3) continue
      const at = px + py * size
      const dot = light > 0.76 ? 3 : 2
      const color = inkColor | (min(255, light * 255) << 24)
      for (let r = 0; r < dot; r++) {
        for (let c = 0; c < dot; c++) {
          const j = at + r * size + c
          if (z > depth[j]) {
            depth[j] = z
            rgba[j] = color
          }
        }
      }
    }
    pen.putImageData(image, 0, 0)
    ctx.drawImage(layer, -half, -half)
  }
  function write(t) {
    let index = 0
    while (index + 1 < chapters.length && t >= chapters[index + 1][0]) index++
    const [start, date, label, text] = chapters[index]
    const end = chapters[index + 1]?.[0] ?? cues.end - 0.32
    const visibility = ease(t, start, start + 0.43) * (1 - ease(t, end - 0.44, end))
    caption.hidden = visibility <= 0
    if (!visibility) return
    if (era.textContent !== label) {
      period.textContent = date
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
    const ai = ease(t, cues.ai - 0.84, cues.ai + 0.7)
    const fade = 1 - ease(t, cues.end - 1.42, cues.end)
    ctx.save()
    ctx.translate(w / 2, h * (short ? 0.37 : 0.425))
    ctx.scale(unit, unit)
    ctx.strokeStyle = ctx.fillStyle = '#eff5ff'
    ctx.lineWidth = 1
    ctx.globalCompositeOperation = 'lighter'
    ctx.save()
    ctx.scale(1 + 0.055 * (1 - fade), 1 + 0.055 * (1 - fade))
    ctx.strokeStyle = ctx.fillStyle = 'rgba(239,245,255,' + fade + ')'
    border(t, ai)
    ctx.restore()
    ctx.globalCompositeOperation = 'source-over'
    // Leave more space inside the dial for the illustrations and their drifting ink.
    ctx.scale(0.88, 0.88)
    particles(t, fade)
    ctx.restore()
  }
  function stop() {
    caption.hidden = true
    period.textContent = era.textContent = line.textContent = ''
    models.length = 0
    paths.length = 0
    current = next = blended = surface = null
  }
  return { prepare, draw, stop, cues, ai: cues.ai, duration: cues.end }
}
