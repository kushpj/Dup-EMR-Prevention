/**
 * Weighted duplicate-matching engine for the prototype.
 * Pure functions only — no I/O — so they're easy to unit-test and to reuse
 * from both the /api/match route and the create-patient enforcement check.
 */

const FIELD_WEIGHTS = {
  name: 30,
  dob: 35,
  phone: 20,
  email: 10,
  zip: 5,
};

const FIELD_LABELS = {
  name: 'Name',
  dob: 'Date of Birth',
  phone: 'Phone Number',
  email: 'Email',
  zip: 'ZIP Code',
};

function normalizeText(value) {
  if (!value) return '';
  return String(value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip accents
    .replace(/[^a-z0-9]/g, ''); // strip spaces/punctuation
}

function normalizeName(value) {
  return normalizeText(value);
}

function normalizePhone(value) {
  if (!value) return '';
  let digits = String(value).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  return digits;
}

function normalizeEmail(value) {
  if (!value) return '';
  return String(value).trim().toLowerCase();
}

function normalizeZip(value) {
  if (!value) return '';
  return String(value).replace(/\D/g, '').slice(0, 5);
}

function normalizeDob(value) {
  if (!value) return '';
  const s = String(value).trim();
  // Accept YYYY-MM-DD or MM/DD/YYYY
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return { year: m[1], month: m[2], day: m[3], iso: s };
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const month = m[1].padStart(2, '0');
    const day = m[2].padStart(2, '0');
    const year = m[3];
    return { year, month, day, iso: `${year}-${month}-${day}` };
  }
  return null;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function textSimilarity(a, b) {
  if (!a && !b) return null;
  if (!a || !b) return 0;
  if (a === b) return 100;
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshtein(a, b);
  const ratio = 1 - dist / maxLen;
  return Math.max(0, Math.round(ratio * 100));
}

function nameFieldScore(input, candidate) {
  const iFirst = normalizeName(input.firstName);
  const iLast = normalizeName(input.lastName);
  const cFirst = normalizeName(candidate.firstName);
  const cLast = normalizeName(candidate.lastName);
  if (!iFirst && !iLast) return null;

  const firstSim = textSimilarity(iFirst, cFirst);
  const lastSim = textSimilarity(iLast, cLast);

  // Also check for a swapped first/last name entry (common transcription error).
  const swappedFirstSim = textSimilarity(iFirst, cLast);
  const swappedLastSim = textSimilarity(iLast, cFirst);

  const straight = ((firstSim ?? 0) + (lastSim ?? 0)) / 2;
  const swapped = ((swappedFirstSim ?? 0) + (swappedLastSim ?? 0)) / 2;

  return Math.round(Math.max(straight, swapped));
}

function dobFieldScore(input, candidate) {
  const a = normalizeDob(input.dob);
  const b = normalizeDob(candidate.dob);
  if (!a || !b) return null;
  if (a.iso === b.iso) return 100;
  if (a.year === b.year && a.month === b.day && a.day === b.month) return 70; // day/month swap
  if (a.year === b.year) return 30;
  return 0;
}

function phoneFieldScore(input, candidate) {
  const a = normalizePhone(input.phone);
  const b = normalizePhone(candidate.phone);
  if (!a || !b) return null;
  if (a === b) return 100;
  return textSimilarity(a, b);
}

function emailFieldScore(input, candidate) {
  const a = normalizeEmail(input.email);
  const b = normalizeEmail(candidate.email);
  if (!a || !b) return null;
  if (a === b) return 100;
  return textSimilarity(a, b);
}

function zipFieldScore(input, candidate) {
  const a = normalizeZip(input.zip);
  const b = normalizeZip(candidate.zip);
  if (!a || !b) return null;
  if (a === b) return 100;
  if (a.slice(0, 3) === b.slice(0, 3)) return 50;
  return 0;
}

/**
 * Compares a candidate entry (search input or a new-patient form) against a
 * stored patient record and returns a weighted confidence score (0-100)
 * plus the per-field breakdown used to explain the match.
 */
function compareRecords(input, candidate) {
  const raw = {
    name: nameFieldScore(input, candidate),
    dob: dobFieldScore(input, candidate),
    phone: phoneFieldScore(input, candidate),
    email: emailFieldScore(input, candidate),
    zip: zipFieldScore(input, candidate),
  };

  let consideredWeight = 0;
  let weightedSum = 0;
  const fields = {};

  for (const key of Object.keys(FIELD_WEIGHTS)) {
    const score = raw[key];
    fields[key] = { label: FIELD_LABELS[key], weight: FIELD_WEIGHTS[key], score };
    if (score === null) continue;
    consideredWeight += FIELD_WEIGHTS[key];
    weightedSum += FIELD_WEIGHTS[key] * score;
  }

  const total = consideredWeight > 0 ? Math.round(weightedSum / consideredWeight) : 0;

  return { total, fields };
}

function confidenceTier(score) {
  if (score >= 95) return 'Very High Match';
  if (score >= 85) return 'High Match';
  if (score >= 70) return 'Possible Match';
  return 'Low Likelihood';
}

function matchingFieldLabels(fields) {
  return Object.values(fields)
    .filter((f) => f.score !== null && f.score >= 80)
    .map((f) => f.label);
}

module.exports = {
  FIELD_WEIGHTS,
  FIELD_LABELS,
  normalizeText,
  normalizeName,
  normalizePhone,
  normalizeEmail,
  normalizeZip,
  normalizeDob,
  levenshtein,
  textSimilarity,
  compareRecords,
  confidenceTier,
  matchingFieldLabels,
};
