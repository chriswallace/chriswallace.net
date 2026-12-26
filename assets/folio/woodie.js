// Both sides of the comparison are Woodie #1188. Keep one rig across visits,
// and only advance its walk while the project is visible.
const woodie = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const stage = document.createElement('figure')
  stage.className = 'woodie'
  stage.innerHTML = `
    <div class="portrait">
      <div class="file-caption" aria-hidden="true">
        <svg viewBox="0 0 16 16"><rect x="1" y="2" width="14" height="12" rx="2"/><path d="m2 12 4-4 3 3 2-2 4 4"/><circle cx="11" cy="6" r="1"/></svg>
        <bdi>woodie-1188</bdi>.webp
      </div>
      <img alt="Original portrait of Woodie #1188 with flaming hair, a caterpillar and an autumn leaf vest" draggable="false">
    </div>
    <div class="sculpture" aria-label="Woodie #1188 in 3D. Drag or use left and right arrows to rotate."
        tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="359">
      <div class="file-caption" aria-hidden="true">
        <svg viewBox="0 0 16 16"><path d="m8 1 6 3.5v7L8 15l-6-3.5v-7L8 1ZM2 4.5 8 8l6-3.5M8 8v7"/></svg>
        <bdi>woodie-1188</bdi>.glb
      </div>
      <canvas aria-hidden="true"></canvas>
      <span aria-hidden="true">↔ Drag to turn</span>
    </div>`
  const panel = stage.querySelector('.sculpture')
  const canvas = panel.querySelector('canvas')
  let renderer, loaded, grab
  let angle = 0.47
  const tau = Math.PI * 2

  function sync() {
    if (!renderer) return
    if (!stage.isConnected || document.hidden) return renderer.stop()
    renderer.turn(angle)
    if (reduced.matches) {
      renderer.stop()
      renderer.once()
    } else renderer.start()
  }
  function rotate(value) {
    angle = ((value % tau) + tau) % tau
    panel.setAttribute('aria-valuenow', Math.round((angle / tau) * 360) % 360)
    renderer?.turn(angle)
    renderer?.once()
  }

  // File URLs cannot fetch the GLBs. These 32 views were rendered from the
  // same model at a fixed point in its walk, so the turn gesture still works.
  async function turntable() {
    const sheet = new Image()
    sheet.src = 'assets/folio/turn.webp'
    await sheet.decode()
    const ctx = canvas.getContext('2d')
    canvas.width = 320
    canvas.height = 550
    canvas.className = 'turntable'
    return {
      turn(value) {
        const frame = Math.round((value / tau) * 32) % 32
        ctx.clearRect(0, 0, 320, 550)
        ctx.drawImage(sheet, (frame % 8) * 320, Math.floor(frame / 8) * 550, 320, 550, 0, 0, 320, 550)
      },
      start() {},
      stop() {},
      once() {},
    }
  }
  async function load() {
    const models = {
      model: 'assets/models/woodie-1188.glb',
      idle: 'assets/models/woodie-idle.glb',
      walk: 'assets/models/woodie-walk.glb',
    }
    const place = (surface, model) => {
      surface.setAttribute('aria-hidden', 'true')
      surface.className = 'model'
      canvas.replaceWith(surface)
      return model
    }
    // vgpu is already on the page where there is WebGPU, and saves loading three.js.
    if (graphics) {
      try {
        const surface = document.createElement('canvas')
        const model = await graphics.woodie(surface, models)
        await model.ready
        return place(surface, model)
      } catch {
        // WebGL can still show it.
      }
    }
    if (location.protocol !== 'file:' && window.WebGLRenderingContext) {
      try {
        const { mount } = await import('../js/woodie-viewer.min.js')
        // Load offscreen so a failed WebGL context can be replaced by a 2D one.
        const surface = document.createElement('canvas')
        const model = mount(surface, models)
        await model.ready
        return place(surface, model)
      } catch {
        // A browser with WebGL disabled can still show every angle.
      }
    }
    return turntable()
  }
  panel.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    panel.setPointerCapture(e.pointerId)
    grab = { x: e.clientX, angle }
  }
  panel.onpointermove = (e) => {
    if (grab && panel.hasPointerCapture(e.pointerId)) {
      rotate(grab.angle + (tau * (e.clientX - grab.x)) / panel.clientWidth)
    }
  }
  panel.onlostpointercapture = () => {
    grab = null
  }
  panel.onkeydown = (e) => {
    const keys = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }
    if (!Object.hasOwn(keys, e.key) && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    e.stopPropagation()
    rotate(e.key === 'Home' ? 0 : e.key === 'End' ? (tau * 359) / 360 : angle + (keys[e.key] * tau) / 32)
  }
  reduced.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  new ResizeObserver(() => {
    if (stage.isConnected) renderer?.once()
  }).observe(stage)
  return {
    show(container, src) {
      stage.querySelector('img').src = src
      container.append(stage)
      rotate(0.47)
      loaded ??= load()
        .then((result) => {
          renderer = result
        })
        .catch(() => {
          stage.classList.add('portrait-only')
        })
      loaded.then(sync)
    },
    stop() {
      grab = null
      renderer?.stop()
    },
  }
})()
