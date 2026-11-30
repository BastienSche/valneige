import * as THREE from 'three';
import {
  SLOPES, FUN, DIFF, GAPS_X, STREET_Z, SNOW_Z, T_OPEN, T_CLOSE, T_LAST_ARRIVAL, T_ARRIVE, T_END, BUS_STOP, ALLEYS, BUILDINGS, ECON, lv, gx,
} from '../config.js';
import { heightAt } from '../world/terrain.js';
import { talent } from '../meta.js';
import { randomLook } from '../world/people.js';
import { rand, chance, pick, clamp, angleLerp, weightedPick, smoothstep } from '../util.js';

const WALK = 5.2;
const SKATE = 8;
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
let nextId = 1;

class Visitor {
  constructor(sim, opts) {
    this.id = nextId++;
    this.sim = sim;
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.pose = 'walk';
    this.phase = rand(10);
    this.size = opts.child ? 0.72 : rand(0.94, 1.06);
    this.zone = 'village';
    this.skill = opts.skill;
    this.sat = 42 + opts.bonus;
    this.runs = opts.runs;
    this.runsDone = 0;
    this.done = {};
    this.hunger = rand(5, 50);
    this.bladder = rand(0, 45);
    this.hasTicket = false;
    this.needsGear = opts.needsGear;
    this.hasGear = !opts.needsGear;
    this.maxRatio = rand(1.08, 1.75) + (ECON.crowd - 1) * 0.25; // les clients fortunés regardent moins les prix
    this.lodger = opts.lodger;
    this.lesson = false;
    this.plan = [];
    this.action = null;
    this.readyForLift = false;
    this.spent = 0;
    this.apres = 0;
    this.slot = -1;
    this.alive = true;
    this.hateWait = 0;
  }

  get onSnow() { return this.zone !== 'village'; }

  /** appelé par la remontée quand on embarque */
  onBoard(lift) {
    this.readyForLift = false;
    this.action = { t: 'ride', lift };
    this.pitch = 0;
    this.roll = 0;
  }
}

