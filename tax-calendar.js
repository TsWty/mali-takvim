/**
 * Dinamik Türkiye Mali Takvim Motoru
 * Hafta sonu, resmi tatil, dini bayram kaydırmaları ve GİB süre uzatımlarını hesaplar.
 */

const MONTH_NAMES_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

const DAY_NAMES_TR = [
  'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
];

// Sabit Resmi Tatiller (MM-DD)
const FIXED_HOLIDAYS = {
  '01-01': 'Yılbaşı',
  '04-23': '23 Nisan Ulusal Egemenlik ve Çocuk Bayramı',
  '05-01': '1 Mayıs Emek ve Dayanışma Günü',
  '05-19': '19 Mayıs Atatürk\'ü Anma, Gençlik ve Spor Bayramı',
  '07-15': '15 Temmuz Demokrasi ve Milli Birlik Günü',
  '08-30': '30 Ağustos Zafer Bayramı',
  '10-29': '29 Ekim Cumhuriyet Bayramı'
};

// Dini Bayramlar (Tam Gün Resmi Tatiller: 2025-2030)
const RELIGIOUS_HOLIDAYS = {
  // 2025
  '2025-03-30': 'Ramazan Bayramı 1. Gün',
  '2025-03-31': 'Ramazan Bayramı 2. Gün',
  '2025-04-01': 'Ramazan Bayramı 3. Gün',
  '2025-06-06': 'Kurban Bayramı 1. Gün',
  '2025-06-07': 'Kurban Bayramı 2. Gün',
  '2025-06-08': 'Kurban Bayramı 3. Gün',
  '2025-06-09': 'Kurban Bayramı 4. Gün',
  // 2026
  '2026-03-20': 'Ramazan Bayramı 1. Gün',
  '2026-03-21': 'Ramazan Bayramı 2. Gün',
  '2026-03-22': 'Ramazan Bayramı 3. Gün',
  '2026-05-27': 'Kurban Bayramı 1. Gün',
  '2026-05-28': 'Kurban Bayramı 2. Gün',
  '2026-05-29': 'Kurban Bayramı 3. Gün',
  '2026-05-30': 'Kurban Bayramı 4. Gün',
  // 2027
  '2027-03-09': 'Ramazan Bayramı 1. Gün',
  '2027-03-10': 'Ramazan Bayramı 2. Gün',
  '2027-03-11': 'Ramazan Bayramı 3. Gün',
  '2027-05-16': 'Kurban Bayramı 1. Gün',
  '2027-05-17': 'Kurban Bayramı 2. Gün',
  '2027-05-18': 'Kurban Bayramı 3. Gün',
  '2027-05-19': 'Kurban Bayramı 4. Gün',
  // 2028
  '2028-02-26': 'Ramazan Bayramı 1. Gün',
  '2028-02-27': 'Ramazan Bayramı 2. Gün',
  '2028-02-28': 'Ramazan Bayramı 3. Gün',
  '2028-05-05': 'Kurban Bayramı 1. Gün',
  '2028-05-06': 'Kurban Bayramı 2. Gün',
  '2028-05-07': 'Kurban Bayramı 3. Gün',
  '2028-05-08': 'Kurban Bayramı 4. Gün',
  // 2029
  '2029-02-14': 'Ramazan Bayramı 1. Gün',
  '2029-02-15': 'Ramazan Bayramı 2. Gün',
  '2029-02-16': 'Ramazan Bayramı 3. Gün',
  '2029-04-24': 'Kurban Bayramı 1. Gün',
  '2029-04-25': 'Kurban Bayramı 2. Gün',
  '2029-04-26': 'Kurban Bayramı 3. Gün',
  '2029-04-27': 'Kurban Bayramı 4. Gün',
  // 2030
  '2030-02-04': 'Ramazan Bayramı 1. Gün',
  '2030-02-05': 'Ramazan Bayramı 2. Gün',
  '2030-02-06': 'Ramazan Bayramı 3. Gün',
  '2030-04-13': 'Kurban Bayramı 1. Gün',
  '2030-04-14': 'Kurban Bayramı 2. Gün',
  '2030-04-15': 'Kurban Bayramı 3. Gün',
  '2030-04-16': 'Kurban Bayramı 4. Gün'
};

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function lastDayOfMonth(year, month1To12) {
  return new Date(year, month1To12, 0).getDate();
}

