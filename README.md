# Solarvergleich Dortmund – Lead-Portal

Ein Lead-Portal für Photovoltaik, Speicher und Wallboxen in Dortmund und Umgebung.
Kunden füllen einen ausführlichen Fragebogen aus. Das Portal gleicht ihre Angaben mit den
**tatsächlichen Leistungen regionaler Installateure** ab und schlägt nur passende Betriebe vor.
Mit Einwilligung des Kunden werden die Leads an diese Betriebe verkauft.

## Funktionen

**Für Kunden (`/`)**
- Mehrstufiger Fragebogen mit Vorqualifizierung: nur Eigentümer, nur das Einzugsgebiet, Zeitplan, Finanzierung
- Dachanalyse: Wie viele kompakte, Standard- und Großformat-Module passen auf die angegebenen Dachflächen?
- Zwischenergebnisse: kWp, Ertrag, Autarkie, Ersparnis, Speichergröße, Wallbox-Empfehlung passend zum Fahrzeug
- Foto-Upload (Dach, Zählerschrank) als starkes Qualitätssignal
- Anbieter werden erst nach Eingabe der Kontaktdaten angezeigt; der Kunde wählt bis zu 3 Betriebe für die Weitergabe

**Für dich (`/admin`)**
- Leads mit Qualitätsbewertung A/B/C, Fotos, Zusammenfassung zum Weiterleiten, Notizen, Status
- Verkauf nur an Betriebe, für die eine Einwilligung vorliegt. Preisvorschlag = Lead-Preis × Qualitätsfaktor
- Pflege der Anbieter: Einzugsgebiet (PLZ-Präfixe), Modulformate, Speicher (LFP/NMC, Notstrom/Ersatzstrom),
  Wallbox (11/22 kW, Phasenumschaltung, bidirektional, Eichrecht), Finanzierung, Lead-Preis, Monatskontingent
- Umsatzübersicht

## Matching-Logik (`src/lib/matching.ts`)

Ein Betrieb wird nur vorgeschlagen, wenn er **alle Pflichtkriterien** erfüllt. Pflichtkriterien sind:
das Einzugsgebiet, die gewünschten Leistungen, die Dachart und Eindeckung, ein Modulsortiment mit mindestens
85 % der möglichen kWp, Ersatz- oder Notstrom, bidirektionales Laden, Eichrecht bei Dienstwagen und das Mietmodell.
Wunschkriterien bestimmen die Reihenfolge, zum Beispiel optimales Modulformat, Full-Black, Glas-Glas, LFP,
erweiterbarer Speicher, PV-Überschussladen und 1/3-Phasen-Umschaltung.

## Starten

Voraussetzung: **Node.js ≥ 22.5**. Die Datenbank ist das in Node eingebaute SQLite, es gibt also keinen externen Dienst.

```bash
npm install
cp .env.example .env.local   # ADMIN_PASSWORD und SESSION_SECRET setzen
npm run dev                  # http://localhost:3000, Admin unter /admin
npm test                     # Unit-Tests für Berechnung, Matching, Bewertung
```

**Windows-Kurzweg:** Doppelklick auf `start-windows.bat`. Das Skript installiert alles, legt `.env.local` an (Admin-Passwort `solar-test`) und zeigt die Adresse, die du im selben WLAN auf dem Handy öffnest.

Im Admin-Bereich unter **Anbieter → „Demo-Anbieter laden“** lassen sich 4 fiktive Betriebe zum Testen anlegen.

## Betrieb

- Produktiv: `npm run build && npm start` auf einem kleinen VPS (z. B. in Deutschland gehostet), dazu ein Reverse Proxy mit HTTPS.
- Datenbank und Fotos liegen in `DATA_DIR` (Standard `./data`). Dieses Verzeichnis regelmäßig sichern.
- Serverless-Hosting (z. B. Vercel) eignet sich **nicht**, weil Datenbank und Uploads auf der Festplatte liegen.
- Optional: E-Mail-Benachrichtigung bei neuen Leads über SMTP (siehe `.env.example`).

## Vor dem Livegang

- [ ] Impressum und Datenschutzerklärung ausfüllen (`src/app/impressum`, `src/app/datenschutz`), am besten rechtlich prüfen lassen
- [ ] Einwilligungstexte prüfen (`src/lib/legal.ts`). Bei Änderungen `CONSENT_VERSION` hochzählen
- [ ] Demo-Anbieter löschen und echte Betriebe recherchieren und anlegen
- [ ] Verträge mit den Installateuren: Lead-Preis, Reklamationsregeln, Auftragsverarbeitung bzw. Datenweitergabe
- [ ] Richtwerte prüfen (`src/lib/catalog.ts`: Modulmaße, Fahrzeugdaten, Einspeisevergütung; `src/lib/calc.ts`: Kostenspannen)
- [ ] Sicheres `ADMIN_PASSWORD` und zufälliges `SESSION_SECRET` setzen

## Nächste Ausbaustufen

- Meta Lead Ads bzw. Conversions API anbinden (Tracking nur mit Cookie-Einwilligung)
- Dachflächen auf dem Satellitenbild einzeichnen (z. B. Google Solar API)
- Double-Opt-in-E-Mail an den Kunden und automatischer Lead-Versand per E-Mail an die Betriebe
- Login für Installateure, damit sie ihr Leistungsprofil selbst pflegen
