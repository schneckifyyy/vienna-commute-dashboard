# Wien Commute & Morning Dashboard

Leichtgewichtiges, performantes Fullstack-Dashboard im **Dark-Mode-Bento-Grid**, das Echtzeit-ÖPNV-Verbindungen der **Wiener Linien** (`XML_TRIP_REQUEST2` & `trafficInfoList`) sowie lokales Wiener Wetter (**Open-Meteo**) bündelt.

Entwickelt als tägliche persönliche Startseite (über einen permanenten Admin-Account) sowie als öffentlich testbare Portfolio-Referenz (über **1-Klick 24h-Gast-Accounts** mit Kontingentierung, Bot-Schutz und automatischem Datenbank-Cleanup).

---

## Architektur & Features

- **Echtzeit-ÖPNV (Wiener Linien OGD):**
  - Beliebige „Von → Nach“-Routen in Wien mit Live-Haltestellen-Autocomplete (`XML_STOPFINDER_REQUEST`).
  - Anzeige der nächsten **3 Abfahrtsmöglichkeiten** inkl. originalgetreuer Linien-Badges, Umstiege, Gesamtfahrzeit, Verspätungsindikator und Minuten-Countdown (`XML_TRIP_REQUEST2`).
  - Visuelles Störungs-Warnbanner (`trafficInfos`) mit Priorisierung der auf eigenen Routen genutzten Linien.
- **Wetter-Integration (Wien):**
  - Aktuelle Temperatur, gefühlte Temperatur, Wetterzustand mit Icon, Windgeschwindigkeit (km/h) sowie stündliche Regenwahrscheinlichkeit für die nächsten 8 Stunden über Open-Meteo.
- **Authentifizierung & Datenbank-Hygiene:**
  - **Permanenter Admin-Account** über Umgebungsvariablen (`ADMIN_USER`, `ADMIN_PASSWORD_HASH` mit `bcrypt`).
  - **1-Klick 24h-Gast-Modus** (`is_temp = 1`, `expires_at = +24h`), begrenzt auf max. **5 Routen** pro Gast.
  - **Spamschutz:** Max. **3 Gast-Accounts pro IP/Stunde** + unsichtbare **Honeypot-Felder** gegen Formular-Bots.
  - **Auto-Cleanup:** Stündlicher `node-cron`-Hintergrundjob löscht abgelaufene Gast-Accounts samt Routen (`ON DELETE CASCADE`).
- **Performance & DSGVO:**
  - **30-Sekunden-Backend-Cache** mit In-Flight-Deduplizierung für Antwortzeiten deutlich unter 50 ms.
  - Statisches React-Bundle direkt über Node/Express ausgeliefert (Zero-CORS, keine Drittanbieter-Fonts, kein Tracking).

---

## Lokale Entwicklung

### 1. Abhängigkeiten installieren
```bash
npm install
```

### 2. Umgebungsvariablen konfigurieren
Kopiere `.env.example` nach `.env` und generiere einen Bcrypt-Hash für deinen Admin-Zugang:
```bash
cp .env.example .env
npm run hash-password -- "MeinSicheresPasswort"
```
Trage den ausgegebenen Hash als `ADMIN_PASSWORD_HASH` sowie ein zufälliges `JWT_SECRET` in `.env` ein.
*(Hinweis: In `docker-compose.yml` sollten `$`-Zeichen im Bcrypt-Hash in `.env` in einfachen Anführungszeichen stehen oder als `$$` maskiert werden).*

### 3. Entwicklungsserver starten
```bash
npm run dev
```
- Frontend (Vite HMR): `http://localhost:5173`
- Backend API: `http://localhost:3000`

### 4. Tests & Production-Build ausführen
```bash
npm test
npm run build
npm start
```

---

## Deployment mit Docker & GitHub Actions

### Lokaler / Server-Start per Docker Compose
```bash
docker compose up -d --build
```
Die SQLite-Datenbank wird im Docker-Volume `wien_commute_data` unter `/app/data/commute.db` dauerhaft außerhalb des Containers gespeichert.

### Automatisches CI/CD (GitHub Actions)
Die Pipeline in `.github/workflows/deploy.yml` führt bei jedem Push auf `main` automatisiert Tests durch, baut das Multi-Stage-Alpine-Image, pusht es nach `ghcr.io` und aktualisiert den Zielserver per SSH (`docker compose pull && docker compose up -d`).

Erforderliche GitHub Repository Secrets:
- `SSH_HOST` – IP oder Domain des Zielservers
- `SSH_USER` – SSH-Benutzername
- `SSH_PRIVATE_KEY` – Privater SSH-Schlüssel für das Deployment
- `SSH_PORT` *(optional, Standard: 22)*
- `DEPLOY_PATH` *(optional, Standard: `/opt/wien-commute`)*
