import { savedLook, lookPresets } from './render-presets.mjs';

const defaults = { ...savedLook, 'auto-rotate': true, 'view-mode': 'orbit' };
const ranges = {
  'ambient-intensity': [0, 5], 'key-intensity': [0, 5], 'rim-intensity': [0, 5],
  'light-azimuth': [-180, 180], 'light-elevation': [0, 90],
};
const choices = {
  'view-mode': ['orbit', 'first-person'], 'light-anchor': ['model', 'camera'],
  'geometry-mode': ['original', 'solid', 'wireframe', 'flat', 'normals'],
};
function settings(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid viewer settings');
  const result = {};
  for (const [key, val] of Object.entries(value)) {
    if (!Object.hasOwn(defaults, key)) throw Error(`Unknown viewer setting: ${key}`);
    if (typeof defaults[key] === 'boolean') {
      if (typeof val !== 'boolean') throw Error(`Invalid ${key}`);
      result[key] = val;
    } else if (ranges[key]) {
      const number = Number(val), [min, max] = ranges[key];
      if (!['string', 'number'].includes(typeof val) || String(val).trim() === '' || !Number.isFinite(number) || number < min || number > max) throw Error(`Invalid ${key}`);
      result[key] = String(number);
    } else {
      if (typeof val !== 'string' || (choices[key] ? !choices[key].includes(val) : !/^#[0-9a-f]{6}$/i.test(val))) throw Error(`Invalid ${key}`);
      result[key] = val;
    }
  }
  return result;
}
export function resolveConfig(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid viewer config');
  if (raw.version !== undefined && raw.version !== 1) throw Error('Unsupported viewer config version');
  const title = raw.title ?? '';
  if (typeof title !== 'string') throw Error('Invalid viewer title');
  const common = settings(raw.settings);
  const presets = {}, looks = {};
  for (const [id, preset] of Object.entries(lookPresets)) {
    presets[id] = { ...defaults, ...settings(preset.settings) };
    looks[id] = { label: preset.label, profile: preset.profile };
  }
  const work = raw.work ?? {};
  const base = work.base ?? 'studio';
  if (!Object.hasOwn(lookPresets, base)) throw Error('Invalid work preset base');
  presets.work = { ...presets[base], ...common, ...settings(work.settings) };
  looks.work = { label: 'Custom', profile: lookPresets[base].profile };
  const look = raw.look ?? 'saved';
  if (!Object.hasOwn(presets, look)) throw Error('Invalid viewer look');
  const camera = { framingPadding: 1.12, ...raw.camera };
  if (!Number.isFinite(camera.framingPadding) || camera.framingPadding < 1 || camera.framingPadding > 3) throw Error('Invalid camera framingPadding');
  for (const key of ['position', 'target', 'modelRotation', 'direction']) {
    if (camera[key] !== undefined && (!Array.isArray(camera[key]) || camera[key].length !== 3 || !camera[key].every(Number.isFinite))) throw Error(`Invalid camera ${key}`);
  }
  if (camera.direction?.every(value => value === 0)) throw Error('Camera direction must be nonzero');
  if (camera.position && camera.target && camera.position.every((v, i) => v === camera.target[i])) throw Error('Camera position must differ from target');
  const rotationSpeed = raw.rotationSpeed ?? 0.5;
  if (!Number.isFinite(rotationSpeed) || rotationSpeed < 0 || rotationSpeed > 10) throw Error('Invalid rotationSpeed');
  const doubleSided = raw.doubleSided ?? false;
  if (typeof doubleSided !== 'boolean') throw Error('Invalid doubleSided');
  const environment = raw.environment ?? 'default';
  if (!['default', 'softbox'].includes(environment)) throw Error('Invalid viewer environment');
  return { title, look, presets, looks, camera, rotationSpeed, doubleSided, environment };
}
export async function loadConfig(url) {
  if (!url) return resolveConfig();
  const resolved = new URL(url, location.href);
  if (resolved.origin !== location.origin) throw Error('Viewer config must be same-origin');
  const response = await fetch(resolved);
  if (!response.ok) throw Error('Could not load viewer configuration');
  return resolveConfig(await response.json());
}
