import { BEATS, BPM, BEAT_SECONDS, COMMON_CYCLE, CYCLE_SECONDS, START_MS } from './core.mjs';
import { pitchTable } from './composition.mjs';

export function scoreDraft(sound) {
  const c=sound.composition;
  const formulas={
    pentatonic:'130.81 × 2^((root + [0,2,4,7,9][i mod 5] + 12 floor(i/5))/12), optional octave folding before transpose',
    harmonic:'harmonicBase × b', subharmonic:'subharmonicBase / b',
    equal:'minHz × (maxHz / minHz)^((descending ? 29−i : i)/29)', single:'singleHz'
  };
  return {
    work:'POLYRHYTHMETER-30RINGS',kind:'score-draft',scoreVersion:1,start:new Date(START_MS).toISOString(),
    timeSystem:'Absolute Time',bpm:BPM,beatSeconds:BEAT_SECONDS,ringCount:30,beats:BEATS,
    commonCycleBeats:COMMON_CYCLE.toString(),durationSeconds:CYCLE_SECONDS,initialPhase:0,
    hitRule:'n = k × b / hits, integer k ≥ 0; hits=0 disables events',
    pitchSystem:c?.pitch??'legacy',frequencyFormula:c?formulas[c.pitch]+'; multiply by 2^octave':'Legacy pitch set or explicitly assigned MIDI note; playback folds frequencies above min(14080 Hz, 0.45 × sampleRate) by octaves',
    oscillatorPhase:'RESET at each note',waveform:c?.wave??'per ring',
    envelope:c?'Sustain 0. Linear attack from zero; linear decay to zero or exponential to 0.001 × peak followed by a linear fade of min(3 ms, one quarter decay). Attack + decay defines duration at normal speed.':'Legacy decay parameter includes attack; exponential gain from 0.000001 to peak, then back to 0.000001',
    gainRule:c?'Uniform, custom, or clamp((f/220)^−0.18, 0.35, 1), times global gain. Peak divided by max(30, estimated overlapping voices).':'Legacy per-ring levels, waveform attenuation and cycle accent, divided by max(30, estimated overlapping voices).',
    acousticModel:c?.acoustic??'legacy', acousticDefinition:c?'Common: seeded stereo LCG noise (seed 3001), envelope 10^(−3t/RT60), 10 ms taper after RT60. Periodic: per-ring feedback comb, delay 0.027 + i × 0.0017 seconds, feedback 10^(−3delay/RT60). Delay: beat interval with bounded feedback. Wet is additive.':'Legacy seeded 2.4 s stereo impulse with (1 − i/N)^2.6 decay, and feedback delay using the selected beat division.',
    mastering:'Compressor −12 dB threshold, 12 dB knee, 12:1 ratio, 3 ms attack, 200 ms release; bounded soft clip; listener master volume separate.',
    parameters:c??sound, rings:pitchTable(sound)
  };
}
export function pitchCsv(rows) {
  return [Object.keys(rows[0]).join(','),...rows.map(row=>Object.values(row).join(','))].join('\n')+'\n';
}
export function scoreText(score) {
  const {rings,...header}=score;
  return score.work+'\nSCORE DRAFT\n\n'+Object.entries(header).map(([key,value])=>key+' = '+(typeof value==='object'?JSON.stringify(value):value)).join('\n')+'\n\n'+pitchCsv(rings);
}
