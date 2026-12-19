// Bildbeschreibungen (Alternativtexte) für Bilder, die etwas zeigen. Die bisherige Website
// hatte für alle Bilder denselben Platzhalter («welcome»); hier steht, was wirklich zu sehen ist.
// Fehlt ein Eintrag, bleibt die Beschreibung leer (das Bild gilt dann als Schmuck).
const ALT = {};

export function altFor(key) {
  return ALT[key] || '';
}
