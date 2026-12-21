const $ = (selector) => document.querySelector(selector)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const idle = (task, timeout = 2000) =>
  'requestIdleCallback' in window ? requestIdleCallback(task, { timeout }) : setTimeout(task, 300)
const terminal = $('#terminal')
const machine = $('#machine')
const resetButton = $('.reset')
const theme = $('meta[name="theme-color"]')
const paperColor = theme.content
const soundButton = $('#sound')
function updateSound() {
  const playing = window.machineSound?.playing
  soundButton.hidden = !window.machineSound?.available
  soundButton.toggleAttribute('data-playing', playing)
  soundButton.title = playing ? 'Pause audio' : 'Play audio'
  soundButton.setAttribute('aria-label', soundButton.title)
}
window.addEventListener('machine-sound-change', updateSound)
soundButton.onclick = () => window.machineSound?.toggle()
updateSound()
const story = $('#story')
const timeline = $('#timeline')
const moments = Array.from(timeline.children)
const memories = Array.from(document.querySelectorAll('#story > button'))
const today = moments.length - 1
const chapterPairs = document.querySelectorAll('.work-pair[data-chapter]')
moments.forEach((button, i) => button.style.setProperty('--i', i))
const playhead = document.createElement('i')
playhead.className = 'playhead'
playhead.setAttribute('aria-hidden', 'true')
timeline.append(playhead)
let introTimer
let shown = today
// The words for a chapter leave in the direction of travel as the next
// chapter's words come in behind them.
story.addEventListener('animationend', (event) => {
  const copy = event.target
  if (copy.parentElement !== story || !copy.classList.contains('leaving')) return
  copy.classList.remove('leaving')
  copy.removeAttribute('aria-hidden')
  copy.hidden = true
})
function moving() {
  return !reduced.matches && !terminal.hidden && !terminal.classList.contains('loading')
}
let glide
// Send the playhead along the rail. Going forward from Now wraps round to At 19,
// so it runs off the end of the rail and comes back in from the start.
function travel(from, to, direction) {
  glide?.cancel()
  if (from === to || !moving()) return timeline.style.removeProperty('--arrive')
  const center = (i) => moments[i].offsetLeft + moments[i].offsetWidth / 2
  const a = center(from),
    b = center(to)
  const wraps = Math.sign(b - a) !== direction
  const steps = wraps ? moments.length - Math.abs(to - from) : Math.abs(to - from)
  const duration = Math.min(760, 300 + 90 * steps)
  const at = (x, opacity, stretch = 1, offset) => ({
    transform: 'translateX(' + x + 'px) scaleX(' + stretch + ')',
    opacity,
    ...(offset === undefined ? {} : { offset }),
  })
  const out = direction > 0 ? timeline.clientWidth : 0
  const frames = wraps
    ? [
        at(a, 0),
        at(a, 1, 1.6, 0.08),
        at(out, 0, 2.6, 0.44),
        at(out ? 0 : timeline.clientWidth, 0, 2.6, 0.5),
        at(b, 1, 1, 0.9),
        at(b, 0),
      ]
    : [
        at(a, 0),
        at(a + (b - a) * 0.08, 1, 1.6, 0.12),
        at((a + b) / 2, 1, 2.6, 0.5),
        at(b, 1, 1, 0.9),
        at(b, 0),
      ]
  timeline.style.setProperty('--arrive', Math.round(duration * 0.82) + 'ms')
  glide = playhead.animate(frames, { duration, easing: 'cubic-bezier(.65,0,.35,1)' })
}
function describe(index, direction = index < shown ? -1 : 1) {
  const from = shown
  shown = index
  const next = memories[index]
  const animate = moving()
  story.style.setProperty('--travel', direction < 0 ? -1 : 1)
  for (const copy of story.children) {
    if (copy === next || copy.hidden) continue
    if (animate && !copy.classList.contains('leaving')) {
      copy.classList.add('leaving')
      copy.inert = true
      copy.setAttribute('aria-hidden', 'true')
    } else {
      copy.classList.remove('leaving')
      copy.removeAttribute('aria-hidden')
      copy.hidden = true
    }
  }
  if (next.classList.contains('leaving')) {
    // Coming back before it finished leaving: let it arrive again.
    next.classList.remove('leaving')
    next.removeAttribute('aria-hidden')
    next.hidden = true
  }
  next.inert = false
  if (next.hidden) {
    next.hidden = false
  }
  travel(from, index, direction)
  moments.forEach((button, i) => {
    if (i === index) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  })
  const id = index === today ? 'now' : moments[index].dataset.project
  for (const pair of chapterPairs) pair.hidden = pair.dataset.chapter !== id
}
const { run, select, choose, highlight, prepare: prepareOrbit, count, buildTo, approach } =
  createOrbit($('#orbit'), describe, today)
