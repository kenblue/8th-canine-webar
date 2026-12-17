const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

let click
let pointerdown
let time = 0
let visible = false
let expanded = 'false'
const gearClasses = new Set()
const timers = new Map()
let nextTimerId = 0
const advance = ms => {
  time += ms
  for (const [id, timer] of [...timers]) {
    if (timer.at <= time) { timers.delete(id); timer.callback() }
  }
}
const gear = {
  style: {bottom: ''},
  offsetHeight: 42,
  classList: {
    contains: name => gearClasses.has(name),
    add: name => gearClasses.add(name),
    remove: name => gearClasses.delete(name),
  },
  contains(target) { return target === gear },
  addEventListener(name, callback) { if (name === 'click') click = callback },
  setAttribute(name, value) { if (name === 'aria-expanded') expanded = value },
}
const panel = {getBoundingClientRect: () => ({top: 600})}
const document = {
  getElementById: id => id === 'settings-gear' ? gear : panel,
  addEventListener(name, callback) { if (name === 'pointerdown') pointerdown = callback },
  body: {classList: {contains: () => visible, toggle(name) {
    assert.equal(name, 'ui-visible')
    visible = !visible
    return visible
  }}},
}
const window = {
  innerHeight: 800,
  addEventListener() {},
  setTimeout(callback, ms) { const id = ++nextTimerId; timers.set(id, {callback, at: time + ms}); return id },
  clearTimeout(id) { timers.delete(id) },
}
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-toggle.js'), 'utf8'), {document, window, performance: {now: () => time}})

for (let i = 0; i < 9; i++) { advance(100); click() }
assert.equal(visible, false)
assert.equal(gearClasses.has('revealed'), false)
advance(100)
click()
assert.equal(gearClasses.has('revealed'), true, 'ten hidden-button taps should reveal the gear')
assert.equal(visible, false, 'revealing the gear should not reveal the controls')
for (let i = 0; i < 9; i++) { advance(100); click() }
assert.equal(visible, false)
advance(100)
click()
assert.equal(visible, true)
assert.equal(expanded, 'true')
assert.equal(gear.style.bottom, '212px', 'gear should move above the panel')
advance(10001)
assert.equal(gearClasses.has('revealed'), false, 'gear should hide after ten seconds without a tap')
assert.equal(visible, true, 'hiding the gear should leave the controls unchanged')
for (let i = 0; i < 10; i++) { advance(100); click() }
assert.equal(gearClasses.has('revealed'), true, 'transparent button should still work above the panel')
for (let i = 0; i < 10; i++) { advance(100); click() }
assert.equal(visible, false)
assert.equal(expanded, 'false')
assert.equal(gear.style.bottom, '', 'gear should return to the bottom corner')
for (let i = 0; i < 5; i++) { advance(100); click() }
pointerdown({target: {}})
for (let i = 0; i < 9; i++) { advance(100); click() }
assert.equal(visible, false, 'clicking elsewhere should reset the sequence')
advance(3100)
click()
assert.equal(visible, false, 'a long gap should reset the sequence')
console.log('hidden gear and ten-tap UI toggle passed')
