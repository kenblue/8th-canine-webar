const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const {test} = require('node:test')

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8')
const urls = source.match(/^const MODEL_URL.*\r?\nconst MODEL_FALLBACK_URL.*\r?\n/m)[0]
const loader = source.slice(source.indexOf('  function loadModelFrom(url) {'), source.indexOf('  const fullWindowCanvasModule'))

test('COS model falls back to the GitHub copy on load failure', async () => {
  const requested = []
  const display = {beginFile() {}, endFile() {}, setProgress() {}}
  class GLTFLoader {
    load(url, onLoad, onProgress, onError) {
      requested.push(url)
      if (url.startsWith('https://')) onError(new Error('network error'))
      else onLoad({scene: 'fallback model'})
    }
  }
  const context = {
    window: {THREE: {GLTFLoader}, CANINE_LOADING_DISPLAY: display},
    THREE: {GLTFLoader},
    console: {warn() {}},
    updateLoadingProgress() {},
  }
  const result = await vm.runInNewContext(`${urls}\nlet modelLoadPercent = 0;\n${loader}\nloadModel()`, context)
  assert.equal(result.scene, 'fallback model')
  assert.equal(requested.length, 2)
  assert.match(requested[0], /^https:\/\/canine-ar-models-1563892613\.cos\.ap-guangzhou\.myqcloud\.com\//)
  assert.equal(requested[1], 'Masculine_Canine_CurrentPose_Breathing_20261216_232658.glb')
})
