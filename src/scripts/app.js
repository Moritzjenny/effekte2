// Einstieg für alle Seiten. Läuft einmal; bei jedem Seitenwechsel (ohne Neuladen) wird die
// aktuelle Seite neu eingerichtet und die alte sauber abgebaut.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { setupNav } from './nav.js';
import { setupReveals } from './reveal.js';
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
  bridge,
  reduce: mqReduce.matches,
  ready: false,
  cleanups: [],
  /** Aufräumfunktion für die aktuelle Seite anmelden. */
  onLeave(fn) {
    if (typeof fn === 'function') this.cleanups.push(fn);
  },
};

// Skripte einzelner Seiten (werden nur dort geladen)
const pageModules = {
  home: () => import('./pages/home.js'),
};

async function initPage() {
  if (app.ready) return;
  app.ready = true;
  app.reduce = mqReduce.matches;
  html.classList.remove('no-js');
  html.classList.add('js');
  if (bridge.isUnavailable()) html.classList.add('no-stage');

  app.onLeave(setupNav(app));
  app.onLeave(setupWidgets(app));
  app.onLeave(setupReveals(app));
  app.onLeave(bridge.bind(app));

  const loadPage = pageModules[document.body.dataset.page];
  if (loadPage) {
    try {
      const mod = await loadPage();
      if (app.ready && mod.default) app.onLeave(mod.default(app));
    } catch (err) {
      console.error('[effekte] Seitenskript konnte nicht geladen werden', err);
    }
  }
  window.__effekteReady = true;
  ScrollTrigger.refresh();
}

function destroyPage() {
  if (!app.ready) return;
  app.ready = false;
  for (const fn of app.cleanups.splice(0).reverse()) {
    try {
      fn();
    } catch (err) {
      console.error('[effekte] Aufräumen fehlgeschlagen', err);
    }
  }
  ScrollTrigger.getAll().forEach((t) => t.kill());
}

document.addEventListener('astro:before-swap', destroyPage);
document.addEventListener('astro:after-swap', () => {
  // Die Klassen am <html> gehen beim Tausch verloren: wieder setzen, bevor gezeichnet wird.
  html.classList.remove('no-js');
  html.classList.add('js');
  if (bridge.isUnavailable()) html.classList.add('no-stage');
});
document.addEventListener('astro:page-load', () => {
  initPage().catch((err) => {
    console.error('[effekte] Start fehlgeschlagen', err);
    html.classList.add('reveal-all');
  });
});
mqReduce.addEventListener?.('change', () => window.location.reload());

// Die 3D-Bühne lädt erst, wenn die Seite steht: Text und Bilder haben Vorrang.
const startStage = () => bridge.start(app);
if (document.readyState === 'complete') setTimeout(startStage, 60);
else window.addEventListener('load', () => setTimeout(startStage, 60), { once: true });
