;(function () {
  const defaults = Object.freeze({
    x: 0,
    y: 0.31,
    z: 0.05,
    scale: 1.04,
    rx: 90,
    ry: 0,
    rz: 0,
  })
  const storageKey = '8th-canine-placement-v4'

  function sanitize(value) {
    const result = {}
    for (const key of Object.keys(defaults)) {
      const number = Number(value?.[key])
      result[key] = Number.isFinite(number) ? number : defaults[key]
    }
    return result
  }

  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      return sanitize(saved || defaults)
    } catch (error) {
      console.warn('无法读取模型摆放设置，将使用默认值', error)
      return {...defaults}
    }
  }

  function write(value) {
    const placement = sanitize(value)
    localStorage.setItem(storageKey, JSON.stringify(placement))
    return placement
  }

  window.CANINE_PLACEMENT_CONFIG = {defaults, storageKey, read, write}
})()
