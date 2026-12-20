(() => {
  const LIVE_GIB_URL = 'https://raw.githubusercontent.com/TsWty/mali-takvim/main/gib-uzatmalar.json';
  const LIVE_ICS_URL = 'https://raw.githubusercontent.com/TsWty/mali-takvim/main/mali-takvim.ics';
  const AUTO_SYNC_THROTTLE_MS = 10 * 60 * 1000; // 10 dakika
  const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 dakika

  const STORAGE_KEYS = {
    COMPLETED: 'mali_takvim_completed_v1',
    LOCAL_OVERRIDES: 'mali_takvim_overrides_v1',
    REMOTE_OVERRIDES: 'mali_takvim_remote_overrides_v1',
    REMOTE_NOTICES: 'mali_takvim_remote_notices_v1',
    CUSTOM_NOTES: 'mali_takvim_notes_v1',
    SETTINGS: 'mali_takvim_settings_v1',
    LAST_SYNC_META: 'mali_takvim_sync_meta_v1'
  };

  const SHORT_DAYS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

  const today = new Date();
  const todayISO = toISODate(today);

  const savedSettings = loadJSON(STORAGE_KEYS.SETTINGS, {});
  // Eski varsayılan './gib-uzatmalar.json' ayarını otomatik canlı GitHub akışına yükselt
  const resolvedGibUrl =
    !savedSettings.gibUrl || savedSettings.gibUrl === './gib-uzatmalar.json'
      ? LIVE_GIB_URL
      : savedSettings.gibUrl;

  const state = {
    viewYear: today.getFullYear(),
    viewMonth: today.getMonth() + 1,
    selectedISO: todayISO,
    viewMode: 'month',
    completed: loadJSON(STORAGE_KEYS.COMPLETED, {}),
    localOverrides: loadJSON(STORAGE_KEYS.LOCAL_OVERRIDES, {}),
    remoteOverrides: loadJSON(STORAGE_KEYS.REMOTE_OVERRIDES, {}),
    remoteNotices: loadJSON(STORAGE_KEYS.REMOTE_NOTICES, []),
    syncMeta: loadJSON(STORAGE_KEYS.LAST_SYNC_META, { updatedAt: '', checkedAt: 0 }),
    customNotes: loadJSON(STORAGE_KEYS.CUSTOM_NOTES, []),
    settings: {
      hiddenCategories: savedSettings.hiddenCategories && typeof savedSettings.hiddenCategories === 'object'
        ? savedSettings.hiddenCategories
        : {},
      officeName: savedSettings.officeName || '',
      officeIban: savedSettings.officeIban || '',
      gibUrl: resolvedGibUrl
    },
    editingEventId: null,
    editingNoteId: null,
    waEvent: null,
    isSyncing: false
  };

  // DOM Elements
  const elCurrentMonthLabel = document.getElementById('currentMonthLabel');
  const elBtnViewToggle = document.getElementById('btnViewToggle');
  const elGreetingText = document.getElementById('greetingText');
  const elGibAlertBanner = document.getElementById('gibAlertBanner');
  const elGibAlertText = document.getElementById('gibAlertText');
  const elMonthViewSection = document.getElementById('monthViewSection');
  const elAgendaViewSection = document.getElementById('agendaViewSection');
  const elCalendarGrid = document.getElementById('calendarGrid');
  const elSelectedDayTitle = document.getElementById('selectedDayTitle');
  const elSelectedDayBadge = document.getElementById('selectedDayBadge');
  const elSelectedDayEvents = document.getElementById('selectedDayEvents');
  const elAgendaList = document.getElementById('agendaList');
  const elGibSyncStatus = document.getElementById('gibSyncStatus');
  const elToast = document.getElementById('toast');

  // Modals
  const elCalendarSyncModal = document.getElementById('calendarSyncModal');
  const elLinkGoogleCalSubscribe = document.getElementById('linkGoogleCalSubscribe');
  const elGibNoticesModal = document.getElementById('gibNoticesModal');
  const elGibNoticesMeta = document.getElementById('gibNoticesMeta');
  const elGibNoticesBody = document.getElementById('gibNoticesBody');
  const elExtendModal = document.getElementById('extendModal');
  const elExtendEventName = document.getElementById('extendEventName');
  const elExtendDateInput = document.getElementById('extendDateInput');
  const elExtendNoteInput = document.getElementById('extendNoteInput');
  const elBtnResetExtend = document.getElementById('btnResetExtend');
  const elWhatsappModal = document.getElementById('whatsappModal');
  const elWhatsappEventMeta = document.getElementById('whatsappEventMeta');
  const elWaIncludeFee = document.getElementById('waIncludeFee');
  const elWaMessageInput = document.getElementById('waMessageInput');
  const elNoteModal = document.getElementById('noteModal');
  const elNoteModalTitle = document.getElementById('noteModalTitle');
  const elNoteDateInput = document.getElementById('noteDateInput');
  const elNoteTitleInput = document.getElementById('noteTitleInput');
  const elNoteDescInput = document.getElementById('noteDescInput');
  const elBtnDeleteNote = document.getElementById('btnDeleteNote');
  const elMonthSummaryModal = document.getElementById('monthSummaryModal');
  const elMonthSummaryTitle = document.getElementById('monthSummaryTitle');
  const elMonthSummaryIntro = document.getElementById('monthSummaryIntro');
  const elMonthSummaryList = document.getElementById('monthSummaryList');
  const elSettingsModal = document.getElementById('settingsModal');
  const elSettingOfficeName = document.getElementById('settingOfficeName');
  const elSettingOfficeIban = document.getElementById('settingOfficeIban');
  const elSettingGibUrl = document.getElementById('settingGibUrl');
  const elInputImportBackup = document.getElementById('inputImportBackup');
  const elNativeNotifSection = document.getElementById('nativeNotifSection');
  const elNativeNotifStatus = document.getElementById('nativeNotifStatus');
  const elNativeNotifBanner = document.getElementById('nativeNotifBanner');
  const elBtnResyncNotif = document.getElementById('btnResyncNotif');
  const elBtnTestNotif = document.getElementById('btnTestNotif');

  // Capacitor Native Android Local Notifications
  const NOTIF_CHANNEL_ID = 'mali-takvim-alerts';

  function getNativeNotifPlugin() {
    return window.Capacitor
      && typeof window.Capacitor.isNativePlatform === 'function'
      && window.Capacitor.isNativePlatform()
      && window.Capacitor.Plugins
      && window.Capacitor.Plugins.LocalNotifications
      ? window.Capacitor.Plugins.LocalNotifications
      : null;
  }

  function notifIdFor(key) {
    let hash = 0;
    const s = String(key);
    for (let i = 0; i < s.length; i++) {
      hash = ((hash << 5) - hash) + s.charCodeAt(i);
      hash |= 0;
    }
    return (Math.abs(hash) % 2000000000) + 1;
  }

  function makeLocalAt9(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(y, m - 1, d, 9, 0, 0, 0);
  }

  async function syncNativeNotifications(requestIfPrompt = false) {
    const plugin = getNativeNotifPlugin();
    if (!plugin) return;

    if (elNativeNotifSection) elNativeNotifSection.classList.remove('hidden');
    if (elNativeNotifBanner) elNativeNotifBanner.classList.remove('hidden');

    try {
      try {
        await plugin.createChannel({
          id: NOTIF_CHANNEL_ID,
          name: 'Mali Takvim Hatırlatmaları',
          description: 'Vergi, SGK, e-Defter son gün ve aylık özet bildirimleri',
          importance: 4,
          visibility: 1
        });
      } catch {
        // Channel creation may already exist or fail on older Android versions
      }

      let perm = await plugin.checkPermissions();
      if (perm.display !== 'granted' && requestIfPrompt) {
        perm = await plugin.requestPermissions();
      }
      if (perm.display !== 'granted') {
        if (elNativeNotifStatus) {
          elNativeNotifStatus.textContent = 'Bildirim izni verilmedi. Açmak için "Bildirimleri Yenile"ye basın.';
        }
        return;
      }

      // Önceki bekleyen bildirimleri temizle
      try {
        const pending = await plugin.getPending();
        if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
          await plugin.cancel({
            notifications: pending.notifications.map((n) => ({ id: n.id }))
          });
        }
      } catch {
        // ignore cancel errors
      }

      const now = new Date();
      const horizon = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
      const candidates = [];

      // 1. Önümüzdeki 2 ayın 1'inde sabah 09:00 aylık özet bildirimi
      for (let offset = 1; offset <= 2; offset++) {
        const firstDay = new Date(now.getFullYear(), now.getMonth() + offset, 1, 9, 0, 0, 0);
        if (firstDay > now && firstDay <= horizon) {
          const y = firstDay.getFullYear();
          const m = firstDay.getMonth() + 1;
          const mEvents = getMonthEvents(y, m).filter((e) => !e.isCustomNote && !state.completed[e.id]);
          if (mEvents.length > 0) {
            const firstEv = mEvents[0];
            candidates.push({
              id: notifIdFor(`month-${y}-${m}`),
              title: `Selam! ${MONTH_NAMES_TR[m - 1]} ${y} Mali Takvimi`,
              body: `Bu ay ${mEvents.length} kritik tarih var. En yakın: ${formatShortDateTR(firstEv.dueDate)} ${shortPillName(firstEv)}.`,
              channelId: NOTIF_CHANNEL_ID,
              schedule: { at: firstDay, allowWhileIdle: true }
            });
          }
        }
      }

      // 2. Önümüzdeki 60 gündeki resmi son günler ve kişisel notlar
      const years = [now.getFullYear(), now.getFullYear() + 1];
      const seenEv = new Set();
      const allEvents = [];
      for (const y of years) {
        for (const ev of getYearEvents(y)) {
          if (!seenEv.has(ev.id)) {
            seenEv.add(ev.id);
            allEvents.push(ev);
          }
        }
      }

      for (const ev of allEvents) {
        if (state.completed[ev.id]) continue;
        const dueAt = makeLocalAt9(ev.dueDate);
        if (ev.isCustomNote) {
          if (dueAt > now && dueAt <= horizon) {
            candidates.push({
              id: notifIdFor(`note-${ev.id}`),
              title: `Hatırlatma: ${ev.title}`,
              body: ev.description || `${formatShortDateTR(ev.dueDate)} tarihli notunuz.`,
              channelId: NOTIF_CHANNEL_ID,
              schedule: { at: dueAt, allowWhileIdle: true }
            });
          }
        } else {
          // 3 gün önce sabah 09:00
          const threeDaysBefore = new Date(dueAt.getTime() - 3 * 24 * 60 * 60 * 1000);
          if (threeDaysBefore > now && threeDaysBefore <= horizon) {
            candidates.push({
              id: notifIdFor(`pre3-${ev.id}`),
              title: `3 Gün Kaldı: ${ev.title}`,
              body: `${ev.periodLabel} · Son gün: ${formatShortDateTR(ev.dueDate)}`,
              channelId: NOTIF_CHANNEL_ID,
              schedule: { at: threeDaysBefore, allowWhileIdle: true }
            });
          }
          // Son gün sabah 09:00
          if (dueAt > now && dueAt <= horizon) {
            candidates.push({
              id: notifIdFor(`due-${ev.id}`),
              title: `BUGÜN SON GÜN: ${ev.title}`,
              body: `${ev.periodLabel} beyan/ödeme işlemini unutmayın.`,
              channelId: NOTIF_CHANNEL_ID,
              schedule: { at: dueAt, allowWhileIdle: true }
            });
          }
        }
      }

      // En yakın 45 bildirimi planla (Android OEM limitlerine saygılı)
      candidates.sort((a, b) => a.schedule.at - b.schedule.at);
      const batch = candidates.slice(0, 45);
      if (batch.length > 0) {
        await plugin.schedule({ notifications: batch });
      }

      if (elNativeNotifStatus) {
        elNativeNotifStatus.textContent = `Bildirimler aktif (${batch.length} hatırlatma planlandı — önümüzdeki 60 gün).`;
      }
    } catch {
      if (elNativeNotifStatus) {
        elNativeNotifStatus.textContent = 'Bildirimler planlanırken bir sorun oluştu.';
      }
    }
  }

  async function sendTestNotification() {
    const plugin = getNativeNotifPlugin();
    if (!plugin) return;
    try {
      let perm = await plugin.checkPermissions();
      if (perm.display !== 'granted') {
        perm = await plugin.requestPermissions();
      }
      if (perm.display !== 'granted') {
        showToast('Bildirim izni verilmedi.');
        return;
      }
      await plugin.schedule({
        notifications: [{
          id: notifIdFor(`test-${Date.now()}`),
          title: 'Mali Takvim Bildirim Testi',
          body: 'Harika! Vergi ve e-Defter bildirimleri telefonunuzda sorunsuz çalışıyor.',
          channelId: NOTIF_CHANNEL_ID,
          schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true }
        }]
      });
      showToast('Test bildirimi 5 saniye içinde gelecek!');
    } catch {
      showToast('Test bildirimi gönderilemedi.');
    }
  }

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
      // ignore quota errors
    }
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => elToast.classList.add('hidden'), 3200);
  }

  // Modal & Android Back Button (popstate) management
  const ALL_MODALS = [
    elCalendarSyncModal,
    elGibNoticesModal,
    elExtendModal,
    elWhatsappModal,
    elNoteModal,
    elMonthSummaryModal,
    elSettingsModal
  ];
  let modalHistoryActive = false;

  function openModal(el) {
    if (!el) return;
    const anyOpen = ALL_MODALS.some((m) => m && !m.classList.contains('hidden'));
    el.classList.remove('hidden');
    if (!anyOpen && !modalHistoryActive) {
      history.pushState({ maliModal: true }, '');
      modalHistoryActive = true;
    }
  }

  function closeAllModals(fromPopstate = false) {
    ALL_MODALS.forEach((m) => m && m.classList.add('hidden'));
    if (modalHistoryActive) {
      modalHistoryActive = false;
      if (!fromPopstate && history.state && history.state.maliModal) {
        history.back();
      }
    }
  }

  window.addEventListener('popstate', () => {
    if (ALL_MODALS.some((m) => m && !m.classList.contains('hidden'))) {
      closeAllModals(true);
    } else {
      modalHistoryActive = false;
    }
  });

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
    if (month1To12 === 1) {
      getOfficialYearEvents(year - 1).forEach(addIfMatch);
    }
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
    for (const y of [state.viewYear, state.viewYear - 1, state.viewYear + 1]) {
      const found = getOfficialYearEvents(y).find((x) => x.id === id);
      if (found) return found;
    }
    return null;
  }

  function renderSummaryAndAlert() {
    const curYear = today.getFullYear();
    const curMonth = today.getMonth() + 1;
    const monthEvents = getMonthEvents(curYear, curMonth).filter((ev) => !ev.isCustomNote);
    const pending = monthEvents.filter((ev) => !state.completed[ev.id]);
    const dueToday = pending.filter((ev) => ev.dueDate === todayISO);
    const upcoming = pending.filter((ev) => ev.dueDate > todayISO);

    if (dueToday.length > 0) {
      elGreetingText.innerHTML = `<strong class="text-danger">Bugün son gün:</strong> ${dueToday.map((e) => shortPillName(e)).join(', ')}`;
    } else if (upcoming.length > 0) {
      const next = upcoming[0];
      const diff = daysBetween(todayISO, next.dueDate);
      elGreetingText.innerHTML = `Bu ay <b>${pending.length}</b> bekleyen · En yakın: <b>${formatShortDateTR(next.dueDate)} ${shortPillName(next)}</b> (${diff} gün)`;
    } else {
      elGreetingText.textContent = `${MONTH_NAMES_TR[curMonth - 1]} ayındaki tüm işlemler tamamlandı.`;
    }

    const extCount = Object.keys(state.remoteOverrides).length;
    const noticeCount = Array.isArray(state.remoteNotices) ? state.remoteNotices.length : 0;

    if (extCount > 0) {
      elGibAlertBanner.classList.remove('hidden');
      elGibAlertBanner.classList.add('has-extension');
      elGibAlertText.textContent = `GİB tarafından ${extCount} tarih uzatıldı`;
    } else if (noticeCount > 0) {
      elGibAlertBanner.classList.remove('hidden');
      elGibAlertBanner.classList.remove('has-extension');
      elGibAlertText.textContent = `GİB kaynaklarında ${noticeCount} yeni duyuru var`;
    } else {
      elGibAlertBanner.classList.add('hidden');
    }
  }

  function renderEventCard(ev) {
    const isDone = Boolean(state.completed[ev.id]);

    if (ev.isCustomNote) {
      return `
        <article class="gcal-event-card cat-border-custom ${isDone ? 'completed' : ''}" data-id="${ev.id}">
          <div class="gcal-event-top">
            <span class="cat-dot cat-custom"></span>
            <div class="gcal-event-title">${escapeHtml(ev.title)}</div>
          </div>
          <div class="gcal-event-period">Kişisel Not / Hatırlatma</div>
          ${ev.description ? `<div class="gcal-event-desc">${escapeHtml(ev.description)}</div>` : ''}
          <div class="gcal-card-actions">
            <button class="pill-action ${isDone ? 'done-active' : ''}" data-action="toggle-done" data-id="${ev.id}">
              ${isDone ? 'Yapıldı' : 'Yapıldı İşaretle'}
            </button>
            <button class="pill-action" data-action="edit-note" data-id="${ev.id}">
              Düzenle
            </button>
          </div>
        </article>
      `;
    }

    const shiftBanner = ev.shifted
      ? `<div class="gcal-note shifted">Tatil kayması: Normalde ${formatShortDateTR(ev.originalDate)} → ${escapeHtml(ev.shiftReason)}</div>`
      : '';
    const extendBanner = ev.isExtended
      ? `<div class="gcal-note extended">GİB Uzatması: ${escapeHtml(ev.extensionNote)}</div>`
      : '';

    return `
      <article class="gcal-event-card cat-border-${ev.category} ${isDone ? 'completed' : ''}" data-id="${ev.id}">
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
            ${isDone ? 'Tamamlandı' : 'Tamamla'}
          </button>
          <button class="pill-action wa-btn" data-action="whatsapp" data-id="${ev.id}">
            Hatırlat
          </button>
          <button class="pill-action" data-action="extend" data-id="${ev.id}">
            Süre Uzat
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
      ? `<div class="gcal-note holiday">Resmi Tatil: <b>${escapeHtml(holidayLabel)}</b></div>`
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
    elCurrentMonthLabel.textContent = `${MONTH_NAMES_TR[state.viewMonth - 1]} ${state.viewYear}`;
    elBtnViewToggle.textContent = state.viewMode === 'month' ? 'Ajanda' : 'Takvim';

    elMonthViewSection.classList.toggle('hidden', state.viewMode !== 'month');
    elAgendaViewSection.classList.toggle('hidden', state.viewMode !== 'agenda');

    renderSummaryAndAlert();
    if (state.viewMode === 'month') {
      renderMonthGrid();
    } else {
      renderAgendaView();
    }
  }

  function buildWhatsAppMessage(ev, includeFee) {
    const lines = [
      'Merhaba,',
      '',
      `${ev.periodLabel} dönemine ait *${ev.title}* için son gün *${formatDateTR(ev.dueDate)}* tarihidir.`,
      'Ödeme / beyan sürecinin aksamaması için bilgilerinize sunarız.'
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

  function openGibNoticesModal() {
    const metaParts = [];
    if (state.syncMeta.updatedAt) {
      const dt = new Date(state.syncMeta.updatedAt);
      if (!Number.isNaN(dt.getTime())) {
        metaParts.push(`Son GİB kontrolü: ${dt.toLocaleString('tr-TR')}`);
      }
    }
    metaParts.push('Her 4 saatte bir ve uygulamaya döndüğünüzde otomatik kontrol edilir.');
    elGibNoticesMeta.textContent = metaParts.join(' · ');

    const blocks = [];
    const extKeys = Object.keys(state.remoteOverrides);
    extKeys.forEach((id) => {
      const ov = state.remoteOverrides[id];
      blocks.push(`
        <div class="notice-item ext-item">
          <div class="notice-source">Aktif Uzatma (${escapeHtml(id)})</div>
          <div class="notice-title">Yeni Son Gün: <b>${escapeHtml(formatDateTR(ov.newDate))}</b> — ${escapeHtml(ov.note || '')}</div>
        </div>
      `);
    });

    const notices = Array.isArray(state.remoteNotices) ? state.remoteNotices : [];
    notices.forEach((n) => {
      const safeTitle = typeof n === 'string' ? n : (n.title || '');
      const safeSource = typeof n === 'string' ? 'GİB Duyuru' : (n.source || 'GİB Duyuru');
      const safeUrl = typeof n === 'object' && n.url ? n.url : 'https://www.gib.gov.tr/vergi-takvimi';
      blocks.push(`
        <div class="notice-item">
          <div class="notice-source">${escapeHtml(safeSource)}</div>
          <div class="notice-title">${escapeHtml(safeTitle)}</div>
          <a class="notice-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">Kaynağa Git</a>
        </div>
      `);
    });

    if (blocks.length === 0) {
      blocks.push('<div class="empty-day">Şu an aktif bir GİB süre uzatması veya yeni duyuru bulunmuyor. Takvim güncel.</div>');
    }

    elGibNoticesBody.innerHTML = blocks.join('');
    openModal(elGibNoticesModal);
  }

  function openCalendarSyncModal() {
    elLinkGoogleCalSubscribe.href = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(LIVE_ICS_URL)}`;
    openModal(elCalendarSyncModal);
  }

  function openWhatsAppModal(ev) {
    state.waEvent = ev;
    elWhatsappEventMeta.textContent = `${ev.title} — Son gün: ${formatDateTR(ev.dueDate)}`;
    elWaIncludeFee.checked = false;
    elWaMessageInput.value = buildWhatsAppMessage(ev, false);
    openModal(elWhatsappModal);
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
    openModal(elNoteModal);
  }

  function openMonthSummaryModal() {
    const monthName = MONTH_NAMES_TR[state.viewMonth - 1];
    const events = getMonthEvents(state.viewYear, state.viewMonth);
    const officialCount = events.filter((e) => !e.isCustomNote).length;
    const pendingCount = events.filter((e) => !state.completed[e.id]).length;

    elMonthSummaryTitle.textContent = `${monthName} ${state.viewYear} Özeti`;
    elMonthSummaryIntro.textContent = `Bu ay ${officialCount} resmi tarih var (${pendingCount} bekleyen). Tarihe dokunarak o güne gidebilirsiniz.`;

    if (events.length === 0) {
      elMonthSummaryList.innerHTML = '<div class="empty-day">Bu ay için kayıtlı tarih yok.</div>';
    } else {
      elMonthSummaryList.innerHTML = events
        .map((ev) => {
          const isDone = Boolean(state.completed[ev.id]);
          const diff = daysBetween(todayISO, ev.dueDate);
          const leftText = isDone ? 'Bitti' : diff === 0 ? 'Bugün' : diff > 0 ? `${diff} gün` : 'Geçti';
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
    openModal(elMonthSummaryModal);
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
      lines.push(`UID:${ev.id}@malitakvim.vercel.app`);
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

    elCalendarSyncModal.classList.add('hidden');
    showToast(`${year} Mali Takvimi (.ics) indirildi!`);
  }

  function exportBackupJSON() {
    const backup = {
      app: 'Mali Takvim',
      exportedAt: new Date().toISOString(),
      completed: state.completed,
      localOverrides: state.localOverrides,
      customNotes: state.customNotes,
      settings: state.settings
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mali-takvim-yedek-${todayISO}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Yedek dosyası indirildi.');
  }

  function importBackupJSON(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (data.completed && typeof data.completed === 'object') {
          state.completed = data.completed;
          saveJSON(STORAGE_KEYS.COMPLETED, state.completed);
        }
        if (data.localOverrides && typeof data.localOverrides === 'object') {
          state.localOverrides = data.localOverrides;
          saveJSON(STORAGE_KEYS.LOCAL_OVERRIDES, state.localOverrides);
        }
        if (Array.isArray(data.customNotes)) {
          state.customNotes = data.customNotes;
          saveJSON(STORAGE_KEYS.CUSTOM_NOTES, state.customNotes);
        }
        if (data.settings && typeof data.settings === 'object') {
          state.settings = { ...state.settings, ...data.settings };
          saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
        }
        elSettingsModal.classList.add('hidden');
        renderAll();
        showToast('Yedek başarıyla geri yüklendi!');
      } catch {
        showToast('Geçersiz yedek dosyası.');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  async function fetchGibJson(url) {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function syncGibExtensions(silent = false, force = false) {
    if (state.isSyncing) return;
    if (!force && Date.now() - (state.syncMeta.checkedAt || 0) < AUTO_SYNC_THROTTLE_MS) {
      return;
    }

    state.isSyncing = true;
    const primaryUrl = state.settings.gibUrl || LIVE_GIB_URL;
    let data = null;

    try {
      data = await fetchGibJson(primaryUrl);
    } catch {
      if (primaryUrl !== './gib-uzatmalar.json') {
        try {
          data = await fetchGibJson('./gib-uzatmalar.json');
        } catch {
          data = null;
        }
      }
    } finally {
      state.isSyncing = false;
    }

    if (!data) {
      elGibSyncStatus.textContent = 'Çevrimdışı mod (Yerel takvim)';
      if (!silent) showToast('GİB akışına şu an ulaşılamadı.');
      return;
    }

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

    const notices = Array.isArray(data.recentNotices) ? data.recentNotices : [];
    state.remoteOverrides = map;
    state.remoteNotices = notices;
    state.syncMeta = { updatedAt: data.updatedAt || '', checkedAt: Date.now() };
    saveJSON(STORAGE_KEYS.REMOTE_OVERRIDES, map);
    saveJSON(STORAGE_KEYS.REMOTE_NOTICES, notices);
    saveJSON(STORAGE_KEYS.LAST_SYNC_META, state.syncMeta);

    const extCount = Object.keys(map).length;
    const timeStr = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    elGibSyncStatus.textContent = `Otomatik kontrol: ${timeStr} (${extCount} uzatma · ${notices.length} duyuru)`;
    renderAll();
    syncNativeNotifications(false);

    if (!silent) {
      showToast(
        extCount > 0
          ? `${extCount} GİB süre uzatımı takvime işlendi!`
          : notices.length > 0
            ? `${notices.length} güncel GİB duyurusu bulundu.`
            : 'Yeni uzatma yok, takvim güncel.'
      );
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
  document.getElementById('btnCloseSummary').addEventListener('click', () => closeAllModals(false));

  elGibAlertBanner.addEventListener('click', openGibNoticesModal);
  document.getElementById('btnOpenNoticesFooter').addEventListener('click', openGibNoticesModal);
  document.getElementById('btnCloseGibNotices').addEventListener('click', () => closeAllModals(false));
  document.getElementById('btnManualRecheckGib').addEventListener('click', async () => {
    await syncGibExtensions(false, true);
    openGibNoticesModal();
  });

  document.getElementById('btnOpenCalSync').addEventListener('click', openCalendarSyncModal);
  document.getElementById('btnCloseCalSync').addEventListener('click', () => closeAllModals(false));
  document.getElementById('btnExportIcs').addEventListener('click', exportYearToICS);
  document.getElementById('btnCopyLiveIcs').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(LIVE_ICS_URL);
      showToast('Canlı takvim linki kopyalandı!');
    } catch {
      showToast(LIVE_ICS_URL);
    }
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
    if (modalHistoryActive) {
      modalHistoryActive = false;
      if (history.state && history.state.maliModal) history.back();
    }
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

  document.querySelector('.m3-main').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'toggle-done') {
      if (state.completed[id]) delete state.completed[id];
      else state.completed[id] = true;
      saveJSON(STORAGE_KEYS.COMPLETED, state.completed);
      renderAll();
      syncNativeNotifications(false);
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
      openModal(elExtendModal);
    }
  });

  // Extend Modal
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
    syncNativeNotifications(false);
    showToast('Süre uzatımı kaydedildi.');
  });

  elBtnResetExtend.addEventListener('click', () => {
    if (!state.editingEventId) return;
    delete state.localOverrides[state.editingEventId];
    saveJSON(STORAGE_KEYS.LOCAL_OVERRIDES, state.localOverrides);
    elExtendModal.classList.add('hidden');
    renderAll();
    syncNativeNotifications(false);
    showToast('Varsayılan tarihe dönüldü.');
  });

  document.getElementById('btnCancelExtend').addEventListener('click', () => closeAllModals(false));

  // WhatsApp Modal
  elWaIncludeFee.addEventListener('change', () => {
    if (state.waEvent) elWaMessageInput.value = buildWhatsAppMessage(state.waEvent, elWaIncludeFee.checked);
  });
  document.getElementById('btnWaClose').addEventListener('click', () => closeAllModals(false));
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
    window.open(`https://wa.me/?text=${encodeURIComponent(elWaMessageInput.value)}`, '_blank', 'noopener,noreferrer');
  });

  // Note Modal
  document.getElementById('btnCancelNote').addEventListener('click', () => closeAllModals(false));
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
      if (idx >= 0) state.customNotes[idx] = { id: state.editingNoteId, date, title, desc };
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
    syncNativeNotifications(false);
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
    syncNativeNotifications(false);
    showToast('Not silindi.');
  });

  // Settings Modal
  document.getElementById('btnSettings').addEventListener('click', () => {
    document.querySelectorAll('[data-cat-toggle]').forEach((cb) => {
      cb.checked = !state.settings.hiddenCategories[cb.dataset.catToggle];
    });
    elSettingOfficeName.value = state.settings.officeName || '';
    elSettingOfficeIban.value = state.settings.officeIban || '';
    elSettingGibUrl.value = state.settings.gibUrl || LIVE_GIB_URL;
    openModal(elSettingsModal);
  });

  document.getElementById('btnCloseSettings').addEventListener('click', () => closeAllModals(false));
  document.getElementById('btnSaveSettings').addEventListener('click', () => {
    const hiddenCategories = {};
    document.querySelectorAll('[data-cat-toggle]').forEach((cb) => {
      if (!cb.checked) hiddenCategories[cb.dataset.catToggle] = true;
    });
    state.settings = {
      hiddenCategories,
      officeName: elSettingOfficeName.value.trim(),
      officeIban: elSettingOfficeIban.value.trim(),
      gibUrl: elSettingGibUrl.value.trim() || LIVE_GIB_URL
    };
    saveJSON(STORAGE_KEYS.SETTINGS, state.settings);
    elSettingsModal.classList.add('hidden');
    renderAll();
    syncNativeNotifications(false);
    showToast('Ayarlar kaydedildi.');
    syncGibExtensions(true, true);
  });

  // Backup buttons
  document.getElementById('btnExportBackup').addEventListener('click', exportBackupJSON);
  document.getElementById('btnImportBackup').addEventListener('click', () => elInputImportBackup.click());
  if (elBtnResyncNotif) {
    elBtnResyncNotif.addEventListener('click', async () => {
      await syncNativeNotifications(true);
      showToast('Bildirimler güncellendi!');
    });
  }
  if (elBtnTestNotif) {
    elBtnTestNotif.addEventListener('click', sendTestNotification);
  }
  elInputImportBackup.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importBackupJSON(file);
    e.target.value = '';
  });

  // Close all modals on backdrop tap
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', () => closeAllModals(false));
  });

  // Otomatik arka plan GİB kontrolleri (yenilemeye gerek kalmadan)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncGibExtensions(true, false);
  });
  window.addEventListener('focus', () => syncGibExtensions(true, false));
  window.addEventListener('online', () => syncGibExtensions(true, true));
  setInterval(() => syncGibExtensions(true, false), AUTO_SYNC_INTERVAL_MS);

  // Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  renderAll();
  syncNativeNotifications(true);
  syncGibExtensions(true, true);
})();
