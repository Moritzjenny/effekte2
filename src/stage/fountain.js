// Wassershow «Dancing Fountains» als Teilchen auf der Grafikkarte.
// Aufbau wie die echte Show: über 50 einzeln steuerbare Düsen, schwenkbare 360°-Düsen,
// eine Hauptdüse bis 40 m, sechs Hochdruck-Kanonen bis 60 m und eine Wasserwand
// (15 x 30 m) als Projektionsfläche.
//
// Jedes Teilchen kennt nur seine Düse und einen Zufallswert. Seine Flugbahn wird im
// Shader aus der Startzeit berechnet (Wurfparabel). So tanzt die ganze Show ohne
// Rechenarbeit im Browser und reagiert trotzdem sofort auf Scrollen und Zeiger.
import * as THREE from 'three';
import { COMMON, STAR_SDF } from './glsl.js';
import { WORLD } from './cues.js';

export const BPM = 104;

const JETS = /* glsl */ `
uniform float uTime;
uniform float uBeat;
uniform float uLevel;
uniform float uHeight;
uniform float uMain;
uniform float uSwing;
uniform float uSpin;
uniform float uCannon;
uniform float uScreen;
uniform float uFollow;
uniform float uPat[8];
uniform vec4 uBurst[6];
uniform float uBurstPow[6];
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec4 uPointer;

const float G = 9.81;
const float BPS = ${(BPM / 60).toFixed(5)};

${COMMON}
${STAR_SDF}

// Höhe einer Düse der Hauptreihe (Meter) zum Startzeitpunkt t.
float rowHeight(float u, float idx, float t, float beat) {
  float h = 0.0;
  // 0 ruhig
  h += uPat[0] * (1.5 + 0.45 * sin(t * 0.9 + u * 3.1) + 0.25 * sin(t * 1.7 - u * 5.3));
  // 1 Welle
  h += uPat[1] * (5.6 + 3.8 * sin(u * 4.4 - t * 1.75) + 0.8 * sin(u * 11.0 + t * 2.3));
  // 2 Lauflicht: zwei Impulse laufen gegeneinander
  float x1 = fract(u * 0.5 + 0.5 - t * 0.21);
  float x2 = fract(u * 0.5 + 0.5 + t * 0.21 + 0.5);
  float pulse = exp(-pow((x1 - 0.5) * 7.5, 2.0)) + exp(-pow((x2 - 0.5) * 7.5, 2.0));
  h += uPat[2] * (1.0 + 9.5 * min(pulse, 1.0));
  // 3 Wechsel: gerade und ungerade Düsen im Takt
  float odd = mod(idx, 2.0);
  float ph = fract(beat * 0.5);
  float sw = smoothstep(0.0, 0.1, ph) - smoothstep(0.5, 0.6, ph);
  h += uPat[3] * mix(1.2, 8.5, mix(sw, 1.0 - sw, odd));
  // 4 Krone
  h += uPat[4] * ((2.6 + 8.2 * (1.0 - u * u)) * (0.82 + 0.18 * sin(t * 1.3)));
  // 5 Tal
  h += uPat[5] * ((2.0 + 8.5 * abs(u)) * (0.85 + 0.15 * sin(t * 1.1 + 1.0)));
  // 6 Finale
  h += uPat[6] * (8.5 + 3.0 * sin(t * 3.1 + u * 9.0) * sin(t * 0.7) + 1.5 * sin(idx * 2.4 + t * 5.0));
  // 7 Puls auf den Schlag
  h += uPat[7] * (1.5 + 8.0 * exp(-fract(beat) * 3.0));
  return max(h, 0.0) * uHeight;
}

// Farbe der Unterwasser-Scheinwerfer einer Düse.
vec3 ledColor(float u, float idx, float t) {
  float m = 0.5 + 0.5 * sin(u * 2.3 + t * 0.33);
  vec3 c = mix(uColA, uColB, smoothstep(0.25, 0.75, m));
  float accent = smoothstep(0.72, 1.0, sin(idx * 1.7 + t * 0.6));
  return mix(c, uColC, accent * 0.8);
}

// Bild auf der Wasserwand: der Stern aus dem Logo mit Lichtringen.
vec3 screenImage(vec2 q, float t) {
  vec2 p = (q - vec2(0.0, 0.47)) / 0.34;
  p = rot2(0.12 * sin(t * 0.5)) * p;
  float d = sdStar(p);
  float fill = smoothstep(0.03, -0.03, d);
  float edge = exp(-abs(d) * 16.0);
  float rings = 0.5 + 0.5 * sin(d * 20.0 - t * 3.2);
  float ringMask = smoothstep(0.0, 0.25, d) * exp(-max(d, 0.0) * 1.3);
  vec3 col = uColA * fill * 3.2;
  col += vec3(1.0, 0.95, 0.8) * edge * 1.6;
  col += mix(uColB, uColC, 0.5 + 0.5 * sin(d * 3.0 - t)) * rings * ringMask * 0.9;
  return col;
}

struct Drop {
  vec3 pos;
  vec3 vel;
  vec3 color;
  float bright;
  float width;
  float alive;
};

// Flugbahn eines Teilchens. spread vergrössert die Streuung (für den Sprühnebel).
Drop computeDrop(vec4 a, vec4 b, vec4 c, float spread) {
  Drop d;
  vec3 origin = a.xyz;
  float type = a.w;
  float u = b.x;
  float idx = b.y;
  float seed = b.z;
  float rnd = b.w;
  vec3 jit = c.xyz;
  vec3 acc = vec3(0.0, -G, 0.0);
  vec3 v0 = vec3(0.0);
  float tau = 0.0;
  float t0 = uTime;
  float level = uLevel;
  d.alive = 1.0;
  d.width = 0.055;
  d.bright = 1.0;
  d.color = vec3(1.0);

  // Düsen in der Nähe neigen sich zum Zeiger.
  float dx = uPointer.x - origin.x;
  float lean = clamp(dx / 9.0, -1.0, 1.0) * exp(-abs(dx) / 12.0) * 0.3 * uPointer.w * uFollow;

  if (type < 0.5) {
    // Hauptreihe
    float T = 3.4;
    tau = fract(uTime / T + seed) * T;
    t0 = uTime - tau;
    float h = rowHeight(u, idx, t0, uBeat - tau * BPS);
    float sp = sqrt(2.0 * G * max(h, 0.02));
    vec3 dir = normalize(vec3(lean + 0.03 * sin(t0 * 0.7 + idx), 1.0, 0.0));
    v0 = dir * sp + jit * (0.011 * sp + 0.05) * spread;
    d.color = ledColor(u, idx, t0);
    d.bright = smoothstep(0.0, 0.5, h);
  } else if (type < 1.5) {
    // Schwenkbare 360°-Düsen: paarweise gegeneinander oder kreisend
    float T = 3.4;
    tau = fract(uTime / T + seed) * T;
    t0 = uTime - tau;
    float pair = floor(idx * 0.5);
    float side = mod(idx, 2.0) * 2.0 - 1.0;
    float h = (6.2 + 1.6 * sin(t0 * 0.9 + pair)) * uSwing * mix(1.0, 0.82, uSpin);
    float sp = sqrt(2.0 * G * max(h, 0.02));
    float th = side * (0.12 + 0.56 * (0.5 + 0.5 * sin(t0 * 1.55 + pair * 0.8)));
    float psi = 0.14 * sin(t0 * 0.8 + idx * 1.3);
    vec3 swing = vec3(sin(th), cos(th) * cos(psi), cos(th) * sin(psi));
    float al = 0.5;
    float phi = t0 * 2.6 * side + pair * 1.05;
    vec3 spin = vec3(sin(al) * cos(phi), cos(al), sin(al) * sin(phi));
    vec3 dir = normalize(mix(swing, spin, uSpin) + vec3(lean, 0.0, 0.0));
    v0 = dir * sp + jit * (0.01 * sp + 0.04) * spread;
    d.color = mix(ledColor(u, idx + 3.0, t0), uColC, 0.35);
    d.bright = smoothstep(0.02, 0.4, uSwing);
    d.width = 0.05;
  } else if (type < 2.5) {
    // Hauptdüse: bis 40 Meter
    float T = 6.2;
    tau = fract(uTime / T + seed) * T;
    t0 = uTime - tau;
    float h = 40.0 * uMain * (0.9 + 0.1 * sin(t0 * 0.7));
    float sp = sqrt(2.0 * G * max(h, 0.02));
    v0 = vec3(lean * 0.4, 1.0, 0.0) * sp + jit * (0.02 * sp + 0.08) * spread;
    acc.x += 0.5;
    d.color = mix(uColB, vec3(1.0), 0.55);
    d.bright = smoothstep(0.01, 0.25, uMain) * 1.25;
    d.width = 0.11;
  } else if (type < 3.5) {
    // Hochdruck-Kanonen: kurze Schüsse bis 60 Meter, nacheinander von links nach rechts
    float P = 7.5;
    float phs = idx * 0.22;
    float k = floor((uTime - phs) / P);
    float tStart = k * P + phs + seed * 0.26;
    tau = uTime - tStart;
    if (tau < 0.0) { tau += P; k -= 1.0; }
    t0 = uTime - tau;
    float fire = smoothstep(-0.02, 0.02, uCannon - hash11(k * 7.31 + idx * 3.17 + 0.5));
    float sp = sqrt(2.0 * G * 60.0) * (0.9 + 0.1 * rnd);
    v0 = vec3(0.0, 1.0, 0.0) * sp + jit * (0.016 * sp) * spread;
    d.color = mix(uColA, vec3(1.0), 0.7);
    d.bright = fire * (0.5 + 1.7 * exp(-tau * 0.55));
    d.width = 0.13;
    level *= step(0.001, uCannon);
  } else if (type < 4.5) {
    // Wasserwand: feiner Fächer, 30 Meter breit und 15 Meter hoch
    float T = 2.4;
    tau = fract(uTime / T + seed) * T;
    t0 = uTime - tau;
    float phi = u * 1.5;
    vec3 dir = vec3(sin(phi), cos(phi), 0.0);
    float R = 15.2 * (0.88 + 0.12 * rnd) * uScreen;
    float r = R * (1.0 - exp(-tau * 2.1));
    d.pos = origin + dir * r + vec3(0.0, -0.9 * tau * tau, 0.0) + jit * vec3(0.12, 0.12, 0.25) * (0.4 + tau);
    d.vel = dir * R * 2.1 * exp(-tau * 2.1) + vec3(0.0, -1.8 * tau, 0.0);
    vec2 q = vec2(d.pos.x - origin.x, d.pos.y) / 15.0;
    vec3 img = screenImage(q, uTime);
    float fadeLife = smoothstep(0.0, 0.08, tau) * (1.0 - smoothstep(T * 0.55, T, tau));
    d.color = img + vec3(0.07, 0.1, 0.14);
    d.bright = fadeLife * smoothstep(0.02, 0.5, uScreen) * 0.55;
    d.width = 0.07;
    d.alive = step(0.0, d.pos.y) * step(0.004, uScreen) * step(0.001, uLevel);
    d.bright *= uLevel;
    return d;
  } else {
    // Wasserkanone auf Klick
    int slot = int(idx + 0.5);
    vec4 bu = uBurst[slot];
    tau = uTime - bu.w - seed * 0.2;
    origin = bu.xyz;
    float h = uBurstPow[slot];
    float sp = sqrt(2.0 * G * h) * (0.86 + 0.14 * rnd);
    float ring = step(0.55, rnd);
    float an = seed * TAU * 7.0;
    vec3 dir = normalize(vec3(cos(an) * 0.26 * ring, 1.0, sin(an) * 0.26 * ring));
    v0 = dir * sp + jit * (0.02 * sp) * spread;
    d.color = mix(ledColor(origin.x / 14.0, float(slot), uTime), vec3(1.0), 0.45);
    d.bright = step(0.0, tau) * (0.6 + 1.5 * exp(-tau * 0.8)) * step(tau, 7.0);
    d.width = 0.075;
    level = 1.0;
  }

  d.pos = origin + v0 * tau + 0.5 * acc * tau * tau;
  d.vel = v0 + acc * tau;
  // Licht von unten: Je höher, desto dunkler. Fallendes Wasser streut weniger Licht.
  float reach = type > 1.5 && type < 3.5 ? 22.0 : 7.5;
  float lit = 1.0 / (1.0 + pow(max(d.pos.y, 0.0) / reach, 2.0));
  float falling = smoothstep(0.5, -2.0, d.vel.y);
  d.bright *= lit * mix(1.0, 0.42, falling) * smoothstep(0.0, 0.05, tau) * level;
  d.color = mix(d.color, vec3(1.0), 0.22 * lit);
  d.alive *= step(0.0, d.pos.y) * step(0.0005, level);
  return d;
}
`;

