// Evaluated inside the browser. The reference uses integer rational sample times
// and the independent zero-extended pulse in normalized note coordinates.
module.exports = async function measureAudio() {
  const results = [];
  const endUs = 72201776446800000000n;
  for (const rate of [44100, 48000, 88200, 96000]) {
    for (const [name, us] of [
      ['mid-note', 37511n],
      ['cross-start', -37511n],
      ['million-years', 31557600000000000000n],
      ['last-release-and-end', endUs - 800000n],
    ]) {
      const ctx = new OfflineAudioContext(1, rate, rate);
      await ctx.audioWorklet.addModule('./processor.js');
      const node = new AudioWorkletNode(ctx, 'common-cycle', {
        numberOfInputs: 0,
        outputChannelCount: [1],
        processorOptions: { anchor: { us, frame: 0 } },
      });
      node.connect(ctx.destination);
      const began = performance.now();
      const samples = (await ctx.startRendering()).getChannelData(0);
      const renderMs = performance.now() - began;
      const sr = BigInt(rate);
      const periods = Array.from({ length: 31 }, (_, i) => BigInt(i + 2) * 500000n * sr);
      let peak = 0,
        energy = 0;
      for (let i = 0; i < samples.length; i++) {
        const ticks = us * sr + BigInt(i) * 1000000n;
        let sum = 0;
        if (ticks >= 0n && ticks < endUs * sr) {
          for (const period of periods) {
            const x = (4 * Number(ticks % period)) / Number(period);
            if (x < 1) sum += Math.sin(Math.PI * x) ** 2 * Math.sin(1024 * Math.PI * x);
          }
        }
        const fade = Math.min(1, i / Math.round(0.02 * rate));
        const err = samples[i] - (sum * fade) / 31;
        peak = Math.max(peak, Math.abs(err));
        energy += err ** 2;
      }
      if (!(peak < 1e-6))
        throw Error('Offline reference mismatch: ' + name + ' at ' + rate + ' Hz');
      results.push({
        name,
        rate,
        samples: samples.length,
        seconds: 1,
        renderMs,
        peak,
        rmsError: Math.sqrt(energy / samples.length),
      });
    }
  }
  return results;
};
