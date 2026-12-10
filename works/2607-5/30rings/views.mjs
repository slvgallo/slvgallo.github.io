// VIEW and STRUCTURE own no clock, audio context, or composition state.
import { BEATS, BEAT_SECONDS, phaseAt } from './core.mjs';
import { PALETTE } from './pitches.mjs';
export const COLOR_MODES = Object.freeze({monochrome:'MONOCHROME',ringIndex:'RING INDEX',pitchClass:'PITCH CLASS',frequency:'FREQUENCY',period:'PERIOD'});
export const VIEW_DEFAULTS = Object.freeze({
  background:true, backgroundColor:'#f2f2f2', backgroundOpacity:1,
  foreground:'#222222', colorMode:'monochrome', radiusMode:'proportional',
  orbit:true, ringCount:30, ringOpacity:.35, ringWidth:.5,
  beatMarkers:false, beatOpacity:.35, beatSize:3,
  hitMarkers:true, hitOpacity:.7, hitSize:1.25,
  points:true, pointOpacity:1, pointSize:2,
  geometry:false, mode:'polyline', geometryColorMode:'foreground', geometryColor:'#222222', geometryOpacity:.5, lineWidth:.5, networkRange:2,
  trace:false, traceLength:31, traceInterval:1/16, traceOpacity:.06, traceDecay:1.5,
  glow:false, glowIntensity:.65, glowDecay:1,
  radial:false, radialOpacity:.3, radialWidth:.5, radialDecay:1, radialShape:'line',
  resonance:false, resonanceIntensity:.65, resonanceRadius:1, resonanceBlur:.75, resonanceDecay:2,
  colorMixing:true, geometryInfluence:.15, typography:true, typographyOpacity:1
});
export const VIEW_PRESETS = Object.freeze({
  structure:Object.freeze({label:'00 — STRUCTURE',settings:Object.freeze({})}),
  geometry:Object.freeze({label:'01 — GEOMETRY',settings:Object.freeze({geometry:true})}),
  trace:Object.freeze({label:'02 — TRACE',settings:Object.freeze({geometry:true,trace:true})}),
  chromatic:Object.freeze({label:'03 — CHROMATIC',settings:Object.freeze({colorMode:'ringIndex',glow:true})}),
  resonance:Object.freeze({label:'04 — RESONANCE',settings:Object.freeze({resonance:true})}),
  synthesis:Object.freeze({label:'05 — SYNTHESIS',settings:Object.freeze({colorMode:'ringIndex',geometry:true,mode:'polygon',geometryColorMode:'custom',geometryColor:'#2868d7',trace:true,glow:true,radial:true,resonance:true})})
});
export const VIEW_LIMITS = Object.freeze({
  backgroundOpacity:[0,1],ringCount:[1,30,1],ringOpacity:[0,1],ringWidth:[.1,2],
  beatOpacity:[0,1],beatSize:[.5,8],hitOpacity:[0,1],hitSize:[.1,5],pointOpacity:[0,1],pointSize:[0,6],
  geometryOpacity:[0,1],lineWidth:[.1,2],networkRange:[1,8,1],
  traceLength:[0,128],traceInterval:[Number.MIN_VALUE,128],traceOpacity:[0,.3],traceDecay:[.1,5],
  glowIntensity:[0,2],glowDecay:[.1,12],radialOpacity:[0,1],radialWidth:[.1,3],radialDecay:[.1,6],
  resonanceIntensity:[0,2],resonanceRadius:[.2,3],resonanceBlur:[0,1],resonanceDecay:[.2,12],geometryInfluence:[0,1],typographyOpacity:[0,1]
});
const ENUMS = {colorMode:Object.keys(COLOR_MODES),radiusMode:['proportional','offset'],mode:['polyline','polygon','curve','network'],geometryColorMode:['foreground','custom'],radialShape:['line','curve']};
export const MAX_TRACE_SAMPLES = 4096;
export function createView(preset='structure') {
  if (!Object.hasOwn(VIEW_PRESETS,preset)) throw Error('Unknown VIEW preset');
  return {...VIEW_DEFAULTS,...VIEW_PRESETS[preset].settings};
}
export function identifyView(view) {
  return Object.keys(VIEW_PRESETS).find(key=>{
    const preset=createView(key);
    return Object.keys(VIEW_DEFAULTS).every(field=>preset[field]===view[field]);
  }) || 'custom';
}
export function validateView(input) {
  if (!input || typeof input!=='object' || Array.isArray(input)) throw Error('Invalid VIEW settings');
  const view={...VIEW_DEFAULTS};
  for (const key of Object.keys(VIEW_DEFAULTS)) {
    if (!Object.hasOwn(input,key)) continue;
    const value=input[key],limits=VIEW_LIMITS[key];
    if (limits) {
      if (typeof value!=='number' || !Number.isFinite(value) || value<limits[0] || value>limits[1] || (limits[2]===1 && !Number.isInteger(value))) throw Error(`Invalid ${key}`);
    } else if (ENUMS[key]) {
      if (!ENUMS[key].includes(value)) throw Error(`Invalid ${key}`);
    } else if (typeof VIEW_DEFAULTS[key]==='boolean') {
      if (typeof value!=='boolean') throw Error(`Invalid ${key}`);
    } else if (typeof value!=='string' || !/^#[0-9a-f]{6}$/i.test(value)) throw Error(`Invalid ${key}`);
    view[key]=value;
  }
  if (traceSampleCount(view)>MAX_TRACE_SAMPLES) throw Error(`TRACE exceeds ${MAX_TRACE_SAMPLES} samples. Increase INTERVAL or reduce LENGTH.`);
  return view;
}
export const beatsToSeconds = beats => beats * BEAT_SECONDS;
export function ringRadius(beats, radius, mode='proportional') {
  return mode==='offset' ? radius*(.24+.76*(beats-1)/30) : radius*beats/31;
}
export function vertices(seconds,count,radius,radiusMode='proportional') {
  return BEATS.slice(0,count).map(beats=>{
    const r=ringRadius(beats,radius,radiusMode),angle=phaseAt(seconds,beats)*Math.PI*2-Math.PI/2;
    return {x:r*Math.cos(angle),y:r*Math.sin(angle),r};
  });
}
export const traceSampleCount = view => Math.floor(view.traceLength/view.traceInterval+1e-9);
export function traceTimes(seconds,lengthBeats,intervalBeats) {
  const count=traceSampleCount({traceLength:lengthBeats,traceInterval:intervalBeats});
  if (count>MAX_TRACE_SAMPLES || count<0 || !Number.isFinite(count)) throw Error('Invalid TRACE sample count');
  const step=beatsToSeconds(intervalBeats),times=[];
  for(let i=1;i<=count;i++) {const time=seconds-i*step;if(time<0)break;times.push(time);}
  return times;
}
function hueColor(hue) {
  const h=((hue%360)+360)%360/60,c=.56,x=c*(1-Math.abs(h%2-1)),m=.22;
  const channels=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];
  return '#'+channels.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('');
}
export function ringColor(ring,view) {
  switch(view.colorMode) {
    case 'ringIndex': return PALETTE[ring.index%PALETTE.length];
    case 'pitchClass': {
      const midi=69+12*Math.log2(ring.frequency/440);
      return hueColor(((midi%12)+12)%12*30);
    }
    case 'frequency': return hueColor(240-300*Math.max(0,Math.min(1,Math.log2(ring.frequency/27.5)/9)));
    case 'period': return hueColor(240-300*(ring.beats-2)/29);
    default: return view.foreground;
  }
}
export const geometryColor = view => view.geometryColorMode==='foreground' ? view.foreground : view.geometryColor;
export const CAMERA_DEFAULTS = Object.freeze({zoom:1,x:0,y:0});
export function validateCamera(input=CAMERA_DEFAULTS) {
  if (!input || typeof input!=='object') throw Error('Invalid camera');
  for(const [key,min,max] of [['zoom',.25,8],['x',-10000,10000],['y',-10000,10000]]) {
    if(typeof input[key]!=='number' || !Number.isFinite(input[key]) || input[key]<min || input[key]>max) throw Error(`Invalid camera ${key}`);
  }
  return {zoom:input.zoom,x:input.x,y:input.y};
}
// Zoom about a point in canvas coordinates relative to its layout center.
export function zoomCamera(camera,factor,point={x:0,y:0}) {
  const zoom=Math.min(8,Math.max(.25,camera.zoom*factor)),ratio=zoom/camera.zoom;
  return {zoom,x:Math.max(-10000,Math.min(10000,point.x-(point.x-camera.x)*ratio)),y:Math.max(-10000,Math.min(10000,point.y-(point.y-camera.y)*ratio))};
}
