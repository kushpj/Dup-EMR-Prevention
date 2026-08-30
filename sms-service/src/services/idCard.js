/**
 * Renders a synthetic, clearly-labeled placeholder "ID card" for a mock
 * patient. This stands in for the real photo ID a real EMR would already
 * have on file — it is not, and is not meant to resemble, any real
 * government or medical document. A production build would serve the
 * actual on-file JPEG/PNG the same way (same route, real image bytes).
 */
function renderMockIdCardSvg(patient) {
  const dob = new Date(patient.dateOfBirth).toISOString().slice(0, 10);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
  <rect width="600" height="360" fill="#eef2f7" stroke="#334155" stroke-width="4"/>
  <text x="30" y="45" font-family="Helvetica, Arial, sans-serif" font-size="20" fill="#334155" font-weight="bold">SAMPLE PATIENT ID CARD — DEMO DATA ONLY</text>
  <text x="30" y="70" font-family="Helvetica, Arial, sans-serif" font-size="14" fill="#64748b">Not a real government or medical document</text>
  <rect x="30" y="100" width="120" height="150" fill="#cbd5e1" stroke="#334155"/>
  <text x="60" y="180" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#334155">PHOTO</text>
  <text x="170" y="130" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#0f172a" font-weight="bold">${escapeXml(patient.firstName)} ${escapeXml(patient.lastName)}</text>
  <text x="170" y="160" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#334155">MRN: ${escapeXml(patient.mrn)}</text>
  <text x="170" y="185" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#334155">DOB: ${dob}</text>
  <text x="170" y="210" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#334155">Phone: ${escapeXml(patient.phone)}</text>
  <text x="30" y="330" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#94a3b8">Prototype output — synthesized for demo purposes only.</text>
</svg>`;
}

function escapeXml(value) {
  return String(value).replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[char]));
}

module.exports = { renderMockIdCardSvg };
