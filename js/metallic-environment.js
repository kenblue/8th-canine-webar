;(function () {
  function create(renderer) {
    const width = 512
    const height = 256
    const pixels = new Uint8Array(width * height * 4)

    // 明暗分明的柔和反射带会随视角在金属表面移动；暗部仍有均匀填充。
    for (let y = 0; y < height; y++) {
      const latitude = (y + 0.5) / height * Math.PI
      for (let x = 0; x < width; x++) {
        const longitude = (x + 0.5) / width * Math.PI * 2
        const angleA = Math.atan2(Math.sin(longitude - 0.35), Math.cos(longitude - 0.35))
        const angleB = Math.atan2(Math.sin(longitude - 2.45), Math.cos(longitude - 2.45))
        const angleC = Math.atan2(Math.sin(longitude - 4.65), Math.cos(longitude - 4.65))
        const panelA = Math.exp(-0.5 * ((angleA / 0.26) ** 4 + ((latitude - 1.12) / 0.45) ** 4))
        const panelB = Math.exp(-0.5 * ((angleB / 0.38) ** 4 + ((latitude - 1.35) / 0.55) ** 4))
        const panelC = Math.exp(-0.5 * ((angleC / 0.3) ** 4 + ((latitude - 1.0) / 0.46) ** 4))
        const overhead = Math.exp(-0.5 * ((latitude - 0.28) / 0.3) ** 2)
        const brightness = Math.min(1, 0.55 + 0.4 * panelA + 0.3 * panelB + 0.34 * panelC + 0.08 * overhead)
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
        const previousOnBeforeCompile = material.onBeforeCompile
        material.onBeforeCompile = function (shader, renderer) {
          previousOnBeforeCompile?.call(this, shader, renderer)
          const marker = '#include <lights_fragment_maps>'
          if (!shader.fragmentShader.includes(marker)) {
            throw new Error('当前 Three.js 版本无法限制金属纹身的环境反射范围')
          }
          shader.fragmentShader = shader.fragmentShader.replace(marker, `${marker}
            // 金属度贴图的 B 通道为 0 的毛发保留原有光照。
            #ifdef USE_ENVMAP
              float tattooReflectionMask = smoothstep(0.15, 0.8, metalnessFactor);
              #ifdef RE_IndirectDiffuse
                iblIrradiance *= tattooReflectionMask;
              #endif
              #ifdef RE_IndirectSpecular
                // 只增强金属反射中的亮带，保留暗部亮度。
                radiance += max(radiance - vec3(0.5), vec3(0.0)) * 0.7;
                radiance *= tattooReflectionMask;
              #endif
            #endif`)
        }
        material.envMap = texture
        material.envMapIntensity = 1.7
        material.needsUpdate = true
      }
    })
  }

  window.CANINE_METALLIC_ENVIRONMENT = {create, apply}
})()
