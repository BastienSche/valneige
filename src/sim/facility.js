import * as THREE from 'three';
import { lv, gx } from '../config.js';
import { heightAt } from '../world/terrain.js';

/** Bâtiment de service : file d'attente + places (guichets, tables, cabines…). */
export class Facility {
  constructor(entity) {
    this.e = entity;
    this.id = entity.id;
    this.def = entity.def;
    this.kind = entity.def.kind;
    this.mountain = entity.plot.mountain || null;
    this.queue = [];
    this.slots = [];
    this.today = { clients: 0, revenue: 0 };
    this.closed = false;
    this.coming = 0; // visiteurs en chemin
    this.priceMul = 1;
    this.refresh();
  }

  get level() { return this.e.level; }
  get door() { return this.e.door; }
  get price() { return this.def.price ? Math.max(1, Math.round(gx(this.def.price, this.level) * this.priceMul)) : 0; }
  get time() { return lv(this.def.time, this.level) || 5; }

  refresh() {
    const old = this.slots;
    this.slots = this.e.model.slots.map((s, i) => {
      const pos = this.e.toWorld(s.x, s.z, 0);
      const g = heightAt(pos.x, pos.z);
      pos.y = (s.y || 0) > 0.2 ? this.e.pos.y + s.y * this.e.ky : g + (s.y || 0);
      return { pos, yaw: (s.ry || 0) + this.e.rot, visible: !!s.visible, pose: s.pose || 'stand', occ: old[i]?.occ || null };
    });
    // reloge les occupants si l'indexation a changé
    for (const s of this.slots) if (s.occ) s.occ.action.slot = s;
    this.q = this.e.model.queue;
    this.max = this.q ? 22 : 0;
  }

  queueSpot(i, out = new THREE.Vector3()) {
    const q = this.q;
    const k = Math.min(i, this.max);
    const a = Math.min(k, q.fold);
    const b = Math.max(0, k - q.fold);
    const lx = q.head[0] + q.dir[0] * a * 1.15 + q.dir2[0] * b * 1.15;
    const lz = q.head[1] + q.dir[1] * a * 1.15 + q.dir2[1] * b * 1.15;
    this.e.toWorld(lx, lz, 0, out);
    out.y = heightAt(out.x, out.z);
    return out;
  }

  /** remplissage : servis, en file et en chemin, rapportés aux places */
  get load() {
    let n = this.queue.length + this.coming;
    for (const s of this.slots) if (s.occ) n++;
    return n / Math.max(1, this.slots.length);
  }
  get estWait() {
    const free = this.slots.filter((s) => !s.occ).length;
    if (free > this.queue.length) return 0;
    return ((this.queue.length + 1 - free) * this.time) / Math.max(1, this.slots.length);
  }

  update() {
    for (const s of this.slots) {
      if (s.occ) continue;
      const v = this.queue[0];
      if (!v) break;
      if (!v.action || v.action.f !== this) { this.queue.shift(); continue; }
      if (!v.action.near) break;
      this.queue.shift();
      s.occ = v;
      v.action.slot = s;
      v.action.phase = 'toSlot';
    }
  }

  leave(v) {
    const i = this.queue.indexOf(v);
    if (i >= 0) this.queue.splice(i, 1);
    for (const s of this.slots) if (s.occ === v) s.occ = null;
  }
}
