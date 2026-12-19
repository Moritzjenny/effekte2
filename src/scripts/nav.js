// Kopfzeile: wird beim Scrollen kompakt und blendet beim Abwärtsscrollen aus.
// Dazu das Vollbild-Menü für schmale Bildschirme und der Lesefortschritt.

export function setupNav(app) {
  const nav = document.querySelector('[data-nav]');
  const menu = document.querySelector('[data-menu]');
  const openBtn = document.querySelector('[data-menu-open]');
  const closeBtn = document.querySelector('[data-menu-close]');
  const progress = document.getElementById('progress');
  if (!nav) return () => {};

  const ac = new AbortController();
  const { signal } = ac;
  let last = window.scrollY;
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    nav.classList.toggle('is-solid', y > 24);
    if (Math.abs(y - last) > 8) {
      const down = y > last && y > 420;
      nav.classList.toggle('is-hidden', down && !nav.contains(document.activeElement));
      last = y;
    }
    if (progress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.setProperty('--p', max > 0 ? Math.min(1, Math.max(0, y / max)).toFixed(4) : '0');
    }
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true, signal });
  window.addEventListener('resize', onScroll, { passive: true, signal });
  nav.addEventListener('focusin', () => nav.classList.remove('is-hidden'), { signal });
  update();

  let closeTimer = 0;
  const open = () => {
    if (!menu || menu.open) return;
    clearTimeout(closeTimer);
    menu.showModal();
    app.lenis?.stop();
    openBtn?.setAttribute('aria-expanded', 'true');
    // Ein Bild warten, damit der Übergang startet.
    requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
  };
  const close = (instant = false) => {
    if (!menu || !menu.open) return;
    menu.classList.remove('is-open');
    openBtn?.setAttribute('aria-expanded', 'false');
    app.lenis?.start();
    clearTimeout(closeTimer);
    if (instant || app.reduce) menu.close();
    else closeTimer = window.setTimeout(() => menu.open && menu.close(), 520);
  };

  openBtn?.addEventListener('click', open, { signal });
  closeBtn?.addEventListener('click', () => close(), { signal });
  menu?.addEventListener(
    'cancel',
    (ev) => {
      ev.preventDefault();
      close();
    },
    { signal },
  );
  menu?.addEventListener(
    'click',
    (ev) => {
      if (ev.target.closest('a')) close(true);
    },
    { signal },
  );
  // Wird das Fenster breit, braucht es das Menü nicht mehr.
  const mq = window.matchMedia('(min-width: 1020px)');
  mq.addEventListener('change', () => mq.matches && close(true), { signal });

  return () => {
    ac.abort();
    clearTimeout(closeTimer);
    if (menu?.open) menu.close();
  };
}
