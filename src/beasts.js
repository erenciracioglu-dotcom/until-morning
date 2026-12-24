// Star-beasts: skeletons, implicit-surface skins and procedural gaits.
// Everything here is plain data + maths, so the simulation can use it without a GPU.
import { Matrix4, Vector3, Euler, Quaternion } from '../vendor/three.module.js';
import { rng, TAU, clamp, lerp } from './util.js';

const V = (x, y, z) => new Vector3(x, y, z);

class Rig {
  constructor(id, size) { this.id = id; this.size = size; this.joints = []; this.map = {}; this.prims = []; this.sheets = []; this.stars = []; this.links = []; this.eyes = []; this.h = 0.05; this.k = 16; this.pitch = 0; this.saddle = V(0, 1, 0); }
  j(name, parent, x, y, z) { const i = this.joints.length; this.joints.push({ name, parent: parent == null ? -1 : this.map[parent], rest: V(x, y, z) }); this.map[name] = i; return i; }
  cap(a, b, ra, rb, o = {}) { const A = typeof a === 'string' ? this.joints[this.map[a]].rest.clone() : a, B = typeof b === 'string' ? this.joints[this.map[b]].rest.clone() : b; this.prims.push({ a: A, b: B, ra, rb, sx: o.sx || 1, sy: o.sy || 1, joint: this.map[o.joint || a] }); }
  leaf(joint, p, dir, up, len, width, o = {}) { this.sheets.push({ joint: this.map[joint], p, dir: dir.clone().normalize(), up: up.clone().normalize(), len, width, curl: o.curl || 0, kind: o.kind || 0, shape: o.shape || 0, seg: o.seg || 6, joint2: o.joint2 != null ? this.map[o.joint2] : -1 }); }
  star(...names) { this.stars.push(...names); }
  link(...pairs) { for (const p of pairs) this.links.push(p.split('-')); }
  p(name) { return this.joints[this.map[name]].rest; }
}

// ------------------------------------------------------------------ species
function quadruped(id, size, q) {
  const r = new Rig(id, size), L = q.leg, B = q.body / 2;
  r.j('hips', null, 0, L, -B); r.j('spine', 'hips', 0, L + q.sag, 0); r.j('chest', 'spine', 0, L, B);
  r.j('neck', 'chest', 0, L + q.neckY * 0.45, B + q.neckZ * 0.45); r.j('head', 'neck', 0, L + q.neckY, B + q.neckZ);
  r.j('snout', 'head', 0, L + q.neckY - q.snoutDrop, B + q.neckZ + q.snout);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', x = q.stance * s;
    r.j('sho' + n, 'chest', x, L - 0.02, B - 0.02); r.j('elb' + n, 'sho' + n, x, L * 0.56, B - 0.1); r.j('wri' + n, 'elb' + n, x, L * 0.16, B + 0.02); r.j('paw' + n, 'wri' + n, x, 0.02, B + 0.1);
    r.j('thi' + n, 'hips', x, L - 0.02, -B); r.j('kne' + n, 'thi' + n, x * 1.05, L * 0.6, -B + 0.16); r.j('hoc' + n, 'kne' + n, x, L * 0.28, -B - 0.2); r.j('foo' + n, 'hoc' + n, x, 0.02, -B - 0.08);
    r.cap('sho' + n, 'elb' + n, q.thigh, q.thigh * 0.55); r.cap('elb' + n, 'wri' + n, q.thigh * 0.55, q.shin); r.cap('wri' + n, 'paw' + n, q.shin, q.shin * 1.1);
    r.cap('thi' + n, 'kne' + n, q.thigh * 1.35, q.thigh * 0.7); r.cap('kne' + n, 'hoc' + n, q.thigh * 0.62, q.shin); r.cap('hoc' + n, 'foo' + n, q.shin, q.shin * 1.1);
    const h = r.p('head'), e = V(h.x + q.earX * s, h.y + q.earBase, h.z - 0.05), e2 = V(h.x + (q.earX + q.earOut) * s, h.y + q.earH, h.z - 0.12);
    r.cap(e, e2, q.earR, 0.012, { joint: 'head', sy: 1 });
    r.eyes.push({ joint: r.map.head, p: V(q.headR * 0.72 * s, h.y + q.headR * 0.25, h.z + q.headR * 0.72) });
  }
  r.cap('hips', 'spine', q.girth * 0.92, q.girth * 0.86, { sy: 1.1 }); r.cap('spine', 'chest', q.girth * 0.86, q.girth * 1.12, { sy: 1.18 });
  r.cap('chest', 'neck', q.girth * 0.95, q.neckR); r.cap('neck', 'head', q.neckR, q.neckR * 0.86);
  r.cap('head', V(0, r.p('head').y + 0.01, r.p('head').z + 0.1), q.headR, q.headR * 0.92); r.cap('head', 'snout', q.headR * 0.7, q.snoutR);
  return r;
}

