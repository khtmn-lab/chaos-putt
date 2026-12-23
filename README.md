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
| Loch zeigen | | V halten |
| Grün lesen (Kamera dicht über dem Boden) | | G halten |
| Zuschauen von oben | Knopf „Von oben“ | T |
| Zoom | Mausrad | |
| Punkte-Tabelle | | Tab |

Im Chaos-Modus wird eine lange Strecke 3, 5 oder 9 Runden lang gespielt, zur Wahl stehen „Chaos“, „Chaos-Gipfel“ (über eine Brücke und eine Schlucht) und „Chaos-Hafen“ (Stege, Kräne und eine Rampe übers Wasser). Vor jeder weiteren Runde wählt jeder einen von drei zufälligen Gegenständen und stellt ihn auf die Strecke (Linksklick, Q/E drehen, WASD Kamera). Der Host wählt die Bauzeit (20, 40 oder 60 Sekunden) und welche Gegenstände vorkommen. Wer fertig ist, sieht den anderen live beim Bauen zu (`src/holds.ts`). Einmal pro Partie darf man neu würfeln. Gegenstände bleiben liegen, bis eine Bombe sie wegräumt, und bekommen mit jedem Treffer Kratzer und Beulen (`src/wear.ts`); ein Ring in Spielerfarbe zeigt, wem sie gehören. Nach jeder Runde erscheint der Zwischenstand, die letzte Runde ist die Finalrunde mit goldener Fahne und eigener Musik. Zum Schluss gibt es ein Bild der ganzen Strecke von oben mit allem, was gebaut wurde (`src/memory-picture.ts`).

Gegenstände (rein zufällig): Mauer, Bumper, Drehmühle, Schanze, Booster, Magnet, Launchpad, bewegliche Mauer, Mine (einmalig, schießt den Ball in die Höhe), Bierfass (3 Schläge gespiegelte Steuerung), Förderband, Drehscheibe (nimmt Bälle mit), Flipperhebel, Riesenhammer (schlägt im Takt, `src/hammer.ts`), Wellenboden (Wellen laufen über 8 m Bahn, `src/wave.ts`), Rohr (schickt Bälle um die Ecke, von beiden Seiten), Nebelmaschine, Falsche Kiste (sieht für alle anderen aus wie eine Überraschungskiste), Falsches Loch (spuckt den Ball wieder aus, `src/fake-hole.ts`), Boxhandschuh (schlägt zu, wenn ein Ball vorbeirollt, `src/glove.ts`), Rasensprenger (`src/sprinkler.ts`), Sandfalle, Ölfläche und Bombe. Eisfläche, Klebefläche, Trampolin, Abrissbirne, Ventilator und Hole of Tanks gibt es nur noch in Kampagnen und eigenen Strecken (`RETIRED` in `src/course/items.ts`). Flächen belegen ein Stück der Strecke in voller Breite (etwa 1/5 des Abschnitts). Bälle der Mitspieler stoßen zusammen (erst, wenn sie sich einmal getrennt haben, damit niemand am Start ineinander hängt). Auf der Strecke liegen Überraschungskisten (Lage pro Partie zufällig, bei allen Spielern gleich). Der Inhalt wird erst beim Einsammeln gezogen: Power-Ups POWER Schlag, Bananenschale (Taste F nach dem Schlag), Lupfer, Schutzengel (nächstes Aus ohne Strafschlag), Schild (die nächste Falle wirkt nicht, `src/shield.ts`); Anti-Ups Katzi, Zitterhand, Nebelbank, Flummi (springt wild von Banden ab), Lochdeckel (`src/lid.ts`) und Kraft verdeckt. Taste C schaltet die Freecam um. Farben der Karte stehen zentral in `src/course/theme.ts`. Soundeffekte entstehen im Browser (`src/sound.ts`), Lautstärke im ESC-Menü, Taste M schaltet stumm. Jede Landschaft hat eigene Musik (`src/songs.ts`), Umgebungsgeräusche (`src/ambience.ts`), Tiere (`src/scenery/animals.ts`), Himmelsleben (`src/scenery/skylife.ts`) und Publikum am Grün (`src/scenery/people.ts`).

