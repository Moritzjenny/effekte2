// Startseite: kleine Helfer rund um die Show. Die Show selbst steuert stage-bridge.js über
// die data-cue-Abschnitte; das Durchfahren der Texte macht CSS (siehe home.css).
export default function setupHome(app) {
  const ac = new AbortController();
  const { signal } = ac;

  // «Zur Show»: sanft zum ersten Abschnitt fahren, danach liegt der Fokus dort.
  document.querySelectorAll('[data-scroll-to]').forEach((link) => {
    link.addEventListener(
      'click',
      (ev) => {
        const id = (link.getAttribute('href') || '').replace(/^.*#/, '');
        const target = id ? document.getElementById(id) : null;
        if (!target) return;
        ev.preventDefault();
        target.scrollIntoView({ behavior: app.reduce ? 'auto' : 'smooth', block: 'start' });
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      },
      { signal },
    );
  });

  return () => ac.abort();
}
