;(function () {
  const BREATHING_STRENGTH = 6

  function start(gltf, model) {
    const sourceClip = gltf.animations.find((clip) => clip.name === 'Breathing') || gltf.animations[0]
    if (!sourceClip) return null

    // 原始形变不足模型身高的 0.5%，在手机 AR 画面里几乎不可见。
    // 只放大 Breathing 的形变权重，不改骨骼、位置或原始 GLB 数据。
    const clip = sourceClip.name === 'Breathing' ? sourceClip.clone() : sourceClip
    if (clip !== sourceClip) {
      for (const track of clip.tracks) {
        if (!track.name.endsWith('.morphTargetInfluences')) continue
        for (let i = 0; i < track.values.length; i++) {
          track.values[i] *= BREATHING_STRENGTH
        }
      }
    }

    const mixer = new THREE.AnimationMixer(model)
    mixer.clipAction(clip).play()
    return mixer
  }

  window.CANINE_MODEL_ANIMATION = {start}
})()