**Fallen-Punkte:** Fliegt ein Mitspieler von der Bahn, nachdem ihn im selben Schlag dein Gegenstand erwischt hat, bekommst du einen Schlag abgezogen (`src/traps.ts`). Es zählt der zuletzt berührte Gegenstand; der eigene bringt nichts.

Im Multiplayer spielen alle jedes Loch gleichzeitig, weiter geht es erst, wenn alle fertig sind. Pro Loch gibt es 2 Minuten, danach zählen 10 Schläge. Wer fertig ist, schaut den anderen zu (Q/E wechselt den Spieler).

**Stechen:** Liegen am Ende mehrere gleichauf vorn, spielen nur sie noch ein Loch (höchstens drei), die anderen schauen zu. Es zählt nicht zur Gesamtzahl (`src/online/playoff.ts`). Der Host kann in der Lobby Rempeln ausschalten und die Leitung mit dem Kronen-Knopf abgeben.

Fällt der Ball von der Bahn, kommt er zurück an die letzte Stelle (+1 Strafschlag). Nach 10 Schlägen ist das Loch vorbei.

## Kampagnen

Unter **Spielen → Kampagnen** gibt es für jede der neun Landschaften 9 feste Löcher. Jede Kampagne bleibt in ihrer Landschaft. Der Fortschritt (bestes Ergebnis pro Loch, angefangene Runde) liegt im Browser und mit Account zusätzlich online. Mit Freunden: „Lobby erstellen“ → „Kampagne“.

- **Weltkarte** (`src/worldmap/`): Das Bild entsteht aus den Modellen des Spiels, nach Änderungen an Landschaften `node scripts/worldmap.cjs` ausführen.
- **Sammelalbum** (`src/album.ts`): zeigt die fehlenden versteckten Golfbälle. Alle neun einer Kampagne öffnen deren geheimes zehntes Loch (`src/course/bonus.ts`).
- **Bunte Runde** (`src/course/mix.ts`): aus jeder Kampagne ein zufälliges Loch, ausgelost über den Seed der Partie. Zählt als Übung für das jeweilige Loch.
- **Hügelgrüns** (`src/course/wellen.ts`): welliger Boden mit `hills` und `crown` an `green(...)` oder `room(...)`, gebaut in `src/course/mound.ts`.

Für das Gesamtergebnis gibt es Medaillen: Bronze bis 9 über Par, Silber bei Par, Gold ab 4 unter Par (`LIMITS` in `src/medals.ts`). Bronze schaltet das Ball-Design der Landschaft frei, dazu kommen Silber (3 Silbermedaillen), Gold (3 Goldmedaillen) und Champion (alle 9 in Gold). Gespeichert wird davon nichts extra, alles folgt aus dem besten Gesamtergebnis.

Code: `src/course/campaign/` (`kit.ts` Baukasten, eine Datei pro Landschaft), Auswahl in `src/campaign.ts`. Ein Loch wird wie ein Weg beschrieben:

```ts
hole('Bachsprung', 3, 4, [          // Name, Par, Breite
  go(9),                            // 9 m geradeaus
  go(3.5, { up: 0.9 }),             // Rampe
  gap(3.2, -0.7),                   // Lücke, Landung 0,7 m tiefer
  go(9, { on: [thing('mill', 4)] }), // Drehmühle nach 4 m
  left(90, 4),                      // Linkskurve, Radius 4 m
  go(3),
  green(),                          // Grün mit Loch
])
```

Vor `room(...)` und `green(...)` muss die Bahn in eine der vier Himmelsrichtungen zeigen.

## Accounts und Bestenliste

Ein Account ist freiwillig: **Account (oben rechts) → Anmelden**, nur Name und Passwort. Mit Account liegen Kampagnen-Fortschritt, Medaillen, Ball-Design, Farbe und Einstellungen online und sind auf jedem Gerät da. Was vorher ohne Account gespielt wurde, wandert beim Anmelden mit. Gespielt wird immer aus dem localStorage, `src/account/sync.ts` gleicht ab (pro Loch zählt das bessere Ergebnis). Neue Spielstände dort unter `KEYS` eintragen und nach dem Speichern `progressChanged()` aufrufen.

**Account → Bestenliste** zeigt pro Loch den Rekord und wer ihn hält, für alle Kampagnen und „Klassisch“. Freund wird, wer mit Account in derselben Runde spielt, oder über den Namen unter **Freunde** (oben rechts). Dort steht auch, wer gerade online ist.

