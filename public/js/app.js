(() => {
  'use strict';

  const CONFIRMATION_STATEMENT =
    'I have reviewed the potential match and confirmed that this is not the same patient.';

  // ----------------------------- Navigation -----------------------------
  const navTabs = document.querySelectorAll('.app-nav__tab');
  const views = document.querySelectorAll('.view');

  navTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.view;
      navTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
      views.forEach((v) => v.classList.toggle('is-active', v.id === `view-${target}`));
      if (target === 'dashboard') refreshStats();
    });
  });

  // ----------------------------- Register view -----------------------------
  const form = document.getElementById('patient-form');
  const formError = document.getElementById('form-error');
  const btnSearch = document.getElementById('btn-search');
  const btnClear = document.getElementById('btn-clear');

  const panels = {
    form: document.getElementById('panel-form'),
    loading: document.getElementById('panel-loading'),
    clear: document.getElementById('panel-clear'),
    match: document.getElementById('panel-match'),
    created: document.getElementById('panel-created'),
  };

  function showPanel(name) {
    Object.entries(panels).forEach(([key, el]) => {
      el.classList.toggle('is-hidden', key !== name);
    });
  }

  function setWorkflowStep(step) {
    const order = ['search', 'identify', 'review', 'decide'];
    const idx = order.indexOf(step);
    document.querySelectorAll('.workflow-step').forEach((el) => {
      const elIdx = order.indexOf(el.dataset.step);
      el.classList.toggle('is-current', elIdx === idx);
      el.classList.toggle('is-done', elIdx < idx);
    });
  }

  function getFormData() {
    const fd = new FormData(form);
    return {
      firstName: (fd.get('firstName') || '').toString().trim(),
      lastName: (fd.get('lastName') || '').toString().trim(),
      dob: (fd.get('dob') || '').toString().trim(),
      phone: (fd.get('phone') || '').toString().trim(),
      email: (fd.get('email') || '').toString().trim(),
      address: (fd.get('address') || '').toString().trim(),
      zip: (fd.get('zip') || '').toString().trim(),
      sex: (fd.get('sex') || '').toString().trim(),
    };
  }

  let lastSearchInput = null;
  let lastMatchResult = null;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;

    const data = getFormData();
    if (!data.firstName || !data.lastName || !data.dob) {
      formError.textContent = 'First name, last name, and date of birth are required to search.';
      formError.hidden = false;
      return;
    }

    lastSearchInput = data;
    showPanel('loading');
    setWorkflowStep('identify');

    try {
      const res = await fetch('/api/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Search failed.');

      lastMatchResult = payload;
      renderMatchResult(payload);
    } catch (err) {
      showPanel('form');
      setWorkflowStep('search');
      formError.textContent = err.message;
      formError.hidden = false;
    }
  });

  function resetForm() {
    form.reset();
    formError.hidden = true;
    lastSearchInput = null;
    lastMatchResult = null;
    document.getElementById('confirm-box').classList.add('is-hidden');
    document.getElementById('confirm-checkbox').checked = false;
    document.getElementById('btn-create-confirmed').disabled = true;
    showPanel('form');
    setWorkflowStep('search');
  }

  btnClear.addEventListener('click', resetForm);
  document.getElementById('btn-clear-back').addEventListener('click', resetForm);
  document.getElementById('btn-match-back').addEventListener('click', resetForm);
  document.getElementById('btn-created-new').addEventListener('click', resetForm);

  function renderMatchResult(payload) {
    if (!payload.blocked) {
      showPanel('clear');
      setWorkflowStep('decide');
      return;
    }

    setWorkflowStep('review');
    const top = payload.candidates[0];
    const p = top.patient;

    document.getElementById('match-tier-label').textContent =
      `${top.tier} — this may already be a registered patient.`;
    document.getElementById('m-id').textContent = p.id;
    document.getElementById('m-name').textContent = `${p.firstName} ${p.lastName}`;
    document.getElementById('m-dob').textContent = formatDob(p.dob);
    document.getElementById('m-phone').textContent = p.phone || '—';
    document.getElementById('m-zip').textContent = p.zip || '—';
    document.getElementById('m-score').textContent = `${top.score}%`;

    const fieldsEl = document.getElementById('m-fields');
    fieldsEl.innerHTML = '';
    if (top.matchingFields.length) {
      top.matchingFields.forEach((f) => {
        const chip = document.createElement('span');
        chip.className = 'chip';
        chip.textContent = f;
        fieldsEl.appendChild(chip);
      });
    } else {
      fieldsEl.innerHTML = '<span class="lookup-empty">No individual field scored strongly — overall weighted score triggered review.</span>';
    }

    const others = payload.candidates.slice(1);
    const otherWrap = document.getElementById('other-matches');
    const otherList = document.getElementById('other-matches-list');
    otherList.innerHTML = '';
    if (others.length) {
      otherWrap.classList.remove('is-hidden');
      others.forEach((c) => {
        const row = document.createElement('div');
        row.className = 'other-match-row';
        row.innerHTML = `
          <span>${escapeHtml(c.patient.firstName)} ${escapeHtml(c.patient.lastName)} · ${escapeHtml(c.patient.id)} · DOB ${formatDob(c.patient.dob)}</span>
          <span class="other-match-row__score">${c.score}% (${c.tier})</span>
        `;
        otherList.appendChild(row);
      });
    } else {
      otherWrap.classList.add('is-hidden');
    }

    document.getElementById('confirm-box').classList.add('is-hidden');
    document.getElementById('confirm-checkbox').checked = false;
    document.getElementById('btn-create-confirmed').disabled = true;

    showPanel('match');
  }

  document.getElementById('btn-open-existing').addEventListener('click', () => {
    if (!lastMatchResult) return;
    openPatientModal(lastMatchResult.candidates[0].patient);
  });

  document.getElementById('btn-not-same').addEventListener('click', () => {
    document.getElementById('confirm-box').classList.remove('is-hidden');
    document.getElementById('confirm-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  document.getElementById('confirm-checkbox').addEventListener('change', (e) => {
    document.getElementById('btn-create-confirmed').disabled = !e.target.checked;
  });

  document.getElementById('btn-create-confirmed').addEventListener('click', () => {
    createPatient({ overrideConfirmed: true, overrideStatement: CONFIRMATION_STATEMENT });
  });

  document.getElementById('btn-create-clear').addEventListener('click', () => {
    createPatient({});
  });

  async function createPatient(extra) {
    if (!lastSearchInput || !lastMatchResult) return;
    formError.hidden = true;

    const body = {
      ...lastSearchInput,
      duplicateCheckToken: lastMatchResult.duplicateCheckToken,
      ...extra,
    };

    try {
      const res = await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Could not create patient record.');

      document.getElementById('created-id').textContent = payload.patient.id;
      showPanel('created');
      setWorkflowStep('decide');
    } catch (err) {
      formError.textContent = err.message;
      formError.hidden = false;
    }
  }

  // ----------------------------- Search Existing Patients view -----------------------------
  const lookupForm = document.getElementById('lookup-form');
  const lookupResults = document.getElementById('lookup-results');

  lookupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = document.getElementById('lookup-query').value.trim();
    const field = document.getElementById('lookup-field').value;
    if (!q) {
      lookupResults.innerHTML = '<p class="lookup-empty">Enter a search term.</p>';
      return;
    }

    lookupResults.innerHTML = '<p class="lookup-empty">Searching…</p>';
    try {
      const res = await fetch(`/api/patients/search?q=${encodeURIComponent(q)}&field=${encodeURIComponent(field)}`);
      const payload = await res.json();
      renderLookupResults(payload.results || []);
    } catch (err) {
      lookupResults.innerHTML = '<p class="lookup-empty">Search failed. Please try again.</p>';
    }
  });

  function renderLookupResults(results) {
    if (!results.length) {
      lookupResults.innerHTML = '<p class="lookup-empty">No matching synthetic patients found.</p>';
      return;
    }
    lookupResults.innerHTML = '';
    results.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'lookup-row';
      row.innerHTML = `
        <div>
          <div class="lookup-row__main">${escapeHtml(p.firstName)} ${escapeHtml(p.lastName)} · ${escapeHtml(p.id)}</div>
          <div class="lookup-row__sub">DOB ${formatDob(p.dob)} · ${escapeHtml(p.phone || '—')} · ZIP ${escapeHtml(p.zip || '—')}</div>
        </div>
        <span>View →</span>
      `;
      row.addEventListener('click', () => openPatientModal(p));
      lookupResults.appendChild(row);
    });
  }

  // ----------------------------- Dashboard view -----------------------------
  async function refreshStats() {
    try {
      const res = await fetch('/api/stats');
      const stats = await res.json();
      document.getElementById('stat-total').textContent = stats.totalPatients;
      document.getElementById('stat-searches').textContent = stats.searches;
      document.getElementById('stat-potential').textContent = stats.potentialDuplicates;
      document.getElementById('stat-prevented').textContent = stats.duplicatesPrevented;
    } catch (err) {
      // Prototype: fail quietly, counters just stay at previous value.
    }
  }

  // ----------------------------- Patient detail modal -----------------------------
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBody = document.getElementById('modal-body');
  const modalTitle = document.getElementById('modal-title');

  function openPatientModal(p) {
    modalTitle.textContent = `${p.firstName} ${p.lastName}`;
    const rows = [
      ['Patient ID', p.id],
      ['Date of Birth', formatDob(p.dob)],
      ['Phone', p.phone || '—'],
      ['Email', p.email || '—'],
      ['Address', p.address || '—'],
      ['City / State', [p.city, p.state].filter(Boolean).join(', ') || '—'],
      ['ZIP Code', p.zip || '—'],
      ['Sex', p.sex || '—'],
    ];
    modalBody.innerHTML = rows
      .map(
        ([label, value]) => `
        <div class="modal-field">
          <span class="modal-field__label">${escapeHtml(label)}</span>
          <span class="modal-field__value">${escapeHtml(String(value))}</span>
        </div>`
      )
      .join('');
    modalBackdrop.classList.remove('is-hidden');
  }

  document.getElementById('modal-close').addEventListener('click', () => {
    modalBackdrop.classList.add('is-hidden');
  });
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) modalBackdrop.classList.add('is-hidden');
  });

  // ----------------------------- Helpers -----------------------------
  function formatDob(iso) {
    if (!iso) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    return `${m[2]}/${m[3]}/${m[1]}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Initial dashboard load in the background so numbers aren't stale on first tab switch.
  refreshStats();
})();
