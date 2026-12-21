// Einblendungen, gesteuert über das Attribut data-reveal:
//   data-reveal            einmal sanft einblenden, sobald das Element ins Bild kommt
//   data-reveal="fade"     nur einblenden, ohne Bewegung
//   data-reveal="lines"    grosse Überschrift: Zeile für Zeile hinter einer Kante hochfahren
//   data-reveal="words"    Text Wort für Wort aufhellen, an die Scroll-Position gekoppelt
// Kinder von [data-reveal-group] erscheinen nacheinander.
// Ohne JavaScript und bei «Bewegung reduzieren» ist alles sofort sichtbar (siehe global.css).
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

export function setupReveals(app) {
  const els = Array.from(document.querySelectorAll('[data-reveal]'));
  if (!els.length) return () => {};
  const undo = [];

  document.querySelectorAll('[data-reveal-group]').forEach((group) => {
    Array.from(group.querySelectorAll(':scope > [data-reveal], :scope > * > [data-reveal]')).forEach((el, i) => el.style.setProperty('--i', String(Math.min(i, 8))));
  });

  if (app.reduce || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-in', 'is-split'));
    return () => {};
  }

  const simple = [];
  els.forEach((el) => {
    const kind = el.dataset.reveal;
    if (kind === 'lines') {
      const split = SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'line',
        autoSplit: true,
        onSplit(self) {
          el.classList.add('is-split');
          return gsap.from(self.lines, {
            yPercent: 108,
            duration: 1.1,
            ease: 'expo.out',
            stagger: 0.08,
            delay: 0.05,
            scrollTrigger: { trigger: el, start: 'top 96%', once: true },
          });
        },
      });
      undo.push(() => split.revert());
      return;
    }
    if (kind === 'words') {
      el.classList.add('is-in');
      const split = SplitText.create(el, {
        type: 'words',
        wordsClass: 'word',
        // Wörter bleiben für Vorleseprogramme normaler Text (kein aria-label, nichts versteckt)
        aria: 'none',
        tag: 'span',
        autoSplit: true,
        onSplit(self) {
          return gsap.fromTo(
            self.words,
            { opacity: 0.22 },
            {
              opacity: 1,
              ease: 'none',
              stagger: 0.05,
              scrollTrigger: { trigger: el, start: 'top 84%', end: 'bottom 58%', scrub: 0.5 },
            },
          );
        },
      });
      undo.push(() => split.revert());
      return;
    }
    simple.push(el);
  });

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.01 },
  );
  simple.forEach((el) => io.observe(el));

  return () => {
    io.disconnect();
    undo.forEach((fn) => fn());
  };
}
