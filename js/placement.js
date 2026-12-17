;(function () {
  const MODEL_URL = 'https://canine-ar-models-1563892613.cos.ap-guangzhou.myqcloud.com/Masculine_Canine_CurrentPose_Breathing_20261216_232658.glb'
  const MODEL_FALLBACK_URL = 'Masculine_Canine_CurrentPose_Breathing_20261216_232658.glb'
  const config = window.CANINE_PLACEMENT_CONFIG
  const canvas = document.getElementById('preview')
  const controls = document.getElementById('controls')
  const status = document.getElementById('load-status')
  const savedNote = document.getElementById('saved-note')
  const fieldDefinitions = [
    ['x', '水平位置 X', -8, 8, 0.01, 2, ''],
    ['y', '垂直位置 Y', -8, 8, 0.01, 2, ''],
    ['z', '离开卡片 Z', -4, 8, 0.01, 2, ''],
    ['scale', '模型大小', 0.02, 5, 0.005, 3, '×'],
    ['rx', '旋转 X', -180, 180, 1, 0, '°'],
    ['ry', '旋转 Y', -180, 180, 1, 0, '°'],
    ['rz', '旋转 Z', -180, 180, 1, 0, '°'],
  ]
  let placement = config.read()
  const fields = {}
  const outputs = {}

  for (const [key, label, min, max, step] of fieldDefinitions) {
    const row = document.createElement('div')
    row.className = 'control'
    row.innerHTML = `<label for="field-${key}"><span>${label}</span><output id="out-${key}"></output></label><input id="field-${key}" type="range" min="${min}" max="${max}" step="${step}">`
    controls.appendChild(row)
    fields[key] = row.querySelector('input')
    outputs[key] = row.querySelector('output')
  }

  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputEncoding = THREE.sRGBEncoding
  const metallicEnvironmentTarget = window.CANINE_METALLIC_ENVIRONMENT.create(renderer)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 100)
  scene.add(new THREE.AmbientLight(0xffffff, 1.6))

  // 预览使用识别工具实际裁剪的 3:4 区域，与追踪坐标保持一致。
  const cardWidth = 3 / 4
  const targetSize = cardWidth
  let cardHeight = 1
  const cardTexture = new THREE.TextureLoader().load('image-targets/namecard_cropped.png', (texture) => {
    cardHeight = cardWidth * texture.image.height / texture.image.width
    card.scale.set(cardWidth, cardHeight, 1)
    border.scale.set(cardWidth, cardHeight, 1)
    card.visible = true
    border.visible = true
    applyPlacement()
  })
  cardTexture.encoding = THREE.sRGBEncoding
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({map: cardTexture, transparent: true, opacity: 0.72, side: THREE.DoubleSide})
  )
  card.visible = false
  scene.add(card)
  const border = new THREE.LineSegments(
    new THREE.EdgesGeometry(card.geometry),
    new THREE.LineBasicMaterial({color: 0x65efb5})
  )
  border.position.z = 0.002
  border.visible = false
  scene.add(border)

  const modelRoot = new THREE.Group()
  scene.add(modelRoot)

  function applyPlacement() {
    modelRoot.position.set(placement.x * cardWidth, placement.y * cardHeight, placement.z * targetSize)
    modelRoot.scale.setScalar(placement.scale * targetSize)
    modelRoot.rotation.set(
      THREE.MathUtils.degToRad(placement.rx),
      THREE.MathUtils.degToRad(placement.ry),
      THREE.MathUtils.degToRad(placement.rz)
    )
    for (const [key, , , , , decimals, suffix] of fieldDefinitions) {
      fields[key].value = placement[key]
      outputs[key].value = `${placement[key].toFixed(decimals)}${suffix}`
    }
  }

  for (const [key] of fieldDefinitions) {
    fields[key].addEventListener('input', () => {
      placement[key] = Number(fields[key].value)
      savedNote.textContent = '尚未保存'
      applyPlacement()
    })
  }

  let modelMixer = null
  function loadPlacementModel(url, isFallback = false) {
    new THREE.GLTFLoader().load(
      url,
      (gltf) => {
        const model = gltf.scene
        model.traverse((node) => {
          if (node.isMesh) node.frustumCulled = false
        })
        window.CANINE_METALLIC_ENVIRONMENT.apply(model, metallicEnvironmentTarget.texture)
        modelRoot.add(model)
        if (gltf.animations.length) {
          modelMixer = new THREE.AnimationMixer(model)
          modelMixer.clipAction(gltf.animations[0]).play()
        }
        status.textContent = isFallback ? '模型加载完成（备用源）' : '模型加载完成'
      },
      (event) => {
        if (!event.total) return
        status.textContent = `${isFallback ? '正在加载备用模型' : '正在加载模型'}… ${Math.min(99, Math.round(event.loaded / event.total * 100))}%`
      },
      (error) => {
        if (!isFallback) {
          console.warn('COS 模型加载失败，改用 GitHub Pages 备用文件', error)
          status.textContent = 'COS 模型加载失败，正在尝试备用文件…'
          loadPlacementModel(MODEL_FALLBACK_URL, true)
        } else {
          console.error(error)
          status.textContent = '模型加载失败：COS 与备用文件均不可用，请检查网络后刷新'
        }
      }
    )
  }
  loadPlacementModel(MODEL_URL)

  const animationClock = new THREE.Clock()
  let orbit = {theta: 0, phi: 0.12, radius: 3.1}
  let drag = null
  function applyOrbit() {
    const horizontalRadius = orbit.radius * Math.cos(orbit.phi)
    camera.position.set(
      horizontalRadius * Math.sin(orbit.theta),
      orbit.radius * Math.sin(orbit.phi),
      horizontalRadius * Math.cos(orbit.theta)
    )
    camera.lookAt(0, 0, 0.25)
  }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    drag = {x: event.clientX, y: event.clientY, theta: orbit.theta, phi: orbit.phi}
    canvas.classList.add('dragging')
    canvas.setPointerCapture?.(event.pointerId)
  })
  canvas.addEventListener('pointermove', (event) => {
    if (!drag) return
    orbit.theta = drag.theta - (event.clientX - drag.x) / canvas.clientWidth * Math.PI * 2
    orbit.phi = THREE.MathUtils.clamp(drag.phi + (event.clientY - drag.y) / canvas.clientHeight * Math.PI, -1.35, 1.35)
    applyOrbit()
  })
  const stopDrag = () => {
    drag = null
    canvas.classList.remove('dragging')
  }
  canvas.addEventListener('pointerup', stopDrag)
  canvas.addEventListener('pointercancel', stopDrag)

  function resize() {
    const width = window.innerWidth
    const height = window.innerHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('resize', resize)

  document.getElementById('reset').addEventListener('click', () => {
    placement = {...config.defaults}
    savedNote.textContent = '已恢复默认值，点击保存并应用后生效'
    applyPlacement()
  })
  document.getElementById('save').addEventListener('click', () => {
    try {
      placement = config.write(placement)
      savedNote.textContent = '已保存，正在返回 AR…'
      window.setTimeout(() => window.location.assign('./'), 250)
    } catch (error) {
      console.error(error)
      savedNote.textContent = '保存失败，浏览器可能禁止了本地存储'
    }
  })

  applyPlacement()
  applyOrbit()
  resize()
  renderer.setAnimationLoop(() => {
    const delta = animationClock.getDelta()
    if (modelMixer) modelMixer.update(delta)
    renderer.render(scene, camera)
  })
})()
