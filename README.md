# Mockbird

Lern-App für Uni-Fächer: Kapitel mit Level, Karteikarten, Übungsfragen mit Spaced Repetition,
Kapiteltests, ein Abschlusstest im Prüfungsformat und eine Rangliste. Konzept: [KONZEPT.md](KONZEPT.md).

Früher hieß die App „Lernwerk“. Der angezeigte Name steht an einer Stelle (`APP_NAME` in [`src/config.ts`](src/config.ts),
dazu `public/sw.js`). Speicherschlüssel im Browser (`lernwerk-…`), Firebase-Projekt und Backup-Format behalten den alten
Namen, sonst wären Lernstände und Anmeldungen weg.

**Live:** https://dominikschustr.github.io/learning-app/ – jede Person hat ihren eigenen Lernstand im eigenen Browser.

Die App ist eine statische Seite auf **GitHub Pages**: Jeder Push auf `main` baut sie über GitHub Actions neu
und veröffentlicht sie. Für öffentliche Repos ist das kostenlos und ohne Kontingent. Konten, Synchronisation und
Rangliste laufen über ein kostenloses Firebase-Projekt (siehe unten).

## Lokal starten

```bash
npm install
npm run dev
```

→ http://localhost:3000

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Statische Seite nach `out/` bauen (validiert alle Inhalte) |
| `npm test` | Tests für Bewertung, Spaced Repetition, Level, Rangliste und Inhalte |
| `npm run lint` | ESLint |
| `npm run originals` | Liste der Original-Klausuren aus dem Ordner `Originale/` neu erzeugen (siehe unten) |
| `npm run new-subject -- <id> "<Name>" <Kürzel>` | Neues Fach anlegen (siehe [content/README.md](content/README.md)) |
| `npm run test:rules` | Konten und Firestore-Regeln in den lokalen Firebase-Emulatoren testen (braucht Java und `firebase-tools`; läuft auch automatisch in GitHub Actions) |

## Gestaltung

Name und Logo sind Mockbird, Schrift und Farben kommen aus dem früheren Lernwerk-Design (Dezember 2026 auf Wunsch
zurückgeholt, weil es übersichtlicher war): warmes Papier (`--bg`), weiße Karten mit weichem Schatten und 16 px Rundung
(`.card`), Blau (`--accent`) als einziger Akzent, eine Schrift (Inter, Ziffern mit `tabular-nums`); alles in
[`src/app/globals.css`](src/app/globals.css). Keine Verläufe, Symbole ohne farbige Kästchen. Ein hervorgehobenes Wort
in einer Überschrift (`.marker`) steht in Blau; `--mark` (Fokus-Stunde, Wochensieger) ist dasselbe Blau. Fachfarben für
Symbole und Balken immer über `tint()`, damit sie im Dunkelmodus lesbar bleiben.

Weniger ist mehr: Was zusammengehört, steht in einer Karte. Erklärtexte, die man einmal gelesen hat (Berechnung des
Stands, Beschreibung einer Klausur), stehen aufgeklappt oder als Tooltip statt dauerhaft auf der Seite. Dieselbe Zahl
erscheint auf einer Seite nur einmal.

Aufbau der Startseite (so gewollt, nicht umbauen): Tagesziel, Streak und Level nebeneinander, dann Fokus-Stunde als
schmale Zeile, Tages- und Wochen-Challenge nebeneinander (gleicher Aufbau), Fächer als Kacheln, zuletzt Aktivität und
Achievements nebeneinander.

## Sprache

Alles, was Nutzer sehen, ist seit Dezember 2026 **Englisch** (britische Schreibweise, Zahlen und Daten über `en-GB`,
typografische Anführungszeichen “ ”): Oberfläche, Mitteilungen, KI-Bewertung und alle Lerninhalte samt Erklärungen,
Quellenangaben (`basis`) und Klausurtiteln. Code-Kommentare, Tests, Entwickler-Fehlermeldungen und diese Dokumentation
bleiben deutsch; hier genannte deutsche Bezeichnungen meinen die englischen in der App (Klausur = exam, Probeklausur = mock exam,
Altklausur = past exam, Karteikarten = flashcards, Rangliste = leaderboard, Fokus-Stunde = Focus Hour). Das Zahlenfeld
bei Rechenaufgaben versteht weiterhin `13.8` und `13,8`.

