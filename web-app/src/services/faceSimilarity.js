const { Jimp, distance } = require('jimp');

/**
 * Prototype-grade whole-image similarity via perceptual hashing (Jimp's
 * built-in pHash `distance()`). This is NOT face recognition: there is no
 * face detection/cropping, so it compares the whole captured frame, and
 * it has no liveness/anti-spoofing check (a photo of a photo could pass).
 * It exists to demonstrate the confirm-by-camera flow end-to-end without
 * any ML model download. A production build needs a vetted
 * face-recognition SDK/vendor and a documented accuracy/bias evaluation —
 * see README.
 *
 * `MATCH_DISTANCE_THRESHOLD` is a starting guess, not a calibrated value:
 * pHash distance is normalized to [0, 1], and this was only validated
 * against synthetic test images (see test/faceSimilarity.test.js), not
 * real photos of faces. Tune it against real captures before relying on
 * it for anything beyond a demo.
 */
const MATCH_DISTANCE_THRESHOLD = 0.2;

async function compareImages(capturedBuffer, referenceBuffer) {
  const [captured, reference] = await Promise.all([
    Jimp.fromBuffer(capturedBuffer),
    Jimp.fromBuffer(referenceBuffer),
  ]);

  const hashDistance = distance(captured, reference);
  const similarity = Math.max(0, 1 - hashDistance);
  return { isMatch: hashDistance <= MATCH_DISTANCE_THRESHOLD, similarity };
}

module.exports = { compareImages, MATCH_DISTANCE_THRESHOLD };
