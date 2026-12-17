const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

let now = 0
let nextId = 0
const timers = new Map()
const prompt = {hidden: true}
const window = {
  setTimeout(callback, delay) {
    const id = ++nextId
    timers.set(id, {callback, at: now + delay})
    return id
  },
  clearTimeout(id) { timers.delete(id) },
}
function advance(ms) {
  now += ms
  for (const [id, timer] of [...timers]) {
    if (timer.at > now) continue
    timers.delete(id)
    timer.callback()
  }
}

vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'scan-prompt.js'), 'utf8'), {
  window,
  document: {getElementById: id => id === 'scan-prompt' ? prompt : null},
})
const controller = window.CANINE_SCAN_PROMPT

controller.start()
advance(1999)
assert.equal(prompt.hidden, true, 'no prompt before two seconds in AR')
advance(1)
assert.equal(prompt.hidden, false, 'show after two seconds with no card')

controller.found()
assert.equal(prompt.hidden, true, 'finding the card hides the prompt immediately')
controller.lost()
advance(1500)
assert.equal(prompt.hidden, true, 'brief loss does not show the prompt')
controller.found()
advance(1000)
assert.equal(prompt.hidden, true, 'reacquisition cancels the pending prompt')
controller.lost()
advance(2000)
assert.equal(prompt.hidden, false, 'continuous loss for two seconds shows the prompt')
controller.found()
assert.equal(prompt.hidden, true)
console.log('scan prompt timing passed')