function fox() {
  const r = quadruped('fox', 74, { leg: 0.92, body: 1.45, sag: 0.03, neckY: 0.5, neckZ: 0.42, snoutDrop: 0.12, snout: 0.46, stance: 0.17, thigh: 0.14, shin: 0.05, girth: 0.25, neckR: 0.19, headR: 0.2, snoutR: 0.045, earX: 0.12, earOut: 0.06, earBase: 0.12, earH: 0.5, earR: 0.085 });
  const pts = [[1.0, -0.95], [1.02, -1.3], [1.12, -1.7], [1.26, -2.1], [1.42, -2.5]]; let prev = 'hips';
  pts.forEach((p, i) => { r.j('t' + i, prev, 0, p[0], p[1]); prev = 't' + i; });
  const rad = [0.07, 0.17, 0.25, 0.22, 0.015];
  r.cap('hips', 't0', 0.12, 0.07); for (let i = 0; i < 4; i++) r.cap('t' + i, 't' + (i + 1), rad[i], rad[i + 1]);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; r.leaf('neck', V(Math.sin(a) * 0.17, r.p('neck').y + Math.cos(a) * 0.17 - 0.02, r.p('neck').z + 0.02), V(Math.sin(a) * 0.35, Math.cos(a) * 0.3 - 0.45, -0.5), V(Math.sin(a), Math.cos(a), 0), 0.36, 0.09, { curl: 0.2 }); }
  r.stars = ['t4', 't2', 'hips', 'chest', 'head', 'pawL', 'fooR']; r.link('t4-t2', 't2-hips', 'hips-chest', 'chest-head', 'chest-pawL', 'hips-fooR');
  r.h = 0.034; r.saddle = V(0, 1.24, 0.1); r.gait = 'run'; r.w = 9.5; r.hue = [1.0, 0.55, 0.22]; r.still = { head: [0.12, 0.25, 0], neck: [-0.1, 0.1, 0], t1: [-0.12, 0.2, 0], t2: [-0.2, 0.25, 0], t3: [-0.2, 0.25, 0], shoL: [-0.75, 0, 0], elbL: [0.7, 0, 0], thiR: [0.4, 0, 0], shoR: [0.3, 0, 0], thiL: [-0.4, 0, 0] };
  return r;
}

function stag() {
  const r = quadruped('stag', 78, { leg: 1.3, body: 1.45, sag: 0.02, neckY: 0.86, neckZ: 0.46, snoutDrop: 0.16, snout: 0.44, stance: 0.18, thigh: 0.155, shin: 0.045, girth: 0.3, neckR: 0.17, headR: 0.15, snoutR: 0.065, earX: 0.1, earOut: 0.22, earBase: 0.05, earH: 0.14, earR: 0.06 });
  r.j('t0', 'hips', 0, 1.36, -1.02); r.cap('hips', 't0', 0.12, 0.05);
  for (let i = 0; i < 5; i++) r.leaf('t0', V((i - 2) * 0.03, 1.36, -0.98), V((i - 2) * 0.18, 0.05 - Math.abs(i - 2) * 0.05, -1), V(0, 1, 0), 0.4, 0.09);
  const h = r.p('head');
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', pts = [[0.07, 0.12, -0.04], [0.3, 0.42, -0.22], [0.52, 0.82, -0.18], [0.5, 1.24, 0.06], [0.36, 1.6, 0.26]].map((p) => V(p[0] * s, h.y + p[1], h.z + p[2]));
    for (let i = 0; i < 4; i++) r.cap(pts[i], pts[i + 1], 0.052 - i * 0.008, 0.044 - i * 0.009, { joint: 'head' });
    const tine = (i, dx, dy, dz) => { const e = pts[i].clone().add(V(dx * s, dy, dz)); r.cap(pts[i], e, 0.036, 0.008, { joint: 'head' }); return e; };
    tine(0, 0.06, 0.2, 0.36); tine(1, 0.3, 0.26, 0.04); tine(1, 0.0, 0.34, 0.24); tine(2, 0.34, 0.3, 0.08); tine(2, 0.02, 0.32, 0.32); tine(3, 0.26, 0.32, 0.06);
    r.j('ant' + n, 'head', pts[4].x, pts[4].y, pts[4].z); r.j('tin' + n, 'head', (0.86) * s, h.y + 1.12, h.z - 0.1);
  }
  for (let i = 0; i < 11; i++) { const a = -0.9 + (i / 10) * 1.8 + Math.PI; r.leaf('neck', V(Math.sin(a) * 0.15, r.p('neck').y + Math.cos(a) * 0.13, r.p('neck').z + 0.03), V(Math.sin(a) * 0.4, -0.8, 0.15), V(Math.sin(a), Math.cos(a), 0.3), 0.42, 0.08, { curl: 0.15 }); }
  r.stars = ['antL', 'tinR', 'head', 'chest', 'spine', 'hips', 'wriL', 'fooR']; r.link('antL-head', 'tinR-head', 'head-chest', 'chest-spine', 'spine-hips', 'chest-wriL', 'hips-fooR');
  r.h = 0.034; r.saddle = V(0, 1.64, 0.1); r.gait = 'run'; r.w = 7.2; r.hue = [0.35, 1.0, 0.62]; r.still = { neck: [-0.12, 0.2, 0], head: [0.2, 0.25, 0], shoL: [-0.9, 0, 0], elbL: [1.25, 0, 0], thiR: [0.45, 0, 0], shoR: [0.15, 0, 0], thiL: [-0.25, 0, 0] };
  return r;
}

