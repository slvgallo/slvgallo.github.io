import { M, L, TAU_US, START_MS, DURATION_US, r, phase, V } from './score.js';

import { elapsed } from './clock.js';

const canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const button = document.querySelector('#listen'), volume = document.querySelector('input');
const notice = document.querySelector('#notice');

const root = document.documentElement;
root.classList.toggle('embedded', window.self !== window.top);

const drawStyle = {
  referenceSize: 340,
  ringColor: '#000000',
  ringWidth: 0.25,
  minRingWidth: 0.25,
  ringOpacity: 1.0,
  pointColor: '#000000',
  pointRadius: 0.75,
  minPointRadius: 0.75,
  displayScale: 0.9
};

const integer = new Intl.NumberFormat('en-US');
const startUTC = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const second = 1000000n;
const beat = BigInt(TAU_US);
document.querySelector('#cycle').textContent = integer.format(L) + ' BEATS';
document.querySelector('#start').textContent = startUTC.format(START_MS) + ' UTC';
document.querySelector('#duration').textContent = integer.format(DURATION_US / second) + ' s';
const elapsedTime = document.querySelector('#elapsed');
const elapsedBeats = document.querySelector('#beats');
const remainingTime = document.querySelector('#remaining');
const progress = document.querySelector('#progress');
const state = document.querySelector('#state');
const progressScale = 10n ** 12n;

function formatProgress(position) {
  if (position === 0n) return '0%';
  if (position === DURATION_US) return '100%';
  const units = position * 100n * progressScale / DURATION_US;
  if (units === 0n) return '<0.000000000001%';
  const fraction = String(units % progressScale).padStart(12, '0').replace(/0+$/, '');
  return String(units / progressScale) + (fraction ? '.' + fraction : '') + '%';
}

let readoutTimer;
function updateReadout() {
  clearTimeout(readoutTimer);
  const time = elapsed();
  const position = time < 0n ? 0n : time >= DURATION_US ? DURATION_US : time;
  const elapsedSeconds = (time < 0n ? time : position) / second;
  const readings = [
    [elapsedTime, integer.format(elapsedSeconds) + ' s'],
    [elapsedBeats, integer.format(position / beat)],
    [remainingTime, integer.format((DURATION_US - position) / second) + ' s'],
    [progress, formatProgress(position)],
    [state, time < 0n ? 'BEFORE START' : time >= DURATION_US ? 'COMPLETED' : 'PERFORMING']
  ];
  for (const [element, value] of readings) {
    if (element.textContent !== value) element.textContent = value;
  }
  if (time < DURATION_US && !document.hidden) readoutTimer = setTimeout(updateReadout, 100);
}
updateReadout();

const fullscreen = document.querySelector('#fullscreen');
if (document.fullscreenEnabled && root.requestFullscreen && document.exitFullscreen) {
  fullscreen.hidden = false;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      notice.textContent = 'Fullscreen unavailable.';
    }
  };
  document.addEventListener('fullscreenchange', () => {
    const active = Boolean(document.fullscreenElement);
    const label = active ? 'Exit fullscreen' : 'Enter fullscreen';
    fullscreen.title = label;
    fullscreen.setAttribute('aria-label', label);
    fullscreen.querySelector('path').setAttribute('d', active
      ? 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5'
      : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');
  });
}

let wake, animation, lastStatic, lastDomain;
function draw() {
  clearTimeout(wake); cancelAnimationFrame(animation);
  if (document.hidden) return;
  const time = elapsed(), width = canvas.getBoundingClientRect().width, pixels = Math.round(width * devicePixelRatio);
  const active = time >= 0n && time < DURATION_US;
  const domain = active ? 'performing' : time < 0n ? 'before' : 'completed';
  if (lastDomain !== domain) {
    lastDomain = domain;
    updateReadout();
  }
  if (pixels === 0) return;
  if (active || lastStatic !== pixels) {
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const scale = pixels / width, radius = width * drawStyle.displayScale / 2;
    g.setTransform(scale, 0, 0, scale, pixels / 2, pixels / 2);
    g.clearRect(-width/2,-width/2,width,width);
    const designScale = width / drawStyle.referenceSize;
    g.strokeStyle = drawStyle.ringColor;
    g.fillStyle = drawStyle.pointColor;
    g.lineWidth = Math.max(drawStyle.ringWidth * designScale, drawStyle.minRingWidth);
    const pointRadius = Math.max(drawStyle.pointRadius * designScale, drawStyle.minPointRadius);
    g.globalAlpha = drawStyle.ringOpacity;
    for (let b = 2; b <= M + 1; b++) {
      g.beginPath(); g.arc(0, 0, r(b, radius), 0, 2*Math.PI); g.stroke();
    }
    g.globalAlpha = 1;
    for (let b = 2; b <= M + 1; b++) {
      const [x,y] = V(b, phase(b,time), radius);
      g.beginPath(); g.arc(x,y,pointRadius,0,2*Math.PI); g.fill();
    }
  }
  lastStatic = active ? null : pixels;
  if (active) animation = requestAnimationFrame(draw);
  else wake = setTimeout(draw, time < 0n && time > -1000000n ? Number(-time)/1000 : 1000);
}
addEventListener('resize',draw);
new ResizeObserver(draw).observe(canvas);
document.addEventListener('visibilitychange', () => {
  updateReadout();
  draw();
});
draw();

