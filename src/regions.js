// The five lands of the night and the eclipse. Pure data: the simulation and the renderer both read it.
import { Vector3, Quaternion, Euler } from '../vendor/three.module.js';
import { rng, TAU, clamp, lerp, hashStr } from './util.js';
import { Beast } from './beasts.js';

export const RADIUS = 300;
export const REGIONS = [
  { id: 'shore', beast: 'fox', floor: 'water', size: 60, cy: 118, yaw: Math.PI / 2, pitch: 0, count: 250, y: [34, 185], shades: 0, cocoons: 0, meteor: 0,
    pal: { zen: 0x070d33, mid: 0x262a78, hor: 0xc05c42, moon: 0xffe2b8, acc: 0xffc06a, sea: 0x0b1540, rock: 0x1d2458, top: 0x4a5698, fog: 0.00125, aurora: 0, moonDir: [-0.42, 0.24, 0.86], hatch: 0xffc880, floorHi: 0xff9a66 } },
  { id: 'lanterns', beast: 'crane', floor: 'cloud', size: 74, cy: 128, yaw: 0, pitch: -0.75, count: 230, y: [45, 200], shades: 3, cocoons: 1, meteor: 26,
    pal: { zen: 0x080a2c, mid: 0x3c2272, hor: 0x8c3c74, moon: 0xffd9e6, acc: 0xff9a4a, sea: 0x4a2c74, rock: 0x2a1c52, top: 0x6a4a86, fog: 0.0013, aurora: 0, moonDir: [0.5, 0.42, 0.75], hatch: 0xffb070, floorHi: 0xe884a4 } },
  { id: 'forest', beast: 'stag', floor: 'mist', size: 45, cy: 128, yaw: Math.PI / 2 + 0.25, pitch: 0, count: 240, y: [40, 215], shades: 8, cocoons: 3, meteor: 0,
    pal: { zen: 0x02131c, mid: 0x083a40, hor: 0x1f7061, moon: 0xd6fff0, acc: 0x7dffb8, sea: 0x0a3c40, rock: 0x0f2c38, top: 0x2a7a66, fog: 0.0021, aurora: 0, moonDir: [-0.3, 0.55, 0.78], hatch: 0x9affc8, floorHi: 0x5cc49a } },
  { id: 'ice', beast: 'whale', floor: 'cloud', size: 50, cy: 135, yaw: Math.PI / 2 - 0.2, pitch: 0, count: 230, y: [45, 210], shades: 8, cocoons: 3, meteor: 8,
    pal: { zen: 0x020a26, mid: 0x0a3468, hor: 0x2f6c98, moon: 0xe8f6ff, acc: 0x8fe4ff, sea: 0x15406e, rock: 0x1b4674, top: 0xa8dcf4, fog: 0.0015, aurora: 1, moonDir: [0.3, 0.3, 0.9], hatch: 0xc8f4ff, floorHi: 0x86b8d8 } },
  { id: 'orrery', beast: 'dragon', floor: 'cloud', size: 31, cy: 138, yaw: Math.PI / 2 + 0.1, pitch: -0.55, count: 170, y: [45, 215], shades: 10, cocoons: 4, meteor: 15,
    pal: { zen: 0x0e0628, mid: 0x401a58, hor: 0x8f5428, moon: 0xffe6b0, acc: 0xffd070, sea: 0x3e2050, rock: 0x3c2350, top: 0xb07a4a, fog: 0.0014, aurora: 0, moonDir: [-0.55, 0.5, 0.67], hatch: 0xffd890, floorHi: 0xd8925a } },
  { id: 'eclipse', beast: 'simurgh', floor: 'ink', size: 70, cy: 135, yaw: 0, pitch: -0.7, count: 210, y: [45, 220], shades: 4, cocoons: 0, meteor: 0,
    pal: { zen: 0x040208, mid: 0x1a0714, hor: 0x5c150a, moon: 0xffb27a, acc: 0xffb52e, sea: 0x0c0409, rock: 0x120c16, top: 0x241822, fog: 0.0017, aurora: 0, moonDir: [0, 0.35, 0.94], hatch: 0xffb52e, floorHi: 0x7c2610 } },
];
export const DAWN_PAL = { zen: 0x3f76c4, mid: 0xf2a898, hor: 0xffdf9a };

