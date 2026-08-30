const { normalizePhone } = require('../util/phone');

const CONFIDENCE_THRESHOLD = 0.5;
const COMBINING_DIACRITICS = new RegExp('[\\u0300-\\u036f]', 'g');

/**
 * Simple deterministic scoring over demographic fields (DOB, name
 * similarity, phone) — a stand-in for a real Master Patient Index (MPI)
 * matching engine. Production MPI matching typically also weighs address
 * and insurance ID, and uses a validated probabilistic algorithm (e.g.
 * Fellegi-Sunter) rather than hand-picked weights like these.
 */
function findPotentialDuplicates(patient, allPatients) {
  return allPatients
    .filter((candidate) => candidate.id !== patient.id)
    .map((candidate) => scoreMatch(patient, candidate))
    .filter(Boolean)
    .sort((a, b) => b.confidence - a.confidence);
}

function scoreMatch(a, b) {
  let confidence = 0;
  const reasons = [];

  if (isSameCalendarDay(a.dateOfBirth, b.dateOfBirth)) {
    confidence += 0.4;
    reasons.push('Same date of birth');
  }

  const lastNameSim = nameSimilarity(a.lastName, b.lastName);
  if (lastNameSim > 0.8) {
    confidence += 0.3 * lastNameSim;
    reasons.push(`Last name is a close match ("${a.lastName}" vs "${b.lastName}")`);
  }

  if (a.firstName.toLowerCase() === b.firstName.toLowerCase()) {
    confidence += 0.15;
    reasons.push('Same first name');
  }

  if (a.phone && b.phone && normalizePhone(a.phone) === normalizePhone(b.phone)) {
    confidence += 0.25;
    reasons.push('Same phone number on file');
  }

  if (confidence < CONFIDENCE_THRESHOLD) return null;
  return { candidate: b, confidence: Math.min(confidence, 0.99), reasons };
}

function isSameCalendarDay(rawA, rawB) {
  const a = new Date(rawA);
  const b = new Date(rawB);
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

/** Diacritic- and case-insensitive similarity in [0, 1], via normalized Levenshtein distance. */
function nameSimilarity(a, b) {
  const normalizedA = normalizeName(a);
  const normalizedB = normalizeName(b);
  if (normalizedA === normalizedB) return 1;

  const maxLength = Math.max(normalizedA.length, normalizedB.length);
  if (maxLength === 0) return 1;

  return 1 - levenshteinDistance(normalizedA, normalizedB) / maxLength;
}

function normalizeName(name) {
  return name
    .normalize('NFD')
    .replace(COMBINING_DIACRITICS, '')
    .toLowerCase();
}

function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let previousRow = Array.from({ length: n + 1 }, (_, i) => i);
  let currentRow = new Array(n + 1).fill(0);

  for (let i = 1; i <= m; i += 1) {
    currentRow[0] = i;
    for (let j = 1; j <= n; j += 1) {
      currentRow[j] = a[i - 1] === b[j - 1]
        ? previousRow[j - 1]
        : 1 + Math.min(previousRow[j - 1], previousRow[j], currentRow[j - 1]);
    }
    [previousRow, currentRow] = [currentRow, previousRow];
  }
  return previousRow[n];
}

module.exports = { findPotentialDuplicates, nameSimilarity, levenshteinDistance };