// Build the planet and its dust while the reader is still on the landing screen,
// so the hand-off from the last engraving has no long frame in it.
idle(prepareOrbit, 3000)
let hoveredMoment = -1
let focusedMoment = -1
moments.forEach((button, i) => {
  button.onclick = () => choose(i)
  button.onpointerenter = (event) => {
    if (event.pointerType !== 'mouse') return
    hoveredMoment = i
    highlight(i)
  }
  button.onpointerleave = () => {
    if (hoveredMoment !== i) return
    hoveredMoment = -1
    highlight(focusedMoment)
  }
  button.onfocus = () => {
    if (!button.matches(':focus-visible')) return
    focusedMoment = i
    highlight(i)
  }
  button.onblur = () => {
    focusedMoment = -1
    highlight(hoveredMoment)
  }
})

const dialog = $('#inspector')
// The selected caption becomes the title of its own page. Measure both
// positions after layout so the motion still connects on a narrow screen.
const note = $('#note')
const noteTitle = $('#note-title')
let noteFlight
function openNote(button) {
  if (note.open || button !== memories[shown] || terminal.classList.contains('loading')) return
  const source = button.getBoundingClientRect()
  for (const page of note.querySelectorAll('article > div[id^="note-"]:not(#note-chapter)')) {
    page.hidden = page.id !== button.dataset.note
  }
  $('#note-chapter').textContent = moments[shown].textContent
  noteTitle.replaceChildren(...Array.from(button.children, (child) => child.cloneNode(true)))
  noteTitle.querySelector('.read-more').remove()
  run(false)
  note.showModal()
  note.scrollTop = 0
  if (reduced.matches) return
  const target = noteTitle.getBoundingClientRect()
  const dy = source.top + source.height / 2 - target.top - target.height / 2
  const ratio = parseFloat(getComputedStyle(button).fontSize) / parseFloat(getComputedStyle(noteTitle).fontSize)
  noteFlight = noteTitle.animate(
    [{ transform: `translateY(${dy}px) scale(${ratio})` }, { transform: 'none' }],
    { duration: 480, easing: 'cubic-bezier(.2,.78,.22,1)', fill: 'both' },
  )
}
function closeNote() {
  if (!note.open || note.classList.contains('closing')) return
  if (reduced.matches || !noteFlight?.currentTime) return note.close()
  note.classList.add('closing')
  // Restart even if the entrance has already finished. Keep the current
  // playhead when the reader dismisses the story partway through.
  noteFlight.onfinish = () => note.close()
  noteFlight.playbackRate = -1.6
  noteFlight.play()
}
note.onclose = () => {
  if (note.open) return
  noteFlight?.cancel()
  noteFlight = null
  note.classList.remove('closing')
  if (!terminal.hidden && !dialog.open && !Object.hasOwn(projects, location.hash.slice(1))) {
    run(true)
    if (document.activeElement === document.body) memories[shown].focus({ preventScroll: true })
  }
}
note.oncancel = (event) => {
  event.preventDefault()
  closeNote()
}
note.onclick = closeNote
for (const button of memories) {
  const more = document.createElement('span')
  more.className = 'read-more'
  more.textContent = 'Read more'
  button.lastElementChild.append(' ', more)
  button.onclick = () => openNote(button)
}

const content = $('#content')
const tools = $('#tools')
const zoom = $('#scale')

