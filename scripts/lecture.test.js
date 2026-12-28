const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const {
  utcState,
  createLecture,
  documentTokens,
  rowFormat,
  transform,
} = require('../works/2612-5/timeline.mjs');

const { unpackEntry } = require('../works/2612-5/calendar.mjs');
const entries = ['2027-01-01', '2027-01-02'].map((key) =>
  require('../works/2612-5/calendar/2027-01/' + key + '.json'),
);
const data = entries.map((entry) => unpackEntry(entry, entry.date));

// Independent reference for random-access snapshots and complete transitions.
function applyTransition(a, plan, n) {
  const bytes = Array.from(a);
  for (const op of plan.ops.slice(0, n)) {
    if (op.type === 'XOR') bytes[op.i] ^= 1 << op.bit;
    else if (op.type === 'INSERT') bytes.push(op.value);
    else bytes.pop();
  }
  return Uint8Array.from(bytes);
}

for (const lang of ['jp', 'en']) {
  for (const reverse of [false, true]) {
    const forward = createLecture(data, lang);
    const backward = createLecture([data[1], data[0]], lang, [2, 1]);
    const at = reverse ? backward : forward;
    test(`2612-5 ${lang} day ${at(0).day} restores Markdown and transforms every byte`, () => {
      const start = at(0);
      const end = at(600);
      assert.equal(
        createHash('sha256').update(start.g.text).digest('hex'),
        entries[start.day - 1].hashes[lang],
      );
      assert.deepEqual(transform(start.p, start.day), start.c);
      const { plan, a, b } = at(240);
      assert.equal(plan.added - plan.removed, b.length - a.length);
      assert.deepEqual(applyTransition(a, plan, plan.ops.length), end.c);
      assert.equal(rowFormat(documentTokens(start)).tag, 'h2');
      assert.equal(rowFormat(documentTokens(at(120))).tag, 'p');
      for (const t of [240, 300, 360]) {
        assert.ok(documentTokens(at(t)).every((token) => token.kind === 'hex'));
      }
      for (const t of [120, 300, 480]) {
        const state = at(t);
        assert.equal(state.n, Math.floor(state.total / 2));
      }
      assert.deepEqual(documentTokens(end), documentTokens((reverse ? forward : backward)(0)));
    });
  }
}

test('2612-5 changes UTC phases at their inclusive starts and completes at midnight', () => {
  const midnight = Date.UTC(2027, 0, 2);
  const read = (ms) => {
    const { start, time } = utcState(ms);
    return datePair({ '2027-01-01': data[0], '2027-01-02': data[1] }, start, 'jp')(time);
  };
  assert.equal(utcState(midnight - 600001).active, false);
  assert.equal(utcState(midnight - 600000).active, true);
  assert.equal(read(midnight - 600000).kind, 'ENCODE');
  assert.equal(read(midnight - 360000).kind, 'TRANSFORM');
  assert.equal(read(midnight - 240000).kind, 'DECODE');
  const before = read(midnight - 1);
  assert.equal(before.n, before.total - 1);
  assert.ok(documentTokens(before).some((t) => t.kind === 'hex'));
  const after = read(midnight);
  assert.equal(after.day, 2);
  assert.equal(after.n, 0);
  assert.equal(rowFormat(documentTokens(after)).tag, 'h2');
  assert.equal(
    documentTokens(after)
      .map((t) => t.value)
      .join(''),
    before.g.text,
  );
});

test('2612-5 shows a split Japanese character as bytes until complete', () => {
  const character = '時';
  const bytes = new TextEncoder().encode('# ' + character);
  const at = createLecture([data[0], { jp: transform(bytes, 2) }], 'jp');
  const partial = at(360 + (3.5 * 240) / at(600).total);
  assert.equal(partial.n, 3);
  const tokens = documentTokens(partial);
  assert.ok(tokens.slice(2, 5).every((t) => t.kind === 'hex'));
  assert.equal(documentTokens(at(360 + (5.5 * 240) / partial.total))[2].value, character);
});

