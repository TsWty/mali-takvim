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

  const today = new Date();
  const todayISO = toISODate(today);

  const state = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth() + 1, // 1..12
    filter: 'all',
    completed: loadJSON(STORAGE_KEYS.COMPLETED, {}),
    localOverrides: loadJSON(STORAGE_KEYS.LOCAL_OVERRIDES, {}),
    remoteOverrides: loadJSON(STORAGE_KEYS.REMOTE_OVERRIDES, {}),
    settings: { ...DEFAULT_SETTINGS, ...loadJSON(STORAGE_KEYS.SETTINGS, {}) },
    editingEventId: null
  };

  // DOM Elements
  const elTodayLabel = document.getElementById('todayLabel');
  const elGreetingTitle = document.getElementById('greetingTitle');
  const elGreetingText = document.getElementById('greetingText');
  const elStatsRow = document.getElementById('statsRow');
  const elCurrentMonthLabel = document.getElementById('currentMonthLabel');
  const elEventsList = document.getElementById('eventsList');
  const elBtnToday = document.getElementById('btnToday');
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
      // ignore storage quota errors
    }
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => elToast.classList.add('hidden'), 3200);
  }

  function getMergedOverrides() {
    // Local manual overrides take precedence over remote feed
    return { ...state.remoteOverrides, ...state.localOverrides };
  }

  function getYearEvents(year) {
    return generateTaxCalendarForYear(year, state.settings, getMergedOverrides());
  }

  function getMonthEvents(year, month1To12) {
    const prefix = `${year}-${String(month1To12).padStart(2, '0')}`;
    return getYearEvents(year).filter((ev) => ev.dueDate.startsWith(prefix));
  }

  function renderGreeting() {
    const curYear = today.getFullYear();
    const curMonth = today.getMonth() + 1;
    const monthName = MONTH_NAMES_TR[curMonth - 1];
    const monthEvents = getMonthEvents(curYear, curMonth);
    const pending = monthEvents.filter((ev) => !state.completed[ev.id]);
    const dueToday = pending.filter((ev) => ev.dueDate === todayISO);
    const upcoming = pending.filter((ev) => ev.dueDate > todayISO);

    elGreetingTitle.textContent = `Selam! ${monthName} ${curYear} Özeti`;

    if (dueToday.length > 0) {
      const names = dueToday.map((e) => e.title).join(', ');
      elGreetingText.innerHTML = `<strong style="color:#b91c1c">Bugün son günü olan ${dueToday.length} işlem var:</strong> ${names}.`;
    } else if (upcoming.length > 0) {
      const next = upcoming[0];
      const diff = daysBetween(todayISO, next.dueDate);
      elGreetingText.innerHTML = `Bu ay toplam <strong>${monthEvents.length}</strong> resmi son gün var. En yakın işlem: <strong>${formatShortDateTR(next.dueDate)} — ${next.title}</strong> (${diff} gün kaldı).`;
    } else if (monthEvents.length > 0) {
      elGreetingText.textContent = `${monthName} ayındaki tüm işlemler tamamlandı! Rahat bir nefes alabilirsiniz.`;
    } else {
      elGreetingText.textContent = `Bu ay için planlı işlem görünmüyor.`;
    }

    const doneCount = monthEvents.length - pending.length;
    elStatsRow.innerHTML = `
      <span class="stat-pill">Toplam ${monthEvents.length} İşlem</span>
      <span class="stat-pill done">✓ ${doneCount} Tamamlandı</span>
      <span class="stat-pill ${dueToday.length > 0 ? 'urgent' : ''}">⏳ ${pending.length} Bekliyor</span>
    `;
  }

  function renderCalendar() {
    elTodayLabel.textContent = `Bugün: ${formatDateTR(todayISO)}`;
    elCurrentMonthLabel.textContent = `${MONTH_NAMES_TR[state.viewMonth - 1]} ${state.viewYear}`;

    const isCurrentMonth =
      state.viewYear === today.getFullYear() && state.viewMonth === today.getMonth() + 1;
    elBtnToday.classList.toggle('hidden', isCurrentMonth);

    let events = getMonthEvents(state.viewYear, state.viewMonth);
    if (state.filter !== 'all') {
      events = events.filter((ev) => ev.category === state.filter);
    }

    if (events.length === 0) {
      elEventsList.innerHTML = `
        <div class="empty-state">
          Bu ay ve seçili filtre için gösterilecek beyanname/bildirim yok.
        </div>
      `;
      return;
    }

    elEventsList.innerHTML = events
      .map((ev) => {
        const isDone = Boolean(state.completed[ev.id]);
        const diff = daysBetween(todayISO, ev.dueDate);

        let badgeClass = '';
        let badgeText = '';
        let cardClass = '';

        if (isDone) {
          badgeClass = 'done';
          badgeText = '✓ Tamamlandı';
          cardClass = 'completed';
        } else if (diff < 0) {
          badgeClass = 'past';
          badgeText = `${Math.abs(diff)} gün geçti`;
        } else if (diff === 0) {
          badgeClass = 'urgent';
          badgeText = 'BUGÜN SON GÜN!';
          cardClass = 'urgent';
        } else if (diff <= 3) {
          badgeClass = 'soon';
          badgeText = `${diff} gün kaldı`;
          cardClass = 'soon';
        } else {
          badgeText = `${diff} gün kaldı`;
        }

        const shiftBanner = ev.shifted
          ? `<div class="info-banner shifted">📅 Normalde ${formatShortDateTR(ev.originalDate)} idi → <b>${ev.shiftReason}</b> nedeniyle <b>${formatShortDateTR(ev.dueDate)}</b> tarihine kaydı.</div>`
          : '';

        const extendBanner = ev.isExtended
          ? `<div class="info-banner extended">📢 GİB Uzatması: Yeni son gün ${formatShortDateTR(ev.dueDate)} (${escapeHtml(ev.extensionNote)})</div>`
          : '';

        return `
          <article class="event-card ${cardClass}" data-id="${ev.id}">
            <div class="event-top">
              <div class="event-date">${formatDateTR(ev.dueDate)}</div>
              <span class="countdown-badge ${badgeClass}">${badgeText}</span>
            </div>
            <h3 class="event-title">${escapeHtml(ev.title)}</h3>
            <div class="event-period">Dönem: ${escapeHtml(ev.periodLabel)}</div>
            <p class="event-desc">${escapeHtml(ev.description)}</p>
            ${shiftBanner}
            ${extendBanner}
            <div class="event-actions">
              <button class="action-btn ${isDone ? 'done-active' : ''}" data-action="toggle-done" data-id="${ev.id}">
                ${isDone ? '✓ Tamamlandı' : '○ Tamamlandı İşaretle'}
              </button>
              <button class="action-btn" data-action="extend" data-id="${ev.id}">
                ⏳ Süre Uzat
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAll() {
    renderGreeting();
    renderCalendar();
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
      const nextDay = parseISODateForICS(ev.dueDate);
      const nextYmd = toISODate(nextDay).replace(/-/g, '');

      lines.push('BEGIN:VEVENT');
      lines.push(`UID:${ev.id}@malitakvim.local`);
      lines.push(`DTSTAMP:${nowStamp}`);
      lines.push(`DTSTART;VALUE=DATE:${ymd}`);
      lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
      lines.push(`SUMMARY:${ev.title} (${ev.periodLabel})`);
      lines.push(`DESCRIPTION:${ev.description}${ev.isExtended ? ' [GİB Uzatmalı: ' + ev.extensionNote + ']' : ''}`);
      // 3 gün önce sabah 09:00 alarmı
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:3 gün kaldı: ${ev.title}`);
      lines.push('TRIGGER:-P3DT15H');
      lines.push('END:VALARM');
      // Son gün sabah 09:00 alarmı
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

    showToast(`${year} Mali Takvimi (.ics) indirildi! Açıp telefon takvimine ekleyin.`);
  }

  function parseISODateForICS(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + 1);
    return dt;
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
      elGibSyncStatus.textContent = `Son kontrol: ${timeStr} (${count} GİB uzatması aktif)`;
      renderAll();

      if (!silent) {
        showToast(count > 0 ? `${count} adet GİB süre uzatımı güncellendi.` : 'Yeni GİB uzatması yok, takvim güncel.');
      }
    } catch {
      elGibSyncStatus.textContent = 'Çevrimdışı mod (Yerel takvim aktif)';
      if (!silent) {
        showToast('GİB uzatma dosyasına ulaşılamadı, yerel takvim kullanılıyor.');
      }
    }
  }

  // Event Listeners
  document.getElementById('btnPrevMonth').addEventListener('click', () => {
    state.viewMonth -= 1;
    if (state.viewMonth < 1) {
      state.viewMonth = 12;
      state.viewYear -= 1;
    }
    renderCalendar();
  });

  document.getElementById('btnNextMonth').addEventListener('click', () => {
    state.viewMonth += 1;
    if (state.viewMonth > 12) {
      state.viewMonth = 1;
      state.viewYear += 1;
    }
    renderCalendar();
  });

  elBtnToday.addEventListener('click', () => {
    state.viewYear = today.getFullYear();
    state.viewMonth = today.getMonth() + 1;
    renderCalendar();
  });

  document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.filter = chip.dataset.filter;
      renderCalendar();
    });
  });

  elEventsList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-done') {
      if (state.completed[id]) {
        delete state.completed[id];
      } else {
        state.completed[id] = true;
      }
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
    state.localOverrides[state.editingEventId] = {
      newDate: elExtendDateInput.value,
      note: elExtendNoteInput.value.trim() || 'GİB Süre Uzatımı',
      source: 'Manuel'
    };
    saveJSON(STORAGE_KEYS.LOCAL_OVERRIDES, state.localOverrides);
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
    showToast('Varsayılan takvim tarihine dönüldü.');
  });

  document.getElementById('btnCancelExtend').addEventListener('click', () => {
    elExtendModal.classList.add('hidden');
  });

  // Settings Modal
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

  // Modal backdrop close
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', () => {
      elExtendModal.classList.add('hidden');
      elSettingsModal.classList.add('hidden');
    });
  });

  document.getElementById('btnExportIcs').addEventListener('click', exportYearToICS);
  document.getElementById('btnSyncGib').addEventListener('click', () => syncGibExtensions(false));

  // Service Worker kaydı (PWA)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // İlk açılış
  renderAll();
  syncGibExtensions(true);
})();
