#!/usr/bin/env node
// Bildpipeline für effekte2.
//
// Liest tools/images.config.json und schreibt daraus
//   public/img/<key>-<breite>.avif / .webp   (Fotos und Freisteller)
//   public/img/<key>-<breite>.webp           (Kundenlogos, verlustfrei)
//   src/data/images.json                     (Verzeichnis aller Bilder für die Seiten)
//   public/favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png, site.webmanifest
//   (die Icons entstehen aus public/favicon.svg, also aus derselben Zeichnung wie das Favicon)
//
// Aufruf:
//   npm run images                              nur Fehlendes und Veraltetes wird neu geschrieben
//   node tools/build-images.mjs --force         alles neu schreiben
//   node tools/build-images.mjs --force=a,b     nur die Schlüssel a und b neu schreiben
//   node tools/build-images.mjs --prune         Dateien in public/img löschen, die zu keinem Schlüssel gehören
//
// Quellen (nur lesend). Jede Zeile der Konfiguration ist { key, src, kind } mit
//   src  "portal:<pfad>"  Ordner ../effekte-portal  (Umgebungsvariable SRC_PORTAL)
//        "old:<pfad>"     Ordner ../effektech       (Umgebungsvariable SRC_OLD)
//        "live:<pfad>"    Bilder, die nur auf der bisherigen Website liegen (Blog-Uploads);
//                         Ordner tools/.cache/live (Umgebungsvariable SRC_LIVE), nicht im Repository
//        "local:<pfad>"   dieser Ordner (effekte2)
//   kind "photo"   Foto oder Illustration ohne Durchsicht
//        "cutout"  Freisteller mit echter Durchsicht (Teamporträts, 3D-Illustrationen)
//        "logo"    Kundenlogo
//   dazu wahlweise "referenced": false (Bild wird von keiner Seite gebraucht),
//   "credit": "© ..." (Urheberzeile, die im Bild selbst steht) und
//   "jpg": true (zusätzlich eine JPEG-Fassung, z. B. als Vorschaubild für soziale Netzwerke).
//
// Regeln:
// - Jedes Bild wird nach seinen EXIF-Angaben aufgerichtet; sämtliche Metadaten (EXIF, GPS, Farbprofil,
//   XMP) fallen weg, die Farben werden nach sRGB umgerechnet.
// - Es wird nie vergrössert. Breiten: 480, 800, 1200, 1600, 2000, soweit die Quelle so breit ist.
//   Ist die Quelle breiter als die grösste gewählte Breite (oder schmaler als 480), kommt ihre eigene
//   Breite als grösste Stufe dazu, höchstens 2400.
// - Fehlt ein Quellordner (z. B. auf dem Bauserver), bleiben die vorhandenen Dateien und ihr Eintrag
//   in images.json unverändert. So lässt sich das Skript überall gefahrlos starten.
// - Übersprungen wird eine Ausgabe, wenn sie neuer ist als ihre Quelle und der Eintrag in images.json
//   dieselbe Quelle und Art nennt. Wurde eine Quelle durch eine ältere Datei ersetzt: --force=<key>.
//
// Das Startvideo gehört nicht zu diesem Skript (es braucht ffmpeg). So wurde es erzeugt:
//   Q=../effektech/frontend/public/header.mp4      (1920x1068, 30 Bilder/s, 24,6 s)
//   X="-an -sn -dn -map 0:v:0 -map_metadata -1 -map_chapters -1 -fflags +bitexact -flags:v +bitexact"
//   C="-pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
//   ffmpeg -y -i $Q $X $C -c:v libx264 -preset veryslow -profile:v high -b:v 2140k -pass 1 -f null /dev/null
//   ffmpeg -y -i $Q $X $C -c:v libx264 -preset veryslow -profile:v high -b:v 2140k -pass 2 \
//          -movflags +faststart public/video/show-1080.mp4
//   show-720.mp4 ebenso mit -vf scale=1280:712:flags=lanczos und -b:v 980k,
//   show-720.webm mit -vf scale=1280:712:flags=lanczos -c:v libvpx-vp9 -b:v 760k -deadline good
//   -cpu-used 1 -row-mt 1 -tile-columns 2 -g 240 (ebenfalls in zwei Durchgängen).
//   Standbild: tools/frames/show-poster.png (Schlüssel "show-poster"), Angaben in src/data/video.json.