const { signalWindow } = require('../works/2612-5/timeline.mjs');

test('trace moves each byte from the right edge to the left before committing it', () => {
  const raw = new TextEncoder().encode('Aé時🌏\nB');
  const samples = [1, 2].map((day) => ({ jp: transform(raw, day) }));
  const at = createLecture(samples, 'jp');
  for (const t of [0, 240, 300, 360, 600]) assert.equal(signalWindow(at(t), 8), null);
  for (const start of [0, 360])
    for (const capacity of [4, 6, 8, 16]) {
      const steps = raw.length + capacity;
      let previous;
      for (let tick = 1; tick < steps; tick++) {
        const state = at(start + (240 * (tick + 0.5)) / steps);
        const band = signalWindow(state, capacity);
        const { offset, paths } = band;
        assert.equal(band.capacity, capacity);
        assert.equal(band.start, Math.max(0, tick - capacity));
        assert.equal(band.end, Math.min(raw.length, tick));
        if (tick <= raw.length) assert.equal(offset + paths.length, capacity);
        if (previous && band.start > previous.start) {
          assert.equal(previous.offset, 0);
          assert.equal(band.start, previous.start + 1);
        }
        paths.forEach((path, k) => {
          const i = band.start + k;
          assert.equal(offset + k, capacity - 1 - (tick - i - 1));
          assert.equal(path.length, 8);
          assert.equal(path[0], start ? state.c[i] : raw[i]);
          assert.equal(path[7], start ? raw[i] : state.c[i]);
        });
        const tokens = documentTokens(state, band);
        assert.equal(tokens.filter((t) => t.kind === 'signal').length, 1);
        const text = tokens
          .filter((t) => t.kind === 'text')
          .map((t) => t.value)
          .join('');
        const expected = state.g.groups
          .filter((g) => (start ? g.end <= band.start : g.start >= band.end))
          .map((g) => g.s)
          .join('');
        assert.equal(text, expected);
        if (start) {
          const decoded = tokens.filter((t) => t.kind === 'hex').map((t) => parseInt(t.value, 16));
          assert.deepEqual(
            [...new TextEncoder().encode(text), ...decoded],
            [...raw.slice(0, band.start)],
          );
        }
        previous = band;
      }
      assert.equal(previous.paths.length, 1);
      assert.equal(previous.offset, 0);
    }
});

test('trace drains the last bytes individually in both languages', () => {
  for (const lang of ['en', 'jp'])
    for (const start of [0, 360]) {
      const at = createLecture(data, lang);
      const total = at(start).total;
      for (const capacity of [6, 9, 16])
        for (let remaining = capacity; remaining > 0; remaining--) {
          const s = at(start + 240 * (1 - (remaining - 0.5) / (total + capacity)));
          const band = signalWindow(s, capacity);
          assert.equal(band.start, total - remaining);
          assert.equal(band.end, total);
          assert.equal(band.paths.length, remaining);
        }
    }
});

const { lectureState, displayTransition } = require('../works/2612-5/timeline.mjs');
const {
  ordinal,
  parseDate,
  datePair,
  calendarLoader,
  DAY,
} = require('../works/2612-5/calendar.mjs');
const { prepareBatch, importBatch, verifyCalendar, yearGaps } = require('./lectures.mjs');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('default six lanes fill, advance and drain without padding in both directions', () => {
  const samples = ['# A é時🌏\n', 'B'].map((text, i) => ({
    jp: transform(new TextEncoder().encode(text), i + 1),
  }));
  const at = createLecture(samples, 'jp');
  for (const start of [0, 360]) {
    const total = at(start).total;
    assert.equal(lectureState(at, start).band, undefined);
    for (let step = 1; step < total + 6; step++) {
      const time = start + (240 * (step + 0.5)) / (total + 6);
      const { band, n } = lectureState(at, time);
      assert.equal(band.capacity, 6);
      assert.equal(n, Math.max(0, step - 6));
      assert.equal(band.offset, Math.max(0, 6 - step));
      assert.equal(band.end, Math.min(total, step));
      assert.equal(band.paths.length, band.end - n);
      assert.deepEqual(band, signalWindow(at(time)));
    }
    assert.equal(lectureState(at, start + 240).band, undefined);
  }
  assert.deepEqual(lectureState(at, 240).c, samples[0].jp);
  assert.deepEqual(lectureState(at, 360).c, samples[1].jp);
  assert.equal(lectureState(at, 600).g.text, 'B');
});

