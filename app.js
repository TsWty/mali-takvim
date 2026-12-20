(() => {
  const STORAGE_KEYS = {
    COMPLETED: 'mali_takvim_completed_v1',
    LOCAL_OVERRIDES: 'mali_takvim_overrides_v1',
    REMOTE_OVERRIDES: 'mali_takvim_remote_overrides_v1',
    CUSTOM_NOTES: 'mali_takvim_notes_v1',
    SETTINGS: 'mali_takvim_settings_v1'
  };

  const DEFAULT_SETTINGS = {
    hiddenCategories: {},
    officeName: '',
    officeIban: '',
    gibUrl: './gib-uzatmalar.json'
  };

  const SHORT_DAYS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

  const today = new Date();
  const todayISO = toISODate(today);

  const savedSettings = loadJSON(STORAGE_KEYS.SETTINGS, {});
  const state = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth() + 1, // 1..12
    selectedISO: todayISO,
    viewMode: 'month', // 'month' | 'agenda'
    completed: loadJSON(STORAGE_KEYS.COMPLETED, {}),
    localOverrides: loadJSON(STORAGE_KEYS.LOCAL_OVERRIDES, {}),
    remoteOverrides: loadJSON(STORAGE_KEYS.REMOTE_OVERRIDES, {}),
    customNotes: loadJSON(STORAGE_KEYS.CUSTOM_NOTES, []),
    settings: {
      hiddenCategories: savedSettings.hiddenCategories && typeof savedSettings.hiddenCategories === 'object'
        ? savedSettings.hiddenCategories
        : {},
      officeName: savedSettings.officeName || '',
      officeIban: savedSettings.officeIban || '',
      gibUrl: savedSettings.gibUrl || './gib-uzatmalar.json'
    },
    editingEventId: null,
    editingNoteId: null,
    waEvent: null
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

  // WhatsApp Modal
  const elWhatsappModal = document.getElementById('whatsappModal');
  const elWhatsappEventMeta = document.getElementById('whatsappEventMeta');
  const elWaIncludeFee = document.getElementById('waIncludeFee');
  const elWaMessageInput = document.getElementById('waMessageInput');

  // Note Modal
  const elNoteModal = document.getElementById('noteModal');
  const elNoteModalTitle = document.getElementById('noteModalTitle');
  const elNoteDateInput = document.getElementById('noteDateInput');
  const elNoteTitleInput = document.getElementById('noteTitleInput');
  const elNoteDescInput = document.getElementById('noteDescInput');
  const elBtnDeleteNote = document.getElementById('btnDeleteNote');

  // Month Summary Modal
  const elMonthSummaryModal = document.getElementById('monthSummaryModal');
  const elMonthSummaryTitle = document.getElementById('monthSummaryTitle');
  const elMonthSummaryIntro = document.getElementById('monthSummaryIntro');
  const elMonthSummaryList = document.getElementById('monthSummaryList');

  // Settings Modal
  const elSettingsModal = document.getElementById('settingsModal');
  const elSettingOfficeName = document.getElementById('settingOfficeName');
  const elSettingOfficeIban = document.getElementById('settingOfficeIban');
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

  function getCustomNotesAsEvents() {
    return state.customNotes
      .filter((n) => n && n.id && n.date && n.title)
      .map((n) => ({
        id: n.id,
        isCustomNote: true,
        title: n.title,
        shortTitle: n.title,
        category: 'custom',
        periodLabel: 'Kişisel Not',
        description: n.desc || '',
        dueDate: n.date,
        shifted: false,
        shiftReason: '',
        isExtended: false,
        extensionNote: ''
      }));
  }

  function getOfficialYearEvents(year) {
    return generateTaxCalendarForYear(year, state.settings, getMergedOverrides());
  }

  function getYearEvents(year) {
    const official = getOfficialYearEvents(year);
    const notes = getCustomNotesAsEvents().filter((n) => n.dueDate.startsWith(`${year}-`));
    return [...official, ...notes].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  function getMonthEvents(year, month1To12) {
    const prefix = `${year}-${String(month1To12).padStart(2, '0')}`;
    const seen = new Set();
    const collected = [];

    const addIfMatch = (ev) => {
      if (ev.dueDate.startsWith(prefix) && !seen.has(ev.id)) {
        seen.add(ev.id);
        collected.push(ev);
      }
    };

    getOfficialYearEvents(year).forEach(addIfMatch);
    // Tatil/hafta sonu kaymasıyla önceki yıldan Ocak ayına sarkan işlemler
    if (month1To12 === 1) {
      getOfficialYearEvents(year - 1).forEach(addIfMatch);
    }
    // Uzatmayla sonraki yıldan Aralık ayına çekilen işlemler
    if (month1To12 === 12) {
      getOfficialYearEvents(year + 1).forEach(addIfMatch);
    }
    getCustomNotesAsEvents().forEach(addIfMatch);

    collected.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return collected;
  }

  function shortPillName(ev) {
    return ev.shortTitle || ev.title.split(' ')[0];
  }

  function findEventById(id) {
    if (id.startsWith('note-')) {
      return getCustomNotesAsEvents().find((n) => n.id === id) || null;
    }
    const years = [state.viewYear, state.viewYear - 1, state.viewYear + 1];
    for (const y of years) {
      const found = getOfficialYearEvents(y).find((x) => x.id === id);
      if (found) return found;
    }
    return null;
  }

  function renderSummaryStrip() {
    const curYear = today.getFullYear();
    const curMonth = today.getMonth() + 1;
    const monthEvents = getMonthEvents(curYear, curMonth).filter((ev) => !ev.isCustomNote);
    const pending = monthEvents.filter((ev) => !state.completed[ev.id]);
    const dueToday = pending.filter((ev) => ev.dueDate === todayISO);
    const upcoming = pending.filter((ev) => ev.dueDate > todayISO);

    if (dueToday.length > 0) {
      elGreetingText.innerHTML = `🔴 <b>Bugün son gün:</b> ${dueToday.map((e) => shortPillName(e)).join(', ')}`;
    } else if (upcoming.length > 0) {
      const next = upcoming[0];
      const diff = daysBetween(todayISO, next.dueDate);
      elGreetingText.innerHTML = `Selam! <b>${pending.length}</b> bekleyen · En yakın: <b>${formatShortDateTR(next.dueDate)} ${shortPillName(next)}</b> (${diff} gün)`;
    } else {
      elGreetingText.innerHTML = `✅ ${MONTH_NAMES_TR[curMonth - 1]} ayındaki tüm işlemler tamamlandı.`;
    }
  }

  function renderEventCard(ev) {
    const isDone = Boolean(state.completed[ev.id]);

    if (ev.isCustomNote) {
      return `
        <article class="gcal-event-card ${isDone ? 'completed' : ''}" data-id="${ev.id}">
          <div class="gcal-event-top">
            <span class="cat-dot cat-custom"></span>
            <div class="gcal-event-title">${escapeHtml(ev.title)}</div>
          </div>
          <div class="gcal-event-period">Kişisel Not / Hatırlatma</div>
          ${ev.description ? `<div class="gcal-event-desc">${escapeHtml(ev.description)}</div>` : ''}
          <div class="gcal-card-actions">
            <button class="pill-action ${isDone ? 'done-active' : ''}" data-action="toggle-done" data-id="${ev.id}">
              ${isDone ? '✓ Yapıldı' : '○ Yapıldı'}
            </button>
            <button class="pill-action" data-action="edit-note" data-id="${ev.id}">
              ✏️ Düzenle
            </button>
          </div>
        </article>
      `;
    }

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
          <button class="pill-action wa-btn" data-action="whatsapp" data-id="${ev.id}">
            💬 Hatırlat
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
    const month = state.viewMonth;

    const monthEvents = getMonthEvents(year, month);
    const eventsByDay = {};
    monthEvents.forEach((ev) => {
      if (!eventsByDay[ev.dueDate]) eventsByDay[ev.dueDate] = [];
      eventsByDay[ev.dueDate].push(ev);
    });

    const firstOfMonth = new Date(year, month - 1, 1);
    const lastOfMonth = new Date(year, month, 0);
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
      const holidayLabel = isCurrentMonth ? getOfficialHolidayLabel(iso) : null;

      const dayEvents = isCurrentMonth ? (eventsByDay[iso] || []) : [];
      const maxVisible = holidayLabel ? 2 : 3;
      const visible = dayEvents.slice(0, maxVisible);
      const hiddenCount = dayEvents.length - visible.length;

      const holidayHtml = holidayLabel
        ? `<div class="holiday-tag">${escapeHtml(holidayLabel)}</div>`
        : '';

      const pillsHtml = visible
        .map((ev) => {
          const isDone = Boolean(state.completed[ev.id]);
          return `<div class="cal-pill cat-${ev.category} ${isDone ? 'is-done' : ''}">${escapeHtml(shortPillName(ev))}</div>`;
        })
        .join('');

      const moreHtml = hiddenCount > 0 ? `<div class="cal-more">+${hiddenCount}</div>` : '';

      cellsHtml.push(`
        <div class="day-cell ${isCurrentMonth ? '' : 'other-month'} ${isWeekend ? 'weekend-col' : ''} ${holidayLabel ? 'holiday-cell' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'selected' : ''}" data-date="${iso}">
          <div class="day-num-wrap">
            <span class="day-num">${cellDate.getDate()}</span>
          </div>
          ${holidayHtml}
          ${pillsHtml}
          ${moreHtml}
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

    const holidayLabel = getOfficialHolidayLabel(iso);
    const holidayBanner = holidayLabel
      ? `<div class="gcal-note holiday">🇹🇷 Resmi Tatil: <b>${escapeHtml(holidayLabel)}</b></div>`
      : '';

    const dayEvents = eventsByDay[iso] || [];
    if (dayEvents.length === 0) {
      elSelectedDayEvents.innerHTML = `${holidayBanner}<div class="empty-day">Bu gün için resmi vergi/e-Defter son günü yok.</div>`;
    } else {
      elSelectedDayEvents.innerHTML = `${holidayBanner}${dayEvents.map(renderEventCard).join('')}`;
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

  function buildWhatsAppMessage(ev, includeFee) {
    const lines = [
      `Merhaba,`,
      ``,
      `${ev.periodLabel} dönemine ait *${ev.title}* için son gün *${formatDateTR(ev.dueDate)}* tarihidir.`,
      `Ödeme / beyan sürecinin aksamaması için bilgilerinize sunarız.`
    ];

    if (includeFee) {
      lines.push('');
      lines.push('Ayrıca bu aya ait muhasebe hizmet bedeli ödemesini de hatırlatmak isteriz.');
      if (state.settings.officeIban) {
        lines.push(`IBAN: ${state.settings.officeIban}`);
      }
    }

    lines.push('');
    lines.push(state.settings.officeName ? `İyi çalışmalar dileriz.\n${state.settings.officeName}` : 'İyi çalışmalar dileriz.');
    return lines.join('\n');
  }

  function openWhatsAppModal(ev) {
    state.waEvent = ev;
    elWhatsappEventMeta.textContent = `${ev.title} — Son gün: ${formatDateTR(ev.dueDate)}`;
    elWaIncludeFee.checked = false;
    elWaMessageInput.value = buildWhatsAppMessage(ev, false);
    elWhatsappModal.classList.remove('hidden');
  }

  function openNoteModal(existingNote) {
    if (existingNote) {
      state.editingNoteId = existingNote.id;
      elNoteModalTitle.textContent = 'Notu Düzenle';
      elNoteDateInput.value = existingNote.dueDate;
      elNoteTitleInput.value = existingNote.title;
      elNoteDescInput.value = existingNote.description || '';
      elBtnDeleteNote.classList.remove('hidden');
    } else {
      state.editingNoteId = null;
      elNoteModalTitle.textContent = 'Not / Hatırlatma Ekle';
      elNoteDateInput.value = state.selectedISO;
      elNoteTitleInput.value = '';
      elNoteDescInput.value = '';
      elBtnDeleteNote.classList.add('hidden');
    }
    elNoteModal.classList.remove('hidden');
  }

  function openMonthSummaryModal() {
    const monthName = MONTH_NAMES_TR[state.viewMonth - 1];
    const events = getMonthEvents(state.viewYear, state.viewMonth);
    const officialCount = events.filter((e) => !e.isCustomNote).length;
    const pendingCount = events.filter((e) => !state.completed[e.id]).length;

    elMonthSummaryTitle.textContent = `${monthName} ${state.viewYear} Özeti`;
    elMonthSummaryIntro.textContent = `Bu ay ${officialCount} resmi vergi/SGK/e-Defter tarihi var (${pendingCount} bekleyen). Tarihe dokunarak takvimde o güne gidebilirsiniz.`;

    if (events.length === 0) {
      elMonthSummaryList.innerHTML = `<div class="empty-day">Bu ay için kayıtlı tarih yok.</div>`;
    } else {
      elMonthSummaryList.innerHTML = events
        .map((ev) => {
          const isDone = Boolean(state.completed[ev.id]);
          const diff = daysBetween(todayISO, ev.dueDate);
          const leftText = isDone
            ? '✓ Bitti'
            : diff === 0
              ? 'Bugün!'
              : diff > 0
                ? `${diff} gün`
                : 'Geçti';

          return `
            <div class="summary-row ${isDone ? 'done' : ''}" data-jump-date="${ev.dueDate}">
              <span class="cat-dot cat-${ev.category}"></span>
              <span class="summary-row-date">${formatShortDateTR(ev.dueDate)}</span>
              <span class="summary-row-title">${escapeHtml(ev.title)}</span>
              <span class="summary-row-left">${leftText}</span>
            </div>
          `;
        })
        .join('');
    }

    elMonthSummaryModal.classList.remove('hidden');
  }

  function goPrevMonth() {
    state.viewMonth -= 1;
    if (state.viewMonth < 1) {
      state.viewMonth = 12;
      state.viewYear -= 1;
    }
    state.selectedISO = `${state.viewYear}-${String(state.viewMonth).padStart(2, '0')}-01`;
    renderAll();
  }

  function goNextMonth() {
    state.viewMonth += 1;
    if (state.viewMonth > 12) {
      state.viewMonth = 1;
      state.viewYear += 1;
    }
    state.selectedISO = `${state.viewYear}-${String(state.viewMonth).padStart(2, '0')}-01`;
    renderAll();
  }

  // ICS (Telefon Takvimi) Dışa Aktarım (Resmi + Kişisel Notlar)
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
      lines.push(`SUMMARY:${ev.title}${ev.isCustomNote ? '' : ' (' + ev.periodLabel + ')'}`);
      lines.push(`DESCRIPTION:${(ev.description || '').replace(/\r?\n/g, ' ')}${ev.isExtended ? ' [GİB Uzatmalı: ' + ev.extensionNote + ']' : ''}`);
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

  // Touch Swipe Left/Right on Calendar Grid
  let touchStartX = 0;
  let touchStartY = 0;
  elCalendarGrid.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });

  elCalendarGrid.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNextMonth();
      else goPrevMonth();
    }
  }, { passive: true });

  // Event Listeners
  document.getElementById('btnPrevMonth').addEventListener('click', goPrevMonth);
  document.getElementById('btnNextMonth').addEventListener('click', goNextMonth);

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

  document.getElementById('summaryStrip').addEventListener('click', openMonthSummaryModal);
  document.getElementById('btnCloseSummary').addEventListener('click', () => {
    elMonthSummaryModal.classList.add('hidden');
  });

  elMonthSummaryList.addEventListener('click', (e) => {
    const row = e.target.closest('[data-jump-date]');
    if (!row) return;
    const iso = row.dataset.jumpDate;
    const [y, m] = iso.split('-').map(Number);
    state.selectedISO = iso;
    state.viewYear = y;
    state.viewMonth = m;
    state.viewMode = 'month';
    elMonthSummaryModal.classList.add('hidden');
    renderAll();
  });

  document.getElementById('btnAddNote').addEventListener('click', () => openNoteModal(null));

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

  // Card action delegation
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
    } else if (action === 'whatsapp') {
      const ev = findEventById(id);
      if (ev) openWhatsAppModal(ev);
    } else if (action === 'edit-note') {
      const note = findEventById(id);
      if (note) openNoteModal(note);
    } else if (action === 'extend') {
      const ev = findEventById(id);
      if (!ev || ev.isCustomNote) return;
      state.editingEventId = id;
      elExtendEventName.textContent = `${ev.title} (${ev.periodLabel})`;
      elExtendDateInput.value = ev.dueDate;
      elExtendNoteInput.value = ev.extensionNote || '';
      elBtnResetExtend.classList.toggle('hidden', !state.localOverrides[id]);
      elExtendModal.classList.remove('hidden');
    }
  });

  // Extend Modal buttons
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

  // WhatsApp Modal buttons
  elWaIncludeFee.addEventListener('change', () => {
    if (state.waEvent) {
      elWaMessageInput.value = buildWhatsAppMessage(state.waEvent, elWaIncludeFee.checked);
    }
  });

  document.getElementById('btnWaClose').addEventListener('click', () => {
    elWhatsappModal.classList.add('hidden');
  });

  document.getElementById('btnWaCopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(elWaMessageInput.value);
      showToast('Mesaj kopyalandı!');
    } catch {
      elWaMessageInput.select();
      document.execCommand('copy');
      showToast('Mesaj kopyalandı!');
    }
  });

  document.getElementById('btnWaSend').addEventListener('click', () => {
    const text = encodeURIComponent(elWaMessageInput.value);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  });

  // Note Modal buttons
  document.getElementById('btnCancelNote').addEventListener('click', () => {
    elNoteModal.classList.add('hidden');
  });

  document.getElementById('btnSaveNote').addEventListener('click', () => {
    const date = elNoteDateInput.value;
    const title = elNoteTitleInput.value.trim();
    const desc = elNoteDescInput.value.trim();
    if (!date || !title) {
      showToast('Lütfen tarih ve başlık girin.');
      return;
    }

    if (state.editingNoteId) {
      const idx = state.customNotes.findIndex((n) => n.id === state.editingNoteId);
      if (idx >= 0) {
        state.customNotes[idx] = { id: state.editingNoteId, date, title, desc };
      }
    } else {
      state.customNotes.push({ id: `note-${Date.now()}`, date, title, desc });
    }

    saveJSON(STORAGE_KEYS.CUSTOM_NOTES, state.customNotes);
    state.selectedISO = date;
    const [y, m] = date.split('-').map(Number);
    state.viewYear = y;
    state.viewMonth = m;
    elNoteModal.classList.add('hidden');
    renderAll();
    showToast('Not kaydedildi.');
  });

  elBtnDeleteNote.addEventListener('click', () => {
    if (!state.editingNoteId) return;
    state.customNotes = state.customNotes.filter((n) => n.id !== state.editingNoteId);
    delete state.completed[state.editingNoteId];
    saveJSON(STORAGE_KEYS.CUSTOM_NOTES, state.customNotes);
    saveJSON(STORAGE_KEYS.COMPLETED, state.completed);
    elNoteModal.classList.add('hidden');
    renderAll();
    showToast('Not silindi.');
  });

  // Settings Modal
  document.getElementById('btnSettings').addEventListener('click', () => {
    document.querySelectorAll('[data-cat-toggle]').forEach((cb) => {
      const cat = cb.dataset.catToggle;
      cb.checked = !state.settings.hiddenCategories[cat];
    });
    elSettingOfficeName.value = state.settings.officeName || '';
    elSettingOfficeIban.value = state.settings.officeIban || '';
    elSettingGibUrl.value = state.settings.gibUrl || './gib-uzatmalar.json';
    elSettingsModal.classList.remove('hidden');
  });

  document.getElementById('btnCloseSettings').addEventListener('click', () => {
    elSettingsModal.classList.add('hidden');
  });

  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    const hiddenCategories = {};
    document.querySelectorAll('[data-cat-toggle]').forEach((cb) => {
      if (!cb.checked) hiddenCategories[cb.dataset.catToggle] = true;
    });

    state.settings = {
      hiddenCategories,
      officeName: elSettingOfficeName.value.trim(),
      officeIban: elSettingOfficeIban.value.trim(),
      gibUrl: elSettingGibUrl.value.trim() || './gib-uzatmalar.json'
    };
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    elSettingsModal.classList.add('hidden');
    renderAll();
    showToast('Ayarlar kaydedildi.');
  });

  // Close any modal on backdrop tap
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', () => {
      elExtendModal.classList.add('hidden');
      elWhatsappModal.classList.add('hidden');
      elNoteModal.classList.add('hidden');
      elMonthSummaryModal.classList.add('hidden');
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
