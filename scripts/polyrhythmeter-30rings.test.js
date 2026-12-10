const { test } = require('node:test');
const assert = require('node:assert/strict');
const load = async () => ({...await import('../works/2607-5/30rings/core.mjs'),...await import('../works/2607-5/30rings/views.mjs'),...await import('../works/2607-5/30rings/settings.mjs')});
test('30-ring common cycle and JST start are exact',async()=>{
  const m=await load();
  assert.equal(m.COMMON_CYCLE,72201776446800n);
  assert.equal(new Date(m.START_MS).toISOString(),'2026-12-31T15:00:00.000Z');
  assert.equal(m.elapsedSeconds(m.START_MS-1000),-1);
  for(const beats of m.BEATS)assert.equal(m.COMMON_CYCLE%BigInt(beats),0n);
  assert.equal(m.ringsFor(m.LIVE_SOUND).length,30);
});
test('phase and trace reconstruct from an absolute timestamp without playback state',async()=>{
  const m=await load(),now=m.START_MS+123456789;
  const sample=()=>m.traceTimes(m.elapsedSeconds(now),8,8/48).map(t=>m.vertices(t,30,300));
  assert.deepEqual(sample(),sample());
  assert.equal(m.phaseAt(2.5,3),2/3);
  assert.equal(m.phaseAt(-1,3),0);
  assert.deepEqual(m.traceTimes(-1,8,8/48),[]);
  assert(m.traceTimes(.2,8,8/48).every(t=>t>=0));
  assert.equal(m.traceTimes(100,0,1/16).length,0);
  assert.notDeepEqual(m.vertices(120,30,300),m.vertices(121,30,300));
});
test('fractional-hit scheduling has no duplicates or omissions across adjacent windows',async()=>{
  const m=await load();
  for(const hits of [1,7,32]){
    const ring={beats:31,hits,level:1};
    for(const start of [0,12345.678,1e9]){
      const a=m.eventsBetween(ring,start,start+.125),b=m.eventsBetween(ring,start+.125,start+1.25);
      assert.deepEqual([...a,...b],m.eventsBetween(ring,start,start+1.25));
    }
  }
  assert.equal(m.eventsBetween({beats:2,hits:1,level:1},-1,.01)[0].time,0);
  assert.deepEqual(m.eventsBetween({beats:2,hits:0,level:1},0,1),[]);
  assert.deepEqual(m.recentEvents({beats:2,hits:1,level:1},-1,2),[]);
  assert.deepEqual(m.eventsBetween({beats:2,hits:1,level:0},0,1),[]);
});
test('long elapsed time still uses a bounded recent event window',async()=>{
  const m=await load(),ring={beats:2,hits:32,level:1};
  assert(m.recentEvents(ring,1e12,6).length<=193);
  const recent=m.recentEvents(ring,2.125,1);
  assert.equal(recent[0].age,0);
  assert.equal(m.envelope(0,1),0);
  assert(m.envelope(.02,1)>0);
  assert.equal(m.envelope(-.01,1),0);
});
test('cycle percentage retains tiny progress with BigInt arithmetic',async()=>{
  const m=await load();
  assert.equal(m.cycleProgress(0),'0.0000000000000000%');
  assert.notEqual(m.cycleProgress(1),'0.0000000000000000%');
  assert.equal(m.cycleProgress(m.CYCLE_SECONDS),'0.0000000000000000%');
  assert.equal(m.cycleProgress(m.CYCLE_SECONDS/2),'50.0000000000000000%');
});
test('original pitch mapping, waveform cycle and immutable LIVE composition survive TEST edits',async()=>{
  const m=await load(),test=m.clone(m.LIVE_SOUND);
  assert(Math.abs(m.ringFrequency(0,test)-220)<.02);
  assert(m.ringFrequency(29,test)<14080);
  test.rings[0].hits=32;test.root=0;
  assert.equal(m.LIVE_SOUND.rings[0].hits,1);assert.equal(m.LIVE_SOUND.root,9);
  const high=440*2**20,folded=m.audibleFrequency(high);
  assert(folded<=14080);assert(Number.isInteger(Math.log2(high/folded)));
});
test('JSON imports validate atomically and retain all controls',async()=>{
  const m=await load(),data={work:'POLYRHYTHMETER-30RINGS',version:2,kind:'development',visual:m.createView(),testSound:m.clone(m.LIVE_SOUND),testTime:{seconds:120,speed:0},volume:.7};
  assert.deepEqual(m.parseSettings(data).visual,data.visual);
  assert.deepEqual(m.parseSettings(data).testSound,data.testSound);
  for(const mutate of [d=>d.visual.traceInterval=0,d=>d.visual.foreground='bad',d=>d.testSound.feedback=1,d=>d.testSound.rings=[],d=>d.testTime.speed=-1,d=>d.visual.mode='unknown',d=>d.visual.trace='yes',d=>d.testSound.rings[0].hits=.5]){
    const broken=m.clone(data);mutate(broken);assert.throws(()=>m.parseSettings(broken));
  }
});
test('scheduler maps the current absolute position, avoids catch-up, and clears voices on discontinuity',async()=>{
  const m=await load(),{AbsoluteAudio}=await import('../works/2607-5/30rings/audio.mjs');
  const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({connect(){},disconnect(){},gain:param(),frequency:param(),Q:param(),delayTime:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),pan:param()});
  const ctx={currentTime:10,state:'running',sampleRate:8000,createGain:node,createWaveShaper:node,createDynamicsCompressor:node,createBiquadFilter:node,createConvolver:node,createDelay:node,createBuffer:()=>({getChannelData:()=>new Float32Array(10)})};
  const oldDocument=global.document;global.document={hidden:false};
  try{
    let logical=100.93;
    const engine=new AbsoluteAudio(()=>({seconds:logical,speed:1}),()=>m.LIVE_SOUND,()=>{});
    engine.ctx=ctx;engine.enabled=true;
    const scheduled=[];engine.note=(ring,time)=>scheduled.push([ring.index,time]);
    engine.reset();engine.tick();
    assert(scheduled.some(([ring,time])=>ring===0&&Math.abs(time-10.07)<1e-8));
    const count=scheduled.length;engine.tick();assert.equal(scheduled.length,count);
    logical=1e9+.93;ctx.currentTime+=2;engine.tick();
    assert(scheduled.slice(count).every(([,time])=>time>=ctx.currentTime));
    assert(scheduled.length-count<=30);
    global.document.hidden=true;engine.visibilityChanged();assert.equal(engine.graph.length,0);assert.equal(engine.voices.size,0);
    engine.clear();
  }finally{global.document=oldDocument;}
});
test('all four Canvas modes reconstruct identical drawing commands at a frozen time',async()=>{
  const m=await load(),{Renderer}=await import('../works/2607-5/30rings/render.mjs');
  const previous=global.window;global.window={devicePixelRatio:3};
  try{
    for(const mode of ['polygon','polyline','curve','network']){
      const commands=[];
      const context=new Proxy({}, {
        get(target,key){return (...args)=>{for(const n of args)if(typeof n==='number')assert(Number.isFinite(n));commands.push([key,...args]);if(key==='createRadialGradient')return{addColorStop(...a){commands.push(['colorStop',...a]);}};};},
        set(target,key,value){commands.push(['set',key,value]);return true;}
      });
      const canvas={clientWidth:412,clientHeight:968,getContext:()=>context};
      const renderer=new Renderer(canvas),visual={...m.createView('synthesis'),mode};
      renderer.draw(120.25,visual,m.ringsFor(m.LIVE_SOUND),m.LIVE_SOUND,false);
      const first=JSON.stringify(commands);commands.length=0;
      renderer.draw(120.25,visual,m.ringsFor(m.LIVE_SOUND),m.LIVE_SOUND,false);
      assert.equal(JSON.stringify(commands),first);
      assert.equal(canvas.width,824); // DPR is capped at 2 for bounded fill cost.
      assert(commands.some(x=>x[0]==='createRadialGradient'));
    }
  }finally{global.window=previous;}
});
test('proportional radii give equal tangential speed and do not rescale hidden rings',async()=>{
  const m=await load(),radius=310;
  const all=m.vertices(12.3,30,radius),subset=m.vertices(12.3,5,radius);
  assert.deepEqual(subset,all.slice(0,5));
  assert.equal(all[0].r,20);assert.equal(all[29].r,310);
  const speeds=m.BEATS.map(b=>m.ringRadius(b,radius)*Math.PI*2/(b*m.BEAT_SECONDS));
  for(const speed of speeds)assert(Math.abs(speed-speeds[0])<1e-10);
  assert.equal(m.vertices(0,30,radius)[0].y,-20);
  assert(m.vertices(.1,30,radius)[0].x>0);
  assert(Math.abs(m.ringRadius(2,radius,'offset')-radius*(.24+.76/30))<1e-10);
});
test('all six presets have the specified independent layers and immutable definitions',async()=>{
  const m=await load(),layers=['geometry','trace','glow','radial','resonance'];
  const expected={structure:[false,false,false,false,false],geometry:[true,false,false,false,false],trace:[true,true,false,false,false],chromatic:[false,false,true,false,false],resonance:[false,false,false,false,true],synthesis:[true,true,true,true,true]};
  for(const [key,flags] of Object.entries(expected)){
    const v=m.createView(key);assert.deepEqual(layers.map(l=>v[l]),flags);
    assert(v.orbit&&v.points&&v.hitMarkers&&!v.beatMarkers);
    assert.equal(v.radiusMode,'proportional');assert.equal(m.identifyView(v),key);
    assert.equal(v.colorMode,['chromatic','synthesis'].includes(key)?'ringIndex':'monochrome');
    v.ringWidth=1;assert.equal(m.identifyView(v),'custom');assert.equal(m.createView(key).ringWidth,.5);
  }
});
test('TRACE uses 496 deterministic beat samples over 15.5 seconds',async()=>{
  const m=await load(),v=m.createView('trace');
  const times=m.traceTimes(100,v.traceLength,v.traceInterval);
  assert.equal(times.length,496);assert.equal(times[0],99.96875);assert.equal(times.at(-1),84.5);
  assert.deepEqual(m.traceTimes(100,31,1/16),times);
  assert.equal(m.traceTimes(0,31,1/16).length,0);
  assert.equal(m.traceTimes(.03125,31,1/16).at(-1),0);
  assert.equal(m.beatsToSeconds(v.glowDecay),.5);assert.equal(m.beatsToSeconds(v.radialDecay),.5);assert.equal(m.beatsToSeconds(v.resonanceDecay),1);
  assert.throws(()=>m.validateView({...v,traceInterval:1/1000}));
  assert.throws(()=>m.validateView({...v,traceLength:NaN}));
});
test('color modes are deterministic, octave invariant for pitch class, and monochrome throughout',async()=>{
  const m=await load(),rings=m.ringsFor(m.LIVE_SOUND),v=m.createView();
  assert(rings.every(r=>m.ringColor(r,v)==='#222222'));
  assert.equal(m.geometryColor(v),'#222222');
  v.colorMode='pitchClass';
  assert.equal(m.ringColor(rings[0],v),m.ringColor({...rings[0],frequency:rings[0].frequency*2},v));
  for(const mode of Object.keys(m.COLOR_MODES)){
    v.colorMode=mode;
    for(const ring of rings)assert.match(m.ringColor(ring,v),/^#[0-9a-f]{6}$/i);
  }
  v.colorMode='ringIndex';assert.equal(m.ringColor(rings[0],v),rings[0].color);
});
test('version 1 migration preserves legacy sampling, colors, radii, composition and decay seconds',async()=>{
  const fs=require('node:fs'),m=await load();
  const old=JSON.parse(fs.readFileSync('docs/archive/POLYRHYTHMETER-30RINGS-prototype01-defaults.json'));
  old.visual.traceDuration=7.25;old.visual.traceSamples=157;old.visual.radialDecay=.72;old.visual.color='#654321';
  old.testSound.rings[4].hits=7;
  const result=m.parseSettings(old),v=result.visual;
  assert.equal(v.radiusMode,'offset');assert.equal(v.colorMode,'ringIndex');assert(v.beatMarkers&&v.hitMarkers);
  assert.equal(v.geometryColor,'#654321');assert.equal(v.mode,'polygon');
  assert.equal(v.traceLength,14.5);assert.equal(m.traceSampleCount(v),157);
  assert.equal(m.beatsToSeconds(v.radialDecay),.72);assert.equal(m.beatsToSeconds(v.glowDecay),.55);
  assert.equal(m.traceTimes(120,v.traceLength,v.traceInterval).at(-1),112.75);
  assert.deepEqual(result.testSound,old.testSound);
  const roundtrip=m.parseSettings(m.exportSettings(v,result.camera,result));
  assert.deepEqual(roundtrip.visual,v);assert.deepEqual(roundtrip.testSound,result.testSound);
  assert.throws(()=>m.parseSettings({...old,visual:{...old.visual,traceSamples:201}}));
});
test('view exports contain no sound/time/volume and preserve framing without scale changes',async()=>{
  const m=await load(),v=m.createView('trace'),camera={zoom:2,x:120,y:-40};
  const data=m.exportViewSettings(v,camera);
  assert.equal(data.version,2);assert.equal(data.kind,'view');
  for(const key of ['testSound','testTime','volume'])assert.equal(data[key],undefined);
  assert.deepEqual(m.parseSettings(data).camera,camera);
  assert.deepEqual(m.parseViewSettings(data).visual,v);
  const point={x:100,y:80},zoomed=m.zoomCamera(camera,2,point);
  assert(Math.abs((point.x-camera.x)/camera.zoom-(point.x-zoomed.x)/zoomed.zoom)<1e-10);
  assert.equal(m.zoomCamera(camera,100).zoom,8);assert.equal(m.zoomCamera(camera,.001).zoom,.25);
});
test('STRUCTURE renders only monochrome rings, hit markers and phase points; markers remain independent',async()=>{
  const m=await load(),{Renderer}=await import('../works/2607-5/30rings/render.mjs');
  const previous=global.window;global.window={devicePixelRatio:1};
  try{
    const commands=[];const context=new Proxy({}, {get:(_,key)=>(...args)=>{commands.push([key,...args]);return {addColorStop(){}};},set:(_,key,value)=>{commands.push(['set',key,value]);return true;}});
    const r=new Renderer({clientWidth:1200,clientHeight:900,getContext:()=>context});
    const draw=v=>{commands.length=0;r.draw(120.25,v,m.ringsFor(m.LIVE_SOUND),m.LIVE_SOUND,false);return commands.slice();};
    const structure=draw(m.createView());
    assert.equal(structure.filter(c=>c[0]==='arc').length,90);
    assert(!structure.some(c=>['lineTo','createRadialGradient'].includes(c[0])));
    assert(structure.filter(c=>c[0]==='set'&&['strokeStyle','fillStyle'].includes(c[1])).every(c=>['#222222','#f2f2f2'].includes(c[2])));
    assert.equal(draw({...m.createView(),orbit:false,points:false}).filter(c=>c[0]==='arc').length,30);
    assert(draw({...m.createView(),orbit:false,hitMarkers:false,points:false,beatMarkers:true}).some(c=>c[0]==='lineTo'));
  }finally{global.window=previous;}
});
test('actual VIEW handlers, reset, pan/zoom and VIEW import never reset sound or the TEST timeline',async()=>{
  const m=await load(),{AbsoluteAudio}=await import('../works/2607-5/30rings/audio.mjs'),{Renderer}=await import('../works/2607-5/30rings/render.mjs');
  const ids=new Map(),elements=[];
  class Element {
    constructor(){this.children=[];this.handlers={};this.style={};this.dataset={};this.attrs={};this._value='';this.offsetHeight=100;this.clientWidth=1200;this.clientHeight=900;const names=new Set();this.classList={add:n=>names.add(n),remove:n=>names.delete(n),contains:n=>names.has(n),toggle(n){names.has(n)?names.delete(n):names.add(n);}};elements.push(this);}
    set id(v){this._id=v;ids.set(v,this);}get id(){return this._id;}
    set value(v){this._value=String(v);}get value(){return this._value;}get valueAsNumber(){return Number(this.value);}
    append(...e){this.children.push(...e);}replaceChildren(...e){this.children=e;}
    setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);}
    async fire(k,event={}){for(const fn of this.handlers[k]??[])await fn({preventDefault(){},...event});}
    checkValidity(){return true;}getContext(){return {};}getBoundingClientRect(){return {left:0,top:0,bottom:80,width:1200,height:900};}
    setPointerCapture(){}click(){return this.fire('click');}
  }
  const html=require('node:fs').readFileSync('works/2607-5/POLYRHYTHMETER-30RINGS.html','utf8');
  for(const [,id]of html.matchAll(/id="([^"]+)"/g)){const e=new Element();e.id=id;}
  const footer=new Element(),body=new Element();
  const doc={body,hidden:false,fullscreenElement:null,getElementById:id=>ids.get(id),createElement:()=>new Element(),querySelector:()=>footer,querySelectorAll:()=>[],addEventListener(){}};
  const globals=['document','window','ResizeObserver','requestAnimationFrame','cancelAnimationFrame'];
  const saved=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(global,k)]));
  const oldReset=AbsoluteAudio.prototype.reset,oldDraw=Renderer.prototype.draw;
  let resets=0,frame,snapshot;
  try {
    global.document=doc;global.window={addEventListener(){}};global.ResizeObserver=class{observe(){}};
    global.requestAnimationFrame=fn=>{frame=fn;return 1;};global.cancelAnimationFrame=()=>{};
    AbsoluteAudio.prototype.reset=function(){resets++;};
    Renderer.prototype.draw=function(seconds,view,rings,sound,immersive,camera){snapshot={seconds,view:m.clone(view),rings:m.clone(rings),sound:m.clone(sound),camera:m.clone(camera)};};
    await import('../works/2607-5/30rings/app.mjs');
    const $=id=>ids.get(id),draw=()=>frame(1000);
    draw();assert.equal(m.identifyView(snapshot.view),'structure');
    $('test-time').value=42.75;$('time-speed').value=0;$('time-mode').value='test';await $('time-mode').fire('change');draw();
    await $('save-a').click();
    $('composition-preset').value='subharmonic';await $('composition-preset').fire('change');draw();
    assert.equal(snapshot.seconds,42.75);assert.equal(snapshot.rings[0].frequency,1760);
    await $('save-b').click();await $('recall-a').click();draw();
    assert.equal(snapshot.sound.composition.pitch,'pentatonic');assert.equal(snapshot.seconds,42.75);
    await $('recall-b').click();draw();
    assert.equal(snapshot.sound.composition.pitch,'subharmonic');assert.equal(snapshot.seconds,42.75);
    const baseline=m.clone(snapshot),resetCount=resets;
    for(const key of Object.keys(m.VIEW_PRESETS)){
      $('view-preset').value=key;await $('view-preset').fire('change');draw();
      assert.equal(snapshot.seconds,42.75);assert.deepEqual(snapshot.sound,baseline.sound);assert.deepEqual(snapshot.rings,baseline.rings);assert.equal(resets,resetCount);
    }
    const width=elements.findLast(e=>e.dataset.setting==='ringWidth');width.value=1;await width.fire('input');draw();
    assert.equal($('view-preset').value,'custom');
    await $('zoom-in').click();await $('canvas').fire('pointerdown',{button:0,pointerId:1,clientX:100,clientY:100});
    await $('canvas').fire('pointermove',{pointerId:1,clientX:140,clientY:120});await $('canvas').fire('pointerup',{pointerId:1});draw();
    assert(snapshot.camera.zoom>1);assert.notEqual(snapshot.camera.x,0);
    await $('reset-view').click();draw();assert.deepEqual(snapshot.camera,m.CAMERA_DEFAULTS);assert.equal(m.identifyView(snapshot.view),'structure');
    const viewData=m.exportViewSettings({...m.createView('trace'),traceInterval:.125},{zoom:1.5,x:3,y:5});
    $('import-view').files=[{size:100,text:async()=>JSON.stringify({...viewData,testTime:{seconds:0,speed:1},volume:0,testSound:{}})}];
    await $('import-view').fire('change');draw();assert.equal(snapshot.seconds,42.75);assert.deepEqual(snapshot.sound,baseline.sound);assert.equal(snapshot.camera.zoom,1.5);assert.equal(snapshot.view.traceInterval,.125);assert.equal(resets,resetCount);
    const valid=m.clone(snapshot);$('import-view').files=[{size:100,text:async()=>JSON.stringify({...viewData,visual:{traceInterval:0}})}];
    await $('import-view').fire('change');draw();assert.deepEqual(snapshot,valid);assert.match($('message').textContent,/Import failed/);
    // Imported TEST composition must not rebuild LIVE's sound graph.
    $('time-mode').value='live';await $('time-mode').fire('change');const liveResets=resets;
    const development={testSound:m.clone(m.LIVE_SOUND),testTime:{seconds:12,speed:0},volume:.2};development.testSound.rings[0].hits=12;
    $('import').files=[{size:100,text:async()=>JSON.stringify(m.exportSettings(m.createView('geometry'),m.CAMERA_DEFAULTS,development))}];
    await $('import').fire('change');draw();assert.equal(resets,liveResets);assert.deepEqual(snapshot.sound,m.LIVE_SOUND);assert.equal($('time-mode').value,'live');
  }finally{
    AbsoluteAudio.prototype.reset=oldReset;Renderer.prototype.draw=oldDraw;
    for(const k of globals){if(saved[k])Object.defineProperty(global,k,saved[k]);else delete global[k];}
  }
});

