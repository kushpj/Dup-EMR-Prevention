const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { Jimp } = require('jimp');
const { createApp } = require('../src/app');
const { createMockStore } = require('../src/data/mockStore');

// Solid colors (and simple half-splits) collapse to the same perceptual
// hash and aren't useful test fixtures — see test/faceSimilarity.test.js.
// These two patterns measurably differ under Jimp's `distance()`.
function quadrantDataUrlPromise() {
  return patternDataUrl((x, y) => (x < 64) === (y < 64));
}

function circleDataUrlPromise() {
  return patternDataUrl((x, y) => (x - 64) ** 2 + (y - 64) ** 2 < 40 * 40);
}

async function patternDataUrl(isLight) {
  const img = new Jimp({ width: 128, height: 128, color: 0x000000ff });
  img.scan(0, 0, img.bitmap.width, img.bitmap.height, function scanPixel(x, y, idx) {
    const value = isLight(x, y) ? 240 : 20;
    this.bitmap.data[idx] = value;
    this.bitmap.data[idx + 1] = value;
    this.bitmap.data[idx + 2] = value;
    this.bitmap.data[idx + 3] = 255;
  });
  const buffer = await img.getBuffer('image/jpeg', { quality: 90 });
  return `data:image/jpeg;base64,${buffer.toString('base64')}`;
}

test('find -> register reference -> confirm-face -> duplicate flagged', async () => {
  const store = createMockStore();
  const { app } = createApp({ store });
  const maria = store.patients.find((p) => p.lastName === 'Garcia');
  const appointment = store.appointments.find((a) => a.patientId === maria.id);

  const lookup = await request(app)
    .get('/api/appointments')
    .query({ lastName: 'garcia', dateOfBirth: '1988-04-12' })
    .expect(200);
  assert.equal(lookup.body.length, 1);
  assert.equal(lookup.body[0].appointment.id, appointment.id);
  assert.equal(lookup.body[0].patient.hasReferencePhoto, false);

  const referenceImage = await quadrantDataUrlPromise();
  await request(app)
    .post(`/api/patients/${maria.id}/reference-photo`)
    .send({ image: referenceImage })
    .expect(200);

  const badAttempt = await request(app)
    .post(`/api/appointments/${appointment.id}/confirm-face`)
    .send({ image: await circleDataUrlPromise() })
    .expect(200);
  assert.equal(badAttempt.body.matched, false);
  assert.equal(store.getAppointment(appointment.id).status, 'upcoming');

  const goodAttempt = await request(app)
    .post(`/api/appointments/${appointment.id}/confirm-face`)
    .send({ image: referenceImage })
    .expect(200);
  assert.equal(goodAttempt.body.matched, true);
  assert.equal(store.getAppointment(appointment.id).status, 'confirmed');
  assert.equal(goodAttempt.body.duplicates.length, 1);
  assert.equal(goodAttempt.body.duplicates[0].lastName, 'García');
});

test('confirm-photo marks the appointment pending review and still flags duplicates', async () => {
  const store = createMockStore();
  const { app } = createApp({ store });
  const maria = store.patients.find((p) => p.lastName === 'Garcia');
  const appointment = store.appointments.find((a) => a.patientId === maria.id);

  const res = await request(app)
    .post(`/api/appointments/${appointment.id}/confirm-photo`)
    .send({ image: await circleDataUrlPromise() })
    .expect(200);

  assert.equal(res.body.status, 'pendingStaffReview');
  assert.equal(store.getAppointment(appointment.id).status, 'pendingStaffReview');
  assert.equal(res.body.duplicates.length, 1);
});

test('confirm-face without a reference photo on file is rejected', async () => {
  const store = createMockStore();
  const { app } = createApp({ store });
  const james = store.patients.find((p) => p.lastName === 'Whitfield');
  const appointment = store.appointments.find((a) => a.patientId === james.id);

  await request(app)
    .post(`/api/appointments/${appointment.id}/confirm-face`)
    .send({ image: await quadrantDataUrlPromise() })
    .expect(409);
});
