// Local adaptation of Palm Quest's entrance and second quest. A drawing lives
// only as long as the window does. No account, persistence or network calls.
const palm = (() => {
  let stage
  function stop() {
    stage?.remove()
    stage = null
  }

  function show(container) {
    stop()
    const root = document.createElement('section')
    stage = root
    root.className = 'palm'
    root.setAttribute('aria-label', 'Palm Quest prototype')
    root.innerHTML = `
      <div class="palm-gate">
        <div class="palm-logo" role="img" aria-label="Palm Quest"></div>
        <div class="palm-prompt">
          <div class="palm-label">Command prompt</div>
          <p>You discover an ancient temple.<br>Do you wish to enter?</p>
          <button type="button">Enter</button>
        </div>
      </div>
      <div class="palm-board" hidden>
        <button type="button" class="palm-back">Back</button>
        <div class="palm-task">
          <div class="palm-logo" role="img" aria-label="Palm Quest"></div>
          <div class="palm-label">Quest 002</div>
          <h2>Draw a digital palm tree.</h2>
          <div class="palm-film" aria-hidden="true"></div>
        </div>
        <div class="palm-editor">
          <div class="palm-tools">
            <button type="button" aria-pressed="true">Draw</button>
            <button type="button" aria-pressed="false">Erase</button>
            <button type="button">Clear</button>
          </div>
          <div class="palm-paper">
            <canvas width="40" height="32" tabindex="0" role="application"
              aria-label="Pixel canvas. Draw by dragging, or move with the arrow keys and press Space to mark a pixel."></canvas>
            <i aria-hidden="true"></i>
          </div>
          <small>Arrow keys to move · Space to draw</small>
        </div>
      </div>`
    const gate = root.querySelector('.palm-gate')
    const board = root.querySelector('.palm-board')
    const [enter, back, draw, erase, clear] = root.querySelectorAll('button')
    const canvas = root.querySelector('canvas')
    const cursor = canvas.nextElementSibling
    const ctx = canvas.getContext('2d')
    const { width, height } = canvas
    ctx.fillStyle = '#99e45e'
    container.append(root)
    const focus = (el) => el.focus({ preventScroll: true, focusVisible: false })
    // The parent may still be opening the native dialog.
    requestAnimationFrame(() => {
      if (root.isConnected && !gate.hidden && root.closest('dialog[open]')) focus(enter)
    })
    enter.onclick = (event) => {
      gate.hidden = true
      board.hidden = false
      if (event.detail === 0) canvas.focus({ preventScroll: true })
      else focus(draw)
    }
    back.onclick = () => {
      board.hidden = true
      gate.hidden = false
      focus(enter)
    }
    let erasing = false
    function setTool(eraseActive) {
      erasing = eraseActive
      draw.setAttribute('aria-pressed', !erasing)
      erase.setAttribute('aria-pressed', erasing)
      root.querySelector('small').textContent =
        'Arrow keys to move · Space to ' + (erasing ? 'erase' : 'draw')
    }
    draw.onclick = () => setTool(false)
    erase.onclick = () => setTool(true)
    clear.onclick = () => ctx.clearRect(0, 0, width, height)

    let x = width / 2,
      y = height / 2
    function mark(a, b) {
      if (erasing) ctx.clearRect(a, b, 1, 1)
      else ctx.fillRect(a, b, 1, 1)
    }
    const clamp = (v, limit) => Math.max(0, Math.min(limit - 1, Math.floor(v)))
    // Fill every cell between events, including on low-frequency touch screens.
    function stroke(event) {
      if (!canvas.hasPointerCapture(event.pointerId)) return
      const rect = canvas.getBoundingClientRect()
      const a = clamp(((event.clientX - rect.left) * width) / rect.width, width)
      const b = clamp(((event.clientY - rect.top) * height) / rect.height, height)
      const dx = a - x,
        dy = b - y
      const steps = event.type === 'pointerdown' ? 0 : Math.max(Math.abs(dx), Math.abs(dy))
      for (let i = 1; i < steps; i++) mark(Math.round(x + (dx * i) / steps), Math.round(y + (dy * i) / steps))
      mark(a, b)
      x = a
      y = b
    }
    canvas.onpointerdown = (event) => {
      if (!event.isPrimary || event.button !== 0) return
      canvas.setPointerCapture(event.pointerId)
      stroke(event)
    }
    canvas.onpointermove = stroke
    function placeCursor() {
      cursor.style.left = (x * 100) / width + '%'
      cursor.style.top = (y * 100) / height + '%'
    }
    canvas.onfocus = placeCursor
    canvas.onkeydown = (event) => {
      const { key } = event
      if (key === 'ArrowLeft') x = clamp(x - 1, width)
      else if (key === 'ArrowRight') x = clamp(x + 1, width)
      else if (key === 'ArrowUp') y = clamp(y - 1, height)
      else if (key === 'ArrowDown') y = clamp(y + 1, height)
      else if (key !== ' ') return
      event.preventDefault()
      event.stopPropagation()
      placeCursor()
      if (key === ' ' || event.shiftKey) mark(x, y)
    }
  }
  return { show, stop }
})()
