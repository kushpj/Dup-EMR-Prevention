const test = require('node:test');
const assert = require('node:assert/strict');
const { findPotentialDuplicates } = require('../src/services/duplicateMatchService');

test('flags a diacritic-variant name with same DOB and phone as a likely duplicate', () => {
  const maria = { id: '1', firstName: 'Maria', lastName: 'Garcia', dateOfBirth: '1988-04-12', mrn: 'A', phone: '+15552018834' };
  const mariaDup = { id: '2', firstName: 'Maria', lastName: 'García', dateOfBirth: '1988-04-12', mrn: 'B', phone: '+15552018834' };
  const unrelated = { id: '3', firstName: 'James', lastName: 'Whitfield', dateOfBirth: '1975-11-02', mrn: 'C', phone: '+15553301120' };

  const matches = findPotentialDuplicates(maria, [maria, mariaDup, unrelated]);

  assert.equal(matches.length, 1);
  assert.equal(matches[0].candidate.id, '2');
  assert.ok(matches[0].confidence > 0.8, `expected high confidence, got ${matches[0].confidence}`);
});

test('does not flag unrelated patients', () => {
  const a = { id: '1', firstName: 'Alicia', lastName: 'Nguyen', dateOfBirth: '1996-07-19', mrn: 'A', phone: '+15557774482' };
  const b = { id: '2', firstName: 'James', lastName: 'Whitfield', dateOfBirth: '1975-11-02', mrn: 'B', phone: '+15553301120' };

  assert.deepEqual(findPotentialDuplicates(a, [a, b]), []);
});

test('same DOB alone is not enough to flag a duplicate', () => {
  const a = { id: '1', firstName: 'Alicia', lastName: 'Nguyen', dateOfBirth: '1996-07-19', mrn: 'A', phone: '+15557774482' };
  const b = { id: '2', firstName: 'James', lastName: 'Whitfield', dateOfBirth: '1996-07-19', mrn: 'B', phone: '+15553301120' };

  assert.deepEqual(findPotentialDuplicates(a, [a, b]), []);
});
