const express = require('express');

/**
 * Staff/system-triggered endpoints. In production this would sit behind
 * authentication (called from the scheduling system or a staff console),
 * not exposed unauthenticated as it is here for demo purposes.
 */
function createAppointmentsRouter({ store, notifier }) {
  const router = express.Router();

  router.get('/appointments', (req, res) => {
    res.json(store.appointments);
  });

  router.post('/appointments/:id/send-confirmation', async (req, res) => {
    const appointment = store.getAppointment(req.params.id);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const patient = store.getPatient(appointment.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    store.updateAppointmentStatus(appointment.id, 'awaitingConfirmation');

    const when = new Date(appointment.startTime).toLocaleString();
    const body = `Hi ${patient.firstName}, please reply YES to confirm your ${when} appointment with ${appointment.provider}. Reply STOP to opt out.`;

    await notifier.sendSms(patient.phone, body);
    return res.json({ status: 'sent', appointmentId: appointment.id });
  });

  return router;
}

module.exports = { createAppointmentsRouter };