const STREAK_VERT = /* glsl */ `
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aC;
uniform vec2 uViewport;
uniform float uGain;
varying vec3 vColor;
varying vec2 vQ;
${JETS}
void main() {
  Drop d = computeDrop(aA, aB, aC, 1.0);
  float speed = length(d.vel);
  float dtS = clamp(0.5 / max(speed, 1.0), 0.018, 0.06);
  vec3 tail = d.pos - d.vel * dtS;
  mat4 vp = projectionMatrix * viewMatrix;
  vec4 c0 = vp * vec4(d.pos, 1.0);
  vec4 c1 = vp * vec4(tail, 1.0);
  vec2 s0 = c0.xy / max(c0.w, 1e-4);
  vec2 s1 = c1.xy / max(c1.w, 1e-4);
  vec2 dirS = (s1 - s0) * uViewport;
  float len = length(dirS);
  dirS = len > 1e-3 ? dirS / len : vec2(0.0, 1.0);
  vec2 perp = vec2(-dirS.y, dirS.x);
  float pxPerM = uViewport.y * projectionMatrix[1][1] * 0.5 / max(c0.w, 1e-4);
  float wWorld = d.width * (0.75 + 0.5 * aC.w);
  float wpx = max(wWorld * pxPerM, 1.25);
  float thin = clamp(wWorld * pxPerM / 1.25, 0.0, 1.0);
  vec4 clip = mix(c0, c1, position.y);
  vec2 off = perp * position.x * wpx + dirS * (position.y * 2.0 - 1.0) * wpx;
  clip.xy += off / uViewport * 2.0 * clip.w;
  float ok = d.alive * step(0.0005, d.bright) * step(0.0, c0.w);
  gl_Position = ok > 0.5 ? clip : vec4(2.0, 2.0, 2.0, 1.0);
  vColor = d.color * d.bright * uGain * mix(0.35, 1.0, thin) * (0.7 + 0.6 * aC.w);
  vQ = position.xy;
}
`;

