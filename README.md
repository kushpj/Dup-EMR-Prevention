# Dup-EMR-Prevention

An iPhone prototype for reducing duplicate electronic medical records (EMRs)
at check-in. A patient opens the app, finds their appointment, and confirms
their identity either by **live face comparison** or by **texting a photo to
the front desk**. Either path re-checks the patient's demographics against
the practice's records and flags any existing chart that might belong to the
same person, before staff create a new (duplicate) one.

> **Status: prototype/demo.** This is a self-contained SwiftUI app with
> mocked data — there is no real backend, EMR integration, or production
> biometric matching. See [Limitations & production considerations](#limitations--production-considerations)
> before using any of this beyond a demo.

## How it works

1. **Find your appointment** — patient enters last name + date of birth.
   The app looks up matching upcoming appointments (`MockAppointmentLookupService`).
2. **Confirm it's you** — patient picks one of two paths:
   - **Face Recognition**: on first visit, the app captures a reference
     photo (simulating what a real EMR would already have on file from
     registration). On return visits, it captures a live photo and compares
     it to that reference on-device.
   - **Text a Photo to Front Desk**: the app captures a photo and opens the
     native Messages compose sheet, pre-filled with the photo and appointment
     details, addressed to a front-desk number. The patient still has to tap
     Send — nothing is sent automatically. This marks the appointment
     "pending front desk review."
3. **Duplicate check** — after either confirmation path, the app re-scans
   the mock patient index for other records that plausibly belong to the
   same person (matching date of birth, phone number, and a fuzzy/diacritic-
   insensitive last-name comparison), and surfaces them with a confidence
   score and the matched reasons, so staff can review before creating a new
   chart. This is the actual duplicate-prevention step; the confirmation
   step just establishes which chart in the system the patient is here for.

The bundled demo data plants an intentional duplicate: "Maria Garcia" and
"Maria García" are the same person with two separate charts. Searching by
"Garcia" only finds the first chart (exact name lookups miss the accent),
but once her identity is confirmed at check-in, the fuzzy duplicate check
still surfaces the "García" chart as a likely match.

## Project structure

```
DupEMRPrevention/
  App/                    App entry point
  Models/                 Patient, Appointment, DuplicateMatch
  Services/
    MockDataStore.swift          in-memory mock MPI + schedule
    AppointmentLookupService.swift
    DuplicateMatchService.swift  fuzzy demographic matching
    FaceVerificationService.swift  Vision-based face comparison
    MessageComposerView.swift    MFMessageComposeViewController wrapper
  ViewModels/
    CheckInViewModel.swift
  Views/
    FindAppointmentView.swift
    ConfirmAppointmentView.swift
    CameraCaptureView.swift
    CheckInStatusView.swift
    UnavailableMessagingView.swift
  Resources/Assets.xcassets
project.yml               XcodeGen project spec
```

Everything is written against small protocols (`AppointmentLookupService`,
`DuplicateMatchService`) specifically so the mock implementations can be
swapped for real backend/EMR/MPI integrations without touching the views.

## Building & running

This code was written and reviewed in an environment without Xcode/macOS,
so **it has not been compiled or run** — treat it as a strong starting
point to open and build on a Mac, not as verified-working code. On first
open in Xcode, fix any small syntax issues Xcode's compiler flags before
relying on the flows below.

1. Install [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`).
2. From the repo root:
   ```
   xcodegen generate
   open DupEMRPrevention.xcodeproj
   ```
3. Run on a **physical iPhone** to exercise the real camera and Messages
   flows. The Simulator has no camera or SMS/iMessage capability — the app
   falls back to the photo library for capture and shows an "unavailable"
   screen instead of the Messages compose sheet.
4. On the "Find your appointment" screen, search last name `Garcia` with
   any date of birth in April 1988 to walk through the full flow, including
   the planted duplicate-chart detection.

No backend, App Store account, or provisioning beyond a normal free
developer signing identity is required to run it locally.

## Limitations & production considerations

This prototype deliberately cuts corners that a real product must not:

- **Face matching is not production biometrics.** `FaceVerificationService`
  crops the detected face and compares generic Vision "feature prints"
  (`VNGenerateImageFeaturePrintRequest`) — a reasonable stand-in for a demo,
  but it has no liveness/anti-spoofing check (a printed photo could pass)
  and isn't tuned for face recognition specifically. A production version
  needs a vetted face-recognition SDK/vendor, liveness detection, and a
  documented accuracy/bias evaluation.
- **No real backend.** Patients, appointments, and the "MPI" all live in
  `MockDataStore`, in memory, and reset on every launch. A real system needs
  an actual scheduling/EMR integration (e.g. HL7v2/FHIR) and a real Master
  Patient Index or record-linkage service.
- **Biometric and photo data handling.** Reference photos here are kept
  in memory only. In production, any stored photo or biometric template is
  PHI (and in some states/countries, subject to separate biometric privacy
  law, e.g. BIPA) — it needs encryption at rest, strict access controls,
  a retention/deletion policy, and explicit patient consent and opt-out
  (with the texted-photo path as a viable non-biometric alternative, as
  this prototype already offers).
- **Texted photos go over SMS/MMS**, which is not end-to-end encrypted.
  A production build should route this through a secure, audited channel
  (e.g. a HIPAA-compliant messaging or file-upload API with a signed URL)
  rather than carrier SMS/MMS, and only use `MFMessageComposeViewController`
  as a demo convenience.
- **Duplicate matching is simplistic.** `RuleBasedDuplicateMatchService`
  only weighs name/DOB/phone with hand-picked weights. Production MPI
  matching typically also considers address, insurance ID, and uses a
  validated probabilistic matching algorithm (e.g. Fellegi-Sunter), plus a
  human review/merge workflow on the staff side (out of scope here — this
  app only *surfaces* candidate duplicates, it doesn't merge charts).
- **No authentication.** Finding an appointment only requires a last name
  and date of birth, which is not a secure identity check on its own — it's
  meant to represent "look up my chart," with the subsequent face/photo
  step providing the actual identity confirmation.
- Any real deployment handling PHI needs a HIPAA risk assessment, a signed
  BAA with any cloud/vendor involved, and security review beyond what this
  prototype's code has had.

## License

No license specified yet.
