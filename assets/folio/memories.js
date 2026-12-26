// Build the keepsakes in a 32-unit space. Each exposed face is drawn in the
// planet's depth buffer, so a ring can pass in front of or behind any part.
// `put` plots one pixel. When the GPU draws, it is a kit instead (`put.boxes` and
// the rest, from tools/gpu/src/orbit), which takes each part whole.
function makeMemories(ready) {
  const models = []
  let parts
  function model() {
    parts = []
    models.push(parts)
  }
  function box(x, y, z, width, height, depth, tone) {
    parts.push({ x, y, z, width, height, depth, tone })
  }
  function stamp(rows, x, y, z, size, tone) {
    rows.forEach((row, j) => {
      for (const match of row.matchAll(/#+/g)) {
        box(x + match.index * size, y + j * size, z, match[0].length * size, size, 0.45, tone)
      }
    })
  }

  // The first websites. A deep CRT, swivel stand, keyboard and mouse.
  const first = models.length
  let workspace
  model()
  box(-10, -12, -9, 20, 16, 12, 0.65)
  box(-13, -14, 1, 26, 20, 5, 0.83)
  box(-12.5, -13.5, 6, 25, 19, 0.55, 0.94)
  box(-11.8, -13, 6.55, 23.6, 16.4, 0.26, 0.48)
  box(-11.3, -12.5, 6.81, 22.6, 15.4, 0.21, 0.05)
  for (let j = 0; j < 7; j++) box(10, -10, -7.7 + j * 1.15, 0.12, 6, 0.46, 0.12)
  for (let j = 0; j < 3; j++) box(5 + j * 1.32, 4, 6.56, 0.83, 0.42, 0.23, 0.36)
  box(10, 3.7, 6.56, 1.15, 1, 0.3, 0.15)
  box(10.24, 3.95, 6.86, 0.68, 0.5, 0.1, 1.05)
  box(-5, 6, -4, 10, 2.6, 7, 0.45)
  box(-9, 8.6, -7, 18, 1.6, 13, 0.77)
  box(-11, 9.5, 8, 19.5, 1.25, 7, 0.65)
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 12; i++) {
      if (row === 2 && i > 2 && i < 8) continue
      box(-10.6 + 1.56 * i, 8.88, 8.65 + 2 * row, row === 2 && i === 2 ? 9.1 : 1.3, 0.68, 1.6, 0.92)
    }
  box(10.2, 9, 9, 3.5, 1.5, 5, 0.72)
  for (const side of [0, 1]) box(10.3 + side * 1.7, 8.75, 9.1, 1.55, 0.4, 2.1, 0.97)

  // The TV is a hollow stage. Its rails hide the edges of the moving cutouts.
  const agency = models.length
  model()
  let theater
  box(-15, -10, -6, 30, 22, 2, 0.52)
  box(-15, -10, -4, 30, 1.5, 10, 0.79)
  box(-15, 7.75, -4, 30, 4.25, 10, 0.61)
  for (const side of [-1, 1]) {
    box(side * 14.5 - 1, -9.5, -5.5, 2, 21, 11.5, 0.49)
    box(side * 11 - 1.7, 12, -2, 3.4, 1.5, 6, 0.41)
    for (let i = 0; i < 7; i++) box(side * 15.5 - 0.12, 3 + i * 0.87, -3.8, 0.24, 0.38, 7.7, 0.15)
    for (let i = 0; i < 17; i++) box(side * i * 0.5 - 0.26, -10 - i * 0.43, -0.25, 0.52, 0.68, 0.5, 0.85)
    box(side * 8 - 0.7, -17.7, -0.7, 1.4, 1.4, 1.4, 1)
  }
  box(-2.7, -10.8, -1.5, 5.4, 0.8, 3, 0.52)

  // Arden uses textured triangles instead of boxes.
  const woodies = models.length
  model()
  let arden

  const candy = models.length
  model()
  let baseball

  // Avatar clothing in Roblox Studio.
  model()
  box(-8, -13, -4, 16, 27, 8, 0.8)
  for (const sign of [-1, 1]) {
    box(sign * 12 - 3.8, -12, -4, 7.6, 11, 8, 0.56)
    box(sign * 12 - 3.9, -3, -4.15, 7.8, 2, 8.3, 0.96)
  }
  box(-4, -13.2, -2.5, 8, 1, 5, 0.09)
  box(-4, -13, 4, 8, 2, 0.4, 0.35)
  box(-3, -11, 4, 6, 1, 0.4, 0.35)
  box(-8, 12, 4, 16, 1.7, 0.3, 0.52)
  stamp(
    [
      '..##.....',
      '..#####..',
      '.########',
      '.###..###',
      '.##...##.',
      '###..###.',
      '########.',
      '..#####..',
      '.....##..',
    ],
    -4.5,
    -4,
    4,
    1,
    0.17,
  )

  return function drawMemory(index, yaw, centerX, centerY, scale, put, pitch = 0.24, viewport, clock = 0) {
    if (index === woodies) {
      // Arden's mesh is the heaviest file on the page, so it arrives on its own.
      // Until it does, the chapter's ring and dust carry the frame.
      if (typeof ardenMesh === 'undefined') return loadArden(ready)
      arden ??= makeArden(ardenMesh)
      return arden(yaw, centerX, centerY, scale * 16, put)
    }
    if (index === candy) {
      baseball ??= makeBaseball()
      return baseball(yaw, centerX, centerY, scale * 16, put)
    }
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      q = Math.sqrt(1 - pitch * pitch)
    // Orthographic basis with a slight view onto the top plane.
    const axes = [
      [c, -pitch * s, -q * s],
      [0, q, -pitch],
      [s, pitch * c, q * c],
    ]
    if (index === first && c > 0.04) {
      workspace ??= makeWorkspace()
      workspace(projectCards(centerX, centerY, scale, put, axes), clock)
    }
    if (index === agency && c > 0.04) {
      theater ??= makeTheater()
      theater(centerX, centerY, scale, put, axes, clock)
    }
    if (put.boxes) return put.boxes(models[index], axes)
    const vector = (axis, n) => axis.map((t) => t * n * scale)
    for (const part of models[index]) {
      const { x, y, z, width, height, depth, tone } = part
      const corner = axes[0].map((v, i) => (x * v + y * axes[1][i] + z * axes[2][i]) * scale)
      const edges = [vector(axes[0], width), vector(axes[1], height), vector(axes[2], depth)]
      for (let k = 0; k < 3; k++) {
        const a = edges[(k + 1) % 3],
          b = edges[(k + 2) % 3]
        const det = a[0] * b[1] - a[1] * b[0]
        if (Math.abs(det) < 0.001) continue
        const near = axes[k][2] > 0
        const [ox, oy, oz] = corner.map((v, i) => v + (near ? edges[k][i] : 0))
        const x0 = centerX + ox,
          y0 = centerY + oy
        const minX = Math.max(0, Math.ceil(x0 + Math.min(0, a[0]) + Math.min(0, b[0])))
        const maxX = Math.min(viewport?.width ?? Infinity, x0 + Math.max(0, a[0]) + Math.max(0, b[0]))
        const minY = Math.max(0, Math.ceil(y0 + Math.min(0, a[1]) + Math.min(0, b[1])))
        const maxY = Math.min(viewport?.height ?? Infinity, y0 + Math.max(0, a[1]) + Math.max(0, b[1]))
        const light = tone * [near ? 0.48 : 0.77, 1.21, 0.96][k]
        for (let j = minY; j <= maxY; j++)
          for (let i = minX; i <= maxX; i++) {
            const u = ((i - x0) * b[1] - (j - y0) * b[0]) / det
            const v = ((j - y0) * a[0] - (i - x0) * a[1]) / det
            if (u < 0 || v < 0 || u > 1 || v > 1) continue
            const shade = light - (i - centerX + j - centerY) / (scale * 126)
            put(i, j, (oz + a[2] * u + b[2] * v) / (scale * 16), shade)
          }
      }
    }
  }
}

