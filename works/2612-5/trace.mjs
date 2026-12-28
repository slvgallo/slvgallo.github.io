import { hex, wiringPaths, displayTransition } from './timeline.mjs';
function span(className, text = '') {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

const symbols = { ' ': '␣', '\n': '↵', '\t': '⇥', '\r': '␍' };
const ns = 'http://www.w3.org/2000/svg';

// Canvas and SVG share input-first coordinates. CSS flips both layers together.
const height = 126;
const margin = 14;
const interval = (height - 2 * margin) / 7;
const contact = (value, stage) => [9 + (82 * value) / 255, margin + stage * interval];

// Cache only the nearby rotor positions. Wiring depends on the day and
// absolute byte index, not the language or the direction of playback.
const wiring = new Map();
function wiringLayer(day, index) {
  const key = day + '/' + index;
  let bitmap = wiring.get(key);
  if (!bitmap) {
    bitmap = document.createElement('canvas');
    bitmap.width = 100;
    bitmap.height = height * 2;
    const ctx = bitmap.getContext('2d');
    ctx.scale(1, 2);
    ctx.strokeStyle = 'rgba(54,57,61,0.035)';
    ctx.lineWidth = 0.55;
    for (const path of wiringPaths(day, index)) {
      ctx.beginPath();
      path.forEach((value, stage) => {
        ctx.lineTo(...contact(value, stage));
      });
      ctx.stroke();
    }
    if (wiring.size >= 32) wiring.delete(wiring.keys().next().value);
    wiring.set(key, bitmap);
  }
  const layer = bitmap.cloneNode();
  layer.setAttribute('aria-hidden', 'true');
  layer.getContext('2d').drawImage(bitmap, 0, 0);
  return layer;
}

export function signalBand(s, range, previous) {
  const { start, end, offset, groups, paths, encode } = range;
  const band = span('signal-band' + (encode ? ' encoding' : ' decoding'));
  band.dataset.day = s.day;
  band.sourceBytes = s.p;
  band.style.setProperty('--columns', range.capacity);
  band.style.setProperty('--network-height', height + 'px');
  band.style.setProperty('--contact-margin', margin + 'px');
  band.style.setProperty('--stage-height', interval + 'px');
  band.setAttribute('role', 'group');
  band.setAttribute('aria-label', s.kind + ' · ' + start + '–' + (end - 1));
  const labels = span('signal-labels');
  for (const name of ['R1⁻¹', 'R2⁻¹', 'R3⁻¹', 'REF', 'R3', 'R2', 'R1', 'IN ↑'])
    labels.append(span('', name));
  labels.prepend(span('', 'OUT ↑'));
  band.append(labels);
  const reuse = new Map();
  if (
    previous?.sourceBytes === s.p &&
    previous.dataset.day === String(s.day) &&
    previous.className === band.className
  ) {
    for (const column of previous.querySelectorAll('.signal-byte'))
      reuse.set(Number(column.dataset.byte), column);
  }
  for (const g of groups) {
    const left = Math.max(start, g.start);
    const right = Math.min(end, g.end);
    // Preview a decoded character when its last byte enters the band.
    // The text still receives it only when that byte exits on the left.
    const ready = encode || g.end <= end;
    const group = span('signal-character', ready ? (symbols[g.s] ?? g.s) : '');
    group.style.gridColumn = left - start + offset + 2 + ' / span ' + (right - left);
    group.style.gridRow = encode ? 3 : 1;
    group.classList.add(encode ? 'source' : 'result');
    band.append(group);
  }
  for (let i = start; i < end; i++) {
    const old = reuse.get(i);
    if (old) {
      old.style.gridColumn = i - start + offset + 2;
      old.classList.toggle('active', i === end - 1);
      band.append(old);
      continue;
    }
    const column = span('signal-byte');
    column.style.gridColumn = i - start + offset + 2;
    column.dataset.byte = i;
    const input = hex(encode ? s.p[i] : s.c[i]);
    column.append(span('signal-input', input));
    const values = paths[i - start];
    if (values) {
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', `0 0 100 ${height}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      const points = values.map(contact);
      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute('points', [[50, 0], ...points, [50, height]].join(' '));
      svg.append(line);
      for (const [x, y] of points) {
        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', y);
        dot.setAttribute('r', '1');
        svg.append(dot);
      }
      const network = span('signal-network');
      network.append(wiringLayer(s.day, i), svg);
      column.append(network, span('signal-output', hex(values[7])));
      if (i === end - 1) column.classList.add('active');
    }
    band.append(column);
  }
  return band;
}

// Rows are keyed by absolute byte offset: DECODE removes a prefix without
// shifting or repainting every subsequent byte.
const grids = new WeakMap();
export function bitSurface(doc, s, width, bytes, first = 0) {
  const count = Math.max(2, Math.floor(width / (width < 500 ? 20 : 25)));
  let grid = grids.get(doc);
  if (!grid || grid.count !== count) {
    doc.replaceChildren();
    doc.classList.add('bit-surface');
    doc.style.setProperty('--intervals', count - 1);
    grid = { count, rows: new Map() };
    grids.set(doc, grid);
  }
  const low = Math.floor(first / count),
    high = bytes.length ? Math.ceil((first + bytes.length) / count) : low;
  for (const [r, row] of grid.rows) {
    if (r < low || r >= high) {
      row.remove();
      grid.rows.delete(r);
    }
  }
  const marks = s.highlights || new Map();
  const dirty = new Set([low, high - 1, grid.low, grid.high - 1, ...(grid.marked || [])]);
  grid.marked = new Set([...marks.keys()].map((i) => Math.floor(i / count)));
  for (const r of grid.marked) dirty.add(r);
  // On a seek, replay just the affected row indices, in either direction.
  // A language change or a fresh plan invalidates the entire comparison.
  const samePlan = s.plan && grid.plan === s.plan;
  if (samePlan) {
    for (let k = Math.min(grid.position, s.n); k < Math.max(grid.position, s.n); k++)
      dirty.add(Math.floor(s.plan.ops[k].i / count));
  }
  const changed = !samePlan && grid.source !== bytes.buffer;
  grid.plan = s.plan;
  grid.position = s.n;
  grid.source = bytes.buffer;
  grid.low = low;
  grid.high = high;
  let next = null;
  for (let r = high - 1; r >= low; r--) {
    let row = grid.rows.get(r);
    if (!row) {
      row = span('bit-row');
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      row.append(canvas, span('bit-hex'));
      doc.insertBefore(row, next);
      grid.rows.set(r, row);
    }
    next = row;
    if (!changed && row.bytes && !dirty.has(r)) continue;
    const start = Math.max(first, r * count);
    const slice = bytes.subarray(start - first, (r + 1) * count - first);
    const marker = grid.marked.has(r)
      ? Array.from(slice, (_, j) => {
          const mark = marks.get(start + j);
          return mark ? mark.type + mark.bits : '';
        }).join('/')
      : '';
    if (
      row.marker === marker &&
      row.start === start &&
      row.bytes?.length === slice.length &&
      slice.every((v, j) => row.bytes[j] === v)
    )
      continue;
    row.marker = marker;
    row.start = start;
    row.bytes = slice.slice();
    row.classList.toggle('marked', Boolean(marker));
    row.style.setProperty('--skip', start - r * count);
    const hexText = row.lastChild;
    if (!marker) hexText.textContent = Array.from(slice, hex).join(' ');
    else {
      hexText.replaceChildren();
      slice.forEach((v, j) => {
        if (j) hexText.append(' ');
        const mark = marks.get(start + j);
        if (!mark) hexText.append(hex(v));
        else {
          const highlighted = span('change ' + mark.type, hex(v));
          highlighted.title = mark.type + ' · ' + (start + j);
          hexText.append(highlighted);
        }
      });
    }
    const canvas = row.firstChild;
    if (canvas.width !== slice.length * 42 || canvas.height !== 24) {
      canvas.width = slice.length * 42;
      canvas.height = 24;
      canvas.style.setProperty('--bytes', slice.length);
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, 24);
    slice.forEach((v, j) => {
      const mark = marks.get(start + j);
      for (let b = 0; b < 8; b++) {
        const x = j * 42 + 7 + ((7 - b) % 4) * 7,
          y = b >= 4 ? 1 : 13;
        const on = v & (1 << b),
          focused = mark?.bits & (1 << b);
        ctx.fillStyle = focused ? (on ? '#145bdb' : '#bed5ff') : on ? '#36393d' : '#dedede';
        ctx.fillRect(x, y, 6, 10);
        if (focused && !on) {
          ctx.strokeStyle = '#145bdb';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, 4, 8);
        }
      }
    });
  }
}

