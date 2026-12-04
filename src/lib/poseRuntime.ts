// Keep the JS bindings, WASM loader and binary on the same immutable release.
const root = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21'
const model = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'

export async function loadPoseRuntime(cpuOnly = false) {
  const { PoseLandmarker, FilesetResolver } = await import(/* webpackIgnore: true */ `${root}/vision_bundle.mjs`)
  const files = await FilesetResolver.forVisionTasks(`${root}/wasm`)
  const portable = {
    wasmLoaderPath: `${root}/wasm/vision_wasm_nosimd_internal.js`,
    wasmBinaryPath: `${root}/wasm/vision_wasm_nosimd_internal.wasm`,
  }
  const create = (assets: typeof portable, delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(assets, { baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numPoses: 1 })
  if (!cpuOnly) {
    try { return { detector: await create(files, 'GPU'), cpuOnly: false } }
    catch { /* Retry with the CPU delegate. */ }
  }
  try { return { detector: await create(files, 'CPU'), cpuOnly: true } }
  catch (error) {
    if (files.wasmBinaryPath === portable.wasmBinaryPath) throw error
    return { detector: await create(portable, 'CPU'), cpuOnly: true }
  }
}
