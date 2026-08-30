const express = require('express');
const path = require('path');
const { createMockStore } = require('./data/mockStore');
const { createApiRouter } = require('./routes/api');
const { Notifier } = require('./services/notifier');

function createApp(overrides = {}) {
  const store = overrides.store || createMockStore();
  const notifier = overrides.notifier || new Notifier({
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    fromNumber: process.env.TWILIO_PHONE_NUMBER,
  });
  const baseUrl = overrides.baseUrl || process.env.PUBLIC_BASE_URL || 'http://localhost:3000';

  const app = express();
  app.use(express.json({ limit: '10mb' })); // captured photos arrive as base64 data URLs
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use(createApiRouter({ store, notifier, baseUrl }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, store };
}

module.exports = { createApp };
