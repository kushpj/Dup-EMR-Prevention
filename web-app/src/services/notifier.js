const twilio = require('twilio');

/**
 * Thin wrapper around the Twilio client so routes depend on a small
 * interface (`sendMms`) instead of the SDK directly — trivial to inject a
 * fake in tests, and lets routes check `isConfigured()` to degrade
 * gracefully when no Twilio account is set up (keeps the rest of the demo
 * usable with zero configuration). Mirrors sms-service's Notifier.
 */
class Notifier {
  constructor({ accountSid, authToken, fromNumber, client } = {}) {
    this.fromNumber = fromNumber;
    this.client = client || (accountSid && authToken ? twilio(accountSid, authToken) : null);
  }

  isConfigured() {
    return Boolean(this.client);
  }

  async sendMms(to, body, mediaUrl) {
    if (!this.client) throw new Error('Twilio client not configured (missing TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN)');
    return this.client.messages.create({ to, from: this.fromNumber, body, mediaUrl: [mediaUrl] });
  }
}

module.exports = { Notifier };
