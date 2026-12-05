import { Viewer } from './viewer.js';
import { resetToPreset } from './reset-form.mjs';
import { loadConfig } from './config.mjs';
import { setupIdleUI } from './idle-ui.js';

const container = document.getElementById('viewer');
const status = document.getElementById('status');
const controlsEl = document.getElementById('controls');
const clipSelect = document.getElementById('clip');
const toggleBtn = document.getElementById('toggle');

status.textContent = 'Loading…';
const configuration = await loadConfig(new URLSearchParams(location.search).get('config'));
const workTitle = document.getElementById('work-title');
workTitle.textContent = configuration.title;
workTitle.hidden = !configuration.title;
const viewer = new Viewer(container, configuration);
let paused = false;
const autoRotateButton = document.getElementById('auto-rotate');
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  viewer.setAutoRotate(false);
  autoRotateButton.checked = false;
}
autoRotateButton.addEventListener('change', () => viewer.setAutoRotate(autoRotateButton.checked));

const settingsPanel = document.getElementById('settings-panel');
const settingsButton = document.getElementById('settings-button');
function setPanel(panel, button, open) {
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}
settingsButton.addEventListener('click', () => {
  const open = settingsPanel.hidden;
  setPanel(settingsPanel, settingsButton, open);
  if (open) document.getElementById('close-settings').focus();
});
document.getElementById('close-settings').addEventListener('click', () => {
  setPanel(settingsPanel, settingsButton, false);
  settingsButton.focus();
});
container.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!settingsPanel.hidden) {
    e.preventDefault();
    e.stopImmediatePropagation();
    setPanel(settingsPanel, settingsButton, false);
    settingsButton.focus();
  }
});
const fullscreenButton = document.getElementById('fullscreen-button');
const embedded = new URLSearchParams(location.search).has('embed');
fullscreenButton.hidden = !embedded && !document.fullscreenEnabled;
const inlineView = new URLSearchParams(location.search).has('preview');
function updateFullscreenIcon(active) {
  fullscreenButton.title = active ? 'Exit fullscreen' : 'Fullscreen';
  fullscreenButton.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
  const icon = fullscreenButton.querySelector('svg path');
  icon.setAttribute('d', active
    ? 'M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5'
    : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5');
  icon.style.strokeWidth = active ? '2.8' : '';
  icon.style.strokeLinecap = 'square';
  icon.style.strokeLinejoin = 'miter';
}
updateFullscreenIcon(embedded && !inlineView);
fullscreenButton.addEventListener('click', async () => {
  if (embedded) {
    parent.postMessage({ type: inlineView ? 'viewer-expand' : 'viewer-close' }, location.origin);
    return;
  }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await container.requestFullscreen();
  } catch { status.textContent = 'Fullscreen is not available.'; }
});
document.addEventListener('fullscreenchange', () => {
  updateFullscreenIcon(Boolean(document.fullscreenElement) || (embedded && !inlineView));
});
viewer.renderer.domElement.addEventListener('webglcontextlost', () => {
  status.textContent = '3D was interrupted. Please try again.';
  if (embedded) parent.postMessage({ type: 'viewer-error' }, location.origin);
});
if (embedded) {
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && settingsPanel.hidden) parent.postMessage({ type: 'viewer-close' }, location.origin);
  });
  for (const event of ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel']) {
    document.addEventListener(event, () => parent.postMessage({ type: 'viewer-active' }, location.origin), { passive: true });
  }
}


document.getElementById('view-mode').addEventListener('change', (e) => {
  viewer.setViewMode(e.target.value);
});
document.getElementById('background').addEventListener('input', (e) => {
  viewer.setBackground(e.target.value);
});
document.getElementById('floor').addEventListener('change', (e) => {
  viewer.setFloorVisible(e.target.checked);
});
document.getElementById('contact-shadow').addEventListener('change', (e) => {
  viewer.setContactShadowVisible(e.target.checked);
});

const lightingForm = document.getElementById('lighting-form');
const appearanceForm = document.getElementById('appearance-form');
const geometryMode = document.getElementById('geometry-mode');
const overrideColor = document.getElementById('override-color');
const modelColor = document.getElementById('model-color');
function updateAppearance() {
  const normals = geometryMode.value === 'normals';
  overrideColor.disabled = normals;
  modelColor.disabled = normals;
  viewer.setAppearance({
    mode: geometryMode.value, overrideColor: overrideColor.checked, color: modelColor.value,
  });
}
appearanceForm.addEventListener('input', (e) => {
  if (e.target === modelColor) overrideColor.checked = true;
  updateAppearance();
});
appearanceForm.addEventListener('submit', (e) => e.preventDefault());
appearanceForm.addEventListener('reset', event => resetToPreset(event, appearanceForm, currentPreset(), updateAppearance));
updateAppearance();

function updateLighting() {
  viewer.setLightAnchor(document.getElementById('light-anchor').value);
  for (const name of ['ambient', 'key', 'rim']) {
    const intensity = Number(document.getElementById(`${name}-intensity`).value);
    const color = document.getElementById(`${name}-color`).value;
    document.getElementById(`${name}-value`).value = intensity.toFixed(1);
    viewer.setLight(name, intensity, color);
  }
  const azimuth = Number(document.getElementById('light-azimuth').value);
  const elevation = Number(document.getElementById('light-elevation').value);
  document.getElementById('azimuth-value').value = `${azimuth}°`;
  document.getElementById('elevation-value').value = `${elevation}°`;
  viewer.setKeyDirection(azimuth, elevation);
}
lightingForm.addEventListener('input', updateLighting);
lightingForm.addEventListener('submit', (e) => e.preventDefault());
lightingForm.addEventListener('reset', event => resetToPreset(event, lightingForm, currentPreset(), updateLighting));
updateLighting();

