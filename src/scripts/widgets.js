// Kleine Bausteine, die auf mehreren Seiten vorkommen. Alle werden über data-Attribute im
// HTML eingeschaltet und beim Seitenwechsel wieder abgebaut.
//   data-embed            YouTube / Karte: lädt erst nach Klick (vorher keine Verbindung nach aussen)
//   data-rail             Bildreihe zum Wischen: Pfeile
//   a[data-lightbox]      Bild gross ansehen (Gruppe = Wert des Attributs)
//   data-film             Film spielt nur, solange er sichtbar ist; Knopf zum Anhalten
//   data-request-form     Anfrageformular (ohne Server: bereitet eine E-Mail vor)
//   data-copy="Text"      Text in die Zwischenablage kopieren

const ICON = {
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  prev: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  next: '<path d="M4 12h15M13 6l6 6-6 6"/>',
};
const svg = (name) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

export function setupWidgets(app) {
  const ac = new AbortController();
  const { signal } = ac;
  const undo = [];

  /* ---------- Eingebettetes erst nach Klick laden ---------- */
  document.querySelectorAll('[data-embed]').forEach((box) => {
    const btn = box.querySelector('[data-embed-load]');
    btn?.addEventListener(
      'click',
      () => {
        const frame = document.createElement('iframe');
        frame.src = box.dataset.src;
        frame.title = box.dataset.title || 'Eingebetteter Inhalt';
        frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.loading = 'lazy';
        btn.replaceWith(frame);
        frame.focus?.();
      },
      { signal },
    );
  });

  /* ---------- Bildreihe: Pfeile ---------- */
  document.querySelectorAll('[data-rail]').forEach((rail) => {
    const track = rail.querySelector('[data-rail-track]');
    const prev = rail.querySelector('[data-rail-prev]');
    const next = rail.querySelector('[data-rail-next]');
    if (!track || !prev || !next) return;
    const step = () => {
      const item = track.querySelector(':scope > *');
      return item ? item.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || '16') : track.clientWidth * 0.8;
    };
    const sync = () => {
      prev.disabled = track.scrollLeft < 8;
      next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 8;
    };
    const smooth = app.reduce ? 'auto' : 'smooth';
    prev.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: smooth }), { signal });
    next.addEventListener('click', () => track.scrollBy({ left: step(), behavior: smooth }), { signal });
    track.addEventListener('scroll', sync, { passive: true, signal });
    window.addEventListener('resize', sync, { passive: true, signal });
    sync();
  });

  /* ---------- Bild gross ansehen ---------- */
  const links = Array.from(document.querySelectorAll('a[data-lightbox]'));
  if (links.length && typeof HTMLDialogElement !== 'undefined') {
    let dialog = null;
    let group = [];
    let index = 0;
    let opener = null;

    const build = () => {
      dialog = document.createElement('dialog');
      dialog.className = 'lightbox';
      dialog.setAttribute('aria-label', 'Bild in gross');
      dialog.innerHTML = `
        <div class="lightbox__stage"><img alt="" /></div>
        <button class="iconbtn lightbox__close" type="button" data-lb-close aria-label="Schliessen">${svg('close')}</button>
        <button class="iconbtn lightbox__prev" type="button" data-lb-prev aria-label="Vorheriges Bild">${svg('prev')}</button>
        <button class="iconbtn lightbox__next" type="button" data-lb-next aria-label="Nächstes Bild">${svg('next')}</button>
        <p class="lightbox__bar" aria-live="polite"><span data-lb-text></span><span class="mono" data-lb-count></span></p>`;
      document.body.append(dialog);
      dialog.querySelector('[data-lb-close]').addEventListener('click', () => dialog.close());
      dialog.querySelector('[data-lb-prev]').addEventListener('click', () => show(index - 1));
      dialog.querySelector('[data-lb-next]').addEventListener('click', () => show(index + 1));
      dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog || (ev.target instanceof Element && ev.target.classList.contains('lightbox__stage'))) dialog.close();
      });
      dialog.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowLeft') show(index - 1);
        if (ev.key === 'ArrowRight') show(index + 1);
      });
      let startX = null;
      dialog.addEventListener('pointerdown', (ev) => (startX = ev.clientX));
      dialog.addEventListener('pointerup', (ev) => {
        if (startX === null) return;
        const dx = ev.clientX - startX;
        startX = null;
        if (Math.abs(dx) > 56) show(index + (dx < 0 ? 1 : -1));
      });
      dialog.addEventListener('close', () => {
        opener?.focus({ preventScroll: true });
        opener = null;
      });
    };

    const show = (i) => {
      if (!group.length) return;
      index = (i + group.length) % group.length;
      const link = group[index];
      const img = dialog.querySelector('img');
      const thumb = link.querySelector('img');
      // Passende Grösse für den Bildschirm (die Vorschau kennt alle Breiten), sonst die grosse Datei
      img.removeAttribute('srcset');
      img.src = link.href;
      if (thumb?.srcset) {
        img.sizes = '100vw';
        img.srcset = thumb.srcset;
      }
      img.alt = thumb?.alt || '';
      dialog.querySelector('[data-lb-text]').textContent = link.dataset.caption || '';
      dialog.querySelector('[data-lb-count]').textContent = `${index + 1} / ${group.length}`;
      const many = group.length > 1;
      dialog.querySelector('[data-lb-prev]').hidden = !many;
      dialog.querySelector('[data-lb-next]').hidden = !many;
    };

    links.forEach((link) =>
      link.addEventListener(
        'click',
        (ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
          ev.preventDefault();
          if (!dialog) build();
          group = links.filter((l) => l.dataset.lightbox === link.dataset.lightbox);
          opener = link;
          show(group.indexOf(link));
          dialog.showModal();
        },
        { signal },
      ),
    );
    undo.push(() => {
      if (dialog?.open) dialog.close();
      dialog?.remove();
    });
  }

  /* ---------- Film ---------- */
  document.querySelectorAll('[data-film]').forEach((film) => {
    const video = film.querySelector('video');
    const toggle = film.querySelector('[data-film-toggle]');
    if (!video) return;
    let wanted = !app.reduce && navigator.connection?.saveData !== true; // darf der Film von sich aus laufen?
    let inView = false;
    const sync = () => {
      if (wanted && inView) video.play().catch(() => {});
      else video.pause();
      if (toggle) toggle.dataset.state = wanted ? 'playing' : 'paused';
    };
    toggle?.addEventListener(
      'click',
      () => {
        wanted = !wanted;
        sync();
      },
      { signal },
    );
    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        sync();
      },
      { threshold: 0.35 },
    );
    io.observe(video);
    // Titelbild des Films erst laden, wenn der Film in die Nähe kommt
    if (video.dataset.poster) {
      const near = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          video.poster = video.dataset.poster;
          near.disconnect();
        },
        { rootMargin: '1200px 0px' },
      );
      near.observe(video);
      undo.push(() => near.disconnect());
    }
    sync();
    undo.push(() => {
      io.disconnect();
      video.pause();
    });
  });

  /* ---------- In die Zwischenablage ---------- */
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const label = btn.querySelector('[data-copy-label]') || btn;
    const before = label.textContent;
    btn.addEventListener(
      'click',
      async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          label.textContent = 'Kopiert';
        } catch {
          label.textContent = btn.dataset.copy;
        }
        setTimeout(() => (label.textContent = before), 2200);
      },
      { signal },
    );
  });

  /* ---------- Anfrageformular ---------- */
  // Diese Vorschau hat keinen Server. Das Formular bereitet darum eine E-Mail vor und sagt das
  // auch so: Es gibt keine Erfolgsmeldung, bevor wirklich etwas gesendet wurde.
  document.querySelectorAll('[data-request-form]').forEach((form) => {
    const status = form.querySelector('[data-form-status]');
    const done = form.parentElement?.querySelector('[data-form-done]');
    const fields = Array.from(form.querySelectorAll('[data-field]'));

    // Kommt jemand von einer Leistungsseite, ist das Interesse schon gewählt (?interesse=Wassereffekte).
    try {
      const want = new URLSearchParams(window.location.search).get('interesse');
      const select = form.querySelector('select[name="type"]');
      const match = want && select ? Array.from(select.options).find((o) => o.value.toLowerCase() === want.toLowerCase()) : null;
      if (match) select.value = match.value;
    } catch {
      /* Adresse nicht lesbar: dann bleibt die Auswahl leer */
    }

    const check = (wrap) => {
      const input = wrap.querySelector('input, select, textarea');
      const out = wrap.querySelector('[data-field-error]');
      if (!input) return true;
      const empty = !input.value.trim();
      let message = '';
      if (input.required && empty) message = wrap.dataset.error || 'Bitte füllen Sie dieses Feld aus';
      else if (input.type === 'email' && !empty && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) message = 'Bitte eine gültige E-Mail-Adresse angeben.';
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (out) {
        out.textContent = message;
        out.hidden = !message;
      }
      return !message;
    };

    fields.forEach((wrap) => {
      const input = wrap.querySelector('input, select, textarea');
      input?.addEventListener('blur', () => input.value.trim() && check(wrap), { signal });
      input?.addEventListener('input', () => input.getAttribute('aria-invalid') === 'true' && check(wrap), { signal });
    });

    form.addEventListener(
      'submit',
      (ev) => {
        ev.preventDefault();
        const bad = fields.filter((wrap) => !check(wrap));
        if (bad.length) {
          if (status) status.textContent = form.dataset.missing || 'Bitte prüfen Sie die markierten Felder.';
          bad[0].querySelector('input, select, textarea')?.focus();
          return;
        }
        if (status) status.textContent = '';
        const data = new FormData(form);
        const get = (name) => String(data.get(name) || '').trim();
        const lines = [
          `Interesse: ${get('type')}`,
          `Vorname: ${get('firstName')}`,
          `Name: ${get('name')}`,
          `E-Mail: ${get('mail')}`,
          `Telefon: ${get('phone')}`,
          '',
          get('message'),
        ];
        const to = form.dataset.to || 'info@effekte.ch';
        const href = `mailto:${to}?subject=${encodeURIComponent(`Anfrage: ${get('type')}`)}&body=${encodeURIComponent(lines.join('\n'))}`;
        if (done) {
          const link = done.querySelector('[data-form-mailto]');
          if (link) link.href = href;
          done.hidden = false;
          done.focus({ preventScroll: true });
          done.scrollIntoView({ block: 'nearest', behavior: app.reduce ? 'auto' : 'smooth' });
        }
        window.location.href = href;
      },
      { signal },
    );
  });

  return () => {
    ac.abort();
    undo.forEach((fn) => fn());
  };
}