const studio = 'assets/folio/pendium/'
const work = 'assets/images/work/'
const avatar = 'assets/folio/roblox/avatar'
const checkout = [
  'Checkout for physical items',
  'assets/video/candy/checkout-taps.mp4',
  work + 'candy/checkout.webp',
]
const projects = {
  homebase: {
    name: 'Homebase Assistant',
    files: [
      ['Shift coverage', 'assets/folio/coverage.mp4', 'assets/folio/coverage.webp'],
      ['Attendance', 'assets/video/homebase/ask.mp4', 'assets/folio/attendance.webp'],
    ],
  },
  pendium: {
    name: 'Pendium',
    files: [['Studio reel', studio + 'studio-film.mp4', studio + 'identity.webp']],
  },
  roblox: {
    name: 'Roblox Studio',
    files: [['Submit an avatar bundle', avatar + '.mp4', avatar + '.webp']],
    portrait: { src: avatar + '-portrait.mp4', poster: avatar + '-portrait.webp' },
  },
  woodies: {
    name: 'Woodie #1188',
    files: [['One of 9,739 ownable avatars', 'assets/images/woodies/woodie-1188.webp']],
  },
  origin: {
    chapter: 'woodies',
    name: 'Woodies: Origin',
    files: [
      [
        'Short film with Woodblock',
        'assets/video/woodies-origin.mp4',
        'assets/video/woodies-origin-still.webp',
      ],
    ],
  },
  art: { name: 'Interplay', files: [['Generative print', 'assets/images/interplay/interplay-3384.webp']] },
  // Native renders of the July 3, 2020 archive of www.dmv.ca.gov/portal/.
  dmv: {
    chapter: 'agency',
    name: 'California DMV · 10up',
    files: [['2020 · 34M first-week views', 'assets/folio/dmv/desktop.webp']],
    phone: 'assets/folio/dmv/mobile.webp',
  },
  dynasty: {
    chapter: 'candy',
    name: 'MLB Dynasty',
    files: [['Launch site', 'assets/folio/candy/dynasty.webp']],
    phone: 'assets/folio/candy/dynasty-phone.webp',
  },
  'palm-quest': {
    chapter: 'candy',
    name: 'Palm Quest',
    files: [
      ['Entering the temple', 'assets/video/palm-quest/quest.mp4', 'assets/folio/candy/palm-quest.jpg'],
      ['Interactive prototype', work + 'palm-quest/home.webp'],
    ],
  },
  overdrive: {
    chapter: 'candy',
    name: 'DC Overdrive',
    files: [
      ['2024 reel', 'assets/video/candy/overdrive.mp4', 'assets/folio/candy/overdrive.jpg'],
      ['Interactive prototype', work + 'candy/reader-xray.webp'],
    ],
  },
  marketplace: {
    chapter: 'candy',
    name: 'Candy.com',
    phoneFiles: [
      ['Mobile navigation', 'assets/video/candy/mobile-nav.mp4', 'assets/folio/candy/mobile-nav.webp'],
      checkout,
    ],
    files: [['Website redesign', work + 'candy/home.webp'], checkout],
  },
  lift: {
    chapter: 'agency',
    name: 'AMC · Story Sync',
    files: [['The Walking Dead', 'assets/video/story-sync.mp4', 'assets/folio/sync.webp']],
  },
}
const aliases = {
  'candy-game': ['dynasty'],
  'candy-reader': ['overdrive'],
  'candy-palm-quest': ['palm-quest'],
  'candy-marketplace': ['marketplace'],
  'candy-checkout': ['marketplace', 1],
  'woodies-film': ['origin'],
  'woodies-3d': ['woodies'],
  avatar: ['woodies'],
  wondermist: ['woodies'],
  cards: ['woodies'],
  studio: ['pendium'],
  apps: ['pendium'],
  treetop: ['pendium'],
  arcade: ['pendium'],
  attendance: ['homebase', 1],
  'work-assistant': ['homebase'],
  'work-homebase': ['homebase'],
  'roblox-submit': ['roblox'],
  tenup: ['dmv'],
  interplay: ['art'],
  liftux: ['lift'],
}
// The project windows' own code and styles (video controls, the Woodie,
// Palm Quest and Overdrive) are only needed once a window opens. Fetch them
// when the timeline appears, or at the first sign the reader is reaching for one.
const viewerFiles = [
  'assets/folio/clip-player.css?v=rail1',
  'assets/folio/palm.css',
  'assets/folio/overdrive.css',
  'assets/folio/clip-player.js?v=rail1',
  'assets/folio/woodie.js',
  'assets/folio/palm.js',
  'assets/folio/overdrive.js',
]
let viewerRequest
function loadViewer() {
  viewerRequest ??= Promise.all(
    viewerFiles.map(
      (src) =>
        new Promise((resolve, reject) => {
          const css = src.split('?')[0].endsWith('.css')
          const file = document.createElement(css ? 'link' : 'script')
          if (css) {
            file.rel = 'stylesheet'
            file.href = src
          } else {
            file.src = src
            file.async = false
          }
          file.onload = resolve
          file.onerror = () => reject(new Error('Could not load ' + src))
          document.head.append(file)
        }),
    ),
  ).catch((error) => {
    viewerRequest = null
    throw error
  })
  return viewerRequest
}
for (const link of document.querySelectorAll('footer a')) {
  for (const type of ['pointerenter', 'pointerdown', 'focus'])
    link.addEventListener(type, () => loadViewer().catch(() => {}), { once: true, passive: true })
}
const front = $('#front')
const stack = $('#stack')
const peeks = document.querySelectorAll('.peek')
const thumbnails = $('#thumbnails')
describe(today)
let items = []
let current = 0

