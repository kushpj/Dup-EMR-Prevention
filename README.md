# Dup-EMR-Prevention

Two prototypes for reducing duplicate electronic medical records (EMRs) at
check-in, sharing the same core idea: confirm the patient's identity, then
re-check their demographics against existing records and flag anything that
looks like the same person already has a chart — before staff create a
duplicate one.

- **[`web-app/`](./web-app)** — a mobile web app (Node/Express + plain
  HTML/JS). Works on any phone's browser, no app install needed. Patient
  finds their appointment, confirms via a browser camera-match or by
  submitting a photo — which, when a Twilio account is configured, gets
  MMS'd straight to the front desk (reusing `sms-service`'s delivery
  approach) along with any duplicate-chart warning.
- **[`sms-service/`](./sms-service)** — a text-only backend (Node/Express +
  Twilio). No app or browser needed at all: the clinic texts the patient,
  the patient just replies to confirm, and the front desk gets an MMS back
  with the ID photo on file and any duplicate-chart warning.

> **Status: prototype/demo**, both pieces. Data is mocked in both, there is
> no real backend/EMR integration, and neither has been used against a real
> Twilio account. Both, however, **have actually been run and tested** in
> this environment (Node + a real headless-Chromium browser were available
> here) — see each component's own README for exactly what was verified and
> what a production version would still need.

## Mobile web app (`web-app/`)

A web-based prototype for reducing duplicate electronic medical records
(EMRs) at check-in. A patient opens the page on their phone, finds their
appointment, and confirms their identity either by a **browser camera
match** or by **submitting a photo for the front desk to review**. Either
path re-checks the patient's demographics against the practice's records
and flags any existing chart that might belong to the same person, before
staff create a new (duplicate) one.

