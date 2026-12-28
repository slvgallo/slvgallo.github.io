import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { dateKey, DAY, entryPath, ordinal, parseDate, unpackEntry } from '../works/2612-5/calendar.mjs';
import { transform } from '../works/2612-5/timeline.mjs';

const folder = fileURLToPath(new URL('../works/2612-5/calendar/', import.meta.url));
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
function checkText(bytes, label) {
  if (!bytes.length || bytes.length > 32768) throw Error(label + ' must be 1–32768 UTF-8 bytes');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!text.trim() || text.includes('\0') || text.includes('�') || !Buffer.from(text).equals(bytes))
    throw Error(label + ' must be nonempty UTF-8 without BOM, NUL, or replacement characters');
}
export function verifyEntry(entry, key) {
  const encrypted = unpackEntry(entry, key);
  for (const lang of ['jp', 'en']) {
    const plain = transform(encrypted[lang], entry.day);
    checkText(plain, key + ' ' + lang);
    if (digest(plain) !== entry.hashes[lang]) throw Error('Checksum mismatch: ' + key + ' ' + lang);
  }
}
// The portfolio supplies its own title and UTC date. Keep the manuscript intact.
function manuscriptBody(raw, key) {
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(raw);
  const header = /^TODAY[’']S PHILOSOPHY LECTURE[ \t]*\r?\n(?:[ \t]*\r?\n)*([0-9]{4}\.\d{2}\.\d{2})[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*/.exec(text);
  if (!header || header[1] !== key.replaceAll('-', '.')) return raw;
  return raw.subarray(Buffer.byteLength(header[0]));
}

export function prepareBatch(source) {
  const batch = new Map();
  for (const file of fs.readdirSync(source, { withFileTypes: true })) {
    if (!file.name.endsWith('.md')) continue;
    const match = /^(\d{4}-\d\d-\d\d)\.(ja|en)\.md$/.exec(file.name);
    if (!match || !file.isFile())
      throw Error('Expected YYYY-MM-DD.ja.md or YYYY-MM-DD.en.md: ' + file.name);
    const key = match[1],
      lang = match[2] === 'ja' ? 'jp' : 'en';
    const day = ordinal(parseDate(key));
    const entry = batch.get(key) ?? { date: key, day, hashes: {} };
    const bytes = manuscriptBody(fs.readFileSync(path.join(source, file.name)), key);
    checkText(bytes, file.name);
    entry[lang] = Buffer.from(transform(bytes, day)).toString('base64');
    entry.hashes[lang] = digest(bytes);
    batch.set(key, entry);
  }
  if (!batch.size) throw Error('No Markdown pairs found');
  for (const [key, entry] of batch) verifyEntry(entry, key);
  return batch;
}
export function verifyCalendar(dir = folder) {
  const keys = readJson(path.join(dir, 'index.json'));
  if (!Array.isArray(keys) || new Set(keys).size !== keys.length) throw Error('Invalid date index');
  const expected = new Set(['index.json']);
  for (const key of keys) {
    const file = entryPath(key);
    expected.add(file);
    expected.add(path.dirname(file));
    verifyEntry(readJson(path.join(dir, file)), key);
  }
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    if (path.basename(name) === '.DS_Store') continue;
    if (!expected.has(name.split(path.sep).join('/'))) throw Error('Unindexed file: ' + name);
  }
  return keys;
}
export function importBatch(source, dir = folder) {
  const keys = new Set(verifyCalendar(dir));
  const batch = prepareBatch(source);
  const month = path.basename(source);
  if (/^\d{4}-\d{2}$/.test(month)) {
    for (const key of batch.keys())
      if (!key.startsWith(month + '-')) throw Error('Wrong month for ' + key + ' in ' + month);
  }
  function save(name, value) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = target + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
    fs.renameSync(tmp, target);
  }
  for (const [key, entry] of batch) {
    save(entryPath(key), entry);
    keys.add(key);
  }
  save('index.json', [...keys].sort());
  verifyCalendar(dir);
  return batch.size;
}
export function yearGaps(keys, year) {
  const dates = new Set(keys),
    gaps = [];
  const start = parseDate(year + '-01-01');
  for (let ms = start; dateKey(ms).startsWith(year + '-'); ms += DAY) {
    if (!dates.has(dateKey(ms))) gaps.push(dateKey(ms));
  }
  return gaps;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, arg] = process.argv.slice(2);
  if (command === 'import' && arg)
    console.log('Imported and verified ' + importBatch(arg) + ' bilingual dates');
  else if (command === 'check') {
    const keys = verifyCalendar();
    console.log('Verified ' + keys.length + ' imported dates');
    if (arg) {
      const gaps = yearGaps(keys, arg);
      if (gaps.length) throw Error(gaps.length + ' unregistered dates, starting ' + gaps[0]);
    }
  } else throw Error('Use import <directory> or check [YYYY]');
}