function bird(id, size, q) {
  const r = new Rig(id, size);
  r.j('body', null, 0, 0, 0); r.j('rump', 'body', 0, 0, -0.55); r.j('n0', 'body', 0, 0.05, 0.5);
  q.neck.forEach((p, i) => r.j('n' + (i + 1), 'n' + i, 0, p[0], p[1])); const last = 'n' + q.neck.length, h = r.p(last);
  r.j('beak', last, 0, h.y + q.beakY, h.z + q.beak);
  r.cap('rump', 'body', 0.12, q.girth, { sy: 0.92 }); r.cap('body', 'n0', q.girth, q.girth * 0.62, { sy: 0.95 });
  for (let i = 0; i < q.neck.length; i++) r.cap('n' + i, 'n' + (i + 1), i ? q.neckR : q.girth * 0.55, q.neckR);
  r.cap(last, V(0, h.y, h.z + 0.07), q.headR, q.headR * 0.85); r.cap(last, 'beak', q.headR * 0.55, 0.012);
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R', S = V(0.16 * s, 0.1, 0.22), E = V((0.16 + q.span * 0.3) * s, 0.14, 0.36), W = V((0.16 + q.span * 0.62) * s, 0.14, 0.3), T = V((0.16 + q.span) * s, 0.12, 0.02);
    r.j('sh' + n, 'body', S.x, S.y, S.z); r.j('el' + n, 'sh' + n, E.x, E.y, E.z); r.j('wr' + n, 'el' + n, W.x, W.y, W.z); r.j('tip' + n, 'wr' + n, T.x, T.y, T.z);
    r.cap('sh' + n, 'el' + n, 0.11, 0.07, { sy: 0.7 }); r.cap('el' + n, 'wr' + n, 0.07, 0.05, { sy: 0.7 }); r.cap('wr' + n, 'tip' + n, 0.05, 0.015, { sy: 0.7 });
    const seg = [[S, E, 'sh'], [E, W, 'el'], [W, T, 'wr']];
    for (let layer = 0; layer < 3; layer++) {
      const N = [20, 17, 14][layer];
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N, k = Math.min(2, Math.floor(t * 3)), f = t * 3 - k, g = seg[k], p = g[0].clone().lerp(g[1], f); p.y -= 0.012 * layer - 0.02;
        const sweep = Math.pow(t, 1.8) * 1.5, len = (layer === 0 ? lerp(0.72, q.prim, t * t) : layer === 1 ? 0.5 + 0.2 * t : 0.28) * q.chord;
        r.leaf(g[2] + n, p, V(s * (0.12 + sweep), 0, -1), V(0, 1, 0), len, 0.075 * (layer === 0 ? 1.15 : 1) * q.chord, { curl: -0.08, kind: layer });
      }
    }
    r.eyes.push({ joint: r.map[last], p: V(q.headR * 0.78 * s, h.y + q.headR * 0.2, h.z + q.headR * 0.55) });
  }
  r.stars = ['tipL', 'wrL', 'elL', 'body', 'elR', 'wrR', 'tipR', last, 'rump']; r.link('tipL-wrL', 'wrL-elL', 'elL-body', 'body-elR', 'elR-wrR', 'wrR-tipR', `${last}-body`, 'body-rump');
  r.gait = 'fly'; r.saddle = V(0, 0.32, 0.05); r.neckN = q.neck.length;
  return r;
}
function crane() {
  const r = bird('crane', 74, { neck: [[0.16, 0.8], [0.36, 1.06], [0.62, 1.28], [0.78, 1.55]], neckR: 0.062, girth: 0.25, headR: 0.095, beak: 0.52, beakY: -0.05, span: 1.95, chord: 1, prim: 1.15 });
  for (const s of [1, -1]) { const n = s > 0 ? 'L' : 'R'; r.j('leg' + n, 'rump', 0.07 * s, -0.06, -0.6); r.j('kn' + n, 'leg' + n, 0.08 * s, -0.1, -1.1); r.j('toe' + n, 'kn' + n, 0.08 * s, -0.1, -1.75); r.cap('leg' + n, 'kn' + n, 0.06, 0.026); r.cap('kn' + n, 'toe' + n, 0.026, 0.018); }
  for (let i = 0; i < 9; i++) r.leaf('rump', V((i - 4) * 0.03, 0.03, -0.5), V((i - 4) * 0.12, 0, -1), V(0, 1, 0), 0.72 - Math.abs(i - 4) * 0.05, 0.08, { curl: -0.1 });
  r.stars = ['tipL', 'wrL', 'elL', 'body', 'elR', 'tipR', 'n4']; r.links = []; r.link('tipL-wrL', 'wrL-elL', 'elL-body', 'body-elR', 'elR-tipR', 'n4-body');
  r.h = 0.032; r.w = 3.6; r.hue = [0.62, 0.82, 1.0]; r.still = { shL: [0, 0, 0.42], shR: [0, 0, -0.42], elL: [0, 0, -0.2], elR: [0, 0, 0.2] };
  return r;
}
function simurgh() {
  const r = bird('simurgh', 96, { neck: [[0.26, 0.7], [0.5, 0.86], [0.76, 1.02]], neckR: 0.1, girth: 0.3, headR: 0.13, beak: 0.32, beakY: -0.06, span: 2.35, chord: 1.18, prim: 1.5 });
  const R = rng(5);
  for (let t = 0; t < 5; t++) {
    let prev = 'rump'; const a = (t - 2) * 0.24;
    for (let i = 0; i < 7; i++) { const d = 0.55 + i * 0.55; r.j(`q${t}_${i}`, prev, Math.sin(a) * d, -0.02 - Math.abs(t - 2) * 0.02, -0.4 - Math.cos(a) * d); prev = `q${t}_${i}`; }
    for (let i = 0; i < 7; i++) {
      const p = r.p(`q${t}_${i}`), dir = V(Math.sin(a), 0, -Math.cos(a)), side = V(Math.cos(a), 0, Math.sin(a));
      r.leaf(`q${t}_${i}`, p.clone().addScaledVector(dir, -0.12), dir, V(0, 1, 0), 0.8, 0.05, { kind: 3 });
      for (const s of [1, -1]) for (let k = 0; k < 2; k++) r.leaf(`q${t}_${i}`, p.clone().addScaledVector(dir, k * 0.26), dir.clone().addScaledVector(side, s * 0.85), V(0, 1, 0), 0.34 + (i === 6 ? 0.3 : 0), 0.07, { kind: 1 });
      if (i === 6) r.leaf(`q${t}_${i}`, p.clone().addScaledVector(dir, 0.3), dir, V(0, 1, 0), 0.75, 0.32, { kind: 4, shape: 1 });
    }
  }
  const h = r.p('n3'); for (let i = 0; i < 6; i++) r.leaf('n3', V(0, h.y + 0.1, h.z - 0.02 - i * 0.025), V((i - 2.5) * 0.12, 1, -0.5 - i * 0.16), V(1, 0, 0), 0.5 + R() * 0.12, 0.05, { curl: 0.25, kind: 3 });
  r.stars = ['tipL', 'wrL', 'elL', 'body', 'elR', 'wrR', 'tipR', 'n3', 'q0_6', 'q2_6', 'q4_6']; r.links = []; r.link('tipL-wrL', 'wrL-elL', 'elL-body', 'body-elR', 'elR-wrR', 'wrR-tipR', 'n3-body', 'body-q0_6', 'body-q2_6', 'body-q4_6');
  r.h = 0.036; r.w = 2.7; r.hue = [1.5, 0.42, 0.12]; r.still = { shL: [0, 0, 0.5], shR: [0, 0, -0.5], elL: [0, 0, -0.15], elR: [0, 0, 0.15] };
  return r;
}

