// Bildbeschreibungen (Alt-Texte) für Fotos und Modellbilder der Leistungsseiten und der Startseite.
// Sachlich und kurz: was auf dem Bild zu sehen ist. Rein schmückende Bilder bleiben ohne Text.
const ALT = {
  // Wassereffekte
  wasserspiele: 'Fontänen bei Tag vor einer Bergkulisse, davor Zuschauerinnen und Zuschauer',
  wasserspiele2: 'Violett beleuchtete Fontänen bei Nacht, davor Zuschauer als Silhouetten',
  wasserspiele3: 'Eine Hand hält ein Handy und filmt die Fontänen',
  wasserspiele4: 'Blick von oben ins Wasserbecken mit den Düsen',
  wassereffektethumb1: 'Rot, grün und blau beleuchtete Wasserbögen über einem Fluss bei Nacht',
  schliere1: 'Hohe weisse Fontäne bei Nacht',
  schliere2: 'Violett beleuchtete Fontänen bei Nacht',
  schliere3: 'Kinder bestaunen die Fontänen am Beckenrand',
  schliere4: 'Fontänen bei Tag',
  schliere6: 'Fontänen in violettem Licht bei Nacht',
  earth: 'Projektion der Erdkugel auf eine Wasserwand',
  'eventtechnologie-5': 'Grün beleuchtete Fontäne bei Nacht',
  render2nobackground: '3D-Modell der schwenkbaren Druckdüse, beschriftet mit 360°',
  pressure2: '3D-Modell einer Hochdruck-Kanone, beschriftet mit 30 Bar',
  'watterwall-yellow-beamer': '3D-Modell der Wasserwand mit Projektor, beschriftet mit 15 m x 30 m',
  'main-arrow2': '3D-Modell der Hauptdüse, beschriftet mit 40 m',

  // Veranstaltungstechnik
  atrium: 'Theatersaal mit roten Sitzreihen',
  musikveranstaltung: 'Saal mit farbigem Licht und Publikum',
  djpult: 'DJ-Pult vor einer grünen Lichtshow',
  veranstaltungstechnikthumb1: 'Konzertbühne in violettem Licht',
  veranstaltungstechnik1: 'Team mit Konfettikanone in einem Einkaufszentrum',
  veranstaltungstechnik2: 'Raum in rotem und blauem Licht mit Technikpult',
  veranstaltungstechnik3: 'Rennwagen auf rotem Teppich in einem Zelt',
  buehne: 'Saal mit Bühne, Licht und Publikum',
  sechselaeuten: 'Bühne mit Fernsehkulisse am Sechseläuten, bei Tag',
  walkstage: 'Laufsteg mit Model und Publikum',
  'sound-stage': '3D-Modell: Traverse mit Lautsprechern, Monitorboxen und Mikrofonständer',
  'stage-lights': '3D-Modell: Traversen mit vielen Scheinwerfern',
  dj: '3D-Modell eines DJ-Pults',
  live: '3D-Modell: Kamera und Leuchten auf Stativen',

  // Erlebnistechnik
  erlebnistechnikthumb1: 'Saal mit Lichtdecke und Rundumprojektion einer Blumenwiese',
  'erlebnistechnikthumb1-2': 'Saal mit Lichtdecke und Rundumprojektion einer Blumenwiese',
  tivoli: 'Weihnachtsdekoration in einem Einkaufszentrum',
  dinosaur: 'Dinosaurierskelett in einer Ausstellung',
  dinner: 'Bankettsaal mit Lichtprojektionen',
  upscaledinner: 'Festlich gedeckter Saal in blauem Licht',
  setdesign: 'Kulisse mit Bildschirmen und Pflanzen',
  walllights: 'Wand mit blauen und grünen Lichtern',
  'langenachtderkirche-2': 'Farbige Projektion im Innern einer Kirche',
  'robot-yellow': '3D-Modell eines Industrie-Roboterarms',
  grossmuenster2: '3D-Modell des Grossmünsters mit dem Schriftzug effekte.ch',
  tube: '3D-Modell von Rohrleitungen mit Pumpe',
  dinner2: '3D-Modell: gedeckte Tische unter einer Traverse mit Scheinwerfern',

  // Festinstallationen
  festinstallationthumb: 'Kuppel mit Traversenring, Licht und Lautsprechern in violettem Licht',
  'festinstallationthumb-2': 'Kuppel mit Traversenring, Licht und Lautsprechern in violettem Licht',
  autodecke: 'Autoausstellung in einem Zelt mit Scheinwerfern an Traversen',
  fassadenlicht: 'Blau beleuchtete Fassade mit einem grossen Z',
  'car-presentation': 'Ausstellungsraum mit Bildschirmen',
  'car-presentation2': 'Sportwagen unter einer Lichtdecke in einem Ausstellungsraum',
  lightinstallation: 'Rot und blau beleuchteter Baum bei Nacht',
  projector: '3D-Modell: Projektor, Leinwand mit effekte.ch-Schriftzug und Lautsprecher',
  'church-2': '3D-Modell eines Kirchenraums mit Lautsprechern',
  car: '3D-Modell: Auto auf einer Drehbühne unter Traversen mit Scheinwerfern',

  // Übrige Seiten
  buildup: 'Dunkle Halle mit Traversen und blauem Licht',
  'header-about-us': 'Konzertbühne mit Scheinwerfern',
  aufbau: 'Das Team montiert eine Traverse am Flussufer',
};

/** Beschreibung zu einem Bildschlüssel, sonst leer (dann gilt das Bild als schmückend). */
export function altFor(key) {
  return ALT[key] || '';
}
