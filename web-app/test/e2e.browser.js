const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createApp } = require('../src/app');
const { createMockStore } = require('../src/data/mockStore');

// Prefer Playwright's own browser resolution (works on a normal dev
// machine/CI where `npx playwright install` matches the installed
// `playwright` version). This sandbox ships a pinned Chromium revision
// that predates what this playwright version expects, so fall back to
// that known path rather than failing outright.
const FALLBACK_CHROMIUM_EXECUTABLE = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

async function launchChromium() {
  try {
    return await chromium.launch();
  } catch {
    return chromium.launch({ executablePath: FALLBACK_CHROMIUM_EXECUTABLE });
  }
}

// Injected before any page script runs: replaces getUserMedia with a fake
// camera that streams a solid-color canvas, so the real capture ->
// canvas.toDataURL -> fetch pipeline in public/app.js runs against a real
// (if synthetic) MediaStream instead of a mock — no physical camera or
// fake-video-device CLI flags required.
function installFakeCamera(color) {
  navigator.mediaDevices.getUserMedia = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 128, 128);
    return canvas.captureStream(10);
  };
}

test('full browser flow: find -> register reference -> confirm face -> duplicate flagged', async () => {
  const store = createMockStore();
  const { app } = createApp({ store });
  const maria = store.patients.find((p) => p.lastName === 'Garcia');

  const server = app.listen(0);
  const port = server.address().port;

  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    await page.addInitScript(installFakeCamera, 'rgb(200, 60, 40)');
    await page.goto(`http://localhost:${port}/`);

    await page.fill('#last-name', 'Garcia');
    await page.fill('#date-of-birth', '1988-04-12');
    await page.click('#find-button');

    await page.waitForSelector('#results-list li');
    await page.click('#results-list li');
    await assertVisible(page, '#confirm-section');

    // First capture: this patient has no reference photo yet, so the app
    // should prompt for one before it will accept a live-match attempt.
    await page.click('#face-confirm-button');
    await assertVisible(page, '#camera-section');
    await assertText(page, '#camera-title', 'First visit');
    await waitForCameraReady(page);
    await page.click('#capture-button');

    // App auto-advances into the live-match capture using the same faked
    // stream, so this capture is compared against the reference just saved.
    await assertText(page, '#camera-title', 'Confirm it’s you');
    await waitForCameraReady(page);
    await page.click('#capture-button');

    await assertVisible(page, '#result-section');
    const title = await page.textContent('#result-title');
    assert.match(title, /identity confirmed/i);

    const duplicatesText = await page.textContent('#duplicates-container');
    assert.match(duplicatesText, /García/);
    assert.match(duplicatesText, /% match/);

    assert.equal(store.getAppointment(store.appointments.find((a) => a.patientId === maria.id).id).status, 'confirmed');
  } finally {
    await browser.close();
    server.close();
  }
});

// A one-shot page.isVisible() races the app's async fetch/compare work
// (e.g. the confirm-face request has to round-trip and run the image
// comparison before the UI switches sections) — poll instead.
async function assertVisible(page, selector) {
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return el && !el.classList.contains('hidden');
  }, selector);
}

async function assertText(page, selector, expected) {
  await page.waitForFunction(
    ({ sel, text }) => document.querySelector(sel)?.textContent.includes(text),
    { sel: selector, text: expected }
  );
}

// The camera title updates as soon as a new capture mode starts, but the
// faked MediaStream attaches to the <video> asynchronously. videoWidth > 0
// only proves track metadata loaded — readyState >= HAVE_CURRENT_DATA (2)
// proves an actual decoded frame is available, which is what
// drawImage()/toDataURL() need; without it this was flaky (occasionally
// captured a still-blank frame).
async function waitForCameraReady(page) {
  await page.waitForFunction(() => {
    const video = document.getElementById('camera-video');
    return video.videoWidth > 0 && video.readyState >= 2;
  });
}
