const profiles = Object.freeze({
  blink: { close: 0.62, open: 0.28, min: 32, max: 550 },
  mouth: { close: 0.44, open: 0.20, min: 110, max: 15000 },
});

export function createFaceCounter({ maxGapMs = 250 } = {}) {
  let last = null;
  let visible = false;
  let eyeBaseline = null, baselineSamples = 0;
  const gestures = Object.fromEntries(Object.keys(profiles).map(name => [name, { count: 0, armed: false, highAt: null, active: false }]));
  function interrupt() {
    visible = false;
    eyeBaseline = null;
    baselineSamples = 0;
    for (const gesture of Object.values(gestures)) {
      gesture.armed = false;
      gesture.active = false;
      gesture.highAt = null;
    }
  }
  function snapshot() {
    return { visible, blinks: gestures.blink.count, mouthOpens: gestures.mouth.count,
      eyes: !visible ? 'unknown' : gestures.blink.active ? 'closed' : 'open',
      mouth: !visible ? 'unknown' : gestures.mouth.active ? 'open' : 'closed' };
  }
  function keepScore(name, score, timestamp) {
    const gesture = gestures[name], limits = profiles[name];
    if (score >= limits.close) {
      if (!gesture.active) {
        gesture.active = true;
        if (gesture.armed) gesture.highAt = timestamp;
      }
    } else if (score <= limits.open) {
      if (gesture.highAt !== null) {
        const duration = timestamp - gesture.highAt;
        if (duration >= limits.min && duration <= limits.max) gesture.count++;
      }
      gesture.active = false;
      gesture.highAt = null;
      gesture.armed = true;
    }
  }
  function sample(timestamp, scores) {
    if (!Number.isFinite(timestamp) || (last !== null && timestamp <= last)) return snapshot();
    if (last !== null && timestamp - last > maxGapMs) interrupt();
    last = timestamp;
    const valid = value => Number.isFinite(value) && value >= 0 && value <= 1;
    if (!scores || ![scores.leftEye, scores.rightEye, scores.jaw].every(valid)) {
      interrupt();
      return snapshot();
    }
    visible = true;
    // Both eyes must close for a blink. A wink is not counted as a blink.
    const rawBlink = Math.min(scores.leftEye, scores.rightEye);
    const aperture = [scores.leftAperture, scores.rightAperture];
    let blink = rawBlink;
    if (aperture.every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      if (eyeBaseline && baselineSamples >= 5) {
        const closed = aperture.map((value, i) => 1 - value / eyeBaseline[i]);
        const closure = Math.min(...closed);
        if (closure >= .34 || (closure >= .22 && rawBlink >= .16)) blink = Math.max(rawBlink, .70);
        else if (Math.max(...closed) <= .11 && rawBlink < .55) blink = Math.min(rawBlink, .25);
        else if (gestures.blink.active && rawBlink < .62) blink = .42;
      }
      // Calibrate only on clear open eyes; never train the baseline on a closure.
      if (Math.max(scores.leftEye, scores.rightEye) < .24 && !gestures.blink.active
          && aperture.every((v, i) => v >= .12 && (!eyeBaseline || v >= eyeBaseline[i] * .88))) {
        eyeBaseline = eyeBaseline ? aperture.map((v, i) => eyeBaseline[i] * .93 + v * .07) : aperture;
        baselineSamples = Math.min(20, baselineSamples + 1);
      }
    }
    keepScore('blink', blink, timestamp);
    keepScore('mouth', scores.jaw, timestamp);
    return snapshot();
  }
  return {
    sample, snapshot, interrupt,
    reset() {
      interrupt();
      for (const gesture of Object.values(gestures)) gesture.count = 0;
      return snapshot();
    },
  };
}

export function readOneFace(result) {
  const shape = result?.faceBlendshapes;
  if (shape?.length !== 1) return null;
  const values = new Map((shape[0].categories || []).map(x => [x.categoryName, x.score]));
  return { leftEye: values.get('eyeBlinkLeft'), rightEye: values.get('eyeBlinkRight'), jaw: values.get('jawOpen') };
}
