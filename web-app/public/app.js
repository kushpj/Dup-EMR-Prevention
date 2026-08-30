(() => {
  const els = {
    findSection: document.getElementById('find-section'),
    lastName: document.getElementById('last-name'),
    dateOfBirth: document.getElementById('date-of-birth'),
    findButton: document.getElementById('find-button'),
    resultsList: document.getElementById('results-list'),
    noResults: document.getElementById('no-results'),

    confirmSection: document.getElementById('confirm-section'),
    appointmentSummary: document.getElementById('appointment-summary'),
    faceConfirmButton: document.getElementById('face-confirm-button'),
    textPhotoButton: document.getElementById('text-photo-button'),
    confirmError: document.getElementById('confirm-error'),
    backToFind: document.getElementById('back-to-find'),

    cameraSection: document.getElementById('camera-section'),
    cameraTitle: document.getElementById('camera-title'),
    cameraInstructions: document.getElementById('camera-instructions'),
    cameraVideo: document.getElementById('camera-video'),
    cameraCanvas: document.getElementById('camera-canvas'),
    captureButton: document.getElementById('capture-button'),
    cameraCancelButton: document.getElementById('camera-cancel-button'),

    resultSection: document.getElementById('result-section'),
    resultTitle: document.getElementById('result-title'),
    resultMessage: document.getElementById('result-message'),
    duplicatesContainer: document.getElementById('duplicates-container'),
    restartButton: document.getElementById('restart-button'),
  };

  const state = {
    appointment: null,
    patient: null,
    cameraStream: null,
    cameraMode: null, // 'register' | 'confirm-face' | 'confirm-photo'
  };

  function showOnly(section) {
    for (const s of [els.findSection, els.confirmSection, els.cameraSection, els.resultSection]) {
      s.classList.toggle('hidden', s !== section);
    }
  }

  async function findAppointments() {
    const lastName = els.lastName.value.trim();
    const dateOfBirth = els.dateOfBirth.value;
    if (!lastName || !dateOfBirth) return;

    const res = await fetch(`/api/appointments?lastName=${encodeURIComponent(lastName)}&dateOfBirth=${encodeURIComponent(dateOfBirth)}`);
    const results = await res.json();

    els.resultsList.innerHTML = '';
    els.noResults.classList.toggle('hidden', results.length > 0);

    for (const { appointment, patient } of results) {
      const li = document.createElement('li');
      const when = new Date(appointment.startTime).toLocaleString();
      li.innerHTML = `<strong>${appointment.provider}</strong>${appointment.department}<br>${when}<br>${appointment.location}`;
      li.addEventListener('click', () => selectAppointment(appointment, patient));
      els.resultsList.appendChild(li);
    }
  }

  function selectAppointment(appointment, patient) {
    state.appointment = appointment;
    state.patient = patient;
    els.confirmError.classList.add('hidden');

    const when = new Date(appointment.startTime).toLocaleString();
    els.appointmentSummary.innerHTML = `
      <p><strong>${patient.firstName} ${patient.lastName}</strong> &middot; MRN ${patient.mrn}</p>
      <p>${appointment.provider} &mdash; ${appointment.department}<br>${when}<br>${appointment.location}</p>
    `;
    showOnly(els.confirmSection);
  }

  async function startCamera(mode, { title, instructions }) {
    state.cameraMode = mode;
    els.cameraTitle.textContent = title;
    els.cameraInstructions.textContent = instructions;
    showOnly(els.cameraSection);

    state.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    els.cameraVideo.srcObject = state.cameraStream;
    await els.cameraVideo.play();
  }

  function stopCamera() {
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach((track) => track.stop());
      state.cameraStream = null;
    }
    els.cameraVideo.srcObject = null;
  }

  function captureFrameAsDataUrl() {
    const { cameraVideo: video, cameraCanvas: canvas } = els;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  async function handleCapture() {
    const image = captureFrameAsDataUrl();
    const mode = state.cameraMode;
    stopCamera();

    if (mode === 'register') {
      await fetch(`/api/patients/${state.patient.id}/reference-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      });
      state.patient.hasReferencePhoto = true;
      await startCamera('confirm-face', {
        title: 'Confirm it’s you',
        instructions: 'Reference photo saved. Now capture a live photo to confirm your identity.',
      });
      return;
    }

    if (mode === 'confirm-face') {
      const res = await fetch(`/api/appointments/${state.appointment.id}/confirm-face`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      });
      const data = await res.json();
      if (!data.matched) {
        showOnly(els.confirmSection);
        els.confirmError.textContent = `We couldn't confirm your identity from that photo (similarity ${Math.round(data.similarity * 100)}%). Try again, or text a photo to the front desk instead.`;
        els.confirmError.classList.remove('hidden');
        return;
      }
      showResult({
        title: 'Checked in — identity confirmed',
        message: 'Your appointment is confirmed.',
        duplicates: data.duplicates,
      });
      return;
    }

    if (mode === 'confirm-photo') {
      const res = await fetch(`/api/appointments/${state.appointment.id}/confirm-photo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      });
      const data = await res.json();
      showResult({
        title: 'Photo sent — pending front desk review',
        message: 'A staff member will confirm your check-in shortly.',
        duplicates: data.duplicates,
      });
    }
  }

  function showResult({ title, message, duplicates }) {
    els.resultTitle.textContent = title;
    els.resultMessage.textContent = message;
    els.duplicatesContainer.innerHTML = '';

    if (duplicates && duplicates.length > 0) {
      const heading = document.createElement('p');
      heading.innerHTML = '<strong>Possible existing record(s) found</strong><br>Front desk staff should review before creating a new chart.';
      els.duplicatesContainer.appendChild(heading);

      for (const match of duplicates) {
        const div = document.createElement('div');
        div.className = 'duplicate-match';
        div.innerHTML = `
          <span class="confidence">${Math.round(match.confidence * 100)}% match</span>
          <strong>${match.firstName} ${match.lastName}</strong><br>
          MRN ${match.mrn}
          <ul>${match.reasons.map((r) => `<li>${r}</li>`).join('')}</ul>
        `;
        els.duplicatesContainer.appendChild(div);
      }
    }

    showOnly(els.resultSection);
  }

  function resetToStart() {
    stopCamera();
    state.appointment = null;
    state.patient = null;
    els.lastName.value = '';
    els.dateOfBirth.value = '';
    els.resultsList.innerHTML = '';
    els.noResults.classList.add('hidden');
    showOnly(els.findSection);
  }

  els.findButton.addEventListener('click', findAppointments);
  els.backToFind.addEventListener('click', resetToStart);
  els.restartButton.addEventListener('click', resetToStart);
  els.captureButton.addEventListener('click', handleCapture);
  els.cameraCancelButton.addEventListener('click', () => {
    stopCamera();
    showOnly(els.confirmSection);
  });

  els.faceConfirmButton.addEventListener('click', () => {
    if (state.patient.hasReferencePhoto) {
      startCamera('confirm-face', {
        title: 'Confirm it’s you',
        instructions: 'Capture a live photo to confirm your identity.',
      });
    } else {
      startCamera('register', {
        title: 'First visit',
        instructions: 'Capture a reference photo for your chart.',
      });
    }
  });

  els.textPhotoButton.addEventListener('click', () => {
    startCamera('confirm-photo', {
      title: 'Text a Photo to Front Desk',
      instructions: 'Capture a photo to send to the front desk for review.',
    });
  });

  showOnly(els.findSection);
})();
