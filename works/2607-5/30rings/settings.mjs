import { validateComposition } from './composition.mjs';
import { parseDevelopmentSettings, BEAT_SECONDS } from './core.mjs';
import { validateView, validateCamera, CAMERA_DEFAULTS, createView } from './views.mjs';
const WORK='POLYRHYTHMETER-30RINGS';
// Validate the old schema before converting. Preserve custom values, not just a preset label.
export function migrateViewV1(old) {
  if (!old || typeof old!=='object' || Array.isArray(old)) throw Error('Invalid version 1 visual settings');
  const numeric={traceDuration:[0,30],traceSamples:[1,200,1],radialDecay:[.05,3],resonanceDecay:[.1,6]};
  for(const [key,limits] of Object.entries(numeric)) if(Object.hasOwn(old,key)) {
    const n=old[key];
    if(typeof n!=='number'||!Number.isFinite(n)||n<limits[0]||n>limits[1]||(limits[2]&&!Number.isInteger(n))) throw Error(`Invalid legacy ${key}`);
  }
  if(Object.hasOwn(old,'color') && (typeof old.color!=='string'||!/^#[0-9a-f]{6}$/i.test(old.color))) throw Error('Invalid legacy color');
  const duration=old.traceDuration??4,samples=old.traceSamples??48;
  const view={...createView('synthesis'),ringOpacity:.2,pointOpacity:.85,...old,
    radiusMode:'offset',colorMode:'ringIndex',beatMarkers:true,
    beatOpacity:old.ringOpacity??.2,beatSize:3,hitMarkers:true,hitOpacity:Math.min(1,(old.ringOpacity??.2)*2),
    mode:old.mode??'polygon',geometryColorMode:'custom',geometryColor:old.color??'#2868d7',
    traceLength:duration/BEAT_SECONDS,traceInterval:duration ? duration/BEAT_SECONDS/samples : 1/16,
    glowDecay:.55/BEAT_SECONDS,radialDecay:(old.radialDecay??.45)/BEAT_SECONDS,resonanceDecay:(old.resonanceDecay??1.2)/BEAT_SECONDS
  };
  // Legacy files allowed extremely small positive durations. Retain the precise
  // interval rather than silently discarding the user's sampling positions.
  return validateView(view);
}
function checkHeader(data) {
  if(!data || data.work!==WORK || ![1,2,3].includes(data.version)) throw Error('Unsupported settings file');
  if(data.version>=2 && !['view','development'].includes(data.kind)) throw Error('Invalid settings kind');
}
export function parseViewSettings(data) {
  checkHeader(data);
  return {visual:data.version===1?migrateViewV1(data.visual):validateView(data.visual),camera:data.version===1?{...CAMERA_DEFAULTS}:validateCamera(data.camera),sourceVersion:data.version};
}
export function parseSettings(data) {
  const view=parseViewSettings(data);
  if(data.version>=2 && data.kind==='view') return {...view,kind:'view'};
  return {...view,...parseDevelopmentSettings(data),composition:data.version===3?validateComposition(data.composition):null,kind:'development'};
}
export function exportViewSettings(visual,camera) {
  return {work:WORK,version:2,kind:'view',visual:validateView(visual),camera:validateCamera(camera)};
}
export function exportSettings(visual,camera,development) {
  return {...exportViewSettings(visual,camera),kind:'development',...parseDevelopmentSettings(development),
    ...(Object.hasOwn(development,'composition')?{version:3,composition:validateComposition(development.composition)}:{})};
}

export function exportComposition(composition,legacy) {
  const {testSound}=parseDevelopmentSettings({testSound:legacy,testTime:{seconds:0,speed:1},volume:0});
  return {work:WORK,version:3,kind:'composition',composition:validateComposition(composition),testSound};
}
export function parseComposition(data) {
  if(data?.work!==WORK)throw Error('Unsupported composition file');
  if(data.kind==='composition' && data.version===3)return exportComposition(data.composition,data.testSound);
  if(data.kind==='score-draft' && data.scoreVersion===1) {
    if(data.pitchSystem==='legacy')return exportComposition(null,data.parameters);
    const composition=validateComposition(data.parameters);
    if(!composition||composition.pitch!==data.pitchSystem)throw Error('Invalid score draft pitch system');
    return {composition,testSound:null};
  }
  const parsed=parseSettings(data);
  if(parsed.kind!=='development')throw Error('Expected composition or development settings');
  return {composition:parsed.composition,testSound:parsed.testSound};
}