Registrieren läuft über die Edge Function `supabase/functions/signup` (ohne JWT-Prüfung deployen), alles andere über Supabase Auth. Passwort vergessen: im Supabase-Dashboard unter Authentication ein neues setzen, der Name steht in der Tabelle `profiles`.

## Strecken-Editor

Auf der Startseite unter **Strecken** baut man eigene Strecken und spielt die Strecken anderer.

- **Klick ins Leere** hängt einen Punkt an die Strecke, **Punkt ziehen** verschiebt ihn, **R/F** oder die Knöpfe ändern die Höhe, **Entf** löscht. Ist der Startpunkt ausgewählt, kommt der neue Punkt vor den Start.
- **Rahmen ziehen** wählt mehrere Punkte, Hindernisse und Deko-Stücke aus, **Umschalt+Klick** nimmt einzelne dazu oder heraus. Ausgewähltes lässt sich zusammen ziehen, in der Höhe ändern und löschen. Auch einzelne Hindernisse, Deko und das Loch (nur auf dem Grün) verschiebt man durch Ziehen.
- **Klick auf die Strecke** wählt einen Abschnitt: flach oder Halfpipe, mit oder ohne Banden, Untergrund (Rasen, Eis, Sand, Kleber, Öl), Lücke zum Drüberspringen oder Brücke auf Pfosten, unter der die Bahn durchführen kann (etwa 2 m Höhenunterschied). Jeder Abschnitt kann eine eigene Breite haben (1,5 bis 10 m), Übergänge laufen schräg zu. „Punkt einfügen“ teilt den Abschnitt.
- **Stücke** hängen Kurven, Sprung, Halfpipe, Hügel oder Brücke fertig ans Ende (`pieces.ts`).
- **Hindernisse**: Gegenstand wählen, mit Linksklick abstellen, Q/E dreht, Esc beendet. Aufgestellte Hindernisse anklicken zum Drehen, Entfernen oder für Tempo und Stärke (`TUNABLE` in `src/course/items.ts`).
- **Deko**: Bäume, Laternen, Schilder und mehr neben die Bahn stellen (Auswahl in `src/scenery/deco.ts`), nur fürs Auge.
- **Raster**: Punkte rasten auf 1 oder 2 m ein. **Landschaft**: fest gewählt oder zufällig.
- **Prüfen** (neben Par): Ein Prüf-Ball spielt die Bahn mit der echten Physik, zeigt seinen Weg und schlägt das Par vor (`solver.ts`). Findet er keinen Weg, zeigt ein roter Ring, wo er hängen bleibt.
- Start ist immer der erste Punkt, das Grün mit dem Loch hängt automatisch am letzten Punkt.
- Bis zu 9 Bahnen pro Strecke, Par und Breite pro Bahn, optional Party-Modus (Bahn 1 mehrere Runden mit Gegenständen) und Überraschungskisten. Strg+Z macht rückgängig.
- **Bahn testen** spielt die Bahn sofort allein, Esc führt zurück in den Editor.

Unter **Strecken** sucht man nach Name, Landschaft und Anzahl der Bahnen.

Strecken werden automatisch im Browser gespeichert. **Online teilen** lädt sie in Supabase hoch (Tabelle `courses`, Migration in `supabase/migrations/`). Danach erscheint sie bei allen unter „Von anderen geteilt“, lässt sich per Link (`?course=<id>`) weitergeben und unter „Lobby erstellen“ → „Eigene Strecke“ mit Freunden spielen. Ändern oder löschen kann die Online-Kopie nur der Browser, der sie hochgeladen hat (geheimer Schlüssel im localStorage).

**Gemeinsam bauen** öffnet die eigene Strecke für bis zu drei Freunde, der Link (`?build=<code>`) führt sie direkt in den Editor. Alle sehen die Zeiger der anderen, Rückgängig nimmt nur eigene Änderungen zurück. Gespeichert wird beim Besitzer, sein Browser hat den gültigen Stand und führt gleichzeitige Änderungen zusammen (`cobuild.ts`, `merge.ts`).

