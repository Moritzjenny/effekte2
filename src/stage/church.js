// Kirche mit zwei Türmen: Fassade für Projektionen (Erlebnistechnik), warmes Dauerlicht
// (Festinstallation) und Laser.
//
// Lokale Masse in Metern, die Fassade zeigt nach +z (zum Wasser). Fenster, Uhr, Fugen und
// die Projektion entstehen im Shader; die Geometrie besteht nur aus einfachen Körpern.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COMMON, FOG } from './glsl.js';
import { WORLD } from './cues.js';

const TX = 5.6; // Mitte der Türme links und rechts
const TH = 3.2; // halbe Turmbreite
const TOWER = 26; // Höhe des Turmschafts
const BAY = 2.4; // halbe Breite des Mittelteils zwischen den Türmen
const BAY_Z = 2.4; // Vorderkante des Mittelteils
const BAY_H = 16;
const NAVE_W = 13;
const NAVE_H = 12;
const NAVE_L = 30;
const NAVE_Z = -3; // Vorderkante des Kirchenschiffs
const LANTERN = 5.2; // Höhe der achteckigen Laterne
const HELMET = 7.6;

// Teile: 0 Schiff, 1 Turm, 2 Laterne, 3 Dach, 4 Mittelteil, 5 Gesims und Stufen
function part(geo, id) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const n = g.attributes.position.count;
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(id), 1));
  return g;
}
const box = (w, h, d, x, y, z, id) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), id);

/** Dreieckiges Dach: First entlang z, von z0 nach hinten. */
function gable(width, height, length, y, z0, id) {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0);
  s.lineTo(width / 2, 0);
  s.lineTo(0, height);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, steps: 1 });
  g.translate(0, y, z0 - length);
  return part(g, id);
}

const f = (v) => Number(v).toFixed(2);

