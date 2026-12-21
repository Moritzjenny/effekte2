// Verbindet die Seite mit der 3D-Bühne (src/stage). Die Bühne wird einmal geladen und bleibt
// beim Seitenwechsel bestehen. Jede Seite sagt über data-cue="name" an ihren Abschnitten,
// welches Bild die Bühne dort zeigen soll; zwischen den Abschnitten wird überblendet.
//
//   <section data-cue="wasser" data-cue-no="02" data-cue-label="Wasser">
//
// Abschnitte ohne data-cue sind deckend (class="panel"): Dort ruht die Bühne.

let stage = null;
let stagePromise = null;
let unavailable = false;
let paused = false;
let current = null; // Bindung der aktuellen Seite

const html = document.documentElement;
const PAUSE_KEY = 'effekte:pause';
const reduceNow = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Kann dieses Gerät WebGL 2 überhaupt? (Sonst gar nicht erst das grosse 3D-Paket laden.) */
function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

try {
  paused = sessionStorage.getItem(PAUSE_KEY) === '1';
} catch {
  paused = false;
}

export function isUnavailable() {
  return unavailable;
}
export function getStage() {
  return stage;
}

/** Standbild zeigen (ein echtes Foto der Show) und die Cue-Anzeige ausblenden. */
function showStill() {
  html.classList.add('no-stage');
  const tall = document.querySelector('.stage__still source[data-srcset]');
  if (tall && !tall.srcset) tall.srcset = tall.dataset.srcset;
  const still = document.querySelector('.stage__still img[data-src]');
  if (still && !still.src) still.src = still.dataset.src;
}

function markUnavailable() {
  unavailable = true;
  showStill();
}

function params() {
  try {
    return new URLSearchParams(window.location.search);
  } catch {
    return new URLSearchParams();
  }
}

function paintPause() {
  // Ohne Bewegung feuern auch die Kanonen nicht: dann verschwindet der Hinweis dazu.
  html.classList.toggle('no-burst', paused || reduceNow());
  const btn = document.querySelector('[data-stage-pause]');
  if (!btn) return;
  btn.dataset.state = paused ? 'paused' : 'playing';
  const label = btn.querySelector('[data-pause-label]');
  if (label) label.textContent = paused ? 'Animation fortsetzen' : 'Animation pausieren';
}

/** Bühne laden und starten. Gibt ein Versprechen zurück, das beim ersten Bild erfüllt ist. */
export function start(app) {
  if (stagePromise) return stagePromise;
  const canvas = document.getElementById('stage-canvas');
  const q = params();
  const off = q.get('stage') === 'off' || navigator.connection?.saveData === true;
  if (!canvas || off || !hasWebGL2()) {
    markUnavailable();
    stagePromise = Promise.resolve(null);
    return stagePromise;
  }
  stagePromise = import('../stage/index.js')
    .then(async (mod) => {
      const s = await mod.createStage(canvas, {
        quality: q.get('q') || undefined,
        motion: !app.reduce && !paused,
        debug: q.has('debug'),
        onState: (what) => {
          // lost: Grafikkontext vorübergehend weg. failed: Gerät kann die Bühne nicht zeichnen.
          if (what === 'restored') {
            if (!unavailable) html.classList.remove('no-stage');
            current?.refresh();
            return;
          }
          if (what === 'failed') {
            markUnavailable();
            document.getElementById('stage')?.classList.remove('is-live');
            try {
              stage?.dispose();
            } catch {
              /* schon abgebaut */
            }
            stage = null;
            window.__stage = null;
            current?.refresh();
            return;
          }
          showStill();
        },
      });
      if (!s) {
        markUnavailable();
        return null;
      }
      stage = s;
      window.__stage = s;
      // Kam das Skript spät, zeigt die Seite schon das Standbild: jetzt übernimmt die Bühne.
      html.classList.remove('no-stage');
      current?.refresh();
      document.getElementById('stage')?.classList.add('is-live');
      return s;
    })
    .catch((err) => {
      console.warn('[effekte] 3D-Bühne nicht verfügbar:', err);
      markUnavailable();
      return null;
    });

  // Knopf «Animation pausieren» (bleibt beim Seitenwechsel bestehen, darum nur einmal verbinden)
  const btn = document.querySelector('[data-stage-pause]');
  paintPause();
  btn?.addEventListener('click', () => {
    paused = !paused;
    try {
      sessionStorage.setItem(PAUSE_KEY, paused ? '1' : '0');
    } catch {
      /* Speicher gesperrt: gilt dann nur für diese Seite */
    }
    paintPause();
    stage?.setMotion(!paused && !app.reduce);
    current?.refresh();
  });
  return stagePromise;
}

