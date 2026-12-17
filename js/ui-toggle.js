;(function () {
  const gear = document.getElementById('settings-gear')
  const panel = document.getElementById('info-panel')
  const requiredTaps = 10
  const maxGapMs = 3000
  const hideAfterMs = 10000
  let taps = 0
  let lastTapAt = 0
  let hideTimer = null

  function hideGear() {
    gear.classList.remove('revealed')
    gear.setAttribute('aria-label', '连续点击十次显示设置齿轮')
    taps = 0
    lastTapAt = 0
    hideTimer = null
  }

  function restartHideTimer() {
    window.clearTimeout(hideTimer)
    hideTimer = window.setTimeout(hideGear, hideAfterMs)
  }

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
    if (!gear.classList.contains('revealed')) {
      if (taps === requiredTaps) {
        taps = 0
        gear.classList.add('revealed')
        gear.setAttribute('aria-label', '连续点击十次切换界面')
        restartHideTimer()
      }
      return
    }

    restartHideTimer()
    if (taps < requiredTaps) return

    taps = 0
    const visible = document.body.classList.toggle('ui-visible')
    gear.setAttribute('aria-expanded', String(visible))
    positionGear()
  })
})()