const device = $('#device')
const backToSite = $('#back-to-site')
function stopTrailer() {
  const trailer = front.querySelector(':scope > video')
  if (!trailer) return
  trailer.pause()
  trailer.remove()
  front.querySelector(':scope > .clip-controls')?.remove()
  dialog.removeAttribute('data-video')
  dialog.removeAttribute('data-trailer')
  device.hidden = false
  backToSite.hidden = true
}
function returnToSite() {
  stopTrailer()
  $('#file').textContent = items[current].label
  content.querySelector('.dynasty-play')?.focus({ preventScroll: true })
}
backToSite.onclick = returnToSite
function stopMedia() {
  stopTrailer()
  woodie.stop()
  overdrive.stop()
  palm.stop()
  content.querySelector('video')?.pause()
  content.replaceChildren()
  front.querySelector(':scope > .clip-controls')?.remove()
  dialog.removeAttribute('data-video')
}
function setDevice(phone) {
  dialog.toggleAttribute('data-phone', phone)
  device.setAttribute('aria-label', phone ? 'Switch to desktop view' : 'Switch to phone view')
  device.title = device.getAttribute('aria-label')
}
device.onclick = () => {
  const item = items[current]
  const phone = !dialog.hasAttribute('data-phone')
  setDevice(phone)
  resetZoom()
  content.scrollTo(0, 0)
  content.querySelector('img').src = phone ? projects[item.id].phone : item.src
}
function showMedia(item) {
  stopMedia()
  resetZoom()
  // Pick a framing once per viewing so rotating the device never restarts playback.
  const { id, name, label } = item
  const portrait = projects[id].portrait
  const usePortrait = !!portrait && matchMedia('(orientation: portrait)').matches
  const { src, poster } = usePortrait ? portrait : item
  dialog.toggleAttribute('data-portrait', usePortrait)
  content.removeAttribute('tabindex')
  device.hidden = !projects[id].phone
  const phone = !device.hidden && matchMedia('(max-width: 640px) and (orientation: portrait)').matches
  setDevice(phone)
  const demos = { woodies: woodie, overdrive, 'palm-quest': palm }
  if (!poster && demos[id]) {
    zoom.hidden = true
    return demos[id].show(content, src)
  }
  const media = document.createElement(poster ? 'video' : 'img')
  media.src = phone ? projects[id].phone : src
  zoom.hidden = !!poster || id === 'dynasty'
  if (poster) {
    if (demos[id] || id === 'homebase' || id === 'roblox' || id === 'marketplace') {
      media.muted = true
      media.defaultMuted = true
    }
    media.preload = 'metadata'
    media.playsInline = true
    media.poster = poster
    media.setAttribute('aria-label', name + ' · ' + label)
  } else {
    media.alt = name + ' · ' + label
    media.draggable = false
    media.onclick = () => zoom.click()
  }
  if (id === 'dmv')
    media.alt = 'California DMV’s 2020 homepage with the Golden Gate Bridge and links to online services'
  content.append(media)
  if (poster) addClipControls(media, id === 'pendium' || id === 'origin')
  if (id === 'dynasty') {
    content.tabIndex = 0
    media.onclick = null
    media.alt = 'MLB Dynasty pre-registration website, deck builder, player cards and pack designs'
    const play = document.createElement('button')
    play.className = 'dynasty-play'
    play.setAttribute('aria-label', 'Play the MLB Dynasty trailer')
    play.onclick = () => {
      const trailer = document.createElement('video')
      trailer.src = 'assets/video/candy/dynasty-teaser.mp4'
      trailer.playsInline = true
      trailer.setAttribute('aria-label', 'MLB Dynasty trailer')
      trailer.onended = returnToSite
      dialog.setAttribute('data-trailer', '')
      $('#file').textContent = 'Trailer'
      device.hidden = true
      backToSite.hidden = false
      front.append(trailer)
      addClipControls(trailer).querySelector('button').focus({ preventScroll: true })
      trailer.play().catch(() => {})
    }
    content.append(play)
  }
  content.scrollTo(0, 0)
  if (poster && !reduced.matches) {
    media.play().catch((error) => {
      // Opening a direct link can require a gesture before sound is allowed.
      if (id !== 'pendium' || error.name !== 'NotAllowedError' || !media.isConnected) return
      media.muted = true
      media.play().catch(() => {}) // The play button remains available.
    })
  }
}

