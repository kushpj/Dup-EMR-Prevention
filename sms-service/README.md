# sms-service

A two-way SMS/MMS backend for confirming appointments and flagging
duplicate EMR charts — the text-only companion flow to the
[`DupEMRPrevention`](../DupEMRPrevention) iPhone app.

> **Status: prototype/demo.** Data is mocked and in-memory; there is no
> real backend/EMR integration. Unlike the iOS app, this piece runs in a
> normal Node.js environment, so its logic **has** been executed and
> tested end-to-end (see [Verified behavior](#verified-behavior)) — but it
> has never been wired up to a real Twilio account or sent a real text.

## How it works

1. Staff (or the scheduling system) calls
   `POST /appointments/:id/send-confirmation`. The service texts the
   patient: *"Reply YES to confirm your appointment..."* and marks the
   appointment `awaitingConfirmation`.
2. The patient replies by text. Twilio forwards that reply to
   `POST /webhooks/sms`.
3. If the reply is a recognized confirmation (`yes`/`y`/`confirm`/`c`):
   - the appointment is marked `confirmed`,
   - the service re-scans the mock patient index for other records that
     plausibly belong to the same person (same DOB, close/diacritic-
     variant last name, same phone),
   - it sends an **MMS to front-desk staff** (not the patient) with the
     appointment details, the mock photo ID on file, and — if found — a
     duplicate-chart warning with a confidence score, so staff can verify
     before creating a new chart instead of a duplicate one.
   - the patient gets a text back confirming their appointment.
4. Any other reply gets a "reply YES" prompt; a reply from a number with
   no pending confirmation gets a polite fallback — nothing is confirmed
   or sent in either case.

The bundled mock data plants the same intentional duplicate as the iOS
app: "Maria Garcia" and "Maria García" are the same person with two
separate charts. Confirming Maria's appointment by text surfaces the
"García" chart to the front desk as a 99%-confidence likely duplicate.

## Verified behavior

This was actually run in a Node.js environment (unlike the Swift app,
which was hand-written without a compiler available). `npm test` runs 7
tests (`node --test`) covering: the fuzzy duplicate matcher, the full
confirm-by-text flow (including that it MMS's the front desk with the
duplicate warning and the correct photo-ID URL), the fallback for
unrecognized numbers/replies, and the mock ID card endpoint. A manual
end-to-end run against a live local server confirmed the same flow over
real HTTP requests.

What was **not** exercised: an actual Twilio account, a real inbound
webhook call from Twilio's infrastructure, or Twilio's request-signature
validation against a real signature (tests run with
`validateTwilioSignature: false`).

## Running it

```sh
npm install
npm test        # runs the test suite
npm start        # starts the server (reads .env if present)
```

To wire it to a real Twilio account:

1. Copy `.env.example` to `.env` and fill in `TWILIO_ACCOUNT_SID`,
   `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` (a number you've bought in
   Twilio), `FRONT_DESK_PHONE_NUMBER`, and `PUBLIC_BASE_URL` (the public
   URL this service is reachable at — must exactly match what you
   configure below, since Twilio's signature validation is computed
   against the full request URL).
2. In the Twilio console, set that number's "A message comes in" webhook
   to `POST {PUBLIC_BASE_URL}/webhooks/sms`.
3. Trigger a test: `curl -X POST {PUBLIC_BASE_URL}/appointments/{id}/send-confirmation`,
   then reply `YES` from the patient's phone.

## Endpoints

| Method | Path                                    | Purpose                                                             |
|--------|------------------------------------------|----------------------------------------------------------------------|
| GET    | `/health`                                | Liveness check                                                       |
| GET    | `/appointments`                          | List mock appointments (demo/debug convenience)                      |
| POST   | `/appointments/:id/send-confirmation`    | Text the patient to start the confirm flow                           |
| POST   | `/webhooks/sms`                          | Twilio inbound webhook — handles the patient's reply                 |
| GET    | `/id-photos/:patientId`                  | Serves the mock ID card image used as the MMS attachment             |

## Limitations & production considerations

- **The "ID photo" is a generated, clearly-labeled placeholder SVG**, not
  a real photo — this prototype has no real patient photos to work with.
  It's also served as SVG for readability; Twilio MMS requires
  JPEG/PNG/GIF, so a production build must serve the real on-file photo
  in one of those formats at the same route.
- **`POST /appointments/:id/send-confirmation` has no authentication.**
  In production this must only be callable by the scheduling
  system/staff console, not exposed publicly as it is here.
- **Twilio request-signature validation is on by default**
  (`validateTwilioSignature`, driven by `NODE_ENV !== 'test'`) to stop
  anyone from POSTing a forged `From`/`Body` pair to falsely confirm an
  appointment or trigger the front-desk MMS. Don't disable it outside of
  automated tests.
- **Phone matching is NANP-only** (last-10-digits compare) — a real
  deployment needs a real phone-number library (e.g. libphonenumber) to
  handle international numbers correctly.
- **Duplicate matching is simplistic** — see the same caveat in the
  top-level README; this reuses the identical weighting approach as the
  iOS app's Swift implementation, ported to JavaScript.
- **SMS/MMS is not end-to-end encrypted.** Sending patient names, MRNs,
  and a photo ID over carrier SMS/MMS is a real HIPAA/PHI consideration a
  production system must address (BAA with Twilio or an equivalent
  HIPAA-eligible messaging provider, and a documented risk assessment) —
  not just a hidden detail of "we used SMS."
- No persistence — all state resets on restart. A real system needs a
  real datastore and real EMR/scheduling integration.