> **Status: prototype/demo.** A self-contained Node/Express app with
> mocked data — there is no real backend, EMR integration, or production
> biometric matching. See
> [`web-app/README.md`](./web-app/README.md#limitations--production-considerations)
> before using any of this beyond a demo.

### How it works

1. **Find your appointment** — patient enters last name + date of birth.
   `GET /api/appointments` looks up matching upcoming appointments.
2. **Confirm it's you** — patient picks one of two paths, both using the
   browser's camera:
   - **Confirm with Camera Match**: on first visit, captures a reference
     photo (simulating what a real EMR would already have on file from
     registration). On return visits, captures a live photo and compares
     it to that reference.
   - **Text a Photo to Front Desk**: captures a photo and uploads it,
     marking the appointment "pending front desk review." If a Twilio
     account is configured, the server MMS's the front desk that photo
     plus any duplicate warning; without one configured, this step still
     runs end-to-end but skips sending, so the demo works with zero setup.
3. **Duplicate check** — after either path, the server re-scans the mock
   patient index for other records that plausibly belong to the same
   person (matching date of birth, phone number, and a fuzzy/diacritic-
   insensitive last-name comparison), and surfaces them with a confidence
   score and the matched reasons, so staff can review before creating a new
   chart. This is the actual duplicate-prevention step; the confirmation
   step just establishes which chart in the system the patient is here for.

The bundled demo data plants an intentional duplicate: "Maria Garcia" and
"Maria García" are the same person with two separate charts. Searching by
"Garcia" only finds the first chart (exact name lookups miss the accent),
but once her identity is confirmed at check-in, the fuzzy duplicate check
still surfaces the "García" chart as a likely match.

### Project structure

```
web-app/
  src/
    data/mockStore.js            in-memory mock MPI + schedule
    services/
      duplicateMatchService.js   fuzzy demographic matching
      faceSimilarity.js          perceptual-hash image comparison
    routes/api.js
    app.js / server.js
  public/                        static HTML/CSS/JS frontend
  test/                          unit, API, and browser (Playwright) tests
```

### Running it

```sh
cd web-app
npm install
npm test          # unit/API tests — portable, no browser needed
npm run test:e2e  # drives a real (headless) browser against the app
npm start         # http://localhost:3000
```

This was actually executed in this environment: `npm test` runs 8 tests
covering the duplicate matcher, the image-similarity comparator, the full
API flow, and the MMS-delivery path (verified against a fake notifier, not
a real Twilio account); `npm run test:e2e` drives an actual headless Chromium
browser through the real find → capture → confirm → duplicate-warning UI
flow, with a faked camera feeding real `<video>`/`<canvas>` capture code —
not a mock of the app logic. See
[`web-app/README.md`](./web-app/README.md#verified-behavior) for details.

Demo tip: search last name `Garcia`, DOB `1988-04-12` to walk through the
full flow including the planted duplicate-chart detection. Camera access
needs `localhost` or HTTPS — testing from an actual phone over plain HTTP
on your LAN will have the camera blocked by the browser.

### Limitations & production considerations

This prototype deliberately cuts corners that a real product must not:

- **"Face match" is not face recognition.** It compares the whole
  captured frame via perceptual hashing (no face detection/cropping, no
  liveness/anti-spoofing check), and its match threshold was only
  validated against synthetic test images, not real photos of faces. A
  production version needs a vetted face-recognition SDK/vendor, liveness
  detection, and a documented accuracy/bias evaluation.
- **~~The submitted-photo URL is unauthenticated~~ — fixed.** It now
  requires a time-limited, HMAC-signed link; the bare route returns 403.
  See `web-app/README.md` for what's still worth tightening (a shared
  secret across instances in a multi-instance deployment).
- **MMS is not end-to-end encrypted.** Sending a patient's name, MRN, and
  photo over carrier MMS needs a BAA with Twilio (or an equivalent
  HIPAA-eligible provider) and a documented risk assessment in production
  — the same caveat as `sms-service`.
- **No real backend.** Patients, appointments, and reference photos all
  live in memory and reset on every restart. A real system needs an
  actual scheduling/EMR integration (e.g. HL7v2/FHIR) and a real Master
  Patient Index or record-linkage service.
- **Photo data handling.** Captured/reference photos are held in server
  memory, unencrypted. In production, any stored photo or biometric-
  adjacent data is PHI (and in some states/countries, subject to separate
  biometric privacy law, e.g. BIPA) — it needs encryption at rest, strict
  access controls, a retention/deletion policy, and explicit patient
  consent and opt-out.
- **Duplicate matching is simplistic.** Only weighs name/DOB/phone with
  hand-picked weights. Production MPI matching typically also considers
  address, insurance ID, and uses a validated probabilistic matching
  algorithm (e.g. Fellegi-Sunter), plus a human review/merge workflow on
  the staff side (out of scope here — this app only *surfaces* candidate
  duplicates, it doesn't merge charts).
- **No authentication.** Finding an appointment only requires a last name
  and date of birth, which is not a secure identity check on its own — it's
  meant to represent "look up my chart," with the subsequent camera/photo
  step providing the actual identity confirmation.
- Any real deployment handling PHI needs a HIPAA risk assessment, a signed
  BAA with any cloud/vendor involved, and security review beyond what this
  prototype's code has had.

## Text-only backend (`sms-service/`)

A Node/Express + Twilio backend implementing a different confirmation
channel: no app or browser at all, just SMS. The clinic texts the patient a
confirmation request; the patient replies `YES`; the service marks the
appointment confirmed, runs the same duplicate-chart check against the
mock patient index, and sends an **MMS to front-desk staff** (not the
patient) with the appointment details, the mock photo ID on file, and any
duplicate warning.

This piece was actually run and tested in this environment — see
[`sms-service/README.md`](./sms-service/README.md) for the full writeup,
setup instructions (`npm install && npm test`), the endpoint list, and its
own limitations section (mock ID photo, no auth on the staff-triggered
endpoint, Twilio signature validation, NANP-only phone matching, and the
SMS/MMS-is-not-encrypted PHI caveat).

## License

No license specified yet.
