# A Sheepdog’s Tale

**A Year on Ireland’s Wild Coast**

Ein ruhiges Hütespiel fürs Handy im Querformat. Du führst Pip, einen Border Collie, durch sechs Landschaften in einem kleinen Irland und bringst die Schafe heim. Die Reise folgt dem Jahr: Frühling, Sommer, Erntezeit, Herbst, Winter. Jede Landschaft hat drei Tageszeiten (Morgen, Mittag, Nachmittag) mit eigenem Weg, Ziel, Licht und Wetter, zusammen 18 Level. Die Herde wächst dabei von 16 auf 150 Schafe.

Spielen: https://grothkopp.github.io/SheepDog/

## Steuerung

- **Schubs mit dem Finger, egal wo:** Pip läuft sofort in diese Richtung los und von selbst weiter. Je kräftiger der Schubs, desto schneller und weiter. Solange der Finger sich bewegt, lenkt er mit.
- **Finger auflegen:** Pip hält an, legt sich hin, und die Schafe grasen wieder.
- **Einmal antippen:** Pip bellt und läuft dabei weiter, das treibt eine trödelnde Herde an.
- **Kompass:** unten links. Weiße Punkte sind Schafe, das Gatter ist das Ziel. Antippen schaut kurz zum nächsten verstreuten Schaf.
- **Zwei Finger:** zoomen und drehen. Ein Tipp auf den liegenden Pip streichelt ihn.
- **Bailey:** Ab der Landzunge ist ein zweiter Hund dabei, läuft mit und sammelt Verstreute ein. Das Porträt unten rechts wechselt den Hund.
- **Doppelt antippen:** setzt den Hund, den du führst, als Wache ab, und du führst den anderen weiter. Um eine Wache machen die Schafe einen Bogen, das hält sie an Lücken und Abzweigungen auf dem Weg. Wer wieder losgeschickt wird, läuft danach wieder mit. Jedes Level geht auch ohne Wache.
- Am Rechner: Maus oder WASD, Leertaste bellt, Q/E dreht, Mausrad zoomt. Umschalt lässt Pip schleichen.

Auf dem Wegweiser öffnet jede Landschaft eine kleine Karte mit ihren drei Wegen. Jedes Level zeigt zuerst das Ziel im Sonnenlicht und fliegt dann zu Pip. Beim ersten Start erklärt eine kurze Einführung das Wischen, auf der Landzunge am Morgen eine zweite die beiden Hunde. Sie lässt sich überspringen und in den Einstellungen wieder zeigen. Eine Berührung kürzt den Flug ab.

Im Pausemenü lässt sich die Steuerung auf „Finger zeigt“ oder Daumenstick umstellen. Dort gibt es auch Regler für Musik und Effekte, drei Grafikstufen und Englisch. Ohne eigene Wahl richtet sich die Grafik nach dem Gerät: iPhones bis zum iPhone 11 beginnen sparsam, neuere und andere Handys mittel, Rechner schön (`src/device.js`). Ab dem iPhone 15 Pro schaltet das Spiel nicht von selbst unter mittel. Wird es trotzdem langsam, nimmt das Spiel Auflösung, Gras und Schatten von selbst zurück, und wenn das nicht reicht, ab dem nächsten Level die Grafikstufe. Die Sprache folgt dem Gerät: Deutsch oder sonst Englisch.

## Entwickeln

```
npm install
npm run dev      # Spiel unter http://localhost:5173
npm test         # ein Autopilot hütet jedes Level zu Ende, dazu Prüfungen für Wege, Wasser und Häuser
npm run build    # nach dist/
```

Jeder Push auf `main` testet, baut und veröffentlicht auf GitHub Pages.

### iPhone-App

`ios/` ist eine Hülle mit [Capacitor](https://capacitorjs.com), die dasselbe Spiel aus `dist/` mitbringt und ohne Netz läuft. Sie braucht Xcode 27 und Node ab Version 24.

```
npm run ios           # baut das Spiel und kopiert es in die App
npx cap open ios      # öffnet das Projekt in Xcode
```

Die kopierten Spieldateien (`ios/App/App/public`) stehen nicht im Repository, nach jeder Änderung am Spiel also erst `npm run ios` ausführen.

| Ordner | Inhalt |
| --- | --- |
| `src/levels` | `index.js`: Landschaften als Daten. `days.js`: ihre drei Tageszeiten mit Start, Herde, Weg und Blickrichtung. Dazu Jahreszeiten, Licht- und Wetterstimmungen |
| `src/world/nooks.js`, `details.js` | Einmalige Ecken: Grundriss (auch für die Laufwege) und Aussehen |
| `src/sim` | Herde, Hund und Autopilot, ohne Grafik, läuft auch in Node |
| `src/world` | Gelände, Gras, Wasser, Himmel, Pflanzen, Mauern, Häuser |
| `src/creatures` | Pip, Schafe und alle anderen Tiere (`rigged.js`, `collie.js`, `fold.js` für die gekauften Modelle) |
| `src/audio` | Geräusche, im Browser erzeugt. Bellen (`public/sound`) und Flöte (`public/music/clips`) sind Aufnahmen. `music.js` spielt die Songs als eine Playlist und merkt sich Song und Stelle |
| `src/ui` | Oberfläche und Texte (Deutsch, Englisch) |
| `ios`, `capacitor.config.json` | Hülle für die iPhone-App |
| `tools` | `animals.mjs` packt die gekauften Modelle, `art.mjs` fotografiert App-Symbol und Ladebild im Spiel, dazu Karten, Modellansicht und Bildschirmfotos mit Playwright |

Landschaft, Geräusche und die übrigen Tiere entstehen beim Laden aus Code. Hund und Schafe sind gekaufte Modelle mit Animationen in `public/animals`. Ohne diesen Ordner zeichnet das Spiel auch sie selbst.

`?l=cliffs-noon` startet direkt ein Level (`meadow`, `cliffs`, `strand`, `ceann`, `bridge`, `home`, dahinter `morning`, `noon` oder `afternoon`). Einen einzelnen Test hütet `LEVEL=cliffs-noon SEED=7 npm test`.

## Lizenz

Die Tiermodelle und Animationen in `public/animals` sind gekauft, die Songs in `public/music` mit Suno für dieses Spiel erzeugt. Beides ist **nicht Open Source** und darf nicht herausgelöst oder weitergegeben werden. Einzelheiten stehen in [LICENSE.md](LICENSE.md).
