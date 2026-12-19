// Renderer, Qualitätsstufen und alles, was sich die Teile der Bühne teilen.
import * as THREE from 'three';

/** Qualitätsstufen: Auflösung, Kantenglättung, Spiegelung, Teilchenmenge. */
export const TIERS = {
  high: { dpr: 2, maxPixels: 3.4e6, msaa: 4, reflect: 0.5, bloomMips: 6, particles: 1, mist: 1, waterTaps: 5 },
  medium: { dpr: 1.5, maxPixels: 2.1e6, msaa: 2, reflect: 0.4, bloomMips: 5, particles: 0.6, mist: 0.55, waterTaps: 3 },
  low: { dpr: 1, maxPixels: 1.15e6, msaa: 0, reflect: 0.33, bloomMips: 4, particles: 0.32, mist: 0.3, waterTaps: 3 },
};

function detectTier(gl) {
  let renderer = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    renderer = '';
  }
  const software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  // Apple-Geräte (iPhone, iPad, Mac) melden nur «Apple GPU»; die Grafikchips sind durchwegs kräftig.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  const apple = ios || /apple/i.test(renderer);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) < 820;
  const cores = navigator.hardwareConcurrency || 4;
  // Den Arbeitsspeicher verraten nur Chromium-Browser. Unbekannt heisst nicht «wenig».
  const mem = navigator.deviceMemory;
  const phone = coarse && small;
  let tier = 'high';
  if (software) tier = 'low';
  else if (phone) tier = apple ? 'medium' : cores <= 4 || (mem !== undefined && mem <= 3) ? 'low' : 'medium';
  else if (coarse) tier = 'medium'; // Tablets
  else if (!apple && (cores <= 4 || (mem !== undefined && mem <= 4))) tier = 'medium';
  return { tier, renderer, software, apple, phone };
}

export function createContext(canvas, opts = {}) {
  let renderer;
  let ctx = null;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
  } catch (err) {
    console.warn('[effekte] WebGL nicht verfügbar', err);
    return null;
  }
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 && !(gl instanceof WebGL2RenderingContext)) {
    renderer.dispose();
    return null;
  }

  const detected = detectTier(gl);
  const forced = opts.quality && TIERS[opts.quality] ? opts.quality : null;
  const tierName = forced || detected.tier;
  const tier = { ...TIERS[tierName] };
  // iPhones haben sehr dichte Bildschirme und kräftige Grafikchips: dort feiner zeichnen.
  // Reicht die Leistung nicht, nimmt die dynamische Auflösung (ctx.scale) das von selbst zurück.
  if (!forced && detected.apple && detected.phone) tier.dpr = 2;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);
  renderer.info.autoReset = false;

  // Sicherheitsnetz: Kann ein Gerät einen Shader nicht übersetzen, wird die Bühne abgebaut
  // und das Standbild gezeigt (statt eines schwarzen oder halben Bilds).
  renderer.debug.onShaderError = (glc, program, vs, fs) => {
    if (ctx && !ctx.failed) {
      ctx.failed = true;
      let log = '';
      try {
        log = [glc.getProgramInfoLog(program), glc.getShaderInfoLog(vs), glc.getShaderInfoLog(fs)].filter(Boolean).join(' | ');
      } catch {
        log = '';
      }
      console.warn('[effekte] Shader-Fehler, die Bühne wird durch das Standbild ersetzt.', log.slice(0, 600));
    }
  };

  const halfFloat = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const targetType = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

  ctx = {
    THREE,
    canvas,
    renderer,
    gl,
    tierName,
    tier,
    detected,
    adaptive: !forced && !detected.software && opts.adaptive !== false,
    motion: opts.motion !== false,
    debug: Boolean(opts.debug),
    targetType,
    failed: false, // true, sobald ein Shader nicht übersetzt werden konnte
    scale: 1, // dynamische Auflösung (1 = volle Stufe)
    width: 1,
    height: 1, // Grösse des Zeichenpuffers in Pixeln
    cssWidth: 1,
    cssHeight: 1,
    aspect: 1,
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(38, 1, 0.5, 6000),
    mirror: new THREE.PerspectiveCamera(38, 1, 0.5, 6000),
    // Werte, die alle Shader gemeinsam benutzen (gleiche Objekte, darum immer synchron).
    uniforms: {
      uTime: { value: 0 },
      uBeat: { value: 0 },
      uColA: { value: new THREE.Color(1, 0.6, 0.1) },
      uColB: { value: new THREE.Color(0.1, 0.6, 1) },
      uColC: { value: new THREE.Color(0.6, 0.3, 1) },
      uCamPos: { value: new THREE.Vector3() },
      uFogColor: { value: new THREE.Color(0.004, 0.006, 0.012) },
      uFogDensity: { value: 0.0016 },
      uHaze: { value: 0.5 },
      uViewport: { value: new THREE.Vector2(1, 1) },
      uPointer: { value: new THREE.Vector4(0, 0, 0, 0) }, // xyz = Punkt in der Welt, w = Stärke
      uReflectPass: { value: 0 }, // 1 während die Spiegelung gezeichnet wird
    },
  };

  ctx.computeSize = () => {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || canvas.clientWidth || window.innerWidth));
    const cssH = Math.max(1, Math.round(rect.height || canvas.clientHeight || window.innerHeight));
    let dpr = Math.min(window.devicePixelRatio || 1, ctx.tier.dpr) * ctx.scale;
    const pixels = cssW * cssH * dpr * dpr;
    if (pixels > ctx.tier.maxPixels) dpr *= Math.sqrt(ctx.tier.maxPixels / pixels);
    const w = Math.max(2, Math.round(cssW * dpr));
    const h = Math.max(2, Math.round(cssH * dpr));
    const changed = w !== ctx.width || h !== ctx.height;
    ctx.cssWidth = cssW;
    ctx.cssHeight = cssH;
    ctx.width = w;
    ctx.height = h;
    ctx.aspect = cssW / cssH;
    if (changed) {
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      ctx.uniforms.uViewport.value.set(w, h);
    }
    return changed;
  };

  return ctx;
}

