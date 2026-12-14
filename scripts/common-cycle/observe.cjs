// Sample the live browser for 630 seconds, or cross the origin hidden for 330 seconds.
const { launch, pause } = require('./chromium.cjs');
const { call, evaluate, open, close } = launch();
(async () => {
  const targetId = await open('http://127.0.0.1:8080/works/2612-3/CommonCycle/');
  const background = process.argv.includes('--background-start');
  await call('Runtime.evaluate', { expression: 'window.backgroundStart=' + background });
  console.log(
    await evaluate(async () => {
      const wall = Date.now,
        shift = Date.UTC(2027, 0, 1) + (backgroundStart ? -308000 : 12375) - wall();
      Date.now = () => wall() + shift;
      window.events = [];
      window.frameCount = 0;
      window.maxFrameGap = 0;
      let previous;
      function tick(at) {
        if (previous) maxFrameGap = Math.max(maxFrameGap, at - previous);
        previous = at;
        frameCount++;
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      const send = MessagePort.prototype.postMessage;
      let prev;
      MessagePort.prototype.postMessage = function (msg, ...args) {
        if (typeof msg?.us === 'bigint') {
          const delta = prev
            ? Number(msg.us - prev.us) - ((msg.frame - prev.frame) * 1e6) / ctxRate
            : null;
          events.push({
            timestamp: performance.now(),
            clockDifferenceUs: delta,
            correctionUs: delta,
            fadeMs: 20,
          });
          prev = msg;
        }
        return send.call(this, msg, ...args);
      };
      const Orig = AudioContext;
      window.AudioContext = class extends Orig {
        constructor() {
          super();
          window.ctxRate = this.sampleRate;
          window.ac = this;
        }
      };
      const listen = document.querySelector('#listen');
      listen.click();
      const deadline = performance.now() + 5000;
      while ((listen.disabled || listen.textContent !== 'MUTE') && performance.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 30));
      if (listen.disabled || listen.textContent !== 'MUTE')
        throw Error('Could not arm before hiding');
      return 'armed';
    }),
  );
  if (background) await call('Target.createTarget', { url: 'about:blank' });
  else await call('Target.activateTarget', { targetId });
  for (let i = 0; i < (background ? 12 : 21); i++) {
    await pause(30000);
    console.log(
      JSON.stringify(
        await evaluate(() => ({
          seconds: performance.now() / 1000,
          hidden: document.hidden,
          state: ac.state,
          scoreState: document.querySelector('#state').textContent,
          heap: performance.memory?.usedJSHeapSize,
          frames: frameCount,
          maxFrameGap,
          events: events.length,
          playback: ac.playbackStats?.toJSON?.(),
        })),
      ),
    );
    if (background && i === 10) await call('Target.activateTarget', { targetId });
  }
  console.log(JSON.stringify(await evaluate(() => events)));
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(close);