test('trace snapshots are reproducible across seeks and language previews', () => {
  for (const lang of ['en', 'jp']) {
    const at = createLecture(data, lang);
    const reference = lectureState(at, 301.25);
    const immutable = reference.c.slice();
    const view = displayTransition(
      reference.c,
      createLecture(data, lang === 'en' ? 'jp' : 'en')(301.25).c,
    );
    for (const t of [359.99, 240, 260, 321, 300, 242, 350, 359.5, 301.25]) {
      const s = lectureState(at, t);
      assert.deepEqual(s.c, applyTransition(s.a, s.plan, s.n));
      view((t - 240) / 120);
      assert.deepEqual(reference.c, immutable);
    }
    for (const t of [0, 1, 120, 239.999, 240, 359.999, 360, 480, 599.999, 600]) {
      const a = lectureState(at, t);
      const b = lectureState(createLecture(data, lang), t);
      assert.deepEqual(a, b);
      if (a.band) {
        assert.equal(a.band.capacity, 6);
        assert.equal(a.n, a.band.start);
      }
    }
  }
});

test('XOR and INSERT are highlighted after execution, DELETE before removal', () => {
  for (const lang of ['jp', 'en']) {
    const lengths = lang === 'jp' ? [8, 4] : [4, 8];
    const pair = lengths.map((length, i) => ({ [lang]: transform(new Uint8Array(length).fill(65 + i), i + 1) }));
    const at = createLecture(pair, lang);
    const { ops } = at(240).plan;
    for (const type of ['XOR', lang === 'jp' ? 'DELETE' : 'INSERT']) {
      const k = ops.findIndex((op) => op.type === type);
      assert.ok(k >= 0);
      const op = ops[k];
      const before = lectureState(at, 240 + (120 * (k + 0.5)) / ops.length);
      const after = lectureState(at, 240 + (120 * (k + 1.5)) / ops.length);
      if (type === 'DELETE') {
        assert.equal(before.highlights.get(op.i).type, 'DELETE');
        assert.equal(after.c.length, op.i);
        assert.ok(!after.highlights.has(op.i));
      } else if (type === 'INSERT') {
        assert.equal(before.c.length, op.i);
        assert.equal(after.c[op.i], op.value);
        assert.equal(after.highlights.get(op.i).type, 'INSERT');
      } else {
        assert.equal(before.c[op.i] ^ after.c[op.i], 1 << op.bit);
        assert.ok(after.highlights.get(op.i).bits & (1 << op.bit));
      }
    }
  }
});