Geteilte Strecken ohne Party-Modus haben eine Bestenliste unter Freunden (**Rekorde**, Tabelle `course_scores`, Migration `20261223200000_course_scores.sql`). Ein Ergebnis gilt für die Bahn, wie sie gerade gebaut ist: Wird sie umgebaut, beginnt sie von vorn.

Code: `src/editor/` (`format.ts` Datenformat und Umwandlung in normale Bahnen, `editor.ts` Editor, `courses.ts` Streckenliste, `store.ts` Speichern lokal und online, `records.ts` Bestenliste).

## Lokal starten

```bash
npm install
npm run dev
```

Jeder Push auf `main` wird automatisch per GitHub Actions auf GitHub Pages veröffentlicht.

## Supabase

Das Supabase-Projekt `chaos-putt` ist eingerichtet, URL und Publishable Key stehen in `.env.production` / `.env.development` (die sind öffentlich gedacht, der Schutz läuft über Row Level Security). Die Tabelle kommt aus `supabase/migrations/`.

Multiplayer läuft über Supabase Realtime (Presence für die Lobby, Broadcast für Ballpositionen und Punkte), dafür braucht es keine Tabellen. „Freunde online“ und Einladungen kommen aus der Migration `20261223180000_friends_online.sql`; solange sie fehlt, blendet das Spiel die Liste aus.

Wer die Verbindung verliert oder neu lädt, bekommt den Stand der Runde von einem Mitspieler (`src/online/snapshot.ts`) und bleibt so lange 20 Sekunden in der Runde. Neue Zustände einer Runde müssen darum in `Snapshot` ergänzt werden.

## Backups

Jede Nacht um 3:17 Uhr UTC sichert die Datenbank Accounts, Spielstände, Freundschaften, Strecken samt Ergebnissen und Runden (Migration `20261222230000_backups.sql`, geplant mit `pg_cron`). Aufbewahrt werden 14 Tage lang alle Stände, danach 8 Wochen lang die vom Montag. Die Sicherungen enthalten auch Passwort-Hashes. Sie liegen im Schema `private` derselben Datenbank, sind also über die API nicht erreichbar und gehören nie in dieses öffentliche Repo. Geht das ganze Supabase-Projekt verloren, sind sie mit weg.

Bedienung im SQL-Editor von Supabase:

```sql
select * from private.backups order by id desc;           -- vorhandene Sicherungen
select private.make_backup();                             -- sofort sichern
select * from private.restore_backup(12);                 -- alles Fehlende aus Sicherung 12 zurückholen
select * from private.restore_backup(12, false, 'Name');  -- nur einen Account
select * from private.restore_backup(12, true);           -- auch vorhandene Spielstände und Strecken zurücksetzen
```

Vor jeder Wiederherstellung wird der aktuelle Stand gesichert, gelöscht wird dabei nichts. Neue Tabellen mit Spieldaten müssen in `make_backup` und `restore_backup` ergänzt werden.

## Sicherheit

- `src/validate.ts` prüft jede Nachricht anderer Spieler, bevor das Spiel sie benutzt. Neue Nachrichten in `net.ts` brauchen dort eine eigene Prüfung.
- `vite.config.ts` setzt im Build eine Content Security Policy: nur eigene Skripte, Verbindungen nur zu unserem Supabase-Projekt. Externe Dienste oder Schriften müssten dort eingetragen werden.
- Neue Tabellen und Funktionen in Supabase sind gesperrt, bis die Migration sie mit `grant` freigibt. Hilfsfunktionen für Begrenzungen liegen im Schema `private`.
- Accounts entstehen nur über die Edge Function `signup`, nicht über das Supabase-Dashboard. Passwort ändern und Account löschen laufen über `account`, beides nur mit dem aktuellen Passwort.

## Technik

Die Migration `20261223210000_watch.sql` sammelt Abstürze und den Verbrauch des kostenlosen Supabase-Tarifs. Gemeldet werden Fehlertext, Stelle im Code, Bahn und Browser, aber kein Name, Account oder Raumcode (`src/watch/`). Die Zahl der Nachrichten zählen die Browser selbst, sie ist also eine Schätzung.

Zu sehen ist beides im Spiel unter **Profil → Technik**, aber nur für Accounts in `private.admins`. Sie bekommen auch einen Hinweis, sobald ein Limit zu 75 % voll ist oder ein neuer Absturz vorliegt. Eintragen im SQL-Editor von Supabase, Name in Kleinbuchstaben:

