const express = require('express');
const { createMockStore } = require('./data/mockStore');
const { Notifier } = require('./services/notifier');
const { renderMockIdCardSvg } = require('./services/idCard');
const { createAppointmentsRouter } = require('./routes/appointments');
const { createSmsWebhookRouter } = require('./routes/webhooks');

function createApp(overrides = {}) {
  const store = overrides.store || createMockStore();
  const notifier = overrides.notifier || new Notifier({
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    fromNumber: process.env.TWILIO_PHONE_NUMBER,
  });
  const baseUrl = overrides.baseUrl || process.env.PUBLIC_BASE_URL || 'http://localhost:3000';
  const validateTwilioSignature = overrides.validateTwilioSignature ?? (process.env.NODE_ENV !== 'test');

  const app = express();
  app.set('trust proxy', true);
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.get('/id-photos/:patientId', (req, res) => {
    const patient = store.getPatient(req.params.patientId);
    if (!patient) return res.status(404).send('Not found');
    res.type('image/svg+xml').send(renderMockIdCardSvg(patient));
  });

  app.use(createAppointmentsRouter({ store, notifier }));
  app.use(createSmsWebhookRouter({ store, notifier, baseUrl, validateTwilioSignature }));

  // Never leak internals (stack traces, Twilio error bodies) to the caller —
  // this service handles patient identifiers, so error detail belongs in
  // server logs only. Express 5 forwards rejected async handlers here
  // automatically, no manual try/catch needed in the routes above.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, store, notifier };
}

module.exports = { createApp };