// Pixel art shared by the two displays. A dot is transparent. Digits
// from 0 to 9 map to the chapter's ink and paper tones.
function card(rows) {
  return {
    width: rows[0].length,
    height: rows.length,
    pixels: Float32Array.from(rows.join(''), (ch) => (ch === '.' ? -1 : Number(ch) / 9)),
  }
}
function paint(w, h, shade) {
  const pixels = new Float32Array(w * h)
  for (let i = 0; i < pixels.length; i++) pixels[i] = shade((i % w) - w / 2, Math.floor(i / w) - h / 2)
  return { width: w, height: h, pixels }
}
function projectCards(cx, cy, scale, put, axes, trim) {
  if (put.place) return put.place(axes, trim)
  const [X, Y, Z] = axes
  const { cos, sin, floor, ceil, max, abs } = Math
  // Project the local corners, then walk the destination pixel grid.
  // Invert the camera once per plane so rotation never opens pinholes.
  return function place(
    part,
    x,
    y,
    z,
    step = 0.25,
    angle = 0,
    flip = 1,
    u = part.width / 2,
    v = part.height / 2,
    sy = step,
  ) {
    const { pixels, width, height } = part
    const c = cos(angle),
      s = sin(angle)
    const spanX = max(u, width - u) * step,
      spanY = max(v, height - v) * sy
    const rx = (abs(c) * spanX + abs(s) * spanY) * scale
    const ry = (abs(s) * spanX + abs(c) * spanY) * scale
    const ox = cx + scale * (X[0] * x + Z[0] * z)
    const oy = cy + scale * (X[1] * x + Y[1] * y + Z[1] * z)
    const top = ceil(oy - abs(X[1]) * rx - Y[1] * ry)
    const bottom = floor(oy + abs(X[1]) * rx + Y[1] * ry)
    const right = floor(ox + X[0] * rx)
    for (let i = ceil(ox - X[0] * rx); i <= right; i++) {
      const a = (i - ox) / (scale * X[0])
      if (trim && part !== trim && abs(x + a) > 14) continue
      for (let j = top; j <= bottom; j++) {
        const b = ((j - oy) / scale - X[1] * a) / Y[1]
        if (trim && part !== trim && (y + b < -8.5 || y + b > 7.75)) continue
        const col = floor(u + (flip * (a * c + b * s)) / step)
        const row = floor(v + (b * c - a * s) / sy)
        if (col < 0 || col >= width || row < 0 || row >= height) continue
        const tone = pixels[row * width + col]
        if (tone < 0) continue
        put(i, j, (X[2] * (x + a) + Y[2] * (y + b) + Z[2] * z) / 16, tone)
      }
    }
  }
}

