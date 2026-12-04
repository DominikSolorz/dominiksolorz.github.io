'use strict';
let ready;
function initialize() {
  if (ready) return ready;
  ready = (async () => {
    self.exports = {};
    importScripts('./vendor/vision_bundle.js');
    const { FilesetResolver, FaceLandmarker } = self.exports;
    const wasm = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', self.location).href);
    return FaceLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: new URL('./vendor/face_landmarker.task', self.location).href, delegate: 'CPU' },
      runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true,
      minFaceDetectionConfidence: .6, minFacePresenceConfidence: .6, minTrackingConfidence: .55,
    });
  })();
  return ready;
}
self.onmessage = async ({ data }) => {
  const { type, frame, time } = data;
  try {
    const detector = await initialize();
    if (type === 'init') { self.postMessage({ type: 'ready' }); return; }
    if (type !== 'frame' || !frame || !Number.isFinite(time)) return;
    const results = detector.detectForVideo(frame, time);
    const group = results.faceBlendshapes;
    let scores = null;
    if (group?.length === 1) {
      const byName = new Map(group[0].categories.map(({ categoryName, score }) => [categoryName, score]));
      scores = { leftEye: byName.get('eyeBlinkLeft'), rightEye: byName.get('eyeBlinkRight'), jaw: byName.get('jawOpen') };
    }
    self.postMessage({ type: 'score', time, scores, faces: group?.length ?? 0 });
  } catch (error) {
    self.postMessage({ type: 'failure', message: error.message });
  } finally { frame?.close(); }
};
