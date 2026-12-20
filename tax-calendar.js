/**
 * Dinamik Türkiye Mali Takvim Motoru (Güncel 2025-2030 Mevzuatına Uyumlu)
 *
 * Kapsam (Varsayılan olarak hepsi görünür, kafa karıştıran dönem seçimi yok):
 * - e-Defter Berat (Gelir Vergisi): Takip eden 4. ayın 10'u (+ 3 aylık dönemler)
 * - e-Defter Berat (Kurumlar Vergisi): Takip eden 4. ayın 14'ü (+ 3 aylık dönemler, Nisan hariç)
 * - Geçici Vergi (4 Dönem): 17 Şubat, 17 Mayıs, 17 Ağustos, 17 Kasım
 * - KDV-2 (Tevkifat / Sorumlu Sıfatıyla): Takip eden ayın 25'i
 * - Muhtasar ve Prim Hizmet (MUHSGK) & Damga Vergisi: Takip eden ayın 26'sı
 * - KDV-1 Beyannamesi: Takip eden ayın 28'i
 * - SGK Prim Ödemeleri: Takip eden ayın son günü
 * - Yıllık Gelir Vergisi: 31 Mart (1. Taksit) & 31 Temmuz (2. Taksit)
 * - Kurumlar Vergisi: 30 Nisan
 * - GEKAP Beyannamesi (3 Aylık): 31 Ocak, 30 Nisan, 31 Temmuz, 31 Ekim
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
  '04-23': '23 Nisan',
  '05-01': '1 Mayıs',
  '05-19': '19 Mayıs',
  '07-15': '15 Temmuz',
  '08-30': '30 Ağustos',
  '10-29': '29 Ekim'
};

const FIXED_HOLIDAYS_FULL = {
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
  '2025-03-30': 'Ramazan Bay. 1',
  '2025-03-31': 'Ramazan Bay. 2',
  '2025-04-01': 'Ramazan Bay. 3',
  '2025-06-06': 'Kurban Bay. 1',
  '2025-06-07': 'Kurban Bay. 2',
  '2025-06-08': 'Kurban Bay. 3',
  '2025-06-09': 'Kurban Bay. 4',
  // 2026
  '2026-03-20': 'Ramazan Bay. 1',
  '2026-03-21': 'Ramazan Bay. 2',
  '2026-03-22': 'Ramazan Bay. 3',
  '2026-05-27': 'Kurban Bay. 1',
  '2026-05-28': 'Kurban Bay. 2',
  '2026-05-29': 'Kurban Bay. 3',
  '2026-05-30': 'Kurban Bay. 4',
  // 2027
  '2027-03-09': 'Ramazan Bay. 1',
  '2027-03-10': 'Ramazan Bay. 2',
  '2027-03-11': 'Ramazan Bay. 3',
  '2027-05-16': 'Kurban Bay. 1',
  '2027-05-17': 'Kurban Bay. 2',
  '2027-05-18': 'Kurban Bay. 3',
  '2027-05-19': 'Kurban Bay. 4',
  // 2028
  '2028-02-26': 'Ramazan Bay. 1',
  '2028-02-27': 'Ramazan Bay. 2',
  '2028-02-28': 'Ramazan Bay. 3',
  '2028-05-05': 'Kurban Bay. 1',
  '2028-05-06': 'Kurban Bay. 2',
  '2028-05-07': 'Kurban Bay. 3',
  '2028-05-08': 'Kurban Bay. 4',
  // 2029
  '2029-02-14': 'Ramazan Bay. 1',
  '2029-02-15': 'Ramazan Bay. 2',
  '2029-02-16': 'Ramazan Bay. 3',
  '2029-04-24': 'Kurban Bay. 1',
  '2029-04-25': 'Kurban Bay. 2',
  '2029-04-26': 'Kurban Bay. 3',
  '2029-04-27': 'Kurban Bay. 4',
  // 2030
  '2030-02-04': 'Ramazan Bay. 1',
  '2030-02-05': 'Ramazan Bay. 2',
  '2030-02-06': 'Ramazan Bay. 3',
  '2030-04-13': 'Kurban Bay. 1',
  '2030-04-14': 'Kurban Bay. 2',
  '2030-04-15': 'Kurban Bay. 3',
  '2030-04-16': 'Kurban Bay. 4'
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

function getOfficialHolidayLabel(isoDate) {
  const mmdd = isoDate.slice(5);
  if (FIXED_HOLIDAYS[mmdd]) return FIXED_HOLIDAYS[mmdd];
  if (RELIGIOUS_HOLIDAYS[isoDate]) return RELIGIOUS_HOLIDAYS[isoDate];
  return null;
}

function getHolidayReason(date) {
  const iso = toISODate(date);
  const mmdd = iso.slice(5);
  if (FIXED_HOLIDAYS_FULL[mmdd]) return FIXED_HOLIDAYS_FULL[mmdd];
  if (RELIGIOUS_HOLIDAYS[iso]) return RELIGIOUS_HOLIDAYS[iso].replace('Bay.', 'Bayramı');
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
 * Verilen yıl için tüm resmi vergi/SGK/GEKAP/e-Defter takvimini dinamik üretir.
 * @param {number} year
 * @param {object} options
 * @param {object} options.hiddenCategories - { kdv?: true, muhtasar?: true, ... }
 * @param {object} overrides - { [eventId]: { newDate: 'YYYY-MM-DD', note: string, source?: string } }
 */
