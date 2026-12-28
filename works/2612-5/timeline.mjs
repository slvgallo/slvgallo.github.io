const encoder = new TextEncoder(),
  decoder = new TextDecoder('utf-8', { fatal: true });
function permutation(seed) {
  let a = Array.from({ length: 256 }, (_, i) => i),
    x = seed >>> 0;
  for (let i = 255; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    let j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const rotors = [0x19770301, 0x31415926, 0x27182818].map(permutation);
const inverse = rotors.map((a) => {
  let b = [];
  a.forEach((v, i) => (b[v] = i));
  return b;
});
function settings(day, i) {
  let n = 32769 * (day - 1) + i;
  return [n & 255, (1 + (n >> 8)) & 255, (2027 + (n >> 16)) & 255];
}
function route(v, day, i) {
  let p = settings(day, i),
    a = [v];
  for (let k = 0; k < 3; k++) {
    v = (rotors[k][(v + p[k]) & 255] - p[k] + 256) & 255;
    a.push(v);
  }
  v ^= 255;
  a.push(v);
  for (let k = 2; k >= 0; k--) {
    v = (inverse[k][(v + p[k]) & 255] - p[k] + 256) & 255;
    a.push(v);
  }
  return a;
}
function transform(bytes, day) {
  return Uint8Array.from(bytes, (v, i) => route(v, day, i)[7]);
}
function transitionPlan(a, b) {
  const flips = [],
    size = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let d = a[i] ^ b[i];
    for (let bit = 7; bit >= 0; bit--) if (d & (1 << bit)) flips.push({ type: 'XOR', i, bit });
  }
  if (b.length > a.length)
    for (let i = a.length; i < b.length; i++) size.push({ type: 'INSERT', i, value: b[i] });
  else for (let i = a.length - 1; i >= b.length; i--) size.push({ type: 'DELETE', i });
  // Interleave the two operation streams uniformly; never create gaps in the byte array.
  let f = 0,
    s = 0,
    ops = [];
  while (f < flips.length || s < size.length) {
    if (s >= size.length || (f < flips.length && (f + 1) / flips.length <= (s + 1) / size.length))
      ops.push(flips[f++]);
    else ops.push(size[s++]);
  }
  return {
    ops,
    added: Math.max(0, b.length - a.length),
    removed: Math.max(0, a.length - b.length),
  };
}
// Playback and language previews each own a cursor. Only copy the visible
// bytes so subsequent seeks cannot mutate earlier snapshots.
function transitionCursor(a, b, plan) {
  const cursor = new Uint8Array(Math.max(a.length, b.length));
  let position = 0;
  let length = a.length;
  cursor.set(a);
  return function bytesAt(n) {
    if (n < position) {
      cursor.set(a);
      position = 0;
      length = a.length;
    }
    while (position < n) {
      const op = plan.ops[position++];
      if (op.type === 'XOR') cursor[op.i] ^= 1 << op.bit;
      else if (op.type === 'INSERT') cursor[length++] = op.value;
      else length--;
    }
    return cursor.slice(0, length);
  };
}

const hex = (v) => v.toString(16).padStart(2, '0').toUpperCase();

function prepareLecture(record, lang, day) {
  const c = Uint8Array.from(record[lang]);
  const p = transform(c, day);
  const text = decoder.decode(p);
  const groups = [];
  let start = 0;
  for (const s of text) {
    const end = start + encoder.encode(s).length;
    groups.push({ s, start, end });
    start = end;
  }
  return { day, c, p, g: { text, groups }, total: c.length };
}

function rotorState(lecture, kind, pct) {
  return { ...lecture, kind, pct, n: Math.floor(pct * lecture.total) };
}

function createLecture([today, next], lang, [day, nextDay] = [1, 2]) {
  const current = prepareLecture(today, lang, day);
  if (!next) {
    const reading = { ...rotorState(current, 'ENCODE', 0), readingOnly: true };
    return () => reading;
  }
  const target = prepareLecture(next, lang, nextDay);
  const a = current.c;
  const b = target.c;
  const plan = transitionPlan(a, b);
  const bytesAt = transitionCursor(a, b, plan);
  const total = plan.ops.length;
  return function snapshot(time) {
    if (time < 240) return rotorState(current, 'ENCODE', time / 240);
    if (time >= 360) return rotorState(target, 'DECODE', (time - 360) / 240);
    const n = Math.floor(((time - 240) / 120) * total);
    return { kind: 'TRANSFORM', n, c: bytesAt(n), a, b, total, plan };
  };
}
// Structure arises only from visible plaintext tokens, never from hidden plaintext or ciphertext.
function documentTokens(s, band = null) {
  if (s.kind === 'TRANSFORM') return Array.from(s.c, (v) => ({ kind: 'hex', value: hex(v) + ' ' }));
  const enc = s.kind === 'ENCODE',
    isPlain = (i) => (enc ? i >= s.n : i < s.n),
    actual = (i) => (isPlain(i) ? s.p[i] : s.c[i]);
  const tokens = [];
  if (band) {
    // Input leaves the text at entry. Output appears only at the left exit.
    const signal = { kind: 'signal', value: '' };
    if (enc) tokens.push(signal);
    for (const g of s.g.groups) {
      if (enc ? g.start >= band.end : g.end <= band.start) {
        tokens.push({ kind: 'text', value: g.s });
      } else if (!enc && g.start < band.start && band.start < g.end) {
        for (let i = g.start; i < band.start; i++)
          tokens.push({ kind: 'hex', value: hex(s.p[i]) + ' ' });
      }
    }
    if (!enc) tokens.push(signal);
    return tokens;
  }
  for (const g of s.g.groups) {
    let all = true;
    for (let i = g.start; i < g.end; i++)
      if (!isPlain(i)) {
        all = false;
        break;
      }
    if (all) tokens.push({ kind: 'text', value: g.s });
    else
      for (let i = g.start; i < g.end; i++)
        tokens.push({ kind: 'hex', value: hex(actual(i)) + ' ' });
  }
  return tokens;
}
function matches(tokens, i, marker) {
  return Array.from(marker).every(
    (ch, j) => tokens[i + j]?.kind === 'text' && tokens[i + j].value === ch,
  );
}
function splitRows(tokens) {
  let rows = [[]];
  for (const t of tokens) {
    if (t.kind === 'text' && t.value === '\n') rows.push([]);
    else rows.at(-1).push(t);
  }
  return rows;
}
function rowFormat(tokens) {
  for (let n = 3; n >= 1; n--)
    if (matches(tokens, 0, '#'.repeat(n) + ' ')) return { tag: n === 1 ? 'h2' : 'h3', skip: n + 1 };
  if (matches(tokens, 0, '- ')) return { tag: 'li', skip: 2 };
  if (matches(tokens, 0, '> ')) return { tag: 'blockquote', skip: 2 };
  return { tag: 'p', skip: 0 };
}
function utcState(ms) {
  const day = Math.floor(ms / 86400000);
  return {
    start: day * 86400000,
    active: ms - day * 86400000 >= 85800000,
    time: Math.max(0, ms - day * 86400000 - 85800000) / 1000,
  };
}

export {
  settings,
  route,
  transform,
  hex,
  createLecture,
  documentTokens,
  matches,
  splitRows,
  rowFormat,
  utcState,
};

const SIGNAL_CAPACITY = 6;

// One step admits a byte on the right and retires the leftmost byte.
// Include the drain in the phase duration so the last exit is exactly at 100%.
export function signalWindow(s, capacity = SIGNAL_CAPACITY) {
  if (s.kind === 'TRANSFORM' || s.pct === 0 || s.pct >= 1) return null;
  const step = Math.floor(s.pct * (s.total + capacity));
  if (!step) return null;
  const start = Math.max(0, step - capacity);
  const end = Math.min(step, s.total);
  const offset = Math.max(0, capacity - step);
  const groups = s.g.groups.filter((g) => g.start < end && g.end > start);
  const encode = s.kind === 'ENCODE';
  const input = encode ? s.p : s.c;
  const paths = Array.from({ length: end - start }, (_, k) =>
    route(input[start + k], s.day, start + k),
  );
  return { start, end, offset, groups, paths, encode, capacity };
}

// All devices admit and retire the same bytes at the same UTC instant.
export function lectureState(snapshot, time) {
  const s = snapshot(time);
  if (s.kind === 'TRANSFORM') return { ...s, highlights: operationHighlights(s) };
  const band = signalWindow(s);
  if (!band) return s;
  return { ...s, band, n: band.start };
}

// Mark actual recent changes and the tail immediately BEFORE deletion.
// A short time window keeps individual operations visible on long texts.
export function operationHighlights(s) {
  const marks = new Map();
  const span = Math.max(1, Math.ceil((s.total * 0.12) / 120));
  for (let k = Math.max(0, s.n - span); k < Math.min(s.total, s.n + span); k++) {
    const op = s.plan.ops[k];
    if ((op.type === 'DELETE') !== k >= s.n || op.i >= s.c.length) continue;
    const bits = op.type === 'XOR' ? (marks.get(op.i)?.bits || 0) | (1 << op.bit) : 255;
    marks.set(op.i, { type: op.type, bits });
  }
  return marks;
}

export function wiringPaths(day, index) {
  return Array.from({ length: 256 }, (_, v) => route(v, day, index));
}

export function displayTransition(a, b) {
  const plan = transitionPlan(a, b);
  const bytesAt = transitionCursor(a, b, plan);
  return (progress) => bytesAt(Math.floor(progress * plan.ops.length));
}
