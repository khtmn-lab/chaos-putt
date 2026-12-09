# ⛳ Chaos Putt

Physik-Minigolf für dich und deine Freunde, direkt im Browser. Alle spielen gleichzeitig im selben Raum, sehen die Bälle der anderen und vergleichen am Ende die Punkte.

## Steuerung

| Aktion | Maus / Touch | Tastatur |
| --- | --- | --- |
| Zielen | seitlich ziehen | A / D oder ← / → |
| Schlagen | klicken, nach unten ziehen (Kraft), loslassen | |
| Abbrechen | | Esc |
| Zoom | Mausrad | |
| Punkte-Tabelle | | Tab |

Fällt der Ball von der Bahn, kommt er zurück an die letzte Stelle (+1 Strafschlag). Nach 10 Schlägen ist das Loch vorbei.

## Lokal starten

```bash
npm install
cp .env.example .env   # Supabase-Werte eintragen (für Online-Modus)
npm run dev
```

Ohne `.env` läuft nur der Solo-Modus.

## Supabase einrichten

1. Projekt auf [supabase.com](https://supabase.com) anlegen.
2. Im SQL-Editor `supabase/migrations/20261209000000_init.sql` ausführen (Tabelle für gespeicherte Runden).
3. Unter *Project Settings → API* die **Project URL** und den **anon key** in `.env` eintragen.

Multiplayer läuft über Supabase Realtime (Presence für die Lobby, Broadcast für Ballpositionen und Punkte), dafür braucht es keine Tabellen.

## Aufbau

- `src/courses.ts` – alle Bahnen als Daten (Böden, Wände, Rampen, Bumper, Drehmühlen). Neue Bahnen einfach hier anhängen.
- `src/game.ts` – Three.js-Grafik, cannon-es-Physik, Steuerung, Kamera.
- `src/net.ts` – Räume über Supabase Realtime, Runden speichern.
- `src/main.ts` – Menü, Lobby, Punkte, Spielablauf.

Zum Testen einzelner Bahnen: `?debug` an die URL hängen und in der Browser-Konsole `cp.loadHole(3)` aufrufen.
