const controls = `
<style>
#lecture-controls:not(:empty) {
  margin-bottom: 2rem;
}

#lecture-controls .row,
#lecture-controls .controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5em;
}

#lecture-controls .row {
  justify-content: space-between;
}

#lecture-controls input[type='range'] {
  width: 100%;
  accent-color: var(--color-primary);
}

#lecture-controls .tracklabels {
  display: grid;
  grid-template-columns: 2fr 1fr 2fr;
}

#lecture-controls .tracklabels button {
  min-width: 0;
  padding-inline: 0;
  font-size: 0.7em;
}

#lecture-controls .visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

</style>
<section class="timing">
  <div class="row">
    <output id="clock" class="clock mono"></output>
    <div class="controls">
      <label class="visually-hidden" for="lecture-date">Preview date (UTC)</label>
      <select id="lecture-date" disabled><option>UTC date</option></select>
      <button class="lang-btn" id="live" aria-pressed="false" title="Current UTC time">UTC</button
      ><button class="lang-btn" id="play" aria-label="Play transition">PLAY</button
      ><button class="lang-btn" id="reset">RESET</button
      ><label class="visually-hidden" for="speed">Playback speed</label
      ><select id="speed">
        <option value="1">1×</option>
        <option value="10" selected>10×</option>
        <option value="60">60×</option>
      </select>
      <button class="lang-btn" id="follow" type="button" aria-pressed="false" hidden>Follow</button>
    </div>
  </div>
  <label class="visually-hidden" for="timeline">Transition time</label
  ><input
    type="range"
    id="timeline"
    autocomplete="off"
    min="0"
    max="600"
    step="0.1"
    value="0"
  />
  <div class="tracklabels">
    <button class="lang-btn" data-time="0" title="23:50 UTC">ENCODE</button
    ><button class="lang-btn" data-time="240" title="23:54 UTC">TRANSFORM</button
    ><button class="lang-btn" data-time="360" title="23:56 UTC">DECODE</button>
  </div>
</section>
`;

const params = new URLSearchParams(location.search);
const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
export default local && params.get('mode') !== 'public' ? setupPreview : null;

function setupPreview({
  article,
  registeredDates,
  parseDate,
  dateKey,
  setLive,
  seek,
  isSwitching,
}) {
  const $ = (id) => document.getElementById(id);
  const requested = params.get('date');
  const manualStart = requested ? parseDate(requested) : Date.UTC(2027, 0, 1);
  let live = params.get('mode') === 'live';
  let time = 0;
  let playing = false;
  let last = 0;
  let raf = 0;
  const panel = document.createElement('div');
  panel.id = 'lecture-controls';
  panel.innerHTML = controls;
  article.closest('.entry-header').prepend(panel);
  const playbackControls = panel.querySelectorAll('#play,#timeline,#reset,[data-time]');
  const followButton = $('follow');
  $('live').setAttribute('aria-pressed', String(live));
  let following = false;
  function followActive() {
    const target =
      article.querySelector('.signal-band, .change.XOR') ?? article.querySelector('.change');
    if (!target) return;
    const rect = target.getBoundingClientRect();
    if (rect.top < 95 || rect.bottom > innerHeight - 50)
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  followButton.onclick = () => {
    following = !following;
    followButton.setAttribute('aria-pressed', String(following));
    if (following) followActive();
  };
  for (const event of ['wheel', 'touchmove'])
    window.addEventListener(
      event,
      () => {
        if (following) {
          following = false;
          followButton.setAttribute('aria-pressed', 'false');
        }
      },
      { passive: true },
    );

  function manual() {
    if (live) {
      live = false;
      $('live').setAttribute('aria-pressed', 'false');
    }
    setLive(false, manualStart);
  }
  $('live').onclick = () => {
    pause();
    if (live) return manual();
    live = true;
    $('live').setAttribute('aria-pressed', 'true');
    setLive(true);
  };
  function setTime(v) {
    pause();
    manual();
    time = Math.min(600, Math.max(0, Number(v)));
    seek(time);
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    $('play').textContent = 'PLAY';
    $('play').setAttribute('aria-label', 'Play transition');
  }
  function tick(now) {
    if (!playing) return;
    if (isSwitching()) {
      last = now;
      raf = requestAnimationFrame(tick);
      return;
    }
    if (!last) last = now;
    let delta = Math.max(0, (now - last) / 1000);
    last = now;
    time = Math.min(600, time + delta * Number($('speed').value));
    seek(time);
    if (time >= 600) {
      pause();
      return;
    }
    raf = requestAnimationFrame(tick);
  }
  $('play').onclick = () => {
    if (live) {
      manual();
    }
    if (playing) {
      pause();
      return;
    }
    if (time >= 600) time = 0;
    playing = true;
    last = 0;
    $('play').textContent = 'PAUSE';
    $('play').setAttribute('aria-label', 'Pause transition');
    raf = requestAnimationFrame(tick);
  };
  $('reset').onclick = () => setTime(0);
  $('timeline').oninput = (event) => setTime(event.target.value);
  for (const button of $('lecture-controls').querySelectorAll('[data-time]')) {
    button.onclick = () => setTime(button.dataset.time);
  }

  async function setupDates() {
    const datePicker = $('lecture-date');
    try {
      const dates = await registeredDates();
      const selected = live ? '' : dateKey(manualStart);
      datePicker.replaceChildren(new Option('UTC date', '', false, !selected));
      datePicker.options[0].disabled = true;
      for (const date of dates) datePicker.add(new Option(date, date, false, date === selected));
      if (selected && !dates.has(selected)) datePicker.value = '';
      datePicker.disabled = dates.size === 0;
      datePicker.onchange = () => {
        const url = new URL(location.href);
        url.searchParams.delete('mode');
        url.searchParams.set('date', datePicker.value);
        location.assign(url);
      };
    } catch (error) {
      console.error('Could not load preview dates:', error);
    }
  }
  setupDates();
  return {
    live,
    manualStart,
    resetClock() {
      last = 0;
    },
    update(state) {
      time = state.time;
      const { canPlay, dayStart, active, lang } = state;
      const enabled = canPlay || live;
      for (const el of playbackControls) {
        if (el.disabled === enabled) el.disabled = !enabled;
      }
      $('timeline').value = canPlay ? Math.floor(time * 10) / 10 : 0;
      $('clock').textContent = new Date(
        live ? Date.now() : dayStart + 85800000 + Math.floor(time * 1000),
      )
        .toISOString()
        .slice(11, 19);
      followButton.textContent = lang === 'jp' ? '追従' : 'Follow';
      followButton.hidden = !active;
      if (!active && following) {
        following = false;
        followButton.setAttribute('aria-pressed', 'false');
      }
    },
    follow() {
      if (following) followActive();
    },
  };
}
