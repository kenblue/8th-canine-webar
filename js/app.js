const TARGET_JSON = 'image-targets/card.json'
const MODEL_URL = 'model.glb'

;(function () {
  const canvas = document.getElementById('canvas')
  const statusEl = document.getElementById('status')
  const statusDot = document.getElementById('status-dot')
  const retryButton = document.getElementById('retry')
  let targetAnchor = null
  let modelRoot = null
  let modelReady = false
  let targetVisible = false
  let xrStarted = false

  function setStatus(message, state = 'pending') {
    statusEl.textContent = message
    statusDot.classList.toggle('live', state === 'live')
    statusDot.classList.toggle('error', state === 'error')
  }

  function showError(error) {
    const message = error && error.message ? error.message : String(error)
    console.error(error)
    setStatus(`错误：${message}`, 'error')
    retryButton.hidden = false
  }

  function syncCanvasSize() {
    const width = window.innerWidth
    const height = window.innerHeight
    if (canvas.width === width && canvas.height === height) return
    canvas.width = width
    canvas.height = height
  }

  function updateTarget(detail) {
    if (!targetAnchor || !modelRoot) return
    const {position, rotation, scale = 1, scaledWidth = 1, scaledHeight = 1} = detail
    const targetSize = Math.min(scaledWidth, scaledHeight)
    targetAnchor.position.copy(position)
    targetAnchor.quaternion.copy(rotation)
    targetAnchor.scale.setScalar(scale)
    targetAnchor.visible = true
    // 沿用 MindAR demo 的默认摆放：X=-0.44、Z=0.41、缩放=0.5、Z 轴旋转=-90°。
    modelRoot.position.set(-0.44 * scaledWidth, 0, 0.41 * targetSize)
    modelRoot.rotation.set(0, 0, -Math.PI / 2)
    modelRoot.scale.setScalar(0.5 * targetSize)
    targetVisible = true
    setStatus(modelReady ? '已识别图卡 · 模型已显示' : '已识别图卡 · 正在加载模型…', 'live')
  }

  function loadModel() {
    if (!window.THREE?.GLTFLoader) {
      showError('GLTFLoader 未加载，请检查网络后重试')
      return
    }
    const loader = new THREE.GLTFLoader()
    loader.load(
      MODEL_URL,
      (gltf) => {
        const model = gltf.scene
        model.traverse((node) => {
          if (!node.isMesh) return
          node.frustumCulled = false
          if (node.material) node.material.needsUpdate = true
        })
        // 原模型有一个 X=2.5 的根节点偏移；与 MindAR demo 使用相同的校正。
        const translatedRoot = model.children.find((node) => Math.abs(node.position.x - 2.5) < 0.001)
        if (translatedRoot) translatedRoot.position.x -= 2.5
        else model.position.x -= 2.5
        modelRoot.add(model)
        modelReady = true
        setStatus(targetVisible ? '已识别图卡 · 模型已显示' : '摄像头已启动 · 请对准识别图', 'live')
      },
      undefined,
      (error) => showError(new Error(`模型加载失败：${error?.message || MODEL_URL}`))
    )
  }

  const fullWindowCanvasModule = {
    name: 'full-window-canvas',
    onAttach: () => {
      syncCanvasSize()
      window.addEventListener('resize', syncCanvasSize)
      window.visualViewport?.addEventListener('resize', syncCanvasSize)
    },
    onDeviceOrientationChange: () => window.requestAnimationFrame(syncCanvasSize),
    onDetach: () => {
      window.removeEventListener('resize', syncCanvasSize)
      window.visualViewport?.removeEventListener('resize', syncCanvasSize)
    },
  }

  const imageTrackingModule = {
    name: 'canine-image-tracking',
    onStart: () => {
      const {scene} = XR8.Threejs.xrScene()
      scene.add(new THREE.HemisphereLight(0xffffff, 0x40515a, 1.25))
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.15)
      keyLight.position.set(-1, 2, 3)
      scene.add(keyLight)
      targetAnchor = new THREE.Group()
      targetAnchor.visible = false
      modelRoot = new THREE.Group()
      targetAnchor.add(modelRoot)
      scene.add(targetAnchor)
      loadModel()
    },
    onCameraStatusChange: ({status, reason}) => {
      if (status === 'requesting') setStatus('请允许浏览器使用摄像头…')
      else if (status === 'hasVideo') setStatus(modelReady ? '摄像头已启动 · 请对准识别图' : '摄像头已启动 · 正在加载模型…', 'live')
      else if (status === 'failed') {
        const message = reason === 'DENY_CAMERA'
          ? '摄像头权限被拒绝，请在浏览器地址栏中允许后重试'
          : reason === 'NO_CAMERA'
            ? '没有找到可用摄像头'
            : `摄像头启动失败（${reason || 'UNKNOWN'}）`
        showError(message)
      }
    },
    onException: showError,
    listeners: [
      {event: 'reality.imagescanning', process: () => {
        if (!targetVisible) setStatus('摄像头已启动 · 请对准识别图', 'live')
      }},
      {event: 'reality.imagefound', process: ({detail}) => updateTarget(detail)},
      {event: 'reality.imageupdated', process: ({detail}) => updateTarget(detail)},
      {event: 'reality.imagelost', process: () => {
        targetVisible = false
        if (targetAnchor) targetAnchor.visible = false
        setStatus('识别图已离开画面 · 请重新对准', 'live')
      }},
    ],
  }

  async function onXrLoaded() {
    if (xrStarted) return
    xrStarted = true
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('摄像头只能在 localhost 或 HTTPS 页面中使用')
      if (!window.THREE) throw new Error('Three.js 未加载，请检查网络后重试')
      setStatus('正在读取识别图数据…')
      const response = await fetch(TARGET_JSON)
      if (!response.ok) throw new Error(`识别图数据读取失败（HTTP ${response.status}）`)
      const targetJson = await response.json()
      XR8.XrController.configure({disableWorldTracking: true, imageTargetData: [targetJson]})
      XR8.addCameraPipelineModules([
        fullWindowCanvasModule,
        XR8.GlTextureRenderer.pipelineModule(),
        XR8.Threejs.pipelineModule(),
        XR8.XrController.pipelineModule(),
        imageTrackingModule,
      ])
      setStatus('正在启动摄像头…')
      syncCanvasSize()
      XR8.run({canvas, allowedDevices: XR8.XrConfig.device().ANY})
    } catch (error) {
      showError(error)
    }
  }

  retryButton.addEventListener('click', () => window.location.reload())
  window.XR8 ? onXrLoaded() : window.addEventListener('xrloaded', onXrLoaded, {once: true})
})()
