// Boot and timeline gestures share the same sound palette, independent of the project videos.
function createMachineAudio() {
  let audio
  try {
    audio = new AudioContext({ latencyHint: 'interactive' })
    if (audio.state === 'suspended') audio.resume().catch(() => {})
    const master = audio.createGain()
    master.gain.value = 0.43
    master.connect(audio.destination)

    const noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    // Use a resonant band of noise for moving parts and a sine for electrical hum.
    function voice(at, [hz, endHz], level, { length, attack = 0.001, hold = 0, q }) {
      const gain = audio.createGain()
      gain.connect(master)
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(level, at + attack)
      if (hold) gain.gain.setValueAtTime(level, at + attack + hold)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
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
      pitch.setTargetAtTime(endHz, at, length / 8)
      source.start(at)
      source.stop(at + length)
    }

    return {
      audio,
      voice,
      stop() {
        // A tiny fade also prevents an extra click if the visitor skips mid-spin.
        master.gain.setTargetAtTime(0, audio.currentTime, 0.004)
        setTimeout(() => audio.close().catch(() => {}), 32)
      },
    }
  } catch {
    // Sound is optional, even if the browser blocks Web Audio.
    audio?.close().catch(() => {})
  }
}

function startBootAudio() {
  const synth = createMachineAudio()
  if (!synth) return
  const { audio, voice, stop } = synth
  // Plastic switch, spring rebound and the low thump of the power supply.
  const start = audio.currentTime + 0.005
  voice(start, [1900, 950], 0.95, { length: 0.063, q: 1.5 })
  voice(start, [335, 195], 0.22, { length: 0.1 })
  voice(start + 0.044, [3450, 2400], 0.67, { length: 0.045, q: 2 })
  voice(start + 0.048, [118, 60], 0.26, { length: 0.75, attack: 0.012 })

  // Fan and spindle spin up, then recede as the camera passes through the glass.
  voice(start + 0.05, [150, 475], 0.42, { length: 5.7, attack: 0.91, hold: 1.26, q: 1.4 })
  voice(start + 0.07, [35, 90], 0.07, { length: 5.1, attack: 0.61, hold: 1.28 })
  voice(start + 0.08, [107, 271], 0.034, { length: 5.1, attack: 0.85, hold: 1.28 })
  voice(start + 0.15, [280, 718], 0.012, { length: 4.8, attack: 1.26, hold: 0.7 })
  for (const offset of [1.31, 1.36, 1.405, 1.82, 1.88, 2.26]) {
    voice(start + offset, [1750, 690], 0.53, { length: 0.07, q: 1.9 })
  }

  // Let the last wash of air recede into the first chapter.
  voice(start + 2.75, [230, 690], 0.27, { length: 3.02, attack: 2.61, q: 0.9 })
  return { stop }
}

// Reuse the audio context while scrubbing, then release it when the dial is idle.
let dial, releaseTimer
let lastTick = -Infinity
function releaseDial() {
  clearTimeout(releaseTimer)
  dial?.stop()
  dial = null
}
function playTimelineTick(index) {
  const now = performance.now()
  if (now - lastTick < 65) return
  dial ??= createMachineAudio()
  if (!dial) return
  lastTick = now
  clearTimeout(releaseTimer)
  releaseTimer = setTimeout(releaseDial, 2000)

  // A short contact click and a muted tap that rises slightly through the chapters.
  const { voice, audio } = dial
  const at = audio.currentTime + 0.003
  const pitch = 420 + index * 22
  voice(at, [2050, 1050], 0.36, { length: 0.037, q: 1.7 })
  voice(at, [pitch, pitch * 0.68], 0.092, { length: 0.063 })
}
window.addEventListener('pagehide', releaseDial)