const VERT = /* glsl */ `
attribute float aPart;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vN;
varying float vPart;
void main() {
  vPart = aPart;
  vLocal = position;
  vN = normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uBeat;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform float uMap;
uniform float uWash;
uniform float uWin;
varying vec3 vWorld;
varying vec3 vLocal;
varying vec3 vN;
varying float vPart;
${COMMON}
${FOG}

// Bogenfenster: p ab Mitte der Unterkante, hw = halbe Breite, h = Höhe bis zum Bogenansatz
float arch(vec2 p, float hw, float h) {
  p.x = abs(p.x);
  return p.y > h ? length(vec2(p.x, p.y - h)) - hw : max(p.x - hw, -p.y);
}
float seg(vec2 p, vec2 b) {
  return length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0));
}

// Zellen wie Glasstücke: x = Abstand zum Bleisteg, y und z = Zufall pro Stück
vec3 glassCells(vec2 p) {
  vec2 n = floor(p);
  vec2 fr = fract(p);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 r = g + hash22(n + g) - fr;
      float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; }
    }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) {
    for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 r = g + hash22(n + g) - fr;
      vec2 dr = r - mr;
      if (dot(dr, dr) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(dr)));
    }
  }
  return vec3(md, hash12(n + mg), hash12(n + mg + 31.7));
}

vec3 glassColor(float h) {
  if (h < 0.2) return vec3(0.9, 0.04, 0.07);
  if (h < 0.4) return vec3(0.03, 0.14, 0.95);
  if (h < 0.54) return vec3(0.02, 0.6, 0.24);
  if (h < 0.68) return vec3(1.0, 0.56, 0.04);
  if (h < 0.84) return uColB;
  return uColC;
}

void main() {
  vec3 n = normalize(vN);
  float h = vLocal.y;
  float side = vLocal.x < 0.0 ? -1.0 : 1.0;
  bool faceZ = abs(n.z) > 0.6;
  bool faceX = abs(n.x) > 0.6;
  bool roof = vPart > 2.5 && vPart < 3.5;
  vec2 q = faceZ ? vLocal.xy : (faceX ? vLocal.zy : vLocal.xz);

  /* ---- Stein ---- */
  float row = floor(q.y / 0.62);
  vec2 b = vec2(q.x / 1.24 + 0.5 * mod(row, 2.0), q.y / 0.62);
  vec2 bf = fract(b);
  float joint = smoothstep(0.0, 0.05, min(min(bf.x, 1.0 - bf.x) * 2.0, min(bf.y, 1.0 - bf.y)));
  joint = mix(joint, 0.9, smoothstep(0.12, 0.45, fwidth(q.y / 0.62)));
  float tone = 0.82 + 0.3 * hash12(floor(b)) + 0.12 * vnoise(q * 3.0);
  vec3 albedo = vec3(0.6, 0.56, 0.5) * tone * (0.72 + 0.28 * joint);
  if (vPart > 4.5) albedo = vec3(0.7, 0.67, 0.62);
  if (roof) {
    float tiles = 0.85 + 0.15 * sin(dot(vLocal, vec3(3.0, 9.0, 3.0)));
    albedo = vec3(0.09, 0.14, 0.13) * tiles;
  }

  /* ---- Fenster, Tor, Uhr ---- */
  float dWin = 1e3; // Abstand zur nächsten Öffnung (negativ = innen)
  float gilt = 0.0; // Zeiger und Ziffernring der Turmuhr
  vec3 glow = vec3(0.0); // was die Öffnung bei eingeschaltetem Licht abstrahlt
  vec3 dark = vec3(0.012, 0.014, 0.02);
  vec3 warm = vec3(1.0, 0.7, 0.36);
  if (vPart < 0.5) {
    if (faceX) {
      // Kirchenschiff: hohe Bogenfenster an den Längsseiten
      float zz = mod(${f(NAVE_Z)} - vLocal.z, 5.0) - 2.5;
      vec2 w = vec2(zz, h - 3.6);
      dWin = arch(w, 0.8, 4.4);
      float bars = smoothstep(0.03, 0.07, min(abs(w.x), abs(fract(w.y / 1.1) - 0.5) * 1.1));
      vec3 pane = mix(warm, glassColor(hash12(floor(vec2(w.x * 1.3 + 9.0, w.y / 1.1)) + floor(vLocal.z / 5.0))), 0.45);
      glow = pane * bars * 1.5;
    }
  } else if (vPart < 1.5) {
    if (faceZ || faceX) {
      float u = faceZ ? vLocal.x - side * ${f(TX)} : vLocal.z;
      // Ecklisenen: helle Streifen an den Turmkanten geben der Fläche Tiefe
      float edge = smoothstep(${f(TH - 0.62)}, ${f(TH - 0.56)}, abs(u));
      albedo *= 1.0 + 0.16 * edge - 0.3 * smoothstep(0.07, 0.0, abs(abs(u) - ${f(TH - 0.66)}));
      // Schallöffnungen: zwei Bögen mit Lamellen
      vec2 w = vec2(abs(u) - 0.82, h - 19.0);
      float dBell = arch(w, 0.55, 2.7);
      float dLow = arch(vec2(u, h - 7.6), 0.42, 1.5);
      dWin = min(dBell, dLow);
      float slats = 0.35 + 0.65 * smoothstep(-0.3, 0.3, sin(h * 13.0));
      glow = dBell < dLow ? warm * slats * 0.22 : warm * 1.2;
      // Turmuhr: Es ist kurz vor Showbeginn.
      vec2 c = vec2(u, h - 14.2);
      float dc = length(c) - 1.2;
      if (dc < 0.0) {
        float hands = min(seg(c, vec2(-0.62, 0.0)) - 0.055, seg(c, vec2(0.0, 0.95)) - 0.035);
        float ang = atan(c.x, c.y);
        float ticks = max(abs(fract(ang / TAU * 12.0 + 0.5) - 0.5) * length(c) * 0.52 - 0.035, abs(length(c) - 0.98) - 0.1);
        gilt = 1.0 - smoothstep(0.0, 0.02, min(min(hands, ticks), -dc - 0.09));
        albedo = mix(vec3(0.05, 0.055, 0.08), vec3(0.95, 0.7, 0.22), gilt);
        dWin = 1e3;
        glow = vec3(0.0);
      }
    }
  } else if (vPart < 2.5) {
    // Laterne: je ein Bogen pro Seite des Achtecks
    float ang = atan(vLocal.x - side * ${f(TX)}, vLocal.z);
    float u = (fract(ang / (TAU / 8.0) + 0.5) - 0.5) * 2.05;
    dWin = arch(vec2(u, h - ${f(TOWER + 1.0)}), 0.5, 2.2);
    glow = warm * 0.5;
  } else if (vPart > 3.5 && vPart < 4.5) {
    if (faceZ && n.z > 0.0) {
      // Mittelteil: Tor, Rosette und kleines Rundfenster im Giebel
      vec2 p = vec2(vLocal.x, h - 0.9);
      float dDoor = arch(p, 1.25, 2.6);
      vec2 r = vec2(vLocal.x, h - 10.4);
      float rr = length(r);
      float dRose = rr - 1.7;
      float dEye = length(vec2(vLocal.x, h - 17.0)) - 0.55;
      dWin = min(dDoor, min(dRose, dEye));
      if (dRose < 0.0) {
        float a = atan(r.y, r.x) / TAU * 8.0;
        float spokes = (0.5 - abs(fract(a) - 0.5)) * rr * 0.78;
        float lead = smoothstep(0.03, 0.07, min(min(spokes, abs(rr - 0.62)), abs(rr - 1.2)));
        float ring = rr < 0.62 ? 0.0 : (rr < 1.2 ? 1.0 : 2.0);
        glow = mix(warm, glassColor(hash12(vec2(floor(a) + 3.0, ring))), 0.75) * lead * 1.6;
      } else if (dEye < 0.0) {
        glow = warm * 1.2;
      } else {
        // Tor: Holz, darüber ein helles Oberlicht
        float fan = step(2.6, p.y);
        float planks = 0.7 + 0.3 * smoothstep(0.02, 0.05, abs(fract(p.x * 1.6) - 0.5));
        dark = mix(vec3(0.03, 0.02, 0.014) * planks, dark, fan);
        float rays = abs(fract(atan(p.y - 2.6, p.x) / PI * 5.0) - 0.5) * 0.6;
        glow = warm * fan * 1.3 * smoothstep(0.03, 0.07, rays);
      }
    }
  }
  float inside = 1.0 - smoothstep(-0.03, 0.0, dWin);
  float frame = smoothstep(0.24, 0.2, dWin) * (1.0 - inside);
  albedo = mix(albedo, vec3(0.72, 0.69, 0.64), frame * 0.8);
  albedo = mix(albedo, dark, inside);

  /* ---- Licht ---- */
  float vertical = 1.0 - abs(n.y);
  float front = smoothstep(0.15, 0.6, n.z);
  vec3 light = vec3(0.012, 0.017, 0.03) * (0.6 + 0.4 * n.y);

  // Dauerlicht: Strahler am Boden, je einer alle 3.2 m; weiter oben eine zweite Reihe am Turm
  float scallop = mix(pow(0.5 + 0.5 * cos(q.x * TAU / 3.2), 1.5), 1.0, sat(h / 12.0));
  float up = exp(-h * 0.085) * (0.35 + 0.65 * scallop) + 0.07;
  up += 0.5 * exp(-max(h - 17.4, 0.0) * 0.16) * step(17.2, h);
  vec3 washCol = mix(vec3(1.0, 0.64, 0.32), uColA, 0.3);
  light += washCol * uWash * up * vertical * (0.5 + 0.5 * front) * 1.55;
  light += washCol * uWash * 0.05;

  vec3 col = albedo * light;
  col += glow * inside * uWin * 1.25;
  col += vec3(0.95, 0.7, 0.22) * gilt * uWin * 0.35;
  col += albedo * warm * uWin * smoothstep(1.4, 0.0, dWin) * (1.0 - inside) * 0.16; // Schein um die Fenster

  /* ---- Projektion auf die Fassade ---- */
  if (uMap > 0.002 && n.z > 0.1) {
    vec2 P = vLocal.xy;
    float t = uTime;
    // Tiefes Blau trägt die Türme ...
    vec3 proj = vec3(0.012, 0.07, 0.62) * (0.5 + 0.5 * smoothstep(-2.0, 13.0, h)) * (0.86 + 0.14 * sin(t * 0.6));
    proj += vec3(0.0, 0.1, 0.5) * 0.3 * fbm2(P * 0.16 + vec2(0.0, -t * 0.1));
    // ... und oben leuchten farbige Bilder wie ein riesiges Glasfenster.
    float crown = smoothstep(14.5, 18.5, h + 1.1 * sin(P.x * 0.55 + t * 0.35));
    if (crown > 0.001) {
      vec3 cell = glassCells(P * vec2(0.66, 0.5) + vec2(0.0, t * 0.025));
      float lead = smoothstep(0.03, 0.09, cell.x);
      float tw = 0.62 + 0.38 * sin(t * (0.5 + cell.z * 1.3) + cell.y * 40.0);
      proj = mix(proj, glassColor(cell.y) * lead * tw * 1.5, crown);
    }
    // Ein Lichtband wandert nach oben und zeichnet die Fensterrahmen nach.
    float sweepY = fract(uBeat / 16.0) * 54.0 - 8.0;
    float sweep = exp(-pow((h - sweepY) * 0.3, 2.0));
    proj += vec3(0.75, 0.86, 1.0) * sweep * 0.3;
    proj += vec3(1.0, 0.9, 0.7) * smoothstep(0.2, 0.05, abs(dWin - 0.1)) * (0.2 + 1.6 * sweep);
    proj *= 0.94 + 0.06 * pow(1.0 - fract(uBeat), 3.0);
    vec3 surf = mix(albedo, vec3(0.5), 0.25) * mix(1.0, 0.3, inside);
    col += surf * proj * uMap * front * (roof ? 0.5 : 1.0) * 1.45;
  }

  col = applyFog(col, length(cameraPosition - vWorld));
  gl_FragColor = vec4(col, 1.0);
}
`;

