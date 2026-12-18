const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {test} = require('node:test')

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
const waitForXrSource = source.slice(source.indexOf('  function waitForXr() {'), source.indexOf('  async function loadTrackingChunk() {'))

function makeHarness() {
  const timeouts = new Map()
  let poll
  const cleared = []
  const listeners = new Map()
  const script = {dataset: {loaded: 'true'}, src: '', addEventListener(name, callback) { listeners.set(`script:${name}`, callback) }, removeEventListener(name) { listeners.delete(`script:${name}`) }}
  const window = {
    CANINE_LOADING_DISPLAY: {setStage() {}},
    addEventListener(name, callback) { listeners.set(name, callback) },
    removeEventListener(name) { listeners.delete(name) },
    setTimeout(callback, delay) { timeouts.set(delay, callback); return delay },
    clearTimeout(id) { cleared.push(id) },
    setInterval(callback) { poll = callback; return 2 },
    clearInterval(id) { cleared.push(id) },
  }
  const document = {getElementById: () => script}
  const wait = () => vm.runInNewContext(`${waitForXrSource}\nwaitForXr()`, {window, document, XR_CORE_URL: 'external/xr/xr.js', XR_CORE_COS_URL: 'https://example.com/xr.js'})
  return {window, script, wait, timeout: () => timeouts.get(60000)(), fallback: () => timeouts.get(30000)(), poll: () => poll(), cleared, listeners}
}

test('XR readiness polling recovers when the ready event was missed', async () => {
  const harness = makeHarness()
  const ready = harness.wait()
  harness.window.XR8 = {loadChunk() {}}
  harness.poll()
  await ready
  assert.deepEqual(harness.cleared, [60000, 2, 30000])
  assert.equal(harness.listeners.has('xrloaded'), false)
})

test('XR initialization still reports a file-specific timeout', async () => {
  const harness = makeHarness()
  const ready = harness.wait()
  harness.timeout()
  await assert.rejects(ready, /文件加载超时：https:\/\/example\.com\/xr\.js；备用文件 external\/xr\/xr\.js（初始化未完成）/)
})

test('XR core switches from COS to GitHub after 30 seconds', async () => {
  const harness = makeHarness()
  const ready = harness.wait()
  harness.fallback()
  assert.equal(harness.script.src, 'external/xr/xr.js')
  assert.equal(harness.script.dataset.fallback, 'true')
  harness.window.XR8 = {loadChunk() {}}
  harness.poll()
  await ready
})
