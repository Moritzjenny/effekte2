// Bühne mit Traversen, Scheinwerfern, LED-Wand und Lautsprechern (Veranstaltungstechnik).
//
// Alles steht in einer Gruppe am Ufer (WORLD.rig). Lokale Masse in Metern: Bühne 16 x 9,
// Boden auf 1.2, Traversendach auf 9.2; die offene Seite zeigt nach +z (zum Wasser).
// Die Scheinwerfer werden nicht einzeln bewegt: Ihre Richtung ist eine reine Funktion der
// Zeit und wird im Shader berechnet. Vier Muster lassen sich mischen (rPat).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COMMON, FOG } from './glsl.js';
import { WORLD } from './cues.js';
import { makeLogoTexture, LOGO_ASPECT } from './logo-tex.js';

const W = 16;
const D = 9;
const DECK = 1.2;
const ROOF = 9.2;
const T = 0.5; // Kantenlänge der Traversen
const WALL_W = 11.6;
const WALL_H = 5.2;
const WALL_Z = -D / 2 + 0.6;
const PA_X = W / 2 + 1.7; // Lautsprecher links und rechts

function tag(geo, kind, lat) {
  const n = geo.attributes.position.count;
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
  geo.setAttribute('aLat', new THREE.Float32BufferAttribute(lat || new Float32Array(n * 2), 2));
  return geo;
}

function solid(w, h, d, x, y, z, kind = 0, rotX = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotX) g.rotateX(rotX);
  g.translate(x, y, z);
  return tag(g, kind);
}

/** Traverse: Kasten, dessen Gitter der Shader zeichnet. axis = Längsachse (0 x, 1 y, 2 z). */
function truss(len, axis, x, y, z, size = T) {
  const dims = [size, size, size];
  dims[axis] = len;
  const g = new THREE.BoxGeometry(dims[0], dims[1], dims[2]);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const nor = g.attributes.normal;
  const lat = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const face = Math.abs(nor.getX(i)) > 0.5 ? 0 : Math.abs(nor.getY(i)) > 0.5 ? 1 : 2;
    // BoxGeometry: auf den Flächen ±x läuft u entlang z, sonst entlang x.
    const uAxis = face === 0 ? 2 : 0;
    lat[i * 2] = [pos.getX(i), pos.getY(i), pos.getZ(i)][axis];
    lat[i * 2 + 1] = face === axis ? -1 : uAxis === axis ? uv.getY(i) : uv.getX(i);
  }
  g.translate(x, y, z);
  return tag(g, 1, lat);
}

const STRUCT_VERT = /* glsl */ `
attribute float aKind;
attribute vec2 aLat;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying float vKind;
varying vec2 vLat;
void main() {
  vKind = aKind;
  vLat = aLat;
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const STRUCT_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform float uLevel;
uniform float uBeamL;
uniform float uWall;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vNormal;
varying float vKind;
varying vec2 vLat;
${COMMON}
${FOG}

// Gitter einer Traverse: zwei Gurte und Diagonalen im Zickzack
float lattice(vec2 lat) {
  if (lat.y < -0.5) return 1.0;
  float w = fwidth(lat.y) * 1.2 + 0.002;
  float chord = 1.0 - smoothstep(0.13 - w, 0.13 + w, min(lat.y, 1.0 - lat.y));
  float zig = abs(fract(lat.x / ${(T * 2).toFixed(2)}) * 2.0 - 1.0);
  float diag = 1.0 - smoothstep(0.075 - w, 0.075 + w, abs(lat.y - (0.13 + 0.74 * zig)));
  return max(chord, diag);
}

void main() {
  float alpha = 1.0;
  vec3 base = vec3(0.016, 0.017, 0.02);
  if (vKind > 0.5 && vKind < 1.5) {
    alpha = lattice(vLat);
    if (alpha < 0.5) discard;
    base = vec3(0.10, 0.105, 0.115);
  }
  vec3 n = normalize(vNormal);
  vec3 show = uColA * 0.5 + uColB * 0.3 + uColC * 0.2;
  float key = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.2, 0.5, 0.8))), 0.0);
  vec3 col = base * (0.05 + show * uLevel * (0.15 + uBeamL * 0.5) * key);

  // Die LED-Wand strahlt nach vorn auf Boden und Traversen.
  float toWall = exp(-max(vLocal.z - ${WALL_Z.toFixed(2)}, 0.0) * 0.28);
  vec3 wallCol = mix(uColA, uColB, 0.5) * 0.7 + vec3(0.25);
  col += base * wallCol * uWall * toWall * (0.6 + 0.4 * max(n.y, 0.0)) * 1.6;
  if (vKind > 1.5 && vKind < 2.5 && n.y > 0.5) col += wallCol * uWall * toWall * 0.03;

  col = applyFog(col, length(cameraPosition - vWorld));
  gl_FragColor = vec4(col, alpha);
}
`;