function getHolidayReason(date) {
  const iso = toISODate(date);
  const mmdd = iso.slice(5);
  if (FIXED_HOLIDAYS[mmdd]) return FIXED_HOLIDAYS[mmdd];
  if (RELIGIOUS_HOLIDAYS[iso]) return RELIGIOUS_HOLIDAYS[iso];
  const dow = date.getDay();
  if (dow === 0) return 'Pazar (Hafta Sonu)';
  if (dow === 6) return 'Cumartesi (Hafta Sonu)';
  return null;
}

function shiftToNextBusinessDay(year, month1To12, day) {
  const maxDay = lastDayOfMonth(year, month1To12);
  const clampedDay = Math.min(day, maxDay);
  const originalDate = new Date(year, month1To12 - 1, clampedDay);
  const current = new Date(originalDate.getTime());
  const reasons = [];

  while (true) {
    const reason = getHolidayReason(current);
    if (!reason) break;
    if (!reasons.includes(reason)) reasons.push(reason);
    current.setDate(current.getDate() + 1);
  }

  return {
    originalDate: toISODate(originalDate),
    effectiveDate: toISODate(current),
    shifted: toISODate(originalDate) !== toISODate(current),
    shiftReason: reasons.join(', ')
  };
}

function prevMonthLabel(year, month1To12, offsetMonths = 1) {
  const d = new Date(year, month1To12 - 1 - offsetMonths, 1);
  return `${MONTH_NAMES_TR[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Verilen yıl için tüm vergi/beyanname/e-defter takvimini dinamik üretir.
 * @param {number} year
 * @param {object} options
 * @param {boolean} options.includeGecici4 - 4. dönem geçici vergi (Şubat) dahil edilsin mi
 * @param {string} options.edefterMode - 'monthly' | 'quarterly'
 * @param {object} overrides - { [eventId]: { newDate: 'YYYY-MM-DD', note: string, source?: string } }
 */
function generateTaxCalendarForYear(year, options = {}, overrides = {}) {
  const {
    includeGecici4 = false,
    edefterMode = 'monthly'
  } = options;

  const events = [];

  const addEvent = (id, title, category, dueYear, dueMonth, dueDay, periodLabel, description) => {
    const calc = shiftToNextBusinessDay(dueYear, dueMonth, dueDay);
    const override = overrides[id];

    const finalDate = override && override.newDate ? override.newDate : calc.effectiveDate;
    const isExtended = Boolean(override && override.newDate && override.newDate !== calc.effectiveDate);

    events.push({
      id,
      title,
      category, // 'muhtasar' | 'kdv' | 'gecici' | 'yillik' | 'edefter'
      periodLabel,
      description,
      originalDate: calc.originalDate,
      calculatedDate: calc.effectiveDate,
      dueDate: finalDate,
      shifted: calc.shifted,
      shiftReason: calc.shiftReason,
      isExtended,
      extensionNote: override ? (override.note || 'GİB Süre Uzatımı') : '',
      extensionSource: override ? (override.source || 'Manuel') : ''
    });
  };

  for (let m = 1; m <= 12; m++) {
    const prevLabel = prevMonthLabel(year, m, 1);
    const mm = pad2(m);

    // 1. Muhtasar ve Prim Hizmet Beyannamesi & SGK (Her ayın 26'sı)
    addEvent(
      `${year}-${mm}-muhtasar`,
      'Muhtasar & SGK Bildirimi',
      'muhtasar',
      year, m, 26,
      prevLabel,
      `${prevLabel} dönemine ait Muhtasar ve Prim Hizmet Beyannamesi verilmesi ve SGK prim ödemeleri.`
    );

    // 2. Damga Vergisi Beyannamesi (Her ayın 26'sı)
    addEvent(
      `${year}-${mm}-damga`,
      'Damga Vergisi Beyannamesi',
      'muhtasar',
      year, m, 26,
      prevLabel,
      `${prevLabel} dönemine ait sürekli damga vergisi beyanı ve ödemesi.`
    );

    // 3. KDV Beyannamesi (Her ayın 28'i)
    addEvent(
      `${year}-${mm}-kdv`,
      'KDV Beyannamesi (1 ve 2 No.lu)',
      'kdv',
      year, m, 28,
      prevLabel,
      `${prevLabel} dönemine ait KDV beyannamesinin verilmesi ve ödenmesi.`
    );

    // 4. e-Defter Berat Yükleme (Aylık mod: takip eden 3. ayın son günü)
    if (edefterMode === 'monthly') {
      const edefterPeriod = prevMonthLabel(year, m, 3);
      addEvent(
        `${year}-${mm}-edefter`,
        'e-Defter Berat Yükleme',
        'edefter',
        year, m, lastDayOfMonth(year, m),
        edefterPeriod,
        `${edefterPeriod} dönemine ait aylık e-Defter ve berat dosyalarının GİB'e yüklenmesi.`
      );
    }
  }

  // Geçici Vergi Dönemleri (İlgili dönemi takip eden 2. ayın 17'si)
  if (includeGecici4) {
    addEvent(
      `${year}-02-gecici4`,
      'Geçici Vergi (4. Dönem)',
      'gecici',
      year, 2, 17,
      `Ekim-Aralık ${year - 1}`,
      `${year - 1} yılı 4. dönem (Ekim-Kasım-Aralık) Geçici Vergi beyanı ve ödemesi.`
    );
  }

  addEvent(
    `${year}-05-gecici1`,
    'Geçici Vergi (1. Dönem)',
    'gecici',
    year, 5, 17,
    `Ocak-Mart ${year}`,
    `${year} yılı 1. dönem (Ocak-Şubat-Mart) Geçici Vergi beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-08-gecici2`,
    'Geçici Vergi (2. Dönem)',
    'gecici',
    year, 8, 17,
    `Nisan-Haziran ${year}`,
    `${year} yılı 2. dönem (Nisan-Mayıs-Haziran) Geçici Vergi beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-11-gecici3`,
    'Geçici Vergi (3. Dönem)',
    'gecici',
    year, 11, 17,
    `Temmuz-Eylül ${year}`,
    `${year} yılı 3. dönem (Temmuz-Ağustos-Eylül) Geçici Vergi beyanı ve ödemesi.`
  );

  // e-Defter 3 Aylık (Geçici Vergi dönemli) modu seçiliyse
  if (edefterMode === 'quarterly') {
    addEvent(
      `${year}-05-edefter-q1`,
      'e-Defter Berat (1. Dönem)',
      'edefter',
      year, 5, 17,
      `Ocak-Mart ${year}`,
      `${year} yılı 1. dönem e-Defter beratlarının yüklenmesi.`
    );
    addEvent(
      `${year}-08-edefter-q2`,
      'e-Defter Berat (2. Dönem)',
      'edefter',
      year, 8, 17,
      `Nisan-Haziran ${year}`,
      `${year} yılı 2. dönem e-Defter beratlarının yüklenmesi.`
    );
    addEvent(
      `${year}-11-edefter-q3`,
      'e-Defter Berat (3. Dönem)',
      'edefter',
      year, 11, 17,
      `Temmuz-Eylül ${year}`,
      `${year} yılı 3. dönem e-Defter beratlarının yüklenmesi.`
    );
  }

  // Yıllık Gelir Vergisi (Mart sonu & Temmuz sonu)
  addEvent(
    `${year}-03-gelir`,
    'Yıllık Gelir Vergisi (1. Taksit)',
    'yillik',
    year, 3, 31,
    `${year - 1} Yılı`,
    `${year - 1} takvim yılına ait Yıllık Gelir Vergisi beyannamesi ve 1. taksit ödemesi.`
  );

  addEvent(
    `${year}-07-gelir2`,
    'Yıllık Gelir Vergisi (2. Taksit)',
    'yillik',
    year, 7, 31,
    `${year - 1} Yılı`,
    `${year - 1} yılı Gelir Vergisi 2. taksit ödemesi.`
  );

  // Kurumlar Vergisi (Nisan sonu)
  addEvent(
    `${year}-04-kurumlar`,
    'Kurumlar Vergisi Beyannamesi',
    'yillik',
    year, 4, 30,
    `${year - 1} Yılı`,
    `${year - 1} hesap dönemine ait Kurumlar Vergisi beyannamesi ve ödemesi.`
  );

  // Tarihe göre sırala
  events.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return events;
}

function formatDateTR(isoDate) {
  const d = parseISODate(isoDate);
  return `${d.getDate()} ${MONTH_NAMES_TR[d.getMonth()]} ${d.getFullYear()} (${DAY_NAMES_TR[d.getDay()]})`;
}

function formatShortDateTR(isoDate) {
  const d = parseISODate(isoDate);
  return `${d.getDate()} ${MONTH_NAMES_TR[d.getMonth()]}`;
}

function daysBetween(fromIso, toIso) {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    MONTH_NAMES_TR,
    generateTaxCalendarForYear,
    shiftToNextBusinessDay,
    formatDateTR,
    formatShortDateTR,
    daysBetween,
    toISODate
  };
}
