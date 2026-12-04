'use strict';
let ready;
let guides;
function initialize() {
  if (ready) return ready;
  ready = (async () => {
    self.exports = {};
    importScripts('./vendor/vision_bundle.js');
    const { FilesetResolver, FaceLandmarker } = self.exports;
    const pack = edges => Uint16Array.from((edges || []).flatMap(edge => [edge.start, edge.end]));
    guides = {
      mesh: pack(FaceLandmarker.FACE_LANDMARKS_TESSELATION),
      accents: pack([
        ...(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL || []),
        ...(FaceLandmarker.FACE_LANDMARKS_LEFT_EYE || []),
        ...(FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE || []),
        ...(FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS || []),
        ...(FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS || []),
        ...(FaceLandmarker.FACE_LANDMARKS_LIPS || []),
      ]),
    };
    const wasm = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', self.location).href);
    return FaceLandmarker.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: new URL('./vendor/face_landmarker.task', self.location).href, delegate: 'CPU' },
      runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true,
      minFaceDetectionConfidence: .6, minFacePresenceConfidence: .6, minTrackingConfidence: .55,
    });
  })();
  return ready;
}
function reliableEyes(points, width, height) {
  const a = points?.[33], b = points?.[263], nose = points?.[1];
  if (!a || !b || !nose || ![a.x,a.y,a.z,b.x,b.y,b.z,nose.x,nose.y].every(Number.isFinite)) return false;
  const dx = (b.x-a.x)*width, dy = (b.y-a.y)*height;
  const span = Math.hypot(dx,dy);
  if (span < 26 || Math.abs(b.z-a.z)*width > span*.73) return false;
  const nearEdges = point => point.x < .025 || point.x > .975 || point.y < .025 || point.y > .975;
  if ([a,b,nose].some(nearEdges)) return false;
  const noseAlong = (((nose.x-a.x)*width)*dx + ((nose.y-a.y)*height)*dy)/(span*span);
  return noseAlong > .16 && noseAlong < .84;
}
self.onmessage = async ({ data }) => {
  const { type, frame, time, needMesh } = data;
  try {
    const detector = await initialize();
    if (type === 'init') { self.postMessage({ type: 'ready', guides }); return; }
    if (type !== 'frame' || !frame || !Number.isFinite(time)) return;
    const results = detector.detectForVideo(frame, time);
    const group = results.faceBlendshapes;
    let scores = null;
    if (group?.length === 1 && reliableEyes(results.faceLandmarks?.[0], frame.width, frame.height)) {
      const byName = new Map(group[0].categories.map(({ categoryName, score }) => [categoryName, score]));
      const points = results.faceLandmarks[0];
      const distance = (a,b) => Math.hypot((points[a].x-points[b].x)*frame.width,(points[a].y-points[b].y)*frame.height);
      const aperture = (upper, lower, cornerA, cornerB) => distance(upper,lower) / Math.max(1,distance(cornerA,cornerB));
      scores = { leftEye: byName.get('eyeBlinkLeft'), rightEye: byName.get('eyeBlinkRight'), jaw: byName.get('jawOpen'),
        leftAperture: aperture(386,374,362,263), rightAperture: aperture(159,145,33,133) };
    }
    const points = results.faceLandmarks?.[0];
    const mesh = needMesh && group?.length === 1 && points
      ? Float32Array.from(points.flatMap(({ x, y }) => [x, y])) : null;
    self.postMessage({ type: 'score', time, scores, faces: group?.length ?? 0, mesh }, mesh ? [mesh.buffer] : []);
  } catch (error) {
    self.postMessage({ type: 'failure', message: error.message });
  } finally { frame?.close(); }
};
