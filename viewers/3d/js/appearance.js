import * as THREE from 'three';

// 元の材質・テクスチャを保持し、表示用の材質だけを差し替える。
export class ModelAppearance {
  constructor(model) {
    this.originals = new Map();
    this.generated = new Set();
    model.traverse((mesh) => {
      if (mesh.isMesh) this.originals.set(mesh, mesh.material);
    });
  }

  apply({ mode, overrideColor, color, roughness = 0.75, envMapIntensity = 1 }) {
    this.restore();
    if (mode === 'original' && !overrideColor) return;
    const cache = new Map();
    const convert = (original) => {
      if (cache.has(original)) return cache.get(original);
      const options = {
        side: original.side,
        transparent: original.transparent,
        opacity: original.opacity,
        depthWrite: original.depthWrite,
      };
      // Preserve GLTFLoader's fallback for models without NORMAL attributes.
      const flatShading = original.flatShading === true || mode === 'flat';
      let material;
      if (mode === 'normals') {
        material = new THREE.MeshNormalMaterial({ ...options, flatShading });
      } else {
        options.color = mode === 'wireframe' ? '#626a75' : (overrideColor ? color : '#b8bec8');
        if (mode === 'wireframe') {
          material = new THREE.MeshBasicMaterial({ ...options, wireframe: true });
        } else {
          material = new THREE.MeshStandardMaterial({
            ...options, roughness, envMapIntensity, metalness: 0, flatShading,
          });
        }
        // 切り抜き用の透明度は、単色表示でも維持する。
        material.alphaMap = original.alphaMap ?? null;
        material.alphaTest = original.alphaTest;
      }
      cache.set(original, material);
      this.generated.add(material);
      return material;
    };
    for (const [mesh, original] of this.originals) {
      mesh.material = Array.isArray(original) ? original.map(convert) : convert(original);
    }
  }

  restore() {
    for (const [mesh, original] of this.originals) mesh.material = original;
    for (const material of this.generated) material.dispose();
    this.generated.clear();
  }

  dispose() {
    this.restore();
    this.originals.clear();
  }
}