function whale() {
  const r = new Rig('whale', 56);
  const Z = [2.0, 1.35, 0.6, -0.2, -1.0, -1.75, -2.4, -2.95], Y = [0, 0.03, 0.05, 0.05, 0.05, 0.06, 0.07, 0.08], R = [0.34, 0.6, 0.72, 0.68, 0.52, 0.33, 0.19, 0.1];
  r.j('s2', null, 0, Y[2], Z[2]); r.j('s1', 's2', 0, Y[1], Z[1]); r.j('s0', 's1', 0, Y[0], Z[0]); for (let i = 3; i < 8; i++) r.j('s' + i, 's' + (i - 1), 0, Y[i], Z[i]);
  r.j('jaw', 's1', 0, -0.2, 2.45); r.cap('s1', 's0', R[1], R[0], { sy: 0.82, joint: 's1' }); r.cap('s0', V(0, 0.02, 2.5), R[0], 0.16, { sy: 0.6, sx: 1.25 }); r.cap('s1', 'jaw', 0.5, 0.2, { sy: 0.62, sx: 1.12, joint: 's1' });
  for (let i = 1; i < 7; i++) r.cap('s' + i, 's' + (i + 1), R[i], R[i + 1], { sy: 0.88, joint: 's' + Math.max(2, i) });
  r.cap(V(0, 0.55, -1.15), V(0, 0.86, -1.5), 0.1, 0.02, { joint: 's4', sx: 0.5 });
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    r.j('p' + n, 's2', 0.55 * s, -0.22, 0.75); r.j('q' + n, 'p' + n, 1.2 * s, -0.38, 0.35); r.j('f' + n, 'q' + n, 1.85 * s, -0.46, -0.2);
    r.cap('p' + n, 'q' + n, 0.24, 0.2, { sy: 0.32, sx: 1.2 }); r.cap('q' + n, 'f' + n, 0.2, 0.05, { sy: 0.3, sx: 1.2 });
    r.j('k' + n, 's7', 0.95 * s, 0.1, -3.5); r.cap('s7', 'k' + n, 0.17, 0.03, { sy: 0.32 }); r.cap(V(0.1 * s, 0.08, -3.1), V(0.55 * s, 0.09, -3.36), 0.17, 0.1, { joint: 's7', sy: 0.3 });
    r.eyes.push({ joint: r.map.s1, p: V(0.62 * s, -0.08, 1.52) });
  }
  r.stars = ['s0', 's2', 'fL', 'fR', 's4', 's6', 'kL', 'kR']; r.link('s0-s2', 's2-fL', 's2-fR', 's2-s4', 's4-s6', 's6-kL', 's6-kR');
  r.h = 0.05; r.k = 11; r.gait = 'swim'; r.w = 1.7; r.hue = [0.25, 0.75, 1.0]; r.saddle = V(0, 0.78, 0.5); r.still = { s3: [0.1, 0.05, 0], s4: [0.16, 0.08, 0], s5: [0.2, 0.08, 0], s6: [0.24, 0, 0], s7: [0.2, 0, 0], pL: [0, 0, -0.25], pR: [0, 0, 0.25], s1: [-0.12, -0.06, 0] };
  return r;
}

