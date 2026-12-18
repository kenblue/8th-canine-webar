const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

class Vector {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, {x, y, z}) }
  copy(v) { Object.assign(this, v); return this }
  set(x, y, z) { Object.assign(this, {x, y, z}); return this }
  setScalar(v) { return this.set(v, v, v) }
  lerp(v, alpha) {
    for (const axis of ['x', 'y', 'z']) this[axis] += (v[axis] - this[axis]) * alpha
    return this
  }
}
class Quaternion {
  constructor() { Object.assign(this, {x: 0, y: 0, z: 0, w: 1}) }
  copy(q) { Object.assign(this, q); return this }
  normalize() { return this }
  slerp(q, alpha) {
    for (const axis of ['x', 'y', 'z', 'w']) this[axis] += (q[axis] - this[axis]) * alpha
    return this
  }
}
class Group {
  constructor() {
    this.position = new Vector()
    this.quaternion = new Quaternion()
    this.scale = new Vector(1, 1, 1)
    this.rotation = {set() {}}
    this.children = []
  }
  add(child) { this.children.push(child) }
  traverse(callback) {
    callback(this)
    for (const child of this.children) child.traverse?.(callback)
  }
}

async function main() {
  let time = 0
  let trackingModule
  let renderModule
  let animationTime = 0
  let chunkAttempts = 0
  const chunkUrls = []
  const promptEvents = []
  const scene = new Group()
  const status = {textContent: ''}
  const preloader = {hidden: false, classList: {add(value) { assert.equal(value, 'entering') }}}
  const elements = {
    canvas: {width: 0, height: 0},
    status,
    'status-dot': {classList: {toggle() {}}},
    retry: {addEventListener() {}},
    preloader,
    'load-percent': {textContent: ''},
    'load-error': {hidden: true},
    'load-error-text': {textContent: ''},
    'load-retry': {addEventListener() {}},
  }
  const THREE = {
    Group, Vector3: Vector, Quaternion,
    AmbientLight: class {},
    GLTFLoader: class {load(_url, onLoad) { onLoad({scene: new Group(), animations: [{name: 'Breathing'}]}) }},
    AnimationMixer: class {
      clipAction(clip) { assert.equal(clip.name, 'Breathing'); return {play() {}} }
      update(delta) { animationTime += delta }
    },
    sRGBEncoding: 1,
    MathUtils: {lerp: (a, b, t) => a + (b - a) * t, degToRad: v => v * Math.PI / 180},
  }
  const XR8 = {
    Threejs: {xrScene: () => ({scene, renderer: {}}), pipelineModule: () => ({name: 'threejsrenderer'})},
    GlTextureRenderer: {pipelineModule: () => ({})},
    XrController: {configure() {}, pipelineModule: () => ({})},
    XrConfig: {device: () => ({ANY: 'any'})},
    loadChunk: async ({name, url}) => {
      assert.equal(name, 'slam')
      assert.ok(url.includes('xr-tracking.js'))
      chunkAttempts++
      chunkUrls.push(url)
      if (chunkAttempts === 1) throw new Error('temporary COS failure')
    },
    addCameraPipelineModules(modules) {
      trackingModule = modules.find(m => m.name === 'canine-image-tracking')
      renderModule = modules.find(m => m.name === 'canine-render-update')
      assert.ok(modules.indexOf(renderModule) < modules.findIndex(m => m.name === 'threejsrenderer'))
    },
    run() { trackingModule.onStart() },
  }
  const window = {
    XR8, THREE, isSecureContext: true, innerWidth: 640, innerHeight: 480,
    CANINE_METALLIC_ENVIRONMENT: {create: () => ({texture: {}, dispose() {}}), apply() {}},
    CANINE_SCAN_PROMPT: {
      start: () => promptEvents.push('start'),
      found: () => promptEvents.push('found'),
      lost: () => promptEvents.push('lost'),
    },
    addEventListener() {}, requestAnimationFrame() {}, setTimeout(callback, ms) { if (ms < 2000) callback(); return 1 }, clearTimeout() {}, location: {reload() {}},
  }
  const context = {window, document: {getElementById: id => elements[id], baseURI: 'https://example.com/'}, XR8, THREE, URL,
    navigator: {mediaDevices: {getUserMedia() {}}},
    fetch: async () => ({ok: true, json: async () => ({})}),
    performance: {now: () => time}, requestAnimationFrame: callback => callback(), console}
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8'), context)
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(trackingModule, 'tracking module should start')
  assert.equal(chunkAttempts, 2, 'tracking should fall back after a COS failure')
  assert.match(chunkUrls[0], /myqcloud\.com\/xr-tracking\.js$/)
  assert.match(chunkUrls[1], /example\.com\/external\/xr\/xr-tracking\.js$/)
  assert.ok(renderModule, 'render update module should start')
  assert.equal(elements['load-percent'].textContent, '95%', 'model and target should load before camera starts')
  trackingModule.onCameraStatusChange({status: 'hasVideo'})
  assert.equal(preloader.hidden, false, 'loader should wait for rendered camera frames')
  const anchor = scene.children.find(child => child instanceof Group)
  const event = x => ({detail: {position: {x, y: 0, z: 0}, rotation: {x: 0, y: 0, z: 0, w: 1}, scaledWidth: 1, scaledHeight: 1}})
  const emit = (name, data) => trackingModule.listeners.find(l => l.event === name).process(data)

  emit('reality.imagefound', event(0))
  assert.equal(promptEvents.at(-1), 'found')
  assert.equal(anchor.visible, true)
  time = 20
  emit('reality.imageupdated', event(10))
  renderModule.onRender()
  assert.equal(preloader.hidden, false, 'loader should remain after one camera frame')
  const beforeLoss = anchor.position.x
  time = 30
  emit('reality.imagelost')
  assert.equal(promptEvents.at(-1), 'lost')
  time = 500
  renderModule.onRender()
  assert.equal(elements['load-percent'].textContent, '100%')
  assert.equal(preloader.hidden, true, 'loader should leave after two camera frames')
  assert.ok(promptEvents.includes('start'), 'prompt countdown should start when AR becomes visible')
  assert.ok(Math.abs(animationTime - 0.5) < 1e-6, 'Breathing should advance by real elapsed time during tracking loss')
  assert.equal(anchor.visible, true, 'model should remain visible during the hold')
  assert.equal(anchor.position.x, beforeLoss, 'pose should freeze during loss')
  time = 600
  emit('reality.imagefound', event(20))
  assert.equal(anchor.position.x, beforeLoss, 'reacquisition should not snap')
  time = 616
  renderModule.onRender()
  assert.ok(anchor.position.x > beforeLoss && anchor.position.x < 20, 'reacquisition should interpolate')
  time = 700
  emit('reality.imagelost')
  time = 800
  emit('reality.imagelost')
  time = 1699
  renderModule.onRender()
  assert.equal(anchor.visible, true)
  time = 1700
  renderModule.onRender()
  assert.equal(anchor.visible, false, 'model should disappear after one second')
  time = 1800
  emit('reality.imagefound', event(30))
  assert.equal(anchor.visible, true)
  assert.equal(anchor.position.x, 30, 'reacquisition after timeout should initialize at the new pose')
  console.log('tracking hold lifecycle passed')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