// Edit one landscape, then slice it into the header of a web page.
// Coordinates are pixels on the little monitor, not viewport pixels.
function makeWorkspace() {
  const { floor, min, max } = Math
  const screen = paint(96, 64, () => 0)
  screen.live = true // repainted for every frame
  const cursor = card([
    '00.........',
    '090........',
    '0990.......',
    '09990......',
    '099990.....',
    '0999990....',
    '09999990...',
    '099999990..',
    '099990000..',
    '099090.....',
    '0900990....',
    '00..090....',
    '.....00....',
  ])
  const ps = card([
    '9999.......',
    '9...9......',
    '9...9..9999',
    '9999..9....',
    '9......999.',
    '9.........9',
    '9.....9999.',
  ])
  const dw = card([
    '9999.........',
    '9...9........',
    '9...9.9.....9',
    '9...9.9..9..9',
    '9...9.9..9..9',
    '9...9.9.9.9.9',
    '9999...9...9.',
  ])
  const photo = paint(64, 36, (x, y) => {
    if (y > 10) return (x + 3 * y) % 12 < 5 ? 0.39 : 0.7
    if (y > Math.abs(x + 10) * 0.92 - 10) return x < -10 + Math.sin(y) ? 0.1 : 0.36
    if (y > Math.abs(x - 20) * 0.9 - 3) return 0.12
    if (Math.hypot(x - 13, y + 7) < 5) return 1
    return 0.44 + (y + 18) * 0.014
  })
  function rect(x, y, w, h, tone) {
    for (let j = y; j < y + h; j++) screen.pixels.fill(tone, j * 96 + x, j * 96 + x + w)
  }
  return function draw(place, t) {
    const age = t % 7
    const smooth = (v) => {
      const u = min(1, max(0, v))
      return u * u * (3 - 2 * u)
    }
    const toWeb = smooth((age - 2.6) / 0.63) - smooth((age - 6.35) / 0.65)
    const web = toWeb > 0.5
    screen.pixels.fill(0.04)
    rect(0, 0, 96, 12, 0.34)
    rect(web ? 22 : 0, 0, 21, 12, 0.02)
    for (let i = 0; i < 3; i++) rect(77 + i * 6, 4, 4, 4, 0.89)
    if (!web) {
      rect(1, 14, 10, 48, 0.67)
      for (let y = 16; y < 56; y += 6) for (const x of [2, 6]) rect(x, y, 3, 3, 0.2)
      rect(2, 55, 5, 5, 0.01)
      rect(5, 57, 4, 4, 1)
      for (let y = 17; y < 56; y += 10) {
        rect(82, y, 13, 9, 0.45)
        rect(83, y + 1, 5, 6, 0.78)
        rect(89, y + 2, 5, 2, 0.07)
      }
      // Marching ants outline the selected slice.
      const phase = floor(age * 9)
      for (let x = 14; x <= 81; x += 1)
        if ((x + phase) % 6 < 3) {
          rect(x, 18, 1, 1, 1)
          rect(x, 57, 1, 1, 1)
        }
      for (let y = 18; y <= 57; y++)
        if ((y + phase) % 6 < 3) {
          rect(14, y, 1, 1, 1)
          rect(81, y, 1, 1, 1)
        }
    } else {
      rect(36, 14, 59, 49, 0.94)
      rect(39, 16, 13, 3, 0.08)
      for (let i = 0; i < 3; i++) rect(65 + 9 * i, 17, 7, 1, 0.24)
      for (let i = 0; i < 2; i++) {
        rect(39 + 27 * i, 47, 16, 3, 0.11)
        rect(39 + 27 * i, 52, 24, 2, 0.36)
        rect(39 + 27 * i, 56, 20, 2, 0.36)
      }
      for (let i = 0; i < 9; i++) {
        const x = 2 + 3 * (i % 3)
        rect(x, 17 + 5 * i, 5, 2, 0.56)
        rect(x + 7, 17 + 5 * i, min(10 + ((i * 7) % 9), max(0, floor((age - 3 - i * 0.24) * 76))), 2, 0.87)
      }
    }
    place(screen, 0, -4.8, 7.04, 0.23)
    const pixel = (part, x, y, z, step = 1, sy = step) =>
      place(part, (x - 48) * 0.23, (y - 32) * 0.23 - 4.8, z, 0.23 * step, 0, 1, 0, 0, 0.23 * sy)
    pixel(ps, 5, 2, 7.08)
    pixel(dw, 26, 2, 7.08)
    pixel(photo, 16 + 23 * toWeb, 20 + toWeb, 7.14, 1 - 0.175 * toWeb, 1 - 0.35 * toWeb)
    const select = smooth((age - 1.34) / 1.2)
    const preview = smooth((age - 3) / 1.4)
    const back = smooth((age - 5.38) / 1.35)
    pixel(
      cursor,
      57 - 26 * select + 43 * preview - 17 * back,
      39 - 33 * select + 37 * preview - 4 * back,
      7.6,
      1.23,
    )
  }
}

