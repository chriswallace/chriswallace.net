// One sound field for the machine. Project films keep their own native audio controls.
;(() => {
  const Audio = window.AudioContext || window.webkitAudioContext
  let session
  let paused = false
  let covered = false
  const notify = () => window.dispatchEvent(new Event('machine-sound-change'))

  function createSession(audio) {
    const master = audio.createGain()
    master.gain.value = 0
    master.connect(audio.destination)

    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    function place(output, level, pan, at = audio.currentTime, endTime, to) {
      const gain = audio.createGain()
      gain.gain.value = level
      const position = audio.createStereoPanner()
      position.pan.setValueAtTime(pan, at)
      if (to !== undefined) position.pan.linearRampToValueAtTime(to, endTime)
      gain.connect(position).connect(output)
      return gain
    }

    // Slowly moving fifths. The two sides drift a few cents apart and breathe
    // at different rates, so the field evolves without a recorded loop.
    const field = audio.createGain()
    field.gain.value = 0
    field.gain.setTargetAtTime(1, audio.currentTime, 1.55)
    field.connect(master)
    function partial(hz, volume, pan, period) {
      const tone = audio.createOscillator()
      const level = place(field, volume, pan)
      const swell = audio.createOscillator()
      const depth = audio.createGain()
      tone.frequency.value = hz
      swell.frequency.value = 1 / period
      depth.gain.value = volume * 0.66
      swell.connect(depth).connect(level.gain)
      tone.connect(level)
      tone.start()
      swell.start()
    }
    partial(73.42, 0.026, 0, 23)
    partial(146.7, 0.017, -0.53, 13.7)
    partial(146.94, 0.017, 0.53, 19.1)
    partial(220.1, 0.012, 0.24, 15.3)
    partial(293.67, 0.005, -0.27, 31.5)
    partial(330, 0.004, 0.62, 24.8)
    partial(440.35, 0.002, -0.74, 17.3)

    // Filtered air for moving parts, pitch envelopes for the spindle and resonances.
    function voice(out, at, hz, endHz, level, length, { attack = 0.002, hold = 0, q, pan = 0, to } = {}) {
      const gain = place(out, 0, pan, at, at + length, to)
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(level, at + attack)
      if (hold) gain.gain.setValueAtTime(level, at + attack + hold)
      gain.gain.exponentialRampToValueAtTime(0.00001, at + length)
      let source, pitch
      if (q) {
        source = audio.createBufferSource()
        source.buffer = noise
        source.loop = true
        const filter = audio.createBiquadFilter()
        filter.type = 'bandpass'
        filter.Q.value = q
        pitch = filter.frequency
        source.connect(filter).connect(gain)
      } else {
        source = audio.createOscillator()
        pitch = source.frequency
        source.connect(gain)
      }
      pitch.setValueAtTime(hz, at)
      pitch.setTargetAtTime(endHz, at, length / 6)
      source.start(at)
      source.stop(at + length)
    }

    function boot(elapsed, cues, returning) {
      const bus = audio.createGain()
      bus.connect(master)
      const start = audio.currentTime + 0.005
      const play = (offset, ...args) => {
        if (offset >= elapsed) voice(bus, start + offset - elapsed, ...args)
      }
      const score = {
        stop() {
          bus.gain.setTargetAtTime(0, audio.currentTime, 0.008)
          setTimeout(() => bus.disconnect(), 60)
        },
      }
      if (returning) {
        // Let the air pass in the opposite direction, then seat the compass.
        play(0.15, 150, 790, 0.09, 2.58, { attack: 1.37, q: 0.74, pan: -0.45, to: 0.58 })
        play(0.57, 1160, 180, 0.12, 2.48, { attack: 1.49, q: 0.86, pan: 0.4, to: -0.54 })
        play(1.12, 110, 55, 0.04, 1.96, { attack: 0.8 })
        play(cues.end - 0.19, 1380, 750, 0.14, 0.075, { q: 1.6 })
        play(cues.end - 0.19, 233, 120, 0.044, 0.13)
        return score
      }
      if (cues.ringStart) {
        // A soft mechanical catch, then two passing washes resolving into the ambient fifth.
        play(0, 1860, 940, 0.23, 0.08, { q: 1.6 })
        play(0, 290, 156, 0.065, 0.14)
        play(0.06, 110, 73.42, 0.054, 2.7, { attack: 0.58 })
        play(0.18, 180, 1160, 0.14, 2.65, { attack: 1.07, q: 0.86, pan: -0.54, to: 0.4 })
        play(0.7, 790, 150, 0.1, 2.58, { attack: 0.98, q: 0.74, pan: 0.58, to: -0.45 })
        play(1.3, 291, 293.67, 0.019, 2.06, { attack: 0.69, pan: -0.21 })
        play(1.52, 442, 440, 0.011, 1.84, { attack: 0.65, pan: 0.21 })
        return score
      }
      const { manuscript, print, desktop, web, ai, end } = cues
      // The switch gives way to the soft scratch of a nib.
      play(0, 1900, 950, 0.54, 0.06, { q: 1.5 })
      play(0, 335, 195, 0.12, 0.1)
      play(0.04, 3450, 2400, 0.26, 0.05, { q: 2 })
      play(0.08, 124, 55, 0.12, 1.18, { attack: 0.04 })
      play(0.28, 155, 475, 0.18, 2.4, { attack: 0.93, q: 1.4, pan: -0.6, to: 0.7 })
      for (const [delay, length, pan] of [
        [0.23, 0.42, -0.48],
        [0.53, 0.21, -0.35],
        [0.8, 0.64, -0.23],
        [1.37, 0.46, 0.12],
        [1.79, 0.7, 0.28],
      ]) {
        play(manuscript + delay, 1350, 3360, 0.067, length, {
          attack: length * 0.37,
          q: 1.5,
          pan,
          to: pan + 0.24,
        })
      }
      // Individual sorts, then the platen closing on the paper.
      for (const offset of [0.09, 0.35, 0.73]) {
        play(print + offset, 2750, 990, 0.13, 0.086, { q: 2, pan: 0.48 - offset })
        play(print + offset, 770, 520, 0.027, 0.12)
      }
      play(print + 1.04, 610, 160, 0.19, 1.2, { attack: 0.6, q: 0.82 })
      play(print + 1.64, 123, 51, 0.094, 0.71)
      play(print + 1.65, 1020, 490, 0.21, 0.15, { q: 1.3 })

      // A warm CRT, a pair of keys and a click spreading into a chord.
      play(desktop - 0.45, 48, 73.42, 0.046, 3.7, { attack: 0.81, hold: 0.55 })
      play(desktop, 293, 293.67, 0.04, 1.9, { attack: 0.07 })
      for (const at of [desktop + 1.13, desktop + 1.23, web]) {
        play(at, 1860, 830, 0.21, 0.055, { q: 1.4 })
        play(at, 396, 225, 0.043, 0.065)
        play(at + 0.076, 3100, 1810, 0.1, 0.032, { q: 2 })
      }
      function chime(at, hz, pan) {
        play(at, hz * 1.005, hz, 0.034, 2.55, { attack: 0.08, pan })
        play(at, hz * 2.01, hz * 2, 0.008, 1.12, { attack: 0.025, pan })
        play(at + 0.23, hz, hz * 0.997, 0.016, 2.7, { attack: 0.19, pan: -pan })
      }
      chime(web + 0.41, 440, -0.66)
      chime(web + 0.76, 587.33, 0.61)
      chime(web + 1.12, 660, -0.17)
      play(ai - 0.88, 285, 1420, 0.12, 2.92, { attack: 1.36, q: 1, pan: -0.71, to: 0.54 })
      chime(ai + 0.19, 293.67, 0.28)
      chime(ai + 0.56, 440, -0.4)
      chime(ai + 0.95, 880, 0.55)
      play(end - 1.86, 210, 490, 0.21, 1.86, { attack: 1.21, q: 0.7, pan: 0.67, to: -0.36 })
      return score
    }

    let lastTick = -Infinity
    function tick(index) {
      const at = audio.currentTime + 0.003
      if (at - lastTick < 0.065) return
      lastTick = at
      const pitch = 420 + index * 22
      const pan = index * 0.14 - 0.35
      voice(master, at, 2050, 1050, 0.36, 0.037, { q: 1.7, pan })
      voice(master, at, pitch, pitch * 0.68, 0.092, 0.063, { pan })
    }

    // Fade before suspending so both pause and resume are click-free.
    let suspendTimer
    function sync() {
      clearTimeout(suspendTimer)
      const quiet = paused || covered || document.hidden
      master.gain.setTargetAtTime(quiet ? 0 : 0.43, audio.currentTime, quiet ? 0.01 : 0.005)
      if (quiet) {
        suspendTimer = setTimeout(() => audio.suspend().catch(() => {}), 80)
      } else {
        audio.resume().catch(() => {})
      }
    }
    function close(fade) {
      clearTimeout(suspendTimer)
      master.gain.setTargetAtTime(0, audio.currentTime, fade ? 0.19 : 0.005)
      setTimeout(() => audio.close().catch(() => {}), fade ? 1050 : 45)
    }
    return { boot, tick, sync, close }
  }

  function start() {
    if (paused || !Audio) return
    if (!session) {
      let audio
      try {
        audio = new Audio({ latencyHint: 'interactive' })
        session = createSession(audio)
      } catch {
        audio?.close().catch(() => {})
        return
      }
    }
    session.sync()
    notify()
  }
  function stop() {
    if (!session) return
    session.close(!paused && !covered && !document.hidden)
    session = null
    notify()
  }
  window.machineSound = {
    available: !!Audio,
    get playing() {
      return !!session && !paused
    },
    start,
    stop,
    toggle() {
      paused = window.machineSound.playing
      if (!paused) return start()
      session.sync()
      notify()
    },
    setCovered(value) {
      covered = value
      session?.sync()
    },
  }
  window.startBootAudio = (elapsed, cues, returning) => session?.boot(elapsed, cues, returning)
  window.playTimelineTick = (index) => {
    if (!paused && !covered && !document.hidden) session?.tick(index)
  }
  document.addEventListener('visibilitychange', () => session?.sync())
  window.addEventListener('pagehide', stop)
})()
