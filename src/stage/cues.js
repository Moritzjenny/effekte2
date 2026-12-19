// Cues: benannte Bilder der Bühne, wie auf einem Lichtpult. Jede Seite ruft sie über
// data-cue="name" auf; dazwischen wird weich überblendet.
//
// Welt (Meter): Wasser bei y = 0. Fontänen in der Mitte (Ursprung), Bühne mit Traversen
// links hinten, Kirche mit zwei Türmen rechts hinten. Die Kamera schaut nach -z.
import * as THREE from 'three';

export const WORLD = {
  shoreZ: -30,
  groundY: 1.4,
  rig: { x: -36, z: -54, yaw: 0.42 },
  church: { x: 38, z: -62, yaw: -0.38 },
  screenZ: -7,
};

export const PALETTE = {
  gold: '#ffcb08',
  amber: '#ff8a1f',
  warm: '#ffb46b',
  white: '#fff1d6',
  cyan: '#27c8ff',
  blue: '#2457ff',
  violet: '#7a45ff',
  magenta: '#ff2f8a',
  green: '#35ff9a',
  red: '#ff3b30',
  crimson: '#ff1f4b',
  ice: '#cfe8ff',
};

// Muster der Düsenreihe (Gewichte): 0 ruhig, 1 Welle, 2 Lauflicht, 3 Wechsel, 4 Krone, 5 Tal, 6 Finale, 7 Puls
const pat = (obj = {}) => {
  const names = ['ruhe', 'welle', 'lauf', 'wechsel', 'krone', 'tal', 'finale', 'puls'];
  return names.map((n) => obj[n] || 0);
};
// Muster der Scheinwerfer: 0 Fächer, 1 Schwenk, 2 Kreuz, 3 Punkt (zum Zeiger / zur Mitte)
const beam = (obj = {}) => ['faecher', 'schwenk', 'kreuz', 'punkt'].map((n) => obj[n] || 0);

/** Grundzustand: alles aus. */
const BASE = {
  cam: [0, 2.4, 64],
  look: [0, 10, 0],
  fov: 37,
  shift: [0, 0],
  camT: null, // Hochformat; null = aus dem Querformat abgeleitet
  lookT: null,
  fovT: null,
  shiftT: null,
  dolly: [0, 0, 0], // kleine Fahrt innerhalb des Abschnitts
  drift: 1, // leichtes Schweben der Kamera
  exposure: 1,
  bloom: 1,
  haze: 0.5,
  glow: 0.35, // Lichtschein am Horizont
  stars: 1,
  colA: PALETTE.gold,
  colB: PALETTE.white,
  colC: PALETTE.amber,
  // Wasser
  fLevel: 0,
  fHeight: 1,
  fPat: pat({ ruhe: 1 }),
  fMain: 0,
  fSwing: 0,
  fSpin: 0, // 0 = Düsenpaare schwenken gegeneinander, 1 = Düsen kreisen (360°)
  fCannon: 0,
  fScreen: 0,
  fTempo: 1,
  fFollow: 1,
  // Bühne
  rLevel: 0,
  rBeam: 0,
  rPat: beam({ faecher: 1 }),
  rSky: 0,
  rWall: 0,
  rSound: 0,
  // Kirche
  cLevel: 0,
  cMap: 0,
  cWash: 0,
  cWin: 0,
  cLaser: 0,
};