// The scenery and the puppets sit on separate planes inside the TV.
function makeTheater() {
  const { sin, cos, floor, min, max, abs, hypot } = Math
  const sky = paint(116, 72, (x, y) => {
    const distance = hypot(x, y + 14)
    if (distance < 9)
      return distance > 7.7 || hypot(x + 4, y + 16) < 2 || hypot(x + 2, y + 19) < 1.3 ? 0.79 : 1
    if ((x * 47 + y * 29) % 163 === 0) return 0.8
    const hill = 12 + 4 * sin(x / 6) + 2 * sin(x / 3)
    if (y > hill) return 0.12
    return 0.13 + 0.36 * max(0, 1 - distance / 24) ** 2 + (0.28 * (y + 36)) / 72
  })
  const tree = card([
    '.......0...........',
    '........0.....0....',
    '...0....00...0.....',
    '....0....0.00......',
    '.....000.00.....0..',
    '.......000......0..',
    '..0.....00....00...',
    '...00...000..0...00',
    '.....00..0000..00..',
    '......000000000....',
    '........0000.......',
    '........0000.......',
    '.......0000........',
    '.......0000........',
    '......00000........',
    '.....0000000.......',
    '...00000000000.....',
  ])
  const cross = card([
    '...22...',
    '...20...',
    '22220222',
    '00000000',
    '...20...',
    '...20...',
    '...20...',
    '...20...',
    '...20...',
    '...20...',
  ])
  const stone = card([
    '..77777..',
    '.6444440.',
    '643333320',
    '643303320',
    '643000320',
    '643303320',
    '643303320',
    '643333320',
    '643333320',
    '643333320',
  ])
  const bats = [
    card(['00.....00', '.00.0.00.', '..00000..', '...000...', '....0....']),
    card(['....0....', '..00000..', '.00.0.00.', '00.....00', '0.......0']),
  ]
  const cloth = paint(108, 66, (x, y) => {
    const edge = 54 - abs(x)
    const fall = 5 + 3 * cos(x * 0.234)
    if (y + 33 < fall) return y + 34 >= fall ? 0.92 : 0.34 + 0.22 * cos(x * 0.64)
    if (edge > 5 + 0.008 * (y - 4) ** 2) return -1
    if (y > 2 && y < 6) return 0.91
    return 0.34 + 0.23 * cos(edge * 1.4 + y * 0.08)
  })
  const trim = paint(124, 88, (x, y) => {
    const edge = min(62 - abs(x), 44 - abs(y))
    if (edge <= 1) return 0.44
    if (edge <= 3) return 0.97
    if (y >= 28) {
      const r = hypot(abs(x) - 48, y - 35)
      if (r < 6) return r > 4.3 ? 0.12 : abs(abs(x) - 48 + (y - 35) * 0.54) < 1 ? 1 : 0.57
      if (abs(x) < 34 && abs(y - 35) < 4) return x % 3 ? 0.22 : 0.69
      return 0.72
    }
    const d = hypot(max(0, abs(x) - 46), max(0, abs(y + 5) - 23))
    if (d < 8) return -1
    return d < 9.6 ? 0.23 : 0.78
  })
  const heads = [
    card([
      '....0000.00.....',
      '..00011001100...',
      '.0011121111100..',
      '.0134667777310..',
      '.0146788888850..',
      '.0366781178870..',
      '003510000810000.',
      '044009990009990.',
      '043009990009990.',
      '003500000500000.',
      '.0257667005770..',
      '..046000000060..',
      '..034090909040..',
      '...0300000000...',
      '....00000000....',
    ]),
    card([
      '....00000..00...',
      '..004565500770..',
      '.03610167558770.',
      '.05511177888880.',
      '.04667787778880.',
      '.045508000078800',
      '0050000000007500',
      '050090009990660.',
      '050000009990550.',
      '.0455700000040..',
      '.0557000777650..',
      '.046000000000...',
      '..0309909900....',
      '...00000000.....',
      '................',
    ]),
  ]
  const jaw = card(['099090900', '033555640', '.0000000.'])
  const shirt = card([
    '....03330....',
    '..002454100..',
    '.01703730720.',
    '0143700073310',
    '0131608032310',
    '.02310502110.',
    '.01410803110.',
    '.01320501210.',
    '.00310801300.',
    '.01.200.120..',
    '..0.0.0.00...',
  ])
  const sleeve = card(['.0000000..', '013333100.', '0144120100', '0133231010', '.0000000..'])
  const claw = card([
    '........0000.',
    '.......077770',
    '.00000056600.',
    '0455667767770',
    '.000003455000',
    '.......060...',
    '........0....',
  ])
  const string = card(['7'])
  const spark = card(['9'])
  return function perform(cx, cy, scale, put, axes, t) {
    const place = projectCards(cx, cy, scale, put, axes, trim)
    place(sky, 0, 0, -3.95)
    for (const sign of [-1, 1]) {
      place(tree, sign * 9.3, 0, -2, 0.67, 0.07 * sign, sign)
      place(cross, sign * 7, 3, -1, 0.64, 0.14 * sign)
      const x = sign * (((t * 4.6 + 6 * sign + 18) % 23) - 11.5)
      place(
        bats[floor(t * 6 + sign * 0.5) & 1],
        x,
        -4.1 + sign + sin(t * 2 + sign) * 0.6,
        -0.7,
        0.32,
        0.08 * sign,
        sign,
      )
    }
    function thread(x, y, z) {
      place(string, x, (y - 9) / 2, z, 0.16, 0, 1, 0.5, 0.5, y + 9)
    }
    // Every few beats the marionettes try to high-five. Solve two hinged
    // links toward a shared mark, then let the wrists swing loose again.
    const cue = (t % 5.4) - 2
    const meet = 0.5 + 0.5 * cos(Math.PI * min(1, abs(cue) / 0.86))
    function puppet(id, x, z, facing, unit, beat) {
      const sway = sin(beat)
      const bounce = abs(sin(beat * 1.48))
      const neck = 1.8 + 0.46 * bounce + id * 0.74 - 0.34 * meet
      x += 0.54 * sway * (1 - meet) + (facing * -5.32 - x) * meet
      const tilt = 0.19 * sway * (1 - meet) - 0.12 * facing
      function arm(side) {
        const near = side === facing
        const shoulder = x + side * (near ? 1 : 1.8)
        const top = neck + 1.66
        const length = near ? 3.1 : 2.2
        const forearm = near ? 3.35 : 2.16
        let lift = 0.15 + 0.33 * sin(beat * 1.5 + side)
        let bend = lift - 1.26 + 0.25 * sin(beat * 1.5 + side - 0.72)
        if (near && meet > 0) {
          const dx = abs(shoulder) - 0.32,
            dy = -0.57 - top
          const reach = hypot(dx, dy)
          const joint = Math.acos(min(1, (length ** 2 + reach ** 2 - forearm ** 2) / (2 * length * reach)))
          const aim = Math.atan2(dy, dx) + joint
          const reachAngle = Math.atan2(dy - length * sin(aim), dx - length * cos(aim))
          lift += (aim - lift) * meet
          bend += (reachAngle - bend) * meet
        }
        const elbow = shoulder + side * cos(lift) * length
        const height = top + sin(lift) * length
        const plane = near ? 4.6 : z - 0.2
        place(sleeve, shoulder, top, plane, length / 7, side * lift, side, 1)
        place(claw, elbow, height, plane + 0.12, forearm / 8, side * bend, side, 1)
        thread(elbow + side * cos(bend) * forearm, height + sin(bend) * forearm, plane - 0.08)
      }
      arm(-1)
      arm(1)
      place(shirt, x, neck, z, unit * 1.18, 0.1 * sway, facing, 6.5, 1, 0.71)
      thread(x + sin(tilt) * 10 * unit, neck - 9 * unit, z)
      place(heads[id], x, neck, z + 0.8, unit, tilt, facing, 8, 14)
      const mouth = unit * (0.75 + 0.74 * sin(beat * 2.1))
      place(jaw, x + 2 * unit * facing, neck + mouth, z + 0.85, unit, tilt + 0.1 * cos(beat), facing)
    }
    puppet(1, 5, 1, -1, 0.39, t * 1.72 + 1.6)
    puppet(0, -4.6, 3.35, 1, 0.46, t * 1.46)
    if (cue > 0 && cue < 0.42) {
      const progress = cue / 0.42
      for (let i = 0; i < 9; i++) {
        const a = (i * 2 * Math.PI) / 9
        const r = 0.65 + 2 * progress
        place(spark, r * cos(a), r * sin(a) - 0.65, 5.3, 0.78 * (1 - progress), a, 1, 0.5, 0.5, 0.26)
      }
    }
    place(stone, -10, 6, 5, 0.54, -0.14)
    place(stone, 9.8, 6.6, 5, 0.49, 0.21)
    place(cross, 0.5, 6.7, 5.15, 0.45, 0.18)
    place(cloth, 0, -0.4, 5.65)
    place(trim, 0, 1, 6.05)
  }
}

