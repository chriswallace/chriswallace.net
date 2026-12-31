// The sounds of the chat. Made on the spot, and only after a tap. Nothing sounds by itself.
let audio = null
let bus = null
let hush = null
function sound() {
  const A = window.AudioContext || window.webkitAudioContext
  if (!A) return null
  if (!audio) {
    audio = new A()
    bus = audio.createGain()
    bus.gain.value = 0.5
    const soft = audio.createDynamicsCompressor()
    bus.connect(soft).connect(audio.destination)
    hush = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
    const d = hush.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  if (audio.state === 'suspended') audio.resume()
  return audio
}
/** One note: pitch, when it starts, how long it rings, its shape, how loud, where it slides to. */
function note(f, at = 0, long = 0.3, type = 'sine', loud = 0.3, slide = 0) {
  const a = sound()
  if (!a) return
  const t = a.currentTime + at + 0.01
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + long)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + long)
  o.connect(g).connect(bus)
  o.start(t)
  o.stop(t + long + 0.05)
}
/** A puff of noise: when, how long, its pitch and width, how loud. */
function puff(at = 0, long = 0.1, f = 2000, q = 1, loud = 0.3, slide = 0) {
  const a = sound()
  if (!a) return
  const t = a.currentTime + at + 0.01
  const s = a.createBufferSource()
  const b = a.createBiquadFilter()
  const g = a.createGain()
  s.buffer = hush
  b.type = 'bandpass'
  b.frequency.setValueAtTime(f, t)
  if (slide) b.frequency.exponentialRampToValueAtTime(slide, t + long)
  b.Q.value = q
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(loud, t + Math.min(0.02, long * 0.2))
  g.gain.exponentialRampToValueAtTime(0.0001, t + long)
  s.connect(b).connect(g).connect(bus)
  s.start(t, Math.random() * 0.5)
  s.stop(t + long + 0.05)
}
const wood = (f, at, loud = 0.35) => (note(f, at, 0.32, 'sine', loud), note(f * 3.9, at, 0.07, 'sine', loud * 0.4))
const pop = (f, at, loud = 0.3) => note(f, at, 0.11, 'sine', loud, f * 2.1)
/** The next card in a row: one soft click. */
export const turned = () => (puff(0, 0.024, 1500, 0.7, 0.9), puff(0, 0.034, 340, 0.8, 0.8))
/** A reaction lands on a message. */
export const reacted = (k) => (pop([440, 494, 523, 587, 659][k] || 523, 0, 0.3), wood([659, 740, 784, 880, 988][k] || 784, 0.08, 0.24))
export const voted = () => (wood(330, 0, 0.35), wood(494, 0.09, 0.3))
/** A message goes out, and a message comes in: a fwoop, up for his reader, softer and lower for him. */
export const sent = () => (note(210, 0, 0.17, 'sine', 0.44, 760), puff(0, 0.19, 520, 0.9, 0.55, 2700))
export const came = () => {
  // Browsers stay silent until the reader has pressed something.
  if (navigator.userActivation ? !navigator.userActivation.hasBeenActive : !audio) return
  note(150, 0, 0.15, 'sine', 0.36, 430)
  puff(0, 0.17, 340, 0.9, 0.48, 1500)
}
// Hide or Run: a fist on the glass, the paper tears, a groan, a foot that drags.
export const knock = (i = 0) => (note(92 - i * 9, 0, 0.26, 'sine', 0.75, 44), puff(0, 0.07, 320, 0.8, 0.5), note(1900 + i * 260, 0.01, 0.05, 'triangle', 0.05))
export const rip = () => {
  for (let i = 0; i < 9; i++) puff(i * 0.028, 0.05, 1500 + ((i * 619) % 2300), 1.6, 0.34)
  puff(0, 0.5, 2600, 0.7, 0.4, 700)
  note(70, 0, 0.5, 'sine', 0.6, 38)
}
export const groan = () => {
  for (const [f, at, long, to] of [[104, 0, 1.0, 71], [88, 0.18, 1.2, 62], [131, 0.35, 0.8, 84]]) {
    note(f, at, long, 'sawtooth', 0.05, to)
    note(f * 2.02, at, long * 0.8, 'triangle', 0.035, to * 2)
  }
  puff(0.05, 0.9, 420, 2.2, 0.1, 240)
}
export const step = () => (puff(0, 0.16, 900, 0.9, 0.05, 380), puff(0.17, 0.05, 210, 1, 0.09))
/** A page comes down on another one. */
export const stamp = () => {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  note(96, 0, 0.3, 'sine', 0.8, 40)
  puff(0, 0.09, 260, 0.8, 0.55)
  puff(0.01, 0.16, 1700, 0.8, 0.12, 500)
}