const C = {
  blackout: {
    cam: [0, 7, 96],
    look: [0, 8, 0],
    fov: 33,
    exposure: 0.55,
    glow: 0.1,
    haze: 0.3,
  },

  /* ---------------- Startseite ---------------- */
  hero: {
    cam: [0, 2.3, 66],
    look: [0, 10.5, -4],
    fov: 37,
    camT: [26, 2.6, 60],
    lookT: [-3, 15, -12],
    fovT: 58,
    dolly: [0, 0.8, -7],
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.amber,
    glow: 0.5,
    fLevel: 1,
    fPat: pat({ welle: 0.55, krone: 0.45 }),
    fMain: 0.5,
    fSwing: 0.85,
    fCannon: 0.3,
    rLevel: 0.9,
    rBeam: 0.55,
    rSky: 1,
    rPat: beam({ faecher: 0.6, schwenk: 0.4 }),
    rWall: 0.7,
    cLevel: 0.75,
    cWash: 0.55,
    cWin: 0.6,
  },
  intro: {
    cam: [-12, 5.5, 48],
    look: [1, 6.5, -6],
    fov: 34,
    camT: [18, 5, 54],
    lookT: [-2, 10, -10],
    fovT: 56,
    dolly: [3, 0, -4],
    exposure: 0.85,
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.warm,
    fLevel: 1,
    fHeight: 0.8,
    fPat: pat({ ruhe: 0.6, welle: 0.4 }),
    fMain: 0.12,
    fSwing: 0.3,
    rLevel: 0.5,
    rBeam: 0.2,
    rSky: 0.4,
    rWall: 0.3,
    cLevel: 0.6,
    cWash: 0.4,
    cWin: 0.5,
  },

  // Akt 1: Wassereffekte
  wasser: {
    cam: [-17, 1.7, 31],
    look: [1.5, 6.2, -1],
    fov: 40,
    shift: [0.2, 0],
    camT: [-13, 1.8, 34],
    lookT: [0, 9.5, -1],
    fovT: 62,
    shiftT: [0, 0.2],
    dolly: [4, 0, -3],
    colA: PALETTE.cyan,
    colB: PALETTE.blue,
    colC: PALETTE.white,
    fLevel: 1,
    fPat: pat({ welle: 0.7, krone: 0.3 }),
    fMain: 0.3,
    fSwing: 0.6,
    rLevel: 0.25,
    rSky: 0.25,
    cLevel: 0.3,
    cWash: 0.2,
  },
  'wasser.duesen': {
    base: 'wasser',
    cam: [-24, 1.15, 10],
    look: [3, 4.4, -0.5],
    fov: 44,
    shift: [0.18, 0.05],
    camT: [-19, 1.2, 13],
    lookT: [2, 6, 0],
    fovT: 66,
    shiftT: [0, 0.22],
    dolly: [3, 0, 1.5],
    colA: PALETTE.blue,
    colB: PALETTE.cyan,
    colC: PALETTE.white,
    fPat: pat({ lauf: 1 }),
    fMain: 0,
    fSwing: 0,
  },
  'wasser.swing': {
    base: 'wasser',
    cam: [5, 1.5, 24],
    look: [-4, 5.6, -2.5],
    fov: 42,
    shift: [0.2, 0.02],
    camT: [4, 1.6, 27],
    lookT: [0, 7.5, -2.5],
    fovT: 64,
    shiftT: [0, 0.22],
    dolly: [-5, 0, 0],
    colA: PALETTE.cyan,
    colB: PALETTE.ice,
    colC: PALETTE.blue,
    fPat: pat({ ruhe: 1 }),
    fHeight: 0.6,
    fMain: 0,
    fSwing: 1,
    fSpin: 1,
  },
  'wasser.kanonen': {
    base: 'wasser',
    cam: [14, 1.5, 40],
    look: [-4, 27, -4],
    fov: 54,
    shift: [0.22, 0],
    camT: [8, 1.6, 44],
    lookT: [0, 31, -4],
    fovT: 74,
    shiftT: [0, 0.1],
    dolly: [0, 0, -4],
    colA: PALETTE.white,
    colB: PALETTE.cyan,
    colC: PALETTE.blue,
    fPat: pat({ ruhe: 0.6, puls: 0.4 }),
    fHeight: 0.7,
    fMain: 0,
    fSwing: 0.2,
    fCannon: 1,
  },
  'wasser.wand': {
    base: 'wasser',
    cam: [-6, 2.6, 40],
    look: [3.5, 7.2, -7],
    fov: 35,
    shift: [0.2, 0],
    camT: [0, 2.8, 46],
    lookT: [0, 9.5, -7],
    fovT: 60,
    shiftT: [0, 0.2],
    dolly: [3, 0, -3],
    colA: PALETTE.gold,
    colB: PALETTE.amber,
    colC: PALETTE.white,
    fPat: pat({ ruhe: 1 }),
    fHeight: 0.45,
    fMain: 0,
    fSwing: 0,
    fScreen: 1,
  },
  'wasser.haupt': {
    base: 'wasser',
    cam: [-10, 1.4, 34],
    look: [3, 19, -1],
    fov: 56,
    shift: [0.18, 0],
    camT: [-6, 1.5, 38],
    lookT: [0, 22, -1],
    fovT: 76,
    shiftT: [0, 0.08],
    dolly: [0, 0, -5],
    colA: PALETTE.cyan,
    colB: PALETTE.white,
    colC: PALETTE.blue,
    fPat: pat({ tal: 0.7, welle: 0.3 }),
    fHeight: 0.8,
    fMain: 1,
    fSwing: 0.4,
  },

  // Akt 2: Veranstaltungstechnik
  technik: {
    cam: [-19, 2.6, -21],
    look: [-36.5, 6.4, -54],
    fov: 44,
    shift: [0.22, 0],
    camT: [-21, 2.4, -18],
    lookT: [-36, 8.5, -54],
    fovT: 66,
    shiftT: [0, 0.2],
    dolly: [-2, 0, -4],
    colA: PALETTE.magenta,
    colB: PALETTE.crimson,
    colC: PALETTE.white,
    haze: 0.8,
    fLevel: 0.5,
    fHeight: 0.5,
    fPat: pat({ ruhe: 1 }),
    rLevel: 1,
    rBeam: 1,
    rSky: 0.5,
    rPat: beam({ faecher: 0.75, schwenk: 0.25 }),
    rWall: 1,
    cLevel: 0.2,
  },
  'technik.ton': {
    base: 'technik',
    cam: [-24, 3.2, -30],
    look: [-38, 7.2, -54],
    fov: 40,
    dolly: [-1.5, 0, -3],
    colA: PALETTE.amber,
    colB: PALETTE.gold,
    colC: PALETTE.white,
    rBeam: 0.45,
    rPat: beam({ faecher: 1 }),
    rSound: 1,
    rWall: 0.6,
  },
  'technik.licht': {
    base: 'technik',
    cam: [-30, 2, -36],
    look: [-37.5, 9.5, -57],
    fov: 58,
    shift: [0.16, 0],
    dolly: [-1, 0, -3],
    colA: PALETTE.magenta,
    colB: PALETTE.white,
    colC: PALETTE.crimson,
    haze: 1,
    rBeam: 1.25,
    rSky: 0.8,
    rPat: beam({ kreuz: 0.5, schwenk: 0.5 }),
    rWall: 0.45,
  },
  'technik.video': {
    base: 'technik',
    cam: [-27.5, 3.4, -33],
    look: [-37, 5.6, -56],
    fov: 36,
    dolly: [-1.5, 0, -3.5],
    colA: PALETTE.blue,
    colB: PALETTE.cyan,
    colC: PALETTE.white,
    rBeam: 0.6,
    rPat: beam({ faecher: 0.5, punkt: 0.5 }),
    rWall: 1.4,
  },

  // Akt 3: Erlebnistechnik (Projektion auf die Fassade)
  erlebnis: {
    cam: [22, 2.8, -9],
    look: [37, 19, -62],
    fov: 46,
    shift: [0.22, 0],
    camT: [25, 2.6, -4],
    lookT: [37.5, 21, -62],
    fovT: 62,
    shiftT: [0, 0.16],
    dolly: [1.5, 0, -6],
    colA: PALETTE.blue,
    colB: PALETTE.gold,
    colC: PALETTE.cyan,
    haze: 0.7,
    fLevel: 0.45,
    fHeight: 0.45,
    fPat: pat({ ruhe: 1 }),
    rLevel: 0.25,
    rSky: 0.2,
    cLevel: 1,
    cMap: 1,
    cWin: 0.2,
    cLaser: 1,
  },
  // Akt 4: Festinstallationen (dauerhaftes, ruhiges Licht)
  fest: {
    cam: [53, 2.1, -9],
    look: [37.5, 18.5, -60],
    fov: 47,
    shift: [0.22, 0],
    camT: [48, 2.2, -2],
    lookT: [38, 21, -62],
    fovT: 62,
    shiftT: [0, 0.16],
    dolly: [-2, 0.6, -3],
    exposure: 1.05,
    colA: PALETTE.warm,
    colB: PALETTE.gold,
    colC: PALETTE.white,
    stars: 1.4,
    glow: 0.25,
    haze: 0.35,
    fLevel: 0.35,
    fHeight: 0.35,
    fPat: pat({ ruhe: 1 }),
    cLevel: 1,
    cWash: 1,
    cWin: 1,
  },

  finale: {
    cam: [0, 3, 72],
    look: [0, 14, -8],
    fov: 40,
    camT: [24, 3, 64],
    lookT: [-2, 20, -12],
    fovT: 62,
    dolly: [0, 1, -8],
    exposure: 1.05,
    bloom: 1.15,
    glow: 0.6,
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.amber,
    fLevel: 1,
    fHeight: 1.1,
    fPat: pat({ finale: 0.7, krone: 0.3 }),
    fMain: 1,
    fSwing: 1,
    fCannon: 1,
    fTempo: 1.15,
    rLevel: 1,
    rBeam: 0.8,
    rSky: 1,
    rPat: beam({ schwenk: 0.5, kreuz: 0.5 }),
    rWall: 1,
    cLevel: 1,
    cMap: 0.8,
    cWin: 0.6,
    cLaser: 1,
  },

  /* ---------------- Fusszeile aller Seiten ---------------- */
  outro: {
    cam: [6, 1.5, 58],
    look: [-2, 9, -10],
    fov: 36,
    camT: [22, 2, 58],
    lookT: [-2, 13, -12],
    fovT: 58,
    dolly: [-4, 0, -3],
    exposure: 0.95,
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.warm,
    fLevel: 1,
    fHeight: 0.85,
    fPat: pat({ welle: 0.6, krone: 0.4 }),
    fMain: 0.3,
    fSwing: 0.6,
    fCannon: 0.15,
    rLevel: 0.7,
    rBeam: 0.35,
    rSky: 0.8,
    rWall: 0.5,
    cLevel: 0.7,
    cWash: 0.6,
    cWin: 0.6,
  },

  /* ---------------- Köpfe der Unterseiten ---------------- */
  'page.angebot': {
    cam: [-30, 9, 58],
    look: [4, 6, -30],
    fov: 40,
    camT: [28, 6, 62],
    lookT: [-4, 12, -20],
    fovT: 60,
    dolly: [5, -1.5, -4],
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.cyan,
    glow: 0.5,
    fLevel: 1,
    fPat: pat({ krone: 0.6, welle: 0.4 }),
    fMain: 0.35,
    fSwing: 0.7,
    rLevel: 0.9,
    rBeam: 0.6,
    rSky: 0.9,
    rWall: 0.8,
    cLevel: 0.9,
    cWash: 0.4,
    cMap: 0.5,
    cWin: 0.5,
  },
  'page.wasser': {
    base: 'wasser',
    cam: [-15, 1.5, 27],
    look: [3, 8, -1],
    fov: 44,
    shift: [0.16, 0],
    dolly: [5, 0, -2],
    fPat: pat({ welle: 0.5, lauf: 0.5 }),
    fMain: 0.55,
    fSwing: 0.9,
    fCannon: 0.3,
  },
  'page.technik': { base: 'technik', dolly: [-2, 0.4, -3] },
  'page.erlebnis': { base: 'erlebnis', dolly: [1, 0.3, -4] },
  'page.fest': { base: 'fest', dolly: [-2, 0.5, -3] },
  'page.about': {
    cam: [34, 12, 44],
    look: [-6, 5, -26],
    fov: 38,
    camT: [34, 9, 52],
    lookT: [-4, 10, -22],
    fovT: 60,
    dolly: [-5, -1.5, 0],
    colA: PALETTE.warm,
    colB: PALETTE.gold,
    colC: PALETTE.white,
    exposure: 0.95,
    fLevel: 1,
    fHeight: 0.8,
    fPat: pat({ ruhe: 0.4, krone: 0.6 }),
    fMain: 0.2,
    fSwing: 0.4,
    rLevel: 0.6,
    rBeam: 0.3,
    rSky: 0.6,
    rWall: 0.5,
    cLevel: 0.8,
    cWash: 0.8,
    cWin: 0.8,
  },
  'page.team': {
    cam: [-26, 3, -14],
    look: [-34, 7.5, -54],
    fov: 50,
    shift: [0.1, 0],
    camT: [-24, 2.6, -12],
    lookT: [-35, 9, -54],
    fovT: 70,
    dolly: [3, 0, -3],
    colA: PALETTE.gold,
    colB: PALETTE.warm,
    colC: PALETTE.white,
    haze: 0.8,
    fLevel: 0.4,
    fHeight: 0.5,
    rLevel: 1,
    rBeam: 0.7,
    rSky: 0.3,
    rPat: beam({ faecher: 0.7, punkt: 0.3 }),
    rWall: 0.8,
    cLevel: 0.3,
    cWash: 0.3,
  },
  'page.blog': {
    cam: [16, 1.3, 20],
    look: [-10, 6, -8],
    fov: 46,
    camT: [14, 1.4, 26],
    lookT: [-4, 9, -6],
    fovT: 66,
    dolly: [-5, 0, 2],
    colA: PALETTE.violet,
    colB: PALETTE.blue,
    colC: PALETTE.white,
    fLevel: 1,
    fPat: pat({ lauf: 0.5, wechsel: 0.5 }),
    fMain: 0.2,
    fSwing: 0.8,
    rLevel: 0.5,
    rSky: 0.6,
    rBeam: 0.3,
    cLevel: 0.4,
    cWash: 0.3,
  },
  'page.kontakt': {
    cam: [-8, 1.3, 42],
    look: [6, 5, -20],
    fov: 38,
    camT: [10, 1.5, 50],
    lookT: [0, 9, -16],
    fovT: 58,
    dolly: [4, 0, -2],
    exposure: 0.9,
    colA: PALETTE.gold,
    colB: PALETTE.warm,
    colC: PALETTE.white,
    stars: 1.3,
    fLevel: 1,
    fHeight: 0.6,
    fPat: pat({ ruhe: 0.7, welle: 0.3 }),
    fSwing: 0.2,
    rLevel: 0.4,
    rSky: 0.5,
    rBeam: 0.2,
    rWall: 0.4,
    cLevel: 0.9,
    cWash: 0.9,
    cWin: 1,
  },
  'page.jobs': {
    base: 'page.team',
    colA: PALETTE.gold,
    colB: PALETTE.white,
    colC: PALETTE.warm,
    rPat: beam({ schwenk: 0.6, faecher: 0.4 }),
  },
  'page.legal': {
    cam: [0, 14, 80],
    look: [0, 4, -20],
    fov: 34,
    fovT: 54,
    exposure: 0.8,
    colA: PALETTE.white,
    colB: PALETTE.ice,
    colC: PALETTE.gold,
    stars: 1.4,
    fLevel: 0.8,
    fHeight: 0.5,
    fPat: pat({ ruhe: 1 }),
    rLevel: 0.2,
    cLevel: 0.5,
    cWash: 0.5,
    cWin: 0.6,
  },
  'page.404': {
    cam: [0, 1.4, 44],
    look: [0, 7, 0],
    fov: 40,
    fovT: 62,
    exposure: 0.8,
    colA: PALETTE.red,
    colB: PALETTE.crimson,
    colC: PALETTE.white,
    fLevel: 1,
    fPat: pat({ wechsel: 1 }),
    fHeight: 0.6,
    rLevel: 0.2,
    cLevel: 0.2,
  },
};

