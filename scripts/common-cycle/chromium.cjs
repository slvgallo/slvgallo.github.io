const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'cycle-review-'));
  const child = spawn(
    process.env.BROWSER || 'google-chrome',
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--disable-background-networking',
      '--autoplay-policy=no-user-gesture-required',
      '--user-data-dir=' + profile,
      '--remote-debugging-pipe',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
  );
  const pending = new Map(),
    errors = [];
  let buffer = '',
    sequence = 0,
    sessionId;
  child.stdio[4].on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const msg = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
      if (msg.method === 'Log.entryAdded' && ['warning', 'error'].includes(msg.params.entry.level))
        errors.push(msg.params.entry.text);
      if (pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    }
  });
  function call(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve) => {
      pending.set(id, resolve);
      child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    }).then((msg) => {
      if (msg.error) throw Error(msg.error.message);
      return msg.result;
    });
  }
  async function evaluate(fn) {
    const r = await call('Runtime.evaluate', {
      expression: '(' + fn + ')()',
      userGesture: true,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails)
      throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));

  child.once('exit', () => {
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    } catch {}
  });
  async function open(url) {
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
    sessionId = (await call('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await call('Runtime.enable');
    await call('Log.enable');
    await call('Page.navigate', { url });
    await pause(700);
    return targetId;
  }
  return { call, evaluate, open, errors, close: () => child.kill() };
}
module.exports = { launch, pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };
