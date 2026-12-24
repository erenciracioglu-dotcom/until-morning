// Progress in localStorage. Everything degrades quietly if storage is blocked.
export const KEY = 'until-morning.v1';
export const SKINS = {
  ember: { cloak: 0xf4ead6, trim: 0xd23c2a, edge: 0xffc05a, trail: 0xffa04a, need: null },
  fox: { cloak: 0xe8752c, trim: 0xf6ead8, edge: 0x3a1c14, trail: 0xff7a2a, need: (s) => s.woken.fox },
  crane: { cloak: 0xeef4ff, trim: 0x2f5fd0, edge: 0xc8e2ff, trail: 0x8fc4ff, need: (s) => s.woken.crane },
  stag: { cloak: 0x2f6a4c, trim: 0xe6d28a, edge: 0x9affc0, trail: 0x6cffa8, need: (s) => s.woken.stag },
  whale: { cloak: 0x24508c, trim: 0x9fe6ff, edge: 0xe8fbff, trail: 0x58c8ff, need: (s) => s.woken.whale },
  dragon: { cloak: 0x6a2a6e, trim: 0xffb84a, edge: 0xffe6a0, trail: 0xff6ad0, need: (s) => s.woken.dragon },
  dawn: { cloak: 0x241826, trim: 0xffb52e, edge: 0xff5a2a, trail: 0xffc85a, need: (s) => s.woken.simurgh },
};
const def = () => ({ lang: null, best: {}, woken: {}, nights: 0, wins: 0, far: 0, tut: false, skin: 'ember', bestEndless: 0, daily: {}, set: { sens: 1, invY: false, vol: 0.8, mus: 0.8, sfx: 0.9, q: 'auto', shake: 1, level: 'night', toggle: false, fps: false } });
export function load() { const d = def(); try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); const o = { ...d, ...s, set: { ...d.set, ...(s.set || {}) } }; for (const k of ['best', 'woken', 'daily']) if (!o[k] || typeof o[k] !== 'object') o[k] = d[k]; if (o.lang !== 'en' && o.lang !== 'tr') o.lang = null; if (!SKINS[o.skin]) o.skin = 'ember'; return o; } catch { return d; } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } }
