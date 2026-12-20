(() => {
  const STORAGE_KEYS = {
    COMPLETED: 'mali_takvim_completed_v1',
    LOCAL_OVERRIDES: 'mali_takvim_overrides_v1',
    REMOTE_OVERRIDES: 'mali_takvim_remote_overrides_v1',
    SETTINGS: 'mali_takvim_settings_v1'
  };

  const DEFAULT_SETTINGS = {
    edefterMode: 'monthly',
    includeGecici4: false,
    gibUrl: './gib-uzatmalar.json'
  };

  const SHORT_DAYS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

  const today = new Date();
  const todayISO = toISODate(today);

  const state = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth() + 1, // 1..12
    selectedISO: todayISO,
    viewMode: 'month', // 'month' | 'agenda'
    completed: loadJSON(STORAGE_KEYS.COMPLETED, {}),
    localOverrides: loadJSON(STORAGE_KEYS.LOCAL_OVERRIDES, {}),
    remoteOverrides: loadJSON(STORAGE_KEYS.REMOTE_OVERRIDES, {}),
    settings: { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEYS.SETTINGS, {}) },
    editingEventId: null
  };

  // DOM Elements
  const elCurrentMonthLabel = document.getElementById('currentMonthLabel');
  const elTodayIconNum = document.getElementById('todayIconNum');
  const elBtnViewToggle = document.getElementById('btnViewToggle');
  const elGreetingText = document.getElementById('greetingText');
  const elMonthViewSection = document.getElementById('monthViewSection');
  const elAgendaViewSection = document.getElementById('agendaViewSection');
  const elCalendarGrid = document.getElementById('calendarGrid');
  const elSelectedDayTitle = document.getElementById('selectedDayTitle');
  const elSelectedDayBadge = document.getElementById('selectedDayBadge');
  const elSelectedDayEvents = document.getElementById('selectedDayEvents');
  const elAgendaList = document.getElementById('agendaList');
  const elGibSyncStatus = document.getElementById('gibSyncStatus');
  const elToast = document.getElementById('toast');

  // Extend Modal
  const elExtendModal = document.getElementById('extendModal');
  const elExtendEventName = document.getElementById('extendEventName');
  const elExtendDateInput = document.getElementById('extendDateInput');
  const elExtendNoteInput = document.getElementById('extendNoteInput');
  const elBtnResetExtend = document.getElementById('btnResetExtend');

  // Settings Modal
  const elSettingsModal = document.getElementById('settingsModal');
  const elSettingEdefterMode = document.getElementById('settingEdefterMode');
  const elSettingGecici4 = document.getElementById('settingGecici4');
  const elSettingGibUrl = document.getElementById('settingGibUrl');

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore storage errors
    }
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => elToast.classList.add('hidden'), 3200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getMergedOverrides() {
    return { ...state.remoteOverrides, ...state.localOverrides };
  }

  function getYearEvents(year) {
    return generateTaxCalendarForYear(year, state.settings, getMergedOverrides());
  }

  function getMonthEvents(year, month1To12) {
    const prefix = `${year}-${String(month1To12).padStart(2, '0')}`;
    return getYearEvents(year).filter((ev) => ev.dueDate.startsWith(prefix));
  }

  function shortPillName(ev) {
    if (ev.id.includes('muhtasar')) return 'Muhtasar';
    if (ev.id.includes('damga')) return 'Damga';
    if (ev.id.includes('kdv')) return 'KDV';
    if (ev.id.includes('edefter')) return 'e-Defter';
    if (ev.id.includes('gecici')) return 'Geçici V.';
    if (ev.id.includes('gelir')) return 'Gelir V.';
    if (ev.id.includes('kurumlar')) return 'Kurumlar';
    return ev.title.split(' ')[0];
  }

  function renderSummaryStrip() {
    const curYear = today.getFullYear();
    const curMonth = today.getMonth() + 1;
    const monthEvents = getMonthEvents(curYear, curMonth);
    const pending = monthEvents.filter((ev) => !state.completed[ev.id]);
    const dueToday = pending.filter((ev) => ev.dueDate === todayISO);
    const upcoming = pending.filter((ev) => ev.dueDate > todayISO);

    if (dueToday.length > 0) {
      elGreetingText.innerHTML = `🔴 <b>Bugün son gün:</b> ${dueToday.map((e) => e.title).join(', ')}`;
    } else if (upcoming.length > 0) {
      const next = upcoming[0];
      const diff = daysBetween(todayISO, next.dueDate);
      elGreetingText.innerHTML = `Selam! Bu ay <b>${pending.length}</b> bekleyen iş var · En yakın: <b>${formatShortDateTR(next.dueDate)} (${shortPillName(next)})</b> — ${diff} gün kaldı`;
    } else {
      elGreetingText.innerHTML = `✅ ${MONTH_NAMES_TR[curMonth - 1]} ayındaki tüm işlemler tamamlandı.`;
    }
  }

  function renderEventCard(ev) {
    const isDone = Boolean(state.completed[ev.id]);
    const shiftBanner = ev.shifted
      ? `<div class="gcal-note shifted">📅 Normalde ${formatShortDateTR(ev.originalDate)} → ${escapeHtml(ev.shiftReason)} nedeniyle kaydı</div>`
      : '';
    const extendBanner = ev.isExtended
      ? `<div class="gcal-note extended">📢 GİB Uzatması: ${escapeHtml(ev.extensionNote)}</div>`
      : '';

    return `
      <article class="gcal-event-card ${isDone ? 'completed' : ''}" data-id="${ev.id}">
        <div class="gcal-event-top">
          <span class="cat-dot cat-${ev.category}"></span>
          <div class="gcal-event-title">${escapeHtml(ev.title)}</div>
        </div>
        <div class="gcal-event-period">Dönem: ${escapeHtml(ev.periodLabel)}</div>
        <div class="gcal-event-desc">${escapeHtml(ev.description)}</div>
        ${shiftBanner}
        ${extendBanner}
        <div class="gcal-card-actions">
          <button class="pill-action ${isDone ? 'done-active' : ''}" data-action="toggle-done" data-id="${ev.id}">
            ${isDone ? '✓ Tamamlandı' : '○ Tamamlandı'}
          </button>
          <button class="pill-action" data-action="extend" data-id="${ev.id}">
            ⏳ Süre Uzat
          </button>
        </div>
      </article>
    `;
  }

  function renderMonthGrid() {
    const year = state.viewYear;
    const month = state.viewMonth; // 1..12

    // Ayın tüm olayları (harita: YYYY-MM-DD -> Event[])
    const monthEvents = getMonthEvents(year, month);
    const eventsByDay = {};
    monthEvents.forEach((ev) => {
      if (!eventsByDay[ev.dueDate]) eventsByDay[ev.dueDate] = [];
      eventsByDay[ev.dueDate].push(ev);
    });

    const firstOfMonth = new Date(year, month - 1, 1);
    const lastOfMonth = new Date(year, month, 0);
    // Pazartesi = 0 .. Pazar = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const totalDays = lastOfMonth.getDate();
    const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;

    const cellsHtml = [];
    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(year, month - 1, 1 - startOffset + i);
      const iso = toISODate(cellDate);
      const isCurrentMonth = cellDate.getMonth() + 1 === month;
      const isToday = iso === todayISO;
      const isSelected = iso === state.selectedISO;
      const dow = cellDate.getDay();
      const isWeekend = dow === 0 || dow === 6;

      const dayEvents = isCurrentMonth ? (eventsByDay[iso] || []) : [];
      const pillsHtml = dayEvents
        .map((ev) => {
          const isDone = Boolean(state.completed[ev.id]);
          return `<div class="cal-pill cat-${ev.category} ${isDone ? 'is-done' : ''}">${escapeHtml(shortPillName(ev))}</div>`;
        })
        .join('');

      cellsHtml.push(`
        <div class="day-cell ${isCurrentMonth ? '' : 'other-month'} ${isWeekend ? 'weekend-col' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'selected' : ''}" data-date="${iso}">
          <div class="day-num-wrap">
            <span class="day-num">${cellDate.getDate()}</span>
          </div>
          ${pillsHtml}
        </div>
      `);
    }

    elCalendarGrid.innerHTML = cellsHtml.join('');
    renderSelectedDayPanel(eventsByDay);
  }

  function renderSelectedDayPanel(eventsByDay) {
    const iso = state.selectedISO;
    elSelectedDayTitle.textContent = formatDateTR(iso);

    const diff = daysBetween(todayISO, iso);
    if (diff === 0) elSelectedDayBadge.textContent = 'Bugün';
    else if (diff === 1) elSelectedDayBadge.textContent = 'Yarın';
    else if (diff > 1) elSelectedDayBadge.textContent = `${diff} gün sonra`;
    else elSelectedDayBadge.textContent = `${Math.abs(diff)} gün önce`;

    const dayEvents = eventsByDay[iso] || [];
    if (dayEvents.length === 0) {
      elSelectedDayEvents.innerHTML = `<div class="empty-day">Bu gün için resmi vergi/e-Defter son günü yok.</div>`;
    } else {
      elSelectedDayEvents.innerHTML = dayEvents.map(renderEventCard).join('');
    }
  }

  function renderAgendaView() {
    const events = getMonthEvents(state.viewYear, state.viewMonth);
    if (events.length === 0) {
      elAgendaList.innerHTML = `<div class="empty-day">Bu ay için kayıtlı işlem yok.</div>`;
      return;
    }

    const groups = {};
    events.forEach((ev) => {
      if (!groups[ev.dueDate]) groups[ev.dueDate] = [];
      groups[ev.dueDate].push(ev);
    });

    elAgendaList.innerHTML = Object.keys(groups)
      .sort()
      .map((iso) => {
        const [y, m, d] = iso.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        const isToday = iso === todayISO;
        return `
          <div class="agenda-day-group">
            <div class="agenda-date-col ${isToday ? 'is-today' : ''}">
              <div class="agenda-dow">${SHORT_DAYS_TR[dt.getDay()]}</div>
              <div class="agenda-day-num">${d}</div>
            </div>
            <div class="agenda-cards-col">
              ${groups[iso].map(renderEventCard).join('')}
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderAll() {
    elTodayIconNum.textContent = today.getDate();
    elCurrentMonthLabel.textContent = `${MONTH_NAMES_TR[state.viewMonth - 1]} ${state.viewYear}`;
    elBtnViewToggle.textContent = state.viewMode === 'month' ? 'Ajanda' : 'Takvim';

    elMonthViewSection.classList.toggle('hidden', state.viewMode !== 'month');
    elAgendaViewSection.classList.toggle('hidden', state.viewMode !== 'agenda');

    renderSummaryStrip();
    if (state.viewMode === 'month') {
      renderMonthGrid();
    } else {
      renderAgendaView();
    }
  }

  // ICS (Telefon Takvimi) Dışa Aktarım
  function exportYearToICS() {
    const year = state.viewYear;
    const events = getYearEvents(year);
    const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SMMM Mali Takvim//TR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:Mali Takvim ${year}`
    ];

    events.forEach((ev) => {
      const ymd = ev.dueDate.replace(/-/g, '');
      const [y, m, d] = ev.dueDate.split('-').map(Number);
      const nextDay = new Date(y, m - 1, d + 1);
      const nextYmd = toISODate(nextDay).replace(/-/g, '');

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.id}@malitakvim.local`);
      lines.push(`DTSTAMP:${nowStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${ymd}`);
      lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
      lines.push(`SUMMARY:${ev.title} (${ev.periodLabel})`);
      lines.push(`DESCRIPTION:${ev.description}${ev.isExtended ? ' [GİB Uzatmalı: ' + ev.extensionNote + ']' : ''}`);
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:3 gün kaldı: ${ev.title}`);
      lines.push('TRIGGER:-P3DT15H');
      lines.push('END:VALARM');
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:BUGÜN SON GÜN: ${ev.title}`);
      lines.push('TRIGGER:PT9H');
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });

    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Mali-Takvim-${year}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast(`${year} Mali Takvimi (.ics) indirildi!`);
  }

  // GİB Uzatmalarını Uzak JSON'dan Çekme
  async function syncGibExtensions(silent = false) {
    const url = state.settings.gibUrl || './gib-uzatmalar.json';
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      const map = {};
      if (Array.isArray(data.extensions)) {
        data.extensions.forEach((item) => {
          if (item && item.id && item.newDate) {
            map[item.id] = {
              newDate: item.newDate,
              note: item.note || 'GİB Resmi Uzatma',
              source: data.source || 'GİB Beslemesi'
            };
          }
        });
      }

      state.remoteOverrides = map;
      saveJSON(STORAGE_KEYS.REMOTE_OVERRIDES, map);

      const count = Object.keys(map).length;
      const timeStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      elGibSyncStatus.textContent = `Son kontrol: ${timeStr} (${count} GİB uzatması)`;
      renderAll();

      if (!silent) {
        showToast(count > 0 ? `${count} GİB süre uzatımı güncellendi.` : 'Yeni uzatma yok, takvim güncel.');
      }
    } catch {
      elGibSyncStatus.textContent = 'Çevrimdışı mod (Yerel takvim)';
      if (!silent) showToast('GİB beslemesine ulaşılamadı.');
    }
  }

  // Event Listeners
  document.getElementById('btnPrevMonth').addEventListener('click', () => {
    state.viewMonth -= 1;
    if (state.viewMonth < 1) {
      state.viewMonth = 12;
      state.viewYear -= 1;
    }
    state.selectedISO = `${state.viewYear}-${String(state.viewMonth).padStart(2, '0')}-01`;
    renderAll();
  });

  document.getElementById('btnNextMonth').addEventListener('click', () => {
    state.viewMonth += 1;
    if (state.viewMonth > 12) {
      state.viewMonth = 1;
      state.viewYear += 1;
    }
    state.selectedISO = `${state.viewYear}-${String(state.viewMonth).padStart(2, '0')}-01`;
    renderAll();
  });

  document.getElementById('btnToday').addEventListener('click', () => {
    state.viewYear = today.getFullYear();
    state.viewMonth = today.getMonth() + 1;
    state.selectedISO = todayISO;
    renderAll();
  });

  elBtnViewToggle.addEventListener('click', () => {
    state.viewMode = state.viewMode === 'month' ? 'agenda' : 'month';
    renderAll();
  });

  elCalendarGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('.day-cell');
    if (!cell) return;
    const iso = cell.dataset.date;
    const [y, m] = iso.split('-').map(Number);
    state.selectedISO = iso;
    if (y !== state.viewYear || m !== state.viewMonth) {
      state.viewYear = y;
      state.viewMonth = m;
    }
    renderAll();
  });

  // Card action delegation (both Month panel and Agenda view)
  document.querySelector('.gcal-main').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-done') {
      if (state.completed[id]) delete state.completed[id];
      else state.completed[id] = true;
      saveJSON(STORAGE_KEYS.COMPLETED, state.completed);
      renderAll();
    } else if (action === 'extend') {
      const ev = getYearEvents(state.viewYear).find((x) => x.id === id);
      if (!ev) return;
      state.editingEventId = id;
      elExtendEventName.textContent = `${ev.title} (${ev.periodLabel})`;
      elExtendDateInput.value = ev.dueDate;
      elExtendNoteInput.value = ev.extensionNote || '';
      elBtnResetExtend.classList.toggle('hidden', !state.localOverrides[id]);
      elExtendModal.classList.remove('hidden');
    }
  });

  document.getElementById('btnSaveExtend').addEventListener('click', () => {
    if (!state.editingEventId || !elExtendDateInput.value) return;
    const newDate = elExtendDateInput.value;
    state.localOverrides[state.editingEventId] = {
      newDate,
      note: elExtendNoteInput.value.trim() || 'GİB Süre Uzatımı',
      source: 'Manuel'
    };
    saveJSON(STORAGE_KEYS.LOCAL_OVERRIDES, state.localOverrides);
    state.selectedISO = newDate;
    const [y, m] = newDate.split('-').map(Number);
    state.viewYear = y;
    state.viewMonth = m;
    elExtendModal.classList.add('hidden');
    renderAll();
    showToast('Süre uzatımı kaydedildi.');
  });

  elBtnResetExtend.addEventListener('click', () => {
    if (!state.editingEventId) return;
    delete state.localOverrides[state.editingEventId];
    saveJSON(STORAGE_KEYS.LOCAL_OVERRIDES, state.localOverrides);
    elExtendModal.classList.add('hidden');
    renderAll();
    showToast('Varsayılan tarihe dönüldü.');
  });

  document.getElementById('btnCancelExtend').addEventListener('click', () => {
    elExtendModal.classList.add('hidden');
  });

  document.getElementById('btnSettings').addEventListener('click', () => {
    elSettingEdefterMode.value = state.settings.edefterMode;
    elSettingGecici4.checked = Boolean(state.settings.includeGecici4);
    elSettingGibUrl.value = state.settings.gibUrl || './gib-uzatmalar.json';
    elSettingsModal.classList.remove('hidden');
  });

  document.getElementById('btnCloseSettings').addEventListener('click', () => {
    elSettingsModal.classList.add('hidden');
  });

  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    state.settings = {
      edefterMode: elSettingEdefterMode.value,
      includeGecici4: elSettingGecici4.checked,
      gibUrl: elSettingGibUrl.value.trim() || './gib-uzatmalar.json'
    };
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    elSettingsModal.classList.add('hidden');
    renderAll();
    showToast('Ayarlar kaydedildi.');
  });

  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', () => {
      elExtendModal.classList.add('hidden');
      elSettingsModal.classList.add('hidden');
    });
  });

  document.getElementById('btnExportIcs').addEventListener('click', exportYearToICS);
  document.getElementById('btnSyncGib').addEventListener('click', () => syncGibExtensions(false));

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  renderAll();
  syncGibExtensions(true);
})();
