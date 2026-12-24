// The whole game with no graphics: swinging, constellations, shades, rides and the Hush.
// Fixed step, seeded, so a bot can play thousands of nights without a screen.
import { Vector3 } from '../vendor/three.module.js';
import { rng, TAU, clamp, lerp, angDiff, hashStr } from './util.js';
import { makeRegion, updateRings, colDist, RADIUS } from './regions.js';

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const a = V(), b = V(), c = V(), d = V(), n = V(), UP = V(0, 1, 0);
export const STEP = 1 / 120, NIGHT = 540, G = 27, BLAZE = 46;
export const GIFTS = { fox: ['spark', 'foxfire'], crane: ['feather', 'lift'], stag: ['antlers', 'bound'], whale: ['deep', 'song'], dragon: ['thread', 'storm'] };
const RATE = { gentle: 0.5, night: 0.8, sleepless: 1.1 };
export const FLOW_MAX = 40;

export class Sim {
  constructor(o = {}) {
    this.o = o; this.mode = o.mode || 'night'; this.level = o.level || 'night'; this.seed = o.seed ?? 1; this.R = rng(this.seed * 7919 + 13);
    this.events = []; this.input = { yaw: 0, pitch: 0, hold: false, dash: false, ax: 0, ay: 0 };
    this.p = V(); this.v = V(); this.fwd = V(0, 0, 1); this.t = 0; this.night = this.mode === 'endless' ? 330 : 0; this.score = 0; this.flow = 0; this.bestFlow = 0; this.perks = {}; this.woken = []; this.stage = 0;
    this.stats = { swings: 0, perfect: 0, shades: 0, falls: 0, meteors: 0, whisker: 0, dist: 0, top: 0, longest: 0, hits: 0, motes: 0 };
    this.seq = this.mode === 'endless' ? null : [0, 1, 2, 3, 4, 5]; this.shades = []; this.meteors = []; this.enter(o.start || 0);
  }
  emit(t, o = {}) { o.t = t; this.events.push(o); }
  mult() { return 1 + Math.min(8, Math.floor(this.flow / 5)) * 0.5; }
  points(k) { const s = Math.round(k * this.mult()); this.score += s; return s; }
  gain(k) { this.flow = Math.min(FLOW_MAX, this.flow + k); this.flowT = 3.6; }
  giveBack(m) { const g = Math.min(m, this.refund); this.refund -= g; this.addNight(-g); return g; }
  addNight(m) { const cap0 = this.mode === 'endless' ? 0 : 0; this.night = Math.max(cap0, this.night + m); }
  regionIndex(s) { if (this.seq) return this.seq[s]; const order = [0, 1, 2, 3, 4]; if (s >= 5) { const R = rng(this.seed + Math.floor(s / 5) * 101); for (let i = 4; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } if (order[0] === this.regionIndex(Math.floor(s / 5) * 5 - 1)) [order[0], order[1]] = [order[1], order[0]]; } return order[s % 5]; }

  enter(stage) {
    this.stage = stage; const diff = this.mode === 'endless' ? stage * 0.45 : this.level === 'sleepless' ? 1.2 : this.level === 'gentle' ? -0.4 : 0; this.reg = makeRegion(this.regionIndex(stage), this.seed + stage * 31, Math.max(0, Math.round(diff)));
    if (this.level === 'gentle') this.reg.shadeSpawns.length = Math.floor(this.reg.shadeSpawns.length * 0.6);
    const r = this.reg; this.phase = 'play'; this.pt = 0; this.p.copy(r.spawn); this.v.copy(r.spawnV); this.input.yaw = 0; this.input.pitch = 0.05; this.tether = null; this.L = 0; this.dashMax = 1 + (this.perks.spark || 0); this.dashes = this.dashMax; this.dashT = 0; this.stun = 0; this.airT = 0; this.last = null; this.cand = null; this.held = false; this.clear = 0; this.regT = 0; this.lit = 0; this.refund = 60; // minutes one land can give back through shades and falling stars
    this.shades = r.shadeSpawns.map((p) => this.mkShade(p)); this.meteors = []; this.meteorT = r.def.meteor ? 5 : 1e9; this.boss = null; this.near = new Set();
    if (r.def.id === 'eclipse') this.startBoss(); updateRings(r, 0); this.emit('region', { i: r.i, stage });
  }
  mkShade(p) { return { p: p.clone(), v: V(), home: p.clone(), s: 0, seed: this.R() * 100, dead: false, stun: 0, r: 4.2 }; }