const COLOR_KEYS = ['colA', 'colB', 'colC'];
const cache = new Map();
const tmpColor = new THREE.Color();

function toLinear(hex) {
  tmpColor.set(hex);
  return [tmpColor.r, tmpColor.g, tmpColor.b];
}

/** Cue auflösen: Vererbung (base), Farben in Zahlen, Hochformat ergänzen. */
export function resolveCue(name) {
  if (cache.has(name)) return cache.get(name);
  let def = C[name];
  if (!def) {
    const root = typeof name === 'string' && name.includes('.') ? name.split('.')[0] : null;
    def = (root && C[root]) || C.outro;
  }
  const chain = [];
  let cur = def;
  let guard = 0;
  while (cur && guard++ < 8) {
    chain.unshift(cur);
    cur = cur.base ? C[cur.base] : null;
  }
  const out = { ...BASE };
  for (const part of chain) Object.assign(out, part);
  delete out.base;
  for (const k of COLOR_KEYS) out[k] = toLinear(out[k]);
  // Hochformat: Wenn nichts angegeben ist, gleiche Kamera mit weiterem Blickwinkel.
  const lastWith = (key) => {
    for (let i = chain.length - 1; i >= 0; i--) if (chain[i][key] != null) return i;
    return -1;
  };
  // Ein Hochformat-Wert gilt nur, wenn er nicht älter ist als der Querformat-Wert.
  const pair = (tall, wide, derive) => {
    const it = lastWith(tall);
    const iw = lastWith(wide);
    out[tall] = it >= 0 && it >= iw ? chain[it][tall] : derive(out[wide]);
  };
  pair('camT', 'cam', (v) => v.slice());
  pair('lookT', 'look', (v) => [v[0], v[1] + 1.5, v[2]]);
  pair('fovT', 'fov', (v) => Math.min(72, v * 1.5));
  pair('shiftT', 'shift', () => [0, 0.14]);
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = out[k].slice();
  cache.set(name, out);
  return out;
}

