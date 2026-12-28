import * as trace from './trace.mjs';
import { DAY, dateKey, datePair, parseDate, calendarLoader } from './calendar.mjs';
import {
  TRANSITION_DURATION,
  TRANSITION_FPS,
  splitGraphemes,
  createGlyphSlots,
  renderGlyphSlot,
} from '../../js/language-transition.js';

import {
  lectureState,
  documentTokens,
  matches,
  splitRows,
  rowFormat,
  utcState,
} from './timeline.mjs';
import setupPreview from './environment.js';

const params = new URLSearchParams(location.search);
// The opening text is the input to the first midnight transition.
const conceptDay = Date.UTC(2026, 11, 31);

async function fetchCalendarFile(file) {
  const response = await fetch(new URL('./calendar/' + file, import.meta.url));
  if (!response.ok) throw Error('Lecture calendar: ' + response.status);
  return response.json();
}
const { loadCalendar, registeredDates } = calendarLoader(fetchCalendarFile);
let calendar = {},
  calendarError = false,
  loadId = 0;
async function loadDates(start) {
  const id = ++loadId;
  try {
    const entries = await loadCalendar(Math.max(start, conceptDay));
    if (id !== loadId) return;
    if (start < conceptDay) {
      // Earlier dates show the same text without starting a daily transition.
      delete entries[dateKey(conceptDay + DAY)];
    }
    calendar = entries;
    calendarError = false;
  } catch (error) {
    if (id !== loadId) return;
    calendarError = true;
    console.error(error);
  }
  memo = {};
  lastDraw = '';
  if (live) syncClock();
  else render();
}
const description = document.getElementById('project-desc');
const integrated = !document.getElementById('document');
if (integrated) {
  description.innerHTML =
    '<div class="lecture-reading"><article id="document" class="lecture-doc"></article></div>';
}
const $ = (id) => document.getElementById(id);
const article = $('document');
const meta = document.createElement('div');
meta.className = 'trace-meta';
meta.innerHTML = '<time class="trace-date"></time><span class="trace-phase"></span>';
const [traceDate, phase] = meta.children;
article.parentElement.before(meta);
const sheet = document.createElement('link');
sheet.rel = 'stylesheet';
sheet.href = new URL('./trace.css', import.meta.url);
document.head.append(sheet);
let traceWidth = article.clientWidth;
let lang = 'en',
  time = 0,
  memo = {};
let live = true;
let dayStart = utcState(Date.now()).start;
let clockTimer;

function setLive(enabled, fallback) {
  cancelAnimation();
  clearTimeout(clockTimer);
  live = enabled;
  if (live) return syncClock();
  if (!calendar[dateKey(dayStart)] || !calendar[dateKey(dayStart + DAY)]) {
    dayStart = fallback;
    time = 0;
    memo = {};
    return loadDates(dayStart);
  }
  render();
}

function seek(seconds) {
  time = seconds;
  render();
}

