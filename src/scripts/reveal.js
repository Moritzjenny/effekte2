// Einblendungen beim Scrollen, gesteuert über das Attribut data-reveal:
//   data-reveal            sanft von unten einblenden
//   data-reveal="lines"    Überschrift Zeile für Zeile hinter einer Maske hochfahren
//   data-reveal="words"    Text Wort für Wort aufhellen, an die Scroll-Position gekoppelt
//   data-reveal="clip"     Bild von unten aufdecken, dabei leicht herauszoomen
//   data-reveal="stagger"  direkte Kinder nacheinander einblenden
//   data-reveal="fade"     nur einblenden, ohne Bewegung
// Zusätze: data-reveal-delay="0.2" (Sekunden), data-reveal-start="top 80%".
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

export function setupReveals(app, { introDelay = 0 } = {}) {
  const els = gsap.utils.toArray('[data-reveal]');
  if (!els.length) return;

  if (app.reduce) {
    gsap.set(els, { opacity: 1 });
    return;
  }

  // Was beim Start schon im Bild ist, wartet kurz (Ladeanzeige bzw. Seitenwechsel).
  const born = performance.now();
  const lead = () => (performance.now() - born < 250 ? introDelay : 0);

  els.forEach((el) => {
    const kind = el.dataset.reveal || 'up';
    const delay = parseFloat(el.dataset.revealDelay || '0') || 0;
    const start = el.dataset.revealStart || 'top 90%';
    const trigger = el.closest('[data-reveal-trigger]') || el;
    const once = { trigger, start, once: true };

    if (kind === 'lines') {
      gsap.set(el, { opacity: 1 });
      SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'line',
        autoSplit: true,
        onSplit(self) {
          return gsap.from(self.lines, {
            yPercent: 112,
            duration: 1.15,
            ease: 'expo.out',
            stagger: 0.09,
            delay: delay + lead(),
            scrollTrigger: once,
          });
        },
      });
      return;
    }

    if (kind === 'words') {
      gsap.set(el, { opacity: 1 });
      SplitText.create(el, {
        type: 'words',
        wordsClass: 'word',
        autoSplit: true,
        onSplit(self) {
          return gsap.fromTo(
            self.words,
            { opacity: 0.14 },
            {
              opacity: 1,
              ease: 'none',
              stagger: 0.06,
              scrollTrigger: {
                trigger: el,
                start: el.dataset.revealStart || 'top 82%',
                end: el.dataset.revealEnd || 'bottom 52%',
                scrub: 0.6,
              },
            },
          );
        },
      });
      return;
    }

    if (kind === 'clip') {
      const inner = el.querySelector('img, video, picture');
      gsap.set(el, { opacity: 1 });
      const tl = gsap.timeline({ scrollTrigger: once, delay: delay + lead() });
      tl.fromTo(
        el,
        { clipPath: 'inset(100% 0% 0% 0%)' },
        { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.3, ease: 'expo.out', clearProps: 'clipPath' },
        0,
      );
      if (inner) tl.fromTo(inner, { scale: 1.22 }, { scale: 1, duration: 1.7, ease: 'expo.out', clearProps: 'transform' }, 0);
      return;
    }

    if (kind === 'stagger') {
      gsap.set(el, { opacity: 1 });
      gsap.from(el.children, {
        opacity: 0,
        y: 34,
        duration: 0.95,
        stagger: parseFloat(el.dataset.revealStagger || '0.08'),
        delay: delay + lead(),
        scrollTrigger: once,
        clearProps: 'transform,opacity',
      });
      return;
    }

    if (kind === 'fade') {
      gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 1.1, ease: 'power2.out', delay: delay + lead(), scrollTrigger: once });
      return;
    }

    gsap.fromTo(
      el,
      { opacity: 0, y: 36 },
      { opacity: 1, y: 0, duration: 1, delay: delay + lead(), scrollTrigger: once, clearProps: 'transform' },
    );
  });

  // Bilder mit leichter Tiefenwirkung: data-parallax="0.12" (Anteil der Elementhöhe).
  gsap.utils.toArray('[data-parallax]').forEach((el) => {
    const amount = parseFloat(el.dataset.parallax || '0.1') || 0.1;
    gsap.fromTo(
      el,
      { yPercent: -amount * 100 },
      {
        yPercent: amount * 100,
        ease: 'none',
        scrollTrigger: { trigger: el.parentElement || el, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });

  return () => ScrollTrigger.refresh();
}
