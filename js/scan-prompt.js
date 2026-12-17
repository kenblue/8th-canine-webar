;(function () {
  const prompt = document.getElementById('scan-prompt')
  const delayMs = 2000
  let active = false
  let found = false
  let timer = null

  function cancel() {
    window.clearTimeout(timer)
    timer = null
    prompt.hidden = true
  }

  function schedule() {
    cancel()
    if (!active || found) return
    timer = window.setTimeout(() => {
      timer = null
      if (active && !found) prompt.hidden = false
    }, delayMs)
  }

  window.CANINE_SCAN_PROMPT = {
    start() { active = true; schedule() },
    found() { found = true; cancel() },
    lost() { found = false; schedule() },
  }
})()