// ---- A modem on a phone line, in three parts: it dials, it shakes hands, it hisses while a page loads ----
let line = null
function phone() {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null
  const a = sound()
  if (!a) return null
  if (!line) {
    // a phone line carries only the middle of a sound
    line = a.createGain()
    line.gain.value = 0.27
    const low = Object.assign(a.createBiquadFilter(), { type: 'highpass' })
    const high = Object.assign(a.createBiquadFilter(), { type: 'lowpass' })
    low.frequency.value = 320
    high.frequency.value = 3300
    line.connect(low).connect(high).connect(bus)
  }
  return a
}
/** An even tone. A list of [when, pitch] makes it jump from pitch to pitch. */
function hum(f, at, long, loud, type = 'sine', jumps = []) {
  const t = audio.currentTime + at + 0.01
  const o = audio.createOscillator()
  const g = audio.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  for (const [w, p] of jumps) o.frequency.setValueAtTime(p, t + w)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(loud, t + 0.004)
  g.gain.setValueAtTime(loud, t + long - 0.006)
  g.gain.linearRampToValueAtTime(0, t + long)
  o.connect(g).connect(line)
  o.start(t)
  o.stop(t + long + 0.02)
}
/** Static: when, how long, how loud, the pitch in its middle, how wide. */
function hiss(at, long, loud, f, q, end = 0.01) {
  const t = audio.currentTime + at + 0.01
  const s = audio.createBufferSource()
  const b = Object.assign(audio.createBiquadFilter(), { type: 'bandpass' })
  const g = audio.createGain()
  s.buffer = hush
  s.loop = true
  b.frequency.value = f
  b.Q.value = q
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(loud, t + 0.008)
  g.gain.setValueAtTime(loud, t + long - end)
  g.gain.linearRampToValueAtTime(0, t + long)
  s.connect(b).connect(g).connect(line)
  s.start(t, Math.random() * 0.5)
  s.stop(t + long + 0.02)
}
/** The dial tone, then the college's own number, fast. */
export const dial = (at = 0) => {
  if (!phone()) return
  hum(350, at, 0.3, 0.12)
  hum(440, at, 0.3, 0.12)
  const row = [941, 697, 697, 697, 770, 770, 770, 852, 852, 852]
  const col = [1336, 1209, 1336, 1477, 1209, 1336, 1477, 1209, 1336, 1477]
  ;[8, 3, 7, 6, 7, 7, 7].forEach((d, i) => {
    hum(row[d], at + 0.36 + i * 0.115, 0.075, 0.15)
    hum(col[d], at + 0.36 + i * 0.115, 0.075, 0.15)
  })
}
/** The other end answers, they try each other out, and agree. */
export const shake = (at = 0) => {
  if (!phone()) return
  // the answer: one high note that skips twice
  hum(2100, at, 0.14, 0.2)
  hum(2100, at + 0.147, 0.13, 0.2)
  // two voices that chatter in turn
  const bits = (a, b, n) => Array.from({ length: n }, (_, i) => [i / 300, (i * 7919) % 13 < 6 ? a : b])
  hum(980, at + 0.3, 0.2, 0.17, 'sine', bits(980, 1180, 60))
  hum(1650, at + 0.46, 0.2, 0.17, 'sine', bits(1650, 1850, 60))
  // a chord to measure the line
  for (const f of [450, 750, 1050, 1500, 1950, 2250, 2700, 3150]) hum(f, at + 0.68, 0.17, 0.05)
  // the two bongs, and the first scratches
  hum(1800, at + 0.86, 0.09, 0.2, 'triangle', [[0.045, 1200]])
  hiss(at + 0.95, 0.1, 0.75, 1200, 1.4)
  hiss(at + 1.06, 0.2, 0.85, 2300, 1.1)
}
/** Data on the line. It changes a little with every piece of the page, and stops with a click. */
export const load = (at = 0, long = 2.5) => {
  if (!phone()) return
  hum(1800, at, 0.07, 0.12)
  ;[1700, 1950, 1600, 2100, 1800].forEach((f, i, all) => hiss(at + 0.05 + (i * (long - 0.05)) / all.length, (long - 0.05) / all.length + 0.012, 0.42 - i * 0.05, f, 0.7))
  hum(600, at + long + 0.02, 0.02, 0.18, 'triangle')
}
/** The line goes dead at once. */
export const hang = () => {
  if (!line) return
  const l = line
  line = null
  l.gain.setTargetAtTime(0, audio.currentTime, 0.012)
  setTimeout(() => l.disconnect(), 120)
}

/** Leaves that push out from a small gap: many short, dry brushes, thicker and thicker. */
export const rustle = (long = 1) => {
  for (let i = 0; i < 16; i++) {
    const u = i / 16
    puff(u ** 0.8 * long + ((i * 37) % 11) * 0.003, 0.05 + ((i * 53) % 7) * 0.008, 2300 + ((i * 7919) % 1900), 0.8, 0.05 + u * 0.13, 1500 + ((i * 331) % 900))
  }
}
/** They let go: a soft breath, and a few last leaves. */
export const drift = () => {
  puff(0, 0.7, 1500, 0.7, 0.2, 420)
  for (let i = 0; i < 7; i++) puff(0.25 + i * 0.17 + ((i * 29) % 5) * 0.02, 0.07, 2600 + ((i * 613) % 1300), 0.9, 0.08 - i * 0.008, 1700)
}

/** The chat races to its end: one long gust that climbs, then settles. */
export const gust = (long = 3) => {
  puff(0, long * 0.55, 320, 0.9, 0.42, 2600)
  puff(long * 0.4, long * 0.6, 2400, 0.9, 0.36, 300)
  note(120, 0, long * 0.5, 'sine', 0.2, 520)
}

// ---- The boardroom: a door, and two people who talk in little notes ----
const woken = () => !navigator.userActivation || navigator.userActivation.hasBeenActive
export const latch = () => woken() && (puff(0, 0.05, 900, 1.2, 0.3), puff(0.09, 0.22, 420, 1, 0.16, 700))
export const slam = () => woken() && (note(120, 0, 0.2, 'sine', 0.6, 52), puff(0, 0.07, 300, 0.8, 0.45))
export const mumble = (n, low) => {
  if (!woken()) return
  for (let i = 0; i < n; i++) {
    const f = (low ? 118 : 232) * [1, 1.12, 0.94, 1.19, 1.05, 0.9, 1.14, 0.84][i % 8]
    note(f, i * (low ? 0.23 : 0.15), low ? 0.17 : 0.11, 'triangle', 0.17, f * 0.88)
  }
}