export function cloneState(s) {
  const o = {};
  for (const k in s) o[k] = Array.isArray(s[k]) ? s[k].slice() : s[k];
  return o;
}

/** out = a + (b - a) * t für alle Werte. */
export function lerpState(out, a, b, t) {
  for (const k in a) {
    const va = a[k];
    const vb = b[k];
    if (Array.isArray(va)) {
      const o = out[k] || (out[k] = new Array(va.length));
      for (let i = 0; i < va.length; i++) o[i] = va[i] + (vb[i] - va[i]) * t;
    } else {
      out[k] = va + (vb - va) * t;
    }
  }
  return out;
}

// Wie schnell ein Wert seinem Ziel folgt (pro Sekunde). Kamera eher träge, Licht flink.
const RATE = {
  cam: 2.3,
  look: 2.6,
  fov: 2.4,
  shift: 2.4,
  camT: 2.3,
  lookT: 2.6,
  fovT: 2.4,
  shiftT: 2.4,
  dolly: 2,
  fPat: 2.2,
  rPat: 2.2,
  colA: 2.6,
  colB: 2.6,
  colC: 2.6,
  fLevel: 1.6,
  fMain: 1.2,
  fScreen: 1.4,
};
const DEFAULT_RATE = 2.2;

/** current nähert sich target an (unabhängig von der Bildrate). */
export function dampState(current, target, dt, instant = false) {
  for (const k in target) {
    const vt = target[k];
    const rate = RATE[k] || DEFAULT_RATE;
    const f = instant ? 1 : 1 - Math.exp(-dt * rate);
    if (Array.isArray(vt)) {
      const c = current[k] || (current[k] = vt.slice());
      for (let i = 0; i < vt.length; i++) c[i] += (vt[i] - c[i]) * f;
    } else {
      current[k] = (current[k] ?? vt) + (vt - (current[k] ?? vt)) * f;
    }
  }
  return current;
}

export const cueNames = Object.keys(C);
