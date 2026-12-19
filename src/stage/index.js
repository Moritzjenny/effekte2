// Die Bühne: eine durchgehende 3D-Szene hinter der Website.
//
//   const stage = await createStage(canvas, { quality, motion, debug });
//   stage.setCue('hero', 'wasser', 0.4)   zwischen zwei Bildern überblenden
//   stage.setPointer(x, y)                Zeigerposition, je -1..1
//   stage.burst(x, y)                     Wasserkanone an der Zeigerposition
//   stage.setActive(false)                anhalten, wenn die Bühne verdeckt ist
//
// Teile (je eine Datei): ambient (Himmel, Ufer), water (Spiegelung), fountain (Wassershow),
// rig (Bühne mit Traversen und Scheinwerfern), church (Fassade mit Projektion und Licht).
// Jeder Teil ist eine Klasse mit constructor(ctx), update(state, dt, time) und dispose().
import * as THREE from 'three';
import { createContext } from './context.js';
import { Post } from './post.js';
import { resolveCue, cloneState, lerpState, dampState } from './cues.js';
import { Ambient } from './ambient.js';
import { Water } from './water.js';
import { Fountain, BPM } from './fountain.js';
import { Rig } from './rig.js';
import { Church } from './church.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export async function createStage(canvas, opts = {}) {
  const ctx = createContext(canvas, opts);
  if (!ctx) return null;
  const { renderer, scene, camera, mirror, uniforms } = ctx;

  const post = new Post(ctx);
  const parts = {
    ambient: new Ambient(ctx),
    water: new Water(ctx, post),
    fountain: new Fountain(ctx),
    rig: new Rig(ctx),
    church: new Church(ctx),
  };
  const partList = Object.values(parts);

  // Zustand: Ziel (aus dem Scrollen) und aktueller Wert (folgt weich).
  const blackout = resolveCue('blackout');
  const target = cloneState(blackout);
  const current = cloneState(blackout);
  let hasCue = false;
  let local = 0.5;
  let localSmooth = 0.5;

  let time = opts.motion === false ? 14.2 : 0;
  let last = 0;
  let raf = 0;
  let active = true;
  let disposed = false;
  let dirty = true;
  let frames = 0;

  // Zeiger
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, strength: 0, idle: 99 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const planeY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const camUp = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();

  // Dynamische Auflösung
  const perf = { acc: 0, n: 0, cool: 0, fps: 60 };

  function resize() {
    if (ctx.computeSize()) {
      post.setSize(ctx.width, ctx.height);
      dirty = true;
    }
  }

  function updateCamera(s, dt) {
    // Hochformat und Querformat haben eigene Kamerastandorte; dazwischen wird gemischt.
    const k = smooth(0.72, 1.25, ctx.aspect);
    const mix3 = (a, b, out) => out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    mix3(s.camT, s.cam, camPos);
    mix3(s.lookT, s.look, camLook);
    const fov = s.fovT + (s.fov - s.fovT) * k;
    const shiftX = s.shiftT[0] + (s.shift[0] - s.shiftT[0]) * k;
    const shiftY = s.shiftT[1] + (s.shift[1] - s.shiftT[1]) * k;

    // Kleine Fahrt innerhalb des Abschnitts, leichtes Schweben, Parallaxe zum Zeiger
    const l = localSmooth - 0.5;
    camPos.x += s.dolly[0] * l;
    camPos.y += s.dolly[1] * l;
    camPos.z += s.dolly[2] * l;
    if (ctx.motion) {
      const d = s.drift;
      camPos.x += Math.sin(time * 0.21) * 0.5 * d + pointer.sx * 0.9;
      camPos.y += Math.sin(time * 0.17 + 1.3) * 0.16 * d + pointer.sy * 0.3;
      camPos.z += Math.cos(time * 0.13) * 0.4 * d;
    }
    camPos.y = Math.max(0.45, camPos.y);

    camera.position.copy(camPos);
    camera.up.copy(camUp);
    camera.lookAt(camLook);
    camera.fov = fov;
    camera.aspect = ctx.aspect;
    camera.near = 0.5;
    camera.far = 6000;
    camera.updateProjectionMatrix();
    // Bildausschnitt verschieben, damit das Motiv neben dem Text steht (wie ein Shift-Objektiv).
    camera.projectionMatrix.elements[8] = -shiftX;
    camera.projectionMatrix.elements[9] = -shiftY;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    uniforms.uCamPos.value.copy(camPos);
    parts.water.updateMirror(camera, mirror, camLook, camUp);
  }

  function updatePointer(dt) {
    pointer.idle += dt;
    const want = pointer.idle < 2.5 ? 1 : 0;
    pointer.strength += (want - pointer.strength) * (1 - Math.exp(-dt * 2.5));
    const f = 1 - Math.exp(-dt * 3.5);
    pointer.sx += (pointer.x - pointer.sx) * f;
    pointer.sy += (pointer.y - pointer.sy) * f;
    // Punkt auf der Ebene der Düsenreihe, auf den der Zeiger zeigt
    ndc.set(pointer.sx, pointer.sy);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(planeZ, hit)) {
      uniforms.uPointer.value.set(hit.x, clamp(hit.y, 0, 60), hit.z, pointer.strength);
    } else {
      uniforms.uPointer.value.w = 0;
    }
  }

  function renderFrame(dt) {
    const instant = !ctx.motion || !hasCue;
    dampState(current, target, dt, instant);
    localSmooth += (local - localSmooth) * (instant ? 1 : 1 - Math.exp(-dt * 3));
    const s = current;

    if (ctx.motion) time += dt * s.fTempo;
    uniforms.uTime.value = time;
    uniforms.uBeat.value = (time * BPM) / 60;
    uniforms.uColA.value.setRGB(s.colA[0], s.colA[1], s.colA[2]);
    uniforms.uColB.value.setRGB(s.colB[0], s.colB[1], s.colB[2]);
    uniforms.uColC.value.setRGB(s.colC[0], s.colC[1], s.colC[2]);
    uniforms.uHaze.value = s.haze;
    uniforms.uFogDensity.value = 0.0011 + 0.0012 * s.haze;

    updateCamera(s, dt);
    updatePointer(dt);
    for (const p of partList) p.update(s, dt, time);

    renderer.info.reset();
    // 1. Spiegelbild (ohne die Wasserfläche selbst)
    parts.water.mesh.visible = false;
    uniforms.uReflectPass.value = 1;
    renderer.setRenderTarget(post.reflectRT);
    renderer.clear(true, true, false);
    renderer.render(scene, mirror);
    // 2. Szene
    parts.water.mesh.visible = true;
    uniforms.uReflectPass.value = 0;
    renderer.setRenderTarget(post.sceneRT);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    // 3. Überstrahlen, Tonwerte, Korn
    post.render(s);
    frames++;
  }

  function adapt(dt) {
    if (!ctx.adaptive) return;
    perf.acc += dt;
    perf.n++;
    perf.cool -= dt;
    if (perf.n < 40) return;
    const avg = perf.acc / perf.n;
    perf.fps = 1 / avg;
    perf.acc = 0;
    perf.n = 0;
    if (perf.cool > 0) return;
    if (avg > 0.024 && ctx.scale > 0.5) {
      ctx.scale = Math.max(0.5, ctx.scale * 0.84);
      perf.cool = 1.6;
      resize();
    } else if (avg < 0.0125 && ctx.scale < 1) {
      ctx.scale = Math.min(1, ctx.scale * 1.1);
      perf.cool = 3;
      resize();
    }
  }

  function loop(now) {
    raf = 0;
    if (disposed || !active) return;
    if (ctx.failed) {
      // Ein Shader liess sich auf diesem Gerät nicht übersetzen: aufhören und Bescheid geben.
      active = false;
      opts.onState?.('failed');
      return;
    }
    const dt = last ? clamp((now - last) / 1000, 0.001, 0.05) : 0.016;
    last = now;
    if (ctx.motion || dirty) {
      renderFrame(dt);
      dirty = false;
      adapt(dt);
    }
    raf = requestAnimationFrame(loop);
  }

  function wake() {
    if (!raf && active && !disposed) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  }

  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);
  window.addEventListener('resize', resize, { passive: true });

  // Der Grafikkontext kann verloren gehen (Handy im Hintergrund, wenig Speicher).
  // Solange er fehlt, zeigt die Seite das Standbild.
  const onLost = (ev) => {
    ev.preventDefault();
    active = false;
    opts.onState?.('lost');
  };
  const onRestored = () => {
    if (ctx.failed) return;
    active = true;
    dirty = true;
    wake();
    opts.onState?.('restored');
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const stage = {
    /** Zwischen zwei Cues überblenden: t = 0 ist a, t = 1 ist b. local: Position im Abschnitt (0..1). */
    setCue(a, b = a, t = 0, loc = 0.5) {
      const A = resolveCue(a);
      const B = b === a ? A : resolveCue(b);
      lerpState(target, A, B, clamp(t, 0, 1));
      local = clamp(loc, 0, 1);
      if (!hasCue) {
        // Allererstes Bild: aus dem Dunkeln heraus langsam heranfahren.
        hasCue = true;
        const start = cloneState(target);
        const off = resolveCue('blackout');
        for (const key of Object.keys(off)) {
          if (/^(f|r|c)[A-Z]/.test(key) && !Array.isArray(off[key])) start[key] = off[key];
        }
        start.exposure = 0.5;
        start.glow = 0.05;
        for (const key of ['cam', 'camT']) {
          start[key][1] += 2.5;
          start[key][2] += 14;
        }
        lerpState(current, start, start, 0);
        if (!ctx.motion) lerpState(current, target, target, 0);
      }
      dirty = true;
    },
    setPointer(x, y) {
      pointer.x = clamp(x, -1, 1);
      pointer.y = clamp(y, -1, 1);
      pointer.idle = 0;
      dirty = true;
    },
    /** Wasserkanone dort, wo der Zeiger das Wasser trifft. */
    burst(x, y) {
      ndc.set(clamp(x, -1, 1), clamp(y, -1, 1));
      ray.setFromCamera(ndc, camera);
      let px;
      let pz;
      if (ray.ray.direction.y < -0.01 && ray.ray.intersectPlane(planeY, tmp) && tmp.distanceTo(camera.position) < 160) {
        px = tmp.x;
        pz = tmp.z;
      } else if (ray.ray.intersectPlane(planeZ, tmp)) {
        px = tmp.x;
        pz = 2;
      } else {
        return;
      }
      px = clamp(px, -60, 60);
      pz = clamp(pz, -24, 46);
      const dist = Math.hypot(px - camera.position.x, pz - camera.position.z);
      parts.fountain.burst(px, pz, clamp(6 + dist * 0.22, 7, 24));
      dirty = true;
    },
    setActive(on) {
      const next = Boolean(on);
      if (next === active) return;
      active = next;
      if (active) {
        dirty = true;
        wake();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    /** Bewegung ein oder aus (Knopf «Animation pausieren»): aus = Standbild, das nur beim Scrollen wechselt. */
    setMotion(on) {
      ctx.motion = Boolean(on);
      if (!ctx.motion) pointer.sx = pointer.sy = pointer.x = pointer.y = 0;
      dirty = true;
      wake();
    },
    resize,
    /** Ein einzelnes Bild zeichnen (für Tests und Standbilder). */
    renderOnce(dt = 0.016) {
      resize();
      renderFrame(dt);
    },
    /** Zeit vorspulen und Zustand sofort übernehmen (für Tests und Standbilder). */
    settle(seconds = 0) {
      lerpState(current, target, target, 0);
      localSmooth = local;
      time += seconds;
      dirty = true;
    },
    get info() {
      return {
        tier: ctx.tierName,
        scale: ctx.scale,
        size: [ctx.width, ctx.height],
        fps: Math.round(perf.fps),
        frames,
        renderer: ctx.detected.renderer,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        time,
      };
    },
    state: current,
    parts,
    ctx,
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      partList.forEach((p) => p.dispose());
      post.dispose();
      renderer.dispose();
    },
  };

  resize();
  try {
    await renderer.compileAsync(scene, camera);
  } catch (err) {
    console.warn('[effekte] Shader konnten nicht vorbereitet werden', err);
  }
  renderFrame(0.016);
  const glErr = renderer.getContext().getError();
  if (glErr) console.warn('[effekte] WebGL meldet Fehler', glErr);
  wake();
  return stage;
}
