// Einstieg für alle Seiten. Läuft einmal; bei jedem Seitenwechsel (ohne Neuladen) wird
// die aktuelle Seite neu eingerichtet und die alte sauber abgebaut.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { setupNav } from './nav.js';
import { setupReveals } from './reveal.js';
import { setupCursor } from './cursor.js';
import { setupWidgets } from './widgets.js';
import * as bridge from './stage-bridge.js';

gsap.registerPlugin(ScrollTrigger, SplitText);
gsap.defaults({ ease: 'power3.out', duration: 0.9 });
ScrollTrigger.config({ ignoreMobileResize: true });

const html = document.documentElement;
const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Gemeinsamer Zustand, den die einzelnen Bausteine benutzen. */
export const app = {
  gsap,
  ScrollTrigger,
  SplitText,
  lenis: null,
  ctx: null,
  bridge,
  reduce: mqReduce.matches,
  first: true,
  ready: false,
  cleanups: [],
  /** Aufräumfunktion für die aktuelle Seite anmelden. */
  onLeave(fn) {
    if (typeof fn === 'function') this.cleanups.push(fn);
  },
  /** Zu einem Element oder einer Position scrollen (weich, wenn erlaubt). */
  scrollTo(target, opts = {}) {
    if (this.lenis) this.lenis.scrollTo(target, { offset: 0, duration: 1.2, ...opts });
    else if (typeof target === 'number') window.scrollTo({ top: target, behavior: 'auto' });
    else if (target instanceof Element) target.scrollIntoView({ block: 'start' });
  },
};

gsap.ticker.add((time) => {
  if (app.lenis) app.lenis.raf(time * 1000);
});
gsap.ticker.lagSmoothing(0);

const pageModules = {
  home: () => import('./pages/home.js'),
};

async function initPage({ introDelay = 0 } = {}) {
  if (app.ready) return;
  app.ready = true;
  app.reduce = mqReduce.matches;
  html.classList.add('js');

  if (!app.reduce) {
    app.lenis = new Lenis({
      lerp: 0.11,
      wheelMultiplier: 1,
      anchors: { offset: -72 },
      autoRaf: false,
    });
    app.lenis.on('scroll', ScrollTrigger.update);
  }

  app.ctx = gsap.context(() => {});
  app.onLeave(setupNav(app));
  app.onLeave(setupWidgets(app));
  app.ctx.add(() => setupReveals(app, { introDelay }));

  const loadPage = pageModules[document.body.dataset.page];
  if (loadPage) {
    try {
      const mod = await loadPage();
      if (app.ready && mod.default) app.ctx.add(() => app.onLeave(mod.default(app, { introDelay })));
    } catch (err) {
      console.error('[effekte] Seitenskript konnte nicht geladen werden', err);
    }
  }

  app.onLeave(bridge.bind(app));

  html.classList.add('is-ready');
  html.classList.remove('is-swapping');
  ScrollTrigger.refresh();
}

function destroyPage() {
  if (!app.ready) return;
  app.ready = false;
  for (const fn of app.cleanups.splice(0)) {
    try {
      fn();
    } catch (err) {
      console.error('[effekte] Aufräumen fehlgeschlagen', err);
    }
  }
  if (app.ctx) {
    app.ctx.revert();
    app.ctx = null;
  }
  ScrollTrigger.getAll().forEach((t) => t.kill());
  if (app.lenis) {
    app.lenis.destroy();
    app.lenis = null;
  }
}

/* ---------- Erster Aufruf: Ladeanzeige, dann Licht an ---------- */

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function boot() {
  setupCursor(app);
  const loader = document.getElementById('loader');
  const bar = loader?.querySelector('[data-loader-bar]');
  const pct = loader?.querySelector('[data-loader-pct]');
  const label = loader?.querySelector('[data-loader-label]');
  const showLoader = html.classList.contains('is-loading') && loader && !app.reduce;

  const progress = { v: 0 };
  const paint = () => {
    if (bar) bar.style.transform = `scaleX(${progress.v})`;
    if (pct) pct.textContent = String(Math.round(progress.v * 100)).padStart(3, '0');
  };
  let creep = null;
  if (showLoader) creep = gsap.to(progress, { v: 0.82, duration: 2.6, ease: 'power2.out', onUpdate: paint });

  const fonts = document.fonts?.ready ?? Promise.resolve();
  const stage = bridge.start(app);
  // Die Bühne bekommt etwas Zeit; dauert es länger, geht es ohne sie los und sie blendet später ein.
  await Promise.race([Promise.all([fonts, stage]), wait(showLoader ? 4200 : 900)]);

  if (showLoader) {
    creep?.kill();
    if (label) label.textContent = 'Licht an';
    await gsap.to(progress, { v: 1, duration: 0.45, ease: 'power2.inOut', onUpdate: paint });
  }

  await initPage({ introDelay: showLoader ? 0.55 : 0.1 });
  app.first = false;

  if (showLoader) {
    await gsap.to(loader, { opacity: 0, duration: 0.7, ease: 'power2.inOut' });
  }
  html.classList.remove('is-loading');
  if (loader) loader.remove();
}

/* ---------- Seitenwechsel ohne Neuladen ---------- */

document.addEventListener('astro:before-preparation', (ev) => {
  if (app.reduce) return;
  const load = ev.loader;
  ev.loader = async () => {
    const page = document.getElementById('page');
    const out = page ? gsap.to(page, { opacity: 0, duration: 0.3, ease: 'power2.in', overwrite: true }) : null;
    await Promise.all([load(), out]);
  };
});

let swapped = false;

document.addEventListener('astro:before-swap', () => {
  swapped = true;
  destroyPage();
});

document.addEventListener('astro:after-swap', () => {
  // Die Klassen am <html> gehen beim Tausch verloren: wieder setzen, bevor gezeichnet wird.
  html.classList.remove('no-js');
  html.classList.add('js');
  if (!app.reduce) html.classList.add('is-swapping');
  if (bridge.isUnavailable()) html.classList.add('no-stage');
  document.getElementById('loader')?.remove();
});

document.addEventListener('astro:page-load', async () => {
  if (!swapped) return; // der erste Aufruf läuft über boot()
  swapped = false;
  await initPage({ introDelay: 0.12 });
  const page = document.getElementById('page');
  if (page && !app.reduce) {
    gsap.fromTo(page, { opacity: 0 }, { opacity: 1, duration: 0.55, ease: 'power2.out', clearProps: 'opacity' });
  }
});

mqReduce.addEventListener?.('change', () => window.location.reload());

boot().catch((err) => {
  console.error('[effekte] Start fehlgeschlagen', err);
  html.classList.add('is-ready');
  html.classList.remove('is-loading', 'is-swapping');
});