const V = (x, y, z) => new Vector3(x, y, z);
export function makeRegion(i, seed, diff = 0) {
  const def = REGIONS[i], R = rng(hashStr(def.id) ^ Math.imul(seed + 1, 2654435761)), beast = new Beast(def.beast);
  const reg = { i, def, beast, stars: [], cols: [], decor: [], updrafts: [], pads: [], rings: [], spawn: V(0, 70, -RADIUS + 10), spawnV: V(0, 26, 34) };
  const q = new Quaternion().setFromEuler(new Euler(def.pitch, def.yaw, 0, 'YXZ')); reg.quat = q; reg.center = V(0, def.cy, 0);
  reg.toWorld = (p, out) => out.copy(p).sub(beast.center).multiplyScalar(def.size).applyQuaternion(q).add(reg.center);
  const spots = [], place = (n, minD, rMin, rMax, fn, tries = 4000) => { let c = 0; while (c < n && tries-- > 0) { const a = R() * TAU, r = Math.sqrt(lerp(rMin * rMin, rMax * rMax, R())), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x, z + RADIUS - 10) < 34) continue; if (spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < minD + s[2])) continue; const rad = fn(x, z, r, c); spots.push([x, z, rad]); c++; } };
  const cap = (x, z, y0, y1, r0, r1) => { const c = { t: 'cap', x, z, y0, y1, r0, r1 }; reg.cols.push(c); return c; };
  const hLim = (r) => lerp(62, 150, smooth01((r - 60) / 220));

  if (def.id === 'shore') {
    reg.decor.push({ k: 'lighthouse', x: 0, z: -RADIUS - 14, h: 62 }); cap(0, -RADIUS - 14, -5, 66, 15, 5); reg.spawn.set(0, 74, -RADIUS + 2);
    place(24, 34, 40, 330, (x, z, r) => { const h = R.range(0.45, 1) * hLim(r), ra = R.range(9, 19); cap(x, z, -8, h, ra * 1.12, ra * 0.7); reg.decor.push({ k: 'stack', x, z, h, r: ra, s: R() * 1e4, village: R() < 0.4 }); return ra; });
    for (let a = 0; a < 3; a++) { const an = 0.7 + a * 2.1, r = 150 + a * 25; reg.decor.push({ k: 'arch', x: Math.cos(an) * r, z: Math.sin(an) * r, r: 40 + a * 6, y: 0, yaw: R() * TAU, s: R() * 1e4 }); }
    for (let b = 0; b < 16; b++) { const a = R() * TAU, r = R.range(60, 420); reg.decor.push({ k: 'boat', x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: R() * TAU, s: R() }); }
  } else if (def.id === 'lanterns') {
    place(21, 40, 50, 330, (x, z, r, c) => { const y = R.range(34, lerp(50, 120, smooth01((r - 60) / 200))), ra = R.range(15, 28); reg.cols.push({ t: 'cap', x, z, y0: y - ra * 1.1, y1: y, r0: ra * 0.35, r1: ra * 0.98 }); const tw = []; const n = R.int(1, 3); for (let k = 0; k < n; k++) { const a = R() * TAU, d = n === 1 ? 0 : ra * 0.5, th = R.range(14, 34), tr = R.range(3, 5.5); tw.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, h: th, r: tr, st: R.int(0, 2) }); cap(x + Math.cos(a) * d, z + Math.sin(a) * d, y - 2, y + th, tr, tr * 0.7); } reg.decor.push({ k: 'isle', x, y, z, r: ra, s: R() * 1e4, tw }); return ra; });
    for (let u = 0; u < 9; u++) { const a = (u / 9) * TAU + R() * 0.4, r = R.range(80, 250); reg.updrafts.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, r: 15, y1: 165 }); }
  } else if (def.id === 'forest') {
    place(34, 26, 72, 345, (x, z, r) => { const ra = R.range(6.5, 12), h = R.range(150, 240); cap(x, z, -10, h, ra * 1.15, ra * 0.62); const pads = []; const n = R.int(1, 3); for (let k = 0; k < n; k++) { const a = R() * TAU, y = R.range(24, 110), pr = R.range(6, 9.5), px = x + Math.cos(a) * (ra + pr * 0.55), pz = z + Math.sin(a) * (ra + pr * 0.55); reg.pads.push({ p: V(px, y, pz), r: pr, sq: 0 }); pads.push({ x: px, y, z: pz, r: pr, a }); } reg.decor.push({ k: 'tree', x, z, r: ra, h, s: R() * 1e4 }); return ra; });
    for (let k = 0; k < 9; k++) { const a = R() * TAU, r = R.range(15, 200); reg.pads.push({ p: V(Math.cos(a) * r, R.range(16, 30), Math.sin(a) * r), r: R.range(9, 14), sq: 0, stem: true }); }
  } else if (def.id === 'ice') {
    place(30, 30, 45, 335, (x, z, r) => { const ra = R.range(8, 15), h = R.range(0.5, 1.05) * hLim(r); cap(x, z, -10, h * 0.94, ra, ra * 0.4); reg.decor.push({ k: 'crystal', x, z, h, r: ra, s: R() * 1e4 }); return ra; });
    for (let k = 0; k < 26; k++) { const a = R() * TAU, r = R.range(60, 300), y = R.range(60, 180), s = R.range(3, 7); reg.cols.push({ t: 'sph', c: V(Math.cos(a) * r, y, Math.sin(a) * r), r: s }); reg.decor.push({ k: 'shard', x: Math.cos(a) * r, y, z: Math.sin(a) * r, r: s, s: R() * 1e4 }); }
  } else if (def.id === 'orrery') {
    for (let k = 0; k < 9; k++) { for (let t = 0; t < 40; t++) { const a = R() * TAU, r = R.range(95, 265), y = R.range(60, 165), s = R.range(12, 26), c = V(Math.cos(a) * r, y, Math.sin(a) * r); if (reg.cols.some((o) => o.c.distanceTo(c) < (o.r + s) * 2.4)) continue; if (c.distanceTo(reg.spawn) < 70) continue; reg.cols.push({ t: 'sph', c, r: s, grav: true }); reg.decor.push({ k: 'moon', x: c.x, y, z: c.z, r: s, s: R() * 1e4, type: k % 3 }); break; } }
    for (let k = 0; k < 4; k++) { const r = [70, 120, 172, 232][k]; const ring = { r, c: V(0, 135, 0), q: new Quaternion().setFromEuler(new Euler(R.range(-0.5, 0.5), R() * TAU, R.range(-0.4, 0.4))), w: (k % 2 ? -1 : 1) * [0.11, 0.085, 0.07, 0.055][k], n: [6, 9, 13, 17][k] }; reg.rings.push(ring); for (let m = 0; m < ring.n; m++) reg.stars.push({ p: V(0, 0, 0), v: V(0, 0, 0), kind: 0, cool: 0, lit: false, ring: k, ang: (m / ring.n) * TAU }); }
    place(9, 60, 100, 320, (x, z) => { const y = R.range(28, 60), ra = R.range(14, 22); reg.cols.push({ t: 'cap', x, z, y0: y - ra, y1: y, r0: ra * 0.4, r1: ra }); reg.decor.push({ k: 'ruin', x, y, z, r: ra, s: R() * 1e4 }); return ra; });
  } else {
    place(30, 30, 110, 340, (x, z, r) => { const ra = R.range(7, 14), h = R.range(40, 130); cap(x, z, -10, h, ra, ra * 0.45); reg.decor.push({ k: 'obelisk', x, z, h, r: ra, s: R() * 1e4 }); return ra; });
    for (let k = 0; k < 60; k++) { const a = R() * TAU, r = R.range(85, 330), y = 135 + (R() - 0.5) * lerp(20, 130, r / 330), s = R.range(1.5, 5); reg.decor.push({ k: 'debris', x: Math.cos(a) * r, y, z: Math.sin(a) * r, r: s, s: R() * 1e4 }); }
  }

  // heart stars sit on the joints of the sleeping beast
  if (def.id !== 'eclipse') {
    const jp = V(0, 0, 0); reg.hearts = beast.rig.stars.map((n, h) => { beast.jointPos(n, jp); const s = { p: reg.toWorld(jp, V(0, 0, 0)), v: V(0, 0, 0), kind: 1, h, joint: n, cool: 0, lit: false, cocoon: 0 }; reg.stars.push(s); return s; });
    const order = reg.hearts.slice().sort((a, b) => b.p.distanceTo(reg.spawn) - a.p.distanceTo(reg.spawn)); for (let k = 0; k < Math.min(order.length - 2, def.cocoons + diff); k++) order[(k * 2 + 1) % order.length].cocoon = 1;
    reg.links = beast.rig.links.map(([a, b]) => [beast.rig.stars.indexOf(a), beast.rig.stars.indexOf(b)]);
  } else { reg.hearts = []; reg.links = []; }
  updateRings(reg, 0);

  // free colliders from the heart stars so nothing important is ever buried
  reg.cols = reg.cols.filter((c) => !reg.hearts.some((h) => colDist(c, h.p) < 5) || (dropDecor(reg, c), false));

  let tries = 9000, n = 0; const p = V(0, 0, 0);
  while (n < def.count && tries-- > 0) {
    const a = R() * TAU, r = Math.sqrt(R()) * (RADIUS + 15); p.set(Math.cos(a) * r, lerp(def.y[0], def.y[1], R()), Math.sin(a) * r);
    if (def.id === 'eclipse' && p.distanceTo(reg.center) < 78) continue;
    if (reg.stars.some((s) => s.p.distanceToSquared(p) < 33 * 33)) continue; if (reg.cols.some((c) => colDist(c, p) < 6)) continue;
    reg.stars.push({ p: p.clone(), v: V(0, 0, 0), kind: 0, cool: 0, lit: false }); n++;
  }
  // a generous opening line of stars, so the first swings always work
  for (let k = 0; k < 5; k++) { const s = V((k % 2 ? 1 : -1) * 9, reg.spawn.y + 30 + k * 5, reg.spawn.z + 34 + k * 42); if (!reg.stars.some((o) => o.p.distanceTo(s) < 14) && !reg.cols.some((c) => colDist(c, s) < 6)) reg.stars.push({ p: s, v: V(0, 0, 0), kind: 0, cool: 0, lit: false }); }

  reg.shadeSpawns = []; const ns = Math.round(def.shades * (1 + diff * 0.35)); for (let k = 0; k < ns; k++) { const a = R() * TAU, r = R.range(70, 230); reg.shadeSpawns.push(V(Math.cos(a) * r, R.range(80, 170), Math.sin(a) * r)); }
  return reg;
}
function smooth01(t) { t = clamp(t); return t * t * (3 - 2 * t); }
function dropDecor(reg, c) { const x = c.t === 'sph' ? c.c.x : c.x, z = c.t === 'sph' ? c.c.z : c.z; reg.decor = reg.decor.filter((d) => Math.hypot(d.x - x, d.z - z) > 0.01 || (d.k === 'isle' && c.y1 !== d.y)); if (reg.def.id === 'lanterns') for (const d of reg.decor) if (d.tw) d.tw = d.tw.filter((t) => Math.hypot(t.x - x, t.z - z) > 0.01); reg.pads = reg.pads.filter((d) => d.stem || Math.hypot(d.p.x - x, d.p.z - z) > 26); }

