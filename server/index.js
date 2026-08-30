const express = require('express');
const crypto = require('crypto');
const path = require('path');

const matcher = require('./matcher');
const store = require('./store');

const app = express();
const PORT = process.env.PORT || 3000;

const CONFIRMATION_STATEMENT =
  'I have reviewed the potential match and confirmed that this is not the same patient.';

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

function normalizedHash(input) {
  const parts = [
    matcher.normalizeName(input.firstName),
    matcher.normalizeName(input.lastName),
    matcher.normalizeDob(input.dob)?.iso || '',
    matcher.normalizePhone(input.phone),
    matcher.normalizeEmail(input.email),
    matcher.normalizeZip(input.zip),
  ];
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex');
}

function rankCandidates(input) {
  const scored = store.allPatients().map((p) => {
    const { total, fields } = matcher.compareRecords(input, p);
    return { patient: p, score: total, fields };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored;
}

// --- Duplicate-check search (drives the block/allow workflow) ------------
app.post('/api/match', (req, res) => {
  const input = req.body || {};
  if (!input.firstName || !input.lastName || !input.dob) {
    return res.status(400).json({ error: 'First name, last name, and date of birth are required to search.' });
  }
  if (!matcher.normalizeDob(input.dob)) {
    return res.status(400).json({ error: 'Date of birth must be in YYYY-MM-DD or MM/DD/YYYY format.' });
  }

  const ranked = rankCandidates(input);
  const topScore = ranked.length ? ranked[0].score : 0;

  store.recordSearch(topScore);

  const token = crypto.randomUUID();
  store.saveSearchToken(token, { inputHash: normalizedHash(input), topScore });

  const candidates = ranked
    .filter((r) => r.score >= 50)
    .slice(0, 5)
    .map((r) => ({
      patient: r.patient,
      score: r.score,
      tier: matcher.confidenceTier(r.score),
      matchingFields: matcher.matchingFieldLabels(r.fields),
      fields: r.fields,
    }));

  res.json({
    duplicateCheckToken: token,
    topScore,
    blocked: topScore >= 70,
    candidates,
  });
});

// --- Create new patient (server-side enforces a prior duplicate check) ---
app.post('/api/patients', (req, res) => {
  const body = req.body || {};
  const { duplicateCheckToken, overrideConfirmed, overrideStatement } = body;

  if (!duplicateCheckToken) {
    return res.status(400).json({ error: 'A duplicate-check search must be performed before creating a new patient record.' });
  }

  const tokenEntry = store.consumeSearchToken(duplicateCheckToken);
  if (!tokenEntry) {
    return res.status(400).json({ error: 'Duplicate-check token is invalid or expired. Please search again before creating a record.' });
  }

  const currentHash = normalizedHash(body);
  if (currentHash !== tokenEntry.inputHash) {
    return res.status(400).json({ error: 'Patient details changed after the duplicate check. Please search again before creating a record.' });
  }

  if (tokenEntry.topScore >= 70) {
    if (!overrideConfirmed || overrideStatement !== CONFIRMATION_STATEMENT) {
      return res.status(400).json({ error: 'You must confirm this is not the same patient before creating a new record.' });
    }
  }

  if (!body.firstName || !body.lastName || !body.dob) {
    return res.status(400).json({ error: 'First name, last name, and date of birth are required.' });
  }

  const patient = store.addPatient({
    firstName: body.firstName,
    lastName: body.lastName,
    dob: body.dob,
    phone: body.phone || '',
    email: body.email || '',
    address: body.address || '',
    zip: body.zip || '',
    sex: body.sex || '',
  });

  res.status(201).json({ patient });
});

// --- Existing-patient lookup (separate from duplicate matching) ----------
app.get('/api/patients/search', (req, res) => {
  const q = (req.query.q || '').toString().trim();
  const field = (req.query.field || 'any').toString();
  if (!q) return res.json({ results: [] });

  const qNorm = matcher.normalizeText(q);
  const qDigits = q.replace(/\D/g, '');

  const results = store.allPatients().filter((p) => {
    if (field === 'id' || field === 'any') {
      if (p.id.toLowerCase() === q.toLowerCase()) return true;
    }
    if (field === 'name' || field === 'any') {
      const full = matcher.normalizeText(`${p.firstName}${p.lastName}`);
      if (full.includes(qNorm) && qNorm.length > 0) return true;
    }
    if (field === 'dob' || field === 'any') {
      if (p.dob === q) return true;
    }
    if (field === 'phone' || field === 'any') {
      if (qDigits && matcher.normalizePhone(p.phone).includes(qDigits)) return true;
    }
    if (field === 'email' || field === 'any') {
      if (qNorm && matcher.normalizeText(p.email).includes(qNorm)) return true;
    }
    return false;
  });

  res.json({ results: results.slice(0, 25) });
});

app.get('/api/patients/:id', (req, res) => {
  const patient = store.findById(req.params.id);
  if (!patient) return res.status(404).json({ error: 'Patient not found.' });
  res.json({ patient });
});

app.get('/api/stats', (req, res) => {
  res.json(store.getStats());
});

app.get('/api/config', (req, res) => {
  res.json({ confirmationStatement: CONFIRMATION_STATEMENT });
});

app.listen(PORT, () => {
  console.log(`Duplicate Patient Prevention prototype running at http://localhost:${PORT}`);
  console.log('PROTOTYPE — SYNTHETIC DATA ONLY — NO PHI');
});
