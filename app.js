(() => {
  'use strict';

  const STORAGE_KEY = 'ultherapy_calc_state_v2';

  const ZONES = {
    right_forehead:   { label: 'Right Forehead',   side: 'R', opposite: 'left_forehead' },
    left_forehead:    { label: 'Left Forehead',    side: 'L', opposite: 'right_forehead' },
    right_cheek:      { label: 'Right Cheek',      side: 'R', opposite: 'left_cheek' },
    left_cheek:       { label: 'Left Cheek',       side: 'L', opposite: 'right_cheek' },
    right_lower_face: { label: 'Right Lower face', side: 'R', opposite: 'left_lower_face' },
    left_lower_face:  { label: 'Left Lower face',  side: 'L', opposite: 'right_lower_face' },
    right_chin:       { label: 'Right Under chin', side: 'R', opposite: 'left_chin' },
    left_chin:        { label: 'Left Under chin',  side: 'L', opposite: 'right_chin' },
    right_neck:       { label: 'Right Neck',       side: 'R', opposite: 'left_neck' },
    left_neck:        { label: 'Left Neck',        side: 'L', opposite: 'right_neck' }
  };

  function createEmptyZones() {
    const data = {};
    Object.keys(ZONES).forEach((id) => {
      data[id] = { '4.5': 0, '3.0': 0, '1.5': 0 };
    });
    return data;
  }

  let state = loadState();
  let activeZoneId = null;
  let toastTimer = null;

  // DOM Elements
  const targetInput = document.getElementById('target-lines-input');
  const sum45El = document.getElementById('sum-45');
  const sum30El = document.getElementById('sum-30');
  const sum15El = document.getElementById('sum-15');
  const usedTotalEl = document.getElementById('used-total');
  const targetDisplayEl = document.getElementById('target-total-display');
  const totalCompareBox = document.getElementById('total-compare-box');
  const progressBarEl = document.getElementById('total-progress-bar');

  const zoneElements = document.querySelectorAll('.face-zone');
  const resetAllBtn = document.getElementById('reset-all-btn');
  const resetModal = document.getElementById('reset-modal');
  const resetCancelBtn = document.getElementById('reset-cancel-btn');
  const resetConfirmBtn = document.getElementById('reset-confirm-btn');

  // Bottom Sheet Elements
  const sheetBackdrop = document.getElementById('sheet-backdrop');
  const zoneSheet = document.getElementById('zone-sheet');
  const sheetSideBadge = document.getElementById('sheet-side-badge');
  const sheetZoneTitle = document.getElementById('sheet-zone-title');
  const sheetZoneSubtotal = document.getElementById('sheet-zone-subtotal');
  const sheetCloseBtn = document.getElementById('sheet-close-btn');
  const sheetDoneBtn = document.getElementById('sheet-done-btn');
  const mirrorZoneBtn = document.getElementById('mirror-zone-btn');
  const mirrorBtnLabel = document.getElementById('mirror-btn-label');
  const clearZoneBtn = document.getElementById('clear-zone-btn');

  const tipInputs = {
    '4.5': document.getElementById('input-45'),
    '3.0': document.getElementById('input-30'),
    '1.5': document.getElementById('input-15')
  };
  const toastEl = document.getElementById('toast');

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { target: null, zones: createEmptyZones() };
      const parsed = JSON.parse(raw);
      const zones = createEmptyZones();
      if (parsed && parsed.zones) {
        Object.keys(ZONES).forEach((id) => {
          const z = parsed.zones[id];
          if (z) {
            zones[id] = {
              '4.5': sanitizeNumber(z['4.5']),
              '3.0': sanitizeNumber(z['3.0']),
              '1.5': sanitizeNumber(z['1.5'])
            };
          }
        });
      }
      return {
        target: parsed && typeof parsed.target === 'number' ? sanitizeNumber(parsed.target) : null,
        zones
      };
    } catch {
      return { target: null, zones: createEmptyZones() };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  function sanitizeNumber(value) {
    const cleaned = String(value ?? '').replace(/[^0-9]/g, '');
    if (!cleaned) return 0;
    return Math.min(9999, Math.max(0, parseInt(cleaned, 10) || 0));
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 2000);
  }

  function renderAll() {
    let total45 = 0;
    let total30 = 0;
    let total15 = 0;

    // Update each SVG zone
    Object.keys(ZONES).forEach((id) => {
      const z = state.zones[id];
      total45 += z['4.5'];
      total30 += z['3.0'];
      total15 += z['1.5'];

      const zoneSum = z['4.5'] + z['3.0'] + z['1.5'];
      const groupEl = document.querySelector(`.face-zone[data-zone="${id}"]`);
      const textEl = document.querySelector(`[data-value-for="${id}"]`);

      if (textEl) {
        textEl.textContent = `${z['4.5']}/${z['3.0']}/${z['1.5']}`;
      }
      if (groupEl) {
        groupEl.classList.toggle('has-lines', zoneSum > 0);
        groupEl.classList.toggle('is-selected', id === activeZoneId);
      }
    });

    const usedTotal = total45 + total30 + total15;
    const target = state.target;

    // Update summary bar
    sum45El.textContent = total45;
    sum30El.textContent = total30;
    sum15El.textContent = total15;
    usedTotalEl.textContent = usedTotal;
    targetDisplayEl.textContent = target === null ? '-' : target;

    // Highlight status: Red if exceeded, Green if exact match (only when target is set)
    totalCompareBox.classList.remove('status-exact', 'status-over');
    if (target !== null && target > 0) {
      if (usedTotal > target) {
        totalCompareBox.classList.add('status-over');
      } else if (usedTotal === target) {
        totalCompareBox.classList.add('status-exact');
      }
    }

    // Update progress bar
    const pct = target !== null && target > 0 ? Math.min(100, Math.round((usedTotal / target) * 100)) : 0;
    progressBarEl.style.width = `${pct}%`;
    progressBarEl.style.opacity = pct === 0 ? '0' : '1';

    // Update sheet subtotal if open
    if (activeZoneId) {
      const active = state.zones[activeZoneId];
      const sub = active['4.5'] + active['3.0'] + active['1.5'];
      sheetZoneSubtotal.textContent = `Zone Total: ${sub} Lines`;
    }

    saveState();
  }

  function syncSheetInputs() {
    if (!activeZoneId) return;
    const z = state.zones[activeZoneId];
    tipInputs['4.5'].value = z['4.5'];
    tipInputs['3.0'].value = z['3.0'];
    tipInputs['1.5'].value = z['1.5'];
  }

  function openSheet(zoneId) {
    if (!ZONES[zoneId]) return;
    activeZoneId = zoneId;
    const meta = ZONES[zoneId];
    const oppMeta = ZONES[meta.opposite];

    sheetSideBadge.textContent = meta.side;
    sheetZoneTitle.textContent = meta.label;
    mirrorBtnLabel.textContent = `Apply Same to ${oppMeta.label}`;

    syncSheetInputs();
    renderAll();

    sheetBackdrop.hidden = false;
    requestAnimationFrame(() => {
      sheetBackdrop.classList.add('visible');
      zoneSheet.classList.add('open');
      zoneSheet.setAttribute('aria-hidden', 'false');
    });
  }

  function closeSheet() {
    if (!activeZoneId) return;
    activeZoneId = null;
    sheetBackdrop.classList.remove('visible');
    zoneSheet.classList.remove('open');
    zoneSheet.setAttribute('aria-hidden', 'true');
    renderAll();

    setTimeout(() => {
      if (!activeZoneId) {
        sheetBackdrop.hidden = true;
      }
    }, 240);
  }

  // Event Listeners: Target Total Line Input
  targetInput.value = state.target === null ? '' : String(state.target);

  targetInput.addEventListener('input', (e) => {
    const cleaned = e.target.value.replace(/[^0-9]/g, '');
    e.target.value = cleaned;
    state.target = cleaned === '' ? null : sanitizeNumber(cleaned);
    renderAll();
  });

  targetInput.addEventListener('focus', () => {
    targetInput.select();
  });

  targetInput.addEventListener('blur', () => {
    if (targetInput.value === '') {
      state.target = null;
      renderAll();
    }
  });

  // Event Listeners: 10 SVG Zones
  zoneElements.forEach((zoneEl) => {
    const zoneId = zoneEl.dataset.zone;
    zoneEl.addEventListener('click', () => openSheet(zoneId));
    zoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openSheet(zoneId);
      }
    });
  });

  // Event Listeners: Transducer Inputs
  Object.entries(tipInputs).forEach(([tip, inputEl]) => {
    inputEl.addEventListener('input', (e) => {
      const cleaned = e.target.value.replace(/[^0-9]/g, '');
      e.target.value = cleaned;
      if (!activeZoneId) return;
      state.zones[activeZoneId][tip] = sanitizeNumber(cleaned);
      renderAll();
    });

    inputEl.addEventListener('focus', () => {
      inputEl.select();
    });

    inputEl.addEventListener('blur', () => {
      if (inputEl.value === '') {
        inputEl.value = '0';
        if (activeZoneId) {
          state.zones[activeZoneId][tip] = 0;
          renderAll();
        }
      }
    });
  });

  // Mirror to Opposite Side
  mirrorZoneBtn.addEventListener('click', () => {
    if (!activeZoneId) return;
    const meta = ZONES[activeZoneId];
    const oppId = meta.opposite;
    const oppMeta = ZONES[oppId];
    const src = state.zones[activeZoneId];

    state.zones[oppId] = {
      '4.5': src['4.5'],
      '3.0': src['3.0'],
      '1.5': src['1.5']
    };
    renderAll();
    showToast(`Applied ${src['4.5']}/${src['3.0']}/${src['1.5']} to ${oppMeta.label}`);
  });

  // Clear Current Zone
  clearZoneBtn.addEventListener('click', () => {
    if (!activeZoneId) return;
    state.zones[activeZoneId] = { '4.5': 0, '3.0': 0, '1.5': 0 };
    syncSheetInputs();
    renderAll();
    showToast(`Cleared ${ZONES[activeZoneId].label}`);
  });

  // Close Bottom Sheet
  sheetCloseBtn.addEventListener('click', closeSheet);
  sheetDoneBtn.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);

  // Reset All Modal
  resetAllBtn.addEventListener('click', () => {
    resetModal.hidden = false;
  });

  resetCancelBtn.addEventListener('click', () => {
    resetModal.hidden = true;
  });

  resetModal.addEventListener('click', (e) => {
    if (e.target === resetModal) {
      resetModal.hidden = true;
    }
  });

  resetConfirmBtn.addEventListener('click', () => {
    state.zones = createEmptyZones();
    resetModal.hidden = true;
    if (activeZoneId) {
      syncSheetInputs();
    }
    renderAll();
    showToast('All treatment zones reset to 0');
  });

  // Escape key support
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!resetModal.hidden) {
        resetModal.hidden = true;
      } else if (activeZoneId) {
        closeSheet();
      }
    }
  });

  // Register Service Worker for PWA & auto-refresh when updated
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=6').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }

  // Initial Render
  renderAll();
})();