test('composition presets preserve event periods and define exact frequencies',async()=>{
  const m=await load();
  const {preset,experimentalSound,pitchTable}=await import('../works/2607-5/30rings/composition.mjs');
  for(const name of ['pentatonic','harmonic','subharmonic','equal','single']){
    const settings=preset(name),sound=experimentalSound(settings),rows=pitchTable(sound);
    assert.equal(rows.length,30);
    assert(rows.every(r=>r.waveform==='sine'&&r.hits===1&&r.gain===1));
    assert.equal(sound.decay,.2578125);
    for(const ring of m.ringsFor(sound))assert.deepEqual(m.eventsBetween(ring,-.1,.01).map(e=>e.time),[0]);
    if(name==='harmonic'||name==='subharmonic'){
      assert.equal(new Set(rows.map(r=>r.frequencyHz)).size,30);
      for(const row of rows){
        if(name==='harmonic')assert.equal(row.frequencyHz,55*row.beats);
        else assert(Math.abs(row.frequencyHz*row.periodSeconds-1760)<1e-10);
      }
    }
    if(name==='equal') assert.equal(rows.at(-1).frequencyHz,1760);
  }
  assert.equal(m.BEATS.reduce((n,b)=>n+Number(m.COMMON_CYCLE%BigInt(b)),0),0);
});