function smoother(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Abschnitte der aktuellen Seite an die Bühne binden. Gibt die Aufräumfunktion zurück. */
export function bind(app) {
  const els = Array.from(document.querySelectorAll('[data-cue]'));
  const hud = document.getElementById('hud');
  const hudNo = hud?.querySelector('[data-hud-no]');
  const hudName = hud?.querySelector('[data-hud-name]');
  const hudPrefix = hud?.querySelector('[data-hud-prefix]');
  const hudCue = hud?.querySelector('.hud__cue');
  const hudPause = hud?.querySelector('.hud__pause');
  const ac = new AbortController();
  const { signal } = ac;
  const state = { marks: [], runs: [], lift: -1, visible: false, hudKey: '', raf: 0, disposed: false, refresh: () => {} };
  current = state;

  const measure = () => {
    const vh = window.innerHeight;
    const sy = window.scrollY;
    state.marks = els.map((el) => {
      const r = el.getBoundingClientRect();
      const top = r.top + sy;
      const bottom = r.bottom + sy;
      const h = bottom - top;
      // Haltebereich: Hier gilt der Cue voll. Davor und danach wird überblendet.
      const m = Math.min(vh * 0.42, h * 0.46);
      const copy = el.querySelector('.scene__copy, .close__inner, :scope > .wrap');
      return { el, copy, cue: el.dataset.cue, no: el.dataset.cueNo || '', label: el.dataset.cueLabel || '', top, bottom, a: top + m, b: bottom - m };
    });
    // Zusammenhängende Bühnenabschnitte (ohne Lesefläche dazwischen) als ein Stück
    state.runs = [];
    for (const m of state.marks) {
      const last = state.runs[state.runs.length - 1];
      if (last && m.top - last.bottom < 2) last.bottom = Math.max(last.bottom, m.bottom);
      else state.runs.push({ top: m.top, bottom: m.bottom });
    }
  };

  const update = () => {
    state.raf = 0;
    if (state.disposed) return;
    const marks = state.marks;
    if (!marks.length) {
      if (state.visible) {
        state.visible = false;
        stage?.setActive(false);
      }
      hud?.classList.remove('is-on');
      return;
    }
    const vh = window.innerHeight;
    const mid = window.scrollY + vh * 0.5;
    let from = marks[0];
    let to = marks[0];
    let t = 0;
    if (mid <= marks[0].a) {
      from = to = marks[0];
    } else if (mid >= marks[marks.length - 1].b) {
      from = to = marks[marks.length - 1];
    } else {
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        if (mid >= m.a && mid <= m.b) {
          from = to = m;
          break;
        }
        const n = marks[i + 1];
        if (n && mid > m.b && mid < n.a) {
          from = m;
          to = n;
          t = smoother((mid - m.b) / Math.max(1, n.a - m.b));
          break;
        }
      }
    }
    // Ohne Bewegung (pausiert oder vom System reduziert): Standbilder, harter Wechsel statt Fahrt
    const still = paused || app.reduce;
    if (still) t = t < 0.5 ? 0 : 1;
    // Anteil innerhalb des aktiven Abschnitts (0 = oben, 1 = unten) für feine Bewegungen
    const active = t < 0.5 ? from : to;
    const local = still ? 0.5 : Math.min(1, Math.max(0, (mid - active.top) / Math.max(1, active.bottom - active.top)));
    stage?.setCue(from.cue, to.cue, t, local);

    // Ist gerade ein Abschnitt mit Bühne im Bild?
    const top = window.scrollY;
    const bottom = top + vh;
    const visible = marks.some((m) => m.bottom > top + 8 && m.top < bottom - 8);
    if (visible !== state.visible) {
      state.visible = visible;
      stage?.setActive(visible && !document.hidden);
    }
    if (hud) {
      // Die Anzeige gehört zur Bühne: Sie steht am unteren Bildrand, solange dort die Bühne zu sehen ist.
      // Schiebt sich eine Lesefläche von unten herein, wandert sie mit der Unterkante der Bühne nach oben
      // und blendet aus, sobald von der Bühne nur noch wenig zu sehen ist. So liegt sie nie über Lesetext.
      const line = bottom - 40;
      let on = false;
      let lift = 0;
      if (stage) {
        if (state.runs.some((r) => r.top < line - 28 && r.bottom > line + 28)) {
          on = true;
        } else {
          let host = null;
          for (const r of state.runs) {
            if (r.bottom <= line + 28 && r.bottom > top && (!host || r.bottom > host.bottom)) host = r;
          }
          if (host) {
            const seen = Math.min(host.bottom, bottom) - Math.max(host.top, top);
            if (seen >= Math.min(vh * 0.34, (host.bottom - host.top) * 0.6)) {
              on = true;
              lift = Math.max(0, Math.round(bottom - host.bottom));
            }
          }
        }
      }
      // Läuft gerade Text einer Szene durch die Anzeige, tritt sie so lange zurück (kein Text auf Text).
      let duckCue = false;
      let duckPause = false;
      if (on) {
        const cueBox = hudCue?.getBoundingClientRect();
        const pauseBox = hudPause?.getBoundingClientRect();
        const hit = (r, b) => b && b.width > 0 && r.top < b.bottom + 6 && r.bottom > b.top - 6 && r.left < b.right + 6 && r.right > b.left - 6;
        for (const m of marks) {
          if (!m.copy || m.bottom < top || m.top > bottom) continue;
          const r = m.copy.getBoundingClientRect();
          if (hit(r, cueBox)) duckCue = true;
          if (hit(r, pauseBox)) duckPause = true;
        }
      }
      hud.classList.toggle('duck-cue', duckCue);
      hud.classList.toggle('duck-pause', duckPause);
      hud.classList.toggle('is-on', on);
      if (on && lift !== state.lift) {
        state.lift = lift;
        hud.style.setProperty('--hud-lift', `${lift}px`);
      }
      const key = `${active.no}|${active.label}`;
      if (key !== state.hudKey) {
        state.hudKey = key;
        if (hudNo) hudNo.textContent = active.no;
        if (hudPrefix) hudPrefix.hidden = !active.no;
        if (hudName) hudName.textContent = active.label || '';
      }
    }
  };

  const request = () => {
    if (!state.raf) state.raf = requestAnimationFrame(update);
  };
  const remeasure = () => {
    measure();
    request();
  };
  state.refresh = () => {
    measure();
    update();
    stage?.setActive(state.visible && !document.hidden);
  };

  measure();
  update();

  window.addEventListener('scroll', request, { passive: true, signal });
  window.addEventListener('resize', remeasure, { passive: true, signal });
  window.addEventListener('load', remeasure, { once: true, signal });
  const ro = 'ResizeObserver' in window ? new ResizeObserver(remeasure) : null;
  ro?.observe(document.body);

  // Zeiger: Die Bühne reagiert (Fontänen neigen sich, Licht folgt). Klick oder Tipp = Wasserkanone.
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (fine) {
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (!stage || !state.visible || paused) return;
        stage.setPointer((ev.clientX / window.innerWidth) * 2 - 1, -((ev.clientY / window.innerHeight) * 2 - 1));
      },
      { passive: true, signal },
    );
  }
  document.addEventListener(
    'click',
    (ev) => {
      if (!stage || !state.visible || paused || app.reduce || ev.button !== 0) return;
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target || target.closest('a, button, input, select, textarea, summary, label, dialog, video, .embed, .panel, [data-no-burst]')) return;
      if (!target.closest('[data-cue]')) return;
      if (String(window.getSelection?.() || '').length) return;
      stage.burst((ev.clientX / window.innerWidth) * 2 - 1, -((ev.clientY / window.innerHeight) * 2 - 1));
    },
    { signal },
  );

  document.addEventListener('visibilitychange', () => stage?.setActive(!document.hidden && state.visible), { signal });

  return () => {
    state.disposed = true;
    ac.abort();
    ro?.disconnect();
    if (state.raf) cancelAnimationFrame(state.raf);
    if (current === state) current = null;
  };
}
