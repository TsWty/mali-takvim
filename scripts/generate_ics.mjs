/**
 * Canlı Mali Takvim (.ics) üretici — tek doğruluk kaynağı olarak tax-calendar.js
 * ve gib-uzatmalar.json dosyalarını okur.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { generateTaxCalendarForYear, toISODate } = require('../tax-calendar.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const GIB_JSON = path.join(ROOT, 'gib-uzatmalar.json');
const OUT_ICS = path.join(ROOT, 'mali-takvim.ics');

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function loadOverrides() {
  const overrides = {};
  if (!fs.existsSync(GIB_JSON)) return overrides;
  try {
    const data = JSON.parse(fs.readFileSync(GIB_JSON, 'utf-8'));
    if (Array.isArray(data.extensions)) {
      for (const item of data.extensions) {
        if (item && item.id && item.newDate) {
          overrides[item.id] = {
            newDate: item.newDate,
            note: item.note || 'GİB Resmi Uzatma',
            source: data.source || 'GİB Beslemesi'
          };
        }
      }
    }
  } catch {
    // ignore parse errors
  }
  return overrides;
}

function main() {
  const overrides = loadOverrides();
  const baseYear = new Date().getFullYear();
  const years = [baseYear, baseYear + 1];

  const allEvents = [];
  const seen = new Set();
  for (const year of years) {
    const events = generateTaxCalendarForYear(year, { hiddenCategories: {} }, overrides);
    for (const ev of events) {
      if (!seen.has(ev.id)) {
        seen.add(ev.id);
        allEvents.push(ev);
      }
    }
  }
  allEvents.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SMMM Mali Takvim//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Mali Takvim (Canlı)',
    'X-WR-CALDESC:Otomatik güncellenen Türkiye Vergi, SGK, GEKAP ve e-Defter Takvimi',
    'X-WR-TIMEZONE:Europe/Istanbul',
    'REFRESH-INTERVAL;VALUE=DURATION:PT4H',
    'X-PUBLISHED-TTL:PT4H'
  ];

  for (const ev of allEvents) {
    const ymd = ev.dueDate.replace(/-/g, '');
    const [y, m, d] = ev.dueDate.split('-').map(Number);
    const nextDay = new Date(y, m - 1, d + 1);
    const nextYmd = toISODate(nextDay).replace(/-/g, '');

    const summary = `${ev.title} (${ev.periodLabel})`;
    const desc = `${ev.description}${ev.shifted ? ` [Tatil/Hafta sonu nedeniyle ${ev.originalDate} tarihinden kaydı]` : ''}${ev.isExtended ? ` [GİB Uzatması: ${ev.extensionNote}]` : ''}`;

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@malitakvim.vercel.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
    lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText('1 hafta kaldı: ' + ev.title)}`);
    lines.push('TRIGGER:-P7DT15H');
    lines.push('END:VALARM');
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText('3 gün kaldı: ' + ev.title)}`);
    lines.push('TRIGGER:-P3DT15H');
    lines.push('END:VALARM');
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText('BUGÜN SON GÜN: ' + ev.title)}`);
    lines.push('TRIGGER:PT9H');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  fs.writeFileSync(OUT_ICS, lines.join('\r\n') + '\r\n', 'utf-8');
  console.log(`Oluşturuldu: ${OUT_ICS} | Etkinlik sayısı: ${allEvents.length} (${years.join('-')})`);
}

main();
