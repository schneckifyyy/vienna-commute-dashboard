import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { initDatabase, cleanupExpiredTempUsers } from '../src/server/db.js';
import { createApp } from '../src/server/app.js';
import { AppConfig } from '../src/server/config.js';
import { TimedCache } from '../src/server/cache.js';
import {
  parseEfaTripResponse,
  parseTrafficInfosResponse,
} from '../src/server/services/wienerLinien.js';

function makeTestSetup() {
  const adminPassword = 'SuperSecretViennaPassword!2026';
  const adminPasswordHash = bcrypt.hashSync(adminPassword, 10);

  const cfg: AppConfig = {
    port: 0,
    nodeEnv: 'test',
    isProduction: false,
    dbPath: ':memory:',
    jwtSecret: 'test-jwt-secret-key-wien-commute-32chars',
    adminUser: 'wien_admin',
    adminPasswordHash,
    cacheTtlMs: 30_000,
    tempAccountTtlSeconds: 24 * 60 * 60,
    tempMaxRoutes: 5,
    tempRateLimitMax: 3,
    tempRateLimitWindowMs: 60 * 60 * 1000,
  };

  const db = initDatabase(cfg);
  const cache = new TimedCache(30_000);
  const app = createApp(db, cfg, cache);

  return { db, cfg, cache, app, adminPassword };
}

