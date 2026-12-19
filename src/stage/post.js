// Nachbearbeitung: Die Szene wird mit hohem Helligkeitsumfang gezeichnet, helle Stellen
// überstrahlen (Bloom), dann folgen Tonwertkurve, Randabdunklung und feines Korn.
import * as THREE from 'three';
import { COMMON } from './glsl.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const DOWN = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uFirst;
uniform float uThreshold;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 knee(vec3 c) {
  // Weiche Schwelle: Dunkles bleibt klar, Helles strahlt.
  float l = max(c.r, max(c.g, c.b));
  float k = uThreshold * 0.6;
  float soft = clamp(l - uThreshold + k, 0.0, 2.0 * k);
  soft = soft * soft / (4.0 * k + 1e-4);
  float w = max(soft, l - uThreshold) / max(l, 1e-4);
  return c * w;
}
void main() {
  vec3 a = s(-2.0, 2.0), b = s(0.0, 2.0), c = s(2.0, 2.0);
  vec3 d = s(-2.0, 0.0), e = s(0.0, 0.0), f = s(2.0, 0.0);
  vec3 g = s(-2.0, -2.0), h = s(0.0, -2.0), i = s(2.0, -2.0);
  vec3 j = s(-1.0, 1.0), k = s(1.0, 1.0), l = s(-1.0, -1.0), m = s(1.0, -1.0);
  vec3 col;
  if (uFirst > 0.5) {
    // Erste Stufe: Gruppen einzeln gewichten, damit einzelne grelle Punkte nicht flimmern.
    vec3 g0 = (a + b + d + e) * 0.25;
    vec3 g1 = (b + c + e + f) * 0.25;
    vec3 g2 = (d + e + g + h) * 0.25;
    vec3 g3 = (e + f + h + i) * 0.25;
    vec3 g4 = (j + k + l + m) * 0.25;
    float w0 = 0.125 / (1.0 + luma(g0));
    float w1 = 0.125 / (1.0 + luma(g1));
    float w2 = 0.125 / (1.0 + luma(g2));
    float w3 = 0.125 / (1.0 + luma(g3));
    float w4 = 0.5 / (1.0 + luma(g4));
    col = (g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4);
    col = knee(col);
  } else {
    col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  }
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

const UP = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uWeight;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 col = s(-1.0, 1.0) + s(1.0, 1.0) + s(-1.0, -1.0) + s(1.0, -1.0);
  col += (s(0.0, 1.0) + s(-1.0, 0.0) + s(1.0, 0.0) + s(0.0, -1.0)) * 2.0;
  col += s(0.0, 0.0) * 4.0;
  gl_FragColor = vec4(col / 16.0 * uWeight, 1.0);
}
`;

const FINAL = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2 uRes;
uniform float uTime;
uniform float uExposure;
uniform float uBloom;
uniform float uGrain;
uniform float uVignette;
uniform float uAberration;
varying vec2 vUv;
${COMMON}
vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  // Farbsaum zum Rand hin, wie bei einem lichtstarken Objektiv
  vec2 off = c * r2 * uAberration;
  vec3 scene = vec3(texture2D(tScene, vUv + off).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - off).b);
  vec3 bloom = vec3(texture2D(tBloom, vUv + off * 2.0).r, texture2D(tBloom, vUv).g, texture2D(tBloom, vUv - off * 2.0).b);
  vec3 col = scene + bloom * uBloom;
  col *= uExposure;
  col *= 1.0 - uVignette * smoothstep(0.08, 0.62, r2);
  col = aces(col);
  col = toSRGB(col);
  // Filmkorn und Rauschen gegen Farbstufen in dunklen Verläufen
  vec2 px = vUv * uRes;
  float n = hash12(px + fract(uTime * 7.13) * 311.7);
  float n2 = hash12(px * 1.37 + fract(uTime * 3.71) * 173.3);
  col += (n - 0.5) * uGrain * (1.0 - 0.6 * dot(col, vec3(0.3333)));
  col += (n + n2 - 1.0) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export class Post {
  constructor(ctx) {
    this.ctx = ctx;
    const { tier, targetType } = ctx;
    const rtOpts = {
      type: targetType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: false,
      stencilBuffer: false,
      colorSpace: THREE.NoColorSpace,
    };
    this.rtOpts = rtOpts;
    this.sceneRT = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: true, samples: tier.msaa });
    this.reflectRT = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: true, samples: 0 });
    this.mips = [];
    for (let i = 0; i < tier.bloomMips; i++) this.mips.push(new THREE.WebGLRenderTarget(2, 2, rtOpts));

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    // Ein einziges grosses Dreieck deckt den ganzen Bildschirm.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(geo, null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    const mat = (fragmentShader, uniforms, extra = {}) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        ...extra,
      });
    this.downMat = mat(DOWN, {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uFirst: { value: 0 },
      uThreshold: { value: 0.9 },
    });
    this.upMat = mat(
      UP,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uWeight: { value: 1 } },
      { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
    );
    this.finalMat = mat(FINAL, {
      tScene: { value: this.sceneRT.texture },
      tBloom: { value: this.mips[0].texture },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: ctx.uniforms.uTime,
      uExposure: { value: 1 },
      uBloom: { value: 1 },
      uGrain: { value: 0.045 },
      uVignette: { value: 0.55 },
      uAberration: { value: 0.004 },
    });
  }

  setSize(w, h) {
    const { tier } = this.ctx;
    this.sceneRT.setSize(w, h);
    this.reflectRT.setSize(Math.max(2, Math.round(w * tier.reflect)), Math.max(2, Math.round(h * tier.reflect)));
    let mw = w;
    let mh = h;
    for (const rt of this.mips) {
      mw = Math.max(2, Math.round(mw / 2));
      mh = Math.max(2, Math.round(mh / 2));
      rt.setSize(mw, mh);
    }
    this.finalMat.uniforms.uRes.value.set(w, h);
  }

  pass(material, target) {
    const { renderer } = this.ctx;
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  /** Erwartet die fertig gezeichnete Szene in sceneRT. Zeichnet das Endbild auf den Bildschirm. */
  render(state) {
    const { renderer } = this.ctx;
    const mips = this.mips;

    // Abwärts: immer kleiner und weicher
    let src = this.sceneRT;
    for (let i = 0; i < mips.length; i++) {
      this.downMat.uniforms.tSrc.value = src.texture;
      this.downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, mips[i]);
      src = mips[i];
    }
    // Aufwärts: jede Stufe wird auf die nächstgrössere addiert
    for (let i = mips.length - 1; i > 0; i--) {
      this.upMat.uniforms.tSrc.value = mips[i].texture;
      this.upMat.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      this.upMat.uniforms.uWeight.value = 1;
      this.pass(this.upMat, mips[i - 1]);
    }

    const u = this.finalMat.uniforms;
    u.uExposure.value = state.exposure;
    u.uBloom.value = (0.9 * state.bloom) / mips.length;
    renderer.setRenderTarget(null);
    this.quad.material = this.finalMat;
    renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.sceneRT.dispose();
    this.reflectRT.dispose();
    this.mips.forEach((m) => m.dispose());
    this.downMat.dispose();
    this.upMat.dispose();
    this.finalMat.dispose();
    this.quad.geometry.dispose();
  }
}