let ardenRequest
const ardenReady = new Set()
function loadArden(ready) {
  if (ready) ardenReady.add(ready)
  if (ardenRequest) return
  ardenRequest = document.createElement('script')
  ardenRequest.src = 'assets/folio/arden.js'
  ardenRequest.onload = () => ardenReady.forEach((callback) => callback())
  // Try again a little later if the network dropped it, not on every frame.
  ardenRequest.onerror = () => setTimeout(() => (ardenRequest = null), 4000)
  document.head.append(ardenRequest)
}

// A baseball has one continuous seam. Trace it on a unit sphere and store the
// local tangent and cross-seam directions at each of its 108 double stitches.
function makeBaseball() {
  const { sin, cos, sqrt, abs, max, round, floor } = Math
  const step = (Math.PI * 2) / 108
  const stitches = [null] // Zero in the lookup represents plain leather.
  // A coarse lookup finds the closest section of thread. The leather and
  // stitching are still shaded at the full resolution of the orbit.
  const nearest = new Uint8Array(32 ** 3)
  const distance = new Float32Array(nearest.length).fill(0.16 ** 2)
  const cell = (n) => round((n + 1) * 15)
  for (let i = 0; i < 108; i++) {
    const c = cos(i * step),
      s = sin(i * step)
    const x = c * (0.5 + s * s),
      y = s * (0.5 + c * c),
      z = (sqrt(3) * (c * c - s * s)) / 2
    const tx = 1.5 * s * (c * c - s * s),
      ty = 1.5 * c * (c * c - s * s),
      tz = -2 * sqrt(3) * s * c
    const speed = Math.hypot(tx, ty, tz)
    stitches.push({
      tx: tx / speed,
      ty: ty / speed,
      tz: tz / speed,
      bx: (y * tz - z * ty) / speed,
      by: (z * tx - x * tz) / speed,
      bz: (x * ty - y * tx) / speed,
      spacing: speed * step,
    })
    for (let k = max(0, cell(z) - 2); k <= Math.min(30, cell(z) + 2); k++)
      for (let j = max(0, cell(y) - 2); j <= Math.min(30, cell(y) + 2); j++)
        for (let l = max(0, cell(x) - 2); l <= Math.min(30, cell(x) + 2); l++) {
          const d = (l / 15 - 1 - x) ** 2 + (j / 15 - 1 - y) ** 2 + (k / 15 - 1 - z) ** 2
          const index = l + 32 * j + 1024 * k
          if (d >= distance[index]) continue
          distance[index] = d
          nearest[index] = i + 1
        }
  }
  return (angle, cx, cy, radius, put) => {
    const c = cos(angle),
      s = sin(angle)
    const pitch = 0.28 * sin(angle * 0.75),
      q = sqrt(1 - pitch * pitch)
    if (put.ball) return put.ball(angle, pitch, nearest, stitches)
    for (let j = -floor(radius); j <= radius; j++) {
      const y = j / radius
      const edge = floor(radius * sqrt(1 - y * y))
      for (let i = -edge; i <= edge; i++) {
        const x = i / radius,
          z = sqrt(max(0, 1 - x * x - y * y))
        // The light stays above the viewer's left shoulder as the ball rolls.
        const key = max(0, 0.2 - 0.48 * x - 0.53 * y + 0.42 * z)
        const rim = 1 - z
        let light = 0.32 + 0.76 * key + 0.34 * rim * rim * rim
        const u = x * c + y * s,
          v = (y * c - x * s) * q - z * pitch,
          w = (y * c - x * s) * pitch + z * q
        const stitch = stitches[nearest[cell(u) + 32 * cell(v) + 1024 * cell(w)]]
        if (stitch) {
          const across = abs(u * stitch.bx + v * stitch.by + w * stitch.bz)
          if (across < 0.082) {
            const along = u * stitch.tx + v * stitch.ty + w * stitch.tz
            const phase = (along + across * 0.62) / stitch.spacing
            const strand = abs(phase - round(phase))
            light *= 1 - 0.82 * max(0, 1 - 45 * across)
            if (strand < 0.16) light *= 0.23 - strand
            else if (strand < 0.23) light *= 0.7
          }
        }
        put(cx + i, cy + j, z, light)
      }
    }
  }
}

