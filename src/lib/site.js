// Zentrale Angaben zur Website: Adressen, Navigation, Firmendaten.
// Alle Texte stammen von der bisherigen Website (effekte-portal).

const rawBase = import.meta.env.BASE_URL || '/';
export const base = rawBase.replace(/\/+$/, '');

/** Interne Adresse mit dem Basispfad von GitHub Pages versehen. */
export function url(path = '/') {
  if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(path)) return path;
  const p = path.startsWith('/') ? path : '/' + path;
  return base + p;
}

/** Stern aus dem Logo als sauberes Vieleck (Zeichenfläche 420 x 582). */
export const STAR_POINTS = '279,2 255,234 420,299 248,346 245,581 166,378 0,456 121,283 22,98 175,194';
export const STAR_VIEWBOX = '0 0 420 582';

export const site = {
  name: 'effekte.ch',
  title: 'effekte.ch – Erlebnistechnik für Ihren Event',
  description:
    'Erlebnistechnik für Ihren Event: Wassereffekte, Veranstaltungstechnik, Licht, Ton und Festinstallationen. effekte.ch AG, Schlieren bei Zürich.',
  claim: 'Erlebnistechnik für Ihren Event!',
  slogan: "Because it's your show",
  locale: 'de_CH',
  since: 2000,
};

export const company = {
  name: 'effekte.ch AG',
  street: 'Wagistrasse 7',
  city: 'CH-8952 Schlieren',
  warehouseStreet: 'Steinhaldenstrasse 20',
  warehouseCity: 'CH-8954 Geroldswil',
  representative: 'Urs Habegger, Inhaber und Geschäftsführer',
  phone: '+41 43 455 00 11',
  phoneHref: 'tel:+41434550011',
  mail: 'info@effekte.ch',
  mailHref: 'mailto:info@effekte.ch',
  uid: 'CHE-383.205.073',
  mapLink:
    'https://www.google.com/maps/search/?api=1&query=effekte.ch%20AG%2C%20Wagistrasse%207%2C%208952%20Schlieren',
  mapEmbed:
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d2700.6277678727215!2d8.453432312167738!3d47.3996952021219!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x47900b89af4d3679%3A0x1b2bd28406428a23!2seffekte.ch!5e0!3m2!1sde!2sch!4v1688818985405!5m2!1sde!2sch',
  geo: { lat: 47.3997, lon: 8.4556 },
  social: [
    { name: 'Instagram', href: 'https://www.instagram.com/effekte.ch/' },
    { name: 'Facebook', href: 'https://www.facebook.com/profile.php?id=100064007169574' },
  ],
};

/** Die vier Bereiche des Angebots, in der Reihenfolge der Show auf der Startseite. */
export const services = [
  {
    slug: 'wassereffekte',
    no: '02',
    title: 'Wassereffekte',
    cue: 'wasser',
    href: '/angebot/wassereffekte/',
    teaser:
      'Entdecken Sie die Magie des Wassers! Unsere beeindruckenden Wassereffekte, wie Fontänen, wassersynchrones Licht und Musikshows, verwandeln jeden Ort in eine faszinierende Kulisse und schaffen eine einzigartige Atmosphäre.',
  },
  {
    slug: 'veranstaltungstechnik',
    no: '03',
    title: 'Veranstaltungstechnik',
    cue: 'technik',
    href: '/angebot/veranstaltungstechnik/',
    teaser:
      'Von Bühnenbeleuchtung über Tontechnik bis hin zur Visualisierungstechnik bieten wir Ihnen erstklassige technische Lösungen, die Ihre Veranstaltung in Szene setzen und für beeindruckende Effekte sorgen.',
  },
  {
    slug: 'erlebnistechnik',
    no: '04',
    title: 'Erlebnistechnik',
    cue: 'erlebnis',
    href: '/angebot/erlebnistechnik/',
    teaser:
      'Tauchen Sie ein in die faszinierende Welt der interaktiven Erlebnisse. Mit innovativen Technologien wie interaktiven Displays, Virtual Reality und multisensorischen Erlebnissen schaffen wir unvergessliche Momente für Ihre Gäste.',
  },
  {
    slug: 'festinstallationen',
    no: '05',
    title: 'Festinstallationen',
    cue: 'fest',
    href: '/angebot/festinstallationen/',
    teaser:
      'Massgeschneiderte Festinstallationen setzen bleibende Akzente. Von architektonischen Illuminationen über Klanglandschaften bis hin zu interaktiven Kunstwerken bieten wir Ihnen eine Vielzahl von Installationen, die Ihren Veranstaltungsort dauerhaft mit Effekten schmücken.',
  },
];

export const serviceBySlug = Object.fromEntries(services.map((s) => [s.slug, s]));

/** Hauptnavigation. «Jobs» kommt nur dazu, solange Stellen ausgeschrieben sind (siehe Nav.astro). */
export const nav = [
  { href: '/angebot/', label: 'Angebot', children: services },
  { href: '/ueber-uns/', label: 'Über uns' },
  { href: '/team/', label: 'Team' },
  { href: '/blog/', label: 'Blog' },
  { href: '/kontakt/', label: 'Kontakt' },
];

/** Adresse einer Bilddatei aus der Bildaufbereitung (public/img/<Schlüssel>-<Breite>.<Format>). */
export function imgUrl(key, width, format = 'webp') {
  return url(`/img/${key}-${width}.${format}`);
}

/** Text ohne HTML (für Beschreibungen und Kurzfassungen). */
export function plain(html = '') {
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Datum im Format «12. März 2025». */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Zurich' }).format(d);
}
