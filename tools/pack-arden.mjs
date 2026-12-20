// Run with node tools/pack-arden.mjs path/to/arden-3d.glb (requires FFmpeg).
// Keep Arden's original head geometry, normals and UVs. A small one-channel
// atlas is enough for the palette of the orbit renderer, even on file URLs.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const glb = readFileSync(process.argv[2])
const end = 20 + glb.readUInt32LE(12)
const model = JSON.parse(glb.subarray(20, end))
function view(index) {
  const block = model.bufferViews[index]
  const offset = end + 8 + (block.byteOffset || 0)
  return glb.subarray(offset, offset + block.byteLength)
}
function values(index) {
  const accessor = model.accessors[index]
  const bytes = view(accessor.bufferView)
  const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type]
  const Format = { 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array }[accessor.componentType]
  return new Format(bytes.buffer, bytes.byteOffset + (accessor.byteOffset || 0), size * accessor.count)
}
const mesh = model.meshes[0].primitives[0]
const indices = values(mesh.indices)
const { POSITION, NORMAL, TEXCOORD_0, JOINTS_0, WEIGHTS_0 } = mesh.attributes
const pos = values(POSITION),
  normal = values(NORMAL),
  uv = values(TEXCOORD_0)
const joints = values(JOINTS_0),
  weights = values(WEIGHTS_0)
const head = model.skins[0].joints.findIndex((n) => model.nodes[n].name === 'Head')
const texture = model.materials[mesh.material].pbrMetallicRoughness.baseColorTexture.index
const png = view(model.images[model.textures[texture].source].bufferView)
const size = 512
const rgb = execFileSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-i',
    'pipe:0',
    '-vf',
    'scale=' + size + ':' + size + ':flags=area',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    'pipe:1',
  ],
  { input: png },
)
const vertices = [],
  faces = [],
  remap = new Map(),
  tiles = new Set()
function vertex(id) {
  if (!remap.has(id)) {
    remap.set(id, vertices.length / 8)
    vertices.push(
      pos[id * 3],
      2.135 - pos[id * 3 + 1],
      pos[id * 3 + 2],
      normal[id * 3],
      -normal[id * 3 + 1],
      normal[id * 3 + 2],
      uv[id * 2] * size,
      uv[id * 2 + 1] * size,
    )
  }
  return remap.get(id)
}
for (let i = 0; i < indices.length; i += 3) {
  const ids = Array.from(indices.subarray(i, i + 3))
  if (!ids.every((id) => joints[id * 4] === head && weights[id * 4] > 0.5)) continue
  faces.push(...ids.map(vertex))
  const u = ids.map((id) => uv[id * 2] * size),
    v = ids.map((id) => uv[id * 2 + 1] * size)
  for (let y = Math.max(0, Math.min(...v) - 1) >> 4; y <= Math.min(size - 1, Math.max(...v) + 1) >> 4; y++)
    for (let x = Math.max(0, Math.min(...u) - 1) >> 4; x <= Math.min(size - 1, Math.max(...u) + 1) >> 4; x++)
      tiles.add((y << 8) | x)
}
const ink = []
for (const tile of tiles) {
  ink.push(tile & 255, tile >> 8)
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const k = (((tile >> 8) * 16 + y) * size + (tile & 255) * 16 + x) * 3
      const r = rgb[k],
        g = rgb[k + 1],
        b = rgb[k + 2]
      // Lift the leaf above the grain, keeping the eyes and mouth ink-dark.
      ink.push(Math.min(255, Math.round(g > r * 1.15 ? 115 + g * 0.95 : r * 0.89 + g * 0.45 + b * 0.15)))
    }
}
const encode = (array) => Buffer.from(array.buffer).toString('base64')
const data = {
  vertices: encode(new Float32Array(vertices)),
  triangles: encode(new Uint16Array(faces)),
  tiles: encode(new Uint8Array(ink)),
}
console.log(vertices.length / 8, 'vertices,', faces.length / 3, 'triangles,', tiles.size, 'texture tiles')
writeFileSync(
  new URL('../assets/folio/arden.js', import.meta.url),
  '// Generated from arden-3d.glb by tools/pack-arden.mjs\nconst ardenMesh = ' + JSON.stringify(data) + '\n',
)
