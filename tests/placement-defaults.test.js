const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {test} = require('node:test')

test('new placement defaults apply even when an older setting was saved', () => {
  const saved = new Map([['8th-canine-placement-v3', JSON.stringify({x: 0, y: 0.07, z: 0.41, scale: 0.85, rx: 0, ry: 0, rz: 0})]])
  const window = {}
  const localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  }
  const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'placement-config.js'), 'utf8')
  vm.runInNewContext(source, {window, localStorage, console})

  const config = window.CANINE_PLACEMENT_CONFIG
  const expected = {x: 0, y: 0.31, z: 0.05, scale: 1.04, rx: 90, ry: 0, rz: 0}
  assert.equal(config.storageKey, '8th-canine-placement-v4')
  assert.deepEqual({...config.read()}, expected)
  assert.deepEqual({...config.defaults}, expected)
  assert.ok(saved.has('8th-canine-placement-v3'), 'the older saved placement remains untouched')
})