const renderLook = document.getElementById('render-look');
renderLook.replaceChildren(...Object.entries(configuration.looks).map(([id, look]) => {
  const option = document.createElement('option');
  option.value = id; option.textContent = look.label;
  return option;
}));
function currentPreset() { return configuration.presets[renderLook.value]; }
function applyLook(name, initialize = false) {
  const preset = configuration.presets[name];
  for (const [id, value] of Object.entries(preset)) {
    if (!initialize && ['auto-rotate', 'view-mode'].includes(id)) continue;
    const field = document.getElementById(id);
    if (field.type === 'checkbox') field.checked = value;
    else field.value = value;
  }
  applySettings();
}
function applySettings() {
  viewer.setRenderProfile(configuration.looks[renderLook.value].profile);
  viewer.setViewMode(document.getElementById('view-mode').value);
  viewer.setAutoRotate(autoRotateButton.checked);
  viewer.setBackground(document.getElementById('background').value);
  viewer.setFloorVisible(document.getElementById('floor').checked);
  viewer.setContactShadowVisible(document.getElementById('contact-shadow').checked);
  updateAppearance();
  updateLighting();
}
renderLook.addEventListener('change', () => applyLook(renderLook.value));
// Shareable comparison links without changing the saved startup defaults.
const previewParams = new URLSearchParams(location.search);
renderLook.value = Object.hasOwn(configuration.presets, previewParams.get('look')) ? previewParams.get('look') : configuration.look;
applyLook(renderLook.value, true);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  autoRotateButton.checked = false;
  viewer.setAutoRotate(false);
}
if (previewParams.get('rotate') === 'off') {
  autoRotateButton.checked = false;
  viewer.setAutoRotate(false);
}

// アニメーションUI(クリップがあるモデルのときだけ表示)
viewer.onClipsChange = (clips) => {
  controlsEl.hidden = clips.length === 0;
  clipSelect.replaceChildren(
    ...clips.map((c, i) => new Option(c.name || `Clip ${i + 1}`, i))
  );
  paused = false;
  updatePlaybackButton();
};

clipSelect.addEventListener('change', () => viewer.playClip(Number(clipSelect.value)));
toggleBtn.addEventListener('click', () => {
  paused = !paused;
  viewer.setPaused(paused);
  updatePlaybackButton();
});

function updatePlaybackButton() {
  toggleBtn.title = paused ? 'Play animation' : 'Pause animation';
  toggleBtn.setAttribute('aria-label', toggleBtn.title);
  document.getElementById('playback-icon').setAttribute('d', paused ? 'M8 5l11 7-11 7Z' : 'M9 5v14M15 5v14');
}

setupIdleUI(container);

async function run(task) {
  status.textContent = 'Loading…';
  if (embedded) parent.postMessage({ type: 'viewer-loading' }, location.origin);
  try {
    await task();
    status.textContent = '';
    if (embedded) parent.postMessage({ type: 'viewer-ready' }, location.origin);
  } catch (err) {
    console.error(err);
    status.textContent = 'Could not load the 3D model.';
    if (embedded) parent.postMessage({ type: 'viewer-error' }, location.origin);
  }
}

// 読み込むモデル: ?model=パス > data-model 属性
const params = new URLSearchParams(location.search);
const modelPath = params.get('model');

if (modelPath) {
  run(() => viewer.loadURL(modelPath));
}

// ドラッグ&ドロップで差し替え(動作確認用)
container.addEventListener('dragover', (e) => {
  e.preventDefault();
  container.classList.add('dragover');
});
container.addEventListener('dragleave', () => container.classList.remove('dragover'));
container.addEventListener('drop', (e) => {
  e.preventDefault();
  container.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) run(async () => {
    await viewer.loadFile(file);
  });
});

// Carry appearance/navigation settings between inline and expanded instances.
if (embedded) {
  let applying = false;
  const fields = [...settingsPanel.querySelectorAll('input, select')];
  function snapshot() {
    return {
      fields: Object.fromEntries(fields.map(field => [field.id, field.type === 'checkbox' ? field.checked : field.value])),
      autoRotate: autoRotateButton.checked,
    };
  }
  function publish() {
    if (!applying) parent.postMessage({ type: 'viewer-state', state: snapshot() }, location.origin);
  }
  for (const event of ['input', 'change', 'reset']) {
    settingsPanel.addEventListener(event, () => { if (!applying) queueMicrotask(publish); });
  }
  autoRotateButton.addEventListener('change', publish);
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== parent || event.data?.type !== 'viewer-restore') return;
    const state = event.data.state;
    if (!state || typeof state.fields !== 'object') return;
    applying = true;
    try {
      for (const field of fields) {
        const value = state.fields[field.id];
        if (field.type === 'checkbox' && typeof value === 'boolean') field.checked = value;
        else if (typeof value === 'string') field.value = value;
        else continue;
      }
      if (typeof state.autoRotate === 'boolean') autoRotateButton.checked = state.autoRotate;
      applySettings();
    } finally { applying = false; }
  });
}
