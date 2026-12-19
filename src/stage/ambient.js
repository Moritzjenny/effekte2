// Umgebung: Nachthimmel mit Sternen, ferne Hügel mit Lichtern, Ufer mit Quai.
import * as THREE from 'three';
import { COMMON, FOG } from './glsl.js';
import { WORLD } from './cues.js';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww; // immer ganz hinten
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec3 uFogColor;
uniform float uGlow;
uniform float uStars;
uniform vec3 uShow; // Helligkeit von Bühne (x), Wasser (y), Kirche (z)
varying vec3 vDir;
${COMMON}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float az = atan(d.x, -d.z); // 0 = Blick über das Wasser zum Ufer
  float up = clamp(h, 0.0, 1.0);

  // Nachthimmel: oben fast schwarz, zum Horizont hin tiefblau
  vec3 zenith = vec3(0.0012, 0.0022, 0.0065);
  vec3 horizon = vec3(0.0085, 0.016, 0.04);
  vec3 col = mix(zenith, horizon, pow(1.0 - up, 6.0));

  // Lichtschein der Show im Dunst über dem Ufer
  float low = exp(-up * 7.5);
  vec3 show = uColA * uShow.y * exp(-az * az * 1.2)
            + uColB * uShow.x * exp(-(az + 0.55) * (az + 0.55) * 3.0)
            + uColC * uShow.z * exp(-(az - 0.55) * (az - 0.55) * 3.0);
  col += show * low * uGlow * 0.03;
  col += vec3(0.02, 0.016, 0.03) * uGlow * exp(-up * 16.0);

  // Sterne
  if (h > 0.0) {
    vec2 sp = vec2(az * 38.0, asin(clamp(h, -1.0, 1.0)) * 60.0);
    vec2 cell = floor(sp);
    vec2 f = fract(sp);
    vec2 rnd = hash22(cell);
    float mag = hash12(cell + 17.0);
    vec2 pos = 0.15 + 0.7 * rnd;
    float dist = length(f - pos);
    // Kleine Sterne: nie kleiner als ein Bildpunkt (sonst flimmern sie), dafür entsprechend schwächer
    float want = mix(0.016, 0.05, pow(mag, 10.0));
    float size = max(want, fwidth(sp.y) * 0.85);
    float star = smoothstep(size, 0.0, dist) * step(0.8, mag) * (want * want) / (size * size);
    float tw = 0.78 + 0.22 * sin(uTime * (1.0 + 3.0 * rnd.x) + rnd.y * 40.0);
    vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), rnd.x);
    col += tint * star * tw * (0.5 + 5.0 * pow(mag, 14.0)) * uStars * smoothstep(0.02, 0.22, h) * 1.6;
  }

  // Ferne Hügel und Lichter am anderen Ufer
  float ridge = 0.012 + 0.03 * fbm2(vec2(az * 2.6 + 4.0, 1.7)) + 0.012 * fbm2(vec2(az * 9.0, 7.3));
  float hill = smoothstep(ridge + 0.0015, ridge - 0.0015, h);
  vec3 hillCol = vec3(0.0018, 0.003, 0.007) + show * low * uGlow * 0.004;
  col = mix(col, hillCol, hill * step(-0.02, h));
  if (h > 0.0 && h < ridge) {
    vec2 lp = vec2(az * 240.0, h * 420.0);
    vec2 lc = floor(lp);
    vec2 lr = hash22(lc + 3.0);
    float on = step(0.86, hash12(lc + 9.0)) * smoothstep(ridge, ridge * 0.55, h);
    float ld = length(fract(lp) - (0.2 + 0.6 * lr));
    vec3 lcol = mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.85, 1.0), step(0.82, lr.x));
    col += lcol * smoothstep(0.3, 0.0, ld) * on * (0.5 + 0.5 * sin(uTime * 0.7 + lr.y * 30.0) * 0.3) * 0.5;
  }

  // Unter dem Horizont (nur in der Spiegelung sichtbar): dunkles Wasser
  col = mix(col, uFogColor, smoothstep(0.0, -0.03, h));
  gl_FragColor = vec4(col, 1.0);
}
`;

const GROUND_VERT = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const GROUND_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uCamPos;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec3 uRigPos;
uniform vec3 uChurchPos;
uniform vec3 uShow; // Bühne, Wasser, Kirche
uniform vec3 uWash; // warmes Licht an der Kirche
varying vec3 vWorld;
varying vec3 vNormal;
${COMMON}
${FOG}
void main() {
  vec3 n = normalize(vNormal);
  float top = step(0.5, n.y);
  float front = step(0.5, n.z);
  // Quai: dunkler Stein mit feiner Körnung, Fugen an der Mauer
  float grain = vnoise(vWorld.xz * 1.7) * 0.5 + vnoise(vWorld.xz * 7.0) * 0.5;
  vec3 base = vec3(0.012, 0.013, 0.016) * (0.7 + 0.6 * grain);
  if (front > 0.5) {
    float joints = smoothstep(0.02, 0.0, abs(fract(vWorld.x * 0.4) - 0.5) - 0.47) * 0.5
                 + smoothstep(0.03, 0.0, abs(fract(vWorld.y * 1.6) - 0.5) - 0.45) * 0.5;
    base = vec3(0.016, 0.017, 0.02) * (0.75 + 0.5 * grain) * (1.0 - 0.16 * joints);
    base *= 0.45 + 0.55 * smoothstep(0.0, 0.9, vWorld.y); // unten nass und dunkel
  }
  vec3 col = base * 0.6;

  // Lichtinseln: Die Bühne und die Kirche werfen ihr Licht auf den Platz.
  vec2 dr = vWorld.xz - uRigPos.xz;
  float rig = exp(-dot(dr, dr) / 300.0);
  vec2 dc = vWorld.xz - uChurchPos.xz;
  float church = exp(-dot(dc, dc) / 640.0);
  vec3 light = (uColA * 0.6 + uColB * 0.4) * rig * uShow.x * 0.22
             + (uWash + uColC * 0.25 * uShow.z) * church * 0.5;
  // Das Wasserspiel beleuchtet die Ufermauer
  vec2 df = vWorld.xz - vec2(0.0, 0.0);
  float fountain = exp(-dot(df, df) / 2200.0) * uShow.y;
  light += (uColA * 0.5 + uColB * 0.5) * fountain * (0.25 + 0.75 * front) * 0.28;
  col += base * light * 26.0;

  // Vordere Kante des Quais: schmale Lichtlinie
  float edge = top * smoothstep(${(WORLD.shoreZ - 0.5).toFixed(1)}, ${WORLD.shoreZ.toFixed(1)}, vWorld.z);
  col += vec3(0.02, 0.018, 0.015) * edge;

  float dist = length(uCamPos - vWorld);
  col = applyFog(col, dist);
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Ambient {
  constructor(ctx) {
    this.ctx = ctx;
    const u = ctx.uniforms;
    this.show = new THREE.Vector3(0, 0, 0);
    this.wash = new THREE.Color(0, 0, 0);

    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTime: u.uTime,
        uColA: u.uColA,
        uColB: u.uColB,
        uColC: u.uColC,
        uFogColor: u.uFogColor,
        uGlow: { value: 0.3 },
        uStars: { value: 1 },
        uShow: { value: this.show },
      },
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    ctx.scene.add(this.sky);

    // Quai: grosser Block ab der Uferlinie nach hinten
    const depth = 900;
    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: {
        uCamPos: u.uCamPos,
        uColA: u.uColA,
        uColB: u.uColB,
        uColC: u.uColC,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uRigPos: { value: new THREE.Vector3(WORLD.rig.x, WORLD.groundY, WORLD.rig.z) },
        uChurchPos: { value: new THREE.Vector3(WORLD.church.x, WORLD.groundY, WORLD.church.z) },
        uShow: { value: this.show },
        uWash: { value: this.wash },
      },
    });
    this.ground = new THREE.Mesh(new THREE.BoxGeometry(1600, WORLD.groundY, depth), this.groundMat);
    this.ground.position.set(0, WORLD.groundY / 2, WORLD.shoreZ - depth / 2);
    ctx.scene.add(this.ground);
  }

  update(s) {
    this.skyMat.uniforms.uGlow.value = s.glow;
    this.skyMat.uniforms.uStars.value = s.stars;
    // Wie hell die drei Schauplätze gerade sind: bestimmt Lichtschein und Lichtinseln.
    this.show.set(
      s.rLevel * (0.35 + 0.65 * Math.min(1.4, s.rBeam + s.rWall * 0.5)),
      s.fLevel * (0.4 + 0.3 * s.fMain + 0.3 * s.fSwing + 0.5 * s.fScreen),
      s.cLevel * Math.min(1.3, s.cMap + s.cWash * 0.6 + s.cLaser * 0.3),
    );
    // Licht der Kirche auf dem Platz: warm vom Dauerlicht, blau von der Projektion
    const w = s.cLevel * s.cWash;
    const m = s.cLevel * s.cMap;
    this.wash.setRGB(1.0 * w + 0.03 * m, 0.62 * w + 0.12 * m, 0.3 * w + 0.8 * m);
  }

  dispose() {
    this.ctx.scene.remove(this.sky, this.ground);
    this.sky.geometry.dispose();
    this.ground.geometry.dispose();
    this.skyMat.dispose();
    this.groundMat.dispose();
  }
}
