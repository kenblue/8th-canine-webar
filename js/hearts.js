;(function () {
  const layer = document.getElementById('hearts')
  const random = (min, max) => min + Math.random() * (max - min)

  window.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, [role="button"]')) return

    // 只保留屏幕上仍在播放的爱心，避免连续点击积累节点。
    if (layer.childElementCount >= 24) layer.firstElementChild.remove()
    const angle = random(0, Math.PI * 2)
    const distance = random(65, 135)
    const heart = document.createElement('span')
    heart.className = 'heart'
    heart.textContent = '♥'
    heart.style.left = `${event.clientX}px`
    heart.style.top = `${event.clientY}px`
    const dx = Math.cos(angle) * distance
    const dy = Math.sin(angle) * distance
    heart.style.setProperty('--dx', `${dx}px`)
    heart.style.setProperty('--dy', `${dy}px`)
    heart.style.setProperty('--dx-enter', `${dx * 0.16}px`)
    heart.style.setProperty('--dy-enter', `${dy * 0.16}px`)
    heart.style.setProperty('--spin', `${random(-35, 35)}deg`)
    heart.style.setProperty('--duration', `${random(1100, 1500)}ms`)
    heart.addEventListener('animationend', () => heart.remove(), {once: true})
    layer.appendChild(heart)
  }, {capture: true, passive: true})
})()
