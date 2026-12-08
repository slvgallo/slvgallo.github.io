import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ModelAppearance } from './appearance.js';

function isKnobPart(mesh, model) {
  for (let node = mesh; node; node = node.parent) {
    if (/^Knob_/i.test(node.name)) return true;
    if (node === model) break;
  }
  return false;
}

/**
 * 3Dビューア本体。
 * - FBX / GLB / glTF を読み込める
 * - 読み込んだモデルは大きさを自動で正規化し、カメラを合わせる
 * - アニメーション入りのモデルは AnimationMixer で再生できる
 */
export class Viewer {
  constructor(container, configuration = {}) {
    this.configuration = configuration;
    this.container = container;
    this.clock = new THREE.Clock();
    this.model = null;
    this.appearanceOptions = { mode: 'original', overrideColor: false, color: '#b8bec8' };
    this.appearance = null;
    this.mixer = null;
    this.clips = [];
    this.action = null;
    this.onClipsChange = null; // (clips) => void

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xebebeb);
    // アニメーションのルート姿勢と独立して、原点を中心に回転させる。
    this.modelPivot = new THREE.Group();
    this.scene.add(this.modelPivot);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    this.camera.position.set(0, 1.2, 3.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.prepend(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.zoomSpeed = 0.7;
    this.controls.target.set(0, 1, 0);
    this.viewMode = 'orbit';
    this.#setupFirstPerson();
    this.#setupIdleRotation();

    this.#setupLights();
    this.#setupGround();
    this.#setupEnvironment();
    this.#setupContactShadow();

    this.resizeObserver = new ResizeObserver(() => this.#resize());
    this.resizeObserver.observe(container);
    this.#resize();

    this.#setupVisibility();
  }

  #setupEnvironment() {
    // 小さなスタジオ環境を一度だけ生成。外部画像の通信は不要。
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (this.configuration.environment === 'softbox') {
      const { width, height } = canvas;
      // Broad, continuous bright and dark sides stay visible on metal bevels.
      const image = ctx.createImageData(width, height);
      const horizontalLight = Array.from({ length: width }, (_, x) =>
        Math.cos(Math.PI * 2 * (x + 0.5) / width - 1.2));
      for (let y = 0; y < height; y++) {
        const latitude = Math.PI * (0.5 - (y + 0.5) / height);
        const elevation = Math.sin(latitude);
        const horizontalWeight = Math.cos(latitude);
        for (let x = 0; x < width; x++) {
          const side = horizontalLight[x] * horizontalWeight;
          const level = 145 + 62 * elevation + 42 * side + 25 * side * side;
          const offset = 4 * (y * width + x);
          image.data[offset] = image.data[offset + 1] = image.data[offset + 2] = level;
          image.data[offset + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
    } else {
      ctx.fillStyle = '#707780';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      for (const [x, y, radius] of [[64, 38, 52], [190, 48, 35]]) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.35, '#e8ebf0');
        glow.addColorStop(1, 'rgba(232,235,240,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environmentTarget = pmrem.fromEquirectangular(texture);
    this.scene.environment = this.environmentTarget.texture;
    // FBXのPhong材質にも控えめな反射を付ける。
    this.reflectionTarget = new THREE.WebGLCubeRenderTarget(64);
    this.reflectionTarget.fromEquirectangularTexture(this.renderer, texture);
    texture.dispose();
    pmrem.dispose();
  }

  #setupContactShadow() {
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    const shadow = this.lights.key.shadow;
    shadow.mapSize.set(4096, 4096);
    Object.assign(shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.05, far: 12 });
    shadow.camera.updateProjectionMatrix();
    // VSM smears shadow-map texels smoothly and avoids vertical edge shimmer.
    shadow.bias = -0.00015;
    shadow.normalBias = 0.006;
    shadow.radius = 1;
    shadow.blurSamples = 12;
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
      new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false, shadowSide: THREE.BackSide }));
    this.contactShadow.rotation.x = -Math.PI / 2;
    // Keep the shadow receiver below model bottoms to avoid coplanar z-fighting.
    // Models are normalized to a longest dimension of 2.
    this.contactShadow.position.y = -0.002;
    this.contactShadow.receiveShadow = true;
    this.contactShadow.visible = false;
    this.modelPivot.add(this.contactShadow);
  }

