/**
 * In-memory data store for the prototype.
 * Seeded from data/patients.json at process start; anything created during
 * a session lives only in memory (by design — this is a demo, not a system
 * of record) and resets when the server restarts.
 */
const seedPatients = require('./data/patients.json');

let patients = seedPatients.map((p) => ({ ...p }));
let nextIdNum = 10452; // matches the example ID in the spec (PT-10452)

// Make sure we never collide with a seeded ID.
for (const p of patients) {
  const m = /^PT-(\d+)$/.exec(p.id);
  if (m) nextIdNum = Math.max(nextIdNum, parseInt(m[1], 10) + 1);
}

const stats = {
  searches: 0,
  potentialDuplicates: 0,
  duplicatesPrevented: 0,
};

// Short-lived tokens proving a duplicate check was performed on a given
// normalized payload before a create request is allowed to proceed.
const searchTokens = new Map();
const TOKEN_TTL_MS = 15 * 60 * 1000;

function pruneTokens() {
  const now = Date.now();
  for (const [token, entry] of searchTokens) {
    if (now - entry.createdAt > TOKEN_TTL_MS) searchTokens.delete(token);
  }
}

function allPatients() {
  return patients;
}

function findById(id) {
  return patients.find((p) => p.id.toLowerCase() === String(id).toLowerCase());
}

function addPatient(data) {
  const id = `PT-${nextIdNum++}`;
  const patient = { id, ...data };
  patients.push(patient);
  return patient;
}

function recordSearch(topScore) {
  stats.searches += 1;
  if (topScore >= 70) stats.potentialDuplicates += 1;
  if (topScore >= 85) stats.duplicatesPrevented += 1;
}

function getStats() {
  return {
    totalPatients: patients.length,
    searches: stats.searches,
    potentialDuplicates: stats.potentialDuplicates,
    duplicatesPrevented: stats.duplicatesPrevented,
  };
}

function saveSearchToken(token, entry) {
  pruneTokens();
  searchTokens.set(token, { ...entry, createdAt: Date.now() });
}

function consumeSearchToken(token) {
  pruneTokens();
  const entry = searchTokens.get(token);
  if (!entry) return null;
  searchTokens.delete(token); // single-use
  return entry;
}

module.exports = {
  allPatients,
  findById,
  addPatient,
  recordSearch,
  getStats,
  saveSearchToken,
  consumeSearchToken,
};