describe('Wien Commute Dashboard – Fullstack & Requirements Verification', () => {
  it('DoD #1 & FR-3.2/3.3: Gast-Account starten, Route speichern, nach Reload abrufen & löschen', async () => {
    const { app, db } = makeTestSetup();
    const agent = request.agent(app);

    // 1. Unangemeldeter Aufruf
    const meInitial = await agent.get('/api/auth/me').expect(200);
    assert.equal(meInitial.body.authenticated, false);

    // 2. 24h-Gast-Account mit 1 Klick starten
    const guestRes = await agent.post('/api/auth/guest').send({ website: '' }).expect(201);
    assert.equal(guestRes.body.authenticated, true);
    assert.equal(guestRes.body.user.isTemp, true);
    assert.equal(guestRes.body.maxRoutes, 5);

    // 3. Route Praterstern -> Karlsplatz speichern
    const createRes = await agent
      .post('/api/routes')
      .send({
        label: 'Uni / Arbeit',
        origin: 'Wien Praterstern',
        destination: 'Wien Karlsplatz',
        website: '',
      })
      .expect(201);

    assert.equal(createRes.body.route.label, 'Uni / Arbeit');

    // 4. Simulierter Page-Reload: Session & Route weiterhin persistent vorhanden
    const meReload = await agent.get('/api/auth/me').expect(200);
    assert.equal(meReload.body.authenticated, true);
    assert.equal(meReload.body.routeCount, 1);

    const routesRes = await agent.get('/api/routes').expect(200);
    assert.equal(routesRes.body.routes.length, 1);
    assert.equal(routesRes.body.routes[0].origin, 'Wien Praterstern');
    assert.equal(routesRes.body.routes[0].destination, 'Wien Karlsplatz');

    // 5. Route löschen
    await agent.delete(`/api/routes/${createRes.body.route.id}`).expect(200);
    const afterDelete = await agent.get('/api/routes').expect(200);
    assert.equal(afterDelete.body.routes.length, 0);

    db.close();
  });

  it('FR-4.2: Kontingentierung begrenzt temporäre Gast-Accounts strikt auf maximal 5 Routen', async () => {
    const { app, db } = makeTestSetup();
    const agent = request.agent(app);

    await agent.post('/api/auth/guest').send({}).expect(201);

    for (let i = 1; i <= 5; i++) {
      await agent
        .post('/api/routes')
        .send({
          label: `Route ${i}`,
          origin: `Station A${i}`,
          destination: `Station B${i}`,
        })
        .expect(201);
    }

    // 6. Route muss abgelehnt werden
    const sixth = await agent
      .post('/api/routes')
      .send({
        label: 'Route 6',
        origin: 'Stephansplatz',
        destination: 'Schwedenplatz',
      })
      .expect(403);

    assert.match(sixth.body.error, /maximal 5/);
    db.close();
  });

  it('FR-3.1 & NFR-3.1: Permanenter Admin-Account mit Bcrypt-Hash erlaubt mehr als 5 Routen', async () => {
    const { app, db, adminPassword } = makeTestSetup();
    const agent = request.agent(app);

    // Falsches Passwort wird abgewiesen
    await agent
      .post('/api/auth/login')
      .send({ username: 'wien_admin', password: 'wrong-password' })
      .expect(401);

    // Korrektes Passwort meldet Admin an
    const loginRes = await agent
      .post('/api/auth/login')
      .send({ username: 'wien_admin', password: adminPassword })
      .expect(200);

    assert.equal(loginRes.body.user.isTemp, false);
    assert.equal(loginRes.body.maxRoutes, null);

    // Admin kann problemlos > 5 Routen speichern
    for (let i = 1; i <= 6; i++) {
      await agent
        .post('/api/routes')
        .send({
          label: `Admin Route ${i}`,
          origin: `Start ${i}`,
          destination: `Ziel ${i}`,
        })
        .expect(201);
    }

    const list = await agent.get('/api/routes').expect(200);
    assert.equal(list.body.routes.length, 6);
    db.close();
  });

  it('FR-4.3: Honeypot blockiert Formular-Bots & IP-Rate-Limit blockiert ab dem 4. Gast-Account/Stunde', async () => {
    const { app, db } = makeTestSetup();

    // Bot füllt unsichtbares Honeypot-Feld aus -> 400
    const botRes = await request(app)
      .post('/api/auth/guest')
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ website: 'https://spam-bot.example.com' })
      .expect(400);
    assert.match(botRes.body.error, /Bot-Schutz/);

    // Gleiche IP erstellt 3 reguläre Gast-Accounts -> erlaubt (201)
    for (let i = 1; i <= 3; i++) {
      await request(app)
        .post('/api/auth/guest')
        .set('X-Forwarded-For', '203.0.113.42')
        .send({ website: '' })
        .expect(201);
    }

    // 4. Versuch innerhalb einer Stunde von derselben IP -> 429 Too Many Requests
    const fourth = await request(app)
      .post('/api/auth/guest')
      .set('X-Forwarded-For', '203.0.113.42')
      .send({ website: '' })
      .expect(429);

    assert.match(fourth.body.error, /Maximal 3/);
    db.close();
  });

  it('DoD #2 & FR-4.1: Abgelaufene 24h-Gast-Accounts werden samt Routen (ON DELETE CASCADE) rückstandslos gelöscht', () => {
    const { db } = makeTestSetup();
    const nowSec = Math.floor(Date.now() / 1000);

    // Abgelaufenen Gast anlegen (vor 25h erstellt, vor 1h abgelaufen)
    const expiredInfo = db
      .prepare(
        'INSERT INTO users (username, password_hash, is_temp, expires_at, created_at) VALUES (?, NULL, 1, ?, ?)'
      )
      .run('gast_expired', nowSec - 3600, nowSec - 90_000);
    const expiredId = Number(expiredInfo.lastInsertRowid);

    db.prepare('INSERT INTO routes (user_id, label, origin, destination) VALUES (?, ?, ?, ?)').run(
      expiredId,
      'Alte Gastroute',
      'Praterstern',
      'Karlsplatz'
    );

    // Aktiven Gast anlegen (noch 23h gültig)
    const activeInfo = db
      .prepare(
        'INSERT INTO users (username, password_hash, is_temp, expires_at, created_at) VALUES (?, NULL, 1, ?, ?)'
      )
      .run('gast_active', nowSec + 82_800, nowSec);
    const activeId = Number(activeInfo.lastInsertRowid);

    db.prepare('INSERT INTO routes (user_id, label, origin, destination) VALUES (?, ?, ?, ?)').run(
      activeId,
      'Aktive Gastroute',
      'Stephansplatz',
      'Taborstraße'
    );

    const deletedCount = cleanupExpiredTempUsers(db, nowSec);
    assert.equal(deletedCount, 1);

    // Abgelaufener Gast UND seine Routen sind dank ON DELETE CASCADE weg
    const remainingExpiredUser = db.prepare('SELECT * FROM users WHERE id = ?').get(expiredId);
    const remainingExpiredRoutes = db
      .prepare('SELECT * FROM routes WHERE user_id = ?')
      .all(expiredId);
    assert.equal(remainingExpiredUser, undefined);
    assert.equal(remainingExpiredRoutes.length, 0);

    // Aktiver Gast und Admin bleiben vollständig erhalten
    const remainingActiveRoutes = db
      .prepare('SELECT * FROM routes WHERE user_id = ?')
      .all(activeId);
    assert.equal(remainingActiveRoutes.length, 1);

    db.close();
  });

  it('NFR-1.1: 30s Backend-Cache dedupliziert Requests und antwortet in deutlich unter 50 ms', async () => {
    const cache = new TimedCache(30_000);
    let upstreamCalls = 0;

    const slowUpstream = async () => {
      upstreamCalls++;
      await new Promise((r) => setTimeout(r, 40));
      return { ok: true, seq: upstreamCalls };
    };

    // Parallele Aufrufe teilen sich denselben Upstream-Fetch
    const [first, concurrent] = await Promise.all([
      cache.getOrFetch('test-key', slowUpstream),
      cache.getOrFetch('test-key', slowUpstream),
    ]);
    assert.equal(upstreamCalls, 1);
    assert.equal(first.data.seq, 1);
    assert.equal(concurrent.data.seq, 1);

    // Nachfolgender Cache-Hit antwortet in < 50 ms (typischerweise < 2 ms)
    const start = performance.now();
    const hit = await cache.getOrFetch('test-key', slowUpstream);
    const elapsedMs = performance.now() - start;

    assert.equal(hit.cached, true);
    assert.equal(upstreamCalls, 1);
    assert.ok(elapsedMs < 50, `Cache-Antwortzeit sollte < 50ms sein, war ${elapsedMs}ms`);
  });

  it('FR-1.3 & FR-1.4: Wiener Linien EFA JSON-Parser & TrafficInfos-Parser liefern korrekte Daten', () => {
    const fakeNowMs = Date.parse('2026-12-01T08:00:00+01:00');
    const mockEfaResponse = {
      origin: { points: { point: { name: 'Wien Stephansplatz', stateless: '60201349' } } },
      destination: { points: { point: { name: 'Wien Taborstraße', stateless: '60201438' } } },
      trips: [
        {
          tripId: 't1',
          duration: '00:09',
          interchange: '1',
          legs: [
            {
              mode: { name: 'U-Bahn', product: 'metro', number: 'U1', destination: 'Leopoldau' },
              points: [
                { name: 'Stephansplatz', dateTime: '2026-12-01T08:04:00' },
                { name: 'Schwedenplatz', dateTime: '2026-12-01T08:06:00' },
              ],
            },
            {
              mode: { name: 'Straßenbahn', product: 'tram', number: '2', destination: 'Friedrich-Engels-Platz' },
              points: [
                { name: 'Schwedenplatz', dateTime: '2026-12-01T08:09:00' },
                { name: 'Taborstraße', dateTime: '2026-12-01T08:13:00' },
              ],
            },
          ],
        },
      ],
    };

    const parsed = parseEfaTripResponse(mockEfaResponse, fakeNowMs);
    assert.equal(parsed.originResolved, 'Wien Stephansplatz');
    assert.equal(parsed.destinationResolved, 'Wien Taborstraße');
    assert.equal(parsed.departures.length, 1);
    assert.equal(parsed.departures[0].countdownMinutes, 4);
    assert.equal(parsed.departures[0].durationMinutes, 9);
    assert.equal(parsed.departures[0].transfers, 1);
    assert.deepEqual(
      parsed.departures[0].lines.map((l) => l.number),
      ['U1', '2']
    );

    const mockTraffic = {
      data: {
        trafficInfos: [
          {
            refTrafficInfoCategoryId: 2,
            name: 'stoerung_1',
            title: 'U1: Unregelmäßige Intervalle',
            description: 'Nach einem Feuerwehreinsatz kommt es zu Verzögerungen.',
            relatedLines: ['U1'],
          },
          {
            refTrafficInfoCategoryId: 1,
            name: 'ftazS_99',
            title: 'Aufzug Karlsplatz außer Betrieb',
            description: 'Wartungsarbeiten',
            relatedLines: ['U4'],
          },
        ],
      },
    };

    const alerts = parseTrafficInfosResponse(mockTraffic);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].title, 'U1: Unregelmäßige Intervalle');
    assert.deepEqual(alerts[0].relatedLines, ['U1']);
  });
});