function dragon() {
  const r = new Rig('dragon', 34), N = 26, dz = 0.46, R = rng(9);
  const rad = (i) => (i < 4 ? lerp(0.24, 0.36, i / 4) : 0.36 * Math.pow(1 - (i - 4) / (N - 3), 0.7) + 0.02);
  r.j('c0', null, 0, 0, 0); for (let i = 1; i < N; i++) r.j('c' + i, 'c' + (i - 1), 0, 0, -i * dz);
  r.j('neck', 'c0', 0, 0.14, 0.42); r.j('head', 'neck', 0, 0.3, 0.8); r.j('snout', 'head', 0, 0.24, 1.46); r.j('jaw', 'head', 0, 0.08, 1.24);
  for (let i = 0; i < N - 1; i++) r.cap('c' + i, 'c' + (i + 1), rad(i), rad(i + 1), { sy: 1.06 });
  r.cap('c0', 'neck', 0.24, 0.22); r.cap('neck', 'head', 0.22, 0.2); r.cap('head', V(0, 0.32, 1.0), 0.25, 0.2); r.cap('head', 'snout', 0.19, 0.11, { sy: 0.8, sx: 1.15 }); r.cap('snout', V(0, 0.27, 1.52), 0.13, 0.11); r.cap('head', 'jaw', 0.13, 0.06, { joint: 'jaw', sy: 0.7 });
  for (const s of [1, -1]) {
    const h = [[0.13, 0.5, 0.78], [0.22, 0.74, 0.5], [0.3, 0.86, 0.12], [0.26, 1.05, -0.2]].map((p) => V(p[0] * s, p[1], p[2])); for (let i = 0; i < 3; i++) r.cap(h[i], h[i + 1], 0.055 - i * 0.012, 0.043 - i * 0.012, { joint: 'head' }); r.cap(h[1], V(0.42 * s, 0.98, 0.42), 0.035, 0.01, { joint: 'head' });
    let prev = 'snout'; for (let i = 0; i < 6; i++) { const nm = `w${s > 0 ? 'L' : 'R'}${i}`; r.j(nm, prev, (0.14 + i * 0.2) * s, 0.24 + i * 0.03, 1.5 - i * i * 0.075); prev = nm; }
    for (let i = 0; i < 5; i++) { const a = `w${s > 0 ? 'L' : 'R'}`; r.cap(a + i, a + (i + 1), 0.024 - i * 0.003, 0.021 - i * 0.003); }
    r.eyes.push({ joint: r.map.head, p: V(0.17 * s, 0.42, 1.04) });
    for (const [c, nm] of [[3, 'a'], [13, 'b']]) { const x = rad(c) * s, z = -c * dz, k = nm + (s > 0 ? 'L' : 'R'); r.j(k, 'c' + c, x, -0.05, z); r.j(k + '1', k, x * 2.1, -0.3, z - 0.18); r.j(k + '2', k + '1', x * 2.1, -0.62, z + 0.12); r.cap(k, k + '1', 0.13, 0.08); r.cap(k + '1', k + '2', 0.075, 0.05); for (let t = -1; t <= 1; t++) r.cap(V(x * 2.1, -0.62, z + 0.12), V(x * 2.1 + t * 0.12, -0.74, z + 0.32), 0.035, 0.008, { joint: k + '2' }); }
  }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; r.leaf('head', V(Math.sin(a) * 0.2, 0.32 + Math.cos(a) * 0.2, 0.66), V(Math.sin(a) * 0.7, Math.cos(a) * 0.6 + 0.12, -1), V(Math.sin(a), Math.cos(a), 0), 0.62 + R() * 0.3, 0.1, { curl: 0.2, kind: 3 }); }
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) r.leaf('c' + i, V(0, rad(i) * 1.0, -(i + k * 0.5) * dz), V(0, 0.85, -0.8), V(1, 0, 0), 0.2 + rad(i) * 0.9, 0.1, { curl: 0.1, kind: 1 });
  for (let i = 0; i < 7; i++) r.leaf('c' + (N - 1), V(0, 0, -(N - 1) * dz + 0.1), V((i - 3) * 0.1, (i - 3) * 0.22, -1), V(1, 0, 0), 0.95 - Math.abs(i - 3) * 0.1, 0.13, { kind: 3 });
  r.stars = ['head', 'c2', 'c6', 'c10', 'c14', 'c18', 'c22', 'c25', 'wL5']; r.link('head-c2', 'c2-c6', 'c6-c10', 'c10-c14', 'c14-c18', 'c18-c22', 'c22-c25', 'head-wL5');
  r.h = 0.042; r.k = 18; r.gait = 'snake'; r.w = 2.2; r.hue = [0.95, 0.35, 0.75]; r.saddle = V(0, 0.42, -0.3); r.still = {};
  for (let i = 1; i < N; i++) r.still['c' + i] = [0.035 * Math.sin(i * 0.7), i < 9 ? 0.17 : i < 18 ? -0.26 : 0.24, 0];
  r.still.neck = [-0.25, -0.2, 0]; r.still.head = [0.25, -0.25, 0];
  return r;
}

export const SPECIES = { fox, crane, stag, whale, dragon, simurgh };