const STREAK_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying vec2 vQ;
void main() {
  float across = exp(-vQ.x * vQ.x * 3.2);
  float along = smoothstep(0.0, 0.25, vQ.y) * smoothstep(1.0, 0.6, vQ.y);
  gl_FragColor = vec4(vColor * across * (0.35 + 0.65 * along), 1.0);
}
`;

const MIST_VERT = /* glsl */ `
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aC;
uniform vec2 uViewport;
uniform float uGain;
varying vec3 vColor;
${JETS}
void main() {
  Drop d = computeDrop(aA, aB, aC, 7.0);
  // Nebel treibt mit dem Wind weiter und hängt kurz in der Luft.
  float drift = 0.5 + aC.w;
  vec3 p = d.pos + vec3(0.9, 0.15, 0.25) * drift * (0.3 + 0.12 * d.pos.y);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float pxPerM = uViewport.y * projectionMatrix[1][1] * 0.5 / max(-mv.z, 1e-3);
  float size = (0.7 + 1.9 * aC.w) * (aA.w > 1.5 && aA.w < 3.5 ? 2.2 : 1.0);
  float px = clamp(size * pxPerM, 2.0, 220.0);
  gl_PointSize = px;
  float ok = d.alive * step(0.0005, d.bright) * step(0.05, -mv.z);
  if (ok < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  // Nebel entsteht oben und im Fallen, nicht direkt an der Düse.
  float form = smoothstep(1.0, 4.5, d.pos.y) + smoothstep(0.0, -3.0, d.vel.y) * 0.6;
  vColor = d.color * d.bright * uGain * min(form, 1.2);
}
`;

const MIST_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  float a = exp(-r2 * 3.4) * smoothstep(1.0, 0.7, r2);
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Düsenplan der Show. */
function layout() {
  const jets = [];
  // 33 einzeln steuerbare Düsen in einer Reihe, 28 Meter breit
  const rowN = 33;
  for (let i = 0; i < rowN; i++) {
    const u = (i / (rowN - 1)) * 2 - 1;
    jets.push({ type: 0, x: u * 14, z: 0, u, idx: i });
  }
  // 12 schwenkbare 360°-Düsen in sechs Paaren
  for (let i = 0; i < 12; i++) {
    const pair = Math.floor(i / 2);
    const side = (i % 2) * 2 - 1;
    const cx = (pair - 2.5) * 5.2;
    jets.push({ type: 1, x: cx + side * 1.5, z: -2.6, u: cx / 14, idx: i });
  }
  // Hauptdüse
  jets.push({ type: 2, x: 0, z: -1.3, u: 0, idx: 0 });
  // 6 Hochdruck-Kanonen
  for (let i = 0; i < 6; i++) {
    const u = (i / 5) * 2 - 1;
    jets.push({ type: 3, x: u * 16.5, z: -4.4, u, idx: i });
  }
  return jets;
}

export class Fountain {
  constructor(ctx) {
    this.ctx = ctx;
    const q = ctx.tier.particles;
    const jets = layout();
    this.nozzles = jets.length;
    const rand = rng(20261218);

    // Teilchen je Düsenart: [Strahl, Nebel]
    const counts = {
      0: [Math.round(250 * q), Math.round(14 * ctx.tier.mist)],
      1: [Math.round(330 * q), Math.round(16 * ctx.tier.mist)],
      2: [Math.round(7000 * q), Math.round(520 * ctx.tier.mist)],
      3: [Math.round(1300 * q), Math.round(90 * ctx.tier.mist)],
    };
    const screenN = Math.round(24000 * q);
    const burstN = Math.round(620 * q);

    const A = [];
    const B = [];
    const Cc = [];
    const mA = [];
    const mB = [];
    const mC = [];
    const push = (arrA, arrB, arrC, o, type, u, idx) => {
      // Zufallsrichtung in einer Kugel, damit der Strahl leicht auffächert
      let jx;
      let jy;
      let jz;
      do {
        jx = rand() * 2 - 1;
        jy = rand() * 2 - 1;
        jz = rand() * 2 - 1;
      } while (jx * jx + jy * jy + jz * jz > 1);
      arrA.push(o[0], o[1], o[2], type);
      arrB.push(u, idx, rand(), rand());
      arrC.push(jx, jy, jz, rand());
    };
    for (const j of jets) {
      const [n, m] = counts[j.type];
      for (let i = 0; i < n; i++) push(A, B, Cc, [j.x, 0.05, j.z], j.type, j.u, j.idx);
      for (let i = 0; i < m; i++) push(mA, mB, mC, [j.x, 0.05, j.z], j.type, j.u, j.idx);
    }
    for (let i = 0; i < screenN; i++) {
      const u = rand() * 2 - 1;
      push(A, B, Cc, [(rand() - 0.5) * 1.2, 0.1, WORLD.screenZ], 4, u, 0);
    }
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i < burstN; i++) push(A, B, Cc, [0, 0.05, 0], 5, 0, s);
      for (let i = 0; i < Math.round(40 * ctx.tier.mist); i++) push(mA, mB, mC, [0, 0.05, 0], 5, 0, s);
    }

    this.uniforms = {
      uTime: ctx.uniforms.uTime,
      uBeat: ctx.uniforms.uBeat,
      uColA: ctx.uniforms.uColA,
      uColB: ctx.uniforms.uColB,
      uColC: ctx.uniforms.uColC,
      uPointer: ctx.uniforms.uPointer,
      uViewport: ctx.uniforms.uViewport,
      uLevel: { value: 0 },
      uHeight: { value: 1 },
      uMain: { value: 0 },
      uSwing: { value: 0 },
      uSpin: { value: 0 },
      uCannon: { value: 0 },
      uScreen: { value: 0 },
      uFollow: { value: 1 },
      uPat: { value: [1, 0, 0, 0, 0, 0, 0, 0] },
      uBurst: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -100)) },
      uBurstPow: { value: [14, 14, 14, 14, 14, 14] },
      uGain: { value: 1 },
    };
    this.mistUniforms = { ...this.uniforms, uGain: { value: 1 } };

    // Strahlen: gestreckte kleine Flächen, in Flugrichtung ausgerichtet
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 2, 1, 3]);
    geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
    geo.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
    geo.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(Cc), 4));
    geo.instanceCount = A.length / 4;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, 0), 400);
    this.count = geo.instanceCount;

    const additive = {
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      side: THREE.DoubleSide,
    };
    this.material = new THREE.ShaderMaterial({
      vertexShader: STREAK_VERT,
      fragmentShader: STREAK_FRAG,
      uniforms: this.uniforms,
      ...additive,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    ctx.scene.add(this.mesh);

    // Sprühnebel: grosse weiche Punkte
    const mgeo = new THREE.BufferGeometry();
    mgeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((mA.length / 4) * 3), 3));
    mgeo.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(mA), 4));
    mgeo.setAttribute('aB', new THREE.Float32BufferAttribute(new Float32Array(mB), 4));
    mgeo.setAttribute('aC', new THREE.Float32BufferAttribute(new Float32Array(mC), 4));
    mgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, 0), 400);
    this.mistMaterial = new THREE.ShaderMaterial({
      vertexShader: MIST_VERT,
      fragmentShader: MIST_FRAG,
      uniforms: this.mistUniforms,
      ...additive,
    });
    this.mist = new THREE.Points(mgeo, this.mistMaterial);
    this.mist.frustumCulled = false;
    this.mist.renderOrder = 19;
    ctx.scene.add(this.mist);

    this.slot = 0;
  }

  /** Wasserkanone an einer Stelle auf dem Wasser auslösen. */
  burst(x, z, power = 14) {
    const u = this.uniforms;
    const i = this.slot;
    this.slot = (this.slot + 1) % 6;
    u.uBurst.value[i].set(x, 0.05, z, u.uTime.value);
    u.uBurstPow.value[i] = power;
  }

  update(s) {
    const u = this.uniforms;
    u.uLevel.value = s.fLevel;
    u.uHeight.value = s.fHeight;
    u.uMain.value = s.fMain;
    u.uSwing.value = s.fSwing;
    u.uSpin.value = s.fSpin;
    u.uCannon.value = s.fCannon;
    u.uScreen.value = s.fScreen;
    u.uFollow.value = s.fFollow;
    for (let i = 0; i < 8; i++) u.uPat.value[i] = s.fPat[i];
    // Helligkeit: kleine Bildschirme haben weniger Teilchen, die dafür heller sind.
    const q = this.ctx.tier.particles;
    u.uGain.value = 0.34 / Math.sqrt(q);
    this.mistUniforms.uGain.value = 0.02 / Math.sqrt(this.ctx.tier.mist);
    const on = s.fLevel > 0.002;
    this.mesh.visible = on || this.hasLiveBurst();
    this.mist.visible = this.mesh.visible;
  }

  hasLiveBurst() {
    const t = this.uniforms.uTime.value;
    return this.uniforms.uBurst.value.some((b) => t - b.w < 7.5);
  }

  dispose() {
    this.ctx.scene.remove(this.mesh, this.mist);
    this.mesh.geometry.dispose();
    this.mist.geometry.dispose();
    this.material.dispose();
    this.mistMaterial.dispose();
  }
}
