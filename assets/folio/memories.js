// Build the keepsakes in a 32-unit space. Each exposed face is drawn in the
// planet's depth buffer, so a ring can pass in front of or behind any part.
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

  // A small desktop computer, a heart in the phosphor, and a mechanical keyboard.
  model()
  box(-10, -14, -10, 20, 23, 17, 0.84)
  box(-11, -13, -8, 22, 21, 15, 0.8)
  box(-10, -13, 7, 20, 21, 1, 0.92)
  box(-9, -12, 8, 18, 14, 0.5, 0.48)
  box(-8, -11, 8.5, 16, 12, 0.5, 0.05)
  stamp(['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'], -4.2, -8.4, 9, 1.2, 1.1)
  box(1, 4, 8, 7.5, 1, 0.5, 0.12)
  box(-8, 4, 8, 1, 1, 0.5, 1)
  for (let i = 0; i < 7; i++) box(11, 1, -5 + i * 1.5, 0.3, 5, 0.6, 0.18)
  box(-9, 9, -8, 18, 2, 14, 0.4)
  box(-11, 11, 9, 22, 1.7, 7, 0.75)
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 11; i++) box(-10.3 + 1.9 * i, 10, 9.5 + 2 * row, 1.6, 1, 1.5, row === 2 ? 0.58 : 0.9)

  // The second screen. Two aerials, a test pattern and a pair of tuning knobs.
  model()
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 10; i++) box(sign * i - 0.5, -7 - i, 0, 1.3, 1.4, 1, 0.87)
    box(sign * 10 - 1, -18, 0, 2, 2, 2, 1)
    box(sign * 10 - 2, 12, -2, 4, 2, 7, 0.5)
  }
  box(-14, -8, -8, 28, 20, 14, 0.72)
  box(-15, -7, -5, 30, 18, 11, 0.68)
  box(-14, -7, 6, 28, 18, 1, 0.86)
  box(-13, -6, 7, 20, 16, 0.65, 0.17)
  box(-12, -5, 7.65, 18, 14, 0.55, 0.04)
  for (let i = 0; i < 6; i++) box(-11.5 + i * 2.85, -4.4, 8.2, 2.85, 10, 0.25, 0.97 - i * 0.14)
  box(-5, 6, 8.2, 4, 2, 0.3, 1)
  for (const y of [-5, 1]) {
    box(9, y, 7, 4, 4, 1, 0.14)
    box(9.6, y + 0.6, 8, 2.8, 2.8, 1, 0.56)
    box(10.6, y + 0.5, 9, 0.7, 1.6, 0.2, 1)
  }
  for (let i = 0; i < 3; i++) box(9, 6 + i, 7, 4, 0.45, 0.3, 0.18)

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

  return function drawMemory(index, yaw, centerX, centerY, scale, put, pitch = 0.24, viewport) {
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
