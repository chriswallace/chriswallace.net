// The page is one chat. One message at a time is the focus: it types, with a quick note on
// what is coming, then it opens.
// At the end of a chapter the chat waits, until the reader sends the next question.
const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const root = document.documentElement
const main = $('main') // what scrolls: the page itself never does
const chat = $('#chat')
const sections = $$('main section')
const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const GLIDE = 'cubic-bezier(0.32, 0.06, 0.12, 1)'
const TAIL = 12 // the height of a bubble's tail

if (matchMedia('(hover: hover)').matches) $$('.tap').forEach((t, i) => (t.textContent = 'click'))

// ---- The bubbles -------------------------------------------------------------
const all = $$('.msg')
const face = (c) => `assets/chat/media/emoji/${c}${calm() ? '-still' : ''}.webp`
const typing = $('#typing')
let boot = true // it is on the screen since the page opened

const bar = $('#bar')
const send = $('#ask')
let paused = false
let follow = true // the reader is at the newest message
let aim = 0 // where the page stands when the newest message is at the bottom
let at = 0 // the chapter that is arriving
let run = 0 // a new number stops the messages that were on their way
let state = 'typing' // typing, asking or done
let newest = null
let focus = null

const calm = () => still || paused

/** When the reader looks back, the message at this height has the focus. */
const line = () => main.getBoundingClientRect().top + main.clientHeight * 0.34
const FLOOR = 88 // room under the newest message, for the question button
const CEIL = 78 // room over the first message, for his mark
function measure() {
  chat.style.paddingTop = `${CEIL}px`
  chat.style.paddingBottom = `${FLOOR}px`
}

/** Balance the lines of a message, and make its bubble no wider than they are. It is measured at
    its large size and the width is kept in ems, so the lines never change when it shrinks. */
const even = CSS.supports('text-wrap', 'balance')
const reach = document.createRange()
function hug(...list) {
  const all = list.filter((m) => m.matches('p') && m.offsetWidth).map((m) => ({ m, small: !m.classList.contains('new') && !m.matches('.you') }))
  for (const { m, small } of all) {
    if (small) m.classList.add('new')
    m.style.width = ''
    if (even) m.style.textWrap = 'balance'
  }
  for (const o of all) {
    const { m } = o
    const css = getComputedStyle(m)
    o.size = parseFloat(css.fontSize)
    o.tall = m.offsetHeight
    if (o.tall <= o.size * 3) continue // one line
    if (!even || o.tall > o.size * 9) {
      o.slow = true
      continue
    }
    let [l, r] = [Infinity, -Infinity]
    for (const n of m.childNodes) {
      if (n.nodeType === 1 && n.matches('.sent, .react, .puff')) continue
      reach.selectNodeContents(n)
      for (const b of reach.getClientRects()) if (b.width) (l = Math.min(l, b.left)), (r = Math.max(r, b.right))
    }
    o.wide = (r - l) / (m.getBoundingClientRect().width / m.offsetWidth || 1) + parseFloat(css.paddingLeft) + parseFloat(css.paddingRight)
  }
  for (const { m, small, size, tall, wide, slow } of all) {
    m.style.textWrap = ''
    let high = wide
    if (slow || high) {
      let low = slow ? size * 5 : high * 0.88 // a little closer than the browser's own balance
      if (slow) high = m.offsetWidth
      else m.style.width = `${high}px`
      while (high - low > 1) {
        const mid = (low + high) / 2
        m.style.width = `${mid}px`
        if (m.offsetHeight > tall || m.scrollWidth > m.clientWidth) low = mid
        else high = mid
      }
    }
    if (high) m.style.width = `${((Math.ceil(high) + 2) / size).toFixed(3)}em`
    if (small) m.classList.remove('new')
  }
}

/** Where a message stands on the page, with no regard to how it is turned. */
const spot = (m) => {
  const top = m.offsetTop - main.scrollTop + main.getBoundingClientRect().top
  return { top, bottom: top + m.offsetHeight, height: m.offsetHeight }
}

/** Put a message at the bottom of the chat, or at the top when the reader goes back. The page goes there at once and the
    messages glide after it, so it works the same in every browser. */
let glide = null
function center(m, quick = false, back = false) {
  if (!m) return
  const before = stood ?? chat.getBoundingClientRect().top
  stood = null
  glide?.cancel()
  const r = spot(m)
  const from = main.getBoundingClientRect().top
  const tall = back || r.height > main.clientHeight - FLOOR - 16
  main.scrollTop = Math.max(0, Math.round(main.scrollTop + (tall ? r.top - from - (back ? CEIL : 16) : r.bottom - from - main.clientHeight + FLOOR)))
  aim = main.scrollTop
  const move = before - chat.getBoundingClientRect().top
  if (!quick && !calm() && Math.abs(move) > 1) glide = chat.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], tempo || { duration: 560, easing: GLIDE })
  clearTimeout(look)
  look = setTimeout(check, 900)
}
/** If the message in focus is not on the screen after all, bring it there the plain way. */
let look = 0
function check() {
  if (!follow || !newest?.isConnected) return
  if (glide?.playState === 'running' || $('.flow', chat)) return void (look = setTimeout(check, 300))
  const r = newest.getBoundingClientRect()
  const room = main.getBoundingClientRect()
  if (r.height && (r.bottom < room.top + 20 || r.top > room.bottom - 20)) {
    glide?.cancel()
    newest.scrollIntoView({ block: 'end' })
    aim = main.scrollTop
  }
}

/** The newest message is large. The one before it goes to the size of the others, and gives
    back how much shorter it got. */
let large = null
let stood = null // where the chat stood before the sizes changed
function grow(m) {
  if (m === large) return 0
  const old = large
  large = m
  stood = chat.getBoundingClientRect().top
  const wide = old?.isConnected && old.matches('p') ? old.getBoundingClientRect().width : 0
  const tall = old?.offsetHeight || 0
  old?.classList.remove('new')
  m?.classList.add('new')
  if (m) hug(m)
  if (!wide) return 0
  if (!calm()) old.animate([{ transform: `scale(${wide / old.offsetWidth})` }, { transform: 'none' }], { duration: 620, easing: EASE })
  return tall - old.offsetHeight
}

/** Give one message the focus. */
function light(m) {
  if (!m || m === focus) return
  focus?.classList.remove('focus')
  focus = m
  m.classList.add('focus')
  chapter(m.closest('section'))
}

