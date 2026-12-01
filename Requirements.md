# Anforderungsdokument: Wien Commute & Morning Dashboard

## 1. Projektziel & Zweck
Entwicklung einer leichtgewichtigen, performanten Fullstack-Webanwendung („Wien Commute Dashboard“), die Echtzeit-ÖPNV-Verbindungen der Wiener Linien („Von → Nach“-Routen) sowie lokale Wetterdaten für Wien in einem modernen Bento-Grid-Dashboard bündelt. Die Anwendung dient als persönliche tägliche Startseite sowie als öffentlich testbare Referenz im Entwickler-Portfolio.

---

## 2. Funktionale Anforderungen (Functional Requirements)

### FR-1: Echtzeit-Routenabfrage (Wiener Linien)
* **FR-1.1:** Nutzer können beliebige Start- und Zielorte in Wien eingeben (z. B. *Stephansplatz → Taborstraße*).
* **FR-1.2:** Das System fragt über einen Backend-Proxy die Wiener Linien OGD Routing-API (`XML_TRIP_REQUEST2`) ab.
* **FR-1.3:** Pro gespeicherter Route werden die nächsten 3 Abfahrtsmöglichkeiten inklusive Liniennummern, Umstiegen, Gesamtfahrzeit und Abfahrts-Countdown (in Minuten) angezeigt.
* **FR-1.4:** Aktuelle Störungsmeldungen (`trafficInfos`) werden als visuelles Warnbanner hervorgehoben.

### FR-2: Wetter-Integration (Wien)
* **FR-2.1:** Das Dashboard zeigt das aktuelle Wetter für Wien (Temperatur, Wetterzustand mit Icon, Windgeschwindigkeit) sowie die stündliche Regenwahrscheinlichkeit über die Open-Meteo API an.

### FR-3: Authentifizierung & Benutzerverwaltung
* **FR-3.1 (Permanenter Admin-Account):** Über Umgebungsvariablen (`ADMIN_USER`, `ADMIN_PASSWORD_HASH`) wird ein permanenter Account bereitgestellt, über den dauerhaft persönliche Routen gespeichert werden können.
* **FR-3.2 (Temporäre Gast-Accounts):** Besucher können ohne Registrierung mit einem Klick eine zeitlich begrenzte Gast-Sitzung (`is_temp = 1`) starten, um alle Funktionen live zu testen.
* **FR-3.3 (Routen-CRUD):** Eingeloggte Nutzer (permanent und temporär) können Routen erstellen, benennen, anzeigen und löschen.
* **FR-3.4 (Client-Notizen):** Jede Sitzung bietet eine Notiz-/To-Do-Kachel, deren Inhalte lokal im Browser (`localStorage`) persistiert werden.

### FR-4: Datenbank-Hygiene & Spamschutz
* **FR-4.1 (TTL / Auto-Cleanup):** Temporäre Gast-Accounts erhalten beim Erstellen ein Ablaufdatum (`expires_at = Erstellung + 24 Stunden`). Ein automatischer Hintergrund-Job (Cronjob) löscht abgelaufene Temp-Accounts samt zugehörigen Routen stündlich aus der Datenbank.
* **FR-4.2 (Kontingentierung):** Temporäre Accounts sind auf maximal **5 gespeicherte Routen** begrenzt.
* **FR-4.3 (Rate-Limiting & Bot-Schutz):** Das Erstellen temporärer Accounts ist auf maximal **3 Accounts pro IP-Adresse und Stunde** limitiert. Ein unsichtbares Honeypot-Feld blockiert automatisierte Formular-Bots.

---

## 3. Nicht-funktionale Anforderungen (Non-Functional Requirements)

### NFR-1: Performance & Caching
* **NFR-1.1:** Antworten der externen APIs (Wiener Linien & Open-Meteo) werden im Backend für **30 Sekunden** gecacht, um externe API-Limits zu schonen und Antwortzeiten unter 50 ms zu halten.
* **NFR-1.2:** Das React-Frontend wird als statisches Bundle gebaut und direkt vom Node-Backend ausgeliefert (Zero-CORS-Overhead, schnelle Ladezeiten, Google Lighthouse Score > 95).

### NFR-2: Architektur & Tech-Stack
* **Frontend:** React (TypeScript, Vite, Tailwind CSS) im responsiven Bento-Grid-Layout (Mobile-First, Dark Mode).
* **Backend:** Node.js (Express/Fastify) mit REST-API, JWT-Authentifizierung (HTTP-Only Cookies oder Bearer Token) und `node-cron`.
* **Datenbank:** SQLite (`better-sqlite3`) mit aktivierten Foreign-Key-Constraints (`ON DELETE CASCADE`) für minimalen Ressourcenverbrauch.

### NFR-3: Sicherheit & Datenschutz (DSGVO)
* **NFR-3.1:** Alle Passwörter werden ausschließlich gehasht (`bcrypt` / `argon2`) gespeichert.
* **NFR-3.2:** Es werden keine externen Tracking-Skripte, Drittanbieter-Fonts oder Werbe-Cookies eingebunden.
* **NFR-3.3:** Sensible Konfigurationswerte (JWT-Secret, Admin-Credentials) werden strikt über `.env`-Dateien bzw. Docker-Secrets injiziert.

---

## 4. Deployment & CI/CD-Anforderungen

* **DEP-1 (Containerisierung):** Die gesamte Anwendung (Frontend-Build + Node-Backend) wird über ein **Multi-Stage Dockerfile** in ein schlankes Alpine-Linux-Image verpackt.
* **DEP-2 (Persistenz):** Die SQLite-Datenbankdatei wird über ein Docker-Volume (`/app/data`) außerhalb des Containers persistiert.
* **DEP-3 (Automatisierte Pipeline):** Bei jedem Push auf den `main`-Branch baut eine **GitHub Actions Workflow-Pipeline** das Docker-Image, pusht es in die GitHub Container Registry (`ghcr.io`) und deployt den aktualisierten Container automatisch per SSH (`docker compose pull && docker compose up -d`) auf den Zielserver.

---

## 5. Datenbank-Schema (SQLite)

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  password_hash TEXT,
  is_temp INTEGER DEFAULT 0,
  expires_at INTEGER, -- Unix Timestamp (NULL für permanente Accounts)
  created_at INTEGER DEFAULT (unixepoch())
);

CREATE TABLE routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  label TEXT NOT NULL,        -- z. B. "Uni / Arbeit"
  origin TEXT NOT NULL,       -- z. B. "Wien Praterstern"
  destination TEXT NOT NULL,  -- z. B. "Wien Karlsplatz"
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

---

## 6. Abnahmekriterien (Definition of Done)
1. Ein unangemeldeter Besucher kann die Seite öffnen, einen 24h-Gast-Account starten, eine Route (*z. B. Praterstern → Karlsplatz*) anlegen und sieht nach einem Page-Reload weiterhin seine gespeicherte Route.
2. Nach Ablauf der 24 Stunden wird der Gast-Account automatisch und rückstandslos aus der SQLite-Datenbank entfernt.
3. Ein Push auf `main` aktualisiert die Live-Instanz auf dem Server ohne manuelles Eingreifen innerhalb von unter 3 Minuten.