function addClipControls(video, sound = false) {
  const rail = createClipControls(video, { sound })
  front.append(rail)
  dialog.setAttribute('data-video', '')
  return rail
}

function showProject(id, index = 0) {
  dialog.classList.remove('closing')
  const { name, files: desktop, phoneFiles } = projects[id]
  const mobile = !!phoneFiles && matchMedia('(max-aspect-ratio: 4/5)').matches
  dialog.toggleAttribute('data-mobile-files', mobile)
  const files = mobile ? phoneFiles : desktop
  items = files.map(([label, src, poster]) => ({ id, name, label, src, poster, preview: poster || src }))
  tools.hidden = items.length < 2
  thumbnails.replaceChildren()
  if (!tools.hidden) {
    items.forEach(({ label, preview }, i) => {
      const button = document.createElement('button')
      button.title = label
      const img = new Image()
      img.alt = label
      img.src = preview
      button.append(img)
      button.onclick = () => {
        if (i !== current) showFile(i, Math.sign(i - current))
      }
      thumbnails.append(button)
    })
  }
  showFile(index)
  if (!dialog.open) {
    dialog.showModal()
    window.machineSound?.setCovered(true)
    unfold()
  }
}

function showFile(index, direction = 0) {
  if (dialog.classList.contains('closing')) return
  finishUnfold()
  finishTurn()
  const animate = direction && !reduced.matches
  const previous = content.firstElementChild
  const origin = animate && getComputedStyle(cardAt(direction)).transform
  current = index
  const item = items[current]
  dialog.dataset.project = item.id
  dialog.dataset.index = index
  $('#project').textContent = item.name
  $('#file').textContent = item.label
  $('a.external').hidden = item.id !== 'pendium'
  Array.from(thumbnails.children).forEach((button, i) => {
    button.setAttribute('aria-pressed', i === current)
  })

  // Back cards use the adjacent artwork or video poster. Only the top card plays.
  peeks.forEach((peek, i) => {
    const step = i ? 1 : -1
    peek.hidden = items.length === 1 || (items.length === 2 && i === current)
    if (peek.hidden) return
    const adjacent = items[(current + step + items.length) % items.length]
    peek.firstElementChild.src = adjacent.preview
    peek.setAttribute('aria-label', 'Show ' + adjacent.label)
    peek.onclick = () => turn(step)
  })
  showMedia(item)
  if (animate) shuffleCards(previous, origin, direction)
  front.style.removeProperty('transform')
}

function cardAt(side) {
  return items.length === 2 ? $('.peek:not([hidden])') : peeks[side === 1 ? 1 : 0]
}

let turns = []
function finishTurn() {
  for (const animation of turns) animation.cancel()
  turns = []
  stack.querySelector('.departing')?.remove()
}