test('composition, development and score formats restore rule-based and legacy settings',async()=>{
  const m=await load();
  const {preset,experimentalSound,pitchTable,validateComposition}=await import('../works/2607-5/30rings/composition.mjs');
  const {scoreDraft,scoreText,pitchCsv}=await import('../works/2607-5/30rings/score.mjs');
  const {parseComposition,exportComposition}=await import('../works/2607-5/30rings/settings.mjs');
  const c=preset('subharmonic'), legacy=m.clone(m.LIVE_SOUND);
  legacy.decay=.12;legacy.rings[4].hits=9;
  const file=exportComposition(c,legacy);
  assert.deepEqual(parseComposition(file).composition,c);
  const development=m.exportSettings(m.createView(),{zoom:1,x:0,y:0},{composition:c,testSound:legacy,testTime:{seconds:120,speed:1},volume:.7});
  assert.equal(development.version,3);
  assert.deepEqual(m.parseSettings(development).composition,c);
  const old={...development,version:2};
  assert.equal(m.parseSettings(old).composition,null);
  assert.equal(m.parseSettings(old).testSound.decay,.12);
  assert.equal(m.parseSettings(old).testSound.rings[4].hits,9);
  const sound=experimentalSound(c),score=scoreDraft(sound);
  assert.deepEqual(score.rings,pitchTable(sound));
  assert.deepEqual(parseComposition(score).composition,c);
  assert(scoreText(score).endsWith(pitchCsv(score.rings)));
  assert.equal(parseComposition(scoreDraft(legacy)).testSound.decay,.12);
  assert.throws(()=>validateComposition({...c,feedback:1}));
});

