// Kleine Bausteine, die auf mehreren Seiten vorkommen. Alle werden über data-Attribute
// im HTML eingeschaltet und beim Seitenwechsel wieder abgebaut.
//   data-magnetic            Knopf wird leicht vom Zeiger angezogen
//   data-count="60"          Zahl zählt hoch, sobald sie ins Bild kommt
//   data-embed               YouTube / Karte: lädt erst nach Klick (kein Cookie vorher)
//   data-slider              Bildreihe zum Wischen, mit Pfeilen
//   data-lightbox            Bild gross ansehen (Gruppe = Wert des Attributs)
//   data-inview-video        Video spielt nur, solange es sichtbar ist
//   data-request-form        Anfrageformular (ohne Server: öffnet das Mailprogramm)
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function setupWidgets(app) {
  const ac = new AbortController();
  const { signal } = ac;
  const undo = [];
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Magnetische Knöpfe ---------- */
  if (fine && !app.reduce) {
    document.querySelectorAll('[data-magnetic]').forEach((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.45)' });
      el.addEventListener(
        'pointermove',
        (ev) => {
          const r = el.getBoundingClientRect();
          xTo((ev.clientX - (r.left + r.width / 2)) * 0.28);
          yTo((ev.clientY - (r.top + r.height / 2)) * 0.36);
        },
        { signal },
      );
      el.addEventListener(
        'pointerleave',
        () => {
          xTo(0);
          yTo(0);
        },
        { signal },
      );
    });
  }

  /* ---------- Zahlen hochzählen ---------- */
  document.querySelectorAll('[data-count]').forEach((el) => {
    const end = parseFloat(el.dataset.count);
    if (!Number.isFinite(end) || app.reduce) return;
    const decimals = (el.dataset.count.split('.')[1] || '').length;
    const obj = { v: 0 };
    el.textContent = (0).toFixed(decimals);
    const tween = gsap.to(obj, {
      v: end,
      duration: 1.8,
      ease: 'power2.out',
      onUpdate: () => (el.textContent = obj.v.toFixed(decimals)),
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
    });
    undo.push(() => {
      tween.scrollTrigger?.kill();
      tween.kill();
      el.textContent = end.toFixed(decimals);
    });
  });

  /* ---------- Eingebettete Inhalte erst nach Klick laden ---------- */
  document.querySelectorAll('[data-embed]').forEach((box) => {
    const btn = box.querySelector('button');
    if (!btn) return;
    btn.addEventListener(
      'click',
      () => {
        const frame = document.createElement('iframe');
        frame.src = box.dataset.src;
        frame.title = box.dataset.title || 'Eingebetteter Inhalt';
        frame.loading = 'eager';
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        frame.allowFullscreen = true;
        box.replaceChildren(frame);
        box.classList.add('is-loaded');
      },
      { signal },
    );
  });

  /* ---------- Bildreihe zum Wischen ---------- */
  document.querySelectorAll('[data-slider]').forEach((slider) => {
    const track = slider.querySelector('[data-slider-track]');
    if (!track) return;
    const prev = slider.querySelector('[data-slider-prev]');
    const next = slider.querySelector('[data-slider-next]');
    const count = slider.querySelector('[data-slider-count]');
    const items = () => Array.from(track.children);
    const step = () => {
      const first = items()[0];
      if (!first) return track.clientWidth;
      const gap = parseFloat(getComputedStyle(track).columnGap || '0') || 0;
      return first.getBoundingClientRect().width + gap;
    };
    const sync = () => {
      const max = track.scrollWidth - track.clientWidth - 2;
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max;
      if (count) {
        const i = Math.min(items().length, Math.round(track.scrollLeft / step()) + 1);
        count.textContent = `${String(i).padStart(2, '0')} / ${String(items().length).padStart(2, '0')}`;
      }
    };
    const go = (dir) => track.scrollBy({ left: dir * step(), behavior: app.reduce ? 'auto' : 'smooth' });
    prev?.addEventListener('click', () => go(-1), { signal });
    next?.addEventListener('click', () => go(1), { signal });
    track.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true, signal });
    window.addEventListener('resize', sync, { passive: true, signal });
    track.addEventListener(
      'keydown',
      (ev) => {
        if (ev.key === 'ArrowRight') go(1);
        if (ev.key === 'ArrowLeft') go(-1);
      },
      { signal },
    );

    // Mit der Maus ziehen
    let drag = null;
    track.addEventListener(
      'pointerdown',
      (ev) => {
        if (ev.pointerType !== 'mouse' || ev.button !== 0) return;
        drag = { x: ev.clientX, left: track.scrollLeft, moved: false };
      },
      { signal },
    );
    window.addEventListener(
      'pointermove',
      (ev) => {
        if (!drag) return;
        const dx = ev.clientX - drag.x;
        if (Math.abs(dx) > 5 && !drag.moved) {
          drag.moved = true;
          track.classList.add('is-dragging');
        }
        if (drag.moved) track.scrollLeft = drag.left - dx;
      },
      { signal },
    );
    const endDrag = () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) {
        // Klick nach dem Ziehen unterdrücken, dann wieder einrasten lassen.
        track.addEventListener('click', (ev) => ev.preventDefault(), { capture: true, once: true, signal });
        setTimeout(() => track.classList.remove('is-dragging'), 60);
      }
    };
    window.addEventListener('pointerup', endDrag, { signal });
    window.addEventListener('pointercancel', endDrag, { signal });
    sync();
  });

  /* ---------- Bilder gross ansehen ---------- */
  const lightLinks = Array.from(document.querySelectorAll('a[data-lightbox]'));
  if (lightLinks.length) {
    let dialog = null;
    let group = [];
    let index = 0;
    const build = () => {
      dialog = document.createElement('dialog');
      dialog.className = 'lightbox';
      dialog.setAttribute('aria-label', 'Bild in gross');
      dialog.innerHTML = `
        <div class="lightbox__stage"><img alt="" decoding="async" /></div>
        <p class="lightbox__caption mono"><span data-lb-count></span><span data-lb-text></span></p>
        <button class="lightbox__btn lightbox__close" type="button" aria-label="Schliessen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        <button class="lightbox__btn lightbox__prev" type="button" aria-label="Vorheriges Bild"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5M11 6l-6 6 6 6"/></svg></button>
        <button class="lightbox__btn lightbox__next" type="button" aria-label="Nächstes Bild"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg></button>`;
      document.body.append(dialog);
      dialog.querySelector('.lightbox__close').addEventListener('click', () => dialog.close());
      dialog.querySelector('.lightbox__prev').addEventListener('click', () => show(index - 1));
      dialog.querySelector('.lightbox__next').addEventListener('click', () => show(index + 1));
      dialog.addEventListener('click', (ev) => {
        if (ev.target === dialog || ev.target.classList.contains('lightbox__stage')) dialog.close();
      });
      dialog.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight') show(index + 1);
        if (ev.key === 'ArrowLeft') show(index - 1);
      });
      let sx = null;
      dialog.addEventListener('touchstart', (ev) => (sx = ev.touches[0].clientX), { passive: true });
      dialog.addEventListener(
        'touchend',
        (ev) => {
          if (sx === null) return;
          const dx = ev.changedTouches[0].clientX - sx;
          sx = null;
          if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
        },
        { passive: true },
      );
      dialog.addEventListener('close', () => app.lenis?.start());
    };
    const show = (i) => {
      index = (i + group.length) % group.length;
      const link = group[index];
      const img = dialog.querySelector('img');
      img.src = link.href;
      img.alt = link.dataset.alt || link.querySelector('img')?.alt || '';
      dialog.querySelector('[data-lb-count]').textContent =
        group.length > 1 ? `${String(index + 1).padStart(2, '0')} / ${String(group.length).padStart(2, '0')}` : '';
      dialog.querySelector('[data-lb-text]').textContent = link.dataset.caption || '';
      dialog.classList.toggle('is-single', group.length < 2);
    };
    lightLinks.forEach((link) => {
      link.addEventListener(
        'click',
        (ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
          ev.preventDefault();
          if (!dialog) build();
          const name = link.dataset.lightbox;
          group = name ? lightLinks.filter((l) => l.dataset.lightbox === name) : [link];
          show(group.indexOf(link));
          dialog.showModal();
          app.lenis?.stop();
        },
        { signal },
      );
    });
    undo.push(() => {
      if (dialog?.open) dialog.close();
      dialog?.remove();
    });
  }

  /* ---------- Videos nur abspielen, wenn sichtbar ---------- */
  const videos = Array.from(document.querySelectorAll('video[data-inview-video]'));
  if (videos.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target;
          if (entry.isIntersecting && !app.reduce && v.dataset.userPaused !== '1') v.play().catch(() => {});
          else v.pause();
        });
      },
      { threshold: 0.2 },
    );
    videos.forEach((v) => io.observe(v));
    undo.push(() => io.disconnect());
  }

  /* ---------- Anfrageformular ---------- */
  document.querySelectorAll('[data-request-form]').forEach((form) => {
    const status = form.querySelector('[data-form-status]');
    const done = form.querySelector('[data-form-done]');
    const fields = Array.from(form.querySelectorAll('[data-field]'));
    const message = (input) => {
      const v = input.value.trim();
      if (input.required && !v) return input.dataset.required || 'Bitte füllen Sie dieses Feld aus.';
      if (input.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Bitte eine gültige E-Mail-Adresse angeben.';
      return '';
    };
    const check = (wrap) => {
      const input = wrap.querySelector('input, select, textarea');
      const out = wrap.querySelector('[data-field-error]');
      const msg = message(input);
      wrap.classList.toggle('is-invalid', Boolean(msg));
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (out) out.textContent = msg;
      return !msg;
    };
    fields.forEach((wrap) => {
      const input = wrap.querySelector('input, select, textarea');
      input.addEventListener('blur', () => check(wrap), { signal });
      input.addEventListener('input', () => wrap.classList.contains('is-invalid') && check(wrap), { signal });
      input.addEventListener('change', () => check(wrap), { signal });
    });
    form.addEventListener(
      'submit',
      (ev) => {
        ev.preventDefault();
        const ok = fields.map(check).every(Boolean);
        if (!ok) {
          if (status) status.textContent = 'Bitte füllen Sie alle Pflichtfelder aus.';
          form.querySelector('.is-invalid input, .is-invalid select, .is-invalid textarea')?.focus();
          return;
        }
        if (status) status.textContent = '';
        const data = new FormData(form);
        if (data.get('website')) return; // Spam-Falle
        const get = (k) => String(data.get(k) || '').trim();
        const subject = `Neue Auftragsanfrage: ${get('interest')} – ${get('firstName')} ${get('lastName')}`;
        const body = [
          'Neue Auftragsanfrage über effekte.ch',
          '',
          `Interesse: ${get('interest')}`,
          `Name: ${get('firstName')} ${get('lastName')}`,
          `E-Mail: ${get('email')}`,
          `Telefon: ${get('phone')}`,
          '',
          'Nachricht:',
          get('message') || '(keine)',
        ].join('\n');
        const href = `mailto:${form.dataset.mail || 'info@effekte.ch'}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        const link = done?.querySelector('[data-form-mailto]');
        if (link) link.href = href;
        form.classList.add('is-done');
        if (done) {
          done.hidden = false;
          done.focus();
        }
        window.location.href = href;
      },
      { signal },
    );
    form.querySelector('[data-form-again]')?.addEventListener(
      'click',
      () => {
        form.classList.remove('is-done');
        if (done) done.hidden = true;
      },
      { signal },
    );
  });

  return () => {
    ac.abort();
    undo.forEach((fn) => fn());
    ScrollTrigger.refresh();
  };
}
