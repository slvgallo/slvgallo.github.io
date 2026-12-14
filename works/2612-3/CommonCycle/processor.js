// Audio samples are discrete. Only the integer remainder is exact; phase,
// trigonometric values and the final Float32 output are approximations.
// Output(t) = Volume × Σ S(b,t) / M, evaluated at every sample. Volume is a GainNode (main.js).
import { M, TAU_US, DURATION_US, phase, S } from './score.js';

class CommonCycle extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.pending = options?.processorOptions?.anchor;
    this.fadeFrames = Math.round(.02 * sampleRate); this.ready = false; this.ramp = 0; this.us = 0n; this.frame = 0;
    // sync: logical time `us` (µs since START) corresponds to audio frame `frame`
    this.port.onmessage = ({ data }) => { this.pending = data; };
  }
  process(_, outputs) {
    const out = outputs[0][0], len = out.length;
    out.fill(0);
    if (this.pending && this.ramp === 0) {
      this.us = this.pending.us; this.frame = this.pending.frame;
      this.pending = null; this.ready = true;
    }
    if (!this.ready) return true;

    const sr = BigInt(sampleRate);
    const num = BigInt(currentFrame - this.frame) * 1000000n;
    let d = num / sr, rem = num % sr;
    if (rem < 0n) { rem += sr; d -= 1n; }
    const U = this.us + d, fr = Number(rem) / sampleRate;       // block start = U + fr  [µs]

    const blockUs = BigInt(Math.ceil(len * 1e6 / sampleRate) + 1);
    if (U > -blockUs && U < DURATION_US) {
      const step = 1e6 / sampleRate;
      let B = U, o0 = fr, k0 = 0, k1 = len;
      if (U < 0n) { B = 0n; o0 = Number(U) + fr; k0 = Math.max(0, Math.ceil(-o0 / step)); }
      const rest = DURATION_US - U;
      if (rest < blockUs) k1 = Math.min(len, Math.ceil((Number(rest) - fr) / step));
      for (let b = 2; b <= M + 1; b++) {
        const p0 = phase(b, B, o0), dp = step / (TAU_US * b);
        for (let k = k0; k < k1; k++) {
          const x = p0 + k * dp;
          out[k] += S(x - Math.floor(x));
        }
      }
    }
    for (let k = 0; k < len; k++) {
      const g = this.ramp / this.fadeFrames;
      this.ramp = this.pending ? Math.max(0, this.ramp - 1) : Math.min(this.fadeFrames, this.ramp + 1);
      out[k] *= g / M;
    }
    return true;
  }
}
registerProcessor('common-cycle', CommonCycle);