```sql
insert into private.admins select id from public.profiles where name_key = 'name';
```

## Rekorde nachspielen

Freunde sehen in der Bestenliste nur Ergebnisse, die der Server nachgerechnet hat (Migration `20261223220000_checked_scores.sql`, Edge Function `referee`).

- `src/referee/tape.ts` zeichnet auf, wo und wie schnell jeder Schlag beginnt. Weil die Physik in festen Takten läuft, ergibt das immer denselben Weg. Was der Zufall oder ein Mitspieler am Ball ändert, muss die Aufzeichnung kennen: Neue Effekte mit `Math.random()` brauchen in `game.ts` direkt danach `this.tape.mark()` und in `judge.ts` (`kick`) eine Regel, wie stark der Stoß sein darf.
- `src/referee/submit.ts` schickt neue Bestwerte an die Function, auch später, falls gerade keine Verbindung oder kein Account da ist.
- `src/referee/judge.ts` rechnet nach. `npm run build` baut daraus `dist/referee.js` (das Spiel ohne Bild und Ton). Die Function lädt die Datei von GitHub Pages, passt also nach jedem Update von selbst zur Physik.
- Wer von einem Mitspieler angerempelt wurde, bekommt für dieses Loch keinen geprüften Rekord. Geteilte Strecken und das Profil eines Freundes werden nicht geprüft.

## Aufbau

- `src/course/` – alles rund um Bahnen:
  - `types.ts` – Datenformat (Bauteile, Bahn, Modus)
  - `builder.ts` – Bausteine: `floor`, `wall`, `walls`, `straight` (auch Rampen), `arc` (Kurven), `halfpipe`, `bumper`, `spinner`
  - `surfaces.ts` – Untergründe mit Grip, Abprall und Rollwiderstand (`grass`, `wall`, `bumper`, `rubber`, `ice`, `sand`)
  - `build.ts` – baut aus der Beschreibung Physik und Grafik, inklusive echtem Loch im Boden
  - `track.ts` – durchgehende, glatte Strecken (Catmull-Rom-Kurve, flach oder Halfpipe, weich überblendet)
  - `items.ts` – Gegenstände für den Party-Modus: Physik-Bauteile pro Gegenstand
  - `models.ts` – 3D-Modelle der Gegenstände mit kleinen Animationen, Farben und Materialien kommen aus dem Design
  - `designs.ts` – ein Design je Landschaft für Gegenstände und Strecke (Schlüssel = id der Landschaft)
  - `joints.ts` – verbindet alle Banden einer Bahn zu durchgehenden Zügen mit sauberen Ecken (nur Grafik)
  - `material.ts` / `trim.ts` – Muster im Shader bzw. Belag, Banden und Schmuck der Bahn
  - `terrain.ts` – Eis/Sand-Belag über ein Stück der Strecke
  - `campaign/` – die Kampagnen mit 9 Löchern pro Landschaft
  - `party-models.ts` – Modelle für Drehscheibe, Flipperhebel, Rohr und Nebelmaschine
  - `classic.ts`, `chaos.ts`, `gipfel.ts`, `hafen.ts` – die Modi; `index.ts` – Liste aller Modi
- `src/scenery/` – Landschaft um jede Bahn, wechselt von Bahn zu Bahn bzw. Runde zu Runde (alle Spieler sehen dieselbe):
  - `themes.ts` – die Landschaften (Sommerwiese, Herbstwald, Winterwald, Tropeninsel, Wüstencanyon, Kirschblütengarten, Zauberwald, Vulkan, Korallenriff) und ihre Rotation
  - `index.ts` – Gelände und Verteilung von Wald, Unterholz, Deko, Teichen und Einzelstücken
  - `plants.ts`, `landmarks.ts` – Modelle (Bäume und Deko in großer Zahl bzw. Windmühle, Hütte, Leuchtturm ...)
  - `backdrop.ts` – Himmel, Horizont, Wolken und Wetter (Schnee, Laub, Blütenblätter, Glühwürmchen)