/** Dust goes out from under a page that lands. */
function dust(m, el) {
  const [w, h, x, y] = [el.offsetWidth, el.offsetHeight, el.offsetLeft, el.offsetTop]
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.1
    const d = Object.assign(document.createElement('span'), { className: 'dust' })
    const size = 7 + ((i * 5) % 11)
    Object.assign(d.style, { width: `${size}px`, height: `${size}px`, left: `${x + w / 2 + Math.cos(a) * w * 0.5 - size / 2}px`, top: `${y + h / 2 + Math.sin(a) * h * 0.5 - size / 2}px` })
    m.append(d)
    const far = 26 + ((i * 7) % 22)
    d.animate([{ opacity: 0.95, transform: 'scale(0.5)' }, { opacity: 0, transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far}px) scale(1.5)` }], { duration: 420 + ((i * 53) % 240), easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)', fill: 'forwards' }).onfinish = () => d.remove()
  }
}

/** Stars twinkle near the corners of a picture: where, how large, when, and which way they turn. */
const STARS = [
  [0.02, 0.08, 38, 0, 1], [0.15, -0.06, 19, 160, -1], [0.93, -0.03, 30, 90, -1], [1.02, 0.15, 17, 300, 1],
  [0.98, 0.9, 40, 210, 1], [0.84, 1.05, 19, 380, -1], [0.07, 1.01, 28, 330, -1], [-0.02, 0.84, 16, 520, 1],
]
function shine(m, el, from) {
  const [L, U, W, H] = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]
  for (const [x, y, size, delay, way] of STARS) {
    const s = Object.assign(document.createElement('span'), { className: 'star', innerHTML: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 0c1.300 9.800 4.800 14.200 16 16-11.200 1.800-14.700 6.200-16 16-1.300-9.800-4.800-14.200-16-16C11.200 14.200 14.700 9.800 16 0z" fill="currentColor"/><path d="M16 8c.7 4.600 2.500 7.200 8 8-5.500.8-7.300 3.400-8 8-.7-4.600-2.500-7.200-8-8 5.500-.8 7.300-3.400 8-8z" fill="#fff3c4"/></svg>' })
    Object.assign(s.style, { width: `${size}px`, left: `${L + x * W - size / 2}px`, top: `${U + y * H - size / 2}px`, opacity: 0 })
    m.append(s)
    const t = (k, r) => `scale(${k}) rotate(${r * way}deg)`
    s.animate(
      [
        { opacity: 1, transform: t(0.05, -70) },
        { opacity: 1, transform: t(1.15, 0), offset: 0.22 },
        { opacity: 1, transform: t(0.45, 24), offset: 0.45 },
        { opacity: 1, transform: t(1, 45), offset: 0.66 },
        { opacity: 1, transform: t(0.05, 110) },
      ],
      { duration: 1500, delay: from + delay, easing: 'ease-in-out' },
    ).onfinish = () => s.remove()
  }
}

/** The message grows out of the typing balls. A card turns in from behind the chat. */
function open(m) {
  if (calm() || !m.animate) return
  if (m.matches('.emo')) {
    const transformOrigin = '20% 100%'
    m.animate([{ opacity: 0, transform: 'scale(0.4) rotate(-24deg)', transformOrigin }, { opacity: 1, transform: 'scale(1.18) rotate(6deg)', transformOrigin, offset: 0.6 }, { opacity: 1, transform: 'none', transformOrigin }], { duration: 460, easing: 'ease-out' })
    return
  }
  if (m.matches('.deck')) {
    // The chat moves up and makes room first. Then the cards glide in from the right, one after the other. The film in
    // front starts when they stand still.
    const at = 200
    $$('.sheet', m).slice(0, 5).forEach((c, i) => {
      const o = { delay: at + i * 70, fill: 'backwards' }
      c.animate([{ translate: `${130 + i * 34}px 0` }, { translate: '0 0' }], { ...o, duration: 1000, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
      c.animate([{ opacity: 0 }, { opacity: 1 }], { ...o, duration: 380, easing: 'linear' })
    })
    m.settle = performance.now() + at + 1000
    return
  }
  if (m.matches('.pair')) {
    // The old page. Then the new one comes down on it like a stamp, and knocks it out of line.
    // The new one has a shadow only until it lands.
    const [now, was] = $$('img', m)
    const none = '0 0 0 0 rgb(30 24 10 / 0)'
    const T = 2400 // the old page keeps its last frame: Safari forgets the turn when the animation is over
    const HIT = 2060
    const at = (ms) => ms / T
    was.animate(
      [
        { opacity: 0, transform: 'translateY(26px) scale(0.6)', easing: 'cubic-bezier(0.3, 1.45, 0.5, 1)' },
        { opacity: 1, transform: 'none', offset: at(460) },
        { opacity: 1, transform: 'none', offset: at(HIT), easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
        { opacity: 1, transform: 'scale(0.965) rotate(-7deg)', offset: at(HIT + 90), easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { opacity: 1, transform: 'rotate(-4deg)' },
      ],
      { duration: T, fill: 'forwards' },
    )
    now.animate(
      [
        { opacity: 0, transform: 'translate3d(30px, -210px, 330px) rotateX(-26deg) rotateZ(13deg)', boxShadow: none },
        { opacity: 0, transform: 'translate3d(30px, -210px, 330px) rotateX(-26deg) rotateZ(13deg)', boxShadow: none, offset: at(1240), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
        { opacity: 1, transform: 'translate3d(22px, -160px, 290px) rotateX(-21deg) rotateZ(9deg)', boxShadow: '0 80px 66px -18px rgb(30 24 10 / 0.3)', offset: at(1370), easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
        // it hangs over the old page, goes up a little, and comes down
        { opacity: 1, transform: 'translate3d(12px, -104px, 250px) rotateX(-16deg) rotateZ(6deg)', boxShadow: '0 70px 60px -18px rgb(30 24 10 / 0.42)', offset: at(1640), easing: 'ease-in-out' },
        { opacity: 1, transform: 'translate3d(15px, -128px, 300px) rotateX(-22deg) rotateZ(8deg)', boxShadow: '0 84px 70px -20px rgb(30 24 10 / 0.36)', offset: at(HIT - 110), easing: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1.035, 0.955)', boxShadow: '0 2px 4px 0 rgb(30 24 10 / 0.3)', offset: at(HIT), easing: 'ease-out' },
        { opacity: 1, transform: 'scale(0.985, 1.015)', boxShadow: none, offset: at(HIT + 130), easing: 'ease-out' },
        { opacity: 1, transform: 'none', boxShadow: none },
      ],
      { duration: T },
    )
    setTimeout(() => {
      if (!m.classList.contains('in') || calm()) return
      hear.stamp?.()
      chat.animate([{ transform: 'none' }, { transform: 'translateY(7px)' }, { transform: 'translateY(-4px)' }, { transform: 'translateY(2px)' }, { transform: 'none' }], { duration: 260, composite: 'add' })
      dust(m, now)
      shine(m, now, 90)
    }, HIT)
    return
  }
  if (m.matches('.skit')) {
    m.animate([{ opacity: 0, transform: 'translateY(26px) scale(0.86)', transformOrigin: '0 100%' }, { opacity: 1, transform: 'none', transformOrigin: '0 100%' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' })
    // It starts from the top. The first time through, the door and the two voices make a little sound.
    const v = $('video', m)
    v.currentTime = 0
    const cues = [[0.15, () => hear.latch?.()], [1.7, () => hear.mumble?.(3)], [2.73, () => hear.mumble?.(5)], [5.1, () => hear.mumble?.(3, true)], [6.65, () => hear.mumble?.(8)], [9.8, () => hear.slam?.()]]
    let was = 0
    const mind = () => {
      const t = v.currentTime
      if (!m.classList.contains('in') || !cues.length || t < was - 1) return
      was = t
      if (t >= cues[0][0]) {
        const [at, say] = cues.shift()
        if (!v.paused && t - at < 0.4) say()
      }
      requestAnimationFrame(mind)
    }
    mind()
    return
  }
  if (m.matches('.modem')) {
    // An empty page, then the picture from the top down, a band at a time, with the waits of a slow line.
    m.animate([{ opacity: 0, transform: 'translateY(26px) scale(0.86)', transformOrigin: '0 100%' }, { opacity: 1, transform: 'none', transformOrigin: '0 100%' }], { duration: 380, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' })
    const bands = [[0, 0], [0.13, 9], [0.2, 19], [0.36, 25], [0.42, 38], [0.48, 50], [0.62, 60], [0.7, 71], [0.84, 80], [0.92, 91], [1, 100]]
    $('img', m).animate(bands.map(([offset, y]) => ({ offset, clipPath: `inset(0 0 ${100 - y}% 0)`, easing: 'steps(1, end)' })), { duration: 2300, delay: 260, fill: 'backwards' })
    return
  }
  if (m.matches('.woods')) {
    // one after another, each from its own side
    $$('img', m).forEach((c, i) => c.animate([{ opacity: 0, transform: `scale(0.3) rotate(${i % 2 ? 16 : -16}deg)` }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 130, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)', fill: 'backwards' }))
    return
  }
  if (m.matches('.tweets')) {
    // They come in one after another, each with a little push to the ones above.
    const all = $$('a', m)
    all.forEach((t, i) => {
      const side = i % 2 ? 1 : -1
      t.animate([{ opacity: 0, transform: `translate(${side * 46}px, 34px) scale(0.7) rotate(${side * 5}deg)` }, { opacity: 1, offset: 0.45 }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120 + i * 620, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'backwards' })
      all.slice(0, i).forEach((o, k) => o.animate([{ transform: 'none' }, { transform: `translateY(${-4 - k}px)` }, { transform: 'none' }], { duration: 320, delay: 130 + i * 620, easing: 'ease-out' }))
      setTimeout(() => m.classList.contains('in') && !calm() && fwoop?.(), 200 + i * 620)
    })
    return
  }
  if (m.matches('.person')) {
    // The card lands, the picture settles in it, then his name and the buttons come up.
    const pop = 'cubic-bezier(0.3, 1.4, 0.5, 1)'
    const up = (el, delay, y) => el.animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay, easing: EASE, fill: 'backwards' })
    m.animate([{ opacity: 0, transform: 'translateY(40px) scale(0.88)', transformOrigin: '0 100%' }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none', transformOrigin: '0 100%' }], { duration: 560, easing: pop })
    $('img', m).animate([{ transform: 'scale(1.16)' }, { transform: 'none' }], { duration: 1300, easing: EASE })
    up($('b', m), 260, 22)
    up($('figcaption span', m), 330, 16)
    $$('a', m).forEach((a, i) => a.animate([{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 430 + i * 80, easing: pop, fill: 'backwards' }))
    return
  }
  if (!m.matches('.card, .deck, p')) {
    m.animate([{ opacity: 0, transform: 'translateY(14px) scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' })
    return
  }
  if (!m.matches('p')) {
    m.animate(
      [
        { opacity: 0, transform: 'perspective(1300px) translate3d(20%, 0, -500px) rotateY(-110deg)' },
        { opacity: 1, offset: 0.25 },
        { opacity: 1, transform: 'perspective(1300px) translate3d(0, 0, 0) rotateY(0deg)' },
      ],
      { duration: 1000, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' },
    )
    return
  }
  // the balls gather and the message grows out of them
  m.animate(
    [
      { opacity: 0, transform: 'scale(0.4)', transformOrigin: '0 100%' },
      { opacity: 1, offset: 0.3 },
      { opacity: 1, transform: 'none', transformOrigin: '0 100%' },
    ],
    { duration: 480, easing: 'cubic-bezier(0.25, 1.35, 0.4, 1)' },
  )
}

const waiting = (s) => $$('.msg:not(.in):not(.you)', s)
function bring(list) {
  list.forEach((m) => m.classList.add('in'))
  hug(...list)
}

// ---- The chat ------------------------------------------------------------------
// Inside a chapter the messages come by themselves. Space brings the next one sooner. The chat waits while the reader looks back, plays with a message, is away, or has
// paused it with P.
let away = false
let hold = 0 // the reader is busy with a message until then
let skip = null // ends the wait that is on now
let hurried = false

const rest = (ms, id) =>
  new Promise((done) => {
    let last = performance.now()
    let over = false
    const beat = () => {
      if (over || id !== run) return
      const now = performance.now()
      if (follow && !away && !paused && now > hold) ms -= Math.min(250, now - last)
      last = now
      ms <= 0 ? end() : setTimeout(beat, Math.min(60, Math.max(8, ms)))
    }
    const end = () => {
      over = true
      skip = null
      done()
    }
    skip = end
    beat()
  })

/** Get the pictures of a chapter a little before it comes. */
const primed = new Set()
const needs = [] // what else a chapter has to load: [its section, how]
function prime(s, soon = false) {
  if (!s || primed.has(s)) return
  primed.add(s)
  for (const i of $$('img', s)) {
    if (soon) i.fetchPriority = 'low'
    i.loading = 'eager'
  }
  for (const v of $$('video[data-poster]', s)) v.style.setProperty('--f', `url(${new URL(v.dataset.poster, document.baseURI)})`)
  for (const v of $$('video[data-poster]', s)) if (calm() || !v.closest('.deck')) v.poster = v.dataset.poster
  for (const m of $$('[data-emoji]', s)) for (const c of m.dataset.emoji.split('|')) fetchFace(c)
  for (const [x, f] of needs) if (x === s) f()
}
/** An emoji stands still until its moving picture is here. */
const moving = new Map()
function fetchFace(c) {
  if (calm() || moving.has(c)) return
  const i = Object.assign(new Image(), { src: `assets/chat/media/emoji/${c}.webp` })
  moving.set(c, false)
  i.decode().then(() => moving.set(c, i), () => moving.delete(c))
}
function show(img, c) {
  img.dataset.c = c
  if (calm() || moving.get(c)) return void (img.src = face(c))
  if (!boot) img.src = `assets/chat/media/emoji/${c}-still.webp`
  const i = Object.assign(new Image(), { src: `assets/chat/media/emoji/${c}.webp` })
  i.decode().then(() => img.dataset.c === c && !calm() && (moving.set(c, i), (img.src = i.src)), () => {})
}
/** The pictures of a message are here, or it has waited long enough. */
const seen = (m, ms = 1800) => {
  const all = [...$$('img:not(.veil)', m), ...$$('video[poster]', m).map((v) => Object.assign(new Image(), { src: v.poster }))]
  return all.length ? Promise.race([Promise.all(all.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, ms))]) : null
}
function pop(el) {
  if (!calm()) el.animate([{ transform: 'scale(0.4) rotate(-30deg)' }, { transform: 'scale(1.2) rotate(6deg)', offset: 0.6 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
}

/** The pictures of a row, loaded and unpacked. It does not wait for them longer than 2.5 seconds. */
const unpack = (deck) => Promise.race([Promise.all($$('.veil', deck).slice(0, 4).map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 2500))])

/** Bring in chapter n, message by message. */
async function play(n) {
  const id = ++run
  hear.hang?.()
  const s = sections[n]
  at = n
  state = 'typing'
  offer(false)
  over(false)
  s.classList.add('here')
  typing.classList.add('in')
  prime(s)
  const load = () => !calm() && $$('.deck', s).forEach((d) => ($('video', d).preload = 'auto'))
  // the next chapter, when this one has what it needs
  const next = () => (load(), setTimeout(() => prime(sections[n + 1], true), 250))
  n ? next() : seen(photo, 6000).then(next)
  for (const v of $$('.skit video', s)) calm() ? (v.poster = 'assets/chat/media/boardroom2-still.webp') : (v.preload = 'auto')
  const brisk = s.id === 'hello' // the first words come soon after the photo
  for (const m of waiting(s)) {
    const words = m.matches('p')
    const size = m.textContent.trim().length
    {
      const notes = (m.dataset.note || '').split('|').filter(Boolean)
      const faces = (m.dataset.emoji || '').split('|')
      $('span', typing).textContent = notes[0] || ''
      if (notes.length) show($('img', typing), faces[0])
      typing.classList.toggle('noted', notes.length > 0)
      if (typing.nextElementSibling !== m) s.insertBefore(typing, m)
      newest = typing
      const less = grow(typing)
      if (follow) {
        light(typing)
        center(typing)
      }
      if (!calm() && !boot) typing.animate([{ opacity: 0, transform: `translateY(${16 + less}px)` }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], { duration: 620, easing: EASE })
      const quick = hurried
      hurried = false
      if (notes.length && !quick) {
        for (let k = 0; k < notes.length && !hurried; k++) {
          const t = $('span', typing)
          t.textContent = notes[k]
          if (k) show($('img', typing), faces[k])
          if (m.matches('.modem')) k ? hear.shake?.() : hear.dial?.()
          if (!boot) pop($('img', typing))
          if (k && !calm()) t.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE })
          await rest(boot ? Math.max(200, 1500 - performance.now()) : +m.dataset.wait || (m.matches('.modem') ? 1250 : 950), id)
          if (id !== run) return
        }
      } else await rest(quick ? 280 : brisk ? 650 : words ? Math.min(850, 380 + size * 7) : 700, id)
      hurried = false
      if (id !== run) return
    }
    boot = false
    const wait = m.matches('.deck') ? unpack(m) : words ? null : seen(m, m === photo ? 6000 : 1800)
    if (wait) {
      await wait
      if (id !== run) return
    }
    typing.remove()
    bring([m])
    newest = m
    grow(m)
    if (follow) {
      light(m)
      center(m)
    }
    open(m)
    if (m.matches('.modem')) (hear.hang?.(), hear.load?.())
    else if (!m.matches('.tweets') || calm()) fwoop?.() // each tweet has its own
    if (m.matches('.woods')) {
      await rest(2300, id)
      if (id !== run) return
      takeover(m)
      await rest(calm() ? 700 : 3500, id)
      if (id !== run) return
      continue
    }
    const last = !waiting(s).length && !m.matches('.poll')
    await rest(last ? (m.matches('.deck, .tweets') ? 2000 : m.matches('.card') ? 1500 : 700) : brisk ? (words ? 1300 : 500) : m.matches('.poll') ? 3500 : m.matches('.deck, .tweets') ? 6000 : m.matches('.emo') ? 900 : m.matches('.skit') && !calm() ? 8900 : m.matches('.modem') ? 3000 : m.matches('.card') ? 4200 : Math.min(2300, 650 + size * 17), id)
    if (id !== run) return
  }
  hurried = false
  state = n === sections.length - 1 ? 'done' : 'asking'
  if (state === 'asking') {
    offer(true)
    grow(null)
    if (follow) center(newest)
    stood = null
  } else over(true)
}

/** At the end of the chat, the button starts it again. */
const redo = $('#again')
const speed = $('#skip')
function over(on) {
  if (on === !redo.hidden) return
  redo.hidden = !on
  speed.hidden = on // nothing is left to skip
  if (on && !calm()) empty()
  send.hidden = on
  if (!on && !calm()) send.animate([{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' })
  if (on && !calm()) redo.animate([{ opacity: 0, transform: 'translateY(26px) scale(0.92)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' })
}
redo.addEventListener('click', () => {
  whoosh?.()
  again()
  main.focus({ preventScroll: true })
})

/** His avatar opens a small menu: skip to the end, or go back to the start. */
const menu = $('#menu')
function list(on) {
  if (on === !menu.hidden) return
  hold = on ? performance.now() + 9000 : 0 // the chat waits meanwhile
  avatar.setAttribute('aria-expanded', on)
  if (on) {
    menu.hidden = false
    if (!calm()) menu.animate([{ opacity: 0, transform: 'translateX(-50%) translateY(-10px) scale(0.6)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 300, easing: 'cubic-bezier(0.3, 1.35, 0.5, 1)' })
    $('button:not([hidden])', menu).focus({ preventScroll: true })
    return
  }
  const had = menu.contains(document.activeElement)
  if (had) avatar.focus({ preventScroll: true })
  if (calm()) return void (menu.hidden = true)
  menu.animate([{ opacity: 1, transform: 'translateX(-50%)' }, { opacity: 0, transform: 'translateX(-50%) scale(0.85)' }], { duration: 120, easing: 'ease-out' }).onfinish = () => (menu.hidden = true)
}
document.addEventListener('pointerdown', (e) => !menu.hidden && !e.target.closest('#menu, .avatar') && list(false))
menu.addEventListener('keydown', (e) => {
  const all = $$('button:not([hidden])', menu)
  const to = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (e.key === 'Escape') list(false)
  else if (to) all[(all.indexOf(document.activeElement) + to + all.length) % all.length].focus()
  else return
  e.preventDefault()
  e.stopPropagation()
})

/** His photo leaves the chat and becomes the avatar at the top: a circle closes on his face, and the face flies up. */
const photo = $('.card.me')
const avatar = $('.avatar')
const FACE = { x: 0.5, y: 0.4, d: 740 / 960 } // the middle of his face in the photo, and the size of the circle, in photo widths
let flight = null
let tempo = null // the chat moves with the words when the photo leaves
const LEAVE = 'cubic-bezier(0.65, 0, 0.2, 1)' // the words wait a moment, so the face is out of the way
function seat(on, still = false) {
  if (on === photo.classList.contains('gone')) return
  flight?.()
  if (!on) {
    brawl?.()
    taken = false
    photo.classList.remove('gone')
    avatar.hidden = true
    menu.hidden = true
    return
  }
  const pic = $('img', photo)
  const a = pic.getBoundingClientRect()
  const from = chat.getBoundingClientRect().top
  const others = $$('#hello > .msg.in:not(.me)')
  const tops = others.map((m) => m.getBoundingClientRect().top)
  const seen = photo.classList.contains('in') && a.width && a.bottom > 0
  const round = parseFloat(getComputedStyle($('.frame', photo)).borderTopLeftRadius) || 0
  photo.classList.add('gone')
  avatar.hidden = false
  if (still || calm() || !seen) return
  // The words under it move up into its place.
  stood = from
  tempo = { duration: 860, delay: 40, easing: LEAVE, fill: 'backwards' }
  setTimeout(() => (tempo = null))
  const moved = chat.getBoundingClientRect().top - from
  others.forEach((m, i) => {
    const y = tops[i] - (m.getBoundingClientRect().top - moved)
    m.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 860, delay: 40, easing: LEAVE, fill: 'backwards' })
  })
  const b = $('.mug', avatar).getBoundingClientRect()
  const [w, t] = [a.width, a.height]
  const [cx, cy, r] = [w * FACE.x, t * FACE.y, (w * FACE.d) / 2]
  const fly = Object.assign(document.createElement('div'), { className: 'fly mask' })
  fly.style.cssText = `left:${a.left}px;top:${a.top}px;width:${w}px;height:${t}px;transform-origin:${cx}px ${cy}px`
  const face = pic.cloneNode()
  face.alt = ''
  face.className = 'shot'
  fly.append(face)
  document.body.append(fly)
  avatar.style.visibility = 'hidden'
  const x = b.left + b.width / 2 - a.left - cx
  const y = b.top + b.height / 2 - a.top - cy
  const T = 960
  const part = (u, from, to) => Math.max(0, Math.min(1, (u - from) / (to - from)))
  const soft = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2)
  const mix = (p, q, u) => p + (q - p) * u
  const steps = 60
  const up = fly.animate(
    Array.from({ length: steps + 1 }, (_, i) => {
      const u = i / steps
      const crop = soft(part(u, 0, 0.46)) // from the whole photo to a square on his face
      const turn = soft(part(u, 0.3, 0.72)) // from soft corners to a circle
      const size = mix(1, b.width / (2 * r), soft(part(u, 0.14, 1))) * (1 + 0.035 * Math.sin(Math.PI * part(u, 0, 0.5)))
      // up and sideways have their own pace, so the way there is a curve
      const at = [x * soft(part(u, 0.2, 1)), y * soft(part(u, 0.12, 0.96))]
      const side = [mix(0, cy - r, crop), mix(0, w - cx - r, crop), mix(0, t - cy - r, crop), mix(0, cx - r, crop)]
      const least = Math.min(w - side[1] - side[3], t - side[0] - side[2])
      const corner = least * mix(round / w, 0.5, turn)
      return { transform: `translate(${at[0].toFixed(2)}px, ${at[1].toFixed(2)}px) scale(${size.toFixed(4)})`, clipPath: `inset(${side.map((k) => k.toFixed(2) + 'px').join(' ')} round ${corner.toFixed(2)}px)` }
    }),
    { duration: T, fill: 'forwards' },
  )
  const end = (flight = () => {
    flight = null
    fly.remove()
    avatar.style.visibility = ''
  })
  up.finished.then(() => {
    if (flight !== end) return
    end()
    avatar.animate([{ transform: 'none' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'scale(0.97)', offset: 0.7 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
  }, () => {})
}
addEventListener('resize', () => (flight?.(), brawl?.()))

/** The Woodie gets his place. Leaves squeeze out around his picture until they cover it, then let go and float down. */
const WOODS = sections.findIndex((s) => s.id === 'woodies')
let taken = false // the Woodie is at the top now
const grand = ['chris-face-large', 'woodie-1243-head'].map(() => new Image()) // for when the circle is large
needs.push([sections[WOODS], () => ['chris-face-large', 'woodie-1243-head'].forEach((n, i) => (grand[i].src = `assets/chat/media/${n}.webp`, i && ($('.bark', avatar).loading = 'eager')))])
const sharp = (i, small) => (grand[i].complete && grand[i].naturalWidth ? grand[i] : small)
let brawl = null
const perch = $('#woodies .lead') // its place in the grid. It is empty once the Woodie is at the top
function takeover() {
  taken = true
  if (calm() || avatar.hidden || flight) return wear(true)
  const [ring, mug, bark] = [$('.ring', avatar), $('.mug', avatar), $('.bark', avatar)]
  const T = 5000
  const [OUT, FULL_UP, SWAP, GO, HOME] = [220, 1240, 1330, 1500, 3000] // leaves start, cover him, he changes, they let go, the circle is small again
  const BIG = 1.9
  const LAID = 56 / 142 // the circle is laid out at 142 wide and only ever made smaller, so the faces stay sharp
  const mix = (x, y, u) => x + (y - x) * u
  const part = (t, x, y) => Math.max(0, Math.min(1, (t - x) / (y - x)))
  const soft = (u) => u * u * (3 - 2 * u)
  const spring = (u) => (u >= 1 ? 1 : 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2) // goes a little too far, then back
  const seed = (i, k) => (((i + 1) * k * 7919) % 997) / 997
  // How large the circle is, and how it is pressed: every leaf that gets out makes it give a little.
  const press = (t) => {
    const on = part(t, OUT, FULL_UP) * (1 - part(t, GO, GO + 260))
    return Math.sin(t / 47) * 0.028 * on
  }
  const size = (t) => {
    if (t < GO - 150) return mix(1, BIG, soft(part(t, 0, 620)))
    if (t < GO + 160) return mix(BIG, BIG * (t < GO ? 0.93 : 1.09), soft(part(t, t < GO ? GO - 150 : GO, t < GO ? GO : GO + 160))) * 1
    return mix(BIG * 1.09, 1, soft(part(t, GO + 960, HOME)))
  }
  avatar.classList.add('brawl')
  // It gets restless in the grid, jumps out of it, and goes up into the leaves.
  const a = perch.getBoundingClientRect()
  const all = []
  const run = (el, frames, o) => (all.push(el.animate(frames, o)), all.at(-1))
  const [OFF, IN] = [640, SWAP] // it leaves its place, it is among the leaves
  let fly = null
  if (a.bottom > 0 && a.top < innerHeight) {
    run(perch, Array.from({ length: 12 }, (_, i) => ({ transform: i % 11 ? `rotate(${(i % 2 ? 1 : -1) * (1 + i * 0.5)}deg) scale(${1 + i * 0.006})` : 'none' })), { duration: OFF - 180, delay: 180 })
    const w = a.width
    const [mx, my, r] = [w * 0.546, w * 0.463, w * 0.52] // the same part of the picture as in the circle
    const c = avatar.getBoundingClientRect()
    const wide = 56 * BIG
    const [x, y] = [c.left + c.width / 2 - a.left - mx, c.top + wide / 2 - a.top - my]
    fly = Object.assign(document.createElement('div'), { className: 'fly' })
    fly.style.cssText = `left:${a.left + mx - r}px;top:${a.top + my - r}px;width:${2 * r}px;height:${2 * r}px`
    const jump = sharp(1, bark).cloneNode()
    jump.alt = ''
    jump.removeAttribute('class')
    fly.append(jump)
    document.body.append(fly)
    const time = { duration: IN - OFF, delay: OFF, fill: 'both' }
    const circle = `inset(0px 0px 0px 0px round ${r}px)`
    const card = `inset(${Math.max(0, r - my)}px ${Math.max(0, mx + r - w)}px ${Math.max(0, my + r - w)}px ${Math.max(0, r - mx)}px round ${getComputedStyle(perch).borderRadius})`
    run(fly, [{ transform: 'none' }, { transform: `translateX(${x}px)` }], { ...time, easing: 'ease-in-out' })
    run(fly, [{ opacity: 0 }, { opacity: 1, offset: 0.0001 }, { opacity: 1, offset: 0.99 }, { opacity: 0 }], time)
    run(jump, [{ clipPath: card }, { clipPath: circle, offset: 0.4 }, { clipPath: circle }], time)
    run(jump, [{ transform: 'none', easing: 'cubic-bezier(0.4, 0, 0.5, 1)' }, { transform: `translateY(${y}px) rotate(-8deg) scale(${(wide * 0.92) / (2 * r)})` }], time)
    run(perch, [{ objectPosition: 'var(--gone)', backgroundColor: 'var(--spot)' }, { objectPosition: 'var(--gone)', backgroundColor: 'var(--spot)' }], { duration: T - OFF, delay: OFF, fill: 'forwards' })
  }
  const steps = Array.from({ length: 95 }, (_, i) => (i / 94) * T)
  const beat = ring.animate(
    steps.map((t) => ({ transform: `scale(${(size(t) * LAID * (1 + press(t))).toFixed(4)}, ${(size(t) * LAID * (1 - press(t))).toFixed(4)})`, offset: t / T })),
    { duration: T, fill: 'both' },
  )

  // The face, on a picture of its own, so that it can be large and sharp
  const dpr = Math.min(2, devicePixelRatio || 1)
  const S = Math.round(142 * dpr)
  const bout = Object.assign(document.createElement('canvas'), { className: 'bout', width: S, height: S })
  const face = bout.getContext('2d')
  face.imageSmoothingQuality = 'high'
  face.beginPath()
  face.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2)
  let who = -1
  const paint = (k) => {
    if (who === k) return
    who = k
    face.globalCompositeOperation = 'source-over'
    face.clearRect(0, 0, S, S)
    face.drawImage(sharp(k, k ? bark : mug), 0, 0, S, S)
    face.globalCompositeOperation = 'destination-in' // only what is in the circle stays, with a smooth edge
    face.fill()
  }
  $('.disc', avatar).append(bout)

  // The leaves. All of them are drawn from the time alone.
  const b = avatar.getBoundingClientRect()
  const [W, H] = [Math.min(innerWidth, 560), Math.min(innerHeight, 620)]
  const [cx, top] = [W / 2, b.top]
  const wood = Object.assign(document.createElement('canvas'), { className: 'leaves', width: W * dpr, height: H * dpr })
  wood.style.cssText = `left:${b.left + b.width / 2 - W / 2}px;top:0;width:${W}px;height:${H}px`
  document.body.append(wood)
  const pen = wood.getContext('2d')
  const blade = new Path2D('M0 0C.1-.3.42-.46.7-.3.86-.2.96-.08 1 0 .96.1.84.24.66.32.4.42.1.28 0 0Z') // from its stem at 0 to its tip at 1
  const veins = new Path2D('M-.12 0C.2-.03.5.04.86 0M.3-.01.44-.17M.32 0 .47.18M.54.01.67-.13M.56.02.68.15')
  const inks = ['#105c40', '#2e8a4f', '#7cab47', '#1d7352', '#aeab26', '#c9524f']
  // each color is drawn once, and then only moved about
  const LEN = 66 // the longest one
  const cut = inks.map((ink) => {
    const c = Object.assign(document.createElement('canvas'), { width: LEN * 1.24 * dpr, height: LEN * dpr })
    const g = c.getContext('2d')
    g.lineJoin = g.lineCap = 'round'
    g.scale(LEN * dpr, LEN * dpr)
    g.translate(0.16, 0.5)
    g.fillStyle = ink
    g.fill(blade)
    g.strokeStyle = 'rgb(21 18 15 / 0.32)'
    g.lineWidth = 0.028
    g.stroke(veins)
    g.strokeStyle = '#15120f'
    g.lineWidth = 0.03
    g.stroke(blade)
    return c
  })
  const N = 44
  const leaves = Array.from({ length: N }, (_, i) => {
    const rim = i % 5 < 2 // these stand out all around. The others go over his face
    const r = rim ? 1 : Math.sqrt(((i * 0.6180339) % 1) * 0.86 + 0.02)
    const turn = i * 2.39996
    return {
      rim, r, turn,
      point: rim ? turn + (seed(i, 3) - 0.5) * 0.7 : turn + 2.2 + seed(i, 5) * 1.6,
      long: rim ? 0.62 + seed(i, 7) * 0.24 : 0.94 + seed(i, 11) * 0.22, // in radii of the circle
      cut: cut[((i * 5) % 11) % 6],
      out: OUT + (FULL_UP - 330 - OUT) * (rim ? seed(i, 13) * 0.8 : 0.16 + 0.84 * seed(i, 17)),
      go: GO + (rim ? 180 + seed(i, 19) * 900 : seed(i, 19) * 420), // his face is free first
      last: 1500 + seed(i, 23) * 850,
      fall: 190 + seed(i, 29) * 330,
      push: rim ? 26 + seed(i, 41) * 34 : 62 + seed(i, 41) * 78,
      sway: (i % 2 ? 1 : -1) * (18 + seed(i, 31) * 30),
      pace: 2.1 + seed(i, 37) * 1.1,
    }
  })
  const draw = (t) => {
    const s = size(t)
    const R = 28 * s
    const cy = top + R
    pen.setTransform(dpr, 0, 0, dpr, 0, 0)
    pen.clearRect(0, 0, W, H)
    // under the leaves it is dark, so nothing of him shows between them
    const dark = part(t, FULL_UP - 220, FULL_UP) * (1 - part(t, GO + 60, GO + 330))
    if (dark) {
      pen.globalAlpha = dark
      pen.fillStyle = '#0b3d2b'
      pen.beginPath()
      pen.arc(cx, cy, R, 0, Math.PI * 2)
      pen.fill()
    }
    for (const k of leaves) {
      const u = part(t, k.out, k.out + 330)
      const f = Math.min(1, (t - k.go) / k.last)
      if (!u || f >= 1) continue
      const long = k.long * 28 * (t < k.go ? s : size(k.go) * mix(1, 0.72, part(f, 0, 0.4)))
      // out through a gap: long and thin at first, then it opens
      const grown = spring(u)
      const open = mix(0.16, 1, spring(part(u, 0.38, 1)))
      const at = k.rim ? mix(0.55, 0.93, grown) : mix(1.02, k.r * 0.86, soft(u))
      const shiver = Math.sin(t / 31 + k.turn * 5) * 0.05 * part(t, FULL_UP - 200, GO) * (f > 0 ? 0 : 1)
      let x = cx + Math.cos(k.turn) * at * R
      let y = cy + Math.sin(k.turn) * at * R
      let angle = k.point + shiver
      let flat = open
      if (!k.rim) (x -= Math.cos(angle) * long * 0.5 * u), (y -= Math.sin(angle) * long * 0.5 * u) // its middle is at its place
      let alpha = 1
      if (f > 0) {
        const sec = (f * k.last) / 1000
        const away = 1 - Math.exp(-sec * 3.4) // a small push, soon used up by the air
        const swing = Math.sin(sec * k.pace * 2)
        x += Math.cos(k.turn) * k.push * away + k.sway * swing * Math.min(1, sec * 1.6)
        y += Math.sin(k.turn) * k.push * 0.4 * away - 8 * away + k.fall * (sec - (1 - Math.exp(-sec * 1.9)) / 1.9) * 0.62 - Math.abs(swing) * 5
        angle += Math.cos(sec * k.pace * 2) * Math.sign(k.sway) * 0.75 * Math.min(1, sec * 1.6) + sec * Math.sign(k.sway) * 0.3
        flat = mix(1, 0.34 + 0.66 * Math.abs(Math.cos(sec * k.pace * 1.3)), Math.min(1, sec * 2)) // it turns in the air
        alpha = 1 - part(f, 0.74, 1)
      }
      pen.save()
      if (k.rim && f <= 0) {
        // the stem is behind the circle
        pen.beginPath()
        pen.rect(0, 0, W, H)
        pen.arc(cx, cy, R * 0.985, 0, Math.PI * 2, true)
        pen.clip()
      }
      pen.globalAlpha = alpha
      pen.translate(x, y)
      pen.rotate(angle)
      pen.scale(long * (0.25 + 0.75 * grown), long * flat)
      pen.drawImage(k.cut, -0.16, -0.5, 1.24, 1)
      pen.restore()
    }
    pen.globalAlpha = 1
  }
  let drawn = -1
  const tick = () => {
    if (!wood.isConnected) return
    const t = beat.currentTime || 0
    if (t !== drawn) (paint(t < SWAP ? 0 : 1), draw(t))
    drawn = t
    requestAnimationFrame(tick)
  }
  tick()
  const say = [[OFF, () => fly && whoosh?.()], [OUT, () => hear.rustle?.((FULL_UP - OUT) / 1000)], [GO - 20, () => hear.drift?.()]].map(([t, f]) => setTimeout(f, t))
  const end = (brawl = () => {
    brawl = null
    say.forEach(clearTimeout)
    perch.classList.add('gone')
    beat.cancel()
    all.forEach((k) => k.cancel())
    fly?.remove()
    bout.remove()
    wood.remove()
    avatar.classList.remove('brawl')
    avatar.classList.toggle('wood', taken) // no second pop
    chapter(current)
  })
  beat.finished.then(() => brawl === end && end(), () => {})
}
/** Whose face is at the top. */
function wear(on) {
  if (!brawl) perch.classList.toggle('gone', taken)
  if (brawl || on === avatar.classList.contains('wood')) return
  avatar.classList.toggle('wood', on)
  if (!calm() && !avatar.hidden && !flight) $('.ring', avatar).animate([{ transform: 'scale(0.72)' }, { transform: 'scale(1.1)', offset: 0.55 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' })
}

/** The next question, in a message box at the end of the chat. It types itself in, then the send button lights up. */
const words = $('span', send)
let keys = 0
let hint = 0
let asks = true // the page opens with a message in the box
function offer(on, line = sections[at].dataset.ask) {
  if (on) {
    words.textContent = line
    words.className = ''
    send.setAttribute('aria-label', 'Send: ' + line)
  }
  if (on === asks) return
  asks = on
  clearTimeout(keys)
  clearTimeout(hint)
  send.classList.remove('point')
  document.body.classList.toggle('asking', on)
  if (!on) {
    send.classList.remove('full')
    words.className = ''
    words.replaceChildren()
    send.setAttribute('aria-label', 'Next message')
    return
  }
  const text = words.textContent
  const done = Object.assign(document.createElement('b'), { textContent: '' })
  const left = Object.assign(document.createElement('i'), { textContent: text }) // it holds the place, so nothing moves
  words.replaceChildren(done, document.createElement('u'), left)
  const put = (n) => {
    done.textContent = text.slice(0, n)
    left.textContent = text.slice(n)
    send.classList.toggle('full', n === text.length)
    if (n === text.length) hint = setTimeout(() => send.classList.add('point'), 240) // rings go out from the button until it is pressed
    if (n < text.length) keys = setTimeout(put, text[n] === ' ' ? 62 : 24 + ((n * 37) % 23), n + 1)
  }
  if (calm()) return put(text.length)
  put(0)
  clearTimeout(keys)
  keys = setTimeout(put, 200, 1)
}
/** At the end of the chat the empty box goes away. */
function empty() {
  const box = send.cloneNode(true)
  box.removeAttribute('id')
  box.className = 'box'
  box.inert = true
  $('span', box).textContent = ''
  $('.waves', box).remove()
  main.before(box)
  box.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px)' }], { duration: 260, delay: 120, easing: 'ease-in-out', fill: 'both' }).finished.then(() => box.remove(), () => box.remove())
}
/** As in iMessage: the box itself becomes the bubble. It lifts off, and it draws in around the words on the way up. */
function flow(p, text, field, size, time) {
  const seat = p.getBoundingClientRect().top - chat.getBoundingClientRect().top // the chat moves under it meanwhile
  const above = p.previousElementSibling
  const pad = parseFloat(getComputedStyle(p).paddingLeft)
  const mix = (a, b, t) => a + (b - a) * t
  const out = (t, k) => 1 - (1 - Math.min(1, Math.max(0, t))) ** k
  const from = performance.now()
  const wide = p.offsetWidth
  const tall = p.offsetHeight
  p.classList.add('flow')
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - from) / time))
    if (t === 1 || !p.isConnected) {
      p.classList.remove('flow')
      p.removeAttribute('style')
      hug(p)
      return
    }
    const home = main.getBoundingClientRect()
    const left = home.left + p.offsetLeft
    const top = chat.getBoundingClientRect().top + seat
    const up = 1 - (1 - t) ** 3 * (1 - 0.9 * t) // it leaves at once
    const over = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.45) / 0.55))) * 5 * (1 - t) // a very small spring
    const in_ = out((t - 0.06) / 0.94, 3.4)
    const s = mix(size, 1, in_)
    const x = mix(text.left, left + pad, in_) - pad * s // where the words are
    const y = Math.max(mix(field.top + field.height / 2, top + tall / 2, up) - over, above ? above.getBoundingClientRect().bottom + 6 + tall / 2 : 0) // never over his last message
    const a = mix(field.left, left, in_)
    const b = mix(field.right, left + wide, in_)
    const high = mix(field.height, tall, in_)
    p.style.transform = `translate(${x - left}px, ${y - top - tall / 2}px) scale(${s})`
    p.style.setProperty('--l', `${(a - x) / s}px`)
    p.style.setProperty('--r', `${(x + wide * s - b) / s}px`)
    p.style.setProperty('--v', `${(tall * s - high) / 2 / s}px`)
    requestAnimationFrame(step)
  }
  step(from)
}
/** The chat begins with a message to him. It is in the box, and it goes by itself if nobody sends it. */
const HELLO = words.textContent.trim()
let greeting = false
let soon = 0
function greet(first = false) {
  const id = ++run
  at = 0
  const s = sections[0]
  s.classList.add('here')
  prime(s)
  typing.remove()
  typing.classList.add('in')
  boot = false
  if (!first || calm()) offer(false)
  else document.body.classList.add('asking')
  over(false)
  wear(false)
  if (calm()) return (met(), play(0))
  state = 'asking'
  greeting = true
  newest = null
  const go = (wait) => (soon = setTimeout(() => id === run && greeting && ask(), wait))
  if (!first) return (offer(true, HELLO), go(380 + HELLO.length * 42 + 800))
  const b = $('b', words)
  Promise.allSettled(b.getAnimations().map((k) => k.finished)).then(() => {
    b.classList.add('typed')
    main.after(bar) // the button comes after the chat
    if (id !== run || !greeting) return
    send.classList.add('full')
    hint = setTimeout(() => greeting && send.classList.add('point'), 240)
    go(700)
  })
}
/** The first message is there already, when the reader starts further on. */
function met() {
  greeting = false
  clearTimeout(soon)
  if ($('.you.first')) return
  const p = Object.assign(document.createElement('p'), { className: 'msg you first in', textContent: HELLO })
  sections[0].prepend(p)
  hug(p)
}
let low = 0
/** The reader sends it: it flies up from the button into the chat. */
function ask() {
  if (state !== 'asking') return
  const hello = greeting
  greeting = false
  clearTimeout(soon)
  shut?.(false)
  state = 'typing'
  const s = sections[at]
  const b = words.getBoundingClientRect()
  const field = send.getBoundingClientRect()
  if (!at && !hello) seat(true)
  const p = Object.assign(document.createElement('p'), { className: hello ? 'msg you first in' : 'msg you in', textContent: hello ? HELLO : s.dataset.ask })
  hello ? s.prepend(p) : s.append(p)
  hug(p)
  const size = parseFloat(getComputedStyle(words).fontSize) / parseFloat(getComputedStyle(p).fontSize)
  offer(false)
  newest = p
  follow = true
  light(p)
  center(p)
  whoosh?.()
  if (!calm()) {
    const time = hello ? 820 : at ? 560 : 960
    flow(p, b, field, size, time)
    bar.classList.add('under') // the message leaves over the box
    clearTimeout(low)
    low = setTimeout(() => bar.classList.remove('under'), time)
  }
  main.focus({ preventScroll: true })
  // Delivered, then Read. Now and then he reacts to the question.
  const note = Object.assign(document.createElement('span'), { className: 'sent', textContent: 'Delivered' })
  $$('.sent').forEach((x) => x.remove())
  p.append(note)
  const id = ++run
  rest(hello ? 640 : at ? 420 : 750, id).then(async () => {
    if (id !== run) return
    note.textContent = 'Read'
    const back = hello ? undefined : [, 1, , 1, 2, , , 3, , 0][at]
    if (back !== undefined) react(p, back)
    await rest(back === undefined ? 280 : 480, id)
    if (id === run) play(hello ? 0 : at + 1)
  })
}
let whoosh = null
let fwoop = null
let flick = null
let pling = null
let vote = null
send.addEventListener('click', () => (state === 'asking' ? ask() : hurry()))

/** Go to a chapter. All that comes before it is there to scroll back to. */
function jump(to, first = false) {
  const n = sections.findIndex((x) => x.id === to)
  if (n < 0) return
  if (!first && n <= at) {
    follow = false
    const m = $('.msg.in:not(.gone)', sections[n])
    const keep = aim
    light(m)
    center(m, false, true)
    aim = keep
    return
  }
  shut?.(false)
  run++
  race = null
  typing.remove()
  met()
  if (n) seat(true, first)
  if (n > WOODS) taken = true
  boot = false
  for (let i = 0; i < n; i++) {
    prime(sections[i], true)
    sections[i].classList.add('here')
    bring(waiting(sections[i]))
  }
  follow = true
  newest = sections[n - 1] && $$('.msg', sections[n - 1]).at(-1)
  grow(newest)
  center(newest, true)
  play(n)
}

/** From the first message again. */
function again() {
  run++
  race = null
  glide?.cancel()
  seat(false)
  $$('.you').forEach((m) => m.remove())
  $$('.in, .here').forEach((m) => m.classList.remove('in', 'here'))
  main.scrollTop = 0
  follow = true
  greet()
}
/** The next message, now. When the chat waits for the question, the button shows itself. */
function hurry() {
  if (!follow) return
  if (state === 'asking') return void (calm() || send.animate([{ transform: 'none' }, { transform: 'translateY(-9px)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }))
  hurried = true
  hold = 0
  skip?.()
}
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('button, a, video, .deck, #picker')) return
  if (e.key === ' ') state === 'asking' ? ask() : hurry()
  else if (e.key === 'Enter' && state === 'asking') ask() // as in any message box
  else if (e.key.toLowerCase() === 'p') pause(!paused)
  else return
  e.preventDefault()
})

// ---- Skip to end ----------------------------------------------------------------
// All that is left of the chat, his questions too, races past in a few seconds. It stops at the end. A reader who takes
// hold of the page on the way stops it there.
let race = null
function fast() {
  if (state === 'done' || race) return
  const id = ++run
  brawl?.()
  hear.hang?.()
  shut?.(false)
  offer(false)
  typing.remove()
  met()
  seat(true, !photo.classList.contains('in'))
  glide?.cancel()
  state = 'typing'
  hurried = false
  hold = 0
  taken = true
  boot = false
  prime(sections.at(-1))
  const fresh = []
  for (let n = at; n < sections.length; n++) {
    const s = sections[n]
    prime(s, true)
    s.classList.add('here')
    const left = waiting(s)
    left.forEach((m) => m.classList.add('in'))
    fresh.push(...left)
    if (n < sections.length - 1 && !$('.you:not(.first)', s)) {
      const p = Object.assign(document.createElement('p'), { className: 'msg you in', textContent: s.dataset.ask })
      s.append(p)
      fresh.push(p)
    }
  }
  // the lines of the first ones now, of the others a few in each frame, before they are on the screen
  const lines = fresh.filter((m) => m.matches('p'))
  hug(...lines.splice(0, 5))
  at = sections.length - 1
  newest = $$('.msg', sections[at]).at(-1)
  grow(newest)
  stood = null
  const end = (landed = true) => {
    race = null
    hug(...lines.splice(0))
    state = 'done'
    avatar.classList.remove('racing')
    aim = Math.max(0, main.scrollHeight - main.clientHeight)
    follow = landed
    if (landed) {
      center(newest, true)
      light(newest)
    }
    over(true)
  }
  if (calm()) return end()
  avatar.classList.add('racing')
  follow = false
  aim = Infinity
  const card = fresh.includes(newest) ? newest : null
  const from = main.scrollTop
  const far = () => main.scrollHeight - main.clientHeight - from
  const T = Math.max(900, Math.min(3600, far() / 3.4))
  hear.gust?.(T / 1000)
  // off quickly, and a long way to slow down
  const pace = (u) => (u < 0.3 ? 3.0615 * u * u : 1 - (1 - 0.27555) * ((1 - u) / 0.7) ** 1.775)
  let next = 0
  let t0 = 0
  const go = (now) => {
    if (id !== run || !race) return
    t0 ||= now
    const u = Math.min(1, (now - t0) / T)
    if (lines.length) hug(...lines.splice(0, 3))
    main.scrollTop = from + far() * pace(u)
    // each message jumps up a little as it comes in
    const low = main.getBoundingClientRect().bottom - 20
    while (next < fresh.length && spot(fresh[next]).top < low) {
      const m = fresh[next++]
      if (m === card) open(m)
      else m.animate([{ transform: 'translateY(46px) scale(0.9)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)' })
    }
    if (u < 1) return requestAnimationFrame(go)
    fwoop?.()
    end()
  }
  race = end
  requestAnimationFrame(go)
}
avatar.addEventListener('click', () => (race ? race(false) : list(menu.hidden)))
speed.addEventListener('click', () => {
  list(false)
  main.focus({ preventScroll: true })
  fast()
})
$('#back').addEventListener('click', () => {
  list(false)
  main.focus({ preventScroll: true })
  whoosh?.()
  again()
})
for (const k of ['wheel', 'touchstart']) main.addEventListener(k, () => race?.(false), { passive: true })
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  if (state === 'done' && follow) again()
  else jump(a.hash.slice(1))
})

// ---- Looking back ----------------------------------------------------------------
// When the reader scrolls back, the chat stops for them, and the message nearest to the
// middle has the focus.
function scrolled() {
  due = 0
  if (main.scrollTop < Math.min(aim, main.scrollHeight - main.clientHeight) - 70) follow = false
  else if (main.scrollTop > aim - 30) follow = true
  if (follow) return light(newest)
  const mid = line()
  let best = null
  let gap = Infinity
  for (const m of $$('.here > .msg.in:not(.you):not(.gone):not(#typing)')) {
    const r = spot(m)
    const g = Math.max(0, r.top - mid, mid - r.bottom)
    if (g < gap) (gap = g), (best = m)
    if (r.top > mid * 2) break
  }
  light(best)
}
let due = 0
main.addEventListener('scroll', () => (due ||= requestAnimationFrame(scrolled)), { passive: true })
let wide = innerWidth
addEventListener('resize', () => {
  if (innerWidth !== wide) {
    hug(...$$('p.msg'))
  }
  wide = innerWidth
  measure()
  if (follow) center(newest, true)
})
document.addEventListener('visibilitychange', () => {
  away = document.hidden
})

// ---- Reactions -------------------------------------------------------------------
// Double tap a message, or press and hold it, and pick one. A second pick takes it off.
const KINDS = [
  ['heart', 'Love', '2764_fe0f'],
  ['thumb', 'Like', '1f44d'],
  ['ha', 'Laugh', '1f602'],
  ['bang', 'Emphasize', '203c_fe0f'],
  ['what', 'Question', '2753'],
].map(([k, name, c]) => [k, name, `<img src="${face(c)}" width="104" height="104" alt="" draggable="false">`])
function react(m, k) {
  const had = $('.react', m)
  had?.remove()
  if (had?.dataset.k === KINDS[k][0]) return
  const b = Object.assign(document.createElement('span'), { className: 'react', innerHTML: KINDS[k][2] })
  b.dataset.k = KINDS[k][0]
  b.setAttribute('aria-label', KINDS[k][1])
  m.append(b)
  pling?.(k)
  if (calm()) return
  b.animate([{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1.35) rotate(8deg)', offset: 0.6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
  // a few small ones fly up from it
  for (let i = 0; i < 4; i++) {
    const p = Object.assign(document.createElement('span'), { className: 'puff', innerHTML: KINDS[k][2] })
    Object.assign(p.style, { left: `${b.offsetLeft + 8}px`, top: `${b.offsetTop + 6}px`, width: '20px' })
    m.append(p)
    const x = (i - 1.5) * 20
    p.animate([{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: `translate(${x}px, ${-46 - (i % 2) * 16}px) rotate(${x}deg)` }], { duration: 760, delay: 60 + i * 50, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)', fill: 'backwards' }).onfinish = () => p.remove()
  }
}
const picker = Object.assign(document.createElement('div'), { id: 'picker', hidden: true, innerHTML: KINDS.map(([, name, icon]) => `<button type="button" aria-label="${name}">${icon.replace('<img', '<img loading="lazy"')}</button>`).join('') })
picker.setAttribute('role', 'menu')
let picked = null
function pick(m) {
  picked = m
  getSelection()?.removeAllRanges()
  hold = performance.now() + 6000
  chat.append(picker)
  picker.hidden = false
  const on = $('.react', m)?.dataset.k
  $$('button', picker).forEach((b, i) => b.setAttribute('aria-pressed', KINDS[i][0] === on))
  const x = Math.max(8, Math.min(innerWidth - picker.offsetWidth - 8, m.offsetLeft + (m.matches('.you') ? m.offsetWidth - picker.offsetWidth : 0)))
  Object.assign(picker.style, { left: `${x}px`, top: `${spot(m).top < 130 ? m.offsetTop + m.offsetHeight - 4 : m.offsetTop - picker.offsetHeight - 6}px` })
  if (!calm()) {
    picker.animate([{ opacity: 0, transform: 'translateY(10px) scale(0.7)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' })
    $$('button', picker).forEach((b, i) => b.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 240, delay: 40 + i * 30, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)', fill: 'backwards' }))
  }
}
const unpick = () => ((picker.hidden = true), (picked = null), (hold = 0))
picker.addEventListener('click', (e) => {
  const i = $$('button', picker).indexOf(e.target.closest('button'))
  if (i < 0) return
  const m = picked
  unpick()
  react(m, i)
})
const able = (e) => !e.target.closest('a, button, .deck, .film.open, #picker') && e.target.closest('.msg:not(#typing)')
let press = 0
let lastTap = { m: null, t: 0 }
main.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#picker')) picker.hidden || unpick()
  const m = able(e)
  clearTimeout(press)
  if (m) press = setTimeout(() => pick(m), 480)
})
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) main.addEventListener(k, () => clearTimeout(press))
main.addEventListener('scroll', () => clearTimeout(press), { passive: true })
main.addEventListener('click', (e) => {
  const m = able(e)
  if (!m) return
  const now = performance.now()
  if (lastTap.m === m && now - lastTap.t < 380) pick(m)
  lastTap = { m, t: now }
})
main.addEventListener('contextmenu', (e) => able(e) && matchMedia('(hover: none)').matches && e.preventDefault())
addEventListener('keydown', (e) => e.key === 'Escape' && !picker.hidden && unpick())

// ---- Hide or Run -------------------------------------------------------------------
// A question like the ones in Story Sync: pick, see how the audience voted, and see what happens.
// The votes are samples: the card shows how the feature worked.
const TOTAL = [7412, 4741]
const hear = {}
$$('.poll').forEach((q) => {
  const all = $$('button', q)
  let scene = null
  // The chat goes on when the reader has seen how it ends, not when its own clock runs out.
  let onward = 0
  const ended = (mode) => {
    setTimeout(face, calm() ? 0 : 1300)
    clearTimeout(onward)
    onward = setTimeout(() => newest === q && state === 'typing' && ((hold = 0), skip?.()), mode === 'hide' ? 1400 : 900)
  }
  const face = () => $('.react', q) || react(q, all[1].getAttribute('aria-pressed') === 'true' ? 1 : 3)
  let doors = null
  const open = () => (doors ||= q.scene = import('./door.js?v=8').then(
    ({ door }) => (place.remove(), (scene = door(q, { calm, say: hear, done: ended }))),
    () => (place.remove(), q.classList.remove('live')),
  ))
  // it has its full height before the picture is here, so nothing moves when it comes
  const place = Object.assign(document.createElement('div'), { className: 'door' })
  q.prepend(place)
  q.classList.add('live')
  needs.push([q.closest('section'), open])
  all.forEach((b, i) =>
    b.addEventListener('click', () => {
      const first = !$('small', b)
      all.forEach((x) => x.setAttribute('aria-pressed', x === b))
      const votes = TOTAL.map((n, k) => n + (k === i))
      const sum = votes[0] + votes[1]
      all.forEach((x, k) => {
        const part = Math.round((votes[k] / sum) * 100)
        if (first) x.append(document.createElement('small'), document.createElement('b'))
        x.offsetWidth
        x.style.setProperty('--part', `${(votes[k] / sum) * 100}%`)
        const write = (u) => {
          $('small', x).textContent = `${Math.round(votes[k] * u).toLocaleString('en-US')} people`
          $('b', x).textContent = `${Math.round(part * u)}%`
        }
        if (!first || calm()) return write(1)
        const t0 = performance.now()
        const count = (now) => {
          const u = Math.max(0, Math.min(1, (now - t0) / 1000))
          write(1 - (1 - u) ** 3)
          if (u < 1) requestAnimationFrame(count)
        }
        write(0)
        requestAnimationFrame(count)
      })
      vote?.()
      clearTimeout(onward)
      hold = performance.now() + 7000 // it ends sooner, when the scene does
      $('.react', q)?.remove()
      open().then(() => (scene ? scene.pick(i) : face()))
    }),
  )
})

let current = null
/** The chapter of the message in focus. */
function chapter(s) {
  // Up to the Woodies it is him. After them it is the Woodie, and it stays.
  const n = sections.indexOf(s)
  wear(n > WOODS || (n === WOODS && taken))
  if (s !== current) {
    current = s
  }
}

// ---- Films ---------------------------------------------------------------------
const films = $$('video')
const loose = $$('.card video')
const inView = new Set()
const barred = new Set() // the browser did not let these start by themselves. They start at the next touch
const film = (v) => {
  if (calm() || !inView.has(v)) return v.pause()
  v.play().catch((e) => {
    if (e.name === 'AbortError') return // it was stopped before it had started
    v.dispatchEvent(new Event('barred'))
    barred.add(v)
  })
}
const letgo = () => {
  const all = [...barred]
  barred.clear()
  all.forEach((v) => inView.has(v) && film(v))
}
;['touchend', 'click', 'keydown'].forEach((k) => addEventListener(k, letgo, { passive: true }))
if (still) films.forEach((v) => !v.closest('[data-every]') && (v.controls = true)) // the posters never have them
if ('IntersectionObserver' in window) {
  const watch = new IntersectionObserver(
    (list) =>
      list.forEach((e) => {
        e.isIntersecting ? inView.add(e.target) : inView.delete(e.target)
        film(e.target)
      }),
    { threshold: 0.15 },
  )
  loose.forEach((v) => watch.observe(v))
}

// ---- The film --------------------------------------------------------------------
// A picture with a play button. The film takes its place at the full width of the chat, with
// its sound. It closes with its button, with Escape, at its end, when the reader goes on, and
// when it is no longer on the screen. Then the picture is back.
let shut = null
for (const card of $$('.film')) {
  const still = $('video', card)
  const start = $('.go', card)
  /** Change the size of the card, and let it grow or shrink into its new place. */
  const change = (f, at = true) => {
    const a = card.offsetWidth
    f()
    if (!calm()) card.animate([{ transform: `scale(${a / card.offsetWidth})` }, { transform: 'none' }], { duration: 480, easing: EASE })
    if (at && follow && newest === card) center(card)
  }
  start.addEventListener('click', () => {
    shut?.()
    const v = Object.assign(document.createElement('video'), { src: card.dataset.film, poster: still.dataset.poster, controls: true, playsInline: true, autoplay: true, className: 'full' })
    v.setAttribute('aria-label', card.dataset.name)
    const x = Object.assign(document.createElement('button'), { type: 'button', className: 'x', innerHTML: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg>' })
    x.setAttribute('aria-label', 'Close the film')
    const gone = 'IntersectionObserver' in window && new IntersectionObserver(([e]) => !e.isIntersecting && !document.fullscreenElement && shut?.(), { threshold: 0 })
    change(() => {
      card.classList.add('open')
      card.append(v, x)
    })
    v.play().catch(() => {})
    hold = performance.now() + 1500
    setTimeout(() => shut && gone && gone.observe(card), 1200)
    const key = (e) => e.key === 'Escape' && shut?.()
    addEventListener('keydown', key)
    shut = (at) => {
      shut = null
      removeEventListener('keydown', key)
      if (gone) gone.disconnect()
      v.pause()
      const had = card.contains(document.activeElement)
      change(() => {
        card.classList.remove('open')
        v.remove()
        x.remove()
      }, at !== false)
      if (had) start.focus({ preventScroll: true })
    }
    v.addEventListener('ended', () => shut?.())
    x.addEventListener('click', () => shut?.())
    x.focus({ preventScroll: true })
  })
}

// ---- The rows ------------------------------------------------------------------
// Six cards in a row that runs off to the right. The one in focus is large and plays. The
// others wait: small, and still. The row scrolls by itself, so a swipe, a trackpad and the
// arrow keys all work, and each card takes its size from how close it is to the front.
const SMALL = 0.56
const GAP = 12
function row(deck) {
  const cards = $$('.sheet', deck)
  const pile = $('.pile', deck)
  const stage = Object.assign(document.createElement('div'), { className: 'stage' })
  stage.append(...cards)
  pile.append(stage, ...cards.map(() => document.createElement('i')))
  const stops = $$(':scope > i', pile)
  const last = cards.length - 1
  let top = -1
  let W = 0
  let step = 1
  let left = 0
  let touched = false // the reader has moved it, so it no longer goes on by itself
  let near = false
  const reel = (k) => $('video', cards[k])
  const every = deck.matches('[data-every]') // its films go around, and each goes on from where it stopped
  const veils = cards.map((c, i) => {
    const v = Object.assign(new Image(), { className: 'veil', alt: '', decoding: 'async', loading: 'lazy', draggable: false })
    v.src = reel(i).dataset.poster
    reel(i).after(v)
    return v
  })
  /** The film in front has a picture to show: let it be seen. */
  function lift(k) {
    const off = () => !moving && (every || k === top) && veils[k].classList.add('off')
    const v = reel(k)
    v.requestVideoFrameCallback ? v.requestVideoFrameCallback(off) : v.addEventListener('timeupdate', off, { once: true })
  }

  /** Sizes and places, from how far the row has scrolled. */
  function lay() {
    if (!W) return
    const at = Math.max(0, Math.min(last, pile.scrollLeft / step))
    const size = cards.map((_, i) => W * (SMALL + (1 - SMALL) * Math.max(0, 1 - Math.abs(i - at))))
    const k = Math.min(last - 1, Math.floor(at))
    let x = left - k * (W * SMALL + GAP) - (at - k) * (size[k] + GAP)
    cards.forEach((c, i) => {
      const s = size[i] / W
      c.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${s.toFixed(4)})`
      c.style.setProperty('--on', Math.max(0, (s - 0.86) / 0.14).toFixed(3))
      x += size[i] + GAP
    })
    front(Math.round(at))
    clearTimeout(calmed)
    calmed = setTimeout(begin, 110)
  }
  /** When the row stands still, the card in focus plays from its start. */
  let calmed = 0
  let played = -1
  function begin() {
    if (played === top) return
    const wait = (deck.settle || 0) - performance.now()
    if (wait > 0) return void (calmed = setTimeout(begin, wait))
    played = top
    const v = reel(top)
    if (every) return (wind(), run_it())
    if (v.readyState || v.dataset.from) v.currentTime = +v.dataset.from || 0
    if (top < last) reel(top + 1).preload = 'auto'
    lift(top)
    run_it()
  }
  /** Card k is in focus. It plays, and the one that was in focus stops where it is. */
  function front(k) {
    if (k === top) return
    const was = top
    top = k
    cards.forEach((c, i) => c.classList.toggle('top', i === k))
    if (every) return void (was >= 0 && (run_it(), touched ? flick?.() : wind()))
    if (was >= 0) {
      if (played === was) played = -1
      inView.delete(reel(was))
      reel(was).pause()
      veils[was].classList.remove('off')
      if (touched) flick?.()
    }
  }
  // Where films may not start by themselves, each poster is a moving picture instead.
  let moving = false
  if (every)
    cards.forEach((_, i) =>
      reel(i).addEventListener('barred', () => {
        if (moving) return
        moving = true
        cards.forEach((_, k) => (reel(k).pause(), veils[k].classList.remove('off')))
        run_it()
      }),
    )
  /** The next poster comes to the front when this one has gone around once. */
  let turn = 0
  function wind() {
    clearTimeout(turn)
    if (!touched && top < last && !calm()) turn = setTimeout(() => (touched ? 0 : near && !document.hidden ? go(top + 1) : wind()), 8400)
  }
  function run_it() {
    if (every) {
      if (moving)
        return cards.forEach((_, i) => {
          const { loop, poster } = reel(i).dataset
          const pic = i === top && near ? loop : poster
          if (!veils[i].src.endsWith(pic)) veils[i].src = pic
        })
      cards.forEach((_, i) => {
        const v = reel(i)
        const on = near && i === top
        if (on === inView.has(v) && on === !v.paused) return
        on ? inView.add(v) : inView.delete(v)
        if (on && !veils[i].classList.contains('off')) lift(i)
        film(v)
      })
      // the next one is ready before it comes to the front
      if (near && top < last && !calm()) reel(top + 1).preload = 'auto'
      return
    }
    const v = reel(top)
    if (!v) return
    if (v.ended) v.currentTime = 0
    near ? inView.add(v) : inView.delete(v)
    film(v)
  }
  const go = (k) => pile.scrollTo({ left: Math.max(0, Math.min(last, k)) * step, behavior: calm() ? 'instant' : 'smooth' })
  function measure() {
    const w = cards[0].offsetWidth
    if (!w || (w === W && left === parseFloat(getComputedStyle(chat).paddingLeft))) return
    const k = Math.max(0, top)
    W = w
    left = parseFloat(getComputedStyle(chat).paddingLeft)
    step = Math.round((W + W * SMALL) / 2 + GAP)
    stops.forEach((s, i) => (s.style.left = `${i * step}px`))
    stops[last].style.width = `${pile.clientWidth}px`
    pile.scrollLeft = k * step
    lay()
  }
  new ResizeObserver(measure).observe(deck)
  pile.addEventListener('scroll', lay, { passive: true })

  cards.forEach((c, i) => {
    reel(i).addEventListener('ended', () => {
      if (i !== top) return
      if (touched || i === last) return run_it()
      setTimeout(() => !touched && i === top && go(i + 1), 350)
    })
    c.addEventListener('click', (e) => {
      const link = e.target.closest('a')
      if (link && drag?.moved) e.preventDefault()
      if (link || drag?.moved) return
      busy()
      if (i !== top) return go(i)
      // the one in focus: from the start
      reel(i).currentTime = 0
      run_it()
      if (!calm()) c.animate([{ scale: 1 }, { scale: 0.975 }, { scale: 1 }], { duration: 260, easing: 'ease-out' })
    })
  })
  const busy = () => {
    touched = true
    hold = performance.now() + 2500
  }
  // no moving on while the reader goes for a link
  $$('a', deck).forEach((a) => ['pointerenter', 'focus', 'click'].forEach((k) => a.addEventListener(k, busy)))
  pile.addEventListener('touchstart', busy, { passive: true })
  pile.addEventListener('wheel', (e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && busy(), { passive: true })
  // a mouse can pull the row too
  let drag = null
  pile.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button) return
    drag = { x: e.clientX, from: pile.scrollLeft, v: 0, last: e.clientX, moved: false, on: true }
  })
  addEventListener('pointermove', (e) => {
    if (!drag?.on) return
    const d = e.clientX - drag.x
    if (!drag.moved && Math.abs(d) < 5) return
    if (!drag.moved) {
      busy()
      drag.moved = true
      pile.classList.add('held')
    }
    drag.v = drag.v * 0.6 + (e.clientX - drag.last) * 0.4
    drag.last = e.clientX
    pile.scrollLeft = drag.from - d
  })
  const drop = () => {
    if (!drag?.on) return
    drag.on = false
    if (!drag.moved) return
    const from = Math.round(drag.from / step)
    let to = Math.round((pile.scrollLeft - drag.v * 9) / step)
    if (to === from && Math.abs(pile.scrollLeft - drag.from) > step * 0.18) to += Math.sign(pile.scrollLeft - drag.from)
    go(to)
    setTimeout(() => pile.classList.remove('held'), 520)
  }
  addEventListener('pointerup', drop)
  addEventListener('pointercancel', drop)
  deck.tabIndex = 0
  deck.setAttribute('role', 'group')
  deck.setAttribute('aria-label', `${deck.dataset.label}. Left and right arrow keys move between them.`)
  deck.addEventListener('keydown', (e) => {
    const to = { ArrowRight: top + 1, ArrowLeft: top - 1, Home: 0, End: last }[e.key]
    const link = e.target.closest('a')
    if (to === undefined && (link || (e.key !== ' ' && e.key !== 'Enter'))) return
    if (link) deck.focus({ preventScroll: true }) // its link goes away with the card
    e.preventDefault()
    e.stopPropagation()
    busy()
    if (to !== undefined) return go(to)
    reel(top).currentTime = 0
    run_it()
  })
  if ('IntersectionObserver' in window)
    new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting
        if (played >= 0) run_it()
      },
      { threshold: 0.35 },
    ).observe(deck)
}
$$('.deck').forEach(row)

