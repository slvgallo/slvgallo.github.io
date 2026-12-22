import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

function setupLighting(scene) {
  // Studio illumination for the satin panel and the reflective knob edges.
  const studio = document.createElement('canvas');
  studio.width = 256;
  studio.height = 128;
  const ctx = studio.getContext('2d');
  const light = ctx.createLinearGradient(0, 0, 0, 128);
  light.addColorStop(0, '#efefef');
  light.addColorStop(.32, '#b5b6b8');
  light.addColorStop(.49, '#494b50');
  light.addColorStop(.66, '#c5c4c0');
  light.addColorStop(1, '#777777');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(30, 12, 59, 60);
  ctx.fillRect(187, 16, 17, 42);
  const environment = new THREE.CanvasTexture(studio);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.colorSpace = THREE.SRGBColorSpace;
  scene.environment = environment;
  const key = new THREE.DirectionalLight(0xfffaf4, .95);
  key.position.set(-.13, .32, -.11);
  const rim = new THREE.DirectionalLight(0xf0f6ff, .78);
  rim.position.set(.2, .15, .25);
  scene.add(key, rim, new THREE.HemisphereLight(0xffffff, 0xc0beb9, .5));
}

function prepareControls(instrument) {
  instrument.updateMatrixWorld(true);
  const knobs = [], switches = [], lamps = [], mounts = [];
  const center = mesh => new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
  const panelMaterial = instrument.getObjectByName('Panel').material;
  panelMaterial.envMapIntensity = 3.2;
  // The panel's baked occlusion uses UVs specific to the panel.
  const mountMaterial = panelMaterial.clone();
  mountMaterial.aoMap = null;
  instrument.traverse(part => {
    if (part.name.startsWith('ToggleMount_')) part.material = mountMaterial;
    if (part.name.startsWith('ToggleMount_') || part.name.endsWith('_Housing')) mounts.push(part);
    if (part.userData.role === 'knob') knobs.push(part);
    if (part.name.endsWith('_Lever')) switches.push(part);
    if (part.name.endsWith('_Lens')) lamps.push(part);
  });
  // The two rows have opposite numbering in the original CAD assembly.
  knobs.sort((a, b) => Math.abs(a.position.z - b.position.z) > .01
    ? a.position.z - b.position.z : a.position.x - b.position.x);
  for (const parts of [lamps, switches]) parts.sort((a, b) => center(a).x - center(b).x);
  if (knobs.length !== 16 || switches.length !== 8 || lamps.length !== 8) {
    throw Error('Unexpected sequencer model layout');
  }
  // A continuous cap covers the original indicator recess. Only the black dot
  // rotates, so the highlight stays aligned with the studio lighting.
  const cap = new THREE.CircleGeometry(.00635, 96);
  cap.rotateX(-Math.PI / 2);
  cap.computeTangents();
  const pointers = knobs.map(knob => {
    const top = knob.children.find(part => part.name.endsWith('_Top'));
    const mark = knob.children.find(part => part.name.endsWith('_BlackMark'));
    top.material.envMapIntensity = 1.55;
    top.material.metalness = .55;
    top.material.roughness = .28;
    top.material.anisotropy = .46;
    const height = knob.worldToLocal(center(top)).y;
    top.geometry = cap;
    top.position.set(0, height, 0);
    const pivot = new THREE.Group();
    knob.add(pivot);
    pivot.attach(mark);
    const markHeight = knob.worldToLocal(center(mark)).y;
    pivot.position.y = height - markHeight;
    return pivot;
  });
  // CAD meshes have offset origins. Scale around each control's panel anchor.
  function scaleControl(part, z) {
    const pivot = new THREE.Group();
    pivot.position.set(center(part).x, .003, z);
    instrument.add(pivot);
    pivot.attach(part);
    pivot.scale.setScalar(.92);
    return pivot;
  }
  mounts.forEach(part => scaleControl(part, .0125));
  const levers = switches.map(lever => scaleControl(lever, .0125));
  lamps.forEach(lamp => {
    scaleControl(lamp, -.0125);
    lamp.material = lamp.material.clone();
    lamp.material.color.setHex(0xe4e4e4);
  });
  return { pointers, levers, lamps };
}

export async function createInstrument(panel) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: instrument } = await loader.loadAsync('./model.glb');
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(Math.max(1.5, devicePixelRatio), 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .86;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  const scene = new THREE.Scene();
  scene.add(instrument);
  const camera = new THREE.OrthographicCamera(-.1125, .1125, .0625, -.0625, .01, 2);
  camera.position.set(0, .4, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);

  setupLighting(scene);
  const { pointers, levers, lamps } = prepareControls(instrument);
  const dials = [...panel.querySelectorAll('.knob-dial')];
  const buttons = [...panel.querySelectorAll('.step-toggle')];
  const leds = [...panel.querySelectorAll('.led')];
  let frame = 0;
  function draw() {
    frame = 0;
    pointers.forEach((pointer, index) => {
      const degrees = Number(dials[index].dataset.angle);
      pointer.rotation.y = Math.PI - THREE.MathUtils.degToRad(degrees);
    });
    levers.forEach((lever, index) => {
      lever.rotation.y = buttons[index].classList.contains('on') ? Math.PI : 0;
      const active = leds[index].classList.contains('active');
      lamps[index].material.emissive.setScalar(active ? 6 : .55);
    });
    renderer.render(scene, camera);
  }
  function queueDraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  panel.append(canvas);
  panel.classList.add('model-ready');
  const size = new THREE.Vector2(-1, -1);
  function resize() {
    const width = panel.clientWidth;
    const height = panel.clientHeight;
    if (width === size.x && height === size.y) return;
    size.set(width, height);
    renderer.setSize(width, height, false);
    draw();
  }
  resize();
  panel.removeAttribute('aria-busy');
  new ResizeObserver(resize).observe(panel);
  new MutationObserver(queueDraw).observe(panel, {
    subtree: true, attributes: true, attributeFilter: ['class', 'data-angle']
  });
}
