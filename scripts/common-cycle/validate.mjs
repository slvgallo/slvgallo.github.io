// node validate.mjs — checks score.js and processor.js against independent evaluations.
import * as sc from '../../works/2612-3/CommonCycle/score.js';
const { M, N, q, TAU_US, L, DURATION_US, T, f, D, r, phase, V } = sc;
globalThis.sampleRate = 48000; globalThis.currentFrame = 0;
globalThis.AudioWorkletProcessor = class { constructor() { this.port = {}; } };
let Proc; globalThis.registerProcessor = (_, c) => { Proc = c; };
await import('../../works/2612-3/CommonCycle/processor.js');

const out = []; const log = (ok, name, detail = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
const rings = Array.from({ length: M }, (_, i) => i + 2);
const maxRel = (a, ref) => Math.max(...a.map(x => Math.abs(x - ref) / Math.abs(ref)));

log(T(2) === 1, 'innermost period = 1 s', `T(2)=${T(2)}`);
log(maxRel(rings.map(b => 2 * Math.PI * r(b, 1) / T(b)), 2 * Math.PI / (M + 1) / 0.5) < 1e-12, 'circumferential speed equal', `max rel dev ${maxRel(rings.map(b => 2 * Math.PI * r(b, 1) / T(b)), 2 * Math.PI / (M + 1) / 0.5).toExponential(2)}`);
log(maxRel(rings.map(b => T(b) * f(b)), N) < 1e-15, 'T×f = N');
log(maxRel(rings.map(b => D(b) / T(b)), q) < 1e-15, 'D/T = q');
log(maxRel(rings.map(b => D(b) * f(b)), N * q) < 1e-15, 'D×f = N×q');
log(L === 144403552893600n && DURATION_US === 72201776446800n * 1000000n, 'LCM(2..32) and DURATION', `L=${L} duration=${DURATION_US / 1000000n} s`);

// direct sound: same waveform y(x) scaled in time; 512 oscillations
const y = x => Math.sin(Math.PI * x) ** 2 * Math.sin(2 * Math.PI * N * q * x);
let worst = 0, osc = new Set();
for (const b of rings) {
  const P = BigInt(TAU_US * b); let c = 0, prev = 0;
  for (let i = 0; i < 200000; i++) {
    const x = (i + 0.5) / 200000, U = BigInt(Math.round(x * q * Number(P))) + 7n * P * 1000n; // 7000 rotations in
    const p = Number(U % P) / Number(P);
    const s = sc.S(p); worst = Math.max(worst, Math.abs(s - y(p / q)));
    if (prev <= 0 && s > 0) c++; prev = s;
  }
  osc.add(c);
}
log(worst < 1e-12, 'direct sound S(b,t) = y(p/q) for every ring', `max |err| ${worst.toExponential(2)}`);
log(osc.size === 1 && [...osc][0] === N * q, 'oscillations per burst', `rising zero-crossings per ring: ${[...osc]} (expected ${N * q})`);

// precision at huge logical time
const Ubig = DURATION_US - 123456789n * 1000n;
let exactErr = 0, naiveErr = 0;
for (const b of rings) {
  const P = BigInt(TAU_US * b), ex = Number(Ubig % P) / Number(P);
  exactErr = Math.max(exactErr, Math.abs(phase(b, Ubig) - ex));
  const naive = ((Number(Ubig) / 1e6 / 0.5) % b) / b;           // direct float conversion (not used by the work)
  naiveErr = Math.max(naiveErr, Math.min(Math.abs(naive - ex), 1 - Math.abs(naive - ex)));
}
log(exactErr === 0, 'phase near the end uses exact integer arithmetic', `float-conversion phase error would be ${naiveErr.toExponential(2)} rotations`);
log(rings.every(b => phase(b, 0n) === 0 && phase(b, -1n) === 0 && phase(b, DURATION_US) === 0 && phase(b, DURATION_US + 5n) === 0), 'phase 0 at start, before start, at/after end');
log(rings.every(b => phase(b, DURATION_US - 1n) >= 1 - 1 / (TAU_US * b) - 1e-12), 'phases converge to 1 (≡0) just before the end');
const [vx, vy] = V(5, 0, 100); log(Math.abs(vx) < 1e-12 && vy === -100 * 5 / (M+1), 'initial phase point at 12 o’clock');
const [cx] = V(5, 0.25, 100); log(cx > 0, 'clockwise (3 o’clock at p=1/4)');

// processor vs independent exact evaluation (BigInt rational phase)
function reference(anchorUs, anchorFrame, frame) {
  const sr = BigInt(sampleRate), num = BigInt(frame - anchorFrame) * 1000000n + anchorUs * sr; // time in µs × sr
  if (num < 0n || num >= 72201776446800000000n * sr) return 0;
  let s = 0;
  for (let b = 2; b <= 32; b++) {
    const P = 500000n * BigInt(b) * sr;
    const x = 4 * Number(num % P) / Number(P);
    if (x < 1) s += Math.sin(Math.PI * x) ** 2 * Math.sin(1024 * Math.PI * x);
  }
  return s / 31;
}
const scen = [
  ['before start (U=-5 s)', -5000000n], ['crossing start', -1000n], ['start + 3 ms', 3000n],
  ['mid piece (≈1.2e19 µs)', 12345678901234567890n], ['mid piece, other', 20000000000000000123n],
  ...[1n,1000n,1000000n].map(years => [years+' Julian years',years*31557600000000n]), ['exact start',0n], ['exact end',DURATION_US], ['final release',DURATION_US-800000n], ['crossing end', DURATION_US - 1500n], ['after end', DURATION_US + 5000000n],
];
for (const rate of [44100,48000,88200,96000]) for (const [name, U0] of scen) {
  globalThis.sampleRate=rate;
  const a0 = 1234567, p = new Proc(); p.port.onmessage({ data: { us: U0, frame: a0 } }); currentFrame=a0;
  p.process([],[[new Float32Array(128)]]);
  p.ramp=Math.round(.02*sampleRate); // Compare the steady observer gain.
  let err = 0, peak = 0, e2 = 0, cnt = 0;
  for (let j = 0; j < 160; j++) {                       // 20,480 consecutive samples
    currentFrame = a0 + j * 128;
    const o = new Float32Array(128); p.process([], [[o]]);
    for (let k = 0; k < 128; k++) { const ref = reference(U0, a0, currentFrame + k); err = Math.max(err, Math.abs(o[k] - ref)); peak = Math.max(peak, Math.abs(ref)); e2 += (o[k] - ref) ** 2; cnt++; }
  }
  log(err < 1e-6, `${rate} Hz processor = formula: ${name}`, `max |err| ${err.toExponential(2)} (Float32 output), peak ${peak.toFixed(4)}, RMS error ${Math.sqrt(e2 / cnt).toExponential(3)}, ${cnt} samples, ${(cnt/rate).toFixed(6)} s`);
}
log(M===31 && f(M+1)===128 && f(2)===2048 && D(2)===.25 && D(M+1)===4 && M*q===7.75,'formal derived values');
log(rings.every(b=>sc.S(phase(b,DURATION_US-750000n))===0) && sc.S(phase(2,DURATION_US-750001n))!==0,'last release exactly 0.75 s before end');
// Send a new large anchor during a note. Check both transition endpoints
// and the reconstructed signal once the observation gain recovers.
globalThis.sampleRate=48000;
const transition=new Proc({processorOptions:{anchor:{us:45000n,frame:0}}});
let transitionError=0, middleSilent=false;
for(let j=0;j<32;j++){
  currentFrame=j*128;
  if(j===9)transition.port.onmessage({data:{us:Ubig,frame:currentFrame}});
  const block=new Float32Array(128);
  transition.process([],[[block]]);
  if(j===16)middleSilent=block[127]===0;
  if(j>=26)for(let i=0;i<block.length;i++)
    transitionError=Math.max(transitionError,Math.abs(block[i]-reference(Ubig,9*128,currentFrame+i)));
}
log(middleSilent && transitionError<1e-6,'resync fades through zero and reconstructs the new absolute position',transitionError.toExponential(2));
const C=N*q, grid=65536;
let integral=0, identityError=0;
for(let i=0;i<grid;i++){
  const x=(i+.5)/grid, direct=y(x);
  const sine=j=>Math.sin(2*Math.PI*j*x);
  const expanded=sine(C)/2-(sine(C-1)+sine(C+1))/4;
  identityError=Math.max(identityError,Math.abs(direct-expanded));
  integral+=direct*direct/grid;
}
log(Math.abs(q*integral-3/64)<1e-12,'per-ring mean square vs analytic 3/64',String(q*integral));
log(identityError<1e-12,'product-to-sum identity on the sounding interval',String(identityError));
// For sine terms at integer frequencies, even derivatives vanish at x=0,1.
// Divide first and third derivatives by 2π and (2π)^3 respectively.
const weighted=j=>C**j/2-((C-1)**j+(C+1)**j)/4;
log(weighted(1)===0 && -weighted(3)===1.5*C,'C² zero extension: first derivative zero, third derivative nonzero');
// Isolate the wall-clock adapter. Keep the two clocks independently controllable.
const realNow = Date.now;
const realPerformance = Object.getOwnPropertyDescriptor(globalThis, 'performance');
let wallMs = Date.UTC(2027,0,1), monoMs = 500;
try {
  Date.now = () => wallMs;
  Object.defineProperty(globalThis, 'performance', { configurable:true, value:{now:()=>monoMs} });
  const { elapsed } = await import('../../works/2612-3/CommonCycle/clock.js');
  monoMs += .625;
  log(elapsed()===625n, 'monotonic interpolation within the POSIX millisecond');
  wallMs += 4;
  log(elapsed()===625n, 'small wall discrepancies retain the monotonic anchor');
  wallMs += 1500;
  log(elapsed()===1504000n && elapsed(monoMs-1)===1503000n, 'forward wall correction remaps output timestamp');
  wallMs -= 3000;
  log(elapsed()===-1496000n, 'backward correction can return to before start');
} finally {
  Date.now = realNow;
  Object.defineProperty(globalThis,'performance',realPerformance);
}
console.log(out.join('\n'));
process.exitCode = out.some(l => l.startsWith('FAIL')) ? 1 : 0;
