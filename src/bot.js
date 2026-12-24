// A plain autopilot: balance testing, the attract mode behind the menu, and automated playtests.
import { Vector3 } from '../vendor/three.module.js';
import { clamp, angDiff } from './util.js';
const d = new Vector3();
export class Bot {
  constructor(sim, skill = 1) { this.sim = sim; this.k = skill; this.hold = 0; this.wait = 0; this.target = null; this.tt = 0; }
  step(dt) {
    const s = this.sim, I = s.input; this.wait -= dt; this.tt += dt; I.ax = 0; I.glide = false;
    if (s.phase === 'gift') { if (s.pt > 0.5) s.choose(Math.floor(s.R() * 2)); return; }
    if (s.phase === 'ride') { const r = s.rd; let n = null; for (const k of r.items) if (!k.got && k.k !== 'ink' && k.s > r.s + 3 && (!n || k.s < n.s)) n = k; if (n) { I.rx = clamp(n.x / 42, -1, 1); I.ry = clamp(n.y / 26, -1, 1); } return; }
    if (s.phase !== 'play') { I.hold = false; return; }
    const B = s.boss; let T = null; if (B && B.open > 0) T = s.reg.center; else { let bd = 1e9; for (const h of s.reg.hearts) if (!h.lit) { const D = h.p.distanceTo(s.p) - (h === this.target ? 25 : 0); if (D < bd) { bd = D; T = h.p; this.target = h; } } }
    if (!T) { I.hold = false; return; }
    if (T !== this.lastT) { this.lastT = T; this.tt = 0; } if (this.tt > 14) { this.tt = 0; this.stray = 3.5; this.off = s.R() * 6.28; } if (this.stray > 0) { this.stray -= dt; T = this.tmp = (this.tmp || new Vector3()).copy(s.reg.center); T.x += Math.sin(this.off) * 170; T.z += Math.cos(this.off) * 170; }
    d.copy(T).sub(s.p); const D = d.length() || 1, yaw = Math.atan2(d.x, d.z), pit = Math.asin(clamp(d.y / D, -1, 1)); const turn = 4.5 * this.k * dt; I.yaw += clamp(angDiff(I.yaw, yaw), -turn, turn); I.pitch += clamp(clamp(pit, -0.5, 0.9) - I.pitch, -turn, turn);
    const aim = Math.abs(angDiff(I.yaw, yaw)) < 0.12 && Math.abs(I.pitch - pit) < 0.2;
    if (s.tether) { const sp = s.v.length(), el = Math.asin(clamp(s.v.y / (sp || 1), -1, 1)), head = Math.abs(angDiff(Math.atan2(s.v.x, s.v.z), yaw)); this.hold += dt; if ((el > 0.45 && head < 0.9 && sp > 26) || (this.hold > 4.5 && el > 0.2)) { I.hold = false; this.wait = 0.16 / this.k; } }
    else { this.hold = 0; if (D < 80 && D > 12 && aim && s.dashes > 0 && this.wait < -0.1 && (s.v.y < 6 || D < 45)) { I.dash = true; this.wait = 0.35; I.hold = false; } else if (this.wait < 0 && s.cand && (s.v.y < 14 || s.cand.kind === 1)) I.hold = true; else if (s.p.y < 35 && !s.cand && s.dashes > 0 && s.v.y < -10) { I.pitch = 0.8; I.dash = true; this.wait = 0.3; } else if (!s.cand) I.hold = false; }
  }
}
