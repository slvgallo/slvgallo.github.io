import { buildAcoustics } from './acoustics.mjs';
import { BEAT_SECONDS, ringsFor, eventsBetween, audibleFrequency, DIVISIONS } from './core.mjs';
// Scheduler owns only a short future window. Canvas never queues sound.
export class AbsoluteAudio {
  constructor(clock, sound, onState) {
    this.clock = clock; this.sound = sound; this.onState = onState;
    this.volume = .7; this.enabled = false; this.voices = new Set(); this.graph = [];
    this.timer = null; this.anchor = null; this.dropped = 0;
  }
  async listen() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) throw Error('Web Audio is unavailable in this browser.');
    if (!this.ctx) {
      this.ctx = new Context();
      this.ctx.onstatechange = () => { if (this.ctx.state === 'running') this.reset(); this.onState(); };
    }
    await this.ctx.resume();
    if (this.ctx.state !== 'running') throw Error('Audio is suspended. Tap LISTEN again.');
    this.enabled = true; this.reset();
    if (!this.timer) this.timer = setInterval(() => this.tick(),25);
    this.tick(); this.onState();
  }
  mute() {
    this.enabled = false;
    clearInterval(this.timer); this.timer = null;
    this.clear(); this.onState();
  }
  clear() {
    this.finishRetired?.();
    for (const voice of this.voices) {
      voice.osc.onended = null;
      try { voice.osc.stop(); } catch { /* already ended */ }
      voice.osc.disconnect(); voice.gain.disconnect(); voice.pan.disconnect();
    }
    this.voices.clear();
    for (const node of this.graph) node.disconnect();
    this.graph = []; this.anchor = null;
  }
  reset(fade=false) {
    if(fade && this.graph.length && this.ctx?.state==='running') {
      this.finishRetired?.();
      const nodes=this.graph, voices=this.voices, now=this.ctx.currentTime;
      const gain=this.master.gain;
      if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
      else {gain.cancelScheduledValues(now);gain.setValueAtTime(gain.value,now);}
      gain.linearRampToValueAtTime(0,now+.025);
      this.graph=[];this.voices=new Set();
      const dispose=()=>{
        clearTimeout(timer);
        for(const voice of voices) {
          voice.osc.onended=null;voice.osc.stop();voice.osc.disconnect();voice.gain.disconnect();voice.pan.disconnect();
        }
        for(const node of nodes) node.disconnect();
        this.finishRetired=null;
      };
      const timer=setTimeout(dispose,32);
      this.finishRetired=dispose;
    } else this.clear();
    if (!this.ctx || !this.enabled || this.ctx.state !== 'running') return;
    const ctx = this.ctx, settings = this.sound();
    const add = node => { this.graph.push(node); return node; };
    this.master = add(ctx.createGain()); this.master.gain.value = fade?0:this.volume;
    if(fade) this.master.gain.linearRampToValueAtTime(this.volume,ctx.currentTime+.025);
    // Final bounded soft clip protects even extreme TEST mixes and resonant filters.
    const safety = add(ctx.createWaveShaper());
    safety.curve = Float32Array.from({length:4097},(_,i) => .85 * Math.tanh((i / 2048 - 1) / .85));
    this.meter=ctx.createAnalyser?.();
    if(this.meter){this.meterSamples=new Float32Array(this.meter.fftSize);this.master.connect(this.meter);this.graph.push(this.meter);}
    safety.oversample = '2x'; safety.connect(this.master); this.master.connect(ctx.destination);
    const compressor = add(ctx.createDynamicsCompressor());
    Object.assign(compressor.threshold,{value:-12}); compressor.knee.value = 12;
    compressor.ratio.value = 12; compressor.attack.value = .003; compressor.release.value = .2;
    compressor.connect(safety);
    this.compressor=compressor;
    this.filter = add(ctx.createBiquadFilter()); this.filter.type = 'lowpass';
    this.filter.frequency.value = Math.min(settings.cutoff,ctx.sampleRate * .45); this.filter.Q.value = settings.resonance;
    this.filter.connect(compressor);
    const composition=settings.composition;
    this.direct=composition&&!composition.filter?compressor:this.filter;
    this.send=composition?buildAcoustics(ctx,add,compressor,composition):null;
    if(!composition) {
    this.reverb = add(ctx.createConvolver());
    if (!this.impulse) {
      this.impulse = ctx.createBuffer(2,Math.floor(ctx.sampleRate * 2.4),ctx.sampleRate);
      let seed = 3001;
      for (let ch=0;ch<2;ch++) {
        const data = this.impulse.getChannelData(ch);
        for (let i=0;i<data.length;i++) { seed = (1664525 * seed + 1013904223) >>> 0; data[i] = (seed / 2147483648 - 1) * (1 - i / data.length) ** 2.6; }
      }
    }
    this.reverb.buffer = this.impulse;
    const wet = add(ctx.createGain()); wet.gain.value = settings.reverb;
    this.reverb.connect(wet); wet.connect(compressor);
    this.delay = add(ctx.createDelay(2));
    const feedback = add(ctx.createGain()), delayWet = add(ctx.createGain());
    this.delay.delayTime.value = .5 * DIVISIONS[settings.division]; feedback.gain.value = settings.feedback; delayWet.gain.value = settings.delay;
    this.delay.connect(feedback); feedback.connect(this.delay); this.delay.connect(delayWet); delayWet.connect(compressor);
    }
    const c = this.clock();
    this.anchor = { seconds:c.seconds, speed:c.speed, audio:ctx.currentTime };
    this.cursor = ctx.currentTime;
  }
  setVolume(value) { this.volume = value; if (this.master) this.master.gain.setTargetAtTime(value,this.ctx.currentTime,.02); }
  tick() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running' || document.hidden) return;
    const current = this.clock(), now = this.ctx.currentTime;
    const a = this.anchor;
    if (!a || a.speed !== current.speed || Math.abs(current.seconds - (a.seconds + (now-a.audio)*a.speed)) > .05 || now - this.cursor > .2) this.reset();
    if (!this.anchor || current.speed <= 0) return;
    const anchor = this.anchor, fromAudio = Math.max(now + .008,this.cursor), toAudio = now + .12;
    const from = anchor.seconds + (fromAudio-anchor.audio)*anchor.speed;
    const to = anchor.seconds + (toAudio-anchor.audio)*anchor.speed;
    const settings = this.sound(), rings = ringsFor(settings);
    // Bound gain for the expected overlap, in addition to the 30-ring normalization.
    const overlap = rings.reduce((sum,r) => sum + Math.ceil(settings.decay / (r.beats * .5 / Math.max(1,r.hits))),0);
    const normalization = 1 / Math.max(30,overlap);
    for (const ring of rings) for (const event of eventsBetween(ring,from,to)) {
      this.note(ring,anchor.audio + (event.time-anchor.seconds)/anchor.speed,event.accent,settings,normalization,anchor.speed);
    }
    this.cursor = toAudio;
  }
  note(ring,time,accent,settings,normalization,speed) {
    if (this.voices.size >= 256) { this.dropped++; return; }
    const ctx=this.ctx, c=settings.composition;
    if(c&&(ring.frequency<20||ring.frequency>=Math.min(20001,ctx.sampleRate/2)))return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
    osc.type = ring.wave; osc.frequency.value = c?ring.frequency:audibleFrequency(ring.frequency,ctx.sampleRate);
    pan.pan.value = (-1 + ring.index / 29 * 2) * settings.spread;
    let peak = c?ring.level: (['square','sawtooth'].includes(ring.wave) ? .55 : 1) * ring.level;
    if (!c && accent) peak = Math.min(1,peak * 1.5);
    peak = Math.max(.00001,peak * normalization);
    const tail=c?(c.attack+c.decay)*BEAT_SECONDS/speed:Math.max(.012,settings.decay/speed);
    const attack=c?c.attack*BEAT_SECONDS/speed:Math.min(.006,tail/3);
    if(c) {
      const end=time+tail, top=time+attack, fade=Math.min(.003,(tail-attack)/4);
      gain.gain.setValueAtTime(0,time);
      gain.gain.linearRampToValueAtTime(peak,top);
      if(c.curve==='linear')gain.gain.linearRampToValueAtTime(0,end);
      else {
        gain.gain.exponentialRampToValueAtTime(peak*.001,end-fade);
        gain.gain.linearRampToValueAtTime(0,end);
      }
    } else {
      gain.gain.setValueAtTime(.000001,time);
      gain.gain.exponentialRampToValueAtTime(peak,time+attack);
      gain.gain.exponentialRampToValueAtTime(.000001,time+tail);
    }
    osc.connect(gain);gain.connect(pan);pan.connect(this.direct);
    if(c){const wet=this.send(ring.index);if(wet)pan.connect(wet);}
    else {pan.connect(this.reverb);pan.connect(this.delay);}
    const voice = { osc,gain,pan }, voices=this.voices; voices.add(voice);
    osc.onended = () => { voices.delete(voice); osc.disconnect(); gain.disconnect(); pan.disconnect(); };
    osc.start(time); osc.stop(time+tail+.04);
  }
  levels() {
    if(!this.enabled||!this.anchor||!this.meter)return {peak:0,reduction:0};
    this.meter.getFloatTimeDomainData(this.meterSamples);
    let peak=0;
    for(const sample of this.meterSamples)peak=Math.max(peak,Math.abs(sample));
    return {peak,reduction:this.compressor.reduction};
  }
  visibilityChanged() { this.clear(); if (!document.hidden) { this.reset(); this.tick(); } this.onState(); }
}