  setRenderProfile(name) {
    const studio = name === 'studio';
    this.shadowStrength = 0.45;
    this.lights.ambient.groundColor.set(studio ? '#f3f0e9' : '#3a3d42');
    this.setAppearance({ roughness: studio ? 1 : 0.75, envMapIntensity: studio ? 0.3 : 1 });
  }

  setContactShadowVisible(visible) {
    this.contactShadow.visible = visible;
    this.lights.key.castShadow = this.contactShadow.visible;
    this.renderer.shadowMap.enabled = this.contactShadow.visible;
    // シャドウ有無によってマテリアルのシェーダー構成が変わる。
    this.scene.traverse((object) => {
      if (!object.material) return;
      for (const material of [].concat(object.material)) material.needsUpdate = true;
    });
  }

  #setupVisibility() {
    this.inViewport = false;
    this.rendering = false;
    this.frameCallback = () => this.#tick();
    this.visibilityObserver = new IntersectionObserver(([entry]) => {
      this.inViewport = entry.isIntersecting;
      this.#syncRendering();
    });
    this.visibilityObserver.observe(this.container);
    document.addEventListener('visibilitychange', () => this.#syncRendering(),
      { signal: this.inputAbort.signal });
  }

  #syncRendering() {
    const active = this.inViewport && !document.hidden;
    if (active === this.rendering) return;
    this.rendering = active;
    if (active) {
      this.clock.start();
      this.renderer.setAnimationLoop(this.frameCallback);
    } else {
      this.renderer.setAnimationLoop(null);
      this.clock.stop();
      this.keys.clear();
      this.heldKeys.clear();
      this.activePointers.clear();
      this.lookPointer = null;
      this.rotationSpeed = 0;
    }
  }

  #setupLights() {
    this.lightAnchor = 'model';
    this.lightRig = new THREE.Group();
    this.scene.add(this.lightRig);
    const ambient = new THREE.HemisphereLight(0xffffff, 0x3a3d42, 2.0);
    this.scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(3, 6, 4);
    this.lightRig.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xebebff, 1.0);
    rim.position.set(-4, 3, -4);
    this.lightRig.add(rim, rim.target);
    this.lights = { ambient, key, rim };
  }

  setLightAnchor(anchor) {
    if (anchor === 'model' || anchor === 'camera') this.lightAnchor = anchor;
  }

  #updateLightAnchor() {
    if (this.lightAnchor === 'camera') {
      this.lightRig.position.copy(this.controls.target);
      this.camera.getWorldQuaternion(this.lightRig.quaternion);
    } else if (this.model) {
      this.model.getWorldPosition(this.lightRig.position);
      this.model.getWorldQuaternion(this.lightRig.quaternion);
    } else {
      this.lightRig.position.set(0, 0, 0);
      this.lightRig.quaternion.identity();
    }
    // 半球光は位置ではなく方向を参照するため、回転だけを適用する。
    this.lights.ambient.position.set(0, 1, 0).applyQuaternion(this.lightRig.quaternion);
  }

  setLight(name, intensity, color) {
    const light = this.lights[name];
    if (!light) return;
    light.intensity = intensity;
    light.color.set(color);
  }

  setKeyDirection(azimuth, elevation) {
    const az = THREE.MathUtils.degToRad(azimuth);
    const el = THREE.MathUtils.degToRad(elevation);
    this.lights.key.position.set(
      8 * Math.cos(el) * Math.sin(az),
      8 * Math.sin(el),
      8 * Math.cos(el) * Math.cos(az)
    );
  }

  #setupGround() {
    this.grid = new THREE.GridHelper(10, 20, 0x4a4f57, 0x2f3338);
    this.grid.visible = false;
    this.modelPivot.add(this.grid);
  }

  #resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  #tick() {
    const delta = Math.min(this.clock.getDelta(), 0.1);
    this.mixer?.update(delta);
    if (this.viewMode === 'orbit') this.controls.update();
    else this.#moveFirstPerson(delta);
    this.#rotateWhenIdle(delta);
    this.#updateLightAnchor();
    // 環境光・補助光が強いほど床の影を薄くする。メインが0なら影も消える。
    const { key, ambient, rim } = this.lights;
    this.contactShadow.material.opacity = (this.shadowStrength ?? 0.45) * key.intensity /
      Math.max(key.intensity + ambient.intensity * 0.5 + rim.intensity * 0.5, 0.001);
    this.renderer.render(this.scene, this.camera);
  }

  setBackground(color) {
    this.scene.background.set(color);
  }

  #setupIdleRotation() {
    this.autoRotate = true;
    this.rotationSpeed = 0;
    this.lastInteraction = performance.now();
    this.activePointers = new Set();
    this.heldKeys = new Set();
    const options = { signal: this.inputAbort.signal, capture: true };
    const activity = () => { this.lastInteraction = performance.now(); };
    for (const event of ['pointermove', 'wheel', 'input', 'change', 'click', 'focusin']) {
      this.container.addEventListener(event, activity, options);
    }
    this.container.addEventListener('pointerdown', (e) => {
      this.activePointers.add(e.pointerId);
      activity();
    }, options);
    for (const event of ['pointerup', 'pointercancel']) {
      window.addEventListener(event, (e) => {
        this.activePointers.delete(e.pointerId);
        activity();
      }, options);
    }
    this.container.addEventListener('keydown', (e) => {
      this.heldKeys.add(e.code);
      activity();
    }, options);
    window.addEventListener('keyup', (e) => {
      this.heldKeys.delete(e.code);
      activity();
    }, options);
    const reset = () => {
      this.activePointers.clear();
      this.heldKeys.clear();
      activity();
    };
    window.addEventListener('blur', reset, options);
    document.addEventListener('visibilitychange', reset, options);
  }

  setAutoRotate(enabled) {
    this.autoRotate = enabled;
    this.lastInteraction = performance.now();
  }

  #rotateWhenIdle(delta) {
    if (!this.model || document.hidden) {
      this.rotationSpeed = 0;
      return;
    }
    const shouldRotate = this.autoRotate && !this.activePointers.size && !this.heldKeys.size &&
      performance.now() - this.lastInteraction >= 5000;
    const targetSpeed = shouldRotate ? (this.configuration.rotationSpeed ?? 0.5) : 0;
    // 約1秒かけて加減速。指数補間を積分し、フレームレートによる差を抑える。
    const easingTime = 0.22;
    const decay = Math.exp(-delta / easingTime);
    const difference = this.rotationSpeed - targetSpeed;
    const angle = targetSpeed * delta + difference * easingTime * (1 - decay);
    this.rotationSpeed = targetSpeed + difference * decay;
    if (!shouldRotate && this.rotationSpeed < 0.0001) this.rotationSpeed = 0;
    this.modelPivot.rotation.y = (this.modelPivot.rotation.y + angle) % (Math.PI * 2);
  }

  setFloorVisible(visible) {
    this.grid.visible = visible;
  }

  setAppearance(options) {
    this.appearanceOptions = { ...this.appearanceOptions, ...options };
    this.appearance?.apply(this.appearanceOptions);
  }

  setViewMode(mode) {
    if (mode === this.viewMode) return;
    this.keys.clear();
    this.lookPointer = null;
    if (mode === 'first-person') {
      this.orbitPosition = this.camera.position.clone();
      this.orbitTarget = this.controls.target.clone();
      this.lookRotation.setFromQuaternion(this.camera.quaternion, 'YXZ');
    } else {
      if (this.orbitPosition) this.camera.position.copy(this.orbitPosition);
      if (this.orbitTarget) this.controls.target.copy(this.orbitTarget);
    }
    this.viewMode = mode;
    this.controls.enabled = mode === 'orbit';
    if (this.controls.enabled) this.controls.update();
  }

  #setupFirstPerson() {
    const canvas = this.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', '3D model viewer. In First Person mode, use WASD to move and drag to look around.');
    this.keys = new Set();
    this.lookRotation = new THREE.Euler(0, 0, 0, 'YXZ');
    this.inputAbort = new AbortController();
    const options = { signal: this.inputAbort.signal };
    const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
    canvas.addEventListener('keydown', (e) => {
      if (this.viewMode !== 'first-person' || !movementKeys.includes(e.code)) return;
      e.preventDefault();
      this.keys.add(e.code);
    }, options);
    canvas.addEventListener('keyup', (e) => this.keys.delete(e.code), options);
    canvas.addEventListener('blur', () => this.keys.clear(), options);
    window.addEventListener('blur', () => { this.keys.clear(); this.lookPointer = null; }, options);
    canvas.addEventListener('pointerdown', (e) => {
      if (this.viewMode !== 'first-person' || e.button !== 0) return;
      canvas.focus({ preventScroll: true });
      this.lookPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    }, options);
    canvas.addEventListener('pointermove', (e) => {
      const pointer = this.lookPointer;
      if (this.viewMode !== 'first-person' || pointer?.id !== e.pointerId) return;
      this.lookRotation.y -= (e.clientX - pointer.x) * 0.003;
      this.lookRotation.x -= (e.clientY - pointer.y) * 0.003;
      this.lookRotation.x = THREE.MathUtils.clamp(this.lookRotation.x, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
      this.camera.quaternion.setFromEuler(this.lookRotation);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    }, options);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(event, () => { this.lookPointer = null; }, options);
    }
  }

  #moveFirstPerson(delta) {
    const pressed = (...codes) => codes.some((code) => this.keys.has(code)) ? 1 : 0;
    const movement = new THREE.Vector3(
      pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
      pressed('KeyE') - pressed('KeyQ'),
      pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp')
    );
    movement.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.lookRotation.y);
    this.camera.position.addScaledVector(movement, delta * 2);
  }

  /** URL から読み込む */
  async loadURL(url) {
    const ext = url.split('?')[0].split('.').pop().toLowerCase();
    const buffer = await fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
      return res.arrayBuffer();
    });
    const base = url.substring(0, url.lastIndexOf('/') + 1);
    return this.#parse(buffer, ext, base);
  }

  /** ドラッグ&ドロップなどの File から読み込む */
  async loadFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    return this.#parse(await file.arrayBuffer(), ext, '');
  }

  async #parse(buffer, ext, basePath) {
    let object, animations;

    if (ext === 'fbx') {
      object = new FBXLoader().parse(buffer, basePath);
      animations = object.animations;
    } else if (ext === 'glb' || ext === 'gltf') {
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const gltf = await loader.parseAsync(buffer, basePath);
      object = gltf.scene;
      animations = gltf.animations;
    } else {
      throw new Error(`Unsupported format: .${ext}. Use FBX, GLB or glTF.`);
    }

    this.#setModel(object, animations);
  }

  #setModel(object, animations) {
    this.#disposeModel();

    // 大きさを正規化: 高さ約2、足元を原点に、XZ中心を原点に
    object.updateMatrixWorld(true);
    object.traverse((mesh) => {
      if (mesh.isSkinnedMesh) mesh.skeleton.update();
    });
    // 包囲箱の近似ではなく実際の頂点で足元を合わせる（読み込み時のみ）。
    const box = new THREE.Box3().setFromObject(object, true);
    const size = box.getSize(new THREE.Vector3());
    const scale = 2 / Math.max(size.y, size.x, size.z, 1e-6);
    object.scale.multiplyScalar(scale);

    const fitted = new THREE.Box3().setFromObject(object, true);
    const center = fitted.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.z -= center.z;
    object.position.y -= fitted.min.y;

    this.modelPivot.rotation.set(0, 0, 0);
    this.rotationSpeed = 0;
    this.modelPivot.add(object);
    this.lastInteraction = performance.now() - 5000;
    this.model = object;
    object.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      // Keep the knob highlights free of self-shadow artifacts.
      mesh.receiveShadow = !isKnobPart(mesh, object);
      for (const material of [].concat(mesh.material)) {
        if (this.configuration.doubleSided) {
          material.side = THREE.DoubleSide;
          material.needsUpdate = true;
        }
        if (material.isMeshPhongMaterial && !material.envMap) {
          material.envMap = this.reflectionTarget.texture;
          material.combine = THREE.MixOperation;
          material.reflectivity = 0.12;
          material.needsUpdate = true;
        }
      }
    });
    this.appearance = new ModelAppearance(object);
    this.appearance.apply(this.appearanceOptions);

    // カメラをモデルに合わせる
    const h = fitted.max.y - fitted.min.y;
    this.controls.target.set(0, h / 2, 0);
    // Allow close inspection inside the model; bound only zooming out.
    const radius = fitted.getBoundingSphere(new THREE.Sphere()).radius;
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const fitDistance = radius / Math.sin(Math.min(halfFov, Math.atan(Math.tan(halfFov) * this.camera.aspect)));
    this.controls.minDistance = 0;
    this.controls.maxDistance = Math.max(fitDistance * 4, this.controls.minDistance * 2);
    this.camera.near = Math.max(radius / 1000, 0.001);
    this.camera.far = this.controls.maxDistance + radius * 10;
    this.camera.updateProjectionMatrix();
    // Fill more of the frame, with room for the model's depth and auto-rotation.
    const dimensions = fitted.getSize(new THREE.Vector3());
    const horizontalRadius = Math.hypot(dimensions.x, dimensions.z) / 2;
    const projectedHalfHeight = h / 2 + horizontalRadius * 0.05;
    const framingDistance = Math.max(
      projectedHalfHeight / Math.tan(halfFov),
      horizontalRadius / (Math.tan(halfFov) * this.camera.aspect)
    ) * (this.configuration.camera?.framingPadding ?? 1.12) + horizontalRadius;
    const distance = Math.min(framingDistance, this.controls.maxDistance);
    const initialCamera = this.configuration.camera;
    const direction = new THREE.Vector3(...(initialCamera?.direction ?? [0, 0.05, 1]));
    this.camera.position.copy(this.controls.target).addScaledVector(direction.normalize(), distance);
    if (initialCamera?.target) this.controls.target.fromArray(initialCamera.target);
    if (initialCamera?.position) this.camera.position.fromArray(initialCamera.position);
    if (initialCamera?.modelRotation) this.modelPivot.rotation.set(...initialCamera.modelRotation);
    this.camera.lookAt(this.controls.target);
    this.lookRotation.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.orbitPosition = this.camera.position.clone();
    this.orbitTarget = this.controls.target.clone();
    if (this.viewMode === 'orbit') this.controls.update();

    // アニメーション
    this.clips = animations ?? [];
    if (this.clips.length) {
      this.mixer = new THREE.AnimationMixer(object);
      this.playClip(0);
    }
    this.onClipsChange?.(this.clips);
  }

  /** アニメーションを切り替える(切り替え時はなめらかにつなぐ) */
  playClip(index, fade = 0.3) {
    if (!this.mixer || !this.clips[index]) return;
    const next = this.mixer.clipAction(this.clips[index]);
    next.reset().play();
    if (this.action && this.action !== next) this.action.crossFadeTo(next, fade, false);
    this.action = next;
  }

  setPaused(paused) {
    if (this.action) this.action.paused = paused;
  }

  #disposeModel() {
    if (!this.model) return;
    this.appearance?.dispose();
    this.appearance = null;
    this.modelPivot.remove(this.model);
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry?.dispose();
      [].concat(o.material).forEach((m) => {
        Object.values(m).forEach((v) => {
          if (v?.isTexture && v !== this.reflectionTarget.texture && v !== this.environmentTarget.texture) v.dispose();
        });
        m.dispose();
      });
    });
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.action = null;
    this.model = null;
    this.clips = [];
  }

  dispose() {
    this.inputAbort.abort();
    this.visibilityObserver.disconnect();
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.#disposeModel();
    this.controls.dispose();
    this.grid.geometry.dispose();
    this.grid.material.dispose();
    this.contactShadow.geometry.dispose();
    this.contactShadow.material.dispose();
    this.lights.key.shadow.dispose();
    this.scene.environment = null;
    this.environmentTarget.dispose();
    this.reflectionTarget.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