function shuffleCards(previous, origin, direction) {
  // Keep the departing video on its last frame until it reaches the back.
  const old = document.createElement('div')
  old.className = 'departing'
  old.setAttribute('aria-hidden', 'true')
  old.append(previous)
  stack.append(old)

  const destination = cardAt(-direction)
  const end = getComputedStyle(destination).transform
  const lift = 'cubic-bezier(.32, 0, .46, 1)'
  const settle = 'cubic-bezier(.26, .68, .22, 1)'
  // Exchange depth when the edges clear each other. Mirror the path when turning back.
  const arc = (side) =>
    `translate(${side * 43}%, -5%) rotate(${side * 5}deg) rotateY(${side * 33}deg) scale(.9)`
  const animate = (node, frames) => node.animate(frames, { duration: 470 })
  turns = [
    animate(old, [
      { transform: front.style.transform || 'none', zIndex: 2, easing: lift },
      { transform: arc(-direction), offset: 0.4, zIndex: 2, easing: settle },
      { offset: 0.41, zIndex: 0, easing: settle },
      { transform: end, offset: 0.9, opacity: 1 },
      { transform: end, opacity: 0, zIndex: 0 },
    ]),
    animate(front, [
      { transform: origin, easing: lift },
      { transform: arc(direction), offset: 0.4, easing: settle },
      { transform: 'none' },
    ]),
    animate(destination, [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }]),
  ]
  turns[0].onfinish = () => {
    old.remove()
    if (turns[0]?.playState === 'finished') turns = []
  }
}