let context, node, gain, anchor, monitor;
function observation() {
  const ts = context.getOutputTimestamp?.();
  const stamped = ts?.performanceTime > 0 && ts.contextTime > 0;
  const frame = Math.round((stamped ? ts.contextTime : context.currentTime) * context.sampleRate);
  const us = elapsed(stamped ? ts.performanceTime : performance.now());
  return {us,frame};
}
function synchronize(force = false) {
  if (context?.state !== 'running' || !node) return;
  const {us,frame} = observation();
  if (!force && anchor) {
    const predicted = anchor.us + BigInt(frame-anchor.frame)*1000000n/BigInt(context.sampleRate);
    const error = us-predicted;
    if (error >= -2000n && error <= 2000n) return;
  }
  anchor = {us,frame}; node.port.postMessage(anchor);
}
// Outside the score, suspend the render thread. A wall-clock check is
// still needed to arm the start or follow a device clock correction.
let adjusting = false, parked = false;
async function observe() {
  if (!context || !node || adjusting || button.disabled) return;
  const owner = context, time = elapsed();
  // Background timers can be checked only once per minute. Arm early so
  // the sample clock, rather than a throttled callback, crosses the origin.
  const leadUs = document.hidden ? 120000000n : 2000000n;
  const idle = time < -leadUs || time >= DURATION_US;
  adjusting = true;
  try {
    if (idle && owner.state === 'running') {
      parked = true;
      await owner.suspend();
    } else if (!idle && parked) {
      await owner.resume();
      if (owner === context) {
        parked = false;
        synchronize(true);
      }
    } else if (!idle) synchronize();
  } catch (error) {
    if (owner === context) notice.textContent = error.message;
  } finally { adjusting = false; }
}
async function closeAudio() {
  clearInterval(monitor); parked = false;
  const previous = context;
  if (previous) previous.onstatechange = null;
  node?.disconnect(); gain?.disconnect();
  node = gain = context = anchor = null;
  if (previous && previous.state !== 'closed') await previous.close();
  button.textContent = 'LISTEN'; button.setAttribute('aria-pressed','false');
}
button.onclick = async () => {
  if (button.disabled) return;
  button.disabled = true; notice.textContent = '';
  try {
    if (node && (parked || adjusting || context.state === 'running')) {
      gain.gain.setTargetAtTime(0,context.currentTime,.004);
      await new Promise(resolve=>setTimeout(resolve,32));
      await closeAudio();
    } else {
      if (!context) context = new AudioContext();
      if (!context.audioWorklet) throw Error('AudioWorklet requires HTTPS or localhost.');
      await context.resume();
      if (!node) {
        await context.audioWorklet.addModule(new URL('./processor.js',import.meta.url));
        anchor = observation();
        node = new AudioWorkletNode(context,'common-cycle',{numberOfInputs:0,outputChannelCount:[1],processorOptions:{anchor}});
        gain = context.createGain(); node.connect(gain).connect(context.destination);
        const owner = context;
        context.onstatechange = () => {
          if (owner !== context || parked) return;
          button.textContent = context.state === 'running' ? 'MUTE' : 'LISTEN';
          button.setAttribute('aria-pressed',String(context.state === 'running'));
          synchronize(true);
        };
        monitor = setInterval(observe,1000);
      }
      gain.gain.value = +volume.value;
      synchronize(); button.textContent = 'MUTE'; button.setAttribute('aria-pressed','true');
    }
  } catch (error) {
    await closeAudio(); notice.textContent = 'Audio unavailable. '+error.message;
  } finally { button.disabled = false; void observe(); }
};
volume.oninput = () => gain?.gain.setTargetAtTime(+volume.value,context.currentTime,.01);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) { void observe(); if (!parked) synchronize(true); }});
addEventListener('pagehide',closeAudio);
