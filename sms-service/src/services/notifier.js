const twilio = require('twilio');

/**
 * Thin wrapper around the Twilio client so routes depend on a small
 * interface (`sendSms`/`sendMms`) instead of the SDK directly — makes it
 * trivial to inject a fake in tests without ever calling the real API.
 */
class Notifier {
  constructor({ accountSid, authToken, fromNumber, client } = {}) {
    this.fromNumber = fromNumber;
    this.client = client || (accountSid && authToken ? twilio(accountSid, authToken) : null);
  }

  async sendSms(to, body) {
    if (!this.client) throw new Error('Twilio client not configured (missing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN)');
    return this.client.messages.create({ to, from: this.fromNumber, body });
  }

  async sendMms(to, body, mediaUrl) {
    if (!this.client) throw new Error('Twilio client not configured (missing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN)');
    return this.client.messages.create({ to, from: this.fromNumber, body, mediaUrl: [mediaUrl] });
  }
}

module.exports = { Notifier };
