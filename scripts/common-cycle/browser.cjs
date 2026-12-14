// Local Chromium-family browser, isolated profile and loopback site only.
// Run after npm run build and npm run serve. BROWSER is the browser executable.
const { launch, pause } = require('./chromium.cjs');
const measureAudio = require('./offline-audio.cjs');
const { call, evaluate, open, close, errors } = launch();
const timeout = setTimeout(() => {
  close();
  process.exitCode = 1;
}, 90000);
async function run() {
  console.log((await call('Browser.getVersion')).product);
  await open('http://127.0.0.1:8080/works/2612-3/CommonCycle/?t=12');
  console.log(JSON.stringify(await evaluate(measureAudio)));
  console.log(
    await evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
        listen = document.querySelector('#listen');
      const wall = Date.now,
        shift = Date.UTC(2027, 0, 1) + 12345 - wall();
      if (
        document.querySelector('#state').textContent !== 'BEFORE START' &&
        wall() < Date.UTC(2027, 0, 1)
      )
        throw Error('public query override');
      Date.now = () => wall() + shift;
      dispatchEvent(new Event('resize'));
      const add = AudioWorklet.prototype.addModule;
      AudioWorklet.prototype.addModule = () => Promise.reject(Error('deliberate failure'));
      listen.click();
      await wait(200);
      if (!document.querySelector('#notice').textContent || listen.disabled) throw Error('retry');
      AudioWorklet.prototype.addModule = add;
      listen.click();
      listen.click();
      await wait(500);
      if (listen.textContent !== 'MUTE') throw Error('listen');
      const volume = document.querySelector('input');
      volume.value = 0.4;
      volume.dispatchEvent(new Event('input'));
      const info = document.querySelector('#information');
      info.click();
      await wait(300);
      if (
        !document.querySelector('dialog').open ||
        !document.querySelector('dialog a[href$=".pdf"]')
      )
        throw Error('information');
      document.querySelector('dialog form button').click();
      const full = document.querySelector('#fullscreen');
      full.click();
      await wait(200);
      if (!document.fullscreenElement) throw Error('fullscreen');
      await document.exitFullscreen();
      listen.click();
      await wait(150);
      if (listen.textContent !== 'LISTEN') throw Error('mute');
      return 'PASS standalone controls, initialization failure/retry, fullscreen, information';
    }),
  );
  await evaluate(() => {
    const button = document.querySelector('#information');
    button.focus();
    button.click();
  });
  for (const type of ['keyDown', 'keyUp'])
    await call('Input.dispatchKeyEvent', {
      type,
      key: 'Escape',
      code: 'Escape',
      windowsVirtualKeyCode: 27,
    });
  await pause(100);
  console.log(
    await evaluate(() => {
      if (document.querySelector('dialog').open || document.activeElement.id !== 'information')
        throw Error('escape focus restoration');
      document.querySelector('#information').click();
      return 'PASS keyboard dismissal and restored focus';
    }),
  );
  for (const type of ['mousePressed', 'mouseReleased'])
    await call('Input.dispatchMouseEvent', { type, x: 1, y: 1, button: 'left', clickCount: 1 });
  console.log(
    await evaluate(() => {
      if (document.querySelector('dialog').open) throw Error('backdrop dismissal');
      const start = Date.UTC(2027, 0, 1);
      const times = [-1500, 0, 12375, 72201776446800000, 72201776446805000];
      for (const ms of times) {
        Date.now = () => start + ms;
        dispatchEvent(new Event('resize'));
        const state = document.querySelector('#state').textContent;
        if (
          (ms < 0 && state !== 'BEFORE START') ||
          (ms >= 0 && ms < 72201776446800000 && state !== 'PERFORMING') ||
          (ms >= 72201776446800000 &&
            (state !== 'COMPLETED' ||
              document.querySelector('#progress').textContent !== '100%' ||
              document.querySelector('#remaining').textContent !== '0 s'))
        )
          throw Error('readout ' + ms);
      }
      return 'PASS outside dismissal and finite clock states';
    }),
  );
  await call('Page.navigate', { url: 'http://127.0.0.1:8080/works/2612-3.html' });
  await pause(800);
  for (const [width, height] of [
    [1200, 800],
    [320, 780],
    [780, 360],
  ]) {
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 2,
      mobile: width < 800,
    });
    console.log(
      await evaluate(async () => {
        const frame = document.querySelector('#project-media-full iframe'),
          w = frame.contentWindow,
          d = w.document;
        const origin = w.performance.timeOrigin;
        document.querySelector('#lang-ja').click();
        await new Promise((r) => setTimeout(r, 450));
        document.querySelector('#lang-en').click();
        await new Promise((r) => setTimeout(r, 450));
        if (origin !== frame.contentWindow.performance.timeOrigin) throw Error('iframe reloaded');
        const rect = d.querySelector('canvas').getBoundingClientRect();
        if (Math.abs(rect.width - rect.height) > 0.1) throw Error('non-square');
        const host = document.querySelector('#project-desc'),
          bbox = host.getBoundingClientRect();
        const spills = [...host.querySelectorAll('math[display="block"]')]
          .filter((m) => {
            const r = document.createRange();
            r.selectNodeContents(m);
            const b = r.getBoundingClientRect();
            return b.width && (b.right > bbox.right + 1 || b.left < bbox.left - 1);
          })
          .map((m) => m.textContent.slice(-100));
        if (spills.length) throw Error('Overflow: ' + JSON.stringify(spills));
        return {
          width: innerWidth,
          height: innerHeight,
          iframeStable: true,
          canvas: rect.width,
          mathOverflow: spills,
        };
      }),
    );
  }
  console.log('Browser diagnostics', errors);
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(timeout);
    close();
  });
