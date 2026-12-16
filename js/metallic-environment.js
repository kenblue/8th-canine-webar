;(function () {
  function create(renderer) {
    const width = 128
    const height = 64
    const pixels = new Uint8Array(width * height * 4)

    // 柔和的全向环境反射：给金属提供可反射的亮度，不在场景里放灯。
    for (let y = 0; y < height; y++) {
      const latitude = (y + 0.5) / height * Math.PI
      for (let x = 0; x < width; x++) {
        const longitude = (x + 0.5) / width * Math.PI * 2
        const angleA = Math.atan2(Math.sin(longitude - 0.7), Math.cos(longitude - 0.7))
        const angleB = Math.atan2(Math.sin(longitude - 3.8), Math.cos(longitude - 3.8))
        const panelA = Math.exp(-0.5 * ((angleA / 0.62) ** 2 + ((latitude - 1.1) / 0.5) ** 2))
        const panelB = Math.exp(-0.5 * ((angleB / 0.9) ** 2 + ((latitude - 1.25) / 0.7) ** 2))
        const overhead = Math.exp(-0.5 * ((latitude - 0.25) / 0.4) ** 2)
        const brightness = Math.min(1, 0.78 + 0.13 * panelA + 0.08 * panelB + 0.05 * overhead)
        const value = Math.round(brightness * 255)
        const offset = (y * width + x) * 4
        pixels[offset] = value
        pixels[offset + 1] = value
        pixels[offset + 2] = value
        pixels[offset + 3] = 255
      }
    }

    const source = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat)
    source.mapping = THREE.EquirectangularReflectionMapping
    source.encoding = THREE.sRGBEncoding
    source.needsUpdate = true
    const generator = new THREE.PMREMGenerator(renderer)
    const target = generator.fromEquirectangular(source)
    generator.dispose()
    source.dispose()
    return target
  }

  function apply(model, texture) {
    model.traverse((node) => {
      if (!node.isMesh) return
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      for (const material of materials) {
        if (!material?.isMeshStandardMaterial || !material.metalnessMap) continue
        material.envMap = texture
        material.envMapIntensity = 1.35
        material.needsUpdate = true
      }
    })
  }

  window.CANINE_METALLIC_ENVIRONMENT = {create, apply}
})()
