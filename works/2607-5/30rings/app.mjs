import { setupLab } from './lab.mjs';
import { experimentalSound } from './composition.mjs';
import { LIVE_SOUND,SOUND_LIMITS,PITCH_SETS,WAVES,DIVISIONS,clone,elapsedSeconds,ringsFor,cycleProgress,formatDuration,CYCLE_SECONDS,audibleFrequency } from './core.mjs';
import { AbsoluteAudio } from './audio.mjs';
import { Renderer } from './render.mjs';
import { createView, identifyView, validateView, VIEW_PRESETS, VIEW_LIMITS, COLOR_MODES, traceSampleCount, CAMERA_DEFAULTS, zoomCamera } from './views.mjs';
import { parseSettings, parseViewSettings, exportViewSettings, exportSettings } from './settings.mjs';
const $=id=>document.getElementById(id);
let visual=createView(),camera={...CAMERA_DEFAULTS},basePreset='structure',testSound=clone(LIVE_SOUND),mode='live';
let testAnchor={seconds:120,speed:1,at:performance.now()};
let rings=ringsFor(LIVE_SOUND),lastUI=0,raf=0,frames=0,frameMs=0;
const renderer=new Renderer($('canvas'));
function clock() {return mode==='live'?{seconds:elapsedSeconds(),speed:1}:{seconds:testAnchor.seconds+(performance.now()-testAnchor.at)/1000*testAnchor.speed,speed:testAnchor.speed};}
let testPlayback=testSound;
function sound(){return mode==='live'?LIVE_SOUND:testPlayback;}
function updateTestControls(){
  $('composition-lab').disabled=mode!=='test';
  $('time-preset').disabled=mode!=='test';
  $('sound-controls').disabled=mode!=='test'||lab?.value()!==null;
}
function audioState(){
  $('listen').textContent=audio.enabled?'MUTE':'LISTEN';$('listen').setAttribute('aria-pressed',String(audio.enabled));
  $('audio-state').textContent=!audio.enabled?'Sound is off. The timeline continues.':document.hidden?'Audio paused while hidden; timeline continues.':audio.ctx?.state!=='running'?'Audio suspended. Tap MUTE, then LISTEN to resume.':clock().speed===0?'TEST is frozen; audio paused.':clock().seconds<0?'Listening armed. Sound begins at the fixed start.':'Listening to the current absolute position.';
}
const audio=new AbsoluteAudio(clock,sound,audioState);
const notify=text=>{$('notice').textContent=text;};
$('listen').addEventListener('click',async()=>{try{if(audio.enabled)audio.mute();else await audio.listen();notify('');}catch(e){notify(e.message);}});
for(const id of ['volume','public-volume']) $(id).addEventListener('input',()=>{const value=Number($(id).value);audio.setVolume(value);$('volume').value=value;$('public-volume').value=value;});
$('panel-toggle').addEventListener('click',()=>{const hidden=!$('panel').hidden;$('panel').hidden=hidden;$('panel-toggle').setAttribute('aria-expanded',String(!hidden));});
function applyTypography(){document.querySelectorAll('.typography').forEach(el=>{el.style.opacity=visual.typography?visual.typographyOpacity:0;});}
function modeChanged(){
  mode=$('time-mode').value;
  document.body.classList.toggle('test',mode==='test');$('mode-label').textContent=mode==='test'?'TEST · EXPERIMENTAL TIME':'LIVE · ABSOLUTE TIME';
  updateTestControls();$('test-time').disabled=mode!=='test';$('time-speed').disabled=mode!=='test';$('apply-time').disabled=mode!=='test';
  rings=ringsFor(sound());audio.reset();audioState();lastUI=0;
}
$('time-mode').addEventListener('change',()=>{
  if($('time-mode').value==='test') {
    // Invalid edits must never poison the clock when switching out of LIVE.
    if(!Number.isFinite($('test-time').valueAsNumber) || $('test-time').valueAsNumber<0 || $('test-time').valueAsNumber>CYCLE_SECONDS) $('test-time').value=testAnchor.seconds;
    if(!Number.isFinite($('time-speed').valueAsNumber) || $('time-speed').valueAsNumber<0 || $('time-speed').valueAsNumber>8) $('time-speed').value=testAnchor.speed;
    testAnchor={seconds:Number($('test-time').value),speed:Number($('time-speed').value),at:performance.now()};
  }
  modeChanged();
});
function validTestInputs(){return $('test-time').checkValidity() && $('time-speed').checkValidity() && Number.isFinite($('test-time').valueAsNumber) && Number.isFinite($('time-speed').valueAsNumber);}
$('apply-time').addEventListener('click',()=>{
  if(!validTestInputs()){notify('TEST TIME must be 0–36,100,888,223,400 seconds; speed must be 0–8.');return;}
  testAnchor={seconds:Number($('test-time').value),speed:Number($('time-speed').value),at:performance.now()};audio.reset();audioState();lastUI=0;notify('');
});
$('time-speed').addEventListener('change',()=>{
  if(!validTestInputs())return;
  testAnchor={seconds:Math.max(0,clock().seconds),speed:Number($('time-speed').value),at:performance.now()};audio.reset();audioState();
});
function makeControl(container,label,key,obj,limits,options,change){
  const row=document.createElement('label');row.className='control';
  const title=document.createElement('span');title.textContent=label;row.append(title);
  let input,output;
  if(options){input=document.createElement('select');for(const [value,name] of options){const opt=document.createElement('option');opt.value=value;opt.textContent=name;input.append(opt);}input.value=obj[key];row.append(input);}
  else if(typeof obj[key]==='boolean'){input=document.createElement('input');input.type='checkbox';input.checked=obj[key];row.append(input);}
  else if(['foreground','backgroundColor','geometryColor'].includes(key)){input=document.createElement('input');input.type='color';input.value=obj[key];row.append(input);}
  else {
    input=document.createElement('input');input.type=['traceLength','traceInterval'].includes(key)?'number':'range';input.min=limits[0];input.max=limits[1];input.step=input.type==='number'?'any':(limits[2]||((limits[1]-limits[0])>100?50:.01));input.value=obj[key];
    const wrap=document.createElement('span');wrap.className='slider-wrap';output=document.createElement('output');output.textContent=obj[key];wrap.append(input,output);row.append(wrap);
  }
  input.dataset.setting=key;input.setAttribute('aria-label',label);
  input.addEventListener(input.type==='number'?'change':'input',()=>{
    const previous=obj[key];
    try {
      obj[key]=input.type==='checkbox'?input.checked:(['range','number'].includes(input.type)?input.valueAsNumber:input.value);
      change();if(output)output.textContent=obj[key];notify('');
    } catch(error) {obj[key]=previous;input.value=previous;if(input.type==='checkbox')input.checked=previous;notify(error.message);}
  });
  container.append(row);return input;
}
const visualSections=[
 ['BACKGROUND',[['VISIBLE','background'],['OPACITY','backgroundOpacity']]],
 ['STRUCTURE',[['RADIUS MODE','radiusMode',['proportional','offset']],['RING COUNT · visual only','ringCount'],['RINGS VISIBLE','orbit'],['RING WIDTH','ringWidth'],['RING OPACITY','ringOpacity'],['BEAT MARKERS','beatMarkers'],['BEAT OPACITY','beatOpacity'],['BEAT SIZE','beatSize'],['HIT MARKERS','hitMarkers'],['HIT OPACITY','hitOpacity'],['HIT SIZE','hitSize'],['PHASE POINTS','points'],['POINT SIZE','pointSize'],['POINT OPACITY','pointOpacity']]],
 ['COLOR',[['COLOR MODE','colorMode',Object.keys(COLOR_MODES)],['FOREGROUND','foreground'],['BACKGROUND COLOR','backgroundColor'],['GEOMETRY COLOR SOURCE','geometryColorMode',['foreground','custom']],['GEOMETRY COLOR','geometryColor']]],
 ['GEOMETRY',[['VISIBLE','geometry'],['MODE','mode',['polyline','polygon','curve','network']],['OPACITY','geometryOpacity'],['LINE WIDTH','lineWidth'],['NETWORK RANGE','networkRange']]],
 ['TRACE',[['VISIBLE','trace'],['LENGTH · BEATS','traceLength'],['INTERVAL · BEATS','traceInterval'],['OPACITY','traceOpacity'],['DECAY CURVE','traceDecay']]],
 ['GLOW',[['VISIBLE','glow'],['INTENSITY','glowIntensity'],['DECAY · BEATS','glowDecay']]],
 ['RADIAL',[['VISIBLE','radial'],['OPACITY','radialOpacity'],['LINE WIDTH','radialWidth'],['DECAY · BEATS','radialDecay'],['SHAPE','radialShape',['line','curve']]]],
 ['RESONANCE',[['VISIBLE','resonance'],['INTENSITY','resonanceIntensity'],['RADIUS','resonanceRadius'],['BLUR','resonanceBlur'],['DECAY · BEATS','resonanceDecay'],['COLOR MIXING','colorMixing'],['GEOMETRY INFLUENCE','geometryInfluence']]],
 ['TYPOGRAPHY',[['VISIBLE','typography'],['OPACITY','typographyOpacity']]]
];
function updateViewStatus(){
  const active=identifyView(visual);
  for(const id of ['view-preset','debug-preset']) $(id).value=active;
  $('active-preset').textContent=`ACTIVE PRESET · ${active==='custom'?'CUSTOM (from '+basePreset.toUpperCase()+')':active.toUpperCase()}`;
  const count=$('trace-count');if(count)count.textContent=`${traceSampleCount(visual)} SAMPLES · ${visual.traceLength*.5} seconds · no automatic quality changes`;
  applyTypography();
}
function visualControls(){
  $('visual-controls').replaceChildren();
  for(const [name,controls]of visualSections){
    const section=document.createElement('section'),h=document.createElement('h3');h.textContent=name;section.append(h);$('visual-controls').append(section);
    for(const [label,key,options]of controls)makeControl(section,label,key,visual,VIEW_LIMITS[key],options?.map(x=>[x,COLOR_MODES[x]||x.toUpperCase()]),()=>{validateView(visual);updateViewStatus();});
    if(name==='TRACE'){const count=document.createElement('p');count.id='trace-count';section.append(count);}
  }updateViewStatus();
}
function selectView(preset){
  visual=createView(preset);basePreset=preset;visualControls();
}
for(const id of ['view-preset','debug-preset']) {
  for(const [key,value] of Object.entries(VIEW_PRESETS)) {const option=document.createElement('option');option.value=key;option.textContent=value.label;$(id).append(option);}
  const custom=document.createElement('option');custom.value='custom';custom.textContent='CUSTOM';custom.disabled=true;$(id).append(custom);
  $(id).addEventListener('change',()=>selectView($(id).value));
}
$('reset-preset').addEventListener('click',()=>selectView(basePreset));
function updateZoom(){ $('zoom').value=camera.zoom;$('zoom-value').textContent=`${Math.round(camera.zoom*100)}%`; }
function resetView(){camera={...CAMERA_DEFAULTS};selectView('structure');updateZoom();}
$('reset-view').addEventListener('click',resetView);
$('zoom').addEventListener('input',()=>{camera=zoomCamera(camera,Number($('zoom').value)/camera.zoom);updateZoom();});
$('zoom-in').addEventListener('click',()=>{camera=zoomCamera(camera,1.25);updateZoom();});
$('zoom-out').addEventListener('click',()=>{camera=zoomCamera(camera,.8);updateZoom();});
const canvas=$('canvas'),pointers=new Map();
function localPoint(event){const rect=canvas.getBoundingClientRect();return{x:event.clientX-rect.left-(renderer.center?.x??rect.width/2),y:event.clientY-rect.top-(renderer.center?.y??rect.height/2)};}
function pan(dx,dy){camera.x=Math.max(-10000,Math.min(10000,camera.x+dx));camera.y=Math.max(-10000,Math.min(10000,camera.y+dy));}
canvas.addEventListener('wheel',event=>{event.preventDefault();const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1);camera=zoomCamera(camera,Math.exp(-Math.max(-100,Math.min(100,delta))*.002),localPoint(event));updateZoom();},{passive:false});
canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;canvas.setPointerCapture(event.pointerId);pointers.set(event.pointerId,localPoint(event));canvas.classList.add('dragging');});
canvas.addEventListener('pointermove',event=>{
  if(!pointers.has(event.pointerId))return;
  const before=[...pointers.values()].slice(0,2),old=pointers.get(event.pointerId),next=localPoint(event);pointers.set(event.pointerId,next);
  const after=[...pointers.values()].slice(0,2);
  if(pointers.size===1)pan(next.x-old.x,next.y-old.y);
  else {
    const mid=points=>({x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2}),distance=points=>Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y);
    const a=mid(before),b=mid(after),d=distance(before);
    if(d>0)camera=zoomCamera(camera,Math.max(.01,distance(after))/d,a);
    pan(b.x-a.x,b.y-a.y);
  }updateZoom();
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{pointers.delete(event.pointerId);if(!pointers.size)canvas.classList.remove('dragging');});
canvas.addEventListener('keydown',event=>{
  const moves={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]};
  if(moves[event.key]){event.preventDefault();pan(...moves[event.key]);}
  else if(['+','=','-'].includes(event.key)){event.preventDefault();camera=zoomCamera(camera,event.key==='-'?.8:1.25);updateZoom();}
  else if(event.key==='0'){event.preventDefault();camera={...CAMERA_DEFAULTS};updateZoom();}
});
function soundChanged(){
  testPlayback=experimentalSound(lab?.value(),testSound);
  if(mode==='test'){rings=ringsFor(sound());audio.reset(true);}
  updateTestControls();
}
function seekTest(seconds,preRoll=false){
  if(mode!=='test')return;
  $('test-time').value=seconds;
  if(preRoll)$('time-speed').value=1;
  testAnchor={seconds:preRoll?-.30:seconds,speed:Number($('time-speed').value),at:performance.now()};
  audio.reset();audio.tick();lastUI=0;
}
const lab=setupLab({
  readLegacy:()=>testSound,
  apply(_next,legacy){if(mode==='test'){testSound=legacy;soundChanged();soundControls();}},
  seek:seconds=>seekTest(seconds,seconds===0 && Number($('time-speed').value)===1 && audio.enabled),
  async audition(){
    if(mode!=='test')return;
    if(!audio.enabled||audio.ctx?.state!=='running')await audio.listen();
    if(mode==='test')seekTest(0,true);
  }
});
testPlayback=experimentalSound(lab?.value(),testSound);
function soundControls(){
  $('global-sound').replaceChildren();$('ring-controls').replaceChildren();
  const notes=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const controls=[['ROOT','root',notes.map((n,i)=>[i,n])],['PITCH SET','pitchSet',Object.entries(PITCH_SETS).map(([k,v])=>[k,v.label])],['FILTER · Hz','cutoff'],['FILTER RESONANCE','resonance'],['ENVELOPE · seconds','decay'],['REVERB','reverb'],['DELAY','delay'],['DELAY DIVISION','division',Object.keys(DIVISIONS).map(x=>[x,x])],['FEEDBACK','feedback'],['STEREO SPREAD','spread']];
  for(const [label,key,options]of controls)makeControl($('global-sound'),label,key,testSound,SOUND_LIMITS[key],options,()=>{testSound.root=Number(testSound.root);soundChanged();updatePitchLabels();});
  testSound.rings.forEach((ring,i)=>{
    const container=document.createElement('div');container.className='voice';const h=document.createElement('h4');h.id=`voice-${i}`;container.append(h);$('ring-controls').append(container);
    makeControl(container,'HITS','hits',ring,[0,32,1],null,soundChanged);
    makeControl(container,'WAVEFORM','wave',ring,null,WAVES.map(x=>[x,x]),soundChanged);
    const pitches=[[-1,'AUTO'],...Array.from({length:108},(_,j)=>{const midi=j+24;return [midi,`${notes[midi%12]}${Math.floor(midi/12)-1}`];})];
    makeControl(container,'PITCH','midi',ring,null,pitches,()=>{ring.midi=Number(ring.midi);soundChanged();updatePitchLabels();});
    makeControl(container,'LEVEL','level',ring,[0,1],null,soundChanged);
  });updatePitchLabels();
}
function updatePitchLabels(){lab?.render();ringsFor(testSound).forEach((r,i)=>{$(`voice-${i}`).textContent=`RING ${i+1} · ${r.beats} BEATS · ${audibleFrequency(r.frequency).toFixed(1)} Hz`;$(`voice-${i}`).style.color=r.color;});}
$('all-hits').addEventListener('change',()=>{if(!$('all-hits').checkValidity() || !Number.isFinite($('all-hits').valueAsNumber))return;for(const r of testSound.rings)r.hits=Number($('all-hits').value);soundChanged();soundControls();});
function downloadSettings(data,suffix){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),link=document.createElement('a');
  link.href=url;link.download=`POLYRHYTHMETER-30RINGS-${suffix}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('message').textContent=`Exported version 2 ${suffix}.`;
}
$('export-view').addEventListener('click',()=>downloadSettings(exportViewSettings(visual,camera),'view'));
$('export').addEventListener('click',()=>{
  const testSeconds=mode==='test'?clock().seconds:testAnchor.seconds;
  downloadSettings(exportSettings(visual,camera,{testSound,composition:lab?.value()??null,testTime:{seconds:Math.min(CYCLE_SECONDS,Math.max(0,testSeconds)),speed:testAnchor.speed},volume:audio.volume}),'development');
});
for(const id of ['import','import-view']) $(id).addEventListener('change',async()=>{
  const file=$(id).files[0];if(!file)return;
  try {
    if(file.size>100000)throw Error('Settings file is too large.');
    const json=JSON.parse(await file.text()),data=id==='import-view'?parseViewSettings(json):parseSettings(json);
    // Parsing succeeds in full before anything is mutated. VIEW-only imports do
    // not even touch master volume, the TEST clock or the audio scheduler.
    visual=data.visual;camera=data.camera;
    const identified=identifyView(visual);basePreset=identified==='custom'?'structure':identified;
    if(data.kind==='development') {
      testSound=data.testSound;lab?.load(data.composition);testPlayback=experimentalSound(data.composition,testSound);testAnchor={...data.testTime,at:performance.now()};
      $('test-time').value=data.testTime.seconds;$('time-speed').value=data.testTime.speed;
      $('volume').value=data.volume;$('public-volume').value=data.volume;audio.setVolume(data.volume);
      soundControls();
      // Importing experimental settings in LIVE leaves its running graph intact.
      if(mode==='test')soundChanged();
    }
    visualControls();updateZoom();audioState();lastUI=0;
    $('message').textContent=`Imported ${data.sourceVersion===1?'version 1 (converted to BEATS, OFFSET and original colors)':('version '+data.sourceVersion)}. ${data.kind==='development'?'Development settings loaded; current mode preserved.':'VIEW only; sound and time preserved.'}`;
  }catch(e){$('message').textContent=`Import failed: ${e.message}`;}finally{$(id).value='';}
});
function fullscreenState(){const active=!!document.fullscreenElement||$('app').classList.contains('immersive');$('fullscreen').textContent=active?'EXIT FULLSCREEN':'FULLSCREEN';$('fullscreen').setAttribute('aria-pressed',String(active));updateInsets();}
$('fullscreen').addEventListener('click',async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if($('app').classList.contains('immersive'))$('app').classList.remove('immersive');
    else if($('app').requestFullscreen)await $('app').requestFullscreen();
    else $('app').classList.add('immersive');
  }catch{$('app').classList.toggle('immersive');}fullscreenState();
});
document.addEventListener('fullscreenchange',fullscreenState);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('panel').hidden=true;$('panel-toggle').setAttribute('aria-expanded','false');$('app').classList.remove('immersive');fullscreenState();}});
function draw(now){
  const started=performance.now(),time=clock(),seconds=time.seconds;
  renderer.draw(seconds,visual,rings,sound(),!!document.fullscreenElement||$('app').classList.contains('immersive'),camera);
  frames++;frameMs+=performance.now()-started;
  if(now-lastUI>250 || !lastUI){
    const positive=Math.max(0,seconds),cycleElapsed=positive%CYCLE_SECONDS;
    $('countdown').hidden=seconds>=0;$('countdown-value').textContent=formatDuration(Math.max(0,-seconds));
    $('elapsed-time').textContent=formatDuration(positive);$('elapsed-beats').textContent=(positive*2).toLocaleString('en-US',{minimumFractionDigits:3,maximumFractionDigits:3});
    $('remaining').textContent=formatDuration(CYCLE_SECONDS-cycleElapsed);$('progress').textContent=cycleProgress(positive);
    $('time-readout').textContent=`${mode.toUpperCase()} · ${(positive*2).toFixed(3)} BEATS · ${time.speed}×`;
    $('performance').textContent=`DRAW ${(frameMs/frames).toFixed(1)} ms · ${visual.trace?traceSampleCount(visual):0} traces · DPR ${renderer.dpr} · ${audio.voices.size}/256 voices · ${audio.dropped} dropped`;
    lastUI=now;frames=0;frameMs=0;audioState();if(mode==='test')lab?.update(audio);
  }
  raf=requestAnimationFrame(draw);
}
document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(raf);audio.visibilityChanged();if(!document.hidden){lastUI=0;raf=requestAnimationFrame(draw);}});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);audio.mute();});
window.addEventListener('pageshow',e=>{if(e.persisted){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw);}});
function updateInsets(){
  const rect=$('app').getBoundingClientRect(),nav=$('public-controls').getBoundingClientRect();
  const immersive=!!document.fullscreenElement||$('app').classList.contains('immersive');
  renderer.insets={top:nav.bottom-rect.top+24,bottom:immersive?28:document.querySelector('footer').offsetHeight+40};
}
const layoutObserver=new ResizeObserver(updateInsets);
layoutObserver.observe($('public-controls'));layoutObserver.observe(document.querySelector('footer'));
window.addEventListener('resize',updateInsets);
visualControls();soundControls();modeChanged();updateInsets();raf=requestAnimationFrame(draw);