test('reverb RT60 and feedback loops have the prescribed decay and bounded graph size',async()=>{
  const {makeImpulse,buildAcoustics,rt60Amplitude}=await import('../works/2607-5/30rings/acoustics.mjs');
  const {preset}=await import('../works/2607-5/30rings/composition.mjs');
  assert.equal(rt60Amplitude(2,2),.001);
  const ctx={sampleRate:8000, createBuffer:(channels,n)=>{
    const data=Array.from({length:channels},()=>new Float32Array(n));
    return {getChannelData:i=>data[i]};
  }};
  const a=makeImpulse(ctx,2),b=makeImpulse(ctx,2);
  assert.deepEqual(a.getChannelData(0),b.getChannelData(0));
  const node=()=>({gain:{value:0},delayTime:{value:0},connect(){}});
  Object.assign(ctx,{createGain:node,createDelay:node,createConvolver:node});
  const c=preset('harmonic');
  for(const [mode,size] of [['dry',0],['common',2],['delay',3],['periodic',91]]){
    const nodes=[];
    const send=buildAcoustics(ctx,n=>{nodes.push(n);return n;},node(),{...c,acoustic:mode,delayBeats:31});
    assert.equal(nodes.length,size);
    assert.equal(Boolean(send(29)),mode!=='dry');
    if(mode==='delay')assert.equal(send(0).delayTime.value,15.5);
  }
});