const LASER_VERT = /* glsl */ `
attribute vec3 aOrigin;
attribute vec4 aInfo; // x = Platz im Fächer 0..1, y = Quelle, z = Zufall, w = Nummer
uniform float uTime;
uniform vec2 uViewport;
uniform float uLaser;
uniform vec3 uColC;
varying float vAlong;
varying float vSide;
varying vec3 vWorld;
varying vec3 vColor;
void main() {
  float n = aInfo.w;
  float az = (aInfo.x - 0.5) * 1.7 + 0.3 * sin(uTime * 0.21 + n * 1.7);
  float el = 0.1 + 0.42 * aInfo.z + 0.09 * sin(uTime * 0.29 + n * 2.3);
  vec3 dir = normalize(mat3(modelMatrix) * vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az)));
  vec3 p0 = (modelMatrix * vec4(aOrigin, 1.0)).xyz;
  float len = 170.0;
  vec4 v0 = viewMatrix * vec4(p0, 1.0);
  vec4 v1 = viewMatrix * vec4(p0 + dir * len, 1.0);
  // Strahlen, die an der Kamera vorbeigehen, vor der Kamera abschneiden
  float cut = 1.0;
  float nearZ = -0.6;
  if (v1.z > nearZ) {
    cut = clamp((nearZ - v0.z) / (v1.z - v0.z), 0.0, 1.0);
    v1 = mix(v0, v1, cut);
  }
  vec4 c0 = projectionMatrix * v0;
  vec4 c1 = projectionMatrix * v1;
  vec2 s0 = c0.xy / max(c0.w, 1e-4);
  vec2 s1 = c1.xy / max(c1.w, 1e-4);
  vec2 d = (s1 - s0) * uViewport;
  d = length(d) > 1e-4 ? normalize(d) : vec2(1.0, 0.0);
  vec2 nrm = vec2(-d.y, d.x);
  float px = max(1.5, uViewport.y / 520.0);
  vec4 c = mix(c0, c1, position.x);
  c.xy += nrm * position.y * px / uViewport * 2.0 * c.w;
  if (v0.z > nearZ) c = vec4(2.0, 2.0, 2.0, 1.0);
  vAlong = position.x * cut;
  vSide = position.y;
  vWorld = p0 + dir * (len * vAlong);
  vColor = mix(uColC, vec3(1.0), 0.2) * uLaser * (0.75 + 0.25 * sin(uTime * 0.9 + n * 2.1));
  gl_Position = c;
}
`;

