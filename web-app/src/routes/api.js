const express = require('express');
const { compareImages } = require('../services/faceSimilarity');
const { findPotentialDuplicates } = require('../services/duplicateMatchService');

function decodeDataUrl(dataUrl) {
  const match = /^data:image\/\w+;base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  return Buffer.from(match[1], 'base64');
}

function serializePatient(patient) {
  return {
    id: patient.id,
    firstName: patient.firstName,
    lastName: patient.lastName,
    mrn: patient.mrn,
    hasReferencePhoto: Boolean(patient.referencePhoto),
  };
}

function serializeAppointment(appointment) {
  return {
    id: appointment.id,
    patientId: appointment.patientId,
    provider: appointment.provider,
    department: appointment.department,
    startTime: appointment.startTime,
    location: appointment.location,
    status: appointment.status,
  };
}

function serializeDuplicates(duplicates) {
  return duplicates.map((match) => ({
    firstName: match.candidate.firstName,
    lastName: match.candidate.lastName,
    mrn: match.candidate.mrn,
    confidence: match.confidence,
    reasons: match.reasons,
  }));
}

function buildStaffNotification(patient, appointment, duplicates) {
  const lines = [
    `Check-in photo submitted: ${patient.firstName} ${patient.lastName} (MRN ${patient.mrn})`,
    `${appointment.provider} — ${new Date(appointment.startTime).toLocaleString()}`,
  ];

  if (duplicates.length > 0) {
    lines.push('Possible duplicate chart(s) — verify before creating a new record:');
    for (const match of duplicates) {
      lines.push(
        `- ${match.candidate.firstName} ${match.candidate.lastName} (MRN ${match.candidate.mrn}), `
          + `${Math.round(match.confidence * 100)}% match: ${match.reasons.join('; ')}`
      );
    }
  }

  return lines.join('\n');
}

function createApiRouter({ store, notifier, baseUrl }) {
  const router = express.Router();

  router.get('/api/appointments', (req, res) => {
    const { lastName, dateOfBirth } = req.query;
    if (!lastName || !dateOfBirth) {
      return res.status(400).json({ error: 'lastName and dateOfBirth are required' });
    }

    const appointments = store.findAppointments(String(lastName), String(dateOfBirth));
    const results = appointments.map((appointment) => ({
      appointment: serializeAppointment(appointment),
      patient: serializePatient(store.getPatient(appointment.patientId)),
    }));
    return res.json(results);
  });

  router.get('/api/appointments/:id', (req, res) => {
    const appointment = store.getAppointment(req.params.id);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

    const patient = store.getPatient(appointment.patientId);
    return res.json({ appointment: serializeAppointment(appointment), patient: serializePatient(patient) });
  });

  router.post('/api/patients/:id/reference-photo', (req, res) => {
    const patient = store.getPatient(req.params.id);
    if (!patient) return res.status(404).json({ error: 'Patient not found' });

    const buffer = decodeDataUrl(req.body.image);
    if (!buffer) return res.status(400).json({ error: 'image must be a base64 data URL' });

    store.setReferencePhoto(patient.id, buffer);
    return res.json({ status: 'registered' });
  });

  router.post('/api/appointments/:id/confirm-face', async (req, res) => {
    const appointment = store.getAppointment(req.params.id);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

    const patient = store.getPatient(appointment.patientId);
    if (!patient.referencePhoto) {
      return res.status(409).json({ error: 'No reference photo on file yet for this patient' });
    }

    const capturedBuffer = decodeDataUrl(req.body.image);
    if (!capturedBuffer) return res.status(400).json({ error: 'image must be a base64 data URL' });

    const { isMatch, similarity } = await compareImages(capturedBuffer, patient.referencePhoto);
    if (!isMatch) {
      return res.json({ matched: false, similarity, status: appointment.status });
    }

    store.updateAppointmentStatus(appointment.id, 'confirmed');
    const duplicates = findPotentialDuplicates(patient, store.patients);
    return res.json({
      matched: true,
      similarity,
      status: 'confirmed',
      duplicates: serializeDuplicates(duplicates),
    });
  });

  router.post('/api/appointments/:id/confirm-photo', async (req, res) => {
    const appointment = store.getAppointment(req.params.id);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });

    const buffer = decodeDataUrl(req.body.image);
    if (!buffer) return res.status(400).json({ error: 'image must be a base64 data URL' });

    const patient = store.getPatient(appointment.patientId);
    store.setSubmittedPhoto(appointment.id, buffer);
    store.updateAppointmentStatus(appointment.id, 'pendingStaffReview');
    const duplicates = findPotentialDuplicates(patient, store.patients);

    let delivered = false;
    if (notifier.isConfigured()) {
      const photoUrl = `${baseUrl}/submitted-photos/${appointment.id}`;
      await notifier.sendMms(store.frontDeskPhoneNumber, buildStaffNotification(patient, appointment, duplicates), photoUrl);
      delivered = true;
    }

    return res.json({
      status: 'pendingStaffReview',
      delivered,
      duplicates: serializeDuplicates(duplicates),
    });
  });

  router.get('/submitted-photos/:appointmentId', (req, res) => {
    const buffer = store.getSubmittedPhoto(req.params.appointmentId);
    if (!buffer) return res.status(404).send('Not found');
    res.type('image/jpeg').send(buffer);
  });

  return router;
}

module.exports = { createApiRouter };
