# Trainingsplan (PWA)

Mobile-first Web-App für den 3er-Split (Antefokus · Legs · Postefokus). Läuft offline und lässt sich auf dem Homescreen installieren. Keine Anmeldung, kein Backend – alle Daten liegen im `localStorage` des Geräts.

## Entwicklung

```bash
npm install
npm run dev       # Entwicklungsserver
npm run build     # Produktions-Build nach dist/
npm run preview   # Build lokal testen (Service Worker aktiv)
```

Zum Installieren auf dem Handy `dist/` auf einen beliebigen HTTPS-Host legen (z. B. GitHub Pages, Netlify). Der Build nutzt relative Pfade und läuft daher auch in einem Unterordner.
iPhone: Safari → Teilen → „Zum Home-Bildschirm". Android: Chrome → „App installieren".

## Funktionen

- Startseite „Heute“: Übungen frei per **+** für heute auswählen (oder einen ganzen Plan-Tag mit **Alle +**), Reihenfolge per Drag and Drop am Griff ☰ ändern, mit **−** wieder entfernen
- Jede Übung zeigt, wann sie zuletzt gemacht wurde (in Tagen) und mit wie vielen Sätzen, Gewicht und Wiederholungen
- Detailansicht mit großer Skizze (Facepulls, Lateral raise, Preachercurls animiert), Zielmuskel und Technik-Hinweisen
- Satz-Logging (kg + Wdh.), Werte vom letzten Mal als Platzhalter; beim Abhaken eines leeren Satzes werden sie übernommen
- Pausentimer startet automatisch nach dem Abhaken (Standard 90 s), mit Vibration und Signalton
- Verlauf je Einheit und je Übung (bestes Gewicht, letzter Wert)
- Hinweis „Gewicht erhöhen", wenn in allen Sätzen die obere Wdh.-Grenze erreicht wurde
- Backup als JSON exportieren und importieren
- Hell- und Dunkelmodus automatisch; bei „Bewegung reduzieren" werden statische Skizzen gezeigt

## Struktur

- `src/data/plan.json`, `src/data/cues.json` – Trainingsplan und Technik-Hinweise
- `src/assets/exercises/*.svg` – statische Skizzen; `animated/` – animierte Varianten (inline eingebettet)
- `src/storage.ts` – Daten (`trainingsplan.sessions`, `trainingsplan.settings`)
- `src/components/` – Ansichten

Hinweis: iOS Safari unterstützt keine Vibration; dort ertönt nur der Signalton (sofern das Handy nicht stumm ist).
