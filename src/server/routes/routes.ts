import { Router, Request, Response } from 'express';
import { AppConfig } from '../config.js';
import { DbInstance, RouteRow } from '../db.js';
import { createRequireAuth } from '../middleware/auth.js';
import { honeypotGuard } from '../middleware/rateLimit.js';
import { apiCache, TimedCache } from '../cache.js';
import { fetchRouteDepartures } from '../services/wienerLinien.js';

export function createRoutesRouter(
  db: DbInstance,
  cfg: AppConfig,
  cache: TimedCache = apiCache
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(db, cfg);

  router.use(requireAuth);

  // FR-3.3: Alle gespeicherten Routen des eingeloggten Nutzers abrufen
  router.get('/', (req: Request, res: Response) => {
    const userId = req.user!.id;
    const routes = db
      .prepare(
        'SELECT id, user_id, label, origin, destination FROM routes WHERE user_id = ? ORDER BY id ASC'
      )
      .all(userId) as RouteRow[];

    res.json({
      routes,
      maxRoutes: req.user!.isTemp ? cfg.tempMaxRoutes : null,
    });
  });

  // Echtzeit-Abfahrten für alle gespeicherten Routen gebündelt abrufen (parallel & 30s gecacht)
  router.get('/departures', async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const routes = db
      .prepare(
        'SELECT id, user_id, label, origin, destination FROM routes WHERE user_id = ? ORDER BY id ASC'
      )
      .all(userId) as RouteRow[];

    const results = await Promise.all(
      routes.map(async (route) => {
        try {
          const data = await fetchRouteDepartures(
            route.origin,
            route.destination,
            cache,
            cfg.cacheTtlMs
          );
          return {
            routeId: route.id,
            ...data,
            error: null,
          };
        } catch (err) {
          console.error(`[Transit] Fehler für Route ${route.id} (${route.origin} -> ${route.destination}):`, err);
          return {
            routeId: route.id,
            originResolved: route.origin,
            destinationResolved: route.destination,
            fetchedAt: new Date().toISOString(),
            cached: false,
            departures: [],
            routeAlerts: [],
            error: 'Echtzeitdaten der Wiener Linien momentan nicht erreichbar.',
          };
        }
      })
    );

    res.json({ results });
  });

  // Echtzeit-Abfahrten für eine einzelne Route abrufen
  router.get('/:id/departures', async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const routeId = Number(req.params.id);
    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Ungültige Routen-ID.' });
      return;
    }

    const route = db
      .prepare('SELECT id, user_id, label, origin, destination FROM routes WHERE id = ? AND user_id = ?')
      .get(routeId, userId) as RouteRow | undefined;

    if (!route) {
      res.status(404).json({ error: 'Route nicht gefunden.' });
      return;
    }

    try {
      const data = await fetchRouteDepartures(
        route.origin,
        route.destination,
        cache,
        cfg.cacheTtlMs
      );
      res.json({ routeId: route.id, ...data, error: null });
    } catch (err) {
      console.error(`[Transit] Fehler für Route ${route.id}:`, err);
      res.status(502).json({
        error: 'Wiener Linien Routing-API derzeit nicht erreichbar.',
        routeId: route.id,
        departures: [],
      });
    }
  });

  // FR-3.3 & FR-4.2: Neue Route anlegen (mit Max-5-Kontingent für temporäre Gast-Accounts)
  router.post('/', honeypotGuard, (req: Request, res: Response) => {
    const user = req.user!;
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const origin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const destination = typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';

    if (!label || !origin || !destination) {
      res.status(400).json({ error: 'Bitte Bezeichnung, Startort und Zielort ausfüllen.' });
      return;
    }

    if (label.length > 60 || origin.length > 120 || destination.length > 120) {
      res.status(400).json({ error: 'Eingabe überschreitet die maximale Zeichenlänge.' });
      return;
    }

    if (origin.toLowerCase() === destination.toLowerCase()) {
      res.status(400).json({ error: 'Start- und Zielort dürfen nicht identisch sein.' });
      return;
    }

    // FR-4.2: Kontingentierung für temporäre Accounts (max. 5 Routen)
    if (user.isTemp) {
      const countRow = db
        .prepare('SELECT COUNT(*) as cnt FROM routes WHERE user_id = ?')
        .get(user.id) as { cnt: number };

      if (countRow.cnt >= cfg.tempMaxRoutes) {
        res.status(403).json({
          error: `Temporäre Gast-Accounts sind auf maximal ${cfg.tempMaxRoutes} gespeicherte Routen begrenzt.`,
        });
        return;
      }
    }

    const info = db
      .prepare('INSERT INTO routes (user_id, label, origin, destination) VALUES (?, ?, ?, ?)')
      .run(user.id, label, origin, destination);

    const created: RouteRow = {
      id: Number(info.lastInsertRowid),
      user_id: user.id,
      label,
      origin,
      destination,
    };

    res.status(201).json({ route: created });
  });

  // Route umbenennen / bearbeiten
  router.put('/:id', honeypotGuard, (req: Request, res: Response) => {
    const userId = req.user!.id;
    const routeId = Number(req.params.id);
    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Ungültige Routen-ID.' });
      return;
    }

    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const origin = typeof req.body?.origin === 'string' ? req.body.origin.trim() : '';
    const destination = typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';

    if (!label || !origin || !destination) {
      res.status(400).json({ error: 'Bitte Bezeichnung, Startort und Zielort ausfüllen.' });
      return;
    }

    const result = db
      .prepare(
        'UPDATE routes SET label = ?, origin = ?, destination = ? WHERE id = ? AND user_id = ?'
      )
      .run(label.slice(0, 60), origin.slice(0, 120), destination.slice(0, 120), routeId, userId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Route nicht gefunden.' });
      return;
    }

    res.json({
      route: { id: routeId, user_id: userId, label, origin, destination },
    });
  });

  // FR-3.3: Route löschen
  router.delete('/:id', (req: Request, res: Response) => {
    const userId = req.user!.id;
    const routeId = Number(req.params.id);
    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Ungültige Routen-ID.' });
      return;
    }

    const result = db
      .prepare('DELETE FROM routes WHERE id = ? AND user_id = ?')
      .run(routeId, userId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Route nicht gefunden.' });
      return;
    }

    res.json({ ok: true, deletedId: routeId });
  });

  return router;
}