// Project Arden into the same dither and depth buffer as the orbital dust.
function makeArden(mesh) {
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
  const vertices = new Float32Array(bytes(mesh.vertices).buffer)
  const faces = new Uint16Array(bytes(mesh.triangles).buffer)
  const tiles = bytes(mesh.tiles)
  const texture = new Uint8Array(512 * 512)
  for (let i = 0; i < tiles.length;) {
    const origin = 16 * (tiles[i++] + tiles[i++] * 512)
    for (let y = 0; y < 16; y++, i += 16) texture.set(tiles.subarray(i, i + 16), origin + y * 512)
  }
  const projected = new Float32Array(vertices.length)
  return (yaw, cx, cy, radius, put) => {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const pitch = 0.056,
      q = Math.sqrt(1 - pitch * pitch)
    const factor = 2.62
    if (put.head) return put.head(yaw, pitch, vertices, faces, texture)
    const scale = radius * factor
    for (let i = 0; i < vertices.length; i += 8) {
      const x = vertices[i],
        y = vertices[i + 1],
        z = vertices[i + 2]
      const depth = z * c - x * s
      projected[i] = cx + (x * c + z * s) * scale
      projected[i + 1] = cy + (y * q + depth * pitch) * scale - radius * 0.065
      projected[i + 2] = (depth * q - y * pitch) * factor
      const nx = vertices[i + 3] * c + vertices[i + 5] * s
      const ny = vertices[i + 4]
      const nz = vertices[i + 5] * c - vertices[i + 3] * s
      const key = Math.max(0, -0.58 * nx - 0.68 * ny + 0.46 * nz)
      const rim = (1 - Math.abs(nz)) ** 3
      projected[i + 3] = 0.44 + key * 0.84 + rim * 0.52
    }
    for (let f = 0; f < faces.length; f += 3) {
      const a = faces[f] * 8,
        b = faces[f + 1] * 8,
        d = faces[f + 2] * 8
      const x = projected[a],
        y = projected[a + 1]
      const dx = projected[b] - x,
        dy = projected[b + 1] - y,
        ex = projected[d] - x,
        ey = projected[d + 1] - y
      const det = dx * ey - dy * ex
      if (Math.abs(det) < 0.001) continue
      const minX = Math.ceil(x + Math.min(0, dx, ex)),
        maxX = x + Math.max(0, dx, ex)
      const minY = Math.ceil(y + Math.min(0, dy, ey)),
        maxY = y + Math.max(0, dy, ey)
      for (let j = minY; j <= maxY; j++)
        for (let i = minX; i <= maxX; i++) {
          const u = ((i - x) * ey - (j - y) * ex) / det
          const v = ((j - y) * dx - (i - x) * dy) / det
          const w = 1 - u - v
          if (u < 0 || v < 0 || w < 0) continue
          const z = w * projected[a + 2] + u * projected[b + 2] + v * projected[d + 2]
          const light = w * projected[a + 3] + u * projected[b + 3] + v * projected[d + 3]
          const tx = w * vertices[a + 6] + u * vertices[b + 6] + v * vertices[d + 6]
          const ty = w * vertices[a + 7] + u * vertices[b + 7] + v * vertices[d + 7]
          const grain = texture[(ty | 0) * 512 + (tx | 0)]
          put(i, j, z, (grain * light) / 220)
        }
    }
  }
}
