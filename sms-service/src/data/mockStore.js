const { randomUUID } = require('crypto');
const { normalizePhone } = require('../util/phone');

/**
 * In-memory stand-in for a backend scheduling system and Master Patient
 * Index (MPI). Resets on every process restart. A real implementation
 * would replace this with API calls into the EMR/scheduling backend.
 */
function createMockStore() {
  // "Maria Garcia" and "Maria García" are the same real person with two
  // separate charts already on file — a duplicate a naive exact-match
  // lookup by name won't catch, but the fuzzy duplicate check surfaces
  // once her identity is confirmed by text.
  const mariaPrimary = {
    id: randomUUID(),
    firstName: 'Maria',
    lastName: 'Garcia',
    dateOfBirth: '1988-04-12',
    mrn: 'MRN-100234',
    phone: '+15552018834',
  };
  const mariaDuplicateChart = {
    id: randomUUID(),
    firstName: 'Maria',
    lastName: 'García',
    dateOfBirth: '1988-04-12',
    mrn: 'MRN-104871',
    phone: '+15552018834',
  };
  const james = {
    id: randomUUID(),
    firstName: 'James',
    lastName: 'Whitfield',
    dateOfBirth: '1975-11-02',
    mrn: 'MRN-100987',
    phone: '+15553301120',
  };
  const alicia = {
    id: randomUUID(),
    firstName: 'Alicia',
    lastName: 'Nguyen',
    dateOfBirth: '1996-07-19',
    mrn: 'MRN-101772',
    phone: '+15557774482',
  };

  const patients = [mariaPrimary, mariaDuplicateChart, james, alicia];

  const now = Date.now();
  const hoursFromNow = (n) => new Date(now + n * 60 * 60 * 1000).toISOString();
  const daysFromNow = (n) => new Date(now + n * 24 * 60 * 60 * 1000).toISOString();

  const appointments = [
    {
      id: randomUUID(),
      patientId: mariaPrimary.id,
      provider: 'Dr. Patel',
      department: 'Family Medicine',
      startTime: hoursFromNow(2),
      location: 'Clinic A - Room 3',
      status: 'upcoming',
    },
    {
      id: randomUUID(),
      patientId: james.id,
      provider: 'Dr. Chen',
      department: 'Cardiology',
      startTime: hoursFromNow(4),
      location: 'Clinic B - Room 1',
      status: 'upcoming',
    },
    {
      id: randomUUID(),
      patientId: alicia.id,
      provider: 'Dr. Osei',
      department: 'Dermatology',
      startTime: daysFromNow(1),
      location: 'Clinic A - Room 7',
      status: 'upcoming',
    },
  ];

  return {
    patients,
    appointments,
    frontDeskPhoneNumber: process.env.FRONT_DESK_PHONE_NUMBER || '+15551230000',

    getPatient(id) {
      return patients.find((p) => p.id === id) || null;
    },

    getAppointment(id) {
      return appointments.find((a) => a.id === id) || null;
    },

    findPatientByPhone(rawPhone) {
      const target = normalizePhone(rawPhone);
      return patients.find((p) => normalizePhone(p.phone) === target) || null;
    },

    findPendingConfirmation(patientId) {
      return (
        appointments.find((a) => a.patientId === patientId && a.status === 'awaitingConfirmation') || null
      );
    },

    updateAppointmentStatus(id, status) {
      const appointment = appointments.find((a) => a.id === id);
      if (appointment) appointment.status = status;
      return appointment || null;
    },
  };
}

module.exports = { createMockStore };
