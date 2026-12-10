import { BEATS, BEAT_SECONDS, LIVE_SOUND, WAVES, ringsFor } from './core.mjs';

export const PITCH_SYSTEMS = {
  pentatonic:'Major Pentatonic', harmonic:'Harmonic Series', subharmonic:'Subharmonic Series',
  equal:'Equal Division', single:'Single Frequency'
};
export const ACOUSTICS = {dry:'Dry', common:'Common Reverb', delay:'Beat-sync Delay', periodic:'Periodic Reverb'};
export const DELAY_BEATS = [1/16,1/8,1/4,1/3,1/2,2/3,1,2,4,8,16,31];
export const DEFAULT_COMPOSITION = Object.freeze({
  pitch:'pentatonic', root:9, harmonicBase:55, subharmonicBase:3520, singleHz:440,
  minHz:110, maxHz:1760, descending:false, fold:false, octave:0,
  wave:'sine', hits:1, attack:1/64, decay:1/2, curve:'exponential',
  gainMode:'uniform', gain:1, gains:Object.freeze(BEATS.map(()=>1)),
  acoustic:'common', rt60:4, wet:.2, delayBeats:1, feedback:.6, delayWet:.2,
  periodicFactor:1, filter:false, cutoff:4000
});
export const PRESETS = {...PITCH_SYSTEMS,legacy:'Legacy'};
export function preset(id) {
  if (!Object.hasOwn(PRESETS,id)) throw Error('Unknown composition preset');
  return id==='legacy' ? null : {...DEFAULT_COMPOSITION,pitch:id,gains:[...DEFAULT_COMPOSITION.gains]};
}
export const LIMITS = {
  root:[0,11,1], harmonicBase:[10,640], subharmonicBase:[620,40000], singleHz:[20,20000],
  minHz:[20,10000], maxHz:[20,20000], octave:[-4,4,1], hits:[1,32,1],
  attack:[1/1024,1], decay:[1/64,8], gain:[0,1], rt60:[1/4,31], wet:[0,1],
  feedback:[0,.8], delayWet:[0,1], cutoff:[200,12000]
};
export function validateComposition(input) {
  if (input===null) return null;
  if (!input || typeof input!=='object' || Array.isArray(input)) throw Error('Invalid composition');
  const result={};
  const choices={pitch:Object.keys(PITCH_SYSTEMS), wave:WAVES, curve:['exponential','linear'],
    gainMode:['uniform','compensation','custom'], acoustic:Object.keys(ACOUSTICS),
    delayBeats:DELAY_BEATS, periodicFactor:[.25,.5,1,2]};
  for (const [key,initial] of Object.entries(DEFAULT_COMPOSITION)) {
    const value=Object.hasOwn(input,key)?input[key]:initial;
    const range=LIMITS[key];
    const valid=range ? Number.isFinite(value)&&value>=range[0]&&value<=range[1]&&(!range[2]||Number.isInteger(value))
      : choices[key] ? choices[key].includes(value)
      : key==='gains' ? Array.isArray(value)&&value.length===30&&value.every(n=>Number.isFinite(n)&&n>=0&&n<=1)
      : typeof value==='boolean';
    if (!valid) throw Error('Invalid '+key);
    result[key]=key==='gains'?[...value]:value;
  }
  if (result.minHz>result.maxHz || (result.pitch==='pentatonic'&&result.fold&&result.maxHz/result.minHz<2))
    throw Error('Frequency bounds must be ordered. Octave folding needs at least a 2:1 range.');
  return result;
}
export function frequencyFor(c,index) {
  const b=BEATS[index];
  let hz;
  switch(c.pitch) {
    case 'harmonic': hz=c.harmonicBase*b; break;
    case 'subharmonic': hz=c.subharmonicBase/b; break;
    case 'equal': hz=c.minHz*(c.maxHz/c.minHz)**((c.descending?29-index:index)/29); break;
    case 'single': hz=c.singleHz; break;
    default: {
      const degrees=[0,2,4,7,9];
      hz=130.81*2**((c.root+degrees[index%5]+12*Math.floor(index/5))/12);
      if(c.fold) {
        while(hz>c.maxHz) hz/=2;
        while(hz<c.minHz) hz*=2;
      }
    }
  }
  return hz*2**c.octave;
}
export function experimentalSound(c,legacy=LIVE_SOUND) {
  if(!c) return legacy;
  return {
    ...LIVE_SOUND, composition:c, decay:(c.attack+c.decay)*BEAT_SECONDS,
    reverb:['common','periodic'].includes(c.acoustic)?c.wet:0,
    delay:c.acoustic==='delay'?c.delayWet:0,feedback:c.feedback,
    rings:BEATS.map((_,i)=>({hits:c.hits,wave:c.wave,midi:-1,frequency:frequencyFor(c,i),
      level:c.gain*(c.gainMode==='custom'?c.gains[i]:c.gainMode==='compensation'
        ? Math.min(1,Math.max(.35,(frequencyFor(c,i)/220)**(-.18))):1)}))
  };
}
export function pitchTable(sound) {
  const rings=ringsFor(sound);
  return rings.map(r=>{
    const midi=69+12*Math.log2(r.frequency/440),note=Math.round(midi);
    const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
    return {ring:r.index+1,beats:r.beats,periodSeconds:r.beats*BEAT_SECONDS,frequencyHz:r.frequency,
      ratio:r.frequency/rings[0].frequency,nearestNote:names[((note%12)+12)%12]+(Math.floor(note/12)-1),
      cents:(midi-note)*100,waveform:r.wave,hits:r.hits,gain:r.level};
  });
}
