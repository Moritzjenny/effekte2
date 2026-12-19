// Zeiger als kleiner Verfolgerscheinwerfer (nur mit Maus). Der normale Mauszeiger bleibt sichtbar.
// Elemente mit data-cursor-label="Ansehen" zeigen ein Wort im Lichtkreis.
// Elemente mit der Klasse .spot bekommen einen Lichtkegel an der Zeigerposition (--mx / --my).
import { gsap } from 'gsap';

let started = false;

export function setupCursor(app) {
  if (started) return;
  started = true;
  const el = document.getElementById('cursor');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!el || !fine.matches) return;

  const label = el.querySelector('[data-cursor-label]');
  const xTo = gsap.quickTo(el, 'x', { duration: app.reduce ? 0 : 0.35, ease: 'power3' });
  const yTo = gsap.quickTo(el, 'y', { duration: app.reduce ? 0 : 0.35, ease: 'power3' });
  let spot = null;

  window.addEventListener(
    'pointermove',
    (ev) => {
      if (ev.pointerType !== 'mouse') return;
      xTo(ev.clientX);
      yTo(ev.clientY);
      el.classList.add('is-on');

      const target = ev.target instanceof Element ? ev.target : null;
      const labelled = target?.closest('[data-cursor-label]');
      const link = target?.closest('a, button, summary, label, [role="button"], input, select, textarea');
      el.classList.toggle('is-label', Boolean(labelled));
      el.classList.toggle('is-link', Boolean(link) && !labelled);
      if (labelled && label && label.textContent !== labelled.dataset.cursorLabel) {
        label.textContent = labelled.dataset.cursorLabel;
      }

      const nextSpot = target?.closest('.spot') ?? null;
      if (nextSpot) {
        const r = nextSpot.getBoundingClientRect();
        nextSpot.style.setProperty('--mx', `${ev.clientX - r.left}px`);
        nextSpot.style.setProperty('--my', `${ev.clientY - r.top}px`);
      }
      spot = nextSpot;
    },
    { passive: true },
  );
  window.addEventListener('pointerdown', () => el.classList.add('is-down'), { passive: true });
  window.addEventListener('pointerup', () => el.classList.remove('is-down'), { passive: true });
  document.addEventListener('pointerleave', () => el.classList.remove('is-on'));
  document.addEventListener('astro:after-swap', () => el.classList.remove('is-label', 'is-link'));
  void spot;
}
