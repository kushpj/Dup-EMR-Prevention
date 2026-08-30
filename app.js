(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const els = {
    themeToggle: $('themeToggle'),
    themeToggleLabel: $('themeToggleLabel'),
    dropZone: $('dropZone'),
    fileBtn: $('fileBtn'),
    fileInput: $('fileInput'),
    micBtn: $('micBtn'),
    sourceStatus: $('sourceStatus'),
    player: $('player'),
    transport: $('transport'),
    playPauseBtn: $('playPauseBtn'),
    seekBar: $('seekBar'),
    timeLabel: $('timeLabel'),
    presetStatus: $('presetStatus'),
    advancedToggle: $('advancedToggle'),
    advancedPanel: $('advancedPanel'),
    waveCanvas: $('waveCanvas'),
    freqCanvas: $('freqCanvas'),
    pitchReadout: $('pitchReadout'),
    pitchMarker: $('pitchMarker'),
    beatPulse: $('beatPulse'),
    recordBtn: $('recordBtn'),
    downloadLink: $('downloadLink'),
  };

  const sliders = ['bass', 'lowMidCut', 'vocalPresence', 'treble', 'compression', 'vocalFocus', 'declutter', 'tempo', 'masterVolume']
    .reduce((acc, id) => { acc[id] = { input: $(id), out: $(id + 'Val') }; return acc; }, {});

  const PRESETS = {
    vocal: { bass: -6, lowMidCut: -4, vocalPresence: 8, treble: -3, compression: 55, vocalFocus: 180, declutter: 20 },
    rhythm: { bass: 4, lowMidCut: -2, vocalPresence: 0, treble: -4, compression: 70, vocalFocus: 100, declutter: 10 },
    warm: { bass: 2, lowMidCut: -6, vocalPresence: 3, treble: -8, compression: 60, vocalFocus: 130, declutter: 45 },
    flat: { bass: 0, lowMidCut: 0, vocalPresence: 0, treble: 0, compression: 0, vocalFocus: 100, declutter: 0 },
  };
  const PRESET_LABELS = {
    vocal: 'Vocal & Lyrics Clarity', rhythm: 'Rhythm Focus', warm: 'Warm & Simple', flat: 'Flat / Off (unprocessed)',
  };

  let audioCtx = null;
  let fileSourceNode = null;
  let micSourceNode = null;
  let micStream = null;

  let inputGain, splitter, midSum, invR, sideSum, midToL, sideToL, midToR, sideToR, merger;
  let dryGain, wetGain, declutterOut;
  let lowBandFilter, midBandFilter, highBandFilter, lowComp, midComp, highComp, lowOutGain, midOutGain, highOutGain;
  let eqLowShelf, eqLowMid, eqPresence, eqHighShelf;
  let masterCompressor, masterGain, mainAnalyser, silentSink;
  let lowTapFilter, lowTapAnalyser, lowTapSink;
  let mediaStreamDest, mediaRecorder, recordedChunks = [];

  function buildGraph() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    inputGain = audioCtx.createGain();
    splitter = audioCtx.createChannelSplitter(2);

    midSum = audioCtx.createGain(); midSum.gain.value = 0.5;
    invR = audioCtx.createGain(); invR.gain.value = -1;
    sideSum = audioCtx.createGain(); sideSum.gain.value = 0.5;

    midToL = audioCtx.createGain();
    sideToL = audioCtx.createGain(); sideToL.gain.value = 1;
    midToR = audioCtx.createGain();
    sideToR = audioCtx.createGain(); sideToR.gain.value = -1;

    merger = audioCtx.createChannelMerger(2);

    inputGain.connect(splitter);
    splitter.connect(midSum, 0);
    splitter.connect(midSum, 1);
    splitter.connect(sideSum, 0);
    splitter.connect(invR, 1);
    invR.connect(sideSum);

    midSum.connect(midToL);
    sideSum.connect(sideToL);
    midToL.connect(merger, 0, 0);
    sideToL.connect(merger, 0, 0);

    midSum.connect(midToR);
    sideSum.connect(sideToR);
    midToR.connect(merger, 0, 1);
    sideToR.connect(merger, 0, 1);

    dryGain = audioCtx.createGain();
    wetGain = audioCtx.createGain(); wetGain.gain.value = 0;
    declutterOut = audioCtx.createGain();

    merger.connect(dryGain);
    dryGain.connect(declutterOut);

    lowBandFilter = audioCtx.createBiquadFilter(); lowBandFilter.type = 'lowpass'; lowBandFilter.frequency.value = 300;
    midBandFilter = audioCtx.createBiquadFilter(); midBandFilter.type = 'bandpass'; midBandFilter.frequency.value = 1500; midBandFilter.Q.value = 0.7;
    highBandFilter = audioCtx.createBiquadFilter(); highBandFilter.type = 'highpass'; highBandFilter.frequency.value = 3000;

    lowComp = audioCtx.createDynamicsCompressor(); lowComp.threshold.value = -30; lowComp.ratio.value = 4; lowComp.attack.value = 0.01; lowComp.release.value = 0.2;
    midComp = audioCtx.createDynamicsCompressor(); midComp.threshold.value = -35; midComp.ratio.value = 6; midComp.attack.value = 0.005; midComp.release.value = 0.15;
    highComp = audioCtx.createDynamicsCompressor(); highComp.threshold.value = -30; highComp.ratio.value = 4; highComp.attack.value = 0.005; highComp.release.value = 0.15;

    lowOutGain = audioCtx.createGain(); lowOutGain.gain.value = 1;
    midOutGain = audioCtx.createGain(); midOutGain.gain.value = 1;
    highOutGain = audioCtx.createGain(); highOutGain.gain.value = 1;

    merger.connect(lowBandFilter);
    merger.connect(midBandFilter);
    merger.connect(highBandFilter);
    lowBandFilter.connect(lowComp); lowComp.connect(lowOutGain); lowOutGain.connect(wetGain);
    midBandFilter.connect(midComp); midComp.connect(midOutGain); midOutGain.connect(wetGain);
    highBandFilter.connect(highComp); highComp.connect(highOutGain); highOutGain.connect(wetGain);
    wetGain.connect(declutterOut);

    eqLowShelf = audioCtx.createBiquadFilter(); eqLowShelf.type = 'lowshelf'; eqLowShelf.frequency.value = 150;
    eqLowMid = audioCtx.createBiquadFilter(); eqLowMid.type = 'peaking'; eqLowMid.frequency.value = 450; eqLowMid.Q.value = 1;
    eqPresence = audioCtx.createBiquadFilter(); eqPresence.type = 'peaking'; eqPresence.frequency.value = 2500; eqPresence.Q.value = 1;
    eqHighShelf = audioCtx.createBiquadFilter(); eqHighShelf.type = 'highshelf'; eqHighShelf.frequency.value = 6000;

    declutterOut.connect(eqLowShelf);
    eqLowShelf.connect(eqLowMid);
    eqLowMid.connect(eqPresence);
    eqPresence.connect(eqHighShelf);

    masterCompressor = audioCtx.createDynamicsCompressor();
    masterCompressor.threshold.value = -6; masterCompressor.ratio.value = 1; masterCompressor.attack.value = 0.01; masterCompressor.release.value = 0.25;

    masterGain = audioCtx.createGain();
    mainAnalyser = audioCtx.createAnalyser();
    mainAnalyser.fftSize = 2048;

    eqHighShelf.connect(masterCompressor);
    masterCompressor.connect(masterGain);
    masterGain.connect(mainAnalyser);
    mainAnalyser.connect(audioCtx.destination);

    mediaStreamDest = audioCtx.createMediaStreamDestination();
    masterGain.connect(mediaStreamDest);

    lowTapFilter = audioCtx.createBiquadFilter(); lowTapFilter.type = 'lowpass'; lowTapFilter.frequency.value = 150;
    lowTapAnalyser = audioCtx.createAnalyser(); lowTapAnalyser.fftSize = 512;
    lowTapSink = audioCtx.createGain(); lowTapSink.gain.value = 0;
    eqLowShelf.connect(lowTapFilter);
    lowTapFilter.connect(lowTapAnalyser);
    lowTapAnalyser.connect(lowTapSink);
    lowTapSink.connect(audioCtx.destination);
  }

  function connectFileSource() {
    if (micSourceNode) { try { micSourceNode.disconnect(); } catch (e) {} }
    if (!fileSourceNode) fileSourceNode = audioCtx.createMediaElementSource(els.player);
    try { fileSourceNode.disconnect(); } catch (e) {}
    fileSourceNode.connect(inputGain);
  }

  function connectMicSource(stream) {
    if (fileSourceNode) { try { fileSourceNode.disconnect(); } catch (e) {} }
    if (micSourceNode) { try { micSourceNode.disconnect(); } catch (e) {} }
    micSourceNode = audioCtx.createMediaStreamSource(stream);
    micSourceNode.connect(inputGain);
  }

  function dbSlider(el) { return parseFloat(el.value); }

  function applyParams() {
    const v = (id) => parseFloat(sliders[id].input.value);

    eqLowShelf.gain.value = v('bass');
    eqLowMid.gain.value = v('lowMidCut');
    eqPresence.gain.value = v('vocalPresence');
    eqHighShelf.gain.value = v('treble');

    const comp = v('compression') / 100;
    masterCompressor.threshold.value = -6 - comp * 34;
    masterCompressor.ratio.value = 1 + comp * 9;

    const focus = v('vocalFocus') / 100;
    midToL.gain.value = focus;
    midToR.gain.value = focus;

    const declut = v('declutter') / 100;
    wetGain.gain.value = declut;
    dryGain.gain.value = 1 - declut;

    const rate = v('tempo') / 100;
    els.player.playbackRate = rate;
    els.player.preservesPitch = true;
    els.player.mozPreservesPitch = true;
    els.player.webkitPreservesPitch = true;

    masterGain.gain.value = v('masterVolume') / 100;

    sliders.bass.out.textContent = `${v('bass')} dB`;
    sliders.lowMidCut.out.textContent = `${v('lowMidCut')} dB`;
    sliders.vocalPresence.out.textContent = `${v('vocalPresence')} dB`;
    sliders.treble.out.textContent = `${v('treble')} dB`;
    sliders.compression.out.textContent = `${v('compression')}%`;
    sliders.vocalFocus.out.textContent = `${focus.toFixed(1)}x`;
    sliders.declutter.out.textContent = `${v('declutter')}%`;
    sliders.tempo.out.textContent = `${v('tempo')}%`;
    sliders.masterVolume.out.textContent = `${v('masterVolume')}%`;
  }

  function setPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    Object.entries(p).forEach(([key, val]) => { if (sliders[key]) sliders[key].input.value = val; });
    applyParams();
    els.presetStatus.textContent = `Mode: ${PRESET_LABELS[name]}`;
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === name));
    });
  }

  function ensureCtx() {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function initFileHandling() {
    const openPicker = () => els.fileInput.click();
    els.fileBtn.addEventListener('click', openPicker);
    els.dropZone.addEventListener('click', openPicker);
    els.dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); }
    });
    els.dropZone.addEventListener('dragover', (e) => { e.preventDefault(); els.dropZone.classList.add('dragover'); });
    els.dropZone.addEventListener('dragleave', () => els.dropZone.classList.remove('dragover'));
    els.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      els.dropZone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file) loadFile(file);
    });
    els.fileInput.addEventListener('change', () => {
      const file = els.fileInput.files[0];
      if (file) loadFile(file);
    });
  }

  function loadFile(file) {
    ensureCtx();
    stopMic();
    const url = URL.createObjectURL(file);
    els.player.src = url;
    els.player.hidden = false;
    els.transport.hidden = false;
    connectFileSource();
    els.sourceStatus.textContent = `Loaded: ${file.name}`;
    els.player.play().catch(() => {});
  }

  function stopMic() {
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
      els.micBtn.setAttribute('aria-pressed', 'false');
      els.micBtn.textContent = '🎤 Use microphone instead';
    }
  }

  async function toggleMic() {
    if (micStream) { stopMic(); if (fileSourceNode) connectFileSource(); return; }
    ensureCtx();
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      connectMicSource(micStream);
      els.micBtn.setAttribute('aria-pressed', 'true');
      els.micBtn.textContent = '⏹ Stop microphone';
      els.sourceStatus.textContent = 'Listening to microphone input.';
      els.transport.hidden = true;
    } catch (err) {
      els.sourceStatus.textContent = 'Microphone access was denied or unavailable.';
    }
  }

  function initTransport() {
    els.playPauseBtn.addEventListener('click', () => {
      ensureCtx();
      if (els.player.paused) els.player.play(); else els.player.pause();
    });
    els.player.addEventListener('play', () => { els.playPauseBtn.textContent = '⏸ Pause'; });
    els.player.addEventListener('pause', () => { els.playPauseBtn.textContent = '▶ Play'; });
    els.player.addEventListener('timeupdate', () => {
      if (!els.player.duration) return;
      const pct = (els.player.currentTime / els.player.duration) * 1000;
      els.seekBar.value = pct;
      els.timeLabel.textContent = `${fmtTime(els.player.currentTime)} / ${fmtTime(els.player.duration)}`;
    });
    els.seekBar.addEventListener('input', () => {
      if (!els.player.duration) return;
      els.player.currentTime = (els.seekBar.value / 1000) * els.player.duration;
    });
  }

  function fmtTime(t) {
    if (!isFinite(t)) return '0:00';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function initSliders() {
    Object.values(sliders).forEach(({ input }) => {
      input.addEventListener('input', () => {
        applyParams();
        document.querySelectorAll('.preset-btn').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        els.presetStatus.textContent = 'Mode: Custom';
      });
    });
  }

  function initPresets() {
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => setPreset(btn.dataset.preset));
    });
  }

  function initAdvancedToggle() {
    els.advancedToggle.addEventListener('click', () => {
      const expanded = els.advancedToggle.getAttribute('aria-expanded') === 'true';
      els.advancedToggle.setAttribute('aria-expanded', String(!expanded));
      els.advancedPanel.hidden = expanded;
      els.advancedToggle.textContent = expanded ? '3. Fine-tune manually ▾' : '3. Fine-tune manually ▴';
    });
  }

  function initTheme() {
    const stored = localStorage.getItem('cleartune-theme');
    if (stored === 'light') applyTheme('light');
    els.themeToggle.addEventListener('click', () => {
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      applyTheme(isLight ? 'dark' : 'light');
    });
  }

  function applyTheme(mode) {
    if (mode === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
      els.themeToggleLabel.textContent = 'Switch to dark mode';
      els.themeToggle.setAttribute('aria-pressed', 'true');
    } else {
      document.documentElement.removeAttribute('data-theme');
      els.themeToggleLabel.textContent = 'Switch to light mode';
      els.themeToggle.setAttribute('aria-pressed', 'false');
    }
    try { localStorage.setItem('cleartune-theme', mode); } catch (e) {}
  }

  function initRecording() {
    els.recordBtn.addEventListener('click', () => {
      if (!audioCtx) { els.sourceStatus.textContent = 'Load an audio source first.'; return; }
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        return;
      }
      recordedChunks = [];
      const mimeCandidates = ['audio/webm', 'audio/ogg'];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      mediaRecorder = mimeType ? new MediaRecorder(mediaStreamDest.stream, { mimeType }) : new MediaRecorder(mediaStreamDest.stream);
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.push(e.data); };
      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        els.downloadLink.href = url;
        const ext = (mediaRecorder.mimeType || '').includes('ogg') ? 'ogg' : 'webm';
        els.downloadLink.download = `cleartune-clip.${ext}`;
        els.downloadLink.hidden = false;
        els.recordBtn.textContent = '⏺ Start recording processed audio';
        els.recordBtn.setAttribute('aria-pressed', 'false');
      };
      mediaRecorder.start();
      els.recordBtn.textContent = '⏹ Stop recording';
      els.recordBtn.setAttribute('aria-pressed', 'true');
    });
  }

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function autoCorrelate(buf, sampleRate) {
    const SIZE = buf.length;
    let rms = 0;
    for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / SIZE);
    if (rms < 0.01) return -1;

    let r1 = 0, r2 = SIZE - 1;
    const thresh = 0.2;
    for (let i = 0; i < SIZE / 2; i++) { if (Math.abs(buf[i]) < thresh) { r1 = i; break; } }
    for (let i = 1; i < SIZE / 2; i++) { if (Math.abs(buf[SIZE - i]) < thresh) { r2 = SIZE - i; break; } }
    const trimmed = buf.slice(r1, r2);
    const n = trimmed.length;
    const c = new Array(n).fill(0);
    for (let lag = 0; lag < n; lag++) {
      for (let i = 0; i < n - lag; i++) c[lag] += trimmed[i] * trimmed[i + lag];
    }
    let d = 0;
    while (d < n - 1 && c[d] > c[d + 1]) d++;
    let maxVal = -1, maxPos = -1;
    for (let i = d; i < n; i++) {
      if (c[i] > maxVal) { maxVal = c[i]; maxPos = i; }
    }
    let T0 = maxPos;
    if (T0 <= 0) return -1;
    const x1 = c[T0 - 1] || 0, x2 = c[T0] || 0, x3 = c[T0 + 1] || 0;
    const a = (x1 + x3 - 2 * x2) / 2;
    const b = (x3 - x1) / 2;
    if (a) T0 = T0 - b / (2 * a);
    return sampleRate / T0;
  }

  function freqToNote(freq) {
    const midi = 69 + 12 * Math.log2(freq / 440);
    const rounded = Math.round(midi);
    const cents = Math.round((midi - rounded) * 100);
    const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
    const octave = Math.floor(rounded / 12) - 1;
    return { name, octave, cents, midi: rounded };
  }

  let waveCtx, freqCtx;
  let lastBeatTime = 0;
  let beatAvg = 0;
  let pitchTimer = 0;

  function initVisuals() {
    waveCtx = els.waveCanvas.getContext('2d');
    freqCtx = els.freqCanvas.getContext('2d');
    requestAnimationFrame(draw);
  }

  function draw(ts) {
    requestAnimationFrame(draw);
    if (!audioCtx || !mainAnalyser) return;

    const timeData = new Uint8Array(mainAnalyser.fftSize);
    mainAnalyser.getByteTimeDomainData(timeData);
    drawWave(timeData);

    const freqData = new Uint8Array(mainAnalyser.frequencyBinCount);
    mainAnalyser.getByteFrequencyData(freqData);
    drawFreq(freqData);

    if (!pitchTimer || ts - pitchTimer > 90) {
      pitchTimer = ts;
      const floatData = new Float32Array(mainAnalyser.fftSize);
      mainAnalyser.getFloatTimeDomainData(floatData);
      const freq = autoCorrelate(floatData, audioCtx.sampleRate);
      updatePitch(freq);
    }

    if (lowTapAnalyser) {
      const lowData = new Float32Array(lowTapAnalyser.fftSize);
      lowTapAnalyser.getFloatTimeDomainData(lowData);
      let sum = 0;
      for (let i = 0; i < lowData.length; i++) sum += lowData[i] * lowData[i];
      const energy = Math.sqrt(sum / lowData.length);
      detectBeat(energy, ts);
    }
  }

  function drawWave(data) {
    const w = els.waveCanvas.width, h = els.waveCanvas.height;
    waveCtx.clearRect(0, 0, w, h);
    waveCtx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#2dd4bf';
    waveCtx.lineWidth = 2;
    waveCtx.beginPath();
    const step = w / data.length;
    for (let i = 0; i < data.length; i++) {
      const y = (data[i] / 255) * h;
      const x = i * step;
      if (i === 0) waveCtx.moveTo(x, y); else waveCtx.lineTo(x, y);
    }
    waveCtx.stroke();
  }

  function drawFreq(data) {
    const w = els.freqCanvas.width, h = els.freqCanvas.height;
    freqCtx.clearRect(0, 0, w, h);
    const barCount = 64;
    const groupSize = Math.floor(data.length / barCount);
    const sampleRate = audioCtx.sampleRate;
    const binHz = sampleRate / mainAnalyser.fftSize;
    const barWidth = w / barCount;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#2dd4bf';
    const warn = getComputedStyle(document.documentElement).getPropertyValue('--warn') || '#fb923c';
    for (let b = 0; b < barCount; b++) {
      let sum = 0;
      const startBin = b * groupSize;
      for (let i = 0; i < groupSize; i++) sum += data[startBin + i] || 0;
      const avg = sum / groupSize;
      const barH = (avg / 255) * h;
      const centerHz = (startBin + groupSize / 2) * binHz;
      freqCtx.fillStyle = (centerHz >= 1000 && centerHz <= 4000) ? warn : accent;
      freqCtx.fillRect(b * barWidth, h - barH, barWidth - 1, barH);
    }
  }

  function updatePitch(freq) {
    if (freq && freq > 0 && freq < 1500) {
      const note = freqToNote(freq);
      els.pitchReadout.textContent = `${note.name}${note.octave} · ${freq.toFixed(0)} Hz`;
      const minMidi = 40, maxMidi = 88;
      const pct = Math.max(0, Math.min(100, ((note.midi - minMidi) / (maxMidi - minMidi)) * 100));
      els.pitchMarker.style.left = `${pct}%`;
    } else {
      els.pitchReadout.textContent = '—';
    }
  }

  function detectBeat(energy, ts) {
    beatAvg = beatAvg === 0 ? energy : beatAvg * 0.92 + energy * 0.08;
    const threshold = Math.max(0.02, beatAvg * 1.5);
    if (energy > threshold && ts - lastBeatTime > 220) {
      lastBeatTime = ts;
      els.beatPulse.classList.add('hit');
      setTimeout(() => els.beatPulse.classList.remove('hit'), 90);
    }
  }

  function init() {
    buildGraph();
    initTheme();
    initFileHandling();
    initTransport();
    initSliders();
    initPresets();
    initAdvancedToggle();
    initRecording();
    initVisuals();
    els.micBtn.addEventListener('click', toggleMic);
    setPreset('flat');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