export function visibleBytes(s) {
  const first = s.kind === 'DECODE' ? (s.band?.end ?? s.n) : 0;
  return { first, bytes: s.c.subarray(first, s.kind === 'ENCODE' ? s.n : s.c.length) };
}

// Render a separate, disposable transition. Never write intermediate values
// back to the live snapshot or use them to reconstruct Markdown.
export function languageFrames(doc, from, to, width) {
  const a = visibleBytes(from).bytes,
    b = visibleBytes(to).bytes;
  const bits = displayTransition(a, b);
  const grid = doc.querySelector('.bit-surface');
  const band = doc.querySelector('.signal-band');
  if (band) band.sourceBytes = null;
  const target = to.band ? signalBand(to, to.band) : null;
  const columns = band ? [...band.querySelectorAll('.signal-byte')] : [];
  const targets = target ? [...target.querySelectorAll('.signal-byte')] : [];
  let swapped = 0;
  return (progress) => {
    if (a.length || b.length) bitSurface(grid, {}, width, bits(progress));
    // Swap complete source paths for complete target paths from right to left.
    if (!band || !target) return;
    const n = Math.floor(progress * columns.length);
    while (swapped < n) {
      const old = columns.at(-1 - swapped),
        fresh = targets.at(-1 - swapped);
      if (fresh) old.replaceWith(fresh);
      else old.remove();
      swapped++;
    }
    if (n)
      band
        .querySelectorAll('.signal-character')
        .forEach((node) => (node.style.visibility = 'hidden'));
  };
}
