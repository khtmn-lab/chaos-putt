# Chaos Putt

Physik-Minigolf für dich und deine Freunde, direkt im Browser. Alle spielen gleichzeitig im selben Raum, sehen die Bälle der anderen und vergleichen am Ende die Punkte.

**Spielen:** https://khtmn-lab.github.io/chaos-putt/ (Raum erstellen, Einladungslink an Freunde schicken)

## Steuerung

| Aktion | Maus / Touch | Tastatur |
| --- | --- | --- |
| Umschauen | rechte Maustaste halten und ziehen | A / D oder ← / → |
| Schlagen | linke Maustaste halten: nach unten = Kraft, seitlich = Richtung; loslassen = Schlag | |
| Schlag abbrechen | Rechtsklick beim Aufladen | Esc |
| Menü (Verlassen) | Menü-Button oben | Esc |
| Zoom | Mausrad | |
| Punkte-Tabelle | | Tab |

Im Multiplayer spielen alle jedes Loch gleichzeitig, weiter geht es erst, wenn alle fertig sind. Pro Loch gibt es 2 Minuten, danach zählen 10 Schläge. Wer fertig ist, schaut den anderen zu (Q/E wechselt den Spieler).

Fällt der Ball von der Bahn, kommt er zurück an die letzte Stelle (+1 Strafschlag). Nach 10 Schlägen ist das Loch vorbei.

## Lokal starten

```bash
npm install
npm run dev
```

Jeder Push auf `main` wird automatisch per GitHub Actions auf GitHub Pages veröffentlicht.

## Supabase

Das Supabase-Projekt `chaos-putt` ist eingerichtet, URL und Publishable Key stehen in `.env.production` / `.env.development` (die sind öffentlich gedacht, der Schutz läuft über Row Level Security). Die Tabelle kommt aus `supabase/migrations/`.

Multiplayer läuft über Supabase Realtime (Presence für die Lobby, Broadcast für Ballpositionen und Punkte), dafür braucht es keine Tabellen.

## Aufbau

- `src/courses.ts` – alle Bahnen als Daten (Böden, Wände, Rampen, Bumper, Drehmühlen). Neue Bahnen einfach hier anhängen.
- `src/game.ts` – Three.js-Grafik, cannon-es-Physik, Steuerung, Kamera.
- `src/net.ts` – Räume über Supabase Realtime, Runden speichern.
- `src/main.ts` – Menü, Lobby, Punkte, Spielablauf.

Zum Testen einzelner Bahnen: `?debug` an die URL hängen und in der Browser-Konsole `cp.loadHole(3)` aufrufen.