function pause(v) {
  paused = v
  root.classList.toggle('calm', calm())
  films.forEach(film)
}

// ---- Start -----------------------------------------------------------------------
root.classList.toggle('calm', still)
root.classList.add('live')
window.chatOn = true
window.chat = { get state() { return state }, get follow() { return follow }, hurry, ask, pause }
history.scrollRestoration = 'manual'
await Promise.race([document.fonts?.load('500 26px "Instrument Sans"'), new Promise((r) => setTimeout(r, 900))])
sections[0].classList.add('here')
measure()
if (sections.some((x) => '#' + x.id === location.hash) && location.hash !== '#hello') jump(location.hash.slice(1), true)
else greet(true)
document.body.classList.add('ready')
const later = window.requestIdleCallback || ((f) => setTimeout(f, 600))
seen(photo, 6000).then(() => later(() => import('./sounds.js?v=8').then((s) => (Object.assign(hear, { knock: s.knock, rip: s.rip, groan: s.groan, step: s.step, stamp: s.stamp, dial: s.dial, shake: s.shake, load: s.load, hang: s.hang, gust: s.gust, latch: s.latch, slam: s.slam, mumble: s.mumble, rustle: s.rustle, drift: s.drift }), (fwoop = s.came), (whoosh = s.sent), (flick = s.turned), (pling = s.reacted), (vote = s.voted)), () => {}), { timeout: 2500 }))
setTimeout(() => later(() => $$('img', picker).forEach((i) => ((i.fetchPriority = 'low'), (i.loading = 'eager')))), 6000)
