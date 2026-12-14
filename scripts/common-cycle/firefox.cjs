const { spawn } = require('node:child_process'),
  fs = require('node:fs');
const profile = fs.mkdtempSync('/tmp/cc-firefox-');
const child = spawn(process.env.FIREFOX || 'firefox', [
  '-headless',
  '-no-remote',
  '-profile',
  profile,
  '--remote-debugging-port',
  '0',
]);
let ws,
  seq = 0,
  started = false,
  pending = new Map();
function call(method, params) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function run(url) {
  ws = new WebSocket(url + '/session');
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.type === 'error' ? p.reject(Error(m.message)) : p.resolve(m.result);
    }
  };
  const session = await call('session.new', { capabilities: { alwaysMatch: {} } });
  console.log(session.capabilities.browserName, session.capabilities.browserVersion);
  const { contexts } = await call('browsingContext.getTree', {}),
    context = contexts[0].context;
  await call('browsingContext.navigate', {
    context,
    url: 'http://127.0.0.1:8080/works/2612-3/CommonCycle/',
    wait: 'complete',
  });
  const measureAudio = require('./offline-audio.cjs');
  const result = await call('script.evaluate', {
    target: { context },
    expression: '(' + measureAudio + ')()',
    awaitPromise: true,
  });
  if (result.type !== 'success') throw Error(JSON.stringify(result));
  console.log(
    JSON.stringify(
      result.result.value.map((obj) =>
        Object.fromEntries(obj.value.map(([key, v]) => [key, v.value])),
      ),
    ),
  );
  await call('browsingContext.navigate', {
    context,
    url: 'http://127.0.0.1:8080/works/2612-3.html',
    wait: 'complete',
  });
  const ui = await call('script.evaluate', {
    target: { context },
    expression: `(async()=>{const f=document.querySelector('iframe'),d=f.contentDocument,origin=f.contentWindow.performance.timeOrigin;document.querySelector('#lang-ja').click();d.querySelector('#information').click();await new Promise(r=>setTimeout(r,500));return d.querySelector('dialog').open&&!!d.querySelector('dialog a[href$=".pdf"]')&&origin===f.contentWindow.performance.timeOrigin})()`,
    awaitPromise: true,
  });
  console.log('Embedded modal and iframe', ui.result?.value);
  if (!ui.result?.value) throw Error('embed');
  await call('session.end', {});
  ws.close();
}
child.once('exit', () => {
  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  } catch {}
});
const timer = setTimeout(() => {
  console.error('timeout');
  child.kill();
  process.exit(1);
}, 55000);
for (const stream of [child.stderr, child.stdout])
  stream.on('data', (chunk) => {
    const url = String(chunk).match(/WebDriver BiDi listening on (ws:\/\/[^\s]+)/)?.[1];
    if (url && !started) {
      started = true;
      run(url)
        .catch((e) => {
          console.error(e);
          process.exitCode = 1;
        })
        .finally(() => {
          clearTimeout(timer);
          child.kill();
        });
    }
  });
