const test = require('node:test');
const assert = require('node:assert/strict');
const { Jimp } = require('jimp');
const { compareImages } = require('../src/services/faceSimilarity');

// Two patterns picked because they measurably differ under Jimp's
// perceptual hash (see the manual exploration referenced in
// src/services/faceSimilarity.js) — plain solid colors or simple
// half-splits collapse to the same hash and aren't useful test fixtures.
function quadrantPattern() {
  const img = new Jimp({ width: 128, height: 128, color: 0x000000ff });
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function scanPixel(x, y, idx) {
    const isDiagonalQuadrant = (x < 64) === (y < 64);
    const value = isDiagonalQuadrant ? 240 : 20;
    this.bitmap.data[idx] = value;
    this.bitmap.data[idx + 1] = value;
    this.bitmap.data[idx + 2] = value;
    this.bitmap.data[idx + 3] = 255;
  });
  return img;
}

function circlePattern() {
  const img = new Jimp({ width: 128, height: 128, color: 0x000000ff });
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function scanPixel(x, y, idx) {
    const dx = x - 64;
    const dy = y - 64;
    const value = dx * dx + dy * dy < 40 * 40 ? 245 : 10;
    this.bitmap.data[idx] = value;
    this.bitmap.data[idx + 1] = value;
    this.bitmap.data[idx + 2] = value;
    this.bitmap.data[idx + 3] = 255;
  });
  return img;
}

test('the same image, even after JPEG re-encoding, is treated as a match', async () => {
  const original = quadrantPattern();
  const originalBuffer = await original.getBuffer('image/jpeg', { quality: 90 });
  const recompressedBuffer = await original.getBuffer('image/jpeg', { quality: 60 });

  const result = await compareImages(recompressedBuffer, originalBuffer);
  assert.ok(result.isMatch, `expected a match, got similarity ${result.similarity}`);
});

test('two structurally different images are not treated as a match', async () => {
  const quadrants = await quadrantPattern().getBuffer('image/jpeg', { quality: 90 });
  const circle = await circlePattern().getBuffer('image/jpeg', { quality: 90 });

  const result = await compareImages(quadrants, circle);
  assert.ok(!result.isMatch, `expected no match, got similarity ${result.similarity}`);
});
