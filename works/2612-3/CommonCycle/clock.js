import { START_US } from './score.js';

// The score uses continuous elapsed SI seconds. Browser time is a POSIX
// approximation, represented here in BigInt microseconds.
// Anchor monotonic time to the POSIX clock. Observe wall-clock corrections
// without quantizing every animation frame to integer milliseconds.
let mono = performance.now(), epoch = BigInt(Date.now()) * 1000n;
export function elapsed(at = performance.now()) {
  const now = performance.now(), wall = BigInt(Date.now()) * 1000n;
  const error = wall - epoch - BigInt(Math.round((now - mono) * 1000));
  if (error > 4000n || error < -4000n) { epoch = wall; mono = now; }
  return epoch - START_US + BigInt(Math.round((at - mono) * 1000));
}

