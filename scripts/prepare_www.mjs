/**
 * Web varlıklarını Capacitor'ın beklediği www/ klasörüne kopyalar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');

const FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'tax-calendar.js',
  'manifest.json',
  'icon.svg',
  'sw.js',
  'gib-uzatmalar.json',
  'mali-takvim.ics'
];

fs.mkdirSync(WWW, { recursive: true });
for (const file of FILES) {
  const src = path.join(ROOT, file);
  const dst = path.join(WWW, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dst);
  }
}
console.log(`www/ hazırlandı (${FILES.length} dosya).`);
