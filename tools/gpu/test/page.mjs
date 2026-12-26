// The real page's scripts, run in Node on a clock that the test turns by hand.
//
// There is no browser here: jsdom holds the page, @napi-rs/canvas (Skia, the
// library Chrome draws 2D canvases with) stands behind every 2D canvas, and a
// vgpu/node device (Dawn, the library Chrome uses for WebGPU) stands behind
// every WebGPU one. `step` runs one display frame and says how long the page
// kept the main thread for it.
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas'

export const root = fileURLToPath(new URL('../../../', import.meta.url))
const now = () => Number(process.hrtime.bigint()) / 1e6

// The layout, from site.css, for the sizes that the tests use.
export const screens = {
  desktop: { width: 1440, height: 900, dpr: 2, top: 90, sky: 568 },
  large: { width: 2560, height: 1440, dpr: 1, top: 105, sky: 1077 },
  phone: { width: 390, height: 844, dpr: 3, top: 84, sky: 516, touch: true },
}

export async function openPage({
  screen = 'desktop',
  folio = join(root, 'assets/folio'),
  html = join(root, 'index.html'),
  hash = '',
  search = '',
  // Another build of gpu.js, for a test that breaks it.
  graphics,
  reducedMotion = false,
  // Called with the window before the page's scripts run, to add WebGPU to it.
  before = () => {},
} = {}) {
  const view = typeof screen === 'string' ? screens[screen] : screen
  const dom = new JSDOM(readFileSync(html, 'utf8').replace(/<script (defer|type="module").*?<\/script>/g, ''), {
    url: 'https://chriswallace.net/' + search + hash,
    pretendToBeVisual: false,
  })
  const { window } = dom
  const { document } = window
  Object.defineProperty(document, 'hidden', { get: () => false })
  let time = 1000
  let frames = []
  const timers = new Map()
  let ids = 0
  const page = { window, document, view, time: () => time }

  const print = await loadImage(join(folio, 'compass.webp'))
  const backing = new WeakMap()
  page.canvasOf = (element) => backing.get(element)
  function back(element) {
    if (!backing.has(element)) backing.set(element, createCanvas(element.width || 300, element.height || 150))
    return backing.get(element)
  }
  const Canvas = window.HTMLCanvasElement.prototype
  for (const side of ['width', 'height']) {
    const initial = side === 'width' ? 300 : 150
    Object.defineProperty(Canvas, side, {
      get() {
        return Number(this.getAttribute(side) ?? initial)
      },
      set(value) {
        this.setAttribute(side, Math.floor(value))
        const canvas = backing.get(this)
        if (canvas) canvas[side] = Math.max(1, Math.floor(value))
      },
    })
  }
  const contexts = new WeakMap()
  page.contexts = contexts
  Canvas.getContext = function (kind) {
    const held = contexts.get(this)
    if (held) return held.kind === kind ? held.context : null
    if (kind !== '2d') {
      const context = page.webgpu?.(this) ?? null
      if (context) contexts.set(this, { kind, context })
      return context
    }
    const context = back(this).getContext('2d')
    const draw = context.drawImage.bind(context)
    context.drawImage = (source, ...rest) => draw(source.id === 'plate' ? print : backing.get(source) ?? source, ...rest)
    contexts.set(this, { kind, context })
    return context
  }
  const plate = document.querySelector('#plate')
  Object.defineProperties(plate, {
    naturalWidth: { get: () => print.width },
    naturalHeight: { get: () => print.height },
    complete: { get: () => true },
  })
  plate.decode = async () => {}
  page.print = print

  const box = (name, value) =>
    Object.defineProperty(window.HTMLElement.prototype, name, {
      configurable: true,
      get() {
        return value(this)
      },
    })
  box('clientWidth', (el) => (el.closest('#timeline') ? 560 : el.closest('.sculpture') || el.className === 'model' ? 320 : view.width))
  box('clientHeight', (el) => (el.closest('.sculpture') || el.className === 'model' ? 550 : el.id === 'sky' ? view.sky : el.closest('#timeline') ? 55 : view.height))
  box('offsetTop', (el) => (el.id === 'sky' ? view.top : 0))
  box('offsetWidth', (el) => (el.closest('#timeline') ? 93 : view.width))
  box('offsetHeight', () => 55)
  box('offsetLeft', (el) => (el.closest('#timeline') ? 93 * Number(el.style.getPropertyValue('--i') || 0) : 0))
  window.Element.prototype.animate = () => ({ cancel() {}, finished: Promise.resolve() })
  window.HTMLElement.prototype.setPointerCapture = () => {}
  window.HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  const matches = window.Element.prototype.matches
  window.Element.prototype.matches = function (selector) {
    return selector.includes('focus-visible') || selector.includes('hover') ? false : matches.call(this, selector)
  }

  const media = (query) => ({
    matches: query.includes('reduced-motion') ? reducedMotion : query.includes('hover: hover') ? !view.touch : false,
    media: query,
    addEventListener() {},
  })
  const performance = { now: () => time, mark() {}, measure() {} }
  const later = (task, delay = 0) => {
    timers.set(++ids, { at: time + Math.max(0, delay), task })
    return ids
  }
  class ResizeObserver {
    constructor(callback) {
      this.callback = callback
      ;(page.observers ??= []).push(this)
    }
    observe() {
      later(() => this.callback([], this))
    }
    disconnect() {}
  }
  const scope = {
    window,
    document,
    location: window.location,
    history: window.history,
    navigator: { gpu: undefined, userAgent: 'test' },
    performance,
    matchMedia: media,
    ResizeObserver,
    MutationObserver: window.MutationObserver,
    Path2D,
    Image: window.Image,
    getComputedStyle: window.getComputedStyle.bind(window),
    devicePixelRatio: view.dpr,
    requestAnimationFrame: (task) => frames.push({ id: ++ids, task }) && ids,
    cancelAnimationFrame: (id) => {
      frames = frames.filter((frame) => frame.id !== id)
    },
    requestIdleCallback: (task) => later(task, 50),
    setTimeout: later,
    clearTimeout: (id) => timers.delete(id),
    addEventListener: window.addEventListener.bind(window),
    Event: window.Event,
    ImageBitmap: class {},
  }
  window.requestIdleCallback = scope.requestIdleCallback
  window.matchMedia = media
  page.scope = scope
  before(page)
  // One function holds all the scripts, as one page's scope does. Running them in
  // jsdom's own context would slow every global they read.
  const files = [...readFileSync(html, 'utf8').matchAll(/<script defer src="([^"?]+)/g)].map((m) => m[1])
  const arden = readFileSync(join(folio, 'arden.js'), 'utf8')
  // The page asks for its graphics with import(), which `importer` answers here.
  scope.importer = (file) => import(pathToFileURL(graphics ?? join(folio, file.split('?')[0])).href)
  const code = [arden, ...files.map((file) => {
    const path = join(folio, file.replace('assets/folio/', ''))
    return existsSync(path) ? readFileSync(path, 'utf8') : ''
  })].join('\n;').replace(/\bimport\('/g, "importer('")
  page.code = code
  const expose = '\n;return { select, choose, run, buildTo, endIntro, beginIntro, route, highlight, upgrade: typeof upgrade === "undefined" ? null : upgrade, get graphics() { return typeof graphics === "undefined" ? null : graphics } }'
  page.site = new Function(...Object.keys(scope), code + expose)(...Object.values(scope))

  // One display frame: what is due runs, then what asked for a frame.
  page.steps = 0
  page.log = []
  page.step = (dt = 1000 / 60) => {
    time += dt
    page.steps++
    const start = now()
    for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (timer.at > time) continue
      timers.delete(id)
      timer.task({ timeRemaining: () => 50, didTimeout: false })
    }
    const middle = now()
    const due = frames
    frames = []
    for (const { task } of due) task(time)
    return { frame: now() - middle, timers: middle - start }
  }
  // Time that goes by while the main thread is held up.
  page.skip = (ms) => {
    time += ms
  }
  page.run = (ms, dt = 1000 / 60) => {
    const costs = []
    for (let t = 0; t < ms; t += dt) costs.push(page.step(dt).frame)
    return costs
  }
  // Turns the clock until something that also waits on real work has happened.
  page.until = async (done, limit = 20000, dt = 33) => {
    const start = now()
    while (!done()) {
      if (now() - start > limit) throw new Error('Gave up waiting for: ' + done)
      page.step(dt)
      await new Promise((resolve) => setTimeout(resolve, 2))
    }
  }
  page.settle = () => new Promise((resolve) => setImmediate(resolve))
  page.go = async (to) => {
    window.location.hash = to
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  page.tap = (selector) => document.querySelector(selector).click()
  page.close = () => window.close()
  return page
}