/**
 * Kachelbare Normalenkarte für kleine Wellen: Summe vieler Sinuswellen mit ganzzahligen
 * Wellenzahlen (darum nahtlos). RG = Neigung in x und z, B = Höhe.
 */
export function makeWaveTexture(size = 256, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const waves = [];
  for (let i = 0; i < 28; i++) {
    const k = 1 + Math.floor(Math.pow(rnd(), 1.6) * 13);
    const ang = rnd() * Math.PI * 2;
    const kx = Math.round(Math.cos(ang) * k);
    const ky = Math.round(Math.sin(ang) * k);
    if (kx === 0 && ky === 0) continue;
    const len = Math.hypot(kx, ky);
    waves.push({ kx, ky, amp: 1 / Math.pow(len, 1.15), phase: rnd() * Math.PI * 2 });
  }
  const data = new Uint8Array(size * size * 4);
  const hx = new Float32Array(size * size);
  const hy = new Float32Array(size * size);
  const hh = new Float32Array(size * size);
  let maxS = 1e-6;
  let maxH = 1e-6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      let dx = 0;
      let dy = 0;
      let h = 0;
      for (const w of waves) {
        const a = w.kx * u + w.ky * v + w.phase;
        const c = Math.cos(a) * w.amp;
        h += Math.sin(a) * w.amp;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      const i = y * size + x;
      hx[i] = dx;
      hy[i] = dy;
      hh[i] = h;
      maxS = Math.max(maxS, Math.abs(dx), Math.abs(dy));
      maxH = Math.max(maxH, Math.abs(h));
    }
  }
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.round((hx[i] / maxS) * 127.5 + 127.5);
    data[i * 4 + 1] = Math.round((hy[i] / maxS) * 127.5 + 127.5);
    data[i * 4 + 2] = Math.round((hh[i] / maxH) * 127.5 + 127.5);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
