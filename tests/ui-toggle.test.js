const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

let click
let pointerdown
let time = 0
let visible = false
let expanded = 'false'
const gear = {
  style: {bottom: ''},
  offsetHeight: 42,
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
const window = {innerHeight: 800, addEventListener() {}}
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui-toggle.js'), 'utf8'), {document, window, performance: {now: () => time}})

for (let i = 0; i < 9; i++) { time += 100; click() }
assert.equal(visible, false)
time += 100
click()
assert.equal(visible, true)
assert.equal(expanded, 'true')
assert.equal(gear.style.bottom, '212px', 'gear should move above the panel')
for (let i = 0; i < 10; i++) { time += 100; click() }
assert.equal(visible, false)
assert.equal(expanded, 'false')
assert.equal(gear.style.bottom, '', 'gear should return to the bottom corner')
for (let i = 0; i < 5; i++) { time += 100; click() }
pointerdown({target: {}})
for (let i = 0; i < 9; i++) { time += 100; click() }
assert.equal(visible, false, 'clicking elsewhere should reset the sequence')
time += 3100
click()
assert.equal(visible, false, 'a long gap should reset the sequence')
console.log('ten-tap UI toggle passed')