const WALL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const WALL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tLogo;
uniform float uTime;
uniform float uBeat;
uniform float uWall;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
varying vec2 vUv;
varying vec3 vWorld;
${COMMON}
${FOG}
void main() {
  // Einzelne Leuchtdioden: aus der Nähe sichtbar, aus der Ferne eine gleichmässige Fläche
  vec2 grid = vec2(${Math.round(WALL_W / 0.0725)}.0, ${Math.round(WALL_H / 0.0725)}.0);
  vec2 g = vUv * grid;
  vec2 f = fract(g) - 0.5;
  float px = max(fwidth(g.x), fwidth(g.y));
  float far = smoothstep(0.12, 0.42, px);
  float led = mix(smoothstep(0.48, 0.3, max(abs(f.x), abs(f.y))), 0.6, far);
  vec2 uv = mix((floor(g) + 0.5) / grid, vUv, far);

  float t = uTime * 0.22;
  float n = fbm2(uv * vec2(3.2, 1.5) + vec2(t, -t * 0.55));
  vec3 bg = mix(uColA, uColB, smoothstep(0.3, 0.72, n + (uv.x - 0.5) * 0.5));
  float sweep = pow(0.5 + 0.5 * sin(uv.x * 5.0 - uBeat * TAU / 4.0 + n * 2.5), 6.0);
  bg = bg * (0.12 + 0.42 * n) + uColC * sweep * 0.16;

  // Logo in der Mitte
  vec2 size = vec2(0.72, 0.72 * ${(WALL_W / WALL_H / LOGO_ASPECT).toFixed(4)});
  vec2 luv = (uv - 0.5) / size + 0.5;
  vec2 m = vec2(0.0);
  if (luv.x > 0.0 && luv.x < 1.0 && luv.y > 0.0 && luv.y < 1.0) m = texture2D(tLogo, luv).rg;
  vec3 logo = vec3(1.0, 0.97, 0.9) * m.r + vec3(1.0, 0.72, 0.03) * m.g * 1.3;
  float pulse = 0.9 + 0.1 * pow(1.0 - fract(uBeat), 3.0);

  vec3 col = (bg * (1.0 - 0.85 * max(m.r, m.g)) + logo * 0.95) * led * uWall * pulse;
  col = applyFog(col, length(cameraPosition - vWorld));
  gl_FragColor = vec4(col, 1.0);
}
`;

// Richtung eines Scheinwerfers (Welt). info: x = Platz in der Reihe 0..1, y = Reihe, z = Zufall, w = Nummer
const BEAM_DIR = /* glsl */ `
uniform float uTime;
uniform float uBeat;
uniform float uPat[4];
uniform vec3 uFocus;
${COMMON}
vec3 fromAngles(float az, float el) {
  return vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
}
vec3 beamDir(vec3 baseWorld, vec4 info, out float len, out float spread) {
  float c = info.x - 0.5;
  float row = info.y;
  float n = info.w;
  float alt = mod(n, 2.0) * 2.0 - 1.0;
  float el0 = -0.72;
  float fan = 1.5;
  len = 26.0;
  spread = 0.026;
  if (row > 0.5) { el0 = 0.3; fan = 2.0; len = 52.0; spread = 0.02; }
  if (row > 1.5) { el0 = 1.0; fan = 2.3; len = 38.0; spread = 0.022; }
  if (row > 2.5) {
    // Himmelsstrahler: langsam und unabhängig vom Muster
    len = 190.0;
    spread = 0.009;
    vec3 s = fromAngles(c * 1.3 + 0.35 * sin(uTime * 0.11 + n * 2.0), 1.2 + 0.14 * sin(uTime * 0.17 + n * 1.3));
    return normalize(mat3(modelMatrix) * s);
  }
  float b = uBeat;
  vec3 d0 = fromAngles(c * fan, el0 + 0.08 * sin(uTime * 0.5 + n));
  vec3 d1 = fromAngles(sin(b * TAU / 8.0 + n * 0.9 + row) * 0.95, el0 + 0.28 * sin(b * TAU / 16.0 + n * 1.7));
  vec3 d2 = fromAngles(alt * (0.62 + 0.22 * sin(b * TAU / 8.0 + row)), el0 + 0.18 * alt * sin(b * TAU / 4.0 + n * 2.1));
  vec3 dw = mat3(modelMatrix) * (d0 * uPat[0] + d1 * uPat[1] + d2 * uPat[2]);
  dw += normalize(uFocus - baseWorld) * uPat[3];
  return normalize(dw + vec3(0.0, 1e-4, 0.0));
}
`;

const BEAM_VERT = /* glsl */ `
attribute vec4 aBase; // xyz = Ort, w = 1 für den breiten Lichthof um den Strahl
attribute vec4 aInfo;
uniform float uBeam;
uniform float uSky;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vAlong;
varying float vWide;
varying float vHalo;
varying vec3 vColor;
${BEAM_DIR}
void main() {
  vec3 baseW = (modelMatrix * vec4(aBase.xyz, 1.0)).xyz;
  float len;
  float spread;
  vec3 dir = beamDir(baseW, aInfo, len, spread);
  vec3 up = abs(dir.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 bx = normalize(cross(up, dir));
  vec3 bz = cross(dir, bx);
  float along = position.y;
  vHalo = aBase.w;
  float r0 = 0.1;
  float r = (r0 + along * len * spread) * (1.0 + 2.6 * vHalo);
  vec3 radial = bx * position.x + bz * position.z;
  vec3 world = baseW + dir * (along * len) + radial * r;
  vWorld = world;
  vNormal = normalize(radial - dir * spread);
  vAlong = along;
  vWide = len * spread / r0;

  float sky = step(2.5, aInfo.y);
  float chase = 0.72 + 0.28 * sin(uBeat * TAU / 2.0 + aInfo.w * 1.3);
  float flash = 0.82 + 0.18 * pow(1.0 - fract(uBeat), 4.0);
  float k = mod(aInfo.w, 3.0);
  vec3 c = k < 0.5 ? uColA : (k < 1.5 ? uColB : uColC);
  // Jeder dritte Scheinwerfer bleibt weiss: eine Farbe plus Weiss wirkt ruhiger als ein Regenbogen.
  vColor = mix(c, vec3(1.0, 0.96, 0.9), 0.1 + 0.7 * sky) * mix(uBeam * chase * flash, uSky * 0.45, sky);
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const BEAM_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uHaze;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vAlong;
varying float vWide;
varying float vHalo;
varying vec3 vColor;
${COMMON}
${FOG}
void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  // Am Rand des Kegels ist der Weg durch den Dunst kurz: dort läuft das Licht weich aus.
  float ndv = abs(dot(normalize(vNormal), toCam / dist));
  float soft = mix(ndv * ndv * ndv, ndv * ndv * 0.16, vHalo);
  // Gleiche Lichtmenge auf wachsender Fläche: Der Strahl wird mit der Breite schwächer.
  float fall = 1.0 / (1.0 + vAlong * vWide) * (1.0 - smoothstep(0.3, 1.0, vAlong));
  fall += pow(1.0 - vAlong, 24.0) * 0.5;
  float n = vnoise3(vWorld * 0.2 + vec3(uTime * 0.14, -uTime * 0.05, uTime * 0.04));
  n = 0.6 * n + 0.4 * vnoise3(vWorld * 0.9 + vec3(-uTime * 0.2, uTime * 0.07, 0.0));
  float haze = (0.18 + 0.82 * uHaze) * (0.35 + 1.3 * n);
  vec3 col = vColor * soft * fall * haze * 0.95;
  col *= 1.0 - fogAmount(dist) * 0.8;
  gl_FragColor = vec4(col, 1.0);
}
`;

const FLARE_VERT = /* glsl */ `
attribute vec4 aInfo;
uniform float uBeam;
uniform float uSky;
uniform vec2 uViewport;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
varying vec3 vColor;
${BEAM_DIR}
void main() {
  vec3 baseW = (modelMatrix * vec4(position, 1.0)).xyz;
  float len;
  float spread;
  vec3 dir = beamDir(baseW, aInfo, len, spread);
  vec3 toCam = cameraPosition - baseW;
  float dist = length(toCam);
  float facing = max(dot(dir, toCam / dist), 0.0);
  float sky = step(2.5, aInfo.y);
  float k = mod(aInfo.w, 3.0);
  vec3 c = k < 0.5 ? uColA : (k < 1.5 ? uColB : uColC);
  float level = mix(uBeam, uSky * 0.6, sky);
  vColor = mix(c, vec3(1.0), 0.35 + 0.4 * sky) * level * (0.35 + 6.0 * pow(facing, 20.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(baseW, 1.0);
  gl_PointSize = clamp(uViewport.y * 0.5 / dist * (0.45 + 1.6 * pow(facing, 8.0)), 1.5, 72.0);
}
`;

const FLARE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = dot(p, p);
  if (d > 1.0) discard;
  float core = exp(-d * 22.0);
  float halo = exp(-d * 4.0) * 0.2 * (1.0 - d);
  gl_FragColor = vec4(vColor * (core * 2.4 + halo), 1.0);
}
`;

const SOUND_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const SOUND_FRAG = /* glsl */ `
precision highp float;
uniform float uSound;
uniform float uBeat;
uniform vec3 uColA;
varying vec3 vLocal;
varying vec3 vWorld;
${COMMON}
${FOG}
// Schallwellen: Ringe, die von den beiden Lautsprechern über den Platz laufen
float rings(vec2 p, vec2 src) {
  vec2 rel = p - src;
  float d = length(rel);
  float ring = pow(0.5 + 0.5 * cos(d * 0.42 - uBeat * PI), 14.0);
  float fade = exp(-d * 0.045) * smoothstep(1.0, 4.0, d);
  float forward = smoothstep(-0.2, 0.6, rel.y / max(d, 0.001));
  return ring * fade * forward;
}
void main() {
  vec2 p = vLocal.xz;
  float r = rings(p, vec2(-${PA_X.toFixed(1)}, ${(D / 2).toFixed(1)})) + rings(p, vec2(${PA_X.toFixed(1)}, ${(D / 2).toFixed(1)}));
  vec3 col = uColA * r * uSound * 0.55;
  col *= 1.0 - fogAmount(length(cameraPosition - vWorld));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Rig {
  constructor(ctx) {
    this.ctx = ctx;
    const u = ctx.uniforms;
    this.group = new THREE.Group();
    this.group.position.set(WORLD.rig.x, WORLD.groundY, WORLD.rig.z);
    this.group.rotation.y = WORLD.rig.yaw;
    ctx.scene.add(this.group);
    this.group.updateMatrixWorld(true);
    this.focus = new THREE.Vector3();
    this.disposables = [];

    /* ---- Gerüst, Boden, Lautsprecher ---- */
    const parts = [];
    for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) parts.push(truss(ROOF, 1, x, ROOF / 2, z));
    for (const z of [-D / 2, 0, D / 2]) parts.push(truss(W + T, 0, 0, ROOF, z));
    for (const x of [-W / 2, W / 2]) parts.push(truss(D, 2, x, ROOF, 0));
    for (const side of [-1, 1]) parts.push(truss(3.2, 0, side * (W / 2 + 1.6), ROOF, D / 2)); // Ausleger für die Lautsprecher
    parts.push(solid(W, DECK, D, 0, DECK / 2, 0, 2));
    parts.push(solid(WALL_W + 0.3, WALL_H + 0.3, 0.25, 0, DECK + 0.5 + WALL_H / 2, WALL_Z - 0.2, 0)); // Rückseite der LED-Wand
    for (const side of [-1, 1]) {
      // hängende Lautsprecherzeile, nach unten zunehmend geneigt
      let y = ROOF - 0.7;
      let z = D / 2;
      for (let i = 0; i < 8; i++) {
        const tilt = 0.035 * i * i * 0.5;
        parts.push(solid(1.15, 0.36, 0.62, side * PA_X, y, z, 3, tilt));
        y -= 0.37 * Math.cos(tilt);
        z -= 0.37 * Math.sin(tilt) + 0.01 * i;
      }
    }
    for (const x of [-4.2, -1.4, 1.4, 4.2]) parts.push(solid(1.3, 0.62, 0.8, x, 0.31, D / 2 + 0.75, 3)); // Bässe vor der Bühne

    const structGeo = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    this.structMat = new THREE.ShaderMaterial({
      vertexShader: STRUCT_VERT,
      fragmentShader: STRUCT_FRAG,
      uniforms: {
        uColA: u.uColA,
        uColB: u.uColB,
        uColC: u.uColC,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uLevel: { value: 0 },
        uBeamL: { value: 0 },
        uWall: { value: 0 },
      },
      side: THREE.DoubleSide,
      alphaToCoverage: ctx.tier.msaa > 0,
    });
    this.struct = new THREE.Mesh(structGeo, this.structMat);
    this.group.add(this.struct);

    /* ---- LED-Wand ---- */
    this.logoTex = makeLogoTexture(1024);
    this.wallMat = new THREE.ShaderMaterial({
      vertexShader: WALL_VERT,
      fragmentShader: WALL_FRAG,
      uniforms: {
        tLogo: { value: this.logoTex },
        uTime: u.uTime,
        uBeat: u.uBeat,
        uColA: u.uColA,
        uColB: u.uColB,
        uColC: u.uColC,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uWall: { value: 0 },
      },
    });
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL_W, WALL_H), this.wallMat);
    this.wall.position.set(0, DECK + 0.5 + WALL_H / 2, WALL_Z);
    this.group.add(this.wall);

    /* ---- Scheinwerfer ---- */
    const base = [];
    const info = [];
    let n = 0;
    const row = (count, r, place) => {
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        base.push(...place(t));
        info.push(t, r, Math.abs((Math.sin((n + 1) * 12.9898) * 43758.5453) % 1), n);
        n++;
      }
    };
    row(8, 0, (t) => [(t - 0.5) * (W - 2), ROOF - 0.45, D / 2]); // vordere Traverse
    row(6, 1, (t) => [(t - 0.5) * (W - 3), ROOF - 0.45, -D / 2 + 0.3]); // hintere Traverse
    row(6, 2, (t) => [(t - 0.5) * (W - 2.5), DECK + 0.35, -D / 2 + 1.7]); // auf dem Bühnenboden
    row(4, 3, (t) => [(t - 0.5) * (W + 14), 0.6, -D / 2 - 3.5]); // Himmelsstrahler hinter der Bühne

    this.beamUniforms = {
      uTime: u.uTime,
      uBeat: u.uBeat,
      uColA: u.uColA,
      uColB: u.uColB,
      uColC: u.uColC,
      uViewport: u.uViewport,
      uFogColor: u.uFogColor,
      uFogDensity: u.uFogDensity,
      uHaze: u.uHaze,
      uPat: { value: [1, 0, 0, 0] },
      uFocus: { value: this.focus },
      uBeam: { value: 0 },
      uSky: { value: 0 },
    };
    const additive = {
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    };
    const cone = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
    const beamGeo = new THREE.InstancedBufferGeometry();
    beamGeo.setIndex(cone.index);
    beamGeo.setAttribute('position', cone.attributes.position);
    const base4 = [];
    for (const halo of [0, 1]) for (let i = 0; i < n; i++) base4.push(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], halo);
    beamGeo.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(base4), 4));
    beamGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array([...info, ...info]), 4));
    beamGeo.instanceCount = n * 2;
    this.beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      uniforms: this.beamUniforms,
      side: THREE.DoubleSide,
      ...additive,
    });
    this.beams = new THREE.Mesh(beamGeo, this.beamMat);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 18;
    this.group.add(this.beams);

    const flareGeo = new THREE.BufferGeometry();
    flareGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(base), 3));
    flareGeo.setAttribute('aInfo', new THREE.Float32BufferAttribute(new Float32Array(info), 4));
    this.flareMat = new THREE.ShaderMaterial({
      vertexShader: FLARE_VERT,
      fragmentShader: FLARE_FRAG,
      uniforms: this.beamUniforms,
      ...additive,
    });
    this.flares = new THREE.Points(flareGeo, this.flareMat);
    this.flares.frustumCulled = false;
    this.flares.renderOrder = 19;
    this.group.add(this.flares);

    /* ---- Schallwellen auf dem Platz ---- */
    this.soundMat = new THREE.ShaderMaterial({
      vertexShader: SOUND_VERT,
      fragmentShader: SOUND_FRAG,
      uniforms: {
        uBeat: u.uBeat,
        uColA: u.uColA,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uSound: { value: 0 },
      },
      ...additive,
    });
    this.sound = new THREE.Mesh(new THREE.PlaneGeometry(110, 80).rotateX(-Math.PI / 2).translate(0, 0.05, D / 2 + 34), this.soundMat);
    this.sound.renderOrder = 5;
    this.group.add(this.sound);

    this.disposables.push(structGeo, cone, beamGeo, flareGeo, this.wall.geometry, this.sound.geometry);
    this.disposables.push(this.structMat, this.wallMat, this.beamMat, this.flareMat, this.soundMat, this.logoTex);
  }

  update(s) {
    const lvl = s.rLevel;
    this.group.visible = lvl > 0.004;
    if (!this.group.visible) return;
    const beam = lvl * s.rBeam;
    const sky = lvl * s.rSky;
    const wall = lvl * s.rWall;

    this.structMat.uniforms.uLevel.value = lvl;
    this.structMat.uniforms.uBeamL.value = s.rBeam;
    this.structMat.uniforms.uWall.value = wall;
    this.wallMat.uniforms.uWall.value = wall;
    this.wall.visible = wall > 0.004;

    this.beamUniforms.uBeam.value = beam;
    this.beamUniforms.uSky.value = sky;
    this.beamUniforms.uPat.value = s.rPat;
    this.beams.visible = this.flares.visible = beam + sky > 0.004;
    // Ziel für das Muster «Punkt»: vor der Bühne, folgt dem Zeiger ein Stück weit.
    const p = this.ctx.uniforms.uPointer.value;
    const px = Math.max(-7, Math.min(7, p.x * 0.2)) * p.w;
    this.focus.set(px, 1.6, 15).applyMatrix4(this.group.matrixWorld);

    const sound = lvl * s.rSound;
    this.soundMat.uniforms.uSound.value = sound;
    this.sound.visible = sound > 0.004;
  }

  dispose() {
    this.ctx.scene.remove(this.group);
    this.disposables.forEach((d) => d.dispose());
  }
}
