const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
test('wheel zoom stays finite with fractional device pixel ratios', async () => {
 const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-zoom-'));
 const previousWindow = global.window;
 try {
  fs.copyFileSync('viewers/3d/js/lib/three/three.module.js', path.join(dir,'three.mjs'));
  fs.writeFileSync(path.join(dir,'orbit.mjs'), fs.readFileSync('viewers/3d/js/lib/three/addons/controls/OrbitControls.js','utf8').replace("from 'three'", "from './three.mjs'"));
  const THREE = await import(pathToFileURL(path.join(dir,'three.mjs')));
  const { OrbitControls } = await import(pathToFileURL(path.join(dir,'orbit.mjs')));
  for (const ratio of [0.5, 0.9, 1, 1.8, 2]) {
   global.window = { devicePixelRatio: ratio };
   const handlers = {};
   const element = { style: {}, clientWidth:800, clientHeight:450, addEventListener(type, fn) { handlers[type] = fn; }, removeEventListener() {} };
   const camera = new THREE.PerspectiveCamera(45, 800/450, .01, 1000);
   camera.position.set(0,0,4);
   const controls = new OrbitControls(camera, element);
   // No limits here: catch the underlying arithmetic bug, not its clamp.
   handlers.wheel({ deltaY:-100, preventDefault() {} });
   const closer = camera.position.length();
   assert(closer > 0 && closer < 4, `DPR ${ratio}: zoom in`);
   handlers.wheel({ deltaY:100, preventDefault() {} });
   assert(Number.isFinite(camera.position.length()));
   assert(Math.abs(camera.position.length() - 4) < 1e-8);
   controls.dispose();
  }
 } finally { global.window = previousWindow; fs.rmSync(dir, { recursive:true, force:true }); }
});