// ------------------------------------------------------------------ posing
const _e = new Euler(), _q = new Quaternion(), _m = new Matrix4(), _o = new Vector3(), ONE = V(1, 1, 1);
export class Beast {
  constructor(id) {
    const r = (this.rig = SPECIES[id]()); this.id = id; this.size = r.size; const n = r.joints.length;
    this.world = Array.from({ length: n }, () => new Matrix4()); this.skin = Array.from({ length: n }, () => new Matrix4()); this.rot = new Float32Array(n * 3); this.lift = V(0, 0, 0);
    this.invRest = r.joints.map((j) => new Matrix4().makeTranslation(-j.rest.x, -j.rest.y, -j.rest.z));
    this.center = V(0, 0, 0); this.pose(0, 0);
    const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), p = V(0, 0, 0); for (const s of r.stars) { this.jointPos(s, p); lo.min(p); hi.max(p); } this.center.addVectors(lo, hi).multiplyScalar(0.5);
  }
  // life: 0 = frozen constellation pose, 1 = fully alive
  pose(t, life) {
    const r = this.rig, R = this.rot; R.fill(0); this.lift.set(0, 0, 0);
    const add = (n, x, y, z, k = life) => { const i = r.map[n]; if (i === undefined) return; R[i * 3] += x * k; R[i * 3 + 1] += y * k; R[i * 3 + 2] += z * k; };
    for (const n in r.still) { const a = r.still[n]; add(n, a[0], a[1], a[2], 1 - life); }
    if (life > 0) this[r.gait](t, add);
    for (let i = 0; i < r.joints.length; i++) {
      const j = r.joints[i], w = this.world[i]; _e.set(R[i * 3], R[i * 3 + 1], R[i * 3 + 2], 'YXZ'); _q.setFromEuler(_e);
      if (j.parent < 0) { _o.copy(j.rest).add(this.lift); w.compose(_o, _q, ONE); } else { _o.copy(j.rest).sub(r.joints[j.parent].rest); _m.compose(_o, _q, ONE); w.multiplyMatrices(this.world[j.parent], _m); }
      this.skin[i].multiplyMatrices(w, this.invRest[i]);
    }
  }
  jointPos(name, out) { return out.setFromMatrixPosition(this.world[this.rig.map[name]]); }
  run(t, add) {
    const f = t * this.rig.w, s = Math.sin, st = this.id === 'stag' ? 0.85 : 1; this.lift.y = 0.1 * s(f + 0.6); this.lift.z = 0.04 * s(f * 1);
    add('hips', 0.13 * s(f + 0.4), 0, 0); add('spine', -0.2 * s(f + 0.2), 0, 0); add('chest', 0.05 * s(f), 0, 0); add('neck', 0.12 * s(f + 0.9) + 0.12, 0.06 * s(t * 0.7), 0); add('head', -0.12 * s(f + 0.9) - 0.05, 0.1 * s(t * 0.5), 0);
    for (const n of ['L', 'R']) { const o = n === 'L' ? 0 : 0.55; add('sho' + n, (-0.15 + 0.95 * s(f + o)) * st, 0, 0); add('elb' + n, (0.55 + 0.6 * s(f + o + 1.7)) * st, 0, 0); add('wri' + n, 0.45 + 0.55 * s(f + o + 1.4), 0, 0); add('thi' + n, 0.9 * s(f + o + 2.7) * st, 0, 0); add('kne' + n, 0.35 + 0.5 * s(f + o + 4.3), 0, 0); add('hoc' + n, -0.35 + 0.55 * s(f + o + 1.2), 0, 0); }
    for (let i = 0; i < 5; i++) add('t' + i, 0.16 * s(f - 0.6 * i - 0.6) - 0.05, 0.13 * s(f * 0.5 - i * 0.7), 0);
  }
  fly(t, add) {
    const f = t * this.rig.w, s = Math.sin, k = 0.62 + 0.38 * Math.sin(t * 0.55), A = this.id === 'simurgh' ? 0.6 : 0.55; this.lift.y = -0.1 * s(f) * k; const a = A * s(f) * k + 0.1, b = 0.45 * s(f - 1.0) * k - 0.08, c = 0.42 * s(f - 1.8) * k;
    add('shL', 0.06 * s(f + 1.4), 0, a); add('elL', 0, 0, b); add('wrL', 0, 0, c); add('shR', 0.06 * s(f + 1.4), 0, -a); add('elR', 0, 0, -b); add('wrR', 0, 0, -c);
    for (let i = 0; i <= this.rig.neckN; i++) add('n' + i, 0.05 * s(f + 2.4 - i * 0.5) * k, 0.05 * s(t * 0.6 - i * 0.4), 0); add('rump', -0.06 * s(f), 0, 0);
    for (const n of ['L', 'R']) { add('leg' + n, 0.08 * s(f - 1), 0, 0); add('kn' + n, 0.1 * s(f - 1.6), 0, 0); }
    if (this.id === 'simurgh') for (let q = 0; q < 5; q++) for (let i = 0; i < 7; i++) add(`q${q}_${i}`, 0.12 * s(t * 2.3 - i * 0.7 + q * 0.5), 0.1 * s(t * 1.6 - i * 0.6 + q), 0);
  }
  swim(t, add) {
    const f = t * this.rig.w, s = Math.sin; this.lift.y = 0.08 * s(f + 1.2); add('s2', 0.05 * s(f + 1.4), 0.03 * s(f * 0.4), 0.04 * s(f * 0.5)); add('s1', -0.05 * s(f + 0.8), 0.04 * s(f * 0.4), 0);
    for (let i = 3; i < 8; i++) add('s' + i, (0.05 + 0.035 * (i - 2)) * s(f - (i - 3) * 0.55), 0.03 * s(f * 0.4 - i * 0.3), 0);
    for (const n of ['L', 'R']) { const k = n === 'L' ? 1 : -1; add('p' + n, 0.12 * s(f * 0.5), 0, k * (-0.12 + 0.34 * s(f * 0.5 + 0.6))); add('q' + n, 0, 0, k * 0.22 * s(f * 0.5 - 0.2)); add('k' + n, 0, 0, 0); }
  }
  snake(t, add) {
    const f = t * this.rig.w, s = Math.sin; add('c0', 0.1 * s(f * 0.8 + 0.6), 0.3 * s(f + 0.55), 0);
    for (let i = 1; i < 26; i++) { const a = Math.min(1, i / 5); add('c' + i, 0.105 * s(f * 0.8 - i * 0.42) * a, 0.19 * s(f - i * 0.5) * a, 0); }
    add('neck', -0.12 + 0.05 * s(f * 0.8), -0.18 * s(f + 0.4), 0); add('head', 0.1, -0.14 * s(f + 0.2), 0); add('jaw', 0.12 + 0.08 * s(f * 0.5), 0, 0);
    for (const n of ['L', 'R']) { for (let i = 0; i < 6; i++) add(`w${n}${i}`, 0.18 * s(f * 1.3 - i * 0.7), 0.16 * s(f * 1.1 - i * 0.6), 0); for (const l of ['a', 'b']) { add(l + n, 0.35 * s(f + (l === 'a' ? 0 : 2)), 0, 0); add(l + n + '1', 0.25 * s(f + 1), 0, 0); } }
  }
}