const LASER_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uHaze;
varying float vAlong;
varying float vSide;
varying vec3 vWorld;
varying vec3 vColor;
${COMMON}
void main() {
  float core = exp(-vSide * vSide * 5.5);
  float fade = exp(-vAlong * 1.9) * (1.0 - smoothstep(0.72, 1.0, vAlong));
  float dust = 0.5 + 0.9 * vnoise3(vWorld * 0.3 + vec3(uTime * 0.25, 0.0, uTime * 0.1));
  gl_FragColor = vec4(vColor * core * fade * dust * (0.3 + 0.7 * uHaze) * 1.5, 1.0);
}
`;

export class Church {
  constructor(ctx) {
    this.ctx = ctx;
    const u = ctx.uniforms;
    this.group = new THREE.Group();
    this.group.position.set(WORLD.church.x, WORLD.groundY, WORLD.church.z);
    this.group.rotation.y = WORLD.church.yaw;
    ctx.scene.add(this.group);

    const parts = [];
    // Schiff mit Dach
    parts.push(box(NAVE_W, NAVE_H, NAVE_L, 0, NAVE_H / 2, NAVE_Z - NAVE_L / 2, 0));
    parts.push(gable(NAVE_W + 0.8, 5.6, NAVE_L + 0.4, NAVE_H, NAVE_Z + 0.2, 3));
    // Mittelteil mit Giebel
    parts.push(box(BAY * 2, BAY_H, BAY_Z - NAVE_Z, 0, BAY_H / 2, (BAY_Z + NAVE_Z) / 2, 4));
    parts.push(gable(BAY * 2 + 0.2, 3.6, BAY_Z - NAVE_Z + 0.1, BAY_H, BAY_Z, 4));
    // Stufen vor dem Tor
    parts.push(box(7.5, 0.3, 2.6, 0, 0.15, BAY_Z + 1.6, 5));
    parts.push(box(6.3, 0.3, 1.8, 0, 0.45, BAY_Z + 1.3, 5));
    parts.push(box(5.1, 0.3, 1.1, 0, 0.75, BAY_Z + 0.9, 5));
    for (const sx of [-1, 1]) {
      const x = sx * TX;
      parts.push(box(TH * 2, TOWER, TH * 2, x, TOWER / 2, 0, 1));
      parts.push(box(TH * 2 + 0.5, 0.9, TH * 2 + 0.5, x, 0.45, 0, 5)); // Sockel
      parts.push(box(TH * 2 + 0.6, 0.45, TH * 2 + 0.6, x, 17.0, 0, 5)); // Gesims
      parts.push(box(TH * 2 + 0.8, 0.5, TH * 2 + 0.8, x, TOWER - 0.25, 0, 5));
      const lantern = new THREE.CylinderGeometry(2.5, 2.7, LANTERN, 8, 1).rotateY(Math.PI / 8).translate(x, TOWER + LANTERN / 2, 0);
      parts.push(part(lantern, 2));
      const helmet = new THREE.ConeGeometry(3.1, HELMET, 8, 1).rotateY(Math.PI / 8).translate(x, TOWER + LANTERN + HELMET / 2, 0);
      parts.push(part(helmet, 3));
      const tip = new THREE.CylinderGeometry(0.07, 0.07, 2.2, 5, 1).translate(x, TOWER + LANTERN + HELMET + 1.0, 0);
      parts.push(part(tip, 5));
    }
    const geo = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: u.uTime,
        uBeat: u.uBeat,
        uColA: u.uColA,
        uColB: u.uColB,
        uColC: u.uColC,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uMap: { value: 0 },
        uWash: { value: 0 },
        uWin: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.group.add(this.mesh);

    /* ---- Laser: schmale Bänder, die immer zur Kamera zeigen ---- */
    const origin = [];
    const info = [];
    let n = 0;
    const source = (count, id, x, y, z) => {
      for (let i = 0; i < count; i++) {
        const rnd = Math.abs((Math.sin((n + 1) * 12.9898) * 43758.5453) % 1);
        origin.push(x, y, z);
        info.push(count > 1 ? i / (count - 1) : 0.5, id, rnd, n);
        n++;
      }
    };
    source(4, 0, -TX, TOWER + LANTERN * 0.5, 2.6);
    source(4, 1, TX, TOWER + LANTERN * 0.5, 2.6);
    source(3, 2, 0, BAY_H + 3.4, BAY_Z);

    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const laserGeo = new THREE.InstancedBufferGeometry();
    laserGeo.setIndex(quad.index);
    laserGeo.setAttribute('position', quad.attributes.position);
    laserGeo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(new Float32Array(origin), 3));
    laserGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(info), 4));
    laserGeo.instanceCount = n;
    this.laserMat = new THREE.ShaderMaterial({
      vertexShader: LASER_VERT,
      fragmentShader: LASER_FRAG,
      uniforms: {
        uTime: u.uTime,
        uViewport: u.uViewport,
        uHaze: u.uHaze,
        uColC: u.uColC,
        uLaser: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      side: THREE.DoubleSide,
    });
    this.lasers = new THREE.Mesh(laserGeo, this.laserMat);
    this.lasers.frustumCulled = false;
    this.lasers.renderOrder = 17;
    this.group.add(this.lasers);

    this.disposables = [geo, quad, laserGeo, this.mat, this.laserMat];
  }

  update(s) {
    const lvl = s.cLevel;
    this.mat.uniforms.uMap.value = lvl * s.cMap;
    this.mat.uniforms.uWash.value = lvl * s.cWash;
    this.mat.uniforms.uWin.value = lvl * s.cWin;
    const laser = lvl * s.cLaser;
    this.laserMat.uniforms.uLaser.value = laser;
    this.lasers.visible = laser > 0.004;
  }

  dispose() {
    this.ctx.scene.remove(this.group);
    this.disposables.forEach((d) => d.dispose());
  }
}
