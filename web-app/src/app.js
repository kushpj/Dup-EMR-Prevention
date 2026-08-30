const express = require('express');
const path = require('path');
const { createMockStore } = require('./data/mockStore');
const { createApiRouter } = require('./routes/api');

function createApp(overrides = {}) {
  const store = overrides.store || createMockStore();

  const app = express();
  app.use(express.json({ limit: '10mb' })); // captured photos arrive as base64 data URLs
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use(createApiRouter({ store }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, store };
}

module.exports = { createApp };
