// A single cover from the Overdrive reader, with the original rough and ink passes.
const overdrive = (() => {
  let reader, frame

  function stop() {
    cancelAnimationFrame(frame)
    reader?.remove()
    reader = null
  }

  function show(container) {
    stop()
    const root = document.createElement('section')
    reader = root
    root.className = 'overdrive'
    root.setAttribute('aria-label', 'DC Overdrive · Catwoman: The Legacy Cowl')
    root.innerHTML = `
      <div class="od-rail">
        <span class="od-logo" role="img" aria-label="Overdrive"></span>
        <button class="od-scan" type="button" aria-label="X-Ray · Reveal entire drawing">
          <span aria-hidden="true"></span>X-Ray
        </button>
        <button type="button" data-art="rough" aria-pressed="true"><span></span>Rough</button>
        <button type="button" data-art="ink" aria-pressed="false"><span></span>Inks</button>
      </div>
      <div class="od-stage">
        <div class="od-cover" role="slider" tabindex="0" aria-orientation="vertical"
          aria-label="Compare original artwork with the finished cover. Drag or use the arrow keys."
          aria-valuemin="0" aria-valuemax="100">
          <img src="assets/folio/overdrive/cover.webp" alt="" draggable="false">
          <img src="assets/folio/overdrive/rough.webp" class="od-pass" alt="" draggable="false">
          <img src="assets/folio/overdrive/ink.webp" class="od-pass" alt="" draggable="false" hidden>
          <span class="od-line" aria-hidden="true"></span>
        </div>
      </div>`
    const cover = root.querySelector('.od-cover')
    const scan = root.querySelector('.od-scan')
    const layers = root.querySelectorAll('.od-pass')
    const choices = root.querySelectorAll('[data-art]')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let split = 0
    let layer = 0
    let interacted = false

    function setSplit(value) {
      split = Math.max(0, Math.min(100, value))
      cover.style.setProperty('--split', split + '%')
      const percent = Math.round(split)
      cover.setAttribute('aria-valuenow', percent)
      cover.setAttribute(
        'aria-valuetext',
        percent + '% ' + choices[layer].textContent + ', ' + (100 - percent) + '% color',
      )
      scan.setAttribute(
        'aria-label',
        split >= 99 ? 'X-Ray · Reveal finished cover' : 'X-Ray · Reveal entire drawing',
      )
    }
    function interrupt() {
      interacted = true
      cancelAnimationFrame(frame)
    }
    function sweep(target) {
      if (reduced.matches) return setSplit(target)
      const from = split
      const start = performance.now()
      function update(now) {
        const t = Math.max(0, Math.min(1, (now - start) / 750))
        setSplit(from + (target - from) * t * t * (3 - 2 * t))
        if (t < 1) frame = requestAnimationFrame(update)
      }
      frame = requestAnimationFrame(update)
    }
    scan.onclick = () => {
      interrupt()
      sweep(split >= 99 ? 0 : 100)
    }
    choices.forEach((button, i) => {
      button.onclick = () => {
        interrupt()
        layer = i
        choices.forEach((choice, j) => {
          choice.setAttribute('aria-pressed', i === j)
          layers[j].hidden = i !== j
        })
        setSplit(split)
        if (!split) sweep(40)
      }
    })
    function drag(e) {
      const rect = cover.getBoundingClientRect()
      setSplit((100 * (e.clientY - rect.top)) / rect.height)
    }
    cover.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      interrupt()
      cover.setPointerCapture(e.pointerId)
      cover.focus({ preventScroll: true })
      drag(e)
    }
    cover.onpointermove = (e) => {
      if (e.isPrimary && cover.hasPointerCapture(e.pointerId)) drag(e)
    }
    cover.onkeydown = (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return
      const step = e.shiftKey ? 10 : 2
      const keys = {
        ArrowUp: split - step,
        ArrowLeft: split - step,
        ArrowDown: split + step,
        ArrowRight: split + step,
        Home: 0,
        End: 100,
        PageDown: split + 20,
        PageUp: split - 20,
      }
      if (!Object.hasOwn(keys, e.key)) return
      e.preventDefault()
      e.stopPropagation()
      interrupt()
      setSplit(keys[e.key])
    }
    setSplit(0)
    container.append(root)
    // Let the cover appear before demonstrating the scanner. Never override a gesture.
    Promise.all([cover.querySelector('img').decode(), layers[0].decode()])
      .then(() => {
        if (reader === root && !interacted) sweep(38)
      })
      .catch(() => {})
  }
  return { show, stop }
})()