import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

/** Quellordner: Vorgabe relativ zu effekte2, Umgebungsvariable relativ zum Arbeitsverzeichnis. */
const fromEnv = (name, fallback) => (process.env[name] ? path.resolve(process.cwd(), process.env[name]) : path.resolve(ROOT, fallback));
const ROOTS = {
  portal: fromEnv('SRC_PORTAL', '../effekte-portal'),
  old: fromEnv('SRC_OLD', '../effektech'),
  live: fromEnv('SRC_LIVE', 'tools/.cache/live'),
  local: ROOT,
};

const CONFIG_FILE = path.join(HERE, 'images.config.json');
const OUT_DIR = path.join(ROOT, 'public', 'img');
const MANIFEST_FILE = path.join(ROOT, 'src', 'data', 'images.json');
const PUBLIC_DIR = path.join(ROOT, 'public');

const WIDTHS = [480, 800, 1200, 1600, 2000];
const MAX_WIDTH = 2400;
const LOGO_MAX_WIDTH = 600;
const JPG_MAX_WIDTH = 1600;
const KINDS = ['photo', 'cutout', 'logo'];

const ENCODE = {
  photo: {
    avif: { quality: 50, effort: 5 },
    webp: { quality: 76, effort: 5 },
  },
  cutout: {
    avif: { quality: 55, effort: 5 },
    webp: { quality: 82, alphaQuality: 90, effort: 5 },
  },
  logo: {
    webp: { lossless: true, effort: 6 },
  },
  jpg: { quality: 84, mozjpeg: true, progressive: true },
};

/** Ab diesem Alphawert gilt ein Bildpunkt als deckend (kaum sichtbare Rundungsreste zählen nicht als Durchsicht). */
const OPAQUE_FROM = 250;
/** Platzhalterfarbe: Durchschnittsfarbe, höchstens so hell. */
const PLACEHOLDER_MAX_LIGHTNESS = 0.35;

// Icons aus public/favicon.svg.
const ICON_BACKGROUND = '#05070c';
const BASE_PATH = `/${(process.env.BASE_PATH || '/effekte2').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');
const ICONS = [
  { file: 'favicon-32.png', size: 32, opaque: false },
  { file: 'apple-touch-icon.png', size: 180, opaque: true },
  { file: 'icon-192.png', size: 192, opaque: false },
  { file: 'icon-512.png', size: 512, opaque: false },
];

// ---------------------------------------------------------------------------------------------
// Aufruf

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Aufruf: node tools/build-images.mjs [--force[=key,key]] [--prune]');
  process.exit(0);
}
const unknown = args.filter((a) => !/^--(force(=.+)?|prune)$/.test(a));
if (unknown.length) {
  console.error(`Unbekannte Angabe: ${unknown.join(' ')}\nAufruf: node tools/build-images.mjs [--force[=key,key]] [--prune]`);
  process.exit(2);
}
const forceArg = args.find((a) => a.startsWith('--force'));
const FORCE_ALL = forceArg === '--force';
const FORCE_KEYS = new Set(forceArg && forceArg.includes('=') ? forceArg.split('=')[1].split(',').map((s) => s.trim()).filter(Boolean) : []);
const PRUNE = args.includes('--prune');
const isForced = (key) => FORCE_ALL || FORCE_KEYS.has(key);

sharp.cache(false);
sharp.concurrency(1); // gleichzeitig laufen mehrere Bilder, jedes für sich auf einem Kern
const CORES = Math.max(1, Math.min(4, os.availableParallelism?.() ?? os.cpus().length));

// ---------------------------------------------------------------------------------------------
// Kleine Helfer

function createLimiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || queue.length === 0) return;
    active += 1;
    const { fn, resolve, reject } = queue.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        next();
      });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      queue.push({ fn, resolve, reject });
      next();
    });
}
const limitEntries = createLimiter(3); // so viele Quellen liegen höchstens gleichzeitig im Speicher
const limitEncodes = createLimiter(CORES);

async function statOrNull(file) {
  try {
    return await stat(file);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
}

async function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);

function formatBytes(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)} kB`;
  return `${n} B`;
}

