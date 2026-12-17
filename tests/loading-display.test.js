const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]
const elements = Object.fromEntries(['load-phrase', 'load-traffic', 'load-current-file', 'load-traffic-total'].map(id => [id, {textContent: '', hidden: false}]))
const intervals = new Map()
let nextInterval = 0
let resources = []
let observer
class MutationObserver {
  constructor(callback) { this.callback = callback; observer = this }
  observe() {}
  disconnect() { this.disconnected = true }
}
const window = {
  setInterval(callback) { const id = ++nextInterval; intervals.set(id, callback); return id },
  clearInterval(id) { intervals.delete(id) },
}
const document = {
  baseURI: 'https://example.com/8th-canine-webar/',
  documentElement: {},
  getElementById: id => elements[id],
}
const performance = {
  setResourceTimingBufferSize() {},
  getEntriesByType: type => type === 'navigation' ? [{transferSize: 1000}] : resources,
}
vm.runInNewContext(script, {window, document, performance, MutationObserver, URL, Map, Math})

const display = window.CANINE_LOADING_DISPLAY
assert.ok(display)
display.beginFile('model.glb')
assert.equal(elements['load-current-file'].textContent, '当前下载：model.glb')
display.setProgress('model.glb', 1500000)
assert.equal(elements['load-traffic-total'].textContent, '累计下载约 1.50 MB')
resources = [{name: new URL('model.glb', document.baseURI).href, transferSize: 1500000}]
intervals.get(2)()
assert.equal(elements['load-traffic-total'].textContent, '累计下载约 1.50 MB', 'completed resource must not be counted twice')
display.setStage('xr-tracking.js 处理中')
display.endFile('model.glb')
assert.match(elements['load-current-file'].textContent, /^当前阶段：xr-tracking\.js 处理中（\d+秒）$/)
display.stop()
assert.equal(elements['load-phrase'].hidden, true)
assert.equal(elements['load-traffic'].hidden, true)
assert.equal(observer.disconnected, true)
assert.equal(intervals.size, 0)
