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
  const breathingClip = {
    name: 'Breathing',
    tracks: [
      {name: 'Body.morphTargetInfluences', values: new Float32Array([0, 1, 0])},
      {name: 'Hips.position', values: new Float32Array([0, 1, 0])},
    ],
    clone() {
      return {...this, tracks: this.tracks.map(track => ({...track, values: track.values.slice()}))}
    },
  }
  const scene = new Group()
  const status = {textContent: ''}
  const elements = {
    canvas: {width: 0, height: 0},
    status,
    'status-dot': {classList: {toggle() {}}},
    retry: {addEventListener() {}},
  }
  const THREE = {
    Group, Vector3: Vector, Quaternion,
    AmbientLight: class {},
    GLTFLoader: class {load(_url, onLoad) { onLoad({scene: new Group(), animations: [breathingClip]}) }},
    AnimationMixer: class {
      clipAction(clip) {
        assert.equal(clip.name, 'Breathing')
        assert.equal(clip.tracks[0].values[1], 6, 'breathing morph should be visible in AR')
        assert.equal(clip.tracks[1].values[1], 1, 'position tracks should retain their authored values')
        assert.equal(breathingClip.tracks[0].values[1], 1, 'source clip should remain unchanged')
        return {play() {}}
      }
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
    addCameraPipelineModules(modules) {
      trackingModule = modules.find(m => m.name === 'canine-image-tracking')
      renderModule = modules.find(m => m.name === 'canine-render-update')
      assert.ok(modules.indexOf(renderModule) < modules.findIndex(m => m.name === 'threejsrenderer'))
    },
    run() { trackingModule.onStart() },
  }
  const window = {
    XR8, THREE, isSecureContext: true, innerWidth: 640, innerHeight: 480,
    addEventListener() {}, requestAnimationFrame() {}, location: {reload() {}},
  }
  const context = {window, document: {getElementById: id => elements[id]}, XR8, THREE,
    navigator: {mediaDevices: {getUserMedia() {}}},
    fetch: async () => ({ok: true, json: async () => ({})}),
    performance: {now: () => time}, console}
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'model-animation.js'), 'utf8'), context)
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8'), context)
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(trackingModule, 'tracking module should start')
  assert.ok(renderModule, 'render update module should start')
  const anchor = scene.children.find(child => child instanceof Group)
  const event = x => ({detail: {position: {x, y: 0, z: 0}, rotation: {x: 0, y: 0, z: 0, w: 1}, scaledWidth: 1, scaledHeight: 1}})
  const emit = (name, data) => trackingModule.listeners.find(l => l.event === name).process(data)

  emit('reality.imagefound', event(0))
  assert.equal(anchor.visible, true)
  time = 20
  emit('reality.imageupdated', event(10))
  renderModule.onRender()
  const beforeLoss = anchor.position.x
  time = 30
  emit('reality.imagelost')
  time = 500
  renderModule.onRender()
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