// ------------------------------------------------------------------ skinning the implicit surface
export function buildBeastGeometry(rig, dust = 14000) {
  const h = rig.h, k = rig.k / 1, cut = 5.5 / k; const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9), P = rig.prims;
  for (const p of P) { const m = Math.max(p.ra, p.rb) * Math.max(p.sx, p.sy, 1) + cut + h; for (const q of [p.a, p.b]) { lo.x = Math.min(lo.x, q.x - m); lo.y = Math.min(lo.y, q.y - m); lo.z = Math.min(lo.z, q.z - m); hi.x = Math.max(hi.x, q.x + m); hi.y = Math.max(hi.y, q.y + m); hi.z = Math.max(hi.z, q.z + m); } }
  const nx = Math.ceil((hi.x - lo.x) / h) + 1, ny = Math.ceil((hi.y - lo.y) / h) + 1, nz = Math.ceil((hi.z - lo.z) / h) + 1, S = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  const dist = (p, x, y, z) => { const ax = p.b.x - p.a.x, ay = p.b.y - p.a.y, az = p.b.z - p.a.z; let px = x - p.a.x, py = y - p.a.y, pz = z - p.a.z; const l = ax * ax + ay * ay + az * az, t = l > 1e-9 ? clamp((px * ax + py * ay + pz * az) / l) : 0; px = (px - ax * t) / p.sx; py = (py - ay * t) / p.sy; pz -= az * t; return (Math.sqrt(px * px + py * py + pz * pz) - (p.ra + (p.rb - p.ra) * t)) * Math.min(1, p.sx, p.sy); };
  for (const p of P) {
    const mx = Math.max(p.ra, p.rb) * Math.max(1, p.sx) + cut, my = Math.max(p.ra, p.rb) * Math.max(1, p.sy) + cut, mz = Math.max(p.ra, p.rb) + cut;
    const x0 = Math.max(0, Math.floor((Math.min(p.a.x, p.b.x) - mx - lo.x) / h)), x1 = Math.min(nx - 1, Math.ceil((Math.max(p.a.x, p.b.x) + mx - lo.x) / h)), y0 = Math.max(0, Math.floor((Math.min(p.a.y, p.b.y) - my - lo.y) / h)), y1 = Math.min(ny - 1, Math.ceil((Math.max(p.a.y, p.b.y) + my - lo.y) / h)), z0 = Math.max(0, Math.floor((Math.min(p.a.z, p.b.z) - mz - lo.z) / h)), z1 = Math.min(nz - 1, Math.ceil((Math.max(p.a.z, p.b.z) + mz - lo.z) / h));
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = dist(p, lo.x + x * h, lo.y + y * h, lo.z + z * h); if (d < cut) S[id(x, y, z)] += Math.exp(-k * d); }
  }
  const D = S; for (let i = 0; i < D.length; i++) D[i] = D[i] > 0.004 ? -Math.log(D[i]) / k : cut; // signed distance-ish
  // naive surface nets
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = []; const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let neg = 0; for (let i = 0; i < 8; i++) { c[i] = D[id(x + C[i][0], y + C[i][1], z + C[i][2])]; if (c[i] < 0) neg++; } if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); sx += C[a][0] + (C[b][0] - C[a][0]) * t; sy += C[a][1] + (C[b][1] - C[a][1]) * t; sz += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    vi[id(x, y, z)] = pos.length / 3; pos.push(lo.x + (x + sx / n) * h, lo.y + (y + sy / n) * h, lo.z + (z + sz / n) * h);
  }
  const quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; flip ? idx.push(a, c2, b, b, c2, d) : idx.push(a, b, c2, b, d, c2); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const s = D[id(x, y, z)] < 0;
    if (s !== D[id(x + 1, y, z)] < 0) quad(vi[id(x, y - 1, z - 1)], vi[id(x, y, z - 1)], vi[id(x, y - 1, z)], vi[id(x, y, z)], !s);
    if (s !== D[id(x, y + 1, z)] < 0) quad(vi[id(x - 1, y, z - 1)], vi[id(x, y, z - 1)], vi[id(x - 1, y, z)], vi[id(x, y, z)], s);
    if (s !== D[id(x, y, z + 1)] < 0) quad(vi[id(x - 1, y - 1, z)], vi[id(x, y - 1, z)], vi[id(x - 1, y, z)], vi[id(x, y, z)], !s); }
  const nb = pos.length / 3, nor = new Float32Array(nb * 3), samp = (x, y, z) => { x = clamp((x - lo.x) / h, 0, nx - 1.001); y = clamp((y - lo.y) / h, 0, ny - 1.001); z = clamp((z - lo.z) / h, 0, nz - 1.001); const a = x | 0, b = y | 0, e = z | 0, u = x - a, v = y - b, w = z - e, g = (i, j, l) => D[id(a + i, b + j, e + l)]; return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v), lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v), w); };
  const skI = [], skW = [], uv = [], N3 = [], cand = [];
  for (let i = 0; i < nb; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], e = h * 0.9; let a = samp(x + e, y, z) - samp(x - e, y, z), b = samp(x, y + e, z) - samp(x, y - e, z), d = samp(x, y, z + e) - samp(x, y, z - e); const l = Math.hypot(a, b, d) || 1; N3.push(a / l, b / l, d / l);
    const W = new Map(); for (const p of P) { const q = Math.max(0, dist(p, x, y, z)), w = 1 / Math.pow(q + 0.035, 4); if ((W.get(p.joint) || 0) < w) W.set(p.joint, w); }
    cand.length = 0; for (const [jn, w] of W) cand.push([w, jn]); cand.sort((m, n) => n[0] - m[0]); let t = 0; for (let m = 0; m < 4; m++) t += cand[m] ? cand[m][0] : 0; for (let m = 0; m < 4; m++) { skI.push(cand[m] ? cand[m][1] : 0); skW.push(cand[m] ? cand[m][0] / t : 0); } uv.push(0, 0, -1);
  }
  // feathers, manes and fins
  const side = V(0, 0, 0), q = V(0, 0, 0), nn = V(0, 0, 0);
  for (const s of rig.sheets) {
    const base = pos.length / 3; side.crossVectors(s.dir, s.up).normalize(); const up = V(0, 0, 0).crossVectors(side, s.dir).normalize();
    for (let i = 0; i <= s.seg; i++) { const t = i / s.seg, w = s.shape === 1 ? s.width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.98 + 0.01)), 0.6) : s.width * Math.pow(Math.sin(Math.PI * Math.pow(t * 0.97 + 0.02, 0.72)), 0.55);
      for (let u = -1; u <= 1; u++) { q.copy(s.p).addScaledVector(s.dir, s.len * t).addScaledVector(up, s.curl * s.len * t * t + (1 - u * u) * 0.012).addScaledVector(side, u * w); pos.push(q.x, q.y, q.z); nn.copy(up).addScaledVector(side, u * 0.35).normalize(); N3.push(nn.x, nn.y, nn.z); skI.push(s.joint, 0, 0, 0); skW.push(1, 0, 0, 0); uv.push(u, t, s.kind); }
      if (i < s.seg) for (let u = 0; u < 2; u++) { const a = base + i * 3 + u; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } }
  }
  // star dust scattered over the skin
  const R = rng(77), tri = idx.length / 3, cum = new Float32Array(tri); let A = 0; const a3 = V(0, 0, 0), b3 = V(0, 0, 0);
  for (let i = 0; i < tri; i++) { const [a, b, d] = [idx[i * 3] * 3, idx[i * 3 + 1] * 3, idx[i * 3 + 2] * 3]; a3.set(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]); b3.set(pos[d] - pos[a], pos[d + 1] - pos[a + 1], pos[d + 2] - pos[a + 2]); A += a3.cross(b3).length() * (idx[i * 3] >= nb ? 0.45 : 1); cum[i] = A; }
  const dp = new Float32Array(dust * 3), di = new Float32Array(dust * 4), dw = new Float32Array(dust * 4), dr = new Float32Array(dust * 4), dn = new Float32Array(dust * 3);
  for (let i = 0; i < dust; i++) {
    const t = R() * A; let l = 0, r = tri - 1; while (l < r) { const m = (l + r) >> 1; cum[m] < t ? (l = m + 1) : (r = m); } let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, [a, b, d] = [idx[l * 3], idx[l * 3 + 1], idx[l * 3 + 2]];
    for (let m = 0; m < 3; m++) { dp[i * 3 + m] = pos[a * 3 + m] * w + pos[b * 3 + m] * u + pos[d * 3 + m] * v; dn[i * 3 + m] = N3[a * 3 + m]; }
    for (let m = 0; m < 4; m++) { di[i * 4 + m] = skI[a * 4 + m]; dw[i * 4 + m] = skW[a * 4 + m]; dr[i * 4 + m] = R(); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(N3), skI: new Float32Array(skI), skW: new Float32Array(skW), uv: new Float32Array(uv), idx: new Uint32Array(idx), dust: { pos: dp, nor: dn, skI: di, skW: dw, rnd: dr } };
}
