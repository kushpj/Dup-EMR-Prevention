/**
 * Normalizes a phone number for comparison by stripping formatting and
 * keeping the last 10 digits (NANP-style: US/Canada). This is a
 * demo-scope simplification — a production system serving numbers outside
 * the NANP would need a real phone-number library (e.g. libphonenumber)
 * instead of a fixed-length suffix compare.
 */
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.slice(-10);
}

module.exports = { normalizePhone };
