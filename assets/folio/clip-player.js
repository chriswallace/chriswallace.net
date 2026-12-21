// Shared inline video controls. The caller places the rail outside the picture.
function createClipControls(video, { sound = true, onToggle = () => {} } = {}) {
  video.controls = false
  video.playsInline = true
  const rail = document.createElement('div')
  rail.className = 'clip-controls'
  rail.setAttribute('role', 'group')
  rail.setAttribute('aria-label', 'Video playback')
  const icons = {
    play: '<path d="m8 5 11 7-11 7z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    sound: '<path d="M3 9h4l5-4v14l-5-4H3zm12 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
    mute: '<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m0-5-5 5"/>',
  }
  function button() {
    const key = document.createElement('button')
    key.type = 'button'
    rail.append(key)
    return key
  }
  function label(key, text, icon) {
    if (key.getAttribute('aria-label') === text) return
    key.setAttribute('aria-label', text)
    key.title = text
    key.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[icon] + '</svg>'
  }
  const play = button()
  const seek = document.createElement('input')
  seek.type = 'range'
  seek.min = '0'
  seek.max = '0'
  seek.step = '0.1'
  seek.value = '0'
  seek.setAttribute('aria-label', 'Video position')
  const time = document.createElement('span')
  time.className = 'clip-time'
  time.setAttribute('aria-hidden', 'true')
  rail.append(seek, time)
  const mute = sound ? button() : null
  const status = document.createElement('span')
  status.className = 'clip-status'
  status.setAttribute('role', 'status')
  rail.append(status)

  function format(seconds) {
    const total = Math.floor(Number.isFinite(seconds) ? seconds : 0)
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')
  }
  function paintProgress() {
    const fraction = seek.disabled ? 0 : seek.valueAsNumber / Number(seek.max)
    seek.style.setProperty('--played', fraction * 100 + '%')
  }
  function sync() {
    const paused = video.paused || video.ended
    label(play, video.error ? 'Retry video' : video.ended ? 'Replay video' : paused ? 'Play video' : 'Pause video', paused ? 'play' : 'pause')
    if (mute) label(mute, video.muted ? 'Unmute video' : 'Mute video', video.muted ? 'mute' : 'sound')
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    seek.disabled = duration <= 0
    seek.max = String(duration)
    seek.value = String(video.currentTime)
    paintProgress()
    const elapsed = format(video.currentTime)
    const length = format(duration)
    time.textContent = elapsed + ' / ' + length
    seek.setAttribute('aria-valuetext', elapsed + ' of ' + length)
  }
  function reportError() {
    status.textContent = 'Video unavailable. Try again.'
    sync()
  }
  play.onclick = () => {
    if (!video.paused && !video.ended) {
      onToggle(false)
      video.pause()
      return
    }
    onToggle(true)
    status.textContent = ''
    if (video.error) video.load()
    video.play().catch((error) => {
      if (video.isConnected && error.name !== 'AbortError') reportError()
    })
  }
  seek.oninput = () => {
    paintProgress()
    video.currentTime = seek.valueAsNumber
  }
  if (mute) mute.onclick = () => { video.muted = !video.muted }
  for (const event of ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'volumechange', 'emptied']) {
    video.addEventListener(event, sync)
  }
  video.addEventListener('playing', () => { status.textContent = '' })
  video.addEventListener('error', reportError)
  sync()
  return rail
}
