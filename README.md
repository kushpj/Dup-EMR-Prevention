# ClearTune

A browser-based app that reshapes music to be easier to hear and enjoy for people with cochlear implants (CIs).

Cochlear implants tend to preserve loudness and rhythm cues well, but compress and blur fine pitch and harmonic detail, which is why complex, densely-arranged music can sound muddy or hard to follow. ClearTune addresses this with real-time audio processing plus visual aids that give a second channel for the cues that are hardest to hear through an implant.

## Features

- **EQ tuned for CI perception** — reduces muddy low-mid buildup, boosts the ~2.5 kHz vocal-presence range that carries lyrics and consonants, and smooths harsh high harmonics.
- **Dynamic range compression** — narrows the gap between loud and quiet passages to fit a CI's narrower usable loudness range.
- **Vocal / center focus** — a mid-side stereo technique that boosts center-panned content (usually lead vocals) relative to wide stereo instrumentation.
- **De-clutter (multiband simplification)** — independently compresses low/mid/high bands to reduce simultaneous complexity and masking.
- **Tempo control** — slows playback without changing pitch, giving more time to process each note and word.
- **Listening presets** — Vocal & Lyrics Clarity, Rhythm Focus, Warm & Simple, or Flat/Off for comparison — plus full manual control.
- **Visual listening aids** — live waveform, a frequency display with the vocal range highlighted, a pitch/note readout with a piano-roll indicator, and a beat-pulse flash synced to detected rhythm — since visual reinforcement helps compensate for reduced pitch resolution.
- **File or microphone input**, with an option to record and download the processed output as a clip.

Everything runs client-side using the Web Audio API — no server, build step, or account required.

## Running it

Open `index.html` directly in a modern browser (Chrome, Edge, or Firefox), or serve the folder locally:

```
python3 -m http.server 8080
```

then visit `http://localhost:8080`. A local server avoids browser restrictions some browsers place on microphone access and audio decoding under the `file://` protocol.

## Files

- `index.html` — app layout and controls
- `style.css` — accessible, high-contrast styling with a light/dark theme toggle
- `app.js` — the Web Audio processing graph, presets, pitch/beat detection, and UI wiring

## Disclaimer

This is a personal listening aid, not a medical device. It does not replace audiologist-programmed implant settings, and results will vary by person, implant, and mapping.
