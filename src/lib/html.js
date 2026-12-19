// Texte der Blogbeiträge für diese Website aufbereiten (die Texte selbst bleiben unverändert).
import { url } from './site.js';

const WASSERZAUBER = '/blog/wasserzauber-park-im-gruenen/';

/** Zwischentitel eine Ebene höher setzen, Links richten. */
export function postHtml(html = '') {
  return String(html)
    .replace(/<(\/?)h4(\s[^>]*)?>/gi, '<$1h2>')
    .replace(/<h2>\s*<strong>([\s\S]*?)<\/strong>\s*<\/h2>/gi, '<h2>$1</h2>')
    .replace(/<a\s+([^>]*?)href="([^"]*)"([^>]*)>/gi, (all, before, href, after) => {
      let target = href;
      // Platzhalter aus dem Original: gemeint ist der Beitrag über den Wasserzauber.
      if (/%5BURL-des-Wasserzauber-Beitrags%5D/i.test(href)) target = url(WASSERZAUBER);
      // Verweise auf die eigene Website bleiben in dieser Vorschau.
      else if (/^https?:\/\/(www\.)?effekte\.ch\/?$/i.test(href)) target = url('/');
      else if (/^https?:\/\/(www\.)?effekte\.ch\/blog\/([a-z0-9-]+)\/?$/i.test(href)) target = url(`/blog/${href.replace(/\/$/, '').split('/').pop().toLowerCase()}/`);
      const external = /^https?:\/\//i.test(target);
      const extra = external ? ' rel="noopener noreferrer" target="_blank"' : '';
      return `<a href="${target}"${extra}>`;
    });
}