  step(dt = STEP) {
    this.t += dt; this.pt += dt; const I = this.input;
    if (this.phase === 'play') this.play(dt);
    else if (this.phase === 'wake') { this.v.multiplyScalar(Math.exp(-2.2 * dt)); this.p.addScaledVector(this.v, dt); this.p.y += Math.sin(this.t * 1.7) * dt * 1.2; if (this.pt > 7.2) { this.phase = 'gift'; this.pt = 0; const g = GIFTS[this.reg.def.beast]; this.offer = g; this.emit('gift', { g }); } }
    else if (this.phase === 'gift') { this.p.y += Math.sin(this.t * 1.7) * dt * 1.2; }
    else if (this.phase === 'ride') this.ride(dt);
    else if (this.phase === 'finale') { this.v.multiplyScalar(Math.exp(-1.6 * dt)); this.p.addScaledVector(this.v, dt); if (this.pt > 15) this.finish(true); }
    else if (this.phase === 'dawn') { this.v.multiplyScalar(Math.exp(-1.6 * dt)); this.p.addScaledVector(this.v, dt); if (this.pt > 7) this.finish(false); }
    I.dash = false;
  }
  choose(k) { if (this.phase !== 'gift') return; const g = this.offer[k]; this.perks[g] = (this.perks[g] || 0) + 1; this.emit('chosen', { g }); this.startRide(); }
  finish(win) { if (this.phase === 'done') return; this.phase = 'done'; this.win = win; if (win) this.score += Math.round(Math.max(0, NIGHT - this.night) * 60); this.emit('done', { win }); }