- `src/party.ts` – Fallen-Meldungen und Zwischenstand; `src/gadgets.ts` – Physik von Drehscheibe und Rohr, Besitzer-Ring; `src/item-thumbs.ts` – Bilder der Gegenstände für die Auswahl
- `src/hud-effects.ts` – Symbole für aktive Power-Ups und Anti-Ups
- `src/profile/` – Spielerrang und Prozent (`standing.ts`, folgt nur aus Statistik, Medaillen und Golfbällen), Namensschild und Titel, eigene Bälle, Profil der Freunde (Migration `20261223200000_friend_profile.sql`), Pokalzimmer.
- `src/lexicon.ts` – Gegenstände nachschlagen; `src/whats-new.ts` – Liste „Was ist neu“ (neuer Eintrag mit höherer `id` löst den Hinweis aus); `src/dots.ts` – Zeichen je Spielerfarbe; `src/loading.ts` – Ladebildschirm; `src/home-ball.ts` – Ball auf der Startseite.
- `src/back.ts` – Zurück-Knopf des Browsers. Neue Seiten brauchen nur einen `.back`-Knopf; die Adresse nur über `backButton.setUrl` ändern.
- `src/game.ts` – Ball, Physik-Schleife, Steuerung, Kamera, Zuschauen.
- `src/aiming.ts` – Zielpfeil, sichtbarer Schläger, Landepunkt; `src/marks.ts` – Rollspuren, Schmutz am Ball und nasse Spur; `src/camera.ts` – Kamera weicht Hindernissen aus, Blick von oben.
- `src/clubs.ts` – Schläger zum Aussuchen (neuer Schläger = Eintrag in `CLUBS`); `src/rim.ts` – Kreisen am Lochrand; `src/shake.ts` – Kamera wackelt bei Explosionen.
- `src/nametags.ts` – Namen über den Bällen; `src/progress.ts` – Fortschrittsleiste (Weg zum Loch aus `course/route.ts`); `src/slowmo.ts` – wann und wie die Zeitlupe am Loch läuft.
- `src/preload.ts` – baut das nächste Loch schon während des Spielens in kleinen Stücken.
- `src/net.ts` – Räume über Supabase Realtime, öffentliche Lobby-Liste, Runden speichern.
- `src/watch/` – Abstürze melden, Nachrichten zählen, Seite „Technik“.
- `src/online/` – Wiederverbinden, Zuschauen, Verbindungsanzeige, Übungsgrün, Freunde online, Hinweis auf neue Version.
- `src/main.ts` – Menüs, Lobby, Ablauf, Timer, Punkte.

## Bahnen bauen

Eine Bahn ist eine Liste von Bauteilen. Beispiel:

```ts
{
  name: 'Meine Bahn',
  par: 3,
  start: [0, 0, 6],
  cup: [0, 0, -6],              // muss auf einer flachen Bodenplatte liegen
  pieces: [
    ...straight([0, 0, 8], [0, 0, -2]),                       // gerade, mit Banden
    ...straight([0, 0, -2], [0, 1, -6], { walls: 'none' }),   // Rampe ohne Banden
    ...arc(5, -6, 5, Math.PI, Math.PI * 1.5, 1),              // Rechtskurve
    floor(-2, -9, 2, -6, 0, 'ice'),                           // Eisplatte
    bumper(0, 0, -3),
  ],
  timeLimit: 180,   // optional, Sekunden im Multiplayer
  maxStrokes: 12,   // optional
}
```

Lange Strecken baut man am besten mit einem `track`-Bauteil (siehe `chaos.ts`): Kontrollpunkte setzen und pro Abschnitt festlegen, ob flach oder Halfpipe, mit oder ohne Banden und welcher Untergrund.

Neuen Untergrund anlegen: Eintrag in `surfaces.ts` ergänzen. Neuen Modus anlegen: Datei in `src/course/` und in `index.ts` eintragen, er erscheint dann automatisch in der Modus-Auswahl.

Neue Landschaft anlegen: Eintrag in `src/scenery/themes.ts` ergänzen, sie kommt automatisch in die Rotation. Dazu ein Design in `src/course/designs.ts` mit derselben id (ohne Eintrag gilt Clubhaus).

Zum Testen einzelner Bahnen: `?debug` an die URL hängen und in der Browser-Konsole `cp.loadHole(3)` aufrufen.
