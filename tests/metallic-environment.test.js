const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

let sourceTexture
class DataTexture {
  constructor(pixels, width, height) {
    Object.assign(this, {pixels, width, height})
    sourceTexture = this
  }
  dispose() { this.disposed = true }
}
class PMREMGenerator {
  fromEquirectangular(source) {
    assert.equal(source, sourceTexture)
    return {texture: {kind: 'soft environment'}}
  }
  dispose() { this.disposed = true }
}

const window = {}
const THREE = {
  DataTexture, PMREMGenerator,
  RGBAFormat: 1, EquirectangularReflectionMapping: 2, sRGBEncoding: 3,
}
vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '..', 'js', 'metallic-environment.js'), 'utf8'),
  {window, THREE, Math, Uint8Array}
)

const target = window.CANINE_METALLIC_ENVIRONMENT.create({})
assert.equal(sourceTexture.width, 512)
assert.equal(sourceTexture.height, 256)
let darkest = 255
let brightest = 0
for (let i = 0; i < sourceTexture.pixels.length; i += 4) {
  darkest = Math.min(darkest, sourceTexture.pixels[i])
  brightest = Math.max(brightest, sourceTexture.pixels[i])
}
assert.ok(darkest >= 140, 'environment fill should keep metal visible from all angles')
assert.ok(brightest - darkest >= 100, 'reflections should have enough contrast to move visibly')
assert.equal(sourceTexture.disposed, true)

const tattoo = {isMeshStandardMaterial: true, metalnessMap: {}, needsUpdate: false}
const fur = {isMeshStandardMaterial: true, metalnessMap: null, needsUpdate: false}
const model = {traverse(callback) { callback({isMesh: true, material: [tattoo, fur]}) }}
window.CANINE_METALLIC_ENVIRONMENT.apply(model, target.texture)
assert.equal(tattoo.envMap, target.texture)
assert.equal(tattoo.envMapIntensity, 1.7)
assert.equal(tattoo.needsUpdate, true)
const shader = {fragmentShader: '#include <lights_fragment_maps>'}
tattoo.onBeforeCompile(shader)
assert.match(shader.fragmentShader, /smoothstep\(0\.15, 0\.8, metalnessFactor\)/)
assert.match(shader.fragmentShader, /iblIrradiance \*= tattooReflectionMask/)
assert.match(shader.fragmentShader, /radiance \+= max\(radiance - vec3\(0\.5\), vec3\(0\.0\)\) \* 0\.7/)
assert.match(shader.fragmentShader, /radiance \*= tattooReflectionMask/)
assert.equal(fur.envMap, undefined)
assert.equal(fur.onBeforeCompile, undefined)
assert.equal(fur.needsUpdate, false)
