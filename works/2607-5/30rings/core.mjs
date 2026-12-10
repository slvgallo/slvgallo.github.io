import { PALETTE, PITCH_SETS } from './pitches.mjs';
export { PITCH_SETS };
export const START_MS = Date.parse('2026-12-31T15:00:00Z');
export const BPM = 120;
export const BEAT_SECONDS = 0.5;
export const BEATS = Object.freeze(Array.from({ length: 30 }, (_, i) => i + 2));
const gcd = (a, b) => b ? gcd(b, a % b) : a;
export const COMMON_CYCLE = BEATS.reduce((a, b) => a / gcd(a, BigInt(b)) * BigInt(b), 1n);
export const CYCLE_SECONDS = Number(COMMON_CYCLE) * BEAT_SECONDS;
export const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
export const DIVISIONS = { sixteenth: .25, eighth: .5, dottedEighth: .75, quarter: 1, quarterTriplet: 2/3, half: 2 };
export const LIVE_SOUND = Object.freeze({
  root: 9, pitchSet: 'majorPentatonic', cutoff: 4000, resonance: .6,
  decay: .16, reverb: .2, delay: 0, feedback: .25, division: 'eighth', spread: 0,
  rings: Object.freeze(BEATS.map((_, i) => Object.freeze({ hits: 1, wave: WAVES[i % 4], midi: -1, level: 1 })))
});
export const SOUND_LIMITS = { root:[0,11,1],cutoff:[200,12000],resonance:[.5,8],decay:[.03,1.5],reverb:[0,1],delay:[0,1],feedback:[0,.8],spread:[0,1] };
export const clone = value => JSON.parse(JSON.stringify(value));
export function elapsedSeconds(nowMs = Date.now()) { return (nowMs - START_MS) / 1000; }
export function phaseAt(seconds, beats) { return ((Math.max(0, seconds) % (beats * .5)) / (beats * .5)); }
export function ringFrequency(index, sound) {
  const spec = sound.rings[index];
  if (spec.midi >= 0) return 440 * 2 ** ((spec.midi - 69) / 12);
  const degrees = PITCH_SETS[sound.pitchSet].degrees;
  return 130.81 * 2 ** ((sound.root + degrees[index % degrees.length] + 12 * Math.floor(index / degrees.length)) / 12);
}
// Preserve pitch class if sparse pitch sets extend above the audible/Nyquist range.
export function audibleFrequency(frequency, sampleRate = 48000) {
  const ceiling = Math.min(14080, sampleRate * .45);
  return frequency > ceiling ? frequency / 2 ** Math.ceil(Math.log2(frequency / ceiling)) : frequency;
}
export function ringsFor(sound) {
  return BEATS.map((beats, i) => ({ ...sound.rings[i], beats, index: i, color: PALETTE[i % PALETTE.length], frequency: sound.rings[i].frequency ?? ringFrequency(i, sound) }));
}
export function stepSeconds(ring) { return ring.hits ? ring.beats * .5 / ring.hits : Infinity; }
// Half-open scheduling windows. Cost is proportional to this window, never elapsed history.
export function eventsBetween(ring, from, to) {
  if (!ring.hits || !ring.level || to <= 0 || to <= from) return [];
  const step = stepSeconds(ring), events = [];
  let k = Math.max(0, Math.ceil(Math.max(0, from) / step));
  // Guard rounding at fractional subdivisions without moving an event across a window.
  while (k > 0 && (k - 1) * step >= Math.max(0, from)) k--;
  while (k * step < Math.max(0, from)) k++;
  for (; k * step < to; k++) events.push({ time: k * step, k, accent: k % ring.hits === 0 });
  return events;
}
export function recentEvents(ring, seconds, duration) {
  if (seconds < 0 || !ring.hits || !ring.level) return [];
  const step = stepSeconds(ring), last = Math.floor(seconds / step), events = [];
  const first = Math.max(0, Math.ceil((seconds - duration) / step));
  for (let k = last; k >= first; k--) events.push({ age: seconds - k * step, k, accent: k % ring.hits === 0 });
  return events;
}
export function envelope(age, decay) {
  return age < 0 ? 0 : (1 - Math.exp(-age / .018)) * Math.exp(-age * 4 / decay);
}
export function cycleProgress(seconds, digits = 16) {
  const ms = BigInt(Math.floor(Math.max(0,seconds) * 1000));
  const cycleMs = COMMON_CYCLE * 500n;
  const scale = 10n ** BigInt(digits);
  const value = (ms % cycleMs) * 100n * scale / cycleMs;
  return `${value / scale}.${(value % scale).toString().padStart(digits,'0')}%`;
}
export function formatDuration(seconds) {
  let s = BigInt(Math.floor(Math.abs(seconds)));
  const days = s / 86400n; s %= 86400n;
  return `${days.toLocaleString('en-US')}d ${String(s / 3600n).padStart(2,'0')}:${String(s / 60n % 60n).padStart(2,'0')}:${String(s % 60n).padStart(2,'0')}`;
}
function checkedNumber(value, limits, key) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < limits[0] || value > limits[1] || (limits[2] && !Number.isInteger(value))) throw Error(`Invalid ${key}`);
  return value;
}
function checkedObject(input, defaults, limits, enums = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid settings object');
  const out = clone(defaults);
  for (const key of Object.keys(defaults)) {
    if (!(key in input)) continue;
    if (limits[key]) out[key] = checkedNumber(input[key], limits[key], key);
    else if (enums[key]) { if (!enums[key].includes(input[key])) throw Error(`Invalid ${key}`); out[key] = input[key]; }
    else if (typeof defaults[key] === 'boolean') { if (typeof input[key] !== 'boolean') throw Error(`Invalid ${key}`); out[key] = input[key]; }
    else if (key === 'color') { if (!/^#[0-9a-f]{6}$/i.test(input[key])) throw Error('Invalid color'); out[key] = input[key]; }
  }
  return out;
}
export function parseDevelopmentSettings(data) {
  const testSound = checkedObject(data.testSound,LIVE_SOUND,SOUND_LIMITS,{ pitchSet:Object.keys(PITCH_SETS),division:Object.keys(DIVISIONS) });
  if (!Array.isArray(data.testSound.rings) || data.testSound.rings.length !== 30) throw Error('Expected 30 ring settings');
  testSound.rings = data.testSound.rings.map(r => checkedObject(r,LIVE_SOUND.rings[0],{hits:[0,32,1],midi:[-1,131,1],level:[0,1]},{wave:WAVES}));
  const time = data.testTime;
  if (!time || typeof time !== 'object') throw Error('Missing test time');
  return { testSound, testTime:{seconds:checkedNumber(time.seconds,[0,CYCLE_SECONDS],'test time'),speed:checkedNumber(time.speed,[0,8],'speed')},volume:checkedNumber(data.volume,[0,1],'volume') };
}
