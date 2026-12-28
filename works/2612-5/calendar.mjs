import { createLecture } from './timeline.mjs';

export const DAY = 86400000;
export const dateKey = (ms) => new Date(ms).toISOString().slice(0, 10);

export function parseDate(key) {
  const ms = Date.parse(key + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(ms) || dateKey(ms) !== key)
    throw Error('Invalid UTC date: ' + key);
  return ms;
}

export function entryPath(key) {
  parseDate(key);
  return key.slice(0, 7) + '/' + key + '.json';
}

export function ordinal(ms) {
  const year = dateKey(ms).slice(0, 4);
  return 1 + Math.floor((ms - parseDate(year + '-01-01')) / DAY);
}

export function unpackEntry(entry, key) {
  if (entry.date !== key || entry.day !== ordinal(parseDate(key)))
    throw Error('Wrong lecture date: ' + key);
  const record = {};
  for (const lang of ['en', 'jp']) {
    if (typeof entry[lang] !== 'string') throw Error('Missing ' + lang + ': ' + key);
    const bytes = Uint8Array.from(atob(entry[lang]), (c) => c.charCodeAt(0));
    if (!bytes.length || bytes.length > 32768) throw Error('Invalid byte length: ' + key);
    record[lang] = bytes;
  }
  return record;
}

// Share the index between playback and the local date picker.
export function calendarLoader(request) {
  const cache = new Map();
  let index;
  function registeredDates() {
    index ??= request('index.json').then((keys) => new Set(keys)).catch((error) => {
      index = undefined;
      throw error;
    });
    return index;
  }

  async function loadCalendar(start) {
    const dates = await registeredDates();
    const keys = [dateKey(start), dateKey(start + DAY)];
    for (const key of cache.keys()) if (!keys.includes(key)) cache.delete(key);
    const calendar = {};
    await Promise.all(
      keys.map(async (key) => {
        if (!dates.has(key)) {
          calendar[key] = undefined;
          return;
        }
        if (!cache.has(key))
          cache.set(
            key,
            request(entryPath(key)).then((entry) => unpackEntry(entry, key)),
          );
        try {
          calendar[key] = await cache.get(key);
        } catch (error) {
          cache.delete(key);
          throw error;
        }
      }),
    );
    return calendar;
  }
  return { loadCalendar, registeredDates };
}

export function datePair(calendar, start, language) {
  const today = calendar[dateKey(start)],
    next = calendar[dateKey(start + DAY)];
  if (!today) return null;
  return createLecture([today, next], language, [ordinal(start), ordinal(start + DAY)]);
}
