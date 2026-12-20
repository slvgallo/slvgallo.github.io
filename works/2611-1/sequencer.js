(function(){
  "use strict";

  const antilogTable = [64830,64132,63441,62757,62081,61413,60751,60097,59449,58809,58176,57549,56929,56316,55709,55109,
    54515,53928,53347,52773,52204,51642,51085,50535,49991,49452,48920,48393,47871,47356,46846,46341,
    45842,45348,44859,44376,43898,43425,42958,42495,42037,41584,41136,40693,40255,39821,39392,38968,
    38548,38133,37722,37316,36914,36516,36123,35734,35349,34968,34591,34219,33850,33486,33125,32768];

  const midiTable = [
    0,18,19,20,22,23,24,26,27,29,31,32,
    34,36,38,41,43,46,48,51,54,58,61,65,
    69,73,77,82,86,92,97,103,109,115,122,129,
    137,145,154,163,173,183,194,206,218,231,244,259,
    274,291,308,326,346,366,388,411,435,461,489,518,
    549,581,616,652,691,732,776,822,871,923,978,1036,
    1097,1163,1232,1305,1383,1465,1552,1644,1742,1845,1955,2071,
    2195,2325,2463,2610,2765,2930,3104,3288,3484,3691,3910,4143,
    4389,4650,4927,5220,5530,5859,6207,6577,6968,7382,7821,8286,
    8779,9301,9854,10440,11060,11718,12415,13153,13935,14764,15642,16572,
    17557,18601,19708,20879,22121,23436,24830,26306
  ];

  const SCALES = [
    { id: 'minor-pent', name: 'Minor Pentatonic', intervals: [3,2,2,3,2] },
    { id: 'hirajoshi',  name: 'Hirajoshi',           intervals: [2,1,4,1,4] },
    { id: 'major-pent', name: 'Major Pentatonic', intervals: [2,2,3,2,3] },
    { id: 'ryukyu',     name: 'Ryukyu',             intervals: [4,1,2,4,1] },
    { id: 'whole-tone', name: 'Whole Tone',       intervals: [2,2,2,2,2,2] }
  ];
  const SCALE_NAMES = SCALES.map(s => s.name);

  function scaleNote(input, scaleIdx){
    const scale = SCALES[scaleIdx] || SCALES[0];
    const maxNote = 108;
    let count = 1, note = 0, intervalIndex = 0;
    while (note + scale.intervals[intervalIndex % scale.intervals.length] <= maxNote){
      note += scale.intervals[intervalIndex % scale.intervals.length];
      intervalIndex++;
      count++;
    }
    const degree = Math.min(count - 1, Math.floor(Math.max(0, Math.min(1023, input)) * count / 1024));
    note = 0;
    for (let i = 0; i < degree; i++) note += scale.intervals[i % scale.intervals.length];
    return note;
  }
  function noteToPhaseInc(note){
    let idx = note;
    if (idx >= midiTable.length) idx = midiTable.length - 1;
    if (idx < 0) idx = 0;
    return midiTable[idx];
  }

  // Auduino timer rate; resampled for browser output.
  const ORIGINAL_FS = 16000000 / 510;
  let audioCtx = null, outputGain = null, suspendPending = null;
  let stopping = false, stopTimer = null, transportVersion = 0;
  let resamplePhase = 0, heldSample = 0;
  let syncPhaseAcc = 0, syncPhaseInc = 0;
  let grainPhaseAcc = 0, grainPhaseInc = 0, grainAmp = 0, grainDecay = 256;
  let grain2PhaseAcc = 0, grain2PhaseInc = 0, grain2Amp = 0, grain2Decay = 256;
  let decayRemainder1 = 0, decayRemainder2 = 0;
  let densityDivider = 1, densityCounter = 0, melodyDC = 0;
  let stepOnFlag = true, samplesLeft = 0;
  let gateSamplesLeft = 65535, fullGate = true;

  function triangleUnsigned(phase){
    let value = (phase >> 7) & 255;
    if (phase & 0x8000) value = (~value) & 255;
    return value;
  }
  function resetMelody(){
    syncPhaseAcc = grainPhaseAcc = grain2PhaseAcc = 0;
    grainAmp = grain2Amp = 0;
    decayRemainder1 = decayRemainder2 = 0;
    densityCounter = melodyDC = 0;
  }
  function enterStep(){
    activeScale = state.scale;
    pushSync(); pushStepOn();

    samplesLeft = Math.round(tempoToMs(state.tempo) * ORIGINAL_FS / 1000);
    fullGate = state.noteLength === 1023;
    gateSamplesLeft = Math.max(1, Math.floor(samplesLeft * (1023 + state.noteLength * 9) / 10230));
  }
  function renderMelodyPwm(){
    syncPhaseAcc = (syncPhaseAcc + syncPhaseInc) & 65535;
    if (syncPhaseAcc < syncPhaseInc && stepOnFlag && gateSamplesLeft > 0){
      if (densityCounter === 0){
        grainPhaseAcc = grain2PhaseAcc = 0;
        grainAmp = grain2Amp = 0x7fff;
        decayRemainder1 = decayRemainder2 = 0;
        densityCounter = densityDivider;
      }
      densityCounter--;
    }
    grainPhaseAcc = (grainPhaseAcc + grainPhaseInc) & 65535;
    grain2PhaseAcc = (grain2PhaseAcc + grain2PhaseInc) & 65535;
    let output = triangleUnsigned(grainPhaseAcc) * (grainAmp >> 8);
    output += triangleUnsigned(grain2PhaseAcc) * (grain2Amp >> 8);

    // Q8 decay preserves fractional rates.
    const d1 = (grainAmp >> 8) * grainDecay + decayRemainder1;
    const d2 = (grain2Amp >> 8) * grain2Decay + decayRemainder2;
    grainAmp -= d1 >> 8; decayRemainder1 = d1 & 255;
    grain2Amp -= d2 >> 8; decayRemainder2 = d2 & 255;
    return Math.min(255, output >> 9);
  }
  function renderSample(){
    if (!playing && !stopping) return 0;
    if (samplesLeft <= 0){
      state.currentStep = (state.currentStep + 1) & 7;
      enterStep();
    }
    samplesLeft--;
    const pwm = renderMelodyPwm();

    // DC removal and a 64-sample release prevent clicks.
    melodyDC += ((pwm << 8) - melodyDC) >> 9;
    let melody = stepOnFlag && gateSamplesLeft > 0 ? pwm - (melodyDC >> 8) : 0;

    if (!fullGate) melody = (melody * Math.min(64, gateSamplesLeft)) >> 6;
    if (gateSamplesLeft > 0 && --gateSamplesLeft === 0 && !fullGate){
      grainAmp = grain2Amp = melodyDC = densityCounter = 0;
    }

    const mix = melody * 2 * (state.volume >> 2);
    return Math.max(-128, Math.min(127, mix >> 10));
  }
  function audioTick(e){
    const out = e.outputBuffer.getChannelData(0);
    const ratio = ORIGINAL_FS / audioCtx.sampleRate;
    for (let i = 0; i < out.length; i++){
      resamplePhase += ratio;
      while (resamplePhase >= 1){
        heldSample = renderSample();
        resamplePhase--;
      }
      out[i] = playing || stopping ? heldSample / 128 : 0;
    }
  }
  async function ensureAudio(){
    if (!audioCtx){
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('Audio playback is not supported in this browser.');
      const ctx = new Context();
      try {
        const node = ctx.createScriptProcessor(1024, 0, 1);
        node.onaudioprocess = audioTick;
        outputGain = ctx.createGain();
        node.connect(outputGain);
        outputGain.connect(ctx.destination);
        audioCtx = ctx;
        pushGrain1(); pushGrain2();
      } catch (error){
        await ctx.close();
        throw error;
      }
    }
    if (suspendPending) await suspendPending;
    if (audioCtx.state === 'suspended') await audioCtx.resume();
  }
  function mapPhaseInc(input){ return antilogTable[input & 63] >> (input >> 6); }
  function clampPot(v){ return Math.max(0, Math.min(1023, Math.round(v))); }
  function grainIncrement(v){

    return mapPhaseInc(465 - Math.floor(clampPot(v) * 405 / 1023)) >> 1;
  }
  function knobToGrainFreq(v){ return grainIncrement(v) * ORIGINAL_FS / 65536; }
  function decayRate(v){

    return mapPhaseInc(639 - Math.floor(clampPot(v) * 448 / 1023));
  }
  function densityTarget(v){

    return mapPhaseInc(576 - Math.floor(clampPot(v) * 512 / 1023)) >> 1;
  }
  function pushDensity(){
    densityDivider = Math.max(1, Math.ceil(syncPhaseInc / Math.max(1, densityTarget(state.grain))));
    densityCounter = Math.min(densityCounter, densityDivider - 1);
  }
  function pushSync(){
    syncPhaseInc = noteToPhaseInc(scaleNote(state.steps[state.currentStep], activeScale));
    pushDensity();
    if (!syncPhaseInc) grainAmp = grain2Amp = 0;
  }
  function pushStepOn(){
    stepOnFlag = !!state.stepsOn[state.currentStep];
    if (!stepOnFlag){
      grainAmp = grain2Amp = melodyDC = 0;
      densityCounter = 0;
    }
  }
  function pushGrain1(){
    grainPhaseInc = grainIncrement(state.g1pitch);
    grainDecay = decayRate(state.g1decay);
  }
  function pushGrain2(){
    grain2PhaseInc = grainIncrement(state.g2pitch);
    grain2Decay = decayRate(state.g2decay);
  }

  function tempoToBpm(v){ return 58 + Math.round(clampPot(v) * 370 / 1023); }
  function bpmToTempo(bpm){ return Math.round((Math.max(58, Math.min(428, Math.round(bpm))) - 58) * 1023 / 370); }
  function tempoToMs(v){ return 30000 / tempoToBpm(v); }

  const DEFAULTS = {
    steps: [180,420,300,620,180,760,420,900],
    stepsOn: [true,true,true,true,true,true,true,true],
    scale: 2,
    tempo: 171,
    grain: 1023,
    g1pitch: 300, g1decay: 500,
    g2pitch: 700, g2decay: 300,
    volume: 700,
    noteLength: 1023,
  };
  let state = loadState();
  let activeScale = state.scale;
  function loadState(){
    try {
      const raw = localStorage.getItem('auduino-web-state');
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = JSON.parse(JSON.stringify(DEFAULTS));
        const number = (v, fallback, max = 1023) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : fallback;
        for (const key of Object.keys(DEFAULTS)){
          const fallback = DEFAULTS[key];
          const value = parsed && parsed[key];
          if (Array.isArray(fallback)){
            merged[key] = fallback.map((item, i) => {
              const saved = Array.isArray(value) ? value[i] : undefined;
              return typeof item === 'boolean' ? (typeof saved === 'boolean' ? saved : item) : number(saved, item);
            });
          } else merged[key] = number(value, fallback, key === 'scale' ? SCALES.length - 1 : 1023);
        }

        // Preserve older saved scale and tempo settings.
        if (parsed && typeof parsed.scaleId === 'string'){
          const index = SCALES.findIndex(scale => scale.id === parsed.scaleId);
          const previousModes = {
            minor: 0, dorian: 0, mixolydian: 2, major: 2, lydian: 4,
            'mixo-pent': 2, 'major-b-pent': 2, 'lydian-b-pent': 4
          };
          merged.scale = index >= 0 ? index : (Object.prototype.hasOwnProperty.call(previousModes, parsed.scaleId)
            ? previousModes[parsed.scaleId] : DEFAULTS.scale);
        } else {

          const legacy = [2,2,0,4,2,2,0,0,1,1,1,0,4,1,1,3,2];
          merged.scale = parsed && Number.isInteger(parsed.scale) && parsed.scale >= 0 && parsed.scale < legacy.length
            ? legacy[parsed.scale] : DEFAULTS.scale;
        }

        if (parsed && parsed.tempoUnit !== 'bpm' && typeof parsed.tempo === 'number' && Number.isFinite(parsed.tempo)){
          merged.tempo = bpmToTempo(30000 / (520 - Math.floor(clampPot(parsed.tempo) * 450 / 1023)));
        }
        return merged;
      }
    } catch(e) {  }
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
  function saveState(){
    const saved = Object.fromEntries(Object.keys(DEFAULTS).map(key => [key, state[key]]));
    saved.tempoUnit = 'bpm';
    saved.scaleId = SCALES[state.scale].id;
    try { localStorage.setItem('auduino-web-state', JSON.stringify(saved)); } catch(e) {  }
  }
  state.currentStep = 0;

  function createKnob({label, min, max, value, formatValue, discrete, keyStep, nextValue, onChange}){
    const wrap = document.createElement('div');
    wrap.className = 'knob-wrap';

    const dial = document.createElement('div');
    dial.className = 'knob-dial';
    dial.tabIndex = 0;
    dial.setAttribute('role','slider');
    dial.setAttribute('aria-label', label);
    dial.setAttribute('aria-valuemin', min);
    dial.setAttribute('aria-valuemax', max);

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox','0 0 64 64');

    const track = document.createElementNS(svgNS,'circle');
    track.setAttribute('cx',32); track.setAttribute('cy',32); track.setAttribute('r',31);
    track.setAttribute('fill','transparent');

    const pointer = document.createElementNS(svgNS,'circle');
    pointer.setAttribute('cx',32); pointer.setAttribute('cy',9);
    pointer.setAttribute('r',2.2);
    pointer.setAttribute('fill','#41463e');

    svg.appendChild(track); svg.appendChild(pointer);
    dial.appendChild(svg);

    wrap.appendChild(dial);
    const labelEl = document.createElement('span');
    labelEl.className = 'knob-label';
    labelEl.textContent = label;
    labelEl.setAttribute('aria-hidden', 'true');
    wrap.appendChild(labelEl);
    const valueEl = document.createElement('span');
    valueEl.className = 'knob-value';
    valueEl.setAttribute('aria-hidden', 'true');
    wrap.appendChild(valueEl);

    let current = value;
    const inputStep = keyStep || (discrete ? 1 : Math.max(1, Math.round((max-min)/100)));
    function angleFor(v){
      const t = (v - min) / (max - min);
      return -135 + t * 270;
    }
    function render(){
      const a = angleFor(current);
      dial.dataset.angle = a;
      pointer.setAttribute('transform', 'rotate(' + a + ' 32 32)');
      dial.setAttribute('aria-valuenow', Math.round(current));
      const valueText = String(formatValue ? formatValue(current) : Math.round(current));
      dial.setAttribute('aria-valuetext', valueText);
      valueEl.textContent = valueText;
    }
    function setValue(v){
      v = Math.min(max, Math.max(min, v));
      v = Math.round(v);
      current = v;
      render();
      if (onChange) onChange(current);
    }

    let dragStartY = 0, dragStartVal = 0, dragging = false;
    function endDrag(){
      dragging = false;
    }
    dial.addEventListener('pointerdown', (e) => {
      dragging = true; dragStartY = e.clientY; dragStartVal = current;
      try { dial.setPointerCapture(e.pointerId); } catch(err) {  }
    });
    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = dragStartY - e.clientY;
      const range = max - min;
      const sensitivity = discrete ? 32 * range : 160;
      const delta = (dy / sensitivity) * range;
      setValue(dragStartVal + delta);
    });
    dial.addEventListener('pointerup', (e) => {
      try { dial.releasePointerCapture(e.pointerId); } catch(err) {  }
      endDrag();
    });
    dial.addEventListener('pointercancel', endDrag);
    dial.addEventListener('lostpointercapture', endDrag);

    // Clear dragging even when pointer capture is lost.
    window.addEventListener('pointerup', endDrag, {passive:true});
    window.addEventListener('pointercancel', endDrag, {passive:true});
    window.addEventListener('blur', endDrag);
    dial.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { adjust(1); e.preventDefault(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { adjust(-1); e.preventDefault(); }
    });
    function adjust(direction){
      setValue(nextValue ? nextValue(current, direction) : current + direction * inputStep);
    }
    let wheelDelta = 0, lastWheel = 0;
    dial.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.timeStamp - lastWheel > 200 || Math.sign(e.deltaY) !== Math.sign(wheelDelta)) wheelDelta = 0;
      lastWheel = e.timeStamp;
      wheelDelta += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 160 : 1);
      const steps = Math.min(4, Math.floor(Math.abs(wheelDelta) / 40));
      for (let i = 0; i < steps; i++) adjust(-Math.sign(wheelDelta));
      if (steps) wheelDelta %= 40;
    }, {passive:false});
    wrap.refreshValue = render;

    render();
    return wrap;
  }

  function makeCell(element){
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.appendChild(element);
    return cell;
  }

  const chRow = document.getElementById('chRow');

  function fmtHz(v){
    const f = knobToGrainFreq(v);
    return f >= 1000 ? (f/1000).toFixed(1)+'kHz' : Math.round(f)+'Hz';
  }
  function fmtDecayMs(v){
    let amp = 0x7fff, remainder = 0, samples = 0;
    const rate = decayRate(v);
    while ((amp >> 8) > 0){
      const drop = (amp >> 8) * rate + remainder;
      amp -= drop >> 8; remainder = drop & 255; samples++;
    }
    return (samples * 1000 / ORIGINAL_FS).toFixed(1) + 'ms';
  }

  function createStateKnob({key, toControl = v => v, fromControl = Math.round, onChange, ...options}){
    return createKnob({
      min: 0, max: 1023, ...options,
      value: toControl(state[key]),
      onChange: value => {
        state[key] = fromControl(value);
        if (onChange) onChange();
        saveState();
      }
    });
  }

  const masterControls = [
    { key: 'g1pitch', label: 'Pitch1', formatValue: fmtHz, onChange: pushGrain1 },
    { key: 'g1decay', label: 'Decay1', formatValue: fmtDecayMs, onChange: pushGrain1 },
    { key: 'g2pitch', label: 'Pitch2', formatValue: fmtHz, onChange: pushGrain2 },
    { key: 'g2decay', label: 'Decay2', formatValue: fmtDecayMs, onChange: pushGrain2 },
    { key: 'grain', label: 'Grain',
      formatValue: v => v === 1023 ? 'FULL' : '≤' + Math.round(densityTarget(v) * ORIGINAL_FS / 65536) + '/s',
      onChange: pushDensity },
    { key: 'noteLength', label: 'Length', formatValue: v => Math.round(10 + v * 90 / 1023) + '%' },
    { key: 'scale', label: 'Scale', max: SCALE_NAMES.length - 1, discrete: true,
      formatValue: v => SCALE_NAMES[Math.round(v)],
      onChange: () => {
        if (!playing){ activeScale = state.scale; pushSync(); }
        document.querySelectorAll('#pitchRow .knob-wrap').forEach(knob => knob.refreshValue());
      } },
    { key: 'tempo', label: 'Tempo', min: 58, max: 428, keyStep: 1,
      toControl: tempoToBpm, fromControl: bpmToTempo, formatValue: v => v + ' BPM' }
  ];
  masterControls.forEach(control => {
    chRow.appendChild(makeCell(createStateKnob(control)));
  });
  const formatVolume = v => Math.round(v / 1023 * 100) + '%';
  const volumeSlider = document.getElementById('volumeSlider');
  volumeSlider.value = state.volume;
  volumeSlider.setAttribute('aria-valuetext', formatVolume(state.volume));
  volumeSlider.addEventListener('input', () => {
    state.volume = clampPot(Number(volumeSlider.value));
    volumeSlider.setAttribute('aria-valuetext', formatVolume(state.volume));
    saveState();
  });

  const playBtn = document.getElementById('dock-play');

  function createToggleRow(row, label, values, onChange){
    values.forEach((_, step) => {
      const button = document.createElement('button');
      button.className = 'step-toggle' + (values[step] ? ' on' : '');
      button.textContent = String(step + 1);
      button.setAttribute('aria-label', label + ' step ' + (step + 1));
      button.setAttribute('aria-pressed', String(!!values[step]));
      button.addEventListener('click', () => {
        values[step] = !values[step];
        button.classList.toggle('on', values[step]);
        button.setAttribute('aria-pressed', String(values[step]));
        if (onChange) onChange(step);
        saveState();
      });
      row.appendChild(makeCell(button));
    });
  }

  function formatStepPitch(value){
    const note = scaleNote(value, state.scale);
    const increment = noteToPhaseInc(note);
    if (!increment) return 'Rest';
    const name = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][note % 12];
    return `${name}${Math.floor(note / 12) - 1}, ${(increment * ORIGINAL_FS / 65536).toFixed(1)} Hz`;
  }
  function nextStepPitch(value, direction){
    const note = scaleNote(value, state.scale);
    for (let v = value + direction; v >= 0 && v <= 1023; v += direction){
      if (scaleNote(v, state.scale) !== note) return v;
    }
    return value;
  }
  function createPatternKnobs(row, key, label, formatValue, onChange){
    state[key].forEach((value, step) => {
      const knob = createKnob({
        label: label + ' ' + (step + 1), min: 0, max: 1023, value, formatValue, nextValue: nextStepPitch,
        onChange: value => {
          state[key][step] = Math.round(value);
          if (onChange) onChange(step);
          saveState();
        }
      });
      row.appendChild(makeCell(knob));
    });
  }

  const ledRow = document.getElementById('ledRow');
  const leds = state.steps.map(() => {
    const led = document.createElement('div');
    led.className = 'led';
    ledRow.appendChild(makeCell(led));
    return led;
  });
  createToggleRow(document.getElementById('toggleRow'), 'Melody', state.stepsOn,
    step => { if (state.currentStep === step) pushStepOn(); });
  createPatternKnobs(document.getElementById('pitchRow'), 'steps', 'Step', formatStepPitch,
    step => { if (state.currentStep === step) pushSync(); });

  let playing = false, animationId = null;
  function setRunning(running){
    playing = running;
    playBtn.setAttribute('aria-pressed', String(running));
  }
  function highlightStep(i){
    for (let j = 0; j < 8; j++) leds[j].classList.toggle('active', j === i);
  }
  function animate(){
    highlightStep(playing ? state.currentStep : -1);
    if (playing) animationId = requestAnimationFrame(animate);
  }
  async function startOrSync(){
    playBtn.disabled = true;
    const version = ++transportVersion;
    clearTimeout(stopTimer);
    const status = document.getElementById('audioStatus');
    try {
      if (!playing){
        await ensureAudio();
        if (version !== transportVersion) return;
        stopping = false;
        outputGain.gain.cancelScheduledValues(audioCtx.currentTime);
        outputGain.gain.setValueAtTime(1, audioCtx.currentTime);
        resetMelody();
        resamplePhase = 0; heldSample = 0;
        state.currentStep = 0;
        setRunning(true);
        enterStep();
        animate();
      } else {
        // Re-sync without interrupting the sounding voice.
        state.currentStep = 0;
        enterStep();
        highlightStep(0);
      }
      status.textContent = '';
    } catch (error){
      status.textContent = 'Unable to start audio. Press Play to try again.';
    } finally {
      playBtn.disabled = false;
    }
  }
  function stopTransport(){
    setRunning(false);
    stopping = true;
    const version = ++transportVersion;
    const now = audioCtx.currentTime;
    outputGain.gain.cancelScheduledValues(now);
    outputGain.gain.setValueAtTime(1, now);
    outputGain.gain.linearRampToValueAtTime(0, now + 0.008);
    cancelAnimationFrame(animationId);
    highlightStep(-1);
    // Let the fade reach the output before suspending; ignore stale stops.
    stopTimer = setTimeout(() => {
      if (version !== transportVersion) return;
      stopping = false;
      resetMelody();
      heldSample = 0;
      suspendPending = audioCtx.suspend().catch(() => {}).finally(() => { suspendPending = null; });
    }, 40);
  }

  let pressedAt = null, suppressClick = false;
  playBtn.addEventListener('pointerdown', event => {
    suppressClick = false;
    pressedAt = event.button === 0 && playing ? event.timeStamp : null;
  });
  playBtn.addEventListener('pointerup', event => {
    if (pressedAt !== null && event.timeStamp - pressedAt >= 600 && playing){
      suppressClick = true;
      startOrSync();
    }
    pressedAt = null;
  });
  playBtn.addEventListener('pointercancel', () => { pressedAt = null; suppressClick = false; });
  playBtn.addEventListener('pointerleave', () => { pressedAt = null; });
  playBtn.addEventListener('click', event => {
    if (suppressClick){ suppressClick = false; return; }
    if (playing && !event.shiftKey) return stopTransport();
    return startOrSync();
  });

  const panel = document.querySelector('.rack');
  import('./instrument-3d.js')
    .then(({ createInstrument }) => createInstrument(panel))
    .catch(error => {
      console.error(error);
      panel.querySelector('canvas')?.remove();
      panel.classList.remove('model-ready');
      panel.removeAttribute('aria-busy');
      document.getElementById('model-error').hidden = false;
    });

  function sizePanel(width){
    if (width > 0) panel.style.setProperty('--rack-unit', `${width / 100}px`);
  }
  sizePanel(panel.clientWidth);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(entries => sizePanel(entries[0].contentRect.width)).observe(panel);
  } else {
    window.addEventListener('resize', () => sizePanel(panel.clientWidth));
  }
  for (const [id, className, storageKey] of [
    ['showLabels', 'show-labels', 'auduino-show-labels'],
    ['showParameters', 'show-parameters', 'auduino-show-parameters']
  ]) {
    const checkbox = document.getElementById(id);
    const apply = () => document.getElementById('stage').classList.toggle(className, checkbox.checked);
    try { checkbox.checked = localStorage.getItem(storageKey) === 'true'; } catch(e) {}
    apply();
    checkbox.addEventListener('change', () => {
      apply();
      try { localStorage.setItem(storageKey, String(checkbox.checked)); } catch(e) {}
    });
  }
  const menuToggle = document.getElementById('editor-toggle');
  const guide = document.getElementById('operation-guide');
  function setGuideOpen(open) {
    guide.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    const label = open ? 'Hide controls' : 'Show controls';
    menuToggle.setAttribute('aria-label', label);
    menuToggle.title = label;
  }
  menuToggle.addEventListener('click', () => setGuideOpen(guide.hidden));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !guide.hidden) {
      setGuideOpen(false);
      menuToggle.focus();
    }
  });

})();