test('the absolute scheduler plays all thirty exact sine frequencies at beat zero',async()=>{
  const { AbsoluteAudio }=await import('../works/2607-5/30rings/audio.mjs');
  const { experimentalSound,preset }=await import('../works/2607-5/30rings/composition.mjs');
  const settings=experimentalSound({...preset('subharmonic'),acoustic:'dry'});
  const scheduled=[];
  const parameter=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>({gain:parameter(),frequency:parameter(),Q:parameter(),threshold:parameter(),knee:parameter(),
    ratio:parameter(),attack:parameter(),release:parameter(),pan:parameter(),connect(){},disconnect(){}});
  const engine=new AbsoluteAudio(()=>({seconds:-.04,speed:1}),()=>settings,()=>{});
  engine.enabled=true;
  engine.ctx={sampleRate:44100,state:'running',currentTime:2,createGain:node,createWaveShaper:node,
    createDynamicsCompressor:node,createBiquadFilter:node,createStereoPanner:node,
    createOscillator(){
      return {...node(),start(time){scheduled.push({time,hz:this.frequency.value,type:this.type});},stop(){}};
    }};
  const original=global.document;global.document={hidden:false};
  try{
    engine.reset();engine.tick();
    assert.equal(scheduled.length,30);
    scheduled.forEach((event,i)=>assert.deepEqual(event,{time:2.04,hz:3520/(i+2),type:'sine'}));
    engine.tick();assert.equal(scheduled.length,30);
    engine.clear();assert.equal(engine.voices.size,0);assert.equal(engine.graph.length,0);
  }finally{global.document=original;}
});
