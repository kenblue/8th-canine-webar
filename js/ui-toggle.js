;(function () {
  const gear = document.getElementById('settings-gear')
  const panel = document.getElementById('info-panel')
  const requiredTaps = 10
  const maxGapMs = 3000
  let taps = 0
  let lastTapAt = 0

  function positionGear() {
    if (!document.body.classList.contains('ui-visible')) {
      gear.style.bottom = ''
      return
    }
    const spaceAbovePanel = window.innerHeight - panel.getBoundingClientRect().top + 12
    gear.style.bottom = `${Math.min(spaceAbovePanel, window.innerHeight - gear.offsetHeight - 14)}px`
  }

  window.addEventListener('resize', positionGear)

  document.addEventListener('pointerdown', (event) => {
    if (!gear.contains(event.target)) taps = 0
  }, {capture: true})

  gear.addEventListener('click', () => {
    const now = performance.now()
    if (now - lastTapAt > maxGapMs) taps = 0
    lastTapAt = now
    taps++
    if (taps < requiredTaps) return

    taps = 0
    const visible = document.body.classList.toggle('ui-visible')
    gear.setAttribute('aria-expanded', String(visible))
    positionGear()
  })
})()