function snapshot(language = lang) {
  const key = dayStart + language;
  memo[key] ??= datePair(calendar, Math.max(dayStart, conceptDay), language);
  return memo[key] ? lectureState(memo[key], time) : null;
}
function appendInline(el, tokens, depth = 0) {
  const marks = [
    ['**', 'strong'],
    ['*', 'em'],
    ['`', 'code'],
  ];
  for (let i = 0; i < tokens.length;) {
    if (tokens[i].kind === 'signal') {
      el.append(tokens[i++].element);
      continue;
    }
    if (tokens[i].kind === 'hex') {
      const span = document.createElement('span');
      span.className = 'hex';
      let value = '';
      while (i < tokens.length && tokens[i].kind === 'hex') value += tokens[i++].value;
      span.textContent = value;
      el.append(span);
      continue;
    }
    let matched = false;
    if (depth < 4)
      for (const [marker, tag] of marks) {
        if (!matches(tokens, i, marker)) continue;
        let end = -1;
        for (let j = i + marker.length; j < tokens.length; j++) {
          if (tokens[j].kind !== 'text') break;
          if (matches(tokens, j, marker)) {
            end = j;
            break;
          }
        }
        if (end <= i + marker.length) continue;
        const node = document.createElement(tag);
        if (tag === 'code')
          node.textContent = tokens
            .slice(i + marker.length, end)
            .map((t) => t.value)
            .join('');
        else appendInline(node, tokens.slice(i + marker.length, end), depth + 1);
        el.append(node);
        i = end + marker.length;
        matched = true;
        break;
      }
    if (!matched) {
      let txt = tokens[i++].value;
      while (
        i < tokens.length &&
        tokens[i].kind === 'text' &&
        !['*', '`'].includes(tokens[i].value)
      )
        txt += tokens[i++].value;
      el.append(txt);
    }
  }
}
function showText(s, doc = article, language = lang) {
  doc.lang = language === 'jp' ? 'ja' : 'en';
  doc.className = 'lecture-doc ' + language;
  const range = s.band;
  {
    const encoding = s.kind === 'ENCODE';
    const { bytes, first } = trace.visibleBytes(s);
    let grid = doc.querySelector('.bit-surface');
    let text = doc.querySelector('.trace-text');
    if (!grid) {
      grid = document.createElement('div');
      text = document.createElement('div');
      text.className = 'trace-text';
      doc.replaceChildren(grid, text);
    }
    if (encoding && doc.firstChild !== grid) doc.prepend(grid);
    if (s.kind === 'DECODE' && doc.lastChild !== grid) doc.append(grid);
    trace.bitSurface(grid, s, traceWidth, bytes, first);
    if (s.kind === 'TRANSFORM' || (s.kind === 'DECODE' && !range && !s.n)) {
      if (text.firstChild) text.replaceChildren();
      return;
    }
    doc = text;
  }
  const fragment = document.createDocumentFragment();
  const tokens = documentTokens(s, range);
  if (range)
    tokens.find((t) => t.kind === 'signal').element = trace.signalBand(
      s,
      range,
      doc.querySelector('.signal-band'),
    );
  const rows = splitRows(tokens);
  let list = null;
  for (const row of rows) {
    if (!row.length) {
      list = null;
      continue;
    }
    const { tag, skip } = rowFormat(row);
    if (tag === 'li') {
      if (!list) {
        list = document.createElement('ul');
        fragment.append(list);
      }
      const li = document.createElement('li');
      appendInline(li, row.slice(skip));
      list.append(li);
      continue;
    }
    list = null;
    const node = document.createElement(tag);
    appendInline(node, row.slice(skip));
    fragment.append(node);
  }
  if (range) {
    // Keep unchanged paragraphs mounted as the boundary moves through the text.
    let before = doc.firstChild,
      after = null;
    while (before && before.isEqualNode(fragment.firstChild)) {
      before = before.nextSibling;
      fragment.firstChild.remove();
    }
    let tail = doc.lastChild;
    while (tail && fragment.lastChild && tail.isEqualNode(fragment.lastChild) && before) {
      after = tail;
      tail = tail.previousSibling;
      fragment.lastChild.remove();
      if (after === before) break;
    }
    while (before !== after) {
      const next = before.nextSibling;
      before.remove();
      before = next;
    }
    doc.insertBefore(fragment, after);
  } else doc.replaceChildren(fragment);
}
const phaseLabels = { ENCODE: 'ENCODING', TRANSFORM: 'TRANSFORMING', DECODE: 'DECODING' };
let lastDraw = '';
function render() {
  if (!calendarError && !Object.hasOwn(calendar, dateKey(Math.max(dayStart, conceptDay)))) return;
  const s = snapshot();
  const canPlay = !!s && !s.readingOnly;
  const date = dateKey(dayStart + (canPlay && s.kind === 'DECODE' ? DAY : 0));
  if (traceDate.dateTime !== date) {
    traceDate.dateTime = date;
    traceDate.textContent = date.replaceAll('-', '.') + ' UTC';
  }
  const active = canPlay && (time > 0 || (live && Date.now() >= dayStart + 85800000)) && time < 600;
  const showMeta = dayStart > conceptDay || active || (canPlay && time === 600);
  if (showMeta && !meta.isConnected) article.parentElement.before(meta);
  if (!showMeta && meta.isConnected) meta.remove();
  preview?.update({ time, canPlay, dayStart, active, lang });
  const key = [lang, dayStart, s?.kind, s?.n, s?.band?.end, active].join('/');
  if (key === lastDraw) return;
  lastDraw = key;
  phase.textContent = active ? phaseLabels[s.kind] : '';
  if (!s) {
    article.lang = lang === 'jp' ? 'ja' : 'en';
    if (calendarError) {
      article.textContent = lang === 'jp' ? '読み込めませんでした。' : 'Could not load lecture.';
      return;
    }
    article.textContent =
      lang === 'jp' ? 'この日の論考は未登録です。' : 'No lecture scheduled for this date.';
    return;
  }
  showText(s);
  if (active) preview?.follow();
}
function syncClock() {
  if (!live) return;
  clearTimeout(clockTimer);
  const ms = Date.now(),
    state = utcState(ms);
  if (state.start !== dayStart) {
    cancelAnimation();
    memo = {};
    dayStart = state.start;
    // Yesterday's prefetched second record is already available at midnight.
    loadDates(dayStart);
  }
  time = state.time;
  if (!switching) render();
  const next = 1000 - (ms % 1000);
  const changing = state.active && calendar[dateKey(dayStart)] && calendar[dateKey(dayStart + DAY)];
  const delay = changing
    ? Math.min(32, next)
    : preview
      ? next
      : dayStart + (state.active ? DAY : 85800000) - ms;
  if (!document.hidden) clockTimer = setTimeout(syncClock, delay);
}
window.addEventListener('pageshow', () => {
  // History navigation can restore form fields independently of the document.
  if (live) syncClock();
  else
    requestAnimationFrame(() => {
      if (!live && !switching) render();
    });
});
document.addEventListener('visibilitychange', syncClock);

