const TARGET_JSON = 'image-targets/namecard.json'
const MODEL_URL = 'https://canine-ar-models-1563892613.cos.ap-guangzhou.myqcloud.com/Masculine_Canine_CurrentPose_Breathing_20261216_232658.glb'
const MODEL_FALLBACK_URL = 'Masculine_Canine_CurrentPose_Breathing_20261216_232658.glb'
const XR_CORE_URL = 'external/xr/xr.js'
const XR_CORE_COS_URL = 'https://canine-ar-models-1563892613.cos.ap-guangzhou.myqcloud.com/xr.js'
const XR_TRACKING_URL = 'external/xr/xr-tracking.js'
const XR_TRACKING_COS_URL = 'https://canine-ar-models-1563892613.cos.ap-guangzhou.myqcloud.com/xr-tracking.js'
const POSE_SMOOTHING = {
  positionResponse: 14,
  rotationResponse: 9,
  scaleResponse: 12,
}
const TARGET_LOSS_HOLD_MS = 1000
const MODEL_PLACEMENT = window.CANINE_PLACEMENT_CONFIG?.read() || {
  x: 0, y: 0.31, z: 0.05, scale: 1.04, rx: 90, ry: 0, rz: 0,
}

;(function () {
  const canvas = document.getElementById('canvas')
  const statusEl = document.getElementById('status')
  const statusDot = document.getElementById('status-dot')
  const retryButton = document.getElementById('retry')
  const preloader = document.getElementById('preloader')
  const loadPercentEl = document.getElementById('load-percent')
  const loadErrorEl = document.getElementById('load-error')
  const loadErrorTextEl = document.getElementById('load-error-text')
  const loadRetryButton = document.getElementById('load-retry')
  let targetAnchor = null
  let modelRoot = null
  let metallicEnvironmentTarget = null
  let modelReady = false
  let modelMixer = null
  let lastModelFrameTime = 0
  let modelLoadPercent = 0
  let preloadedGltf = null
  let targetDataReady = false
  let engineReady = false
  let sceneReady = false
  let enteringAr = false
  let renderedVideoFrames = 0
  let cameraHasVideo = false
  let targetVisible = false
  let targetLostAt = null
  let xrStarted = false
  let targetPose = null
  let poseInitialized = false
  let lastPoseFrameTime = 0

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
    window.CANINE_LOADING_DISPLAY?.stop()
    if (!preloader.hidden) {
      loadErrorTextEl.textContent = message
      loadErrorEl.hidden = false
    }
  }

  function updateLoadingProgress() {
    if (preloader.hidden || enteringAr) return
    const percent = Math.min(100, Math.floor(
      (targetDataReady ? 10 : 0) +
      (engineReady ? 10 : 0) +
      modelLoadPercent * .7 +
      (sceneReady ? 5 : 0) +
      (cameraHasVideo ? 5 : 0)
    ))
    loadPercentEl.textContent = `${percent}%`
  }

  function finishPreload() {
    if (enteringAr || !targetDataReady || !engineReady || !modelReady || !sceneReady || !cameraHasVideo || renderedVideoFrames < 2) return
    enteringAr = true
    window.CANINE_LOADING_DISPLAY?.stop()
    loadPercentEl.textContent = '100%'
    // 先让摄像头画面至少完成两帧渲染，再揭开载入页。
    requestAnimationFrame(() => requestAnimationFrame(() => {
      preloader.classList.add('entering')
      window.setTimeout(() => {
        preloader.hidden = true
        window.CANINE_SCAN_PROMPT?.start()
      }, 1450)
    }))
  }

  function syncCanvasSize() {
    const width = window.innerWidth
    const height = window.innerHeight
    if (canvas.width === width && canvas.height === height) return
    canvas.width = width
    canvas.height = height
  }

  function updateTarget(detail) {
    if (!targetAnchor || !modelRoot || !targetPose) return
    const now = performance.now()
    // 短暂丢追后保留当前姿态，让恢复时从原位置平滑接到新姿态。
    if (targetLostAt !== null) {
      if (now - targetLostAt >= TARGET_LOSS_HOLD_MS) poseInitialized = false
      targetLostAt = null
      lastPoseFrameTime = now
    }
    const {position, rotation, scale = 1, scaledWidth = 1, scaledHeight = 1} = detail
    const targetSize = Math.min(scaledWidth, scaledHeight)
    targetPose.position.copy(position)
    targetPose.quaternion.copy(rotation).normalize()
    targetPose.scale = scale
    targetPose.modelPosition.set(
      MODEL_PLACEMENT.x * scaledWidth,
      MODEL_PLACEMENT.y * scaledHeight,
      MODEL_PLACEMENT.z * targetSize
    )
    targetPose.modelScale = MODEL_PLACEMENT.scale * targetSize

    // 首帧立即贴合，后续姿态则在每个渲染帧中连续插值。
    if (!poseInitialized) {
      targetAnchor.position.copy(targetPose.position)
      targetAnchor.quaternion.copy(targetPose.quaternion)
      targetAnchor.scale.setScalar(targetPose.scale)
      modelRoot.position.copy(targetPose.modelPosition)
      modelRoot.scale.setScalar(targetPose.modelScale)
      poseInitialized = true
      lastPoseFrameTime = now
    }

    targetAnchor.visible = true
    modelRoot.rotation.set(
      THREE.MathUtils.degToRad(MODEL_PLACEMENT.rx),
      THREE.MathUtils.degToRad(MODEL_PLACEMENT.ry),
      THREE.MathUtils.degToRad(MODEL_PLACEMENT.rz)
    )
    targetVisible = true
    window.CANINE_SCAN_PROMPT?.found()
    setStatus('已识别图卡 · 模型已显示', 'live')
  }

  function advanceModelAnimation() {
    const frameTime = performance.now()
    if (modelMixer) {
      modelMixer.update(Math.max(0, (frameTime - lastModelFrameTime) / 1000))
      lastModelFrameTime = frameTime
    }
  }

  function smoothTargetPose() {
    const frameTime = performance.now()
    if (targetLostAt !== null && frameTime - targetLostAt >= TARGET_LOSS_HOLD_MS) {
      targetLostAt = null
      poseInitialized = false
      if (targetAnchor) targetAnchor.visible = false
      setStatus('识别图已离开画面 · 请重新对准', 'live')
    }
    if (!targetVisible || !poseInitialized || !targetPose || !targetAnchor || !modelRoot) return

    const now = frameTime
    const deltaSeconds = Math.min(Math.max((now - lastPoseFrameTime) / 1000, 1 / 240), 0.1)
    lastPoseFrameTime = now
    const positionAlpha = 1 - Math.exp(-POSE_SMOOTHING.positionResponse * deltaSeconds)
    const rotationAlpha = 1 - Math.exp(-POSE_SMOOTHING.rotationResponse * deltaSeconds)
    const scaleAlpha = 1 - Math.exp(-POSE_SMOOTHING.scaleResponse * deltaSeconds)

    targetAnchor.position.lerp(targetPose.position, positionAlpha)
    targetAnchor.quaternion.slerp(targetPose.quaternion, rotationAlpha)
    const smoothedAnchorScale = THREE.MathUtils.lerp(targetAnchor.scale.x, targetPose.scale, scaleAlpha)
    targetAnchor.scale.setScalar(smoothedAnchorScale)
    modelRoot.position.lerp(targetPose.modelPosition, positionAlpha)
    const smoothedModelScale = THREE.MathUtils.lerp(modelRoot.scale.x, targetPose.modelScale, scaleAlpha)
    modelRoot.scale.setScalar(smoothedModelScale)
  }

  function loadModelFrom(url) {
    window.CANINE_LOADING_DISPLAY?.beginFile(url)
    return new Promise((resolve, reject) => {
      try {
        new THREE.GLTFLoader().load(
          url,
          (gltf) => {
            window.CANINE_LOADING_DISPLAY?.endFile(url)
            modelLoadPercent = 100
            updateLoadingProgress()
            resolve(gltf)
          },
          (progressEvent) => {
            window.CANINE_LOADING_DISPLAY?.setProgress(url, progressEvent.loaded)
            if (!progressEvent.total) return
            const nextPercent = Math.min(99, Math.round(progressEvent.loaded / progressEvent.total * 100))
            if (nextPercent === modelLoadPercent) return
            modelLoadPercent = nextPercent
            updateLoadingProgress()
          },
          (error) => {
            window.CANINE_LOADING_DISPLAY?.endFile(url)
            reject(error)
          }
        )
      } catch (error) {
        window.CANINE_LOADING_DISPLAY?.endFile(url)
        reject(error)
      }
    })
  }

  async function loadModel() {
    if (!window.THREE?.GLTFLoader) throw new Error('文件加载失败：https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js')
    try {
      return await loadModelFrom(MODEL_URL)
    } catch (cosError) {
      console.warn('COS 模型加载失败，改用 GitHub Pages 备用文件', cosError)
      try {
        return await loadModelFrom(MODEL_FALLBACK_URL)
      } catch (fallbackError) {
        throw new Error(`文件加载失败：${MODEL_URL}（${cosError?.message || cosError}）；备用文件 ${MODEL_FALLBACK_URL}（${fallbackError?.message || fallbackError}）`)
      }
    }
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

  // 动画与姿态插值在每次实际渲染前更新，避免追踪处理降频时动画也降速。
  const renderUpdateModule = {
    name: 'canine-render-update',
    onRender: () => {
      advanceModelAnimation()
      smoothTargetPose()
      if (cameraHasVideo && renderedVideoFrames < 2) {
        renderedVideoFrames++
        finishPreload()
      }
    },
  }

  const imageTrackingModule = {
    name: 'canine-image-tracking',
    onStart: () => {
      const {scene, renderer} = XR8.Threejs.xrScene()
      renderer.outputEncoding = THREE.sRGBEncoding
      metallicEnvironmentTarget?.dispose()
      metallicEnvironmentTarget = window.CANINE_METALLIC_ENVIRONMENT.create(renderer)
      targetAnchor = new THREE.Group()
      targetAnchor.visible = false
      // 烘焙阴影区域继续使用均匀环境光；金属纹身另用柔和的环境反射。
      scene.add(new THREE.AmbientLight(0xffffff, 1.6))
      modelRoot = new THREE.Group()
      targetPose = {
        position: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
        scale: 1,
        modelPosition: new THREE.Vector3(),
        modelScale: 1,
      }
      targetAnchor.add(modelRoot)
      scene.add(targetAnchor)
      const model = preloadedGltf.scene
      model.traverse((node) => {
        if (!node.isMesh) return
        node.frustumCulled = false
        if (node.material) node.material.needsUpdate = true
      })
      window.CANINE_METALLIC_ENVIRONMENT.apply(model, metallicEnvironmentTarget.texture)
      modelRoot.add(model)
      if (preloadedGltf.animations.length) {
        modelMixer = new THREE.AnimationMixer(model)
        modelMixer.clipAction(preloadedGltf.animations[0]).play()
        lastModelFrameTime = performance.now()
      }
      modelReady = true
      sceneReady = true
      window.CANINE_LOADING_DISPLAY?.setStage(cameraHasVideo ? '摄像头画面渲染' : '等待摄像头画面')
      updateLoadingProgress()
      finishPreload()
    },
    onCameraStatusChange: ({status, reason}) => {
      if (status === 'requesting') {
        window.CANINE_LOADING_DISPLAY?.setStage('等待摄像头授权')
        setStatus('请允许浏览器使用摄像头…')
      }
      else if (status === 'hasVideo') {
        cameraHasVideo = true
        window.CANINE_LOADING_DISPLAY?.setStage('摄像头画面渲染')
        setStatus('摄像头已启动 · 请对准识别图', 'live')
        updateLoadingProgress()
        finishPreload()
      }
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
        if (!targetVisible && targetLostAt === null) setStatus('摄像头已启动 · 请对准识别图', 'live')
      }},
      {event: 'reality.imagefound', process: ({detail}) => updateTarget(detail)},
      {event: 'reality.imageupdated', process: ({detail}) => updateTarget(detail)},
      {event: 'reality.imagelost', process: () => {
        if (!targetVisible) return
        targetVisible = false
        targetLostAt = performance.now()
        window.CANINE_SCAN_PROMPT?.lost()
        setStatus('暂时丢失识别图 · 保留模型 1 秒', 'live')
      }},
    ],
  }

  function waitForXr() {
    const script = document.getElementById('xr-engine-script')
    window.CANINE_LOADING_DISPLAY?.setStage(script?.dataset.fallback === 'true' ? 'xr.js GitHub 备用下载中' : 'xr.js 腾讯 COS 下载或初始化中')
    if (window.XR8?.loadChunk) return Promise.resolve()
    if (script?.dataset.failed === 'true') return Promise.reject(new Error(`文件加载失败：${XR_CORE_COS_URL}；备用文件 ${XR_CORE_URL}`))
    return new Promise((resolve, reject) => {
      let timeout
      let poll
      let fallbackTimer
      let settled = false
      const finish = (error) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        window.clearInterval(poll)
        window.clearTimeout(fallbackTimer)
        window.removeEventListener('xrloaded', checkReady)
        script?.removeEventListener('error', onError)
        if (error) reject(error)
        else resolve()
      }
      const checkReady = () => { if (window.XR8?.loadChunk) finish() }
      const onError = () => {
        if (script?.dataset.failed === 'true') finish(new Error(`文件加载失败：${XR_CORE_COS_URL}；备用文件 ${XR_CORE_URL}`))
        else window.CANINE_LOADING_DISPLAY?.setStage('xr.js GitHub 备用下载中')
      }
      window.addEventListener('xrloaded', checkReady)
      script?.addEventListener('error', onError)
      fallbackTimer = window.setTimeout(() => {
        if (window.XR8?.loadChunk || script?.dataset.fallback === 'true') return
        script.dataset.fallback = 'true'
        script.src = XR_CORE_URL
        window.CANINE_LOADING_DISPLAY?.setStage('xr.js GitHub 备用下载中')
      }, 30000)
      timeout = window.setTimeout(() => finish(new Error(`文件加载超时：${XR_CORE_COS_URL}；备用文件 ${XR_CORE_URL}（${script?.dataset.loaded === 'true' ? '初始化未完成' : '下载未完成'}）`)), 60000)
      poll = window.setInterval(checkReady, 250)
      checkReady()
    })
  }

  async function loadTrackingChunk() {
    const timeoutError = new Error(`文件加载超时：${XR_TRACKING_URL}`)
    let timeout
    const deadline = new Promise((_, reject) => {
      timeout = window.setTimeout(() => reject(timeoutError), 60000)
    })
    const sources = [XR_TRACKING_COS_URL, XR_TRACKING_URL]
    const errors = []
    try {
      for (const [index, source] of sources.entries()) {
        const label = index === 0 ? '腾讯 COS' : 'GitHub 备用'
        window.CANINE_LOADING_DISPLAY?.setStage(`xr-tracking.js ${label}处理中`)
        let sourceTimeout
        const sourceDeadline = index === 0
          ? new Promise((_, reject) => {
              sourceTimeout = window.setTimeout(() => reject(new Error('腾讯 COS 等待超过 30 秒')), 30000)
            })
          : deadline
        try {
          await Promise.race([XR8.loadChunk({name: 'slam', url: new URL(source, document.baseURI).href}), deadline, sourceDeadline])
          if (!XR8.XrController) throw new Error('追踪模块初始化未完成')
          return
        } catch (error) {
          if (error === timeoutError) throw error
          errors.push(`${label}：${error?.message || error}`)
          if (index === sources.length - 1) throw new Error(`文件加载失败：${XR_TRACKING_COS_URL}；备用文件 ${XR_TRACKING_URL}（${errors.join('；')}）`)
        } finally {
          window.clearTimeout(sourceTimeout)
        }
      }
    } finally {
      window.clearTimeout(timeout)
    }
  }

  async function loadTargetData() {
    let targetJson
    window.CANINE_LOADING_DISPLAY?.beginFile(TARGET_JSON)
    try {
      const response = await fetch(TARGET_JSON)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      targetJson = await response.json()
    } catch (error) {
      throw new Error(`文件加载失败：${TARGET_JSON}（${error?.message || error}）`)
    } finally {
      window.CANINE_LOADING_DISPLAY?.endFile(TARGET_JSON)
    }
    targetDataReady = true
    updateLoadingProgress()
    return targetJson
  }

  async function startApp() {
    if (xrStarted) return
    xrStarted = true
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('摄像头只能在 localhost 或 HTTPS 页面中使用')
      if (!window.THREE) throw new Error('文件加载失败：https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js')
      if (!window.CANINE_METALLIC_ENVIRONMENT) throw new Error('文件加载失败：js/metallic-environment.js')
      const [targetJson, gltf] = await Promise.all([loadTargetData(), loadModel(), waitForXr().then(loadTrackingChunk)])
      preloadedGltf = gltf
      engineReady = true
      window.CANINE_LOADING_DISPLAY?.setStage('启动摄像头')
      updateLoadingProgress()
      XR8.XrController.configure({disableWorldTracking: true, imageTargetData: [targetJson]})
      XR8.addCameraPipelineModules([
        fullWindowCanvasModule,
        XR8.GlTextureRenderer.pipelineModule(),
        renderUpdateModule,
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
  loadRetryButton.addEventListener('click', () => window.location.reload())
  startApp()
})()
