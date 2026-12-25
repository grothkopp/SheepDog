# A Sheepdog’s Tale

**A Year on Ireland’s Wild Coast**

Ein ruhiges Hütespiel fürs Handy im Querformat. Du führst Pip, einen Border Collie, durch sechs Landschaften in einem kleinen Irland und bringst die Schafe heim. Die Reise folgt dem Jahr: Frühling, Sommer, Erntezeit, Herbst, Winter.

Spielen: https://grothkopp.github.io/SheepDog/

## Steuerung

- **Schubs mit dem Finger, egal wo:** Pip läuft sofort in diese Richtung los und von selbst weiter. Je kräftiger der Schubs, desto schneller und weiter. Solange der Finger sich bewegt, lenkt er mit.
- **Finger auflegen oder tippen:** Pip hält an, legt sich hin, und die Schafe grasen wieder.
- **Bellen:** Knopf unten rechts, treibt eine trödelnde Herde an.
- **Kompass:** unten links. Weiße Punkte sind Schafe, das Gatter ist das Ziel. Antippen schaut kurz zum nächsten verstreuten Schaf.
- **Zwei Finger:** zoomen und drehen. Ein Tipp auf den liegenden Pip streichelt ihn.
- **Bailey:** Auf der Landzunge ist ein zweiter Hund dabei und sammelt Verstreute ein. Antippen wechselt den Hund.
- Am Rechner: Maus oder WASD, Leertaste bellt, Q/E dreht, Mausrad zoomt. Umschalt lässt Pip schleichen.

Jede Landschaft zeigt zuerst das Ziel und fliegt dann zu Pip. Eine Berührung kürzt den Flug ab.

Im Pausemenü lässt sich die Steuerung auf „Finger zeigt“ oder Daumenstick umstellen. Dort gibt es auch Regler für Musik und Effekte, drei Grafikstufen und Englisch. Wird es auf einem Gerät langsam, nimmt das Spiel Auflösung, Gras und Schatten von selbst zurück.

## Entwickeln

```
npm install
npm run dev      # Spiel unter http://localhost:5173
npm test         # ein Autopilot hütet jede Landschaft zu Ende
npm run build    # nach dist/
```

Jeder Push auf `main` testet, baut und veröffentlicht auf GitHub Pages.

| Ordner | Inhalt |
| --- | --- |
| `src/levels` | Landschaften als Daten, dazu Jahreszeiten, Licht- und Wetterstimmungen |
| `src/world/nooks.js`, `details.js` | Einmalige Ecken: Grundriss (auch für die Laufwege) und Aussehen |
| `src/sim` | Herde, Hund und Autopilot, ohne Grafik, läuft auch in Node |
| `src/world` | Gelände, Gras, Wasser, Himmel, Pflanzen, Mauern, Häuser |
| `src/creatures` | Pip, Schafe und alle anderen Tiere (`rigged.js`, `collie.js`, `fold.js` für die gekauften Modelle) |
| `src/audio` | Geräusche, im Browser erzeugt. `music.js` legt fest, welcher Song wo spielt |
| `src/ui` | Oberfläche und Texte (Deutsch, Englisch) |
| `tools` | `animals.mjs` packt die gekauften Modelle, dazu Karten, Modellansicht und Bildschirmfotos mit Playwright |

Landschaft, Geräusche und die übrigen Tiere entstehen beim Laden aus Code. Hund und Schafe sind gekaufte Modelle mit Animationen in `public/animals`. Ohne diesen Ordner zeichnet das Spiel auch sie selbst.

`?l=cliffs` startet direkt eine Landschaft (`meadow`, `cliffs`, `strand`, `ceann`, `bridge`, `home`).

## Lizenz

Die Tiermodelle und Animationen in `public/animals` sind gekauft, die Songs in `public/music` mit Suno für dieses Spiel erzeugt. Beides ist **nicht Open Source** und darf nicht herausgelöst oder weitergegeben werden. Einzelheiten stehen in [LICENSE.md](LICENSE.md).