const _r = new Vector3();
export function updateRings(reg, t) { for (const s of reg.stars) if (s.ring !== undefined) { const g = reg.rings[s.ring], a = s.ang + t * g.w; s.p.set(Math.cos(a) * g.r, 0, Math.sin(a) * g.r).applyQuaternion(g.q).add(g.c); s.v.set(-Math.sin(a) * g.r * g.w, 0, Math.cos(a) * g.r * g.w).applyQuaternion(g.q); } }

// signed distance from a point to a collider; writes the outward normal when asked
export function colDist(c, p, n) {
  if (c.t === 'sph') { _r.copy(p).sub(c.c); const d = _r.length(); if (n) n.copy(_r).multiplyScalar(1 / (d || 1)); return d - c.r; }
  const t = clamp((p.y - c.y0) / (c.y1 - c.y0)), r = lerp(c.r0, c.r1, t), dx = p.x - c.x, dz = p.z - c.z, h = Math.hypot(dx, dz) || 1e-4;
  if (p.y > c.y1) { if (h < r) { if (n) n.set(0, 1, 0); return p.y - c.y1; } const a = h - r, b = p.y - c.y1, d = Math.hypot(a, b) || 1e-4; if (n) n.set((dx / h) * (a / d), b / d, (dz / h) * (a / d)); return d; }
  if (p.y < c.y0) { if (h < r) { if (n) n.set(0, -1, 0); return c.y0 - p.y; } const a = h - r, b = c.y0 - p.y, d = Math.hypot(a, b) || 1e-4; if (n) n.set((dx / h) * (a / d), -b / d, (dz / h) * (a / d)); return d; }
  const top = p.y - c.y1; if (h < r && top > h - r && top > -4) { if (n) n.set(0, 1, 0); return top; }
  if (n) n.set(dx / h, 0, dz / h); return h - r;
}
