const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { createMockStore } = require('../src/data/mockStore');

function createFakeNotifier() {
  const calls = [];
  return {
    calls,
    async sendSms(to, body) {
      calls.push({ type: 'sms', to, body });
    },
    async sendMms(to, body, mediaUrl) {
      calls.push({ type: 'mms', to, body, mediaUrl });
    },
  };
}

test('confirming by text replies to the patient and MMS-notifies the front desk, flagging the duplicate chart', async () => {
  const store = createMockStore();
  const notifier = createFakeNotifier();
  const { app } = createApp({ store, notifier, validateTwilioSignature: false, baseUrl: 'http://test.local' });

  const maria = store.patients.find((p) => p.lastName === 'Garcia');
  const appointment = store.appointments.find((a) => a.patientId === maria.id);

  await request(app).post(`/appointments/${appointment.id}/send-confirmation`).expect(200);
  assert.equal(notifier.calls.length, 1);
  assert.equal(notifier.calls[0].type, 'sms');
  assert.equal(store.getAppointment(appointment.id).status, 'awaitingConfirmation');

  const res = await request(app)
    .post('/webhooks/sms')
    .type('form')
    .send({ From: maria.phone, Body: 'YES' })
    .expect(200);

  assert.match(res.text, /confirmed/i);
  assert.equal(store.getAppointment(appointment.id).status, 'confirmed');

  const mmsCall = notifier.calls.find((call) => call.type === 'mms');
  assert.ok(mmsCall, 'expected an MMS to be sent to the front desk');
  assert.equal(mmsCall.to, store.frontDeskPhoneNumber);
  assert.match(mmsCall.body, /Possible duplicate/);
  assert.match(mmsCall.body, /García/);
  assert.equal(mmsCall.mediaUrl, `http://test.local/id-photos/${maria.id}`);
});

test('a reply from an unrecognized number gets a fallback response and confirms nothing', async () => {
  const store = createMockStore();
  const notifier = createFakeNotifier();
  const { app } = createApp({ store, notifier, validateTwilioSignature: false });

  const res = await request(app)
    .post('/webhooks/sms')
    .type('form')
    .send({ From: '+19995550000', Body: 'YES' })
    .expect(200);

  assert.match(res.text, /couldn.*find an appointment/i);
  assert.equal(notifier.calls.length, 0);
});

test('a reply that is not a recognized keyword prompts again without confirming', async () => {
  const store = createMockStore();
  const notifier = createFakeNotifier();
  const { app } = createApp({ store, notifier, validateTwilioSignature: false });

  const james = store.patients.find((p) => p.lastName === 'Whitfield');
  const appointment = store.appointments.find((a) => a.patientId === james.id);
  store.updateAppointmentStatus(appointment.id, 'awaitingConfirmation');

  const res = await request(app)
    .post('/webhooks/sms')
    .type('form')
    .send({ From: james.phone, Body: 'maybe next week' })
    .expect(200);

  assert.match(res.text, /Reply YES/);
  assert.equal(store.getAppointment(appointment.id).status, 'awaitingConfirmation');
  assert.equal(notifier.calls.length, 0);
});

test('serves a mock ID card for a known patient and 404s for an unknown one', async () => {
  const store = createMockStore();
  const notifier = createFakeNotifier();
  const { app } = createApp({ store, notifier, validateTwilioSignature: false });

  const maria = store.patients.find((p) => p.lastName === 'Garcia');

  const found = await request(app).get(`/id-photos/${maria.id}`).expect(200);
  assert.match(found.headers['content-type'], /image\/svg\+xml/);
  const svg = found.text || Buffer.from(found.body).toString('utf8');
  assert.match(svg, /Maria Garcia/);

  await request(app).get('/id-photos/not-a-real-id').expect(404);
});
