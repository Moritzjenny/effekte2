// Wasserfläche: spiegelt die ganze Show. Die Spiegelung wird jedes Bild mit einer
// gespiegelten Kamera gezeichnet und von kleinen Wellen verzerrt; Lichter ziehen sich
// dadurch zu langen Streifen, wie auf einem echten See bei Nacht.
import * as THREE from 'three';
import { COMMON, FOG } from './glsl.js';
import { makeWaveTexture } from './context.js';

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tReflect;
uniform sampler2D tWaves;
uniform mat4 uReflectVP;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uRough;
uniform float uFLevel;
uniform float uTanHalfFov;
varying vec3 vWorld;
${COMMON}
${FOG}

vec2 waves(vec2 p, float scale, vec2 flow) {
  return texture2D(tWaves, p * scale + uTime * flow).rg * 2.0 - 1.0;
}

void main() {
  vec3 toCam = uCamPos - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 p = vWorld.xz;

  // Fussabdruck des Wasserspiels: dort ist das Wasser aufgewühlt und von unten beleuchtet.
  vec2 fp = vec2(max(abs(p.x) - 15.0, 0.0), p.y + 2.2);
  float foot = exp(-dot(fp, fp) / 30.0);
  float footWide = exp(-dot(fp, fp) / 260.0);

  // Wellen in drei Grössen; feine Wellen verschwinden mit der Entfernung (kein Flimmern).
  float near = 1.0 / (1.0 + dist * 0.02);
  vec2 slope = waves(p, 0.017, vec2(0.004, 0.007)) * 0.6
             + waves(p, 0.058, vec2(-0.012, 0.006)) * 0.42
             + waves(p, 0.19, vec2(0.016, -0.022)) * 0.3 * near;
  slope += waves(p, 0.42, vec2(-0.09, 0.06)) * (foot * 1.6 + footWide * 0.35) * uFLevel;
  slope *= uRough;
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));

  // Wo die gespiegelte Kamera diesen Punkt sieht
  vec4 rc = uReflectVP * vec4(vWorld, 1.0);
  vec2 ruv = rc.xy / rc.w * 0.5 + 0.5;

  // Verzerrung im Bild: quer nur wenig (flacher Blickwinkel), längs stark
  float graze = clamp(V.y, 0.02, 1.0);
  vec2 dis = vec2(slope.x * (0.2 + graze) * 0.9, slope.y) / uTanHalfFov;
  vec3 refl = vec3(0.0);
  float wsum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) - float(TAPS - 1) * 0.5);
    float w = exp(-k * k * 0.35);
    vec2 s2 = waves(p + V.xz * k * (0.6 + dist * 0.03), 0.11, vec2(0.01, 0.013));
    vec2 uv = ruv + dis + vec2(s2.x * 0.12, k * 0.011 + s2.y * 0.5) * uRough / uTanHalfFov;
    refl += texture2D(tReflect, clamp(uv, 0.001, 0.999)).rgb * w;
    wsum += w;
  }
  refl /= wsum;

  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 deep = vec3(0.0016, 0.0042, 0.0085);
  // Unterwasserlicht rund um die Düsen
  float sparkle = 0.6 + 0.8 * vnoise(p * 1.7 + uTime * vec2(0.4, -0.3));
  vec3 glow = mix(uColA, uColB, 0.5 + 0.5 * sin(p.x * 0.22 + uTime * 0.33)) * (foot * 0.42 * sparkle + footWide * 0.018) * uFLevel;

  vec3 col = deep + glow + refl * fres;
  // In der Ferne geht das Wasser in den Dunst über.
  col = mix(col, uFogColor * 1.6, smoothstep(250.0, 1700.0, dist));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Water {
  constructor(ctx, post) {
    this.ctx = ctx;
    this.post = post;
    const u = ctx.uniforms;
    this.waves = makeWaveTexture(256, 11);
    this.reflectVP = new THREE.Matrix4();
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      defines: { TAPS: ctx.tier.waterTaps },
      uniforms: {
        tReflect: { value: post.reflectRT.texture },
        tWaves: { value: this.waves },
        uReflectVP: { value: this.reflectVP },
        uTime: u.uTime,
        uCamPos: u.uCamPos,
        uColA: u.uColA,
        uColB: u.uColB,
        uFogColor: u.uFogColor,
        uFogDensity: u.uFogDensity,
        uRough: { value: 0.045 },
        uFLevel: { value: 0 },
        uTanHalfFov: { value: 0.34 },
      },
    });
    const geo = new THREE.PlaneGeometry(7000, 7000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -5;
    ctx.scene.add(this.mesh);
  }

  /** Gespiegelte Kamera aus der Hauptkamera ableiten (Spiegelebene y = 0). */
  updateMirror(camera, mirror, look, up) {
    mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
    mirror.up.set(up.x, -up.y, up.z);
    mirror.lookAt(look.x, -look.y, look.z);
    mirror.updateMatrixWorld(true);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    // Bei seitlich verschobenem Bildausschnitt muss die Verschiebung mitgespiegelt werden.
    mirror.projectionMatrix.elements[8] *= -1;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
    this.reflectVP.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
  }

  update(s) {
    const m = this.material.uniforms;
    m.uFLevel.value = s.fLevel;
    m.uTanHalfFov.value = Math.tan((this.ctx.camera.fov * Math.PI) / 360);
  }

  dispose() {
    this.ctx.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.waves.dispose();
  }
}