export class VisitorSim {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.list = [];
    this.spawnAcc = 0;
    this.morningGuests = [];
    this.parked = {}; // voitures par parking
    for (const id in this.world.lifts) this.bindLift(id);
  }

  bindLift(id) {
    this.world.lifts[id].onUnload = (v, lift) => this._unload(v, lift);
  }

  get count() { return this.list.length; }

  // ────────── apparition ──────────
  spawn(opts = {}) {
    const G = this.game;
    const look = randomLook();
    const slot = this.world.people.alloc(look);
    if (slot < 0) return null;
    const nSlopes = G.builtSlopes();
    const blue = nSlopes.filter((s) => s.def.diff === 'blue' || s.def.diff === 'park').length;
    const hard = nSlopes.filter((s) => s.def.diff === 'red').length;
    const black = nSlopes.filter((s) => s.def.diff === 'black').length + nSlopes.filter((s) => s.def.diff === 'extreme').length * 1.6;
    const skill = weightedPick([0, 1, 2], (k) => [0.55, 0.28 + blue * 0.1 + hard * 0.1, 0.08 + hard * 0.1 + black * 0.18][k]);
    const rental = !!G.best('rental');
    const v = new Visitor(this, {
      skill,
      bonus: Math.min(14, G.buildingAppeal() * 0.16) + (G.state.powder ? 5 : 0) + (G.state.weather === 'sun' ? 2 : G.state.weather === 'fog' ? -4 : 0) + 1.2 * talent('accueil') + Math.min(14, G.idsOf('garderie').reduce((a, id) => a + 1.4 * Math.min(8, G.state.plots[id]), 0)),
      runs: 2 + Math.floor(rand(1, 5)),
      needsGear: opts.guest ? false : chance(rental ? 0.45 : 0.14),
      child: skill === 0 && chance(0.35),
      lodger: chance(0.45),
    });
    v.slot = slot;
    if (opts.guest) {
      // forfait séjour : pas de passage en caisse
      v.hasTicket = true;
      G.earn('forfaits', Math.round(G.state.ticketPrice * 0.85), G.choose('ticket', null)?.e);
    }
    if (opts.door) {
      v.pos.copy(opts.door);
    } else if (G.idsOf('parking').length) {
      // chacun se gare dans le parking le moins rempli, et y revient le soir
      v.park = weightedPick(G.idsOf('parking'), (id) => { const c = gx(BUILDINGS.parking.capacity, G.state.plots[id], 1.05); return Math.sqrt(c) / (1 + ((this.parked[id] || 0) / c) * 2) ** 2; });
      this.parked[v.park] = (this.parked[v.park] || 0) + 1;
      v.pos.copy(this.world.plots[v.park].door).add(_t.set(rand(-9, 9), 0, rand(0, 6)));
      const c = (G.park[v.park] ||= { n: 0, r: 0 });
      if (!opts.quiet) c.n++;
      const pf = G.opt('plot', v.park).fee || 0;
      if (pf && !opts.quiet) { const a = pf * 2 * G.mult; G.earn('parking', a, this.world.plots[v.park]); c.r += a; v.sat -= pf * 1.3; }
    } else v.pos.set(BUS_STOP.x + rand(-4, 4), 0, BUS_STOP.z + rand(-1, 1));
    v.pos.y = heightAt(v.pos.x, v.pos.z);
    this.list.push(v);
    G.state.today.visitors++;
    G.state.totals.visitors++;
    return v;
  }

  remove(v) {
    if (!v.alive) return;
    v.alive = false;
    if (v.park && this.parked[v.park] > 0) this.parked[v.park]--;
    const a = v.action;
    if (a) {
      if (a.f) a.f.leave(v);
      if (a.lift) a.lift.leaveQueue(v);
      if (a.slope) a.slope.skiers--;
    }
    this.world.people.release(v.slot);
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
  }

  finish(v) {
    // note laissée en partant
    this.game.recordReview(v);
    this.remove(v);
  }

  // ────────── itinéraires ──────────
  _street(x) { return new THREE.Vector3(x + rand(-0.8, 0.8), 0, STREET_Z + rand(-3, 3)); }
  _gap(x0, x1) {
    let best = GAPS_X[0], bd = 1e9;
    for (const g of GAPS_X) {
      const d = Math.abs(g - x0) + Math.abs(g - x1);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }

  /** rue : 0 = principale, 1 = quartier sud, 2 = coteau */
  _lane(z) { const D = this.game.state.districts; return z > 156 && D.coteau ? 2 : z > 108 && D.sud ? 1 : 0; }
  _laneZ(k) { return [STREET_Z, 130, 182][k] + rand(-2.4, 2.4); }
  _alley(x) { let b = ALLEYS[0]; for (const a of ALLEYS) if (Math.abs(a - x) < Math.abs(b - x)) b = a; return b + rand(-1, 1); }
  /** d'un point à une rue donnée */
  _lanes(x0, k0, x1, k1) {
    const pts = [];
    if (k0 === k1) { if (Math.abs(x0 - x1) > 5) pts.push(new THREE.Vector3(x0, 0, this._laneZ(k0)), new THREE.Vector3(x1, 0, this._laneZ(k0))); return pts; }
    pts.push(new THREE.Vector3(x0, 0, this._laneZ(k0)));
    let k = k0, x = x0;
    while (k !== k1) {
      const n = k + Math.sign(k1 - k);
      const a = Math.max(k, n) === 2 ? 16 + rand(-1, 1) : this._alley((x + x1) / 2);
      pts.push(new THREE.Vector3(a, 0, this._laneZ(k)), new THREE.Vector3(a, 0, this._laneZ(n)));
      x = a;
      k = n;
    }
    pts.push(new THREE.Vector3(x1 + rand(-0.8, 0.8), 0, this._laneZ(k1)));
    return pts;
  }

  route(v, target, zone) {
    const pts = [];
    // on sort et on arrive par le chemin de l'établissement
    const W = this.world.ways;
    const A = v.zone === 'village' ? W.at(v.pos.x, v.pos.z, 7) : null, B = zone === 'village' ? W.at(target.x, target.z, 4) : null;
    if (A && A === B) return { t: 'walk', pts: [target.clone()], i: 0, zone };
    const a = A?.pts[A.pts.length - 1], b = B?.pts[B.pts.length - 1];
    const jit = rand(-0.6, 0.6), P = ([x, z]) => new THREE.Vector3(x + jit, 0, z + jit * 0.5);
    if (A) pts.push(...A.pts.slice(1).map(P));
    const x0 = a ? a[0] : v.pos.x, x1 = b ? b[0] : target.x;
    const k0 = this._lane(a ? a[1] : v.pos.z), k1 = this._lane(b ? b[1] : target.z);
    if (v.zone === 'village' && zone === 'village') {
      pts.push(...this._lanes(x0, k0, x1, k1));
    } else if (v.zone === 'village' && zone === 'snow') {
      const g = this._gap(x0, x1) + rand(-1.2, 1.2);
      pts.push(...this._lanes(x0, k0, g, 0), this._street(g), new THREE.Vector3(g, 0, SNOW_Z));
    } else if (v.zone === 'snow' && zone === 'village') {
      const g = this._gap(x0, x1) + rand(-1.2, 1.2);
      pts.push(new THREE.Vector3(g, 0, SNOW_Z), this._street(g), ...this._lanes(g, 0, x1, k1));
    }
    if (B) pts.push(...B.pts.slice(1).reverse().map(P));
    pts.push(target.clone());
    return { t: 'walk', pts, i: 0, zone };
  }

  // ────────── décisions ──────────
  decide(v) {
    const G = this.game;
    const t = G.state.minutes;
    const closing = t >= T_CLOSE - 15;
    if (v.zone.startsWith('top:')) return this._decideTop(v);
    if (v.zone.startsWith('mid:')) return this._decideMid(v);
    if (v.leaving) return this._planLeave(v);

    if (!v.hasTicket) {
      if (closing) { v.leaving = true; return this._planLeave(v); }
      return this._goFacility(v, G.choose('ticket', v));
    }
    if (!v.hasGear) {
      const loc = G.choose('rental', v);
      if (loc) return this._goFacility(v, loc);
      if (!v.gearMiss) {
        v.gearMiss = true;
        G.complain('rental');
        v.sat -= 12;
        G.bubble(v, '🎿❓');
        v.leaving = true;
        if (chance(0.6)) return this._goFacility(v, this._pickFood(v, 'village'));
      }
      return this._planLeave(v);
    }
    // besoins pressants
    if (v.bladder > 68 && !v.skipWC) {
      const wc = G.choose('toilet', v);
      if (wc && wc.queue.length < wc.slots.length * 3 + 5) return this._goFacility(v, wc);
      v.skipWC = true;
      v.sat -= 9;
      G.complain('toilet');
      G.bubble(v, '😖');
    }
    if (v.hunger > 70 && !v.skipFood) {
      const f = this._pickFood(v, 'village');
      if (f) return this._goFacility(v, f);
      v.skipFood = true;
      v.sat -= 6;
      G.complain('food');
      G.bubble(v, '🍔❓');
    }
    if (closing || v.runs <= 0) return this._evening(v);

    // petite pause boutique ou patinoire entre deux descentes
    if (v.runsDone > 1 && !v.strolled && chance(0.28)) {
      v.strolled = true;
      const l = this._pickLeisure(v);
      if (l) return this._goFacility(v, l);
    }

    // cours de ski
    const school = G.choose('school', v);
    if (school && !v.lesson && v.skill === 0 && v.runsDone <= 1 && school.queue.length < 8 && chance(0.6)) {
      v.lesson = true;
      return this._goFacility(v, school);
    }
    v.lesson = v.lesson || v.runsDone > 1;

    const lift = this._pickLift(v);
    if (!lift) { v.runs = 0; return this._evening(v); }
    return this._goLift(v, lift);
  }

  _goFacility(v, f) {
    if (!f) return this._planLeave(v);
    if (f.kind !== 'ticket' && f.queue.length > f.slots.length * 2 + 9) {
      v.sat -= 4;
      this.game.complain('wait');
      if (f.kind === 'food') v.hunger = Math.min(v.hunger, 62);
      if (f.kind === 'rental' || f.kind === 'school') { v.hasGear = true; }
      if (f.kind === 'toilet') v.bladder = 55;
      return [{ t: 'wait', time: 0.5 }];
    }
    f.coming++;
    const spot = f.queueSpot(f.queue.length, new THREE.Vector3());
    const acts = [];
    if (f.mountain) acts.push({ t: 'walk', pts: [spot], i: 0, zone: v.zone });
    else acts.push(this.route(v, spot, 'village'));
    acts.push({ t: 'facility', f, phase: 'queue', waited: 0, near: false });
    return acts;
  }

  /** loisirs et boutiques pas encore visités */
  _pickLeisure(v) {
    const G = this.game;
    const opts = Object.values(G.facilities).filter((f) => (f.kind === 'fun' || f.kind === 'shop') && !f.closed && !v.seen?.includes(f.def) && (!f.def.night || G.state.minutes > 15 * 60) && f.queue.length < f.slots.length + 5);
    return G.pickFacility(opts, v, (f) => 1 + f.def.sat * 0.2 + f.level * 0.3);
  }

  _pickFood(v, where) {
    const G = this.game;
    const opts = Object.values(G.facilities).filter((f) => f.kind === 'food' && !f.closed && (where === 'village' ? !f.mountain : f.mountain === where) && f.queue.length < f.slots.length + 8);
    return G.pickFacility(opts, v, (f) => 1 + f.def.hunger / 40 + f.level * 0.4);
  }

  /** @param from  plateau de départ (id de remontée) ; rien = village */
  _pickLift(v, from) {
    const lifts = Object.values(this.world.lifts).filter((l) => l.built && l.anim >= 1 && l.def.from === from && !l.def.at && !l.closed && l.def.slopes.some((s) => this.world.slopes[s]?.open));
    return weightedPick(lifts, (l) => {
      let best = 0;
      for (const sid of l.def.slopes) {
        const s = this.world.slopes[sid];
        if (!s?.open || s.access > v.skill) continue;
        const n = v.done[sid] || 0;
        best = Math.max(best, FUN[s.def.diff][v.skill] * (1 / (1 + n * 0.6)) * s.quality);
      }
      // un plateau qui dessert d'autres remontées attire davantage
      if (l.def.massif) best = Math.max(best, 0.75) + 0.22 * Object.values(this.world.lifts).filter((x) => x.built && x.def.from === l.id).length;
      if (best < 0.15) return 0.0001;
      const dist = Math.abs(l.base.x - v.pos.x) / 160;
      return (best * best) / (1 + l.queueWait / 14 + dist);
    });
  }

  _goLift(v, lift) {
    const spot = lift.queueSpot(lift.queue.length, new THREE.Vector3());
    return [this.route(v, spot, this._baseZone(lift)), { t: 'liftQueue', lift, waited: 0 }];
  }

  /** zone où se trouve la gare basse d'une remontée */
  _baseZone(lift) { return lift.def.at ? 'mid:' + lift.id : lift.def.from ? 'top:' + lift.def.from : 'snow'; }

  /** au bord d'une piste, devant une remontée : on la prend ou on repart en glissant */
  _decideMid(v) {
    const lift = this.world.lifts[v.zone.slice(4)];
    const s = lift && this.world.slopes[lift.def.at?.slope];
    if (!s?.built) {
      v.zone = 'snow';
      v.pos.set(clamp(v.pos.x, -100, 100), 0, 40);
      return [{ t: 'wait', time: 0.2 }];
    }
    if (!this._homeward(v) && this._useful(lift) && !v.skipMid) return this._goLift(v, lift);
    v.skipMid = false;
    const a = this._skiAction(v, s, Math.min(s.length - 4, lift.def.at.d + 1));
    a.stop = null;
    const p = s.path.sample(a.d, 0, new THREE.Vector3());
    return [{ t: 'walk', pts: [p], i: 0, zone: v.zone }, a];
  }

  _useful(l) { return l.built && l.anim >= 1 && !l.closed && l.def.slopes.some((x) => this.world.slopes[x]?.open); }
  _homeward(v) { return v.leaving || this.game.state.minutes >= T_CLOSE - 25 || v.runs <= 1 || v.bladder > 72 || v.hunger > 88; }
  /** cette piste ramène-t-elle au village ? */
  _toVillage(s, n = 0) {
    if (s.def.to) return false;
    if (!s.def.join || n > 6) return true;
    const t = this.world.slopes[s.def.join.slope];
    return t?.built ? this._toVillage(t, n + 1) : true;
  }

  _decideTop(v) {
    const G = this.game;
    const lid = v.zone.slice(4);
    const lift = this.world.lifts[lid];
    // restaurant d'altitude
    if (!v.topEaten && v.hunger > 42 && G.state.minutes < T_CLOSE) {
      const f = this._pickFood(v, lid);
      if (f) {
        v.topEaten = true;
        return this._goFacility(v, f);
      }
    }
    let opts = (lift?.def.slopes || []).map((s) => this.world.slopes[s]).filter((s) => s?.open);
    const fit = opts.filter((s) => s.access <= v.skill);
    if (fit.length) opts = fit;
    // plateau : on reprend une remontée tant qu'on a envie de skier ici
    const home = this._homeward(v);
    if (!home) {
      const up = this._pickLift(v, lid);
      if (up && chance(opts.length ? 0.78 : 1)) return this._goLift(v, up);
    } else {
      const down = opts.filter((s) => this._toVillage(s));
      if (down.length) opts = down;
    }
    if (!opts.length) {
      // plus aucune piste ici : redescente en navette
      v.zone = 'snow';
      v.pos.set(clamp(v.pos.x, -100, 100), 0, 40);
      return [{ t: 'wait', time: 0.2 }];
    }
    let slope = weightedPick(opts, (s) => {
      const n = v.done[s.id] || 0;
      const f = (FUN[s.def.diff][v.skill] * s.quality) / (1 + n * 0.5);
      return f * f + 0.004;
    });
    if (!slope) slope = opts[0];
    const acts = [];
    const start = slope.path.sample(0.5, rand(-2, 2), new THREE.Vector3());
    acts.push({ t: 'walk', pts: [start], i: 0, zone: v.zone });
    acts.push(this._skiAction(v, slope));
    return acts;
  }

  _skiAction(v, slope, d0 = 0.5) {
    const hw = slope.def.width / 2 - 1.1;
    const amp = [0.85, 0.75, 0.6][v.skill] * hw * rand(0.75, 1);
    const wl = [26, 24, 19][v.skill] * rand(0.85, 1.2);
    const diffK = { green: 0.5, blue: 0.9, red: 1.6, black: 2.2, park: 1.5, extreme: 3.2 }[slope.def.diff] * [1.15, 1, 0.85][slope.groom + 1];
    const pf = clamp([0.16, 0.06, 0.03][v.skill] * diffK, 0, 0.5);
    return {
      t: 'ski', slope, d: d0, stop: this._midLift(v, slope, d0), phase: rand(Math.PI * 2), amp, wl, side: rand(-0.15, 0.15) * hw,
      speed: DIFF[slope.def.diff].speed * [0.82, 1, 1.18][v.skill] * rand(0.9, 1.12),
      fallAt: chance(pf) ? Math.max(d0 + 12, slope.length * rand(0.25, 0.8)) : -1, fall: 0, jump: 0, jumps: 0,
      doJumps: slope.kickers.length && (v.skill > 0 || chance(0.3)),
      ...(slope.gates.length ? { amp: slope.def.width * 0.27, wl: 22, side: 0, phase: -Math.PI / 2 - (14 * Math.PI * 2) / 22 } : {}),
    };
  }

  /** remontée à prendre en cours de descente */
  _midLift(v, slope, d0) {
    if (this._homeward(v)) return null;
    const opts = Object.values(this.world.lifts).filter((l) => l.def.at?.slope === slope.id && l.def.at.d > d0 + 14 && this._useful(l) && l.queue.length < 60);
    return opts.length && chance(0.6) ? pick(opts) : null;
  }

  _evening(v) {
    const G = this.game;
    const t = G.state.minutes;
    if (v.apres < 3 && t > 14 * 60 && t < T_END - 45) {
      const leisure = this._pickLeisure(v);
      if (leisure && chance(0.6)) { v.apres++; return this._goFacility(v, leisure); }
      const spa = G.choose('spa', v);
      if (spa && !v.spaDone && chance(0.4) && spa.queue.length < 6) {
        v.spaDone = true; v.apres++;
        return this._goFacility(v, spa);
      }
      const f = this._pickFood(v, 'village');
      if (f && chance(0.6)) {
        v.apres++;
        return this._goFacility(v, f);
      }
    }
    // hébergement
    if (v.lodger && t > 15 * 60) {
      const lodge = G.findLodging();
      if (lodge) {
        G.reserveLodging(lodge.id);
        return [this.route(v, lodge.door, 'village'), { t: 'lodge', id: lodge.id }];
      }
      if (G.hasLodging() && !v.noRoom) { v.noRoom = true; G.complain('lodging'); }
    }
    v.leaving = true;
    return this._planLeave(v);
  }

  _planLeave(v) {
    v.leaving = true;
    const pid = v.park && this.game.state.plots[v.park] ? v.park : this.game.idsOf('parking')[0];
    const pk = pid ? this.world.plots[pid].door : _t.set(BUS_STOP.x, 0, BUS_STOP.z);
    const tgt = new THREE.Vector3(pk.x + rand(-5, 5), 0, pk.z + rand(-1, 3));
    return [this.route(v, tgt, 'village'), { t: 'exit' }];
  }

  _unload(v, lift) {
    v.pos.copy(lift.unloadPoint).add(_t.set(rand(-1.5, 1.5), 0, rand(-1.5, 1.5)));
    v.pos.y = heightAt(v.pos.x, v.pos.z);
    v.zone = 'top:' + lift.id;
    v.topEaten = false;
    v.pose = 'skate';
    v.pitch = 0;
    v.action = null;
    v.sat += { teleski: 0, telesiege: 0.6, telecabine: 1.2, telepherique: 1.8 }[lift.type] * (1 + lift.level * 0.15);
  }

  // ────────── boucle ──────────
  update(dt) {
    const G = this.game;
    this._spawnLoop(dt);
    // qui est en chemin vers où (recompté souvent : rien ne peut se perdre)
    if ((this._ct = (this._ct || 0) - dt) < 0) {
      this._ct = 0.35;
      for (const id in G.facilities) G.facilities[id].coming = 0;
      for (const v of this.list) for (const p of v.plan) if (p.t === 'facility') p.f.coming++;
    }
    for (const id in G.facilities) G.facilities[id].update();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const v = this.list[i];
      if (!v) continue;
      this._step(v, dt);
    }
  }

  render() {
    for (const v of this.list) this.world.people.write(v);
    this.world.people.commit();
  }

  _spawnLoop(dt) {
    const G = this.game;
    const t = G.state.minutes;
    if (t < T_ARRIVE - 10 || t > T_LAST_ARRIVAL) return;
    // clients ayant dormi sur place
    if (this.morningGuests.length && t > T_ARRIVE + 10) {
      this._mg = (this._mg || 0) + dt;
      if (this._mg > 0.9) {
        this._mg = 0;
        const door = this.morningGuests.pop();
        this.spawn({ guest: true, door });
      }
    }
    const rate = G.arrivalRate();
    this.spawnAcc += rate * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.list.length >= G.capacity()) {
        G.state.today.refused++;
        continue;
      }
      this.spawn();
    }
  }

  _move(v, target, speed, dt) {
    const dx = target.x - v.pos.x, dz = target.z - v.pos.z;
    const d = Math.hypot(dx, dz);
    const step = speed * dt;
    v.phase += dt * 9;
    if (d <= step + 0.02) {
      v.pos.x = target.x;
      v.pos.z = target.z;
      v.pos.y = heightAt(v.pos.x, v.pos.z);
      return true;
    }
    v.pos.x += (dx / d) * step;
    v.pos.z += (dz / d) * step;
    v.pos.y = heightAt(v.pos.x, v.pos.z);
    v.yaw = angleLerp(v.yaw, Math.atan2(dx, dz), clamp(dt * 12, 0, 1));
    return false;
  }

  _gait(v) {
    const sk = v.hasGear && v.hasTicket && (v.zone !== 'village' ? true : v.pos.z < 43) && v.pos.z < 43;
    v.pose = sk ? 'skate' : 'walk';
    v.roll = 0;
    v.pitch = 0;
    return (sk ? SKATE : WALK) * (v.size < 0.8 ? 0.9 : 1);
  }

  _step(v, dt) {
    const G = this.game;
    v.hunger += dt * 0.17;
    v.bladder += dt * 0.2;
    if (!v.action) {
      if (!v.plan.length) v.plan = this.decide(v) || [];
      v.action = v.plan.shift() || { t: 'wait', time: 1 };
      this._start(v);
    }
    const a = v.action;
    switch (a.t) {
      case 'walk': {
        const sp = this._gait(v);
        if (this._move(v, a.pts[a.i], sp, dt)) {
          a.i++;
          if (a.i >= a.pts.length) {
            v.zone = a.zone;
            v.action = null;
          }
        }
        break;
      }
      case 'wait':
        a.time -= dt;
        v.pose = 'stand';
        if (a.time <= 0) v.action = null;
        break;
      case 'facility':
        this._stepFacility(v, a, dt);
        break;
      case 'liftQueue':
        this._stepLiftQueue(v, a, dt);
        break;
      case 'ride':
        break;
      case 'ski':
        this._stepSki(v, a, dt);
        break;
      case 'lodge':
        if (G.lodgeVisitor(v, a.id)) this.finish(v);
        else { v.lodger = false; v.action = null; v.plan = this._planLeave(v); }
        break;
      case 'exit':
        this.finish(v);
        break;
    }
  }

  _start(v) {
    const a = v.action;
    if (a.t === 'facility') a.f.queue.push(v);
    else if (a.t === 'liftQueue') {
      a.lift.queue.push(v);
      v.readyForLift = false;
    } else if (a.t === 'ski') a.slope.skiers++;
  }

  _stepFacility(v, a, dt) {
    const f = a.f;
    const G = this.game;
    if (a.phase === 'queue') {
      const i = f.queue.indexOf(v);
      if (i < 0) { v.action = null; return; }
      f.queueSpot(i, _t);
      const sp = this._gait(v);
      const there = this._move(v, _t, sp, dt);
      if (there) {
        v.pose = 'stand';
        const p = i === 0 ? f.e.pos : f.queueSpot(i - 1, _u);
        v.yaw = angleLerp(v.yaw, Math.atan2(p.x - v.pos.x, p.z - v.pos.z), clamp(dt * 8, 0, 1));
      }
      a.near = there || v.pos.distanceToSquared(_t) < 1.5;
      a.waited += dt;
      if (a.waited > 14) {
        v.sat -= dt * 0.35;
        if (a.waited > 24 && !a.grumble) {
          a.grumble = true;
          G.complain(f.kind === 'ticket' ? 'waitTicket' : f.kind === 'toilet' ? 'toilet' : 'wait');
          G.bubble(v, '😤');
        }
      }
      if (G.state.minutes > T_END - 20 && f.kind !== 'lodging') { f.leave(v); v.leaving = true; v.action = null; }
    } else if (a.phase === 'toSlot') {
      const s = a.slot;
      const sp = this._gait(v);
      if (this._move(v, s.pos, sp, dt)) {
        a.phase = 'serve';
        a.timer = f.time * rand(0.8, 1.2);
        v.pos.copy(s.pos);
        v.yaw = s.yaw;
        v.pose = s.visible ? s.pose : 'hidden';
        if (!this._serve(v, f)) {
          f.leave(v);
          v.leaving = true;
          v.zone = 'village';
          v.action = null;
          v.plan = [];
        }
      } else if (s.pos.y > v.pos.y + 0.3 && v.pos.distanceToSquared(s.pos) < 40) v.pos.y = Math.max(v.pos.y, s.pos.y * 0.98);
    } else {
      const s = a.slot;
      v.phase += dt * 4;
      v.pose = s.visible ? s.pose : 'hidden';
      v.pos.copy(s.pos);
      v.yaw = s.yaw;
      a.timer -= dt;
      if (a.timer <= 0) {
        s.occ = null;
        this._served(v, f);
        if (!s.visible) {
          v.pos.copy(f.door);
          v.pos.y = heightAt(v.pos.x, v.pos.z);
        }
        v.zone = f.mountain ? 'top:' + f.mountain : 'village';
        v.pose = 'walk';
        v.action = null;
      }
    }
  }

  /** début du service : paiement. false = refuse et part */
  _serve(v, f) {
    const G = this.game;
    if (f.kind === 'ticket') {
      const price = G.state.ticketPrice;
      const ratio = price / G.fairPrice();
      if (ratio > v.maxRatio) {
        v.sat = Math.min(v.sat, 22);
        G.complain('price');
        G.bubble(v, '💸');
        return false;
      }
      v.sat += ratio > 1 ? -(ratio - 1) * 34 : (1 - ratio) * 12;
      G.earn('forfaits', price, f.e);
      v.spent += price;
      f.today.revenue += price;
    } else if (f.price) {
      const m = f.priceMul;
      if (m > v.maxRatio + 0.2) { v.sat -= 6; G.complain('priceF'); G.bubble(v, '💸'); return false; }
      v.sat += m > 1 ? -(m - 1) * 7 : (1 - m) * 4;
      G.earn(f.kind === 'food' ? 'restauration' : f.kind === 'rental' ? 'location' : f.kind === 'school' ? 'ecole' : f.kind === 'fun' ? 'loisirs' : f.kind === 'shop' ? 'commerce' : 'spa', f.price, f.e);
      v.spent += f.price;
      f.today.revenue += f.price;
    }
    const fee = G.opt('plot', f.id).fee;
    if (fee && f.kind === 'toilet') { const a = fee * G.mult; G.earn('parking', a, f.e); f.today.revenue += a; v.sat -= fee * 1.1; }
    f.today.clients++;
    return true;
  }

  _served(v, f) {
    const G = this.game;
    switch (f.kind) {
      case 'ticket': v.hasTicket = true; break;
      case 'food':
        v.hunger = Math.max(0, v.hunger - f.def.hunger);
        v.bladder += 12;
        v.sat += f.def.sat * (1 + (f.level - 1) * 0.15);
        if (chance(0.25)) G.bubble(v, pick(['😋', '☕', '🍻', '🧀']));
        break;
      case 'toilet':
        v.bladder = 0;
        v.sat += f.def.sat;
        if (chance(0.2)) G.bubble(v, '😌');
        break;
      case 'rental':
        v.hasGear = true;
        v.sat += f.def.sat + f.level * 0.6;
        break;
      case 'school':
        v.sat += f.def.sat + f.level;
        if (chance(0.55)) v.skill = 1;
        G.bubble(v, '🎓');
        break;
      case 'fun':
      case 'shop':
        (v.seen ||= []).push(f.def);
        v.sat += f.def.sat + Math.min(6, f.level * 0.6);
        if (chance(0.3)) G.bubble(v, f.kind === 'shop' ? pick(['🛍️', '🧸']) : pick(['🥳', '😄', '🎉']));
        break;
      case 'spa':
        v.sat += f.def.sat + f.level;
        if (chance(0.3)) G.bubble(v, '🧖');
        break;
    }
  }

  _stepLiftQueue(v, a, dt) {
    const lift = a.lift;
    const G = this.game;
    const i = lift.queue.indexOf(v);
    if (i < 0) { v.action = null; return; }
    lift.queueSpot(i, _t);
    const sp = this._gait(v);
    const there = this._move(v, _t, sp, dt);
    if (there) {
      v.pose = 'stand';
      v.zone = this._baseZone(lift);
      v.yaw = angleLerp(v.yaw, lift.yaw, clamp(dt * 8, 0, 1));
    }
    v.readyForLift = i < lift.seats * 2 && v.pos.distanceToSquared(_t) < 9;
    if (G.state.minutes >= T_OPEN) a.waited += dt;
    if (a.waited > 16) {
      v.sat -= dt * 0.3;
      if (a.waited > 26 && !a.grumble) {
        a.grumble = true;
        G.complain('queue');
        if (chance(0.6)) G.bubble(v, '😤');
      }
    }
    if (G.state.minutes >= T_CLOSE || lift.closed) {
      lift.leaveQueue(v);
      if (!lift.closed) v.runs = 0;
      v.action = null;
    }
  }

  _stepSki(v, a, dt) {
    const G = this.game;
    const s = a.slope;
    const L = s.length;
    v.zone = 'slope';
    if (a.fall > 0) {
      a.fall -= dt;
      v.phase += dt * 8;
      v.pose = 'fall';
      if (a.fall <= 0) v.pose = 'ski';
      return;
    }
    const grade = s.path.gradeAt(a.d);
    let sp = a.speed * clamp(0.72 + grade * 0.55, 0.7, 1.35);
    sp *= clamp((L - a.d) / 14, 0.22, 1) * clamp((a.d + 2) / 8, 0.35, 1);
    a.d += sp * dt;
    v.phase += dt * 6;

    // sauts du snowpark
    let hop = 0, spin = 0;
    if (a.doJumps) {
      if (!a.jump) {
        const k = s.kickers[a.jumps];
        if (k !== undefined && a.d >= k) {
          a.jump = 0.0001;
          a.jumps++;
          a.spins = v.skill === 2 ? pick([1, 1, 2]) : pick([0, 0, 1]);
          a.airT = 0.9 + v.skill * 0.22;
        }
      } else {
        a.jump += dt / a.airT;
        if (a.jump >= 1) {
          a.jump = 0;
          v.sat += 0.6;
          for (let n = 0; n < 6; n++) this.world.fx.spray(v.pos.x, v.pos.y, v.pos.z, rand(-1, 1), rand(-1, 1));
        } else {
          hop = 4 * a.jump * (1 - a.jump) * (2.2 + v.skill * 0.9) + 0.9 * (1 - a.jump);
          spin = a.spins * Math.PI * 2 * smoothstep(0.1, 0.9, a.jump);
        }
      }
    }
    // godilles ; on se recentre avant les bosses
    let amp = a.amp;
    if (a.doJumps) {
      for (const k of s.kickers) amp *= clamp(Math.abs(a.d - k) / 12, 0.05, 1);
    }
    amp *= clamp(a.d / 10, 0, 1);
    const w = (Math.PI * 2) / a.wl;
    const ang = a.phase + a.d * w;
    const off = a.side + amp * Math.sin(ang);
    s.path.sample(a.d, off, _t);
    const dx = _t.x - v.pos.x, dz = _t.z - v.pos.z, dy = _t.y - v.pos.y;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) {
      const yaw = Math.atan2(dx, dz);
      a.yaw = angleLerp(a.yaw ?? v.yaw, yaw, clamp(dt * 10, 0, 1));
      const [i] = s.path._idx(a.d);
      const ty = s.path.y[Math.min(i + 2, s.path.n - 1)] - s.path.y[i];
      const tl = Math.hypot(s.path.x[Math.min(i + 2, s.path.n - 1)] - s.path.x[i], s.path.z[Math.min(i + 2, s.path.n - 1)] - s.path.z[i]) || 1;
      v.pitch = Math.atan2(-ty, tl) * 0.9;
    }
    v.pos.copy(_t);
    if (s.moguls.length && a.d > 11 && a.d < L - 11) hop += Math.abs(Math.sin(a.d * 1.96)) * 0.42;
    v.pos.y += 0.22 + hop;
    v.roll = Math.sin(ang) * 0.38 * clamp(amp / 3, 0, 1);
    v.pose = a.jump ? 'jump' : 'ski';
    v.yaw = (a.yaw ?? v.yaw) + (a.jump ? spin : 0);
    // gerbes de neige dans les virages
    if (!a.jump && Math.abs(Math.cos(ang)) < 0.5 && sp > 5 && chance(dt * 14)) {
      const side = Math.sign(Math.sin(ang));
      this.world.fx.spray(v.pos.x, v.pos.y - 0.2, v.pos.z, Math.cos(v.yaw) * side, -Math.sin(v.yaw) * side);
    }
    // arrêt devant une remontée de mi-piste
    if (a.stop && a.d >= a.stop.def.at.d) {
      s.skiers--;
      v.sat += 4.5 * Math.max(0, FUN[s.def.diff][v.skill]) * s.quality * [1, 0.7, 0.5, 0.35][Math.min(3, v.done[s.id] || 0)];
      v.done[s.id] = (v.done[s.id] || 0) + 0.5;
      s.ridesToday = (s.ridesToday || 0) + 1;
      v.runs -= 0.5;
      v.zone = 'mid:' + a.stop.id;
      v.pitch = v.roll = 0;
      v.action = null;
      v.plan = this._useful(a.stop) ? this._goLift(v, a.stop) : [];
      return;
    }
    // chute
    if (a.fallAt > 0 && a.d > a.fallAt && !a.jump) {
      a.fallAt = -1;
      s.fallsToday = (s.fallsToday || 0) + 1;
      if (G.bestLevel('secours')) G.count('rescue');
      const rescue = Math.min(5, G.bestLevel('secours'));
      const heal = (1 - Math.min(0.7, 0.09 * G.bestLevel('clinique'))) * (1 - Math.min(0.5, G.comboMul.falls || 0));
      a.fall = (rescue ? 2.6 - rescue * 0.25 : 4) * heal;
      v.sat -= (rescue ? Math.max(0.5, 3 - rescue * 0.5) : 6) * heal;
      if (!rescue && chance(0.3)) G.complain('safety');
      G.bubble(v, rescue ? '⛑️' : '🤕');
      this.world.fx.puff(v.pos.x, v.pos.y, v.pos.z, 12, 1, 3);
    }
    if (a.d >= L - 0.3) {
      s.skiers--;
      const n = v.done[s.id] || 0;
      v.done[s.id] = n + 1;
      const novelty = [1, 0.62, 0.38, 0.22][Math.min(3, n)];
      const q = s.quality * (G.state.powder ? 1.15 : 1);
      const fun = FUN[s.def.diff][v.skill];
      v.sat += 9.5 * fun * novelty * q - (fun < 0.25 ? 5 : 0);
      if (s.style !== 'classic') v.sat += v.skill > 0 ? 1.6 : 0.4;
      const crowd = s.skiers / Math.max(9, L / 8);
      if (crowd > 1) { v.sat -= Math.min(5, (crowd - 1) * 4); if (chance(0.25)) G.complain('crowd'); }
      if (chance(0.16)) G.bubble(v, fun * q > 0.95 ? pick(['😍', '🤩', '❤️', '🤙']) : fun > 0.5 ? pick(['😊', '👍']) : pick(['😐', '🥱']));
      v.runsDone++;
      v.runs--;
      v.zone = s.def.to && this.world.lifts[s.def.to]?.built ? 'top:' + s.def.to : 'snow';
      const jn = s.def.join && this.world.slopes[s.def.join.slope];
      v.pitch = 0;
      v.roll = 0;
      v.pos.y = heightAt(v.pos.x, v.pos.z);
      v.action = null;
      s.ridesToday = (s.ridesToday || 0) + 1;
      // la piste en rejoint une autre : on continue dessus
      if (jn?.built) {
        v.zone = 'slope';
        v.plan = [this._skiAction(v, jn, clamp(s.def.join.d, 0.5, jn.length - 4))];
      }
    }
  }

  /** une piste ou une remontée disparaît : on relâche ses usagers */
  release(test) {
    for (const v of this.list) {
      const a = v.action;
      if (!a || !(test(v, a) || v.plan.some((p) => test(v, p)))) continue;
      if (a.slope) a.slope.skiers--;
      if (a.lift) a.lift.leaveQueue(v);
      if (a.f) a.f.leave(v);
      v.action = null;
      v.plan = [];
      v.zone = 'snow';
      v.pitch = v.roll = 0;
      v.pos.set(clamp(v.pos.x, -100, 120), 0, 40);
      v.pos.y = heightAt(v.pos.x, v.pos.z);
    }
  }

  /** fin de journée : tout le monde rentre */
  flushAll() {
    for (const id in this.world.lifts) this.world.lifts[id].flush();
    for (const v of [...this.list]) this.finish(v);
    for (const id in this.world.slopes) this.world.slopes[id].skiers = 0;
    for (const id in this.game.facilities) {
      const f = this.game.facilities[id];
      f.queue.length = 0;
      for (const s of f.slots) s.occ = null;
    }
  }
}

export { SLOPES };