  look(out, raise = 0) { const p = clamp(this.input.pitch + raise, -1.45, 1.45), y = this.input.yaw; return out.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)); }
  range() { return 84 * (1 + 0.42 * (this.perks.thread || 0)); }
  topSpeed() { return (58 + Math.min(18, this.flow * 0.7)) * (1 + 0.18 * (this.perks.storm || 0)); }
  gravity() { return this.fallG ?? G; }

  pick() {
    const f = this.look(a, 0.36), R = this.range(); let best = null, bs = 1e9; const test = (s, bonus) => {
      b.copy(s.p).sub(this.p); const L = b.length(); if (L < 9 || L > R * (s.kind === 1 ? 1.12 : s.kind === 2 ? 1.5 : 1)) return; const dot = b.dot(f) / L; if (dot < 0.62) return;
      const sc = (1 - dot) * 2.4 + Math.abs(L - 42) / 95 + (b.y < 4 ? 0.55 + (4 - b.y) * 0.03 : 0) - bonus - (s === this.cand ? 0.1 : 0); if (sc < bs) { bs = sc; best = s; } };
    for (const s of this.reg.stars) if (s.cool <= 0 && !s.gone && !(s.cocoon > 0)) test(s, s.kind === 1 && !s.lit ? 0.5 : 0);
    for (const m of this.meteors) if (!m.used) test(m, 0.75); return best;
  }
  attach(s) {
    this.tether = s; this.L = Math.max(13, this.p.distanceTo(s.p)); this.L0 = this.L; this.dashes = this.dashMax = 1 + (this.perks.spark || 0); this.swingT = 0; this.stats.swings++; this.gain(1); this.stats.longest = Math.max(this.stats.longest, this.L);
    // redirect momentum along the arc instead of losing it, so every catch feels generous
    b.copy(this.p).sub(s.p).normalize(); const sp = this.v.length(), rad = this.v.dot(b); if (rad > 0) { this.v.addScaledVector(b, -rad); const l = this.v.length(); if (l > 1) this.v.multiplyScalar(Math.min(sp, l * 1.5) / l); }
    this.points(50); this.emit('attach', { s, flow: this.flow }); if (s.kind === 1) this.light(s); if (s.kind === 2) { s.used = true; this.stats.meteors++; const g = this.giveBack(8); this.gain(2); this.points(g > 0 ? 400 : 60); this.emit('meteor', { p: s.p.clone(), m: g }); }
  }
  release() {
    const s = this.tether; if (!s) return; this.tether = null; s.cool = 2.2; this.last = s; const sp = this.v.length(), el = Math.asin(clamp(this.v.y / (sp || 1), -1, 1)); let perfect = el > 0.3 && el < 1.12 && sp > 30; const lift = 1 + 0.35 * (this.perks.lift || 0);
    this.v.multiplyScalar(1.05); if (this.v.y > -5) this.v.y += 5 * lift; if (perfect) { const k = Math.min(this.topSpeed() + 14, sp + 11) / sp; if (k > 1) this.v.multiplyScalar(k); this.v.y += 4 * lift; this.stats.perfect++; this.gain(1); this.points(100); this.emit('perfect', { p: this.p.clone(), flow: this.flow }); if (this.perks.foxfire) this.burst(22 + 8 * this.perks.foxfire); } else this.emit('release', {});
  }
  burst(r) { this.emit('burst', { p: this.p.clone(), r }); for (const s of this.shades) if (!s.dead && s.p.distanceTo(this.p) < r) this.shatter(s); for (const h of this.reg.hearts) if (!h.lit && h.p.distanceTo(this.p) < r) { h.cocoon = 0; this.light(h); } }
  dash() {
    if (this.dashes <= 0 || this.stun > 0) return; if (this.tether) { const s = this.tether; this.tether = null; s.cool = 1.2; } this.dashes--; const f = this.look(a, 0.04); let best = null, bs = 0.955;
    const aim = (p) => { b.copy(p).sub(this.p); const L = b.length(); if (L > 95 || L < 2) return; const k = b.dot(f) / L; if (k > bs) { bs = k; best = c.copy(b).multiplyScalar(1 / L); } };
    for (const s of this.shades) if (!s.dead) aim(s.p); for (const h of this.reg.hearts) if (!h.lit) aim(h.p); if (this.boss && this.boss.open > 0) aim(this.reg.center);
    const dir = best ? a.copy(best) : f, sp = Math.max(this.v.length() * 0.9 + 14, 66); this.v.copy(dir).multiplyScalar(Math.min(sp, 92)); this.dashT = 0.34; this.emit('dash', { p: this.p.clone(), dir: dir.clone() }); if (this.perks.foxfire) this.burst(12 + 6 * this.perks.foxfire);
  }
  light(h) {
    if (h.lit || h.cocoon > 0) return; h.lit = true; this.lit++; this.points(500); this.gain(1); if (this.perks.song) { this.addNight(-4 * this.perks.song); }
    this.emit('light', { s: h, n: this.lit, of: this.reg.hearts.length, boss: !!this.boss });
    if (this.boss) { if (this.boss.beacons.every((x) => x.lit)) this.bossOpen(); return; }
    if (this.lit === this.reg.hearts.length) { this.tether = null; this.phase = 'wake'; this.pt = 0; this.woken.push(this.reg.def.beast); this.score += 2500; this.stage1 = this.regT; if (this.mode === 'endless') this.addNight(-Math.max(30, 62 - this.stage * 3)); this.shades.forEach((s) => (s.dead = true)); this.emit('wake', { beast: this.reg.def.beast, time: this.regT }); }
  }
  shatter(s) { if (s.dead) return; s.dead = true; s.respawn = this.boss ? 9 : 16; this.stats.shades++; this.gain(2); this.dashes = this.dashMax; const m = this.giveBack(3 + 2 * (this.perks.antlers || 0)), pt = this.points(m > 0 ? 250 : 40); this.emit('shatter', { p: s.p.clone(), v: this.v.clone(), pt, m }); }
  hurt(from, cost) { if (this.inv > 0) return; this.inv = 1.3; this.stats.hits++; this.addNight(cost); if (this.tether) { this.tether.cool = 1; this.tether = null; } b.copy(this.p).sub(from).normalize(); this.v.multiplyScalar(0.25).addScaledVector(b, 26); this.v.y = Math.max(this.v.y, 16); this.flow = Math.floor(this.flow * 0.5); this.stun = 0.35; this.dashes = this.dashMax; this.emit('hurt', { p: this.p.clone(), m: cost }); }

  play(dt) {
    const I = this.input, reg = this.reg; this.regT += dt; this.inv = Math.max(0, (this.inv || 0) - dt); this.stun = Math.max(0, this.stun - dt); this.dashT = Math.max(0, this.dashT - dt); if (this.flow > this.bestFlow) this.bestFlow = this.flow; this.flowT = (this.flowT || 0) - dt; if (this.flowT < 0) this.flow = Math.max(0, this.flow - 2.5 * dt);
    const rate = RATE[this.level] * Math.pow(0.85, this.perks.deep || 0) * (this.mode === 'endless' ? 1 + this.stage * 0.07 : 1); this.night += dt * rate; this.lastRate = rate;
    if (this.night >= NIGHT) { this.night = NIGHT; this.phase = 'dawn'; this.pt = 0; this.tether = null; this.emit('dawn', {}); return; }
    updateRings(reg, this.regT); for (const s of reg.stars) if (s.cool > 0) s.cool -= dt;
    this.cand = this.tether ? null : this.pick();
    if (I.dash) this.dash();
    if (I.hold && !this.tether && this.cand && this.stun <= 0 && this.dashT <= 0.12) this.attach(this.cand); else if (!I.hold && this.tether) this.release();
    if (this.phase !== 'play') return;
    const v = this.v, p = this.p, look = this.look(d); let g = this.dashT > 0 ? 0 : G;
    // little worlds pull you round them
    for (const k of reg.cols) if (k.grav) { b.copy(k.c).sub(p); const L = b.length(), R3 = k.r * 3; if (L < R3) { const w = 1 - (L - k.r) / (R3 - k.r); g *= 1 - 0.85 * w; if (this.dashT <= 0) v.addScaledVector(b, (34 * w * dt) / L); } }
    if (I.glide && this.perks.feather && !this.tether && v.y < 0) { g *= 0.3 / this.perks.feather; v.y = Math.max(v.y, -14 / this.perks.feather); }
    this.fallG = g; v.y -= g * dt;
    if (this.tether) {
      const s = this.tether; this.swingT += dt; b.copy(p).sub(s.p); let L = b.length(); b.multiplyScalar(1 / L); const rv = s.v || V();
      this.L = Math.max(Math.max(12, this.L0 * 0.72), this.L - 7 * dt); if (s.kind === 2) this.L = Math.max(10, this.L - 26 * dt);
      c.copy(look).addScaledVector(b, -look.dot(b)); const cl = c.length(); a.copy(v).sub(rv); const sp = a.length();
      if (cl > 0.05) { c.multiplyScalar(1 / cl); // steer the swing plane toward the gaze, and pump
        const al = a.dot(c) / (sp || 1); if (al > -0.55 && sp > 4) { const k = 1.9 * dt; a.addScaledVector(c, sp * k); const r2 = a.dot(b); a.addScaledVector(b, -Math.max(0, r2)); a.multiplyScalar(sp / (a.length() || 1)); } if (sp < this.topSpeed()) a.addScaledVector(c, (sp < 20 ? 26 : 15) * dt); }
      v.copy(a).add(rv); p.addScaledVector(v, dt); b.copy(p).sub(s.p); L = b.length();
      if (L > this.L) { b.multiplyScalar(1 / L); const pull = Math.min(L - this.L, 60 * dt + (L - this.L) * 0.25); p.addScaledVector(b, -pull); a.copy(v).sub(rv); const r2 = a.dot(b); if (r2 > 0) { const s0 = a.length(); a.addScaledVector(b, -r2); const s1 = a.length(); if (s1 > 0.5) a.multiplyScalar(lerp(1, s0 / s1, 0.85)); } v.copy(a).add(rv); }
      this.airT = 0; if (s.gone) this.release(); if (s.kind === 2 && s.life <= 0) { this.release(); v.multiplyScalar(1.05); }
    } else {
      this.airT += dt; const hs = Math.hypot(v.x, v.z), yaw = Math.atan2(v.x, v.z), df = angDiff(yaw, I.yaw + (I.ax || 0) * 0.7); // bend your fall toward where you look
      const out = Math.hypot(p.x, p.z) > RADIUS + 15; if (hs > 1 && !out) { const turn = clamp(df, -1, 1) * 1.7 * dt, ny = yaw + turn; v.x = Math.sin(ny) * hs; v.z = Math.cos(ny) * hs; } if (hs < 24 && !out) { v.x += Math.sin(I.yaw) * 16 * dt; v.z += Math.cos(I.yaw) * 16 * dt; }
      const sp = v.length(), mx = this.topSpeed() + 16; if (this.dashT <= 0) { if (sp > mx) v.multiplyScalar(1 - Math.min(1, (sp - mx) * 0.03) * dt * 6); v.multiplyScalar(1 - 0.045 * dt); } if (v.y < -62) v.y = -62; p.addScaledVector(v, dt);
    }
    if (v.lengthSq() > 125 * 125) v.setLength(125); const spd = v.length(); this.stats.dist += spd * dt; if (spd > this.stats.top) this.stats.top = spd; this.blaze = spd > BLAZE || this.dashT > 0;
    // the world pushes back
    for (const u of reg.updrafts) if (Math.hypot(p.x - u.x, p.z - u.z) < u.r && p.y < u.y1) { v.y += (v.y < 40 ? 78 : 0) * dt; this.dashes = this.dashMax; if (!u.in) { u.in = 1; this.emit('updraft', {}); } } else u.in = 0;
    for (const u of reg.pads) { u.sq = Math.max(0, u.sq - dt * 2); if (v.y < 4 && Math.hypot(p.x - u.p.x, p.z - u.p.z) < u.r + 1 && Math.abs(p.y - u.p.y) < 2.6) { v.y = 50 + 10 * (this.perks.bound || 0); u.sq = 1; this.dashes = this.dashMax; this.gain(1); this.points(60); this.emit('pad', { p: u.p.clone() }); } }
    for (const k of reg.cols) { const D = colDist(k, p, n); if (D < 1.6) { p.addScaledVector(n, 1.6 - D); const vn = v.dot(n); if (vn < 0) { v.addScaledVector(n, -vn * 1.35); const hit = -vn; if (n.y > 0.5) { v.y = Math.max(v.y, 27 + 14 * (this.perks.bound || 0)); } else { v.addScaledVector(n, 9); v.y += 8; } this.dashes = this.dashMax; if (hit > 9) { if (!this.perks.bound) this.flow = Math.max(0, this.flow - 3); this.emit('bump', { p: p.clone(), n: n.clone(), hit }); } } }
      else if (D < 6 && spd > 38) { if (!this.near.has(k)) { this.near.add(k); this.stats.whisker++; this.gain(0.5); const pt = this.points(80); this.emit('whisker', { p: p.clone(), pt, side: n.clone() }); } } else if (D > 16) this.near.delete(k); }
    if (p.y < 2) { p.y = 2; this.stats.falls++; this.flow = 0; this.addNight(8); v.set(v.x * 0.35, 66, v.z * 0.35); { const q = Math.hypot(p.x, p.z); if (q > RADIUS - 30) { v.x = (-p.x / q) * 36; v.z = (-p.z / q) * 36; } } // thrown back toward the stars, never into empty sea
      this.dashes = this.dashMax; if (this.tether) { this.tether.cool = 1; this.tether = null; } this.inv = 1; this.emit('fall', { p: p.clone() }); }
    const rr = Math.hypot(p.x, p.z), lim = RADIUS + 22; if (rr > lim) { const k = 26 + (rr - lim) * 2; v.x -= (p.x / rr) * k * dt; v.z -= (p.z / rr) * k * dt; } if (p.y > 262) v.y -= (p.y - 262) * 2 * dt;
    for (const h of reg.hearts) if (!h.lit) { const D = h.p.distanceTo(p); if (h.cocoon > 0) { if (D < 9.5) { if (this.blaze) { h.cocoon = 0; this.stats.shades++; this.gain(2); this.dashes = this.dashMax; this.addNight(-3); this.points(250); this.emit('shatter', { p: h.p.clone(), v: v.clone(), m: 3, cocoon: true }); this.light(h); } else if (!(this.inv > 0)) this.hurt(h.p, 3); } } else if (D < 7.5) this.light(h); if (this.phase !== 'play') return; }
    this.stepShades(dt); this.stepMeteors(dt); if (this.boss) this.stepBoss(dt);
  }
  stepShades(dt) {
    const p = this.p, base = 21 + this.reg.i * 1.6 + (this.level === 'sleepless' ? 5 : 0);
    for (const s of this.shades) {
      if (s.dead) { s.respawn -= dt; if (s.respawn <= 0) { a.copy(s.home); if (a.distanceTo(p) > 100) { s.dead = false; s.p.copy(s.home); s.v.set(0, 0, 0); this.emit('shade', { p: s.p.clone() }); } else s.respawn = 2; } continue; }
      s.stun = Math.max(0, s.stun - dt); b.copy(p).sub(s.p); const D = b.length(), chase = D < 105 && s.stun <= 0 && p.y > 12; if (chase && !s.s) this.emit('spotted', { p: s.p.clone() }); s.s = chase ? 1 : 0;
      if (chase) { b.addScaledVector(this.v, Math.min(0.7, D / 90)); b.normalize().multiplyScalar(base); } else { a.set(Math.sin(this.t * 0.5 + s.seed) * 24, Math.sin(this.t * 0.8 + s.seed * 2) * 10, Math.cos(this.t * 0.43 + s.seed) * 24).add(s.home); b.copy(a).sub(s.p).multiplyScalar(0.5); if (b.length() > 16) b.setLength(16); if (s.stun > 0) b.copy(s.p).sub(p).setLength(26); }
      s.v.lerp(b, 1 - Math.exp(-1.7 * dt)); s.p.addScaledVector(s.v, dt); const need = this.perks.antlers ? 24 : BLAZE;
      if (D < s.r + 2.6 + (this.dashT > 0 ? 2.5 : 0)) { if (this.v.length() > need || this.dashT > 0) this.shatter(s); else { this.hurt(s.p, 5); s.stun = 2.6; } }
    }
  }
  stepMeteors(dt) {
    const m0 = this.reg.def.meteor; if (!m0) return; this.meteorT -= dt;
    if (this.meteorT <= 0) { this.meteorT = m0 * this.R.range(0.8, 1.25); const f = this.look(a); f.y = 0; f.normalize(); c.set(f.z, 0, -f.x).multiplyScalar(this.R.sign()); const dir = V(c.x * 0.75 + f.x * 0.75, -0.1, c.z * 0.75 + f.z * 0.75).normalize(), mid = this.p.clone().addScaledVector(f, 62).addScaledVector(this.v, 1.4); mid.y = clamp(this.p.y + 34, 95, 205); const sp = 78, p0 = mid.clone().addScaledVector(dir, -sp * 2.6); const m = { p: p0, v: dir.clone().multiplyScalar(sp), kind: 2, life: 7.5, cool: 0, used: false }; this.meteors.push(m); this.emit('meteorIn', { m }); }
    for (const m of this.meteors) { m.life -= dt; if (this.tether === m) { const r = Math.hypot(m.p.x, m.p.z); if (r > RADIUS - 40) { const s = m.v.length(), k = 1.5 * dt; m.v.x -= (m.p.x / r) * s * k; m.v.z -= (m.p.z / r) * s * k; } const L = this.look(d); m.v.addScaledVector(L, 85 * dt).setLength(80); m.v.y = clamp(m.v.y, m.p.y < 80 ? 0 : -22, m.p.y > 200 ? 0 : 22); if (m.life > 3.4) m.life = 3.4; } m.p.addScaledVector(m.v, dt); }
    this.meteors = this.meteors.filter((m) => m.life > 0);
  }

  // ---------------------------------------------------------------- the ride between lands
  startRide() {
    this.phase = 'ride'; this.pt = 0; const R = rng(this.seed * 31 + this.stage * 997 + 5), items = [], beast = this.reg.def.beast; this.rd = { x: 0, y: 0, vx: 0, vy: 0, s: 0, speed: 92, len: 1720, items, streak: 0, best: 0, roll: 0, got: 0, total: 0, ouch: 0, beast };
    let ph = R() * TAU, s = 210; const kind = this.stage % 5; while (s < 1640) { const u = (s - 210) / 1430, x = (Math.sin(ph + s * 0.0085) * 26 + Math.sin(s * 0.019 + ph * 2) * 9) * (0.6 + 0.4 * u), y = Math.sin(ph * 1.7 + s * 0.011) * 15 + Math.cos(s * 0.023) * 4;
      if (kind === 1 && Math.floor(s / 230) % 2) { for (let k = 0; k < 10; k++) { const q = (k / 10) * TAU; items.push({ k: 'min', x: x * 0.5 + Math.cos(q) * 13, y: y * 0.5 + Math.sin(q) * 13, s: s + k * 9 }); } s += 105; continue; }
      if (kind === 3 && Math.floor(s / 260) % 2) { items.push({ k: 'min', x: x + 7, y, s }, { k: 'min', x: x - 7, y, s }); s += 17; } else { items.push({ k: 'min', x, y, s }); s += 13.5; }
      if (R() < 0.16 + this.stage * 0.035) { const q = R() * TAU, r = R.range(15, 24); items.push({ k: 'ink', x: clamp(x + Math.cos(q) * r, -40, 40), y: clamp(y + Math.sin(q) * r, -25, 25), s: s + 5, r: R.range(5, 8) }); } }
    for (const u of [0.32, 0.62, 0.9]) { const S = 210 + 1430 * u, x = (Math.sin(ph + S * 0.0085) * 26 + Math.sin(S * 0.019 + ph * 2) * 9) * (0.6 + 0.4 * u), y = Math.sin(ph * 1.7 + S * 0.011) * 15; items.push({ k: 'star', x, y, s: S }); }
    this.rd.total = items.filter((i) => i.k === 'min').length; this.emit('ride', { beast });
  }
  ride(dt) {
    const r = this.rd, I = this.input; r.s += r.speed * (0.55 + 0.45 * clamp(this.pt / 1.6)) * dt; r.roll = Math.max(0, r.roll - dt / 0.75); r.ouch = Math.max(0, r.ouch - dt); if (I.dash && r.roll <= 0) { r.roll = 1; r.dir = Math.sign(r.vx) || 1; this.emit('roll', {}); }
    const tx = clamp((I.rx || 0) * 42, -42, 42), ty = clamp((I.ry || 0) * 26, -26, 26); r.vx += ((tx - r.x) * 34 - r.vx * 10.5) * dt; r.vy += ((ty - r.y) * 34 - r.vy * 10.5) * dt; r.x += r.vx * dt; r.y += r.vy * dt;
    const reach = r.roll > 0 ? 13 : 7.6; for (const k of r.items) { if (k.got || k.s < r.s - 6 || k.s > r.s + 5) continue; const D = Math.hypot(k.x - r.x, k.y - r.y);
      if (k.k === 'ink') { if (D < k.r + 1.5 && r.ouch <= 0) { if (r.roll > 0) { k.got = true; this.addNight(-1); this.points(150); this.emit('inkpop', { k }); } else { k.got = true; r.ouch = 0.8; r.streak = 0; this.addNight(3); this.emit('inkhit', { k }); } } }
      else if (D < reach) { k.got = true; r.streak++; r.best = Math.max(r.best, r.streak); if (k.k === 'star') { this.addNight(-3); this.score += 500; this.emit('ridestar', { k }); } else { r.got++; this.stats.motes++; this.addNight(-0.22); this.score += 10 + Math.min(40, r.streak); this.emit('mote', { k, streak: r.streak }); } } }
    for (const k of r.items) if (!k.got && k.k === 'min' && k.s < r.s - 7 && !k.miss) { k.miss = true; r.streak = 0; }
    if (r.s > r.len) { this.emit('rideEnd', { got: r.got, total: r.total }); this.enter(this.stage + 1); }
  }

  // ---------------------------------------------------------------- the Hush
  startBoss() { this.boss = { hp: 3, round: 0, open: 0, arms: [], beacons: [], hitT: 0, charge: 0, pulse: 0, pulseT: 7, spin: 0, rad: 44, intro: 3 }; this.bossRound(0); }
  bossRound(r, need = 3) {
    const B = this.boss; B.round = r; B.open = 0; const old = this.reg.hearts; this.reg.stars = this.reg.stars.filter((s) => s.kind !== 1); this.reg.hearts = []; B.beacons = []; this.lit = 0; const off = this.R() * TAU;
    for (let k = 0; k < need; k++) { const q = off + (k / need) * TAU + this.R.range(-0.25, 0.25), rad = this.R.range(118, 165), s = { p: V(Math.cos(q) * rad, this.R.range(95, 175), Math.sin(q) * rad), v: V(), kind: 1, h: k, cool: 0, lit: false, cocoon: r > 0 && k < r ? 1 : 0 }; this.reg.stars.push(s); this.reg.hearts.push(s); B.beacons.push(s); }
    for (const s of this.reg.stars) if (s.kind === 0) for (const h of this.reg.hearts) if (s.p.distanceTo(h.p) < 16) s.gone = true;
    const na = [2, 3, 4][r]; B.arms = Array.from({ length: na }, (_, k) => ({ a: (k / na) * TAU + 0.4, tilt: (k % 2 ? 0.16 : -0.12) * (1 + r * 0.4), grow: 0, w: (r === 2 && k % 2 ? -1 : 1) * [0.2, 0.24, 0.2][r], len: 250 })); this.emit('round', { r, need, reopen: need < 3 });
  }
  bossOpen() { const B = this.boss; B.charge = 2.4; this.emit('charge', { r: B.round }); }
  armPoint(k, s, out) { const q = this.boss.arms[k], w = Math.sin(s * 0.022 - this.t * 1.4 + k) * s * 0.055, y = Math.sin(s * 0.016 + this.t * 0.9 + k * 2) * s * 0.07; const ca = Math.cos(q.a), sa = Math.sin(q.a); return out.set(ca * s - sa * w, this.reg.center.y + Math.sin(q.tilt) * s + y, sa * s + ca * w); }
  stepBoss(dt) {
    const B = this.boss, p = this.p, C = this.reg.center; B.intro = Math.max(0, B.intro - dt); B.hitT = Math.max(0, B.hitT - dt); const D = p.distanceTo(C);
    if (B.charge > 0) { B.charge -= dt; if (B.charge <= 0) { B.open = 11; for (const q of B.arms) q.cut = true; this.emit('open', {}); this.shades.forEach((s) => { if (!s.dead) { s.dead = true; s.respawn = 14; } }); } }
    else if (B.open > 0) {
      B.open -= dt; b.copy(C).sub(p); if (D < 190) this.v.addScaledVector(b, (9 * dt) / D);
      if (D < 21) { B.hp--; B.open = 0; B.hitT = 2; this.inv = 1.5; const dir = b.copy(p).sub(C).normalize(); this.v.copy(dir).multiplyScalar(64); this.v.y = 30; this.tether = null; this.gain(5); this.dashes = this.dashMax; this.points(3000); this.emit('bossHit', { hp: B.hp }); if (B.hp <= 0) { this.phase = 'finale'; this.pt = 0; this.woken.push('simurgh'); this.shades.forEach((s) => (s.dead = true)); this.emit('finale', {}); return; } this.bossRound(3 - B.hp); }
      else if (B.open <= 0) { this.emit('closed', {}); this.bossRound(B.round, 1); }
    } else if (B.hitT <= 0 && D < B.rad + 3) { b.copy(p).sub(C).normalize(); p.copy(C).addScaledVector(b, B.rad + 3); if (!(this.inv > 0)) this.hurt(C, 4); this.v.addScaledVector(b, Math.max(0, -this.v.dot(b)) + 30); }
    if (B.open <= 0 && B.charge <= 0) for (let k = 0; k < B.arms.length; k++) { const q = B.arms[k]; q.a += q.w * dt; q.grow = Math.min(1, q.grow + dt / 3.5); if (B.intro > 0) continue; const len = q.len * q.grow; const r = Math.hypot(p.x, p.z); if (r < len) { this.armPoint(k, r, a); const w = lerp(7.5, 2.5, r / q.len); if (a.distanceTo(p) < w + 1.4) this.hurt(a, 5); } }
    else for (const q of B.arms) q.grow = Math.max(0, q.grow - dt * 1.6);
    if (B.round > 0) { B.pulseT -= dt; if (B.pulseT <= 0 && B.open <= 0 && B.charge <= 0) { B.pulseT = B.round === 2 ? 9 : 13; const near = this.reg.stars.filter((s) => s.kind === 0 && !s.gone0); for (let k = 0; k < near.length * 0.3; k++) { const s = this.R.pick(near); s.cool = Math.max(s.cool, 5); } this.emit('swallow', {}); } }
  }
}
export const dailySeed = (dt) => hashStr('um' + dt.getFullYear() + '-' + (dt.getMonth() + 1) + '-' + dt.getDate()) % 1000003;