function turn(step) {
  if (items.length > 1) showFile((current + step + items.length) % items.length, step)
}
$('#prev').onclick = () => turn(-1)
$('#next').onclick = () => turn(1)
dialog.onkeydown = (event) => {
  if (
    items.length < 2 ||
    event.target.closest('video, .clip-controls') ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    turn(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

// Let the comic scanner, drawing canvas and zoomed images handle their own drags.
let swipe
content.onpointerdown = (e) => {
  if (
    unfolding.length ||
    !e.isPrimary ||
    e.button ||
    items.length < 2 ||
    e.target.closest('[role="slider"], canvas, button') ||
    content.classList.contains('magnified')
  )
    return
  finishTurn()
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0 }
}
content.onpointermove = (e) => {
  if (swipe?.id !== e.pointerId) return
  if (!e.buttons) {
    swipe = null
    front.style.removeProperty('transform')
    return
  }
  const dx = e.clientX - swipe.x
  if (!content.hasPointerCapture(e.pointerId)) {
    if (Math.abs(dx) < 8 || Math.abs(e.clientY - swipe.y) > Math.abs(dx)) return
    content.setPointerCapture(e.pointerId)
  }
  swipe.dx = dx
  if (!reduced.matches) {
    const distance = Math.min(0.36, Math.max(-0.36, dx / front.offsetWidth))
    front.style.transform = 'translateX(' + distance * 70 + '%) rotate(' + distance * 13 + 'deg)'
  }
}
content.onpointerup = content.onpointercancel = (e) => {
  if (swipe?.id !== e.pointerId) return
  const { dx } = swipe
  swipe = null
  const transform = front.style.transform
  if (e.type === 'pointerup' && Math.abs(dx) > Math.min(76, front.offsetWidth * 0.13)) {
    turn(dx < 0 ? 1 : -1)
  } else if (transform) {
    front.style.removeProperty('transform')
    front.animate([{ transform }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })
  }
}

function resetZoom() {
  content.classList.remove('magnified')
  zoom.setAttribute('aria-label', 'Zoom in')
}
zoom.onclick = () => {
  if (content.classList.contains('magnified')) return resetZoom()
  content.classList.add('magnified')
  zoom.setAttribute('aria-label', 'Fit to window')
  if (dialog.dataset.project === 'dmv') content.scrollTo(0, 0)
  else
    content.scrollTo(
      (content.scrollWidth - content.clientWidth) / 2,
      (content.scrollHeight - content.clientHeight) / 2,
    )
}
// Use the live bounds on each trip. A uniform zoom preserves the media's
// aspect ratio while the rounded crop unfolds from the shape of the label.
let unfolding = []
function finishUnfold() {
  for (const animation of unfolding) animation.cancel()
  unfolding = []
}
function unfold(closing = false) {
  finishUnfold()
  const link = document.querySelector('.work-pair:not([hidden]) a[href="#' + dialog.dataset.project + '"]')
  if (!link || reduced.matches) return
  const label = link.getBoundingClientRect()
  const panels = content.querySelectorAll('.woodie > div')
  const card = front.getBoundingClientRect()
  if (!label.width || !card.width) return
  const scale = label.width / card.width
  const x = label.left + label.width / 2 - card.left - card.width / 2
  const y = label.top + label.height / 2 - card.top - card.height / 2
  const height = label.height / scale
  const inset = Math.max(0, (card.height - height) / 2)
  const timing = {
    duration: closing ? 310 : 520,
    direction: closing ? 'reverse' : 'normal',
    easing: closing ? 'cubic-bezier(.46,0,.81,.38)' : 'cubic-bezier(.18,.82,.24,1)',
    fill: 'both',
  }
  const animate = (element, keyframes) => unfolding.push(element.animate(keyframes, timing))
  if (panels.length) {
    // Give both windows the same point of origin but distinct paths and timing.
    panels.forEach((panel, index) => {
      const bounds = panel.getBoundingClientRect()
      const dx = label.left + label.width / 2 - bounds.left - bounds.width / 2
      const dy = label.top + label.height / 2 - bounds.top - bounds.height / 2
      const start = 'translate(' + dx + 'px,' + dy + 'px) scale(.19)'
      animate(panel, [
        { transform: start, opacity: 0, offset: 0 },
        { transform: start, opacity: 0, offset: index * 0.19 },
        { opacity: 1, offset: 0.58 },
        { transform: 'none', opacity: 1 },
      ])
    })
  } else {
    animate(stack, [
      { transform: 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')' },
      { transform: 'translate(0,0) scale(1)' },
    ])
    animate(front, [
      { clipPath: 'inset(' + inset + 'px 0px round ' + height / 2 + 'px)', backgroundColor: '#c2dfff50' },
      { clipPath: 'inset(-6px -6px round 24px)', backgroundColor: '#070a12', offset: 0.92 },
      { clipPath: 'inset(-90px -90px round 24px)', backgroundColor: '#070a12' },
    ])
    animate(content, [
      { opacity: 0 },
      { opacity: 0, offset: 0.15 },
      { opacity: 1, offset: 0.87 },
      { opacity: 1 },
    ])
    for (const peek of peeks) {
      if (!peek.hidden) animate(peek, [{ opacity: 0 }, { opacity: 0, offset: 0.77 }, { opacity: 1 }])
    }
  }
  const motion = unfolding[0]
  motion.onfinish = () => {
    if (motion !== unfolding[0]) return
    finishUnfold()
    if (closing) dialog.close()
  }
  return motion
}

function closeProject() {
  if (!dialog.open || dialog.classList.contains('closing')) return
  dialog.classList.add('closing')
  front.querySelector('video')?.pause()
  woodie.stop()
  finishTurn()
  // Reverse in place if dismissal interrupts the expansion.
  if (unfolding.length && !reduced.matches) {
    for (const animation of unfolding) animation.updatePlaybackRate(-1.65)
    unfolding[0].onfinish = () => dialog.close()
  } else if (!unfold(true)) dialog.close()
}
$('#close').onclick = closeProject
dialog.oncancel = (e) => {
  e.preventDefault()
  if (dialog.hasAttribute('data-trailer')) return returnToSite()
  closeProject()
}
dialog.onclick = (e) => {
  if (e.target === dialog || (dialog.dataset.project === 'woodies' && e.target === content)) closeProject()
}
dialog.onclose = () => {
  if (dialog.open) return
  window.machineSound?.setCovered(false)
  finishUnfold()
  dialog.classList.remove('closing')
  finishTurn()
  swipe = null
  front.style.removeProperty('transform')
  stopMedia()
  if (!$('#terminal').hidden) {
    history.replaceState(null, '', '#terminal')
    run(true)
  }
}
let ripple = []
function stopRipple() {
  ripple.forEach(clearTimeout)
  ripple = []
}
// As each chapter lands on the timeline, its ring in the orbit lights up,
// from the innermost (At 19) out to today, then the rings settle again.
function lightRings() {
  stopRipple()
  if (reduced.matches) return
  moments.forEach((button, i) => ripple.push(setTimeout(() => highlight(i), 120 + i * 80)))
  ripple.push(
    setTimeout(
      () => {
        ripple = []
        highlight(hoveredMoment >= 0 ? hoveredMoment : focusedMoment)
      },
      120 + moments.length * 80 + 260,
    ),
  )
}
function endIntro() {
  clearTimeout(introTimer)
  terminal.classList.remove('loading')
  terminal.classList.add('ready')
  resetButton.before(soundButton)
  $('#sky').inert = false
  $('#startup').hidden = true
  buildTo(today)
  describe(today)
  if (!terminal.hidden) {
    $('#orbit').focus({ preventScroll: true, focusVisible: false })
    lightRings()
  }
}
function beginApproach() {
  stopRipple()
  terminal.inert = true
  terminal.classList.remove('ready')
  terminal.classList.add('approaching')
  terminal.hidden = false
}
function beginIntro() {
  stopRipple()
  terminal.classList.remove('ready')
  terminal.classList.add('loading')
  $('#sky').inert = true
  $('#startup').hidden = false
  buildTo(today, true)
  memories[today].hidden = true
  count(2.6, 0.35)
  $('#skip').focus({ preventScroll: true })
  introTimer = setTimeout(endIntro, 2900)
}
$('#skip').onclick = endIntro
document.addEventListener('keydown', (event) => {
  if (event.target === soundButton && event.key !== 'Escape') return
  if (!$('#startup').hidden && ['Escape', 'Enter', ' '].includes(event.key)) {
    event.preventDefault()
    endIntro()
  }
})
// Prepare the paper behind the last scene while its light and sound fade out.
let powerDown
resetButton.onclick = (event) => {
  if (reduced.matches || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  if (powerDown) return
  window.machineSound?.stop()
  stopRipple()
  run(false)
  terminal.inert = true
  machine.inert = true
  machine.classList.add('returning')
  machine.hidden = false
  powerDown = terminal.animate(
    [
      { opacity: 1, filter: 'saturate(1)' },
      { opacity: 0.77, filter: 'saturate(.09)', offset: 0.37 },
      { opacity: 0, filter: 'saturate(0)' },
    ],
    { duration: 1550, easing: 'ease-in-out', fill: 'forwards' },
  )
  powerDown.onfinish = () => {
    location.hash = 'top'
  }
}
function route() {
  if (note.open) note.close()
  const arriving = terminal.classList.contains('approaching')
  terminal.classList.remove('approaching')
  const rebooting = !!powerDown
  powerDown?.cancel()
  powerDown = null
  terminal.inert = false
  machine.inert = false
  if (!$('#startup').hidden) endIntro()
  const hash = location.hash.slice(1)
  const [id, index] = Object.hasOwn(aliases, hash) ? aliases[hash] : [hash]
  const on = !!id && id !== 'top'
  const project = Object.hasOwn(projects, id)
  machine.hidden = on
  terminal.hidden = !on
  theme.content = on ? '#101ef0' : paperColor
  if (!on) {
    window.machineSound?.stop()
    $('#skip-flight').after(soundButton)
    if (rebooting) $('#boot').focus({ preventScroll: true, focusVisible: false })
  } else if (hash === 'terminal' && terminal.hasAttribute('data-intro')) {
    terminal.removeAttribute('data-intro')
    beginIntro()
  } else if (!resetButton.parentElement.contains(soundButton)) {
    resetButton.before(soundButton)
  }
  run(on && !project)
  if (arriving && hash === 'terminal') {
    terminal.classList.add('ready')
    $('#orbit').focus({ preventScroll: true, focusVisible: false })
    lightRings()
  }
  if (!on) select(today)
  const target = project ? projects[id].chapter || id : id
  const chapter = moments.findIndex((button) => button.dataset.project === target)
  if (chapter >= 0 || project) select(chapter < 0 ? today : chapter)
  if (project) {
    loadViewer().then(
      () => {
        // Only open it if the reader has not moved on while it loaded.
        if (location.hash.slice(1) === hash) showProject(id, index)
      },
      // A dropped connection leaves the link as it was; the next press tries again.
      () => {},
    )
  } else if (dialog.open) dialog.close()
  if (on) {
    idle(() => loadViewer().catch(() => {}), 4000)
    idle(() => loadArden(), 8000)
  }
}
window.addEventListener('hashchange', route)
for (const a of document.querySelectorAll('footer a')) {
  a.setAttribute('aria-haspopup', 'dialog')
  a.onclick = (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    history.replaceState(null, '', a.hash)
    route()
  }
}
route()
