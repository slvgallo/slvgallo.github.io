import { BEATS, BEAT_SECONDS } from './core.mjs';

export const rt60Amplitude = (seconds,rt60) => 10**(-3*seconds/rt60);
export function makeImpulse(ctx,rt60) {
  const size=Math.ceil((rt60+.01)*ctx.sampleRate)+1;
  const buffer=ctx.createBuffer(2,size,ctx.sampleRate);
  let seed=3001;
  const scale=1/Math.sqrt(Math.max(1,ctx.sampleRate*rt60/14));
  for(let ch=0;ch<2;ch++) {
    const data=buffer.getChannelData(ch);
    for(let i=0;i<size;i++) {
      seed=(1664525*seed+1013904223)>>>0;
      const t=i/ctx.sampleRate;
      const taper=Math.min(1,Math.max(0,(rt60+.01-t)/.01));
      data[i]=(seed/2147483648-1)*rt60Amplitude(t,rt60)*scale*taper;
    }
  }
  return buffer;
}
export function buildAcoustics(ctx,add,output,c) {
  const wetOutput=amount=>{const wet=add(ctx.createGain());wet.gain.value=amount;wet.connect(output);return wet;};
  const loop=(seconds,feedback,wet)=>{
    const delay=add(ctx.createDelay(seconds+.01)), returnGain=add(ctx.createGain());
    delay.delayTime.value=seconds;returnGain.gain.value=feedback;
    delay.connect(returnGain);returnGain.connect(delay);delay.connect(wet);
    return delay;
  };
  if(c.acoustic==='common'&&c.wet>0) {
    const verb=add(ctx.createConvolver());
    verb.normalize=false;verb.buffer=makeImpulse(ctx,c.rt60*BEAT_SECONDS);verb.connect(wetOutput(c.wet));
    return ()=>verb;
  }
  if(c.acoustic==='delay'&&c.delayWet>0) {
    const delay=loop(c.delayBeats*BEAT_SECONDS,c.feedback,wetOutput(c.delayWet));
    return ()=>delay;
  }
  if(c.acoustic==='periodic'&&c.wet>0) {
    const wet=wetOutput(c.wet);
    const lines=BEATS.map((b,i)=>{
      const seconds=.027+i*.0017, rt60=c.periodicFactor*b*BEAT_SECONDS;
      const feedback=rt60Amplitude(seconds,rt60);
      const input=add(ctx.createGain());input.gain.value=Math.sqrt(1-feedback**2);
      input.connect(loop(seconds,feedback,wet));return input;
    });
    return i=>lines[i];
  }
  return ()=>null;
}