function generateTaxCalendarForYear(year, options = {}, overrides = {}) {
  const hiddenCats = options.hiddenCategories || {};
  const events = [];

  const addEvent = (id, title, shortTitle, category, dueYear, dueMonth, dueDay, periodLabel, description) => {
    if (hiddenCats[category]) return;

    const calc = shiftToNextBusinessDay(dueYear, dueMonth, dueDay);
    const override = overrides[id];

    const finalDate = override && override.newDate ? override.newDate : calc.effectiveDate;
    const isExtended = Boolean(override && override.newDate && override.newDate !== calc.effectiveDate);

    events.push({
      id,
      title,
      shortTitle,
      category, // 'kdv' | 'muhtasar' | 'sgk' | 'gecici' | 'yillik' | 'edefter' | 'gekap'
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

  // e-Defter Berat (10'u Gelir / 14'ü Kurumlar — Aylık ve 3 Aylık dönemler birlikte)
  const edefterGelirPeriod = (m) => {
    if (m === 4) return `Aralık ${year - 1} (Aylık) + Ekim-Aralık ${year - 1} (3 Aylık)`;
    if (m === 6) return `Şubat ${year} (Aylık) + Ocak-Mart ${year} (3 Aylık)`;
    if (m === 9) return `Mayıs ${year} (Aylık) + Nisan-Haziran ${year} (3 Aylık)`;
    if (m === 12) return `Ağustos ${year} (Aylık) + Temmuz-Eylül ${year} (3 Aylık)`;
    return `${prevMonthLabel(year, m, 4)} (Aylık)`;
  };

  const edefterKurumlarPeriod = (m) => {
    if (m === 4) return null; // Aralık beratı Kurumlar için Mayıs 14'tedir
    if (m === 5) return `Aralık ${year - 1} & Ocak ${year} (Aylık) + Ekim-Aralık ${year - 1} (3 Aylık)`;
    if (m === 6) return `Şubat ${year} (Aylık) + Ocak-Mart ${year} (3 Aylık)`;
    if (m === 9) return `Mayıs ${year} (Aylık) + Nisan-Haziran ${year} (3 Aylık)`;
    if (m === 12) return `Ağustos ${year} (Aylık) + Temmuz-Eylül ${year} (3 Aylık)`;
    return `${prevMonthLabel(year, m, 4)} (Aylık)`;
  };

  for (let m = 1; m <= 12; m++) {
    const prevLabel = prevMonthLabel(year, m, 1);
    const mm = pad2(m);

    // 1. e-Defter Berat — Gelir Vergisi Mükellefleri (Her ayın 10'u)
    const gPeriod = edefterGelirPeriod(m);
    addEvent(
      `${year}-${mm}-edefter-gelir`,
      'e-Defter Berat (Gelir Vergisi)',
      'e-Def. Gelir',
      'edefter',
      year, m, 10,
      gPeriod,
      `Gelir vergisi mükellefleri için ${gPeriod} e-Defter ve berat yükleme son günü.`
    );

    // 2. e-Defter Berat — Kurumlar Vergisi Mükellefleri (Ayın 14'ü, Nisan hariç)
    const kPeriod = edefterKurumlarPeriod(m);
    if (kPeriod) {
      addEvent(
        `${year}-${mm}-edefter-kurumlar`,
        'e-Defter Berat (Kurumlar Vergisi)',
        'e-Def. Kurum',
        'edefter',
        year, m, 14,
        kPeriod,
        `Kurumlar vergisi (Ltd./A.Ş.) mükellefleri için ${kPeriod} e-Defter ve berat yükleme son günü.`
      );
    }

    // 3. KDV-2 (Sorumlu Sıfatıyla / Tevkifat) — Her ayın 25'i
    addEvent(
      `${year}-${mm}-kdv2`,
      'KDV-2 Beyannamesi (Tevkifat)',
      'KDV-2',
      'kdv',
      year, m, 25,
      prevLabel,
      `${prevLabel} dönemine ait sorumlu sıfatıyla 2 No.lu KDV beyanı ve ödemesi.`
    );

    // 4. Muhtasar ve Prim Hizmet (MUHSGK) — Her ayın 26'sı
    const isQuarterlyMuhtasar = [1, 4, 7, 10].includes(m);
    addEvent(
      `${year}-${mm}-muhtasar`,
      isQuarterlyMuhtasar ? 'Muhtasar & SGK (Aylık + 3 Aylık)' : 'Muhtasar & SGK (MUHSGK)',
      'Muhtasar',
      'muhtasar',
      year, m, 26,
      isQuarterlyMuhtasar ? `${prevLabel} + Önceki 3 Aylık Dönem` : prevLabel,
      isQuarterlyMuhtasar
        ? `${prevLabel} aylık ve önceki 3 aylık dönem Muhtasar-Prim Hizmet Beyannamesi verilmesi ve stopaj ödemesi.`
        : `${prevLabel} dönemine ait Muhtasar ve Prim Hizmet Beyannamesi verilmesi ve stopaj ödemesi.`
    );

    // 5. Damga Vergisi — Her ayın 26'sı
    addEvent(
      `${year}-${mm}-damga`,
      'Damga Vergisi Beyannamesi',
      'Damga V.',
      'muhtasar',
      year, m, 26,
      prevLabel,
      `${prevLabel} dönemine ait sürekli damga vergisi beyanı ve ödemesi.`
    );

    // 6. KDV-1 Beyannamesi — Her ayın 28'i
    addEvent(
      `${year}-${mm}-kdv1`,
      'KDV-1 Beyannamesi',
      'KDV-1',
      'kdv',
      year, m, 28,
      prevLabel,
      `${prevLabel} dönemine ait 1 No.lu KDV beyannamesinin verilmesi ve ödenmesi.`
    );

    // 7. SGK Prim Ödemeleri — Her ayın son günü
    addEvent(
      `${year}-${mm}-sgk-odeme`,
      'SGK Prim Ödemesi (Son Gün)',
      'SGK Ödeme',
      'sgk',
      year, m, lastDayOfMonth(year, m),
      prevLabel,
      `${prevLabel} dönemine ait 4/a (SSK) işveren ve 4/b (Bağ-Kur) primlerinin son ödeme günü.`
    );
  }

  // 8. Geçici Vergi — 4 Dönem (Tamamı otomatik takvimde!)
  addEvent(
    `${year}-02-gecici4`,
    'Geçici Vergi (4. Dönem)',
    'Geçici V. 4',
    'gecici',
    year, 2, 17,
    `Ekim-Aralık ${year - 1}`,
    `${year - 1} yılı 4. dönem (Ekim-Kasım-Aralık) Geçici Vergi beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-05-gecici1`,
    'Geçici Vergi (1. Dönem)',
    'Geçici V. 1',
    'gecici',
    year, 5, 17,
    `Ocak-Mart ${year}`,
    `${year} yılı 1. dönem (Ocak-Şubat-Mart) Geçici Vergi beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-08-gecici2`,
    'Geçici Vergi (2. Dönem)',
    'Geçici V. 2',
    'gecici',
    year, 8, 17,
    `Nisan-Haziran ${year}`,
    `${year} yılı 2. dönem (Nisan-Mayıs-Haziran) Geçici Vergi beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-11-gecici3`,
    'Geçici Vergi (3. Dönem)',
    'Geçici V. 3',
    'gecici',
    year, 11, 17,
    `Temmuz-Eylül ${year}`,
    `${year} yılı 3. dönem (Temmuz-Ağustos-Eylül) Geçici Vergi beyanı ve ödemesi.`
  );

  // 9. Yıllık Gelir Vergisi & Kurumlar Vergisi
  addEvent(
    `${year}-03-gelir`,
    'Yıllık Gelir Vergisi (1. Taksit)',
    'Gelir V. 1',
    'yillik',
    year, 3, 31,
    `${year - 1} Yılı`,
    `${year - 1} takvim yılına ait Yıllık Gelir Vergisi beyanı ve 1. taksit ödemesi.`
  );

  addEvent(
    `${year}-07-gelir2`,
    'Yıllık Gelir Vergisi (2. Taksit)',
    'Gelir V. 2',
    'yillik',
    year, 7, 31,
    `${year - 1} Yılı`,
    `${year - 1} yılı Yıllık Gelir Vergisi 2. taksit ödemesi.`
  );

  addEvent(
    `${year}-04-kurumlar`,
    'Kurumlar Vergisi Beyannamesi',
    'Kurumlar V.',
    'yillik',
    year, 4, 30,
    `${year - 1} Yılı`,
    `${year - 1} hesap dönemine ait Kurumlar Vergisi beyanı ve ödemesi.`
  );

  // 10. GEKAP (3 Aylık Dönemler)
  addEvent(
    `${year}-01-gekap4`,
    'GEKAP Beyannamesi (4. Dönem)',
    'GEKAP',
    'gekap',
    year, 1, 31,
    `Ekim-Aralık ${year - 1}`,
    `${year - 1} yılı 4. dönem Geri Kazanım Katılım Payı (Poşet/Ambalaj) beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-04-gekap1`,
    'GEKAP Beyannamesi (1. Dönem)',
    'GEKAP',
    'gekap',
    year, 4, 30,
    `Ocak-Mart ${year}`,
    `${year} yılı 1. dönem Geri Kazanım Katılım Payı beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-07-gekap2`,
    'GEKAP Beyannamesi (2. Dönem)',
    'GEKAP',
    'gekap',
    year, 7, 31,
    `Nisan-Haziran ${year}`,
    `${year} yılı 2. dönem Geri Kazanım Katılım Payı beyanı ve ödemesi.`
  );

  addEvent(
    `${year}-10-gekap3`,
    'GEKAP Beyannamesi (3. Dönem)',
    'GEKAP',
    'gekap',
    year, 10, 31,
    `Temmuz-Eylül ${year}`,
    `${year} yılı 3. dönem Geri Kazanım Katılım Payı beyanı ve ödemesi.`
  );

  // 11. Diğer Önemli Mali Tarihler (MTV, Emlak, Tasdik, e-Dönüşüm)
  addEvent(
    `${year}-01-mtv1`,
    'MTV 1. Taksit Ödemesi',
    'MTV 1',
    'diger',
    year, 1, 31,
    `${year} Yılı`,
    `${year} yılı Motorlu Taşıtlar Vergisi (MTV) 1. taksit son ödeme günü.`
  );

  addEvent(
    `${year}-05-emlak1`,
    'Emlak Vergisi 1. Taksit',
    'Emlak 1',
    'diger',
    year, 5, 31,
    `${year} Yılı`,
    `${year} yılı Emlak Vergisi ve Çevre Temizlik Vergisi 1. taksit son ödeme günü.`
  );

  addEvent(
    `${year}-06-edonusum1`,
    'e-Fatura / e-Defter Geçiş Başvuru',
    'e-Dönüşüm',
    'diger',
    year, 6, 30,
    `${year} Ara Dönem`,
    `Ciro haddini aşan mükellefler için e-Fatura / e-Arşiv / e-Defter zorunlu geçiş son başvuru günü.`
  );

  addEvent(
    `${year}-07-mtv2`,
    'MTV 2. Taksit Ödemesi',
    'MTV 2',
    'diger',
    year, 7, 31,
    `${year} Yılı`,
    `${year} yılı Motorlu Taşıtlar Vergisi (MTV) 2. taksit son ödeme günü.`
  );

  addEvent(
    `${year}-11-emlak2`,
    'Emlak Vergisi 2. Taksit',
    'Emlak 2',
    'diger',
    year, 11, 30,
    `${year} Yılı`,
    `${year} yılı Emlak Vergisi ve Çevre Temizlik Vergisi 2. taksit son ödeme günü.`
  );

  addEvent(
    `${year}-12-tasdik`,
    'Yıllık Defter Tasdik Hatırlatma',
    'Defter Tasdik',
    'diger',
    year, 12, 15,
    `${year + 1} Yılı`,
    `${year + 1} yılı için fiziki defter açılış tasdikleri ve e-Defter geçiş hazırlık kontrolü (son gün 31 Aralık).`
  );

  addEvent(
    `${year}-12-edonusum2`,
    'e-Defter / e-Fatura Geçiş & Tasdik Son',
    'Tasdik/e-Def',
    'diger',
    year, 12, 31,
    `${year + 1} Yılı`,
    `${year + 1} yılı defter açılış tasdikleri ve e-Defter / e-Fatura geçiş başvurularının son günü.`
  );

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
    getOfficialHolidayLabel,
    formatDateTR,
    formatShortDateTR,
    daysBetween,
    toISODate
  };
}
