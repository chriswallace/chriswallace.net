// Reads the three GLBs in assets/models. They are made by build-3d.mjs, so this knows
// only what they use: one buffer, straight-line keys, and packed vertices.
const kinds = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
}
const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

export async function readGlb(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(url + ' answered ' + response.status)
  const bytes = await response.arrayBuffer()
  const head = new DataView(bytes)
  const end = 20 + head.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, end - 20)))
  const body = end + 8
  const view = (index) => {
    const { byteOffset = 0, byteLength, byteStride } = json.bufferViews[index]
    return { offset: body + byteOffset, length: byteLength, stride: byteStride }
  }
  return {
    json,
    slice(index) {
      const { offset, length } = view(index)
      return new Uint8Array(bytes, offset, length)
    },
    stride: (index) => view(index).stride,
    // A tightly packed accessor, as its own typed array.
    values(index) {
      const { bufferView, byteOffset = 0, componentType, count, type } = json.accessors[index]
      const Kind = kinds[componentType]
      const start = view(bufferView).offset + byteOffset
      return new Kind(bytes.slice(start, start + count * widths[type] * Kind.BYTES_PER_ELEMENT))
    },
  }
}

// out = a * b, column by column.
export function multiply(out, o, a, i, b, j) {
  for (let c = 0; c < 4; c++) {
    const x = b[j + c * 4], y = b[j + c * 4 + 1], z = b[j + c * 4 + 2], w = b[j + c * 4 + 3]
    for (let r = 0; r < 4; r++) {
      out[o + c * 4 + r] = a[i + r] * x + a[i + 4 + r] * y + a[i + 8 + r] * z + a[i + 12 + r] * w
    }
  }
}

function compose(out, { t, q, s }) {
  const [x, y, z, w] = q
  out.set([
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ])
}

export function skeleton({ json, values }) {
  const nodes = json.nodes.map((node) => ({
    name: node.name,
    t: [...(node.translation ?? [0, 0, 0])],
    q: [...(node.rotation ?? [0, 0, 0, 1])],
    s: [...(node.scale ?? [1, 1, 1])],
    children: node.children ?? [],
    local: new Float32Array(16),
    world: new Float32Array(16),
  }))
  const skins = json.skins.map((skin) => ({ joints: skin.joints, inverse: values(skin.inverseBindMatrices) }))
  const roots = json.scenes[json.scene ?? 0].nodes
  const place = (index, parent) => {
    const node = nodes[index]
    compose(node.local, node)
    multiply(node.world, 0, parent, 0, node.local, 0)
    for (const child of node.children) place(child, node.world)
  }
  return {
    nodes,
    find: (name) => nodes.find((node) => node.name === name),
    // Every joint's matrix for every mesh, one after another, with the figure turned.
    pose(out, angle) {
      const c = Math.cos(angle), s = Math.sin(angle)
      const root = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]
      for (const index of roots) place(index, root)
      let o = 0
      for (const { joints, inverse } of skins) {
        joints.forEach((joint, i) => {
          multiply(out, o, nodes[joint].world, 0, inverse, i * 16)
          o += 16
        })
      }
    },
    size: skins.reduce((sum, skin) => sum + skin.joints.length, 0),
    skins,
  }
}

// A clip as a list of tracks: which bone, which part of it, and its keys.
export function clip({ json, values }) {
  const { samplers, channels } = json.animations[0]
  const tracks = channels.map(({ sampler, target }) => ({
    name: json.nodes[target.node].name,
    path: target.path,
    times: values(samplers[sampler].input),
    keys: values(samplers[sampler].output),
  }))
  return { tracks, duration: Math.max(...tracks.map((track) => track.times.at(-1))) }
}

export function play(tracks, duration, bones, time) {
  const at = time % duration
  for (const { bone, path, times, keys } of tracks) {
    let i = 0
    while (i < times.length - 2 && times[i + 1] <= at) i++
    const span = times[i + 1] - times[i]
    const f = span > 0 ? Math.min(1, Math.max(0, (at - times[i]) / span)) : 0
    if (path === 'translation') {
      for (let k = 0; k < 3; k++) bone.t[k] = keys[i * 3 + k] + (keys[i * 3 + 3 + k] - keys[i * 3 + k]) * f
      continue
    }
    if (path !== 'rotation') continue
    let dot = 0
    for (let k = 0; k < 4; k++) dot += keys[i * 4 + k] * keys[i * 4 + 4 + k]
    const sign = dot < 0 ? -1 : 1
    const angle = Math.acos(Math.min(1, Math.abs(dot)))
    const a = angle > 1e-4 ? Math.sin((1 - f) * angle) / Math.sin(angle) : 1 - f
    const b = angle > 1e-4 ? Math.sin(f * angle) / Math.sin(angle) : f
    let length = 0
    for (let k = 0; k < 4; k++) {
      bone.q[k] = keys[i * 4 + k] * a + keys[i * 4 + 4 + k] * b * sign
      length += bone.q[k] ** 2
    }
    for (let k = 0; k < 4; k++) bone.q[k] /= Math.sqrt(length)
  }
}
