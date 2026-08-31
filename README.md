# Duplicate Patient Prevention — Prototype

⚠ **PROTOTYPE — SYNTHETIC DATA ONLY — NO PHI.** This app uses a made-up
list of fictional patients baked into the code. It does not connect to any
EHR, EMR, HIE, or other real healthcare system, and no real patient data is
ever entered, stored, or transmitted.

## What this demonstrates

A registration workflow that stops staff from accidentally creating a
duplicate patient record:

```
SEARCH → IDENTIFY POTENTIAL MATCH → REVIEW → BLOCK OR CREATE
```

A new patient record can never be created without first running a
duplicate-check search — this is enforced by the server, not just the UI.

## Run it

Everything runs locally — no external services, accounts, or internet
access are required once dependencies are installed. All patient data
comes from the bundled `server/data/patients.json` file.

### Windows (PowerShell)

1. Install [Node.js LTS](https://nodejs.org/) if you don't already have it
   (this also installs `npm`). Verify with:

   ```powershell
   node -v
   npm -v
   ```

2. Unzip this project, then open PowerShell in the extracted folder (right-click
   the folder → "Open in Terminal", or `cd` to its path):

   ```powershell
   cd "$HOME\Downloads\duplicate-patient-prevention"
   ```

3. Install dependencies (one-time; downloads packages into a local
   `node_modules` folder, not tracked or included in the ZIP):

   ```powershell
   npm install
   ```

4. Start the app:

   ```powershell
   npm start
   ```

   You should see:

   ```
   Duplicate Patient Prevention prototype running at http://localhost:3000
   ```

5. Open **http://localhost:3000** in your browser (Edge, Chrome, or Firefox).

6. To stop the server, go back to the PowerShell window and press `Ctrl+C`.

If PowerShell blocks `npm.ps1` with a script-execution error, either run
`npm.cmd install` / `npm.cmd start` instead, or open the project in
**Command Prompt (cmd.exe)** instead of PowerShell — both avoid the
PowerShell execution-policy restriction without changing any system setting.

### macOS / Linux

```bash
npm install
npm start
```

Then open **http://localhost:3000** in your browser.

### Regenerating the synthetic data

`npm run seed` regenerates the synthetic patient list in
`server/data/patients.json` if you ever want a fresh batch (works the same
on Windows, macOS, or Linux).

## Tech stack

- **Backend:** Node.js + Express — one small server, no database server to install.
- **Data:** An in-memory JavaScript array seeded from a JSON file of ~47
  fictional patients. Anything you create during a session lives only in
  memory and resets when the server restarts (by design, for a demo).
- **Frontend:** Plain HTML/CSS/JavaScript, no build step or framework — the
  browser loads the files directly from `/public`.

## Project structure

```
server/
  index.js       Express app: API routes
  matcher.js      Weighted duplicate-matching algorithm
  store.js        In-memory "database" + counters + search tokens
  data/
    patients.json      Synthetic patient records
    generate.js         Script that generated patients.json
public/
  index.html      Single-page app shell (Register / Search / Dashboard tabs)
  css/styles.css
  js/app.js       Frontend logic — calls the API, renders each screen
```

## How duplicate detection works

Entered data is normalized (lowercased, punctuation/spacing stripped, phone
digits only, etc.) and compared against every synthetic patient using a
weighted score:

| Field       | Weight |
|-------------|--------|
| First/Last Name | 30% |
| Date of Birth   | 35% |
| Phone           | 20% |
| Email           | 10% |
| ZIP Code        | 5%  |

Names use fuzzy (edit-distance) matching to catch typos; DOB catches a
swapped day/month. Thresholds:

- 95–100%: Very High Match
- 85–94%: High Match
- 70–84%: Possible Match
- Below 70%: Low likelihood (no block)

A score of 70% or higher blocks record creation until the user either opens
the existing record or explicitly confirms, via a required checkbox, that
it is not the same patient.
