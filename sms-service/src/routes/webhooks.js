const express = require('express');
const { webhook } = require('twilio');
const { findPotentialDuplicates } = require('../services/duplicateMatchService');

const CONFIRM_KEYWORDS = new Set(['yes', 'y', 'confirm', 'c']);

/**
 * Handles the patient's inbound SMS reply. By default this route is
 * protected by Twilio's request-signature validation
 * (`validateTwilioSignature: true`) — without it, anyone could POST a
 * forged "From"/"Body" pair and falsely confirm an appointment or trigger
 * the front-desk MMS. Only disable validation for local/automated tests.
 */
function createSmsWebhookRouter({ store, notifier, baseUrl, validateTwilioSignature }) {
  const router = express.Router();
  const guard = validateTwilioSignature ? [webhook({ authToken: process.env.TWILIO_AUTH_TOKEN })] : [];

  router.post('/webhooks/sms', ...guard, async (req, res) => {
    const fromNumber = req.body.From;
    const messageBody = String(req.body.Body || '').trim().toLowerCase();

    if (!fromNumber) {
      return res.status(400).send('Missing From');
    }

    const patient = store.findPatientByPhone(fromNumber);
    if (!patient) {
      return respondTwiml(res, "We couldn't find an appointment for this number. Please call the front desk.");
    }

    const appointment = store.findPendingConfirmation(patient.id);
    if (!appointment) {
      return respondTwiml(res, "You don't have a pending appointment confirmation right now.");
    }

    if (!CONFIRM_KEYWORDS.has(messageBody)) {
      return respondTwiml(res, 'Reply YES to confirm your appointment, or call the front desk for help.');
    }

    store.updateAppointmentStatus(appointment.id, 'confirmed');
    const duplicates = findPotentialDuplicates(patient, store.patients);

    const idPhotoUrl = `${baseUrl}/id-photos/${patient.id}`;
    await notifier.sendMms(
      store.frontDeskPhoneNumber,
      buildStaffNotification(patient, appointment, duplicates),
      idPhotoUrl
    );

    return respondTwiml(res, `Thanks, ${patient.firstName}! Your appointment is confirmed.`);
  });

  return router;
}

function buildStaffNotification(patient, appointment, duplicates) {
  const lines = [
    `Check-in confirmed: ${patient.firstName} ${patient.lastName} (MRN ${patient.mrn})`,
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

function respondTwiml(res, message) {
  res.type('text/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(message)}</Message></Response>`);
}

function escapeXml(value) {
  return String(value).replace(/[<>&'"]/g, (char) => (
    { '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[char]
  ));
}

module.exports = { createSmsWebhookRouter };