test('bulk import round-trips dates, bilingual UTF-8, leap days and Dec 31', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lecture-batch-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'calendar');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'index.json'), '[]');
  const dates = ['2028-02-29', '2028-03-01', '2028-12-31', '2029-01-01'];
  for (const key of dates) {
    fs.writeFileSync(path.join(root, key + '.ja.md'), '# ' + key + '\n\n' + '考'.repeat(2000));
    fs.writeFileSync(path.join(root, key + '.en.md'), '# ' + key + '\n\n**Time**');
  }
  assert.equal(importBatch(root, dir), 4);
  assert.deepEqual(verifyCalendar(dir), dates);
  assert.equal(yearGaps(dates, '2028').length, 363);
  assert.equal(yearGaps(dates, '2029').length, 364);
  assert.equal(ordinal(parseDate('2028-12-31')), 366);
  assert.throws(() => parseDate('2027-02-29'));
  const { loadCalendar: load } = calendarLoader(async (name) =>
    JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')),
  );
  for (const key of [dates[0], dates[2]]) {
    const start = parseDate(key),
      pair = datePair(await load(start), start, 'jp');
    assert.ok(pair(0).g.text.endsWith('考'.repeat(2000)));
    const tomorrow = datePair(await load(start + DAY), start + DAY, 'jp');
    assert.equal(pair(600).g.text, tomorrow(0).g.text);
    assert.equal(tomorrow(500).readingOnly, true);
    assert.equal(tomorrow(500).n, 0);
  }
  const missing = parseDate('2028-09-01');
  assert.equal(datePair(await load(missing), missing, 'en'), null);
  fs.writeFileSync(path.join(root, '2028-06-01.ja.md'), '本文');
  assert.throws(() => importBatch(root, dir), /Missing en/);
  assert.deepEqual(verifyCalendar(dir), dates);
  fs.writeFileSync(path.join(root, '2028-06-01.en.md'), 'x'.repeat(32769));
  assert.throws(() => prepareBatch(root), /32768/);
  const file = path.join(dir, '2028-02', dates[0] + '.json');
  const item = JSON.parse(fs.readFileSync(file, 'utf8'));
  item.hashes.jp = 'invalid';
  fs.writeFileSync(file, JSON.stringify(item));
  assert.throws(() => verifyCalendar(dir), /Checksum/);
});

test('an entire calendar year can be added and checked in one batch', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lecture-year-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'calendar');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'index.json'), '[]');
  for (const key of yearGaps([], '2027')) {
    fs.writeFileSync(path.join(root, key + '.ja.md'), '# 試験 ' + key);
    fs.writeFileSync(path.join(root, key + '.en.md'), '# Test ' + key);
  }
  assert.equal(importBatch(root, dir), 365);
  assert.deepEqual(yearGaps(verifyCalendar(dir), '2027'), []);
});

test('monthly manuscripts stay local and misplaced dates are rejected before import', (t) => {
  const { canCopyPublicationPath } = require('./publish-paths');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lecture-month-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const work = path.join(root, 'works', '2612-5');
  const source = path.join(work, 'manuscripts', '2027-01');
  const dir = path.join(work, 'calendar');
  fs.mkdirSync(source, { recursive: true });
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'index.json'), '[]');
  for (const lang of ['ja', 'en']) {
    const file = path.join(source, '2027-02-01.' + lang + '.md');
    fs.writeFileSync(file, 'Test');
    assert.equal(canCopyPublicationPath(file, root), false);
  }
  assert.equal(canCopyPublicationPath(dir, root), true);
  assert.throws(() => importBatch(source, dir), /Wrong month/);
  assert.deepEqual(verifyCalendar(dir), []);
});

test('import excludes only the leading lecture title and matching date from cipher input', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lecture-header-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const key = '2027-01-03';
  const header = 'TODAY’S PHILOSOPHY LECTURE  \n2027.01.03\n\n';
  const body = '# 題名\n\n本文\n\n' + header;
  const en = '# Title\r\n\r\nText\r\n';
  const jaFile = path.join(root, key + '.ja.md');
  fs.writeFileSync(jaFile, header + body);
  fs.writeFileSync(path.join(root, key + '.en.md'), header.replaceAll('\n', '\r\n\r\n') + en);
  const entry = prepareBatch(root).get(key);
  for (const [lang, expected] of [['jp', body], ['en', en]]) {
    const plain = transform(Buffer.from(entry[lang], 'base64'), entry.day);
    assert.deepEqual(Buffer.from(plain), Buffer.from(expected));
  }
  assert.equal(fs.readFileSync(jaFile, 'utf8'), header + body);
  fs.writeFileSync(jaFile, header);
  assert.throws(() => prepareBatch(root), /UTF-8 bytes/);
});

test('lecture titles use h2 and section headings use h3', () => {
  for (const marker of ['#', '##', '###']) {
    const tokens = Array.from(marker + ' 見出し', (value) => ({ kind: 'text', value }));
    assert.deepEqual(rowFormat(tokens), {
      tag: marker === '#' ? 'h2' : 'h3',
      skip: marker.length + 1,
    });
  }
});