let switching = null;
function cancelAnimation() {
  if (!switching) return;
  const { container, frame, target } = switching;
  // Standalone controls can interrupt a pending language change.
  if (frame) setLanguage(target);
  cancelAnimationFrame(frame);
  switching = null;
  container.style.height = '';
  container.classList.remove('busy');
  lastDraw = '';
  preview?.resetClock();
}
function setLanguage(l) {
  lang = l;
  if (integrated) return;
  document.documentElement.lang = l === 'jp' ? 'ja' : 'en';
  for (const name of ['en', 'jp']) {
    $(name).classList.toggle('active', name === l);
    $(name).setAttribute('aria-pressed', String(name === l));
  }
}
function commit(l) {
  cancelAnimation();
  setLanguage(l);
  lastDraw = '';
  if (live) syncClock();
  else render();
}
function records(root) {
  const nodes = [],
    walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    let node = walker.currentNode;
    if (node.nodeValue.trim() && !node.parentElement.closest('.hex, .signal-band, .bit-surface'))
      nodes.push(node);
  }
  return nodes;
}
// The reading view and the site description share one animation clock.
function prepareAnimation(l) {
  const to = snapshot(l);
  if (!to) return null;
  const src = article,
    dst = document.createElement('article');
  const from = snapshot();
  showText(to, dst, l);
  const updateTrace = trace.languageFrames(src, from, to, traceWidth);
  const a = records(src),
    b = records(dst);
  if (!b.length) a.length = 0;
  const pairs = a.map((node, i) => ({
    node,
    slots: createGlyphSlots(
      splitGraphemes(node.nodeValue),
      splitGraphemes(b[Math.min(b.length - 1, Math.floor((i * b.length) / a.length))].nodeValue),
      i,
    ),
  }));
  const container = src.parentElement;
  container.style.height = container.getBoundingClientRect().height + 'px';
  container.classList.add('busy');
  const animation = { container, frame: 0, target: l };
  switching = animation;
  return (progress) => {
    if (switching !== animation) return;
    if (progress >= 1) {
      commit(l);
      return;
    }
    updateTrace(progress);
    for (const { node, slots } of pairs)
      node.nodeValue = slots.map((slot) => renderGlyphSlot(slot, progress)).join('');
  };
}
function changeLanguage(l) {
  if (switching?.target === l) return;
  if (switching) commit(lang);
  if (l === lang) return;
  const animate = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const update = animate && prepareAnimation(l);
  if (!update) return commit(l);
  const start = performance.now();
  let prev = -Infinity;
  function frame(now) {
    const p = Math.min(1, Math.max(0, now - start) / TRANSITION_DURATION);
    if (now - prev >= 1000 / TRANSITION_FPS || p >= 1) {
      prev = now;
      update(p);
    }
    if (p < 1) switching.frame = requestAnimationFrame(frame);
  }
  switching.frame = requestAnimationFrame(frame);
}
new ResizeObserver(([entry]) => {
  const width = Math.floor(entry.contentRect.width);
  if (!width || width === traceWidth) return;
  traceWidth = width;
  lastDraw = '';
  if (!switching) render();
}).observe(article);
function fromSite(value) {
  return value === 'ja' || value === 'jp' ? 'jp' : 'en';
}
if (integrated) {
  lang = fromSite(document.documentElement.lang);
  document.addEventListener('site:beforelanguagechange', ({ detail }) => {
    detail.createAnimation = () => prepareAnimation(fromSite(detail.language));
  });
  const follow = () => {
    const target = fromSite(document.documentElement.lang);
    if (switching || target !== lang) commit(target);
  };
  document.addEventListener('site:languagechange', follow);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) follow();
  });
} else {
  let saved;
  try {
    saved = localStorage.getItem('preferredLanguage');
  } catch {}
  lang = fromSite(params.get('lang') || saved);
  for (const l of ['en', 'jp']) $(l).onclick = () => changeLanguage(l);
}
const preview = setupPreview?.({
  article,
  registeredDates,
  parseDate,
  dateKey,
  setLive,
  seek,
  isSwitching: () => !!switching,
});
if (preview && !preview.live) {
  live = false;
  dayStart = preview.manualStart;
}
setLanguage(lang);
await loadDates(dayStart);
