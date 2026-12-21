// Navigation: Hintergrund, sobald gescrollt wird, und das Menü für kleine Bildschirme.
export function setupNav() {
  const nav = document.getElementById('nav');
  const menu = document.getElementById('menu');
  const ac = new AbortController();
  const { signal } = ac;

  const onScroll = () => nav?.classList.toggle('is-solid', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true, signal });

  if (menu && typeof menu.showModal === 'function') {
    document.querySelectorAll('[data-menu-open]').forEach((btn) =>
      btn.addEventListener(
        'click',
        (ev) => {
          ev.preventDefault();
          if (!menu.open) menu.showModal();
        },
        { signal },
      ),
    );
    menu.querySelectorAll('[data-menu-close]').forEach((btn) => btn.addEventListener('click', () => menu.close(), { signal }));
    // Nach einem Klick auf ein Ziel schliesst das Menü (die Seite wechselt ohne Neuladen).
    menu.addEventListener(
      'click',
      (ev) => {
        if (ev.target instanceof Element && ev.target.closest('a[href]')) menu.close();
      },
      { signal },
    );
    // Wird das Fenster breit, braucht es das Menü nicht mehr.
    window
      .matchMedia('(min-width: 900px)')
      .addEventListener('change', (ev) => ev.matches && menu.open && menu.close(), { signal });
  }

  return () => {
    ac.abort();
    if (menu?.open) menu.close();
  };
}
