# Lizenz

In diesem Repository liegen Teile mit unterschiedlichen Rechten. **Es ist als Ganzes nicht Open Source.**

## Tiermodelle und Animationen: gekauft, nicht Open Source

Betrifft alle Dateien in [`public/animals/`](public/animals/) und deren Kopien auf der veröffentlichten Spielseite und in der iPhone-App, also Modelle, Skelette, Animationen und Texturen von Hund und Schafen. Dasselbe gilt für die daraus gerenderten Bilder: die Porträts `src/ui/pip.jpg` und `src/ui/bailey.jpg`, das Ladebild `src/ui/splash.jpg` (auch in `ios/`), den Schriftzug `src/ui/wordmark.svg` und die App-Symbole.

- Die Vorlagen sind gekaufte Inhalte Dritter. Die Rechte daran liegen bei ihren Urhebern. Dieses Projekt nutzt sie mit einer eigenen, nicht übertragbaren Lizenz als festen Teil des Spiels.
- Mit diesem Repository wird **kein** Recht an diesen Dateien weitergegeben. Sie dürfen nicht herausgelöst, umgewandelt, weitergegeben, verkauft oder in anderen Projekten verwendet werden.
- Wer das Projekt kopiert oder abwandelt, muss `public/animals/` löschen oder die Modelle selbst lizenzieren. Ohne den Ordner läuft das Spiel mit Tieren, die es aus eigenem Code erzeugt.
- Die Originaldateien gehören nicht in dieses Repository. Sie werden mit `tools/animals.mjs` außerhalb davon verkleinert und zusammengepackt.

## Musik: nicht Open Source

Betrifft alle Dateien in [`public/music/`](public/music/), auch die kurzen Ausschnitte in `public/music/clips/`, und deren Kopien auf der veröffentlichten Spielseite und in der iPhone-App.

- Die Songs hat der Inhaber des Repositorys mit [Suno](https://suno.com) für dieses Spiel erzeugt. Sie sind ein fester Teil des Spiels.
- Mit diesem Repository wird **kein** Recht an diesen Dateien weitergegeben. Sie dürfen nicht herausgelöst, weitergegeben, verkauft oder in anderen Projekten verwendet werden.
- Wer das Projekt kopiert oder abwandelt, muss `public/music/` löschen. Ohne den Ordner spielt das Spiel einfache Melodien aus eigenem Code.

## Hundebellen: CC0

Die Aufnahmen in [`public/sound/`](public/sound/) stammen aus dem npm-Paket `game-sound-effects` 0.2.6 (Ordner `public/sounds/opengameart`, ursprünglich OpenGameArt). Sie stehen dort unter [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de), sind also gemeinfrei. Für das Spiel wurden sie geschnitten und in der Lautstärke angeglichen.

## Code und alles Übrige

Für den Code des Spiels wurde bisher keine Open-Source-Lizenz vergeben. Alle Rechte bleiben beim Inhaber des Repositorys.

## Bibliotheken und Schrift

| Teil | Lizenz |
| --- | --- |
| [three.js](https://github.com/mrdoob/three.js), darin meshoptimizer | MIT |
| [Capacitor](https://github.com/ionic-team/capacitor) (nur in der iPhone-App) | MIT |
| Schrift [Cabin](https://fontsource.org/fonts/cabin) | SIL Open Font License 1.1 |
| Schrift [Almendra](https://fontsource.org/fonts/almendra), als Umrisse im Schriftzug des Titels | SIL Open Font License 1.1 |

## In short

The animal models, animations and textures in `public/animals/` are commercially licensed third-party content. They are **not** open source and no rights to them are granted: do not extract, redistribute or reuse them. The dog barks in `public/sound/` are CC0. The songs in `public/music/` and the clips cut from them were made with Suno for this game and are **not** open source either. Delete both folders in copies of this project; the game then draws its own animals and plays tunes of its own.
