const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {test} = require('node:test')

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
const waitForXrSource = source.slice(source.indexOf('  function waitForXr() {'), source.indexOf('  async function loadTrackingChunk() {'))

function makeHarness() {
  let timeout
  let poll
  const cleared = []
  const listeners = new Map()
  const script = {dataset: {loaded: 'true'}, addEventListener(name, callback) { listeners.set(`script:${name}`, callback) }, removeEventListener(name) { listeners.delete(`script:${name}`) }}
  const window = {
    CANINE_LOADING_DISPLAY: {setStage() {}},
    addEventListener(name, callback) { listeners.set(name, callback) },
    removeEventListener(name) { listeners.delete(name) },
    setTimeout(callback) { timeout = callback; return 1 },
    clearTimeout(id) { cleared.push(id) },
    setInterval(callback) { poll = callback; return 2 },
    clearInterval(id) { cleared.push(id) },
  }
  const document = {getElementById: () => script}
  const wait = () => vm.runInNewContext(`${waitForXrSource}\nwaitForXr()`, {window, document, XR_CORE_URL: 'external/xr/xr.js'})
  return {window, wait, timeout: () => timeout(), poll: () => poll(), cleared, listeners}
}

test('XR readiness polling recovers when the ready event was missed', async () => {
  const harness = makeHarness()
  const ready = harness.wait()
  harness.window.XR8 = {loadChunk() {}}
  harness.poll()
  await ready
  assert.deepEqual(harness.cleared, [1, 2])
  assert.equal(harness.listeners.has('xrloaded'), false)
})

test('XR initialization still reports a file-specific timeout', async () => {
  const harness = makeHarness()
  const ready = harness.wait()
  harness.timeout()
  await assert.rejects(ready, /文件加载超时：external\/xr\/xr\.js（初始化未完成）/)
})
