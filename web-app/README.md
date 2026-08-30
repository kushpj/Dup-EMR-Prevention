# web-app

A mobile web app for confirming appointments — works on any phone's
browser (iPhone, Android, anything), no app install or App Store needed.
This replaces the earlier native SwiftUI iPhone prototype with the same
core flow, implemented as a plain Node/Express backend + static HTML/JS
frontend.

> **Status: prototype/demo.** Data is mocked and in-memory. Unlike the
> earlier iOS app (which could only be hand-written without a compiler
> available), this one has actually been run: unit/API tests, and a real
> headless-Chromium end-to-end test that drives the actual page — camera
> capture included. See [Verified behavior](#verified-behavior).

## How it works

1. **Find your appointment** — patient enters last name + date of birth
   in the browser. `GET /api/appointments` looks up matching upcoming
   appointments.
2. **Confirm it's you** — patient picks one of two paths, both using the
   browser's camera (`getUserMedia`):
   - **Confirm with Camera Match**: on first visit, captures a reference
     photo (simulating what a real EMR would already have on file). On
     return visits, captures a live photo and compares it to that
     reference.
   - **Text a Photo to Front Desk**: captures a photo and uploads it to
     the server, marking the appointment "pending front desk review."
     (This prototype doesn't actually deliver the photo anywhere — see
     [Limitations](#limitations--production-considerations). The
     `sms-service` component in this repo shows what real delivery to
     staff looks like, via MMS.)
3. **Duplicate check** — after either path, the server re-scans the mock
   patient index for other records that plausibly belong to the same
   person (same DOB, close/diacritic-variant last name, same phone) and
   shows them with a confidence score, so staff can review before
   creating a new chart.

The bundled demo data plants the same intentional duplicate as the rest of
this repo: "Maria Garcia" and "Maria García" are the same person with two
separate charts. Confirming Maria's appointment surfaces the "García"
chart as a 99%-confidence likely duplicate.

## Verified behavior

Unlike the SwiftUI app this replaces, this was actually executed:

- `npm test` — 7 tests (`node --test`) covering the fuzzy duplicate
  matcher, the image-similarity comparator, and the full API flow
  (lookup → register reference → confirm-face → duplicate flagged;
  confirm-photo → pending review; rejecting confirm-face with no
  reference photo on file).
- `npm run test:e2e` — a real headless-Chromium test (via Playwright)
  that loads the actual page, fakes `getUserMedia` with a canvas-based
  `MediaStream` (no physical camera needed), and drives the real
  find → capture → confirm → duplicate-warning flow through the UI,
  asserting on what's actually rendered.

What was **not** exercised: a real phone's camera/browser quirks, or any
real Twilio/MMS delivery (the "text a photo" path is fully local/mocked
here).

## Running it

```sh
npm install
npm test          # unit/API tests — portable, no browser needed
npm run test:e2e  # drives a real (headless) browser against the app
npm start         # http://localhost:3000
```

Open `http://localhost:3000` on your phone (same network) or in a desktop
browser with a webcam to try it. Camera access requires either
`localhost` or HTTPS — a phone on the same Wi-Fi hitting your computer's
LAN IP over plain HTTP will have its camera permission blocked by the
browser; use a tunnel (e.g. `ngrok`) or deploy behind HTTPS to test from
an actual phone.

Demo tip: search last name `Garcia`, DOB `1988-04-12` (or any April 1988
date) to see the full flow including the planted duplicate.

## Limitations & production considerations

- **"Face match" is not face recognition.** `faceSimilarity.js` compares
  the *whole captured frame* using Jimp's built-in perceptual hash
  (pHash) — there's no face detection/cropping (unlike the discontinued
  iOS version, which at least cropped to the detected face via Vision)
  and no liveness/anti-spoofing check. Its match threshold was only
  validated against synthetic geometric test images (see
  `test/faceSimilarity.test.js`), not real photos of faces — expect to
  need to retune it, and to eventually replace it with a vetted
  face-recognition SDK/vendor plus liveness detection and a documented
  accuracy/bias evaluation before this is anything but a demo.
- **"Text a Photo to Front Desk" doesn't deliver anywhere.** It uploads
  the photo to this server and marks the appointment pending — nothing
  notifies staff. `sms-service` in this repo already implements real
  delivery (MMS to a front-desk number); wiring the two together, or
  giving this app its own notification channel, is the natural next
  step.
- **No real backend.** Patients, appointments, and reference photos all
  live in memory (`mockStore.js`) and reset on every restart.
- **Captured/reference photos are held in server memory, unencrypted.**
  In production, any stored photo or biometric-adjacent data is PHI and
  needs encryption at rest, access controls, a retention/deletion policy,
  and explicit patient consent — the same caveat as the rest of this
  repo.
- **Duplicate matching is simplistic** — see the identical caveat in the
  top-level README; this is the same weighting approach ported across
  all three components in this repo.
- **No authentication.** Finding an appointment only requires a last name
  and date of birth — not a secure identity check on its own; the
  camera/photo step is meant to provide the actual identity confirmation.
- Any real deployment handling PHI needs a HIPAA risk assessment and
  security review beyond what this prototype's code has had.
