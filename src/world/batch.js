import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** calque des objets fusionnés : invisibles à l'écran mais toujours cliquables */
export const BATCHED = 2;

/**
 * Regroupe par matériau tout ce qui ne bouge pas (bâtiments, gares, pylônes) :
 * quelques appels de dessin au lieu de plusieurs centaines.
 */
export class Batch {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'batch';
    scene.add(this.group);
    this.src = [];
    this.wait = 0;
  }

  /** à appeler dès qu'un élément change ; fusionné de nouveau un peu plus tard */
  touch() {
    this.drop();
    this.wait = 0.7;
  }

  /** rend leur autonomie aux objets d'origine */
  drop() {
    for (const m of this.src) m.layers.set(0);
    this.src.length = 0;
    for (const m of this.group.children) m.geometry.dispose();
    this.group.clear();
  }

  update(dt, collect) {
    if (this.wait <= 0) return;
    this.wait -= dt;
    if (this.wait <= 0) this.build(collect());
  }

  build(roots) {
    this.drop();
    const by = new Map();
    const c = new THREE.Vector3();
    for (const root of roots) {
      if (!root.visible) continue;
      root.updateWorldMatrix(true, true);
      c.setFromMatrixPosition(root.matrixWorld);
      const zone = c.lengthSq() > 1 ? `${Math.floor(c.x / 110)},${Math.floor(c.z / 110)}` : '';
      root.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || !o.visible || o.userData.live || Array.isArray(o.material) || o.material.transparent) return;
        for (let p = o.parent; p && p !== root; p = p.parent) if (p.userData.live) return;
        const g = o.geometry;
        let z = zone;
        if (!z) { if (!g.boundingSphere) g.computeBoundingSphere(); c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); z = `${Math.floor(c.x / 110)},${Math.floor(c.z / 110)}`; }
        const key = `${z}|${o.material.uuid}|${g.index ? 1 : 0}|${Object.keys(g.attributes).sort().join()}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
        if (!by.has(key)) by.set(key, []);
        by.get(key).push(o);
      });
    }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const geos = list.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld));
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const m = new THREE.Mesh(merged, list[0].material);
      m.castShadow = list[0].castShadow;
      m.receiveShadow = list[0].receiveShadow;
      m.matrixAutoUpdate = false;
      this.group.add(m);
      for (const o of list) { o.layers.set(BATCHED); this.src.push(o); o.geometry.dispose(); }
    }
  }
}
