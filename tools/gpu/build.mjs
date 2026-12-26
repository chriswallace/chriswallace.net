// Builds the site's graphics: one file that holds vgpu, the shaders and the code
// that drives them, and a second one for the 3D Woodie, which loads on demand.
//
//   cd tools/gpu && npm ci && npm run build && npm test
//
// The shaders are read, checked and packed here, so the page never carries a parser.
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFileSync, readdirSync } from 'node:fs'
import { resolveShader } from '@vgpu/wgsl/runtime'
import { prepareShader } from '@vgpu/wgsl/prepare'

const here = fileURLToPath(new URL('./', import.meta.url))

// A prepared shader is its text plus a description of every binding, which is long and
// much the same from one shader to the next. Each repeated piece is written once.
function pack(shaders) {
  const seen = new Map()
  const lines = []
  const tally = (value) => {
    if (typeof value !== 'object' || value === null) return
    const key = JSON.stringify(value)
    const entry = seen.get(key)
    if (entry) return void entry.uses++
    seen.set(key, { uses: 1 })
    Object.values(value).forEach(tally)
  }
  const write = (value) => {
    if (typeof value !== 'object' || value === null) return JSON.stringify(value)
    const key = JSON.stringify(value)
    const entry = seen.get(key)
    if (entry.name) return entry.name
    const text = Array.isArray(value)
      ? '[' + value.map(write).join() + ']'
      : '{' + Object.entries(value).map(([name, item]) => JSON.stringify(name) + ':' + write(item)).join() + '}'
    if (entry.uses === 1 || key.length < 24) return text
    entry.name = '$' + lines.length.toString(36)
    lines.push(`const ${entry.name}=${text};`)
    return entry.name
  }
  shaders.forEach(tally)
  const exports = shaders.map((shader, i) => `export const shader${i}=${write(shader)};`)
  return lines.concat(exports).join('\n')
}

// `edit` lets a test break a shader on purpose.
const wgsl = (edit = (text) => text) => ({
  name: 'wgsl',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /\.wgsl$/ }, ({ path, resolveDir }) => ({ path: join(resolveDir, path), namespace: 'wgsl' }))
    onResolve({ filter: /^shaders:/ }, ({ path }) => ({ path, namespace: 'shaders' }))
    onLoad({ filter: /.*/, namespace: 'wgsl' }, ({ path }) => {
      const folder = path.includes('/woodie/') ? 'woodie' : 'page'
      const index = entries(folder).indexOf(path)
      return { contents: `export { shader${index} as default } from 'shaders:${folder}'`, loader: 'js', resolveDir: here }
    })
    onLoad({ filter: /.*/, namespace: 'shaders' }, async ({ path }) => {
      const shaders = []
      for (const entry of entries(path.slice(8))) {
        const resolved = await resolveShader({ entry, minify: true, validate: false })
        const fault = resolved.diagnostics.find(({ severity }) => severity === 'error')
        if (fault) throw new Error(`${entry}: ${fault.message}`)
        shaders.push(prepareShader(edit(resolved.wgsl, entry), entry))
      }
      return { contents: pack(shaders), loader: 'js' }
    })
  },
})
// The shaders that a pass runs. The others only hold what these import.
export const entries = (folder) =>
  ['orbit', 'landing', 'marks', 'woodie']
    .filter((name) => (name === 'woodie') === (folder === 'woodie'))
    .flatMap((name) => readdirSync(join(here, 'src', name)).map((file) => join(here, 'src', name, file)))
    .filter((file) => file.endsWith('.wgsl') && readFileSync(file, 'utf8').includes('@group'))
    .sort()

export async function bundle({ outdir = join(here, '../../assets/folio'), write = true, edit } = {}) {
  return build({
    absWorkingDir: here,
    entryPoints: { gpu: 'src/index.js', 'woodie-gpu': 'src/woodie/index.js' },
    outdir,
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'es2022',
    legalComments: 'none',
    metafile: true,
    external: ['./woodie-gpu.js'],
    banner: { js: '/* Built from tools/gpu by build.mjs, with vgpu 0.7.1 (MIT, Vercel Labs). Edit the sources, not this file. */' },
    write,
    plugins: [wgsl(edit)],
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { metafile } = await bundle()
  for (const file of Object.keys(metafile.outputs)) {
    const bytes = readFileSync(new URL(file, import.meta.url))
    console.log(file.split('/').pop(), (bytes.length / 1024).toFixed(1) + ' KB,', (gzipSync(bytes, { level: 9 }).length / 1024).toFixed(1) + ' KB gzipped')
  }
}