function resolveSrc(src) {
  const at = src.indexOf(':');
  const root = ROOTS[src.slice(0, at)];
  const rel = src.slice(at + 1);
  const file = path.resolve(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) throw new Error(`Pfad verlässt den Quellordner: ${src}`);
  return file;
}

/** Breiten nach der Regel oben. */
function widthsFor(sourceWidth) {
  const list = WIDTHS.filter((w) => w <= sourceWidth);
  const largest = list.length ? list[list.length - 1] : 0;
  if (!WIDTHS.includes(sourceWidth) && sourceWidth > largest) list.push(Math.min(sourceWidth, MAX_WIDTH));
  return list;
}

function outputPlan(entry, facts) {
  const { key, kind } = entry;
  const widths = kind === 'logo' ? [Math.min(facts.w, LOGO_MAX_WIDTH)] : widthsFor(facts.w);
  const formats = kind === 'logo' ? ['webp'] : ['avif', 'webp'];
  const files = [];
  for (const width of widths) for (const format of formats) files.push({ name: `${key}-${width}.${format}`, width, format });
  let jpg;
  if (entry.jpg && kind !== 'logo') {
    jpg = Math.max(...widths.filter((w) => w <= JPG_MAX_WIDTH), widths[0]);
    files.push({ name: `${key}-${jpg}.jpg`, width: jpg, format: 'jpg' });
  }
  return { widths, formats, files, jpg };
}

