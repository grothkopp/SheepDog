# SheepDog

Ein ruhiges Hütespiel fürs Handy im Querformat. Du führst Pip, einen Border Collie, durch sechs Landschaften in einem kleinen Irland und bringst die Schafe heim.

Spielen: https://grothkopp.github.io/SheepDog/

## Steuerung

- **Finger halten:** Pip läuft dorthin. Nah bei ihm schleicht er, weiter weg rennt er.
- **Loslassen:** Pip legt sich hin, die Schafe beruhigen sich und grasen.
- **Bellen:** Knopf unten rechts, treibt eine trödelnde Herde an.
- **Kompass:** unten links. Weiße Punkte sind Schafe, das Gatter ist das Ziel. Antippen schaut kurz zum nächsten verstreuten Schaf.
- **Zwei Finger:** zoomen und drehen. Ein Tipp auf den liegenden Pip streichelt ihn.
- **Bailey:** Auf der Landzunge ist ein zweiter Hund dabei und sammelt Verstreute ein. Antippen wechselt den Hund.
- Am Rechner: Maus oder WASD, Leertaste bellt, Q/E dreht, Mausrad zoomt. Umschalt lässt Pip schleichen.

Das Pausemenü kennt auch einen Daumenstick, drei Grafikstufen und Englisch. Wird es auf einem Gerät langsam, nimmt das Spiel Auflösung, Gras und Schatten von selbst zurück.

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
| `src/levels` | Landschaften als Daten, dazu die Licht- und Wetterstimmungen |
| `src/sim` | Herde, Hund und Autopilot, ohne Grafik, läuft auch in Node |
| `src/world` | Gelände, Gras, Wasser, Himmel, Pflanzen, Mauern, Häuser |
| `src/creatures` | Pip, Schafe und alle anderen Tiere |
| `src/audio` | Geräusche und Musik, komplett im Browser erzeugt |
| `src/ui` | Oberfläche und Texte (Deutsch, Englisch) |
| `tools` | Karten, Modellansicht und Bildschirmfotos mit Playwright |

Es gibt keine Bild- oder Tondateien außer dem App-Symbol. Alles andere entsteht beim Laden aus Code.
`?l=cliffs` startet direkt eine Landschaft (`meadow`, `cliffs`, `bridge`, `strand`, `ceann`, `home`).