## Inhalte und neue Fächer

Pro Fach ein Ordner unter `content/subjects/<fach>/` mit `subject.json`, Fragen, Karteikarten, Lesetexten und den
Vorlesungsdokumenten in `sources/`. Ein neues Fach braucht keine Code-Änderung – Anleitung, Formate und ein
fertiger Auftrag für Claude stehen in **[content/README.md](content/README.md)**.

## Einrichtung (einmalig)

### 1. GitHub Pages einschalten

Im Repository: **Settings → Pages → Build and deployment → Source: „GitHub Actions“**. Danach veröffentlicht
jeder Push auf `main` die App (Fortschritt unter *Actions → Deploy*, dauert ca. 2 Minuten). Manuell neu
veröffentlichen: *Actions → Deploy → Run workflow*.

### 2. Firebase einrichten (Konten, Synchronisation, Rangliste)

Die App läuft nur mit Konto. Konten, Lernstände und Rangliste liegen in einem kostenlosen Firebase-Projekt
(Spark-Plan: keine Kreditkarte, ohne Abrechnungskonto keine Kosten). Das Projekt ist in
[`src/config.ts`](src/config.ts) eingetragen (`projectId`, `apiKey` – nicht geheim, geschützt wird über die Regeln).

1. Auf [console.firebase.google.com](https://console.firebase.google.com) ein Projekt erstellen.
2. **Authentication → Jetzt starten → Anmeldemethode → E-Mail-Adresse/Passwort** einschalten und speichern.
3. **Firestore Database → Datenbank erstellen**: Standort in Europa, **Produktionsmodus**.
4. Im Firestore-Tab **Regeln** den gesamten Inhalt von [`firestore.rules`](firestore.rules) einfügen und
   **Veröffentlichen**. Später übernimmt das der Deploy-Workflow automatisch (siehe 3., Secret `FIREBASE_SERVICE_ACCOUNT`).
5. Zahnrad → **Projekteinstellungen → Meine Apps → Web-App hinzufügen**, `projectId` und `apiKey` in
   `src/config.ts` eintragen.

Was die Regeln sicherstellen: Den Lernstand (`progress/{uid}`) kann nur das eigene Konto lesen und schreiben;
die Rangliste (`users/{uid}`: Name, XP, Tagesstand, Tagesziel, Streak) und die markierten Fragen
(`highlights/{uid}`: Name und markierte Fragen) sehen alle Angemeldeten, ändern kann jedes Konto nur den
eigenen Eintrag. Private Ligen (`leagues/{id}`) lesen nur ihre Mitglieder; beitreten kann nur, wer eine Einladung
(`invites/{liga}_{adresse}`) an die eigene E-Mail-Adresse hat. Einladungen sehen nur die einladende und die eingeladene
Person, andere Mitglieder also keine Adressen. Den Zugang (`access/{uid}`) liest nur das eigene Konto, schreiben kann
ihn kein Konto. Die Original-Klausuren (`originals/{hash}`) können alle Angemeldeten laden; hochladen lassen sich
nur genau die Dateien aus der Liste in den Regeln.

### 3. Mitteilungen (Tagesziel und Rangliste)

Unter *Einstellungen → Mitteilungen* (oder über den Hinweis auf der Startseite) gibt es pro Gerät zwei Schalter:

- **Erinnerung ans Tagesziel**: abends zur gewählten Uhrzeit eine Mitteilung, falls das Tagesziel noch offen ist.
- **Rangliste**: eine Mitteilung, wenn jemand aus der Rangliste gerade lernt („Anna lernt gerade – schon 12
  Antworten heute“). Pro lernender Person höchstens alle drei Stunden, nur zwischen 7 und 22 Uhr; mehrere
  Lernende werden zusammengefasst. Tippen öffnet die Rangliste.

Das Gerät speichert sein Push-Abo mit beiden Schaltern in Firestore (`push/{id}`). Der Workflow
[`remind.yml`](.github/workflows/remind.yml) läuft tagsüber alle 10 Minuten (angestoßen von cron-job.org, siehe
Schritt 4 unten), liest Abos und Ranglisten-Stand mit einem Dienstkonto und verschickt die Mitteilungen
([`scripts/reminders.mjs`](scripts/reminders.mjs)). Wer seit dem letzten Lauf gelernt hat, erkennt er am Stand
in `users/{uid}`; den gemerkten Stand legt er in `notify/activity` ab (für Konten gesperrt).

**`firestore.rules` werden automatisch veröffentlicht:** Bei jedem Push auf `main` testet der Deploy-Workflow
die Regeln im Emulator und spielt sie mit dem Dienstkonto ins Firebase-Projekt ([`scripts/deploy-rules.mjs`](scripts/deploy-rules.mjs)).
Einfügen in der Konsole ist nicht mehr nötig.

Einmalig einrichten:

1. Firebase-Konsole → Projekteinstellungen → **Dienstkonten** → **Neuen privaten Schlüssel generieren**.
2. GitHub → Repository → Settings → Secrets and variables → **Actions** → zwei Secrets anlegen:
   - `FIREBASE_SERVICE_ACCOUNT`: kompletter Inhalt der heruntergeladenen JSON-Datei
   - `VAPID_PRIVATE_KEY`: privater Web-Push-Schlüssel (Gegenstück zu `PUSH.vapidPublicKey` in [`src/config.ts`](src/config.ts))
3. Actions → **Deploy** → **Run workflow** (veröffentlicht die Regeln), danach Actions → **Remind** → **Run workflow**.
4. **Takt von außen** – GitHubs eigener Zeitplan (`schedule`) startet den Workflow bei diesem Repository nur alle
   4–12 Stunden, die Mitteilungen kämen dann Stunden zu spät. Deshalb stößt ihn ein kostenloser Cron-Dienst an:
   1. GitHub → Settings → Developer settings → **Fine-grained tokens** → *Generate new token*: Name `remind-trigger`,
      Ablauf z. B. 1 Jahr, *Only select repositories* → `learning-app`, *Permissions* → **Actions: Read and write**
      (sonst nichts). Token kopieren.
   2. [cron-job.org](https://cron-job.org) → Konto anlegen → **Create cronjob**:
      - URL: `https://api.github.com/repos/dominikschustr/learning-app/actions/workflows/remind.yml/dispatches`
      - Zeitplan: *Custom* → Minuten `*/10` (bzw. „alle 10 Minuten“), Stunden 6–23, Zeitzone Europe/Berlin
      - Reiter *Advanced*: Request method **POST**, Request body `{"ref":"main"}`, Headers
        `Accept: application/vnd.github+json`, `Authorization: Bearer <Token>`, `X-GitHub-Api-Version: 2022-11-28`
      - *Notify on failure* einschalten (meldet z. B. einen abgelaufenen Token)
   3. *Test run* → Antwort **204** heißt: Lauf gestartet, unter Actions → Remind sichtbar (Ereignis `workflow_dispatch`).

   Der Token kann nur Workflows dieses Repositorys starten, keinen Code lesen oder ändern. Läuft er ab: neuen erzeugen
   und im Cronjob den `Authorization`-Header ersetzen.

Auf dem iPhone kommen Mitteilungen nur an die Home-Bildschirm-App (Safari → Teilen → Zum Home-Bildschirm, iOS 16.4+).
Neue Schlüssel: `npx web-push generate-vapid-keys`, öffentlichen in `src/config.ts`, privaten als Secret.

### 4. Optional: KI-Bewertung der Kurzantworten

Jede Person kann unter *Einstellungen → KI-Bewertung* einen eigenen, kostenlosen API-Key aus
[Google AI Studio](https://aistudio.google.com/apikey) eintragen (keine Abrechnung aktivieren). Der Key bleibt
nur in diesem Browser. Ohne Key bewertet man Kurzantworten selbst anhand der Kernpunkte.

## Konto, Synchronisation und Rangliste

Beim ersten Öffnen registriert man sich mit Name, E-Mail-Adresse und Passwort (oder meldet sich an; „Passwort
vergessen?“ schickt einen Link per E-Mail). Der Lernstand gehört zum Konto: Auf jedem Gerät anmelden, dann gleicht
er sich automatisch ab (nach Änderungen, beim Wechsel zurück in die App, wenn das Gerät wieder online ist).
Beim Abmelden wird der Stand zuerst hochgeladen und dann vom Gerät entfernt.

Unter *Rangliste* (Pokal-Symbol oben) gibt es zwei Arten von Ligen:

- **Uni-Liga**: alle, die sich angemeldet haben. Nur hier gibt es Wochenprämie, Pokale und Auf-/Abstiegspfeile.
- **Private Ligen**: selbst anlegen (höchstens 50 Mitglieder) und Freunde über ihre E-Mail-Adresse einladen. Die App
  verschickt selbst keine E-Mails: Die Einladung erscheint in der App, sobald sich die Person mit genau dieser Adresse
  anmeldet (Punkt am Pokal-Symbol). „E-Mail schreiben“ öffnet das eigene Mailprogramm mit fertigem Text. Wer die Liga
  angelegt hat, kann sie umbenennen, Mitglieder entfernen und sie auflösen; alle anderen können austreten.

In der Uni-Liga stehen alle Konten mit Level/XP, Antworten heute (mit Tagesziel) und
Streak sowie die **Wochenliga** (XP von Montag bis Sonntag, Neustart jeden Montag um 0 Uhr) – dazu Siegertreppchen, Ligen nach Level (Bronze bis Legende), Streak-Abzeichen, „Dein Duell“ mit den Plätzen
vor und hinter dir, ein gemeinsames Tagesziel aller, Auf-/Abstiegspfeile und Überhol-Meldungen seit dem letzten Besuch
(gemerkt auf dem Gerät) sowie vier Ranglisten-Achievements. Für die Wochenliga meldet jedes Konto zusätzlich `weekXp` und `week` (Montag der
Woche); die XP je Tag werden dafür pro Gerät mitgezählt und synchronisiert. Solange die veröffentlichten
`firestore.rules` die Wochenfelder nicht kennen, meldet die App automatisch ohne sie weiter. Gemeldet wird höchstens einmal pro Minute beim Lernen und beim Verlassen der App (nur bei Änderungen),
geladen nur beim Öffnen der Rangliste. Name ändern, abmelden und Konto löschen unter *Einstellungen*.
**Wochensieger:** Montags feiert die App beim ersten Öffnen kurz den Sieger der Wochenliga der Vorwoche (Pokal,
Konfetti, bei Gleichstand alle). Dafür meldet jedes Konto zusätzlich `lastWeekXp` (XP der Vorwoche); wer zuletzt
noch in der Vorwoche gemeldet hat, zählt mit `weekXp`. Gemerkt wird pro Gerät (`lernwerk-week-winner`).
**Wochenprämie:** Platz 1–3 der Wochenliga bekommen 150 / 100 / 50 Bonus-XP, abzuholen in der Rangliste in der Woche
danach (hinter einem muss noch jemand liegen). Abgeholt wird im Wochen-Log (`weekly[Woche]`, `podium-N`) und damit
synchronisiert; die Zahl gewonnener Wochenligen meldet jedes Konto als `wins` (Pokal neben dem Namen). Außerdem meldet
es `focusUntil` (Ende der laufenden Fokus-Stunde) für das 2×-Abzeichen; jede Zeile hat ein Profilbild mit Statuspunkt
(grün = in den letzten 10 Minuten aktiv, rot = heute noch nichts gelernt) und den Status als Text („online“, „vor 2 Std.
aktiv“, „zuletzt gestern“). Über der Liste steht, wer gerade lernt; die Seite lädt dafür jede Minute nach. Überhol-Meldungen kommen zuerst aus der Wochenliga, sonst aus der Level-Rangliste.

**Klausurtermine** trägt jede Person auf der Fachseite selbst ein; vorgegebene Termine gibt es nicht. Ohne Termin
entfallen Countdown und Prüfungsplan. Konten, die vor dem 17.12.2026 schon gelernt haben, behalten die früher fest
eingetragenen Termine als eigene ([`src/lib/legacy.ts`](src/lib/legacy.ts)).

**Aufgaben je Klausur:** Unter *Ganze Klausuren* zeigt jede Karte je Teil einen Punkt pro Aufgabe in der Farbe ihres
Stands und eine aufklappbare Aufgabenliste wie in der Aufgaben-Tabelle – auswählen, einzeln oder als Auswahl üben.

**Fragen markieren – für dich und die Lerngruppe:** Es gibt eine einzige Markierung für Fragen: „Markieren“
(Lesezeichen-Symbol, beim Üben auch Taste `M`, außerdem in der Aufgaben-Tabelle der Probeklausuren und in der
Auswertung). Markierte Fragen sieht die ganze Lerngruppe: über der Frage steht „Adrian hat diese Frage markiert“,
in der Aufgaben-Tabelle stehen die Namen. Eigene und fremde Markierungen sind getrennte Kategorien: Kachel
*Meine markierten* (`/practice?mode=marked`) und *Von anderen markiert* (`/practice?mode=others`) auf der Fachseite
(Training), dazu je ein Link auf der Kapitelseite und die Filter *Von mir markiert* / *Von anderen markiert* in der
Aufgaben-Tabelle – jeweils auch reine Klausuraufgaben. Haben du und jemand anderes dieselbe Frage markiert, steht
sie in beiden. Alte Links mit `mode=highlighted` führen zu *Meine markierten*.
Gespeichert wird je Konto in `highlights/{uid}` (Hinzufügen/Entfernen atomar in Firestore, damit sich zwei Geräte
nicht überschreiben); geladen beim Start, beim Zurückkehren in die App und alle drei Minuten. Ohne Konto bleiben
Markierungen lokal; frühere private Markierungen (`marks`, „q:…“) übernimmt die App nach dem Laden einmalig in die
gemeinsame Liste. Karteikarten-Markierungen bleiben privat.

**Zusatzaufgaben:** Fragen mit `"extra": true` (und `"paperOnly": true`) stehen in keiner Probeklausur, zählen aber
zu den *Klausuraufgaben* ihres Kapitels. In der Aufgaben-Tabelle bilden sie die hervorgehobene Gruppe
*Zusatzaufgaben* (ohne Punkte), beim Üben trägt die Frage das Etikett „Zusatzaufgabe“. Beispiel:
`content/subjects/accounting/questions/extra-t1.json` (Single vs. two statements, nature vs. function).

## Website (vor der Anmeldung)

Wer nicht angemeldet ist, sieht unter `/` die öffentliche Website (Aufbau angelehnt an ecoreps.de): Einstieg mit
Hochschulwahl, „Why Mockbird?“, „What you get“ (Reiter Material/Practice/Platform), Kurse je Hochschule mit echten Zahlen
aus den Inhalten, Preise, FAQ. Angemeldete sehen unter `/` weiter die Übersicht. Bewertungen/Rezensionen gibt es bewusst
keine, solange keine echten vorliegen.

- `/start/?school=…&semester=…`: Hochschule → Semester → Konto anlegen. Angemeldet übernimmt dieselbe Seite die Wahl
  und führt zur Übersicht.
- `/login/`: Anmeldung. Jeder andere Link in die App zeigt ohne Anmeldung ebenfalls die Anmeldung.
- Code: [`src/components/site/`](src/components/site/); `Providers` zeigt `Site` statt der App, solange niemand
  angemeldet ist. Die Daten (Hochschulen, Fächerumfang) gibt das Layout mit (`getSchools`, `getSiteSubjects`).

## Hochschulen und Semester

[`content/catalog.json`](content/catalog.json) ordnet Hochschule → Semester → Fächer. Eine Hochschule ohne Semester
(derzeit EDHEC, HEC Paris, Dauphine) steht auf der Website als „Coming soon“ und erscheint in der App nicht. Sobald es
Fächer gibt, dort eintragen. Wer sich über die Website anmeldet, hat sein Semester schon gewählt; sonst fragt die App beim
ersten Öffnen danach. Die Wahl wird synchronisiert.

## Zugang (Paywall)

**Eingeschaltet** (`PAYWALL.enabled` in [`src/config.ts`](src/config.ts)). Konten von vor `PAYWALL.since` behalten vollen
Zugang: Der Deploy trägt sie mit `scripts/grant-access.mjs` ein. Je Fach ist nur das erste Kapitel offen (ohne dessen
Klausuraufgaben); Klausuren, Original-PDFs und alles andere zeigen den Sperrbildschirm.

Gekauft wird **je Semester** für `PAYWALL.price` (25 €). `access/{uid}` mit Feld `semesters` (Liste wie `["escp/s1"]`,
optional Ablauf `until`) schaltet genau diese Semester frei; ein Eintrag **ohne** `semesters` (so legt ihn
`grant-access.mjs` für bestehende Konten an) gilt für alles. Schreiben darf `access` nur ein Dienstkonto, also später der
Zahlungsanbieter über einen Server. Der Knopf „Unlock for €25“ führt zu `PAYWALL.checkoutUrl` (z. B. Stripe Payment Link)
mit `client_reference_id=<uid>__<hochschule>-<semester>`; solange die Adresse leer ist, steht dort „Buying isn’t possible
yet“. Vorschau nur auf dem eigenen Gerät: `/settings/?paywall=on`, zurück mit `?paywall=off`.

Noch offen, denn bisher ist das nur eine Sperre in der Oberfläche:

1. Weg von GitHub Pages auf ein Hosting mit Server, Repo auf privat stellen (die Inhalte stehen auch im Git-Verlauf).
2. Fragen, Karten und Klausuren erst nach Prüfung des Zugangs ausliefern statt als Teil der statischen Seite.
3. Rechte an fremdem Material klären (Verlagsaufgaben, Vorlesungsfolien, Altklausuren).
4. Zahlungsanbieter anbinden: `PAYWALL.checkoutUrl` eintragen und nach dem Kauf `access/{uid}.semesters` ergänzen
   (Webhook auf einem Server oder ein Abgleich im Workflow, der die Käufe beim Anbieter abfragt).
5. Impressum und Datenschutzerklärung für die Website, AGB/Widerrufsbelehrung für den Kauf.

## Spaßmodus

Unter *Einstellungen → Spaßmodus* (je Gerät, von Haus aus aus): alberne Töne und Sprüche nach jeder Antwort,
Emoji-Regen bei Combos (3, 5, 10, 15, 20 …), eine Fassrolle bei 10 richtigen in Folge, eine Ente zum Fangen und ein
Urteil am Ende der Session. In Klausuren passiert nichts davon, bei „Bewegung reduzieren“ entfallen die Animationen.
„Töne“ lässt sich getrennt ausschalten. Sprüche und Belohnungen stehen in [`src/lib/fun.ts`](src/lib/fun.ts), die Töne
in [`src/lib/funsounds.ts`](src/lib/funsounds.ts) (per Web Audio erzeugt, keine Audiodateien).

## Original-Klausuren zum Herunterladen

Bei jeder Probeklausur, zu der das Original vorliegt, gibt es auf der Karte einen Knopf „Original“ (PDF). Repo und
Website sind öffentlich, deshalb liegen die PDFs **nicht** hier, sondern in Firestore und sind nur nach Anmeldung
abrufbar. Im Repo stehen nur Bezeichnung, Größe und Prüfsummen (`content/originals.json`).

Neue Originale hinzufügen:

1. PDF in den Ordner `Originale/` legen (steht in `.gitignore`), Name `<fach>__<klausur-id>__<Bezeichnung>.pdf`,
   z. B. `accounting__exam-2024__Klausur.pdf`. Vorher Namen, Matrikelnummern und Kommentare anderer entfernen.
2. `npm run originals` – aktualisiert `content/originals.json` und die Liste in `firestore.rules`; committen und pushen.
3. Nach dem Deploy in der App angemeldet `/settings/?originale=1` öffnen und alle PDFs aus `Originale/` auswählen.
   Schon vorhandene werden übersprungen.

Aus der Liste entfernte Dateien sind nach dem nächsten Deploy gesperrt.

## Umzug von der alten Vercel-Adresse

Der Lernstand liegt im Browser und hängt an der Adresse. Auf der alten Seite
(lernwerk-app.vercel.app) unter *Einstellungen → Backup → Exportieren* sichern, auf der neuen Seite unter
*Importieren* einlesen, nachdem du dich angemeldet hast – der importierte Stand wird mit deinem Konto zusammengeführt.