/** Eintrag für images.json; die Reihenfolge der Felder bleibt immer gleich. */
function manifestEntry(entry, facts, plan) {
  const out = {
    w: facts.w,
    h: facts.h,
    widths: plan.widths,
    formats: plan.formats,
    color: facts.color,
    alpha: facts.alpha,
    kind: entry.kind,
    src: entry.src,
    referenced: entry.referenced !== false,
  };
  if (entry.credit) out.credit = entry.credit;
  if (plan.jpg) out.jpg = plan.jpg;
  return out;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

/** Durchschnittsfarbe (nach Deckkraft gewichtet), auf höchstens 35 % Helligkeit abgedunkelt. */
function placeholderColor(rgba) {
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    r += rgba[i] * a;
    g += rgba[i + 1] * a;
    b += rgba[i + 2] * a;
    weight += a;
  }
  if (weight === 0) return '#000000';
  const [h, s, l] = rgbToHsl(r / weight, g / weight, b / weight);
  const rgb = hslToRgb(h, s, Math.min(l, PLACEHOLDER_MAX_LIGHTNESS));
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

const openSource = (input) => sharp(input, { failOn: 'warning' }).rotate();

async function smallRgba(image) {
  return image.resize(64, 64, { fit: 'fill' }).toColourspace('srgb').ensureAlpha().raw().toBuffer();
}

// ---------------------------------------------------------------------------------------------
// Ein Bild untersuchen

/** Fotos und Freisteller: Masse nach dem Aufrichten, echte Durchsicht, Platzhalterfarbe. */
async function inspectPicture(input) {
  const meta = await sharp(input).metadata();
  const turned = (meta.orientation ?? 1) >= 5;
  const w = turned ? meta.height : meta.width;
  const h = turned ? meta.width : meta.height;
  let alpha = false;
  if (meta.hasAlpha) {
    const channel = await sharp(input).extractChannel('alpha').raw().toBuffer();
    let min = 255;
    for (let i = 0; i < channel.length; i += 1) if (channel[i] < min) min = channel[i];
    alpha = min < OPAQUE_FROM;
  }
  const color = placeholderColor(await smallRgba(openSource(input)));
  return { w, h, alpha, hasAlphaChannel: Boolean(meta.hasAlpha), color };
}

/** Logos: aufgerichtete Rohdaten, Rahmen aus vollständig durchsichtigen Bildpunkten abgeschnitten. */
async function inspectLogo(input) {
  const { data, info } = await openSource(input).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let min = 255;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = data[(y * width + x) * 4 + 3];
      if (a === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) throw new Error('Logo ist vollständig durchsichtig');
  const box = { left, top, width: right - left + 1, height: bottom - top + 1 };
  for (let y = box.top; y < box.top + box.height; y += 1) {
    for (let x = box.left; x < box.left + box.width; x += 1) {
      const a = data[(y * width + x) * 4 + 3];
      if (a < min) min = a;
    }
  }
  const raw = { raw: { width, height, channels: 4 } };
  const color = placeholderColor(await smallRgba(sharp(data, raw).extract(box)));
  return { w: box.width, h: box.height, alpha: min < OPAQUE_FROM, color, logo: { data, raw, box } };
}

// ---------------------------------------------------------------------------------------------
// Ausgaben schreiben

async function encode(entry, facts, input, target) {
  const { kind } = entry;
  let image;
  if (kind === 'logo') {
    image = sharp(facts.logo.data, facts.logo.raw).extract(facts.logo.box);
    if (!facts.alpha) image = image.removeAlpha();
    if (target.width < facts.w) image = image.resize({ width: target.width });
    return image.webp(ENCODE.logo.webp).toBuffer();
  }
  image = openSource(input);
  if (target.format === 'jpg') {
    if (facts.hasAlphaChannel) image = facts.alpha ? image.flatten({ background: facts.color }) : image.removeAlpha();
    image = image.resize({ width: target.width, withoutEnlargement: true });
    return image.jpeg(ENCODE.jpg).toBuffer();
  }
  if (facts.hasAlphaChannel && !facts.alpha) image = image.removeAlpha();
  image = image.resize({ width: target.width, withoutEnlargement: true });
  // Ein Bild mit echter Durchsicht bekommt immer die Einstellungen für Freisteller.
  const settings = facts.alpha ? ENCODE.cutout : ENCODE[kind];
  return target.format === 'avif' ? image.avif(settings.avif).toBuffer() : image.webp(settings.webp).toBuffer();
}

async function processEntry(entry, previous) {
  const { key, src, kind } = entry;
  const file = resolveSrc(src);
  const srcStat = await statOrNull(file);
  const known = previous && previous.src === src && previous.kind === kind && Number.isInteger(previous.w) && Number.isInteger(previous.h) ? previous : null;

  if (known) {
    const facts = { w: known.w, h: known.h, color: known.color, alpha: known.alpha };
    const plan = outputPlan(entry, facts);
    const stats = await Promise.all(plan.files.map((f) => statOrNull(path.join(OUT_DIR, f.name))));
    const complete = sameList(plan.widths, known.widths) && stats.every(Boolean);
    if (!srcStat && complete) {
      return { key, status: 'kept', entry: manifestEntry(entry, facts, plan), files: plan.files.map((f) => f.name), written: 0, skipped: plan.files.length };
    }
    if (srcStat && complete && !isForced(key) && stats.every((s) => s.mtimeMs >= srcStat.mtimeMs)) {
      return { key, status: 'fresh', entry: manifestEntry(entry, facts, plan), files: plan.files.map((f) => f.name), written: 0, skipped: plan.files.length };
    }
  }
  if (!srcStat) throw new Error(`Quelle fehlt: ${src}`);

  const input = await readFile(file);
  const facts = kind === 'logo' ? await inspectLogo(input) : await inspectPicture(input);
  const warnings = [];
  if (kind === 'cutout' && !facts.alpha) warnings.push('als Freisteller eingetragen, hat aber keine Durchsicht');
  if (kind === 'photo' && facts.alpha) warnings.push('als Foto eingetragen, hat aber echte Durchsicht (wird wie ein Freisteller behandelt)');

  const plan = outputPlan(entry, facts);
  let written = 0;
  let skipped = 0;
  let bytes = 0;
  await Promise.all(
    plan.files.map((target) =>
      limitEncodes(async () => {
        const out = path.join(OUT_DIR, target.name);
        if (known && !isForced(key)) {
          const existing = await statOrNull(out);
          if (existing && existing.mtimeMs >= srcStat.mtimeMs) {
            skipped += 1;
            return;
          }
        }
        const buffer = await encode(entry, facts, input, target);
        await writeAtomic(out, buffer);
        written += 1;
        bytes += buffer.length;
      }),
    ),
  );
  return { key, status: 'built', entry: manifestEntry(entry, facts, plan), files: plan.files.map((f) => f.name), written, skipped, bytes, warnings, facts };
}

// ---------------------------------------------------------------------------------------------
// Icons und Web-App-Manifest

async function buildIcons() {
  const svgFile = path.join(PUBLIC_DIR, 'favicon.svg');
  const svgStat = await statOrNull(svgFile);
  const notes = [];
  if (!svgStat) {
    notes.push('public/favicon.svg fehlt: Icons nicht erzeugt');
    return notes;
  }
  const svg = await readFile(svgFile);
  const { width: baseWidth } = await sharp(svg).metadata();
  let written = 0;
  for (const icon of ICONS) {
    const out = path.join(PUBLIC_DIR, icon.file);
    const existing = await statOrNull(out);
    if (existing && !FORCE_ALL && existing.mtimeMs >= svgStat.mtimeMs) continue;
    // Die Zeichnung wird gleich in der Zielgrösse gerastert (keine Verkleinerung eines Pixelbilds).
    let image = sharp(svg, { density: (72 * icon.size) / baseWidth }).resize(icon.size, icon.size, { fit: 'fill' });
    image = icon.opaque ? image.flatten({ background: ICON_BACKGROUND }).removeAlpha() : image.ensureAlpha();
    // Über Rohdaten, damit keine Angabe zur Auflösung (dpi) in der Datei landet.
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png({ compressionLevel: 9 }).toBuffer();
    await writeAtomic(out, png);
    written += 1;
  }
  const manifest = {
    name: 'effekte.ch',
    short_name: 'effekte.ch',
    start_url: BASE_PATH,
    display: 'browser',
    background_color: ICON_BACKGROUND,
    theme_color: ICON_BACKGROUND,
    icons: [
      { src: `${BASE_PATH}icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${BASE_PATH}icon-512.png`, sizes: '512x512', type: 'image/png' },
    ],
  };
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  const manifestFile = path.join(PUBLIC_DIR, 'site.webmanifest');
  const before = (await statOrNull(manifestFile)) ? await readFile(manifestFile, 'utf8') : null;
  if (before !== text) {
    await writeAtomic(manifestFile, text);
    written += 1;
  }
  notes.push(`Icons und site.webmanifest: ${written ? `${written} geschrieben` : 'aktuell'}`);
  return notes;
}

// ---------------------------------------------------------------------------------------------
// Ablauf

async function main() {
  const started = Date.now();
  const config = JSON.parse(await readFile(CONFIG_FILE, 'utf8'));
  if (!Array.isArray(config)) throw new Error('images.config.json muss eine Liste sein');
  const seen = new Set();
  for (const entry of config) {
    const where = `images.config.json, Schlüssel ${JSON.stringify(entry?.key)}`;
    if (!entry || typeof entry.key !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.key)) throw new Error(`${where}: ungültiger Schlüssel`);
    if (seen.has(entry.key)) throw new Error(`${where}: doppelt`);
    seen.add(entry.key);
    if (!KINDS.includes(entry.kind)) throw new Error(`${where}: kind muss photo, cutout oder logo sein`);
    if (typeof entry.src !== 'string' || !/^(portal|old|live|local):.+/.test(entry.src)) throw new Error(`${where}: src muss mit portal:, old:, live: oder local: beginnen`);
  }
  for (const key of FORCE_KEYS) if (!seen.has(key)) throw new Error(`--force: Schlüssel ${key} gibt es nicht`);

  let previous = {};
  try {
    const parsed = JSON.parse(await readFile(MANIFEST_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) previous = parsed;
  } catch {
    // kein oder kein lesbares Verzeichnis: alles wird neu geschrieben
  }

  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(path.dirname(MANIFEST_FILE), { recursive: true });

  const results = await Promise.all(
    config.map((entry) =>
      limitEntries(async () => {
        try {
          const result = await processEntry(entry, previous[entry.key]);
          if (result.status === 'built') {
            const { w, h } = result.entry;
            console.log(`  ${entry.key}  ${w}x${h}  [${result.entry.widths.join(', ')}]  ${result.written} geschrieben${result.skipped ? `, ${result.skipped} aktuell` : ''}  ${formatBytes(result.bytes)}`);
            for (const warning of result.warnings) console.log(`    Hinweis: ${warning}`);
          }
          return result;
        } catch (err) {
          return { key: entry.key, status: 'failed', error: err.message, previous: previous[entry.key] };
        }
      }),
    ),
  );

  // Verzeichnis schreiben (Schlüssel sortiert). Ein fehlgeschlagenes Bild behält seinen bisherigen Eintrag.
  const manifest = {};
  const expected = new Set();
  const failed = [];
  for (const result of [...results].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
    if (result.status === 'failed') {
      failed.push(result);
      if (result.previous) {
        manifest[result.key] = result.previous;
        for (const width of result.previous.widths ?? []) for (const format of result.previous.formats ?? []) expected.add(`${result.key}-${width}.${format}`);
        if (result.previous.jpg) expected.add(`${result.key}-${result.previous.jpg}.jpg`);
      }
      continue;
    }
    manifest[result.key] = result.entry;
    for (const name of result.files) expected.add(name);
  }
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  const manifestBefore = (await statOrNull(MANIFEST_FILE)) ? await readFile(MANIFEST_FILE, 'utf8') : null;
  if (manifestBefore !== manifestText) await writeAtomic(MANIFEST_FILE, manifestText);

  // Dateien, die zu keinem Schlüssel gehören
  const present = (await readdir(OUT_DIR, { withFileTypes: true })).filter((d) => d.isFile()).map((d) => d.name);
  const orphans = present.filter((name) => !expected.has(name));
  if (PRUNE) for (const name of orphans) await unlink(path.join(OUT_DIR, name));

  const iconNotes = await buildIcons();

  // Zusammenfassung
  let totalBytes = 0;
  let totalFiles = 0;
  const byFormat = {};
  for (const name of present) {
    if (PRUNE && orphans.includes(name)) continue;
    const s = await statOrNull(path.join(OUT_DIR, name));
    if (!s) continue;
    totalBytes += s.size;
    totalFiles += 1;
    const ext = path.extname(name).slice(1);
    byFormat[ext] = (byFormat[ext] ?? 0) + s.size;
  }
  const count = (status) => results.filter((r) => r.status === status).length;
  const writtenFiles = results.reduce((n, r) => n + (r.written ?? 0), 0);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log('');
  console.log(`Bilder: ${Object.keys(manifest).length} Schlüssel (${count('built')} bearbeitet, ${count('fresh')} aktuell, ${count('kept')} ohne Quelle beibehalten, ${failed.length} fehlgeschlagen)`);
  console.log(`Dateien: ${writtenFiles} neu geschrieben, ${totalFiles} in public/img, zusammen ${formatBytes(totalBytes)} (${totalBytes} Bytes)`);
  console.log(`Nach Format: ${Object.entries(byFormat).sort().map(([ext, n]) => `${ext} ${formatBytes(n)}`).join(', ') || 'nichts'}`);
  console.log(`Verzeichnis: src/data/images.json ${manifestBefore === manifestText ? 'unverändert' : 'geschrieben'}`);
  for (const note of iconNotes) console.log(note);
  if (count('kept')) console.log(`Hinweis: ${count('kept')} Quellen nicht gefunden (Ordner ${ROOTS.portal} bzw. ${ROOTS.old}); vorhandene Ausgaben bleiben.`);
  if (orphans.length) {
    console.log(`${PRUNE ? 'Gelöscht' : 'Überzählig'}: ${orphans.length} Dateien in public/img ohne Schlüssel${PRUNE ? '' : ' (mit --prune löschen)'}: ${orphans.slice(0, 8).join(', ')}${orphans.length > 8 ? ' …' : ''}`);
  }
  console.log(`Dauer: ${seconds} s`);
  if (failed.length) {
    console.error('');
    for (const f of failed) console.error(`FEHLER ${f.key}: ${f.error}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`FEHLER: ${err.message}`);
  process.exitCode = 1;
});
