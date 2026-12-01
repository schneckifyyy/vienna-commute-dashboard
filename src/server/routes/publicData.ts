import { Router, Request, Response } from 'express';
import { AppConfig } from '../config.js';
import { apiCache, TimedCache } from '../cache.js';
import { fetchViennaWeather } from '../services/weather.js';
import {
  fetchTrafficDisruptions,
  searchViennaStops,
} from '../services/wienerLinien.js';

export function createPublicDataRouter(
  cfg: AppConfig,
  cache: TimedCache = apiCache
): Router {
  const router = Router();

  // Healthcheck für Container & Monitoring
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // FR-2.1: Aktuelles Wetter & stündliche Regenwahrscheinlichkeit für Wien (30s gecacht)
  router.get('/weather', async (_req: Request, res: Response) => {
    try {
      const weather = await fetchViennaWeather(cache, cfg.cacheTtlMs);
      res.json(weather);
    } catch (err) {
      console.error('[Weather] Fehler beim Abrufen von Open-Meteo:', err);
      res.status(502).json({
        error: 'Wetterdaten für Wien sind vorübergehend nicht verfügbar.',
      });
    }
  });

  // FR-1.4: Aktuelle Wiener Linien Störungsmeldungen (trafficInfos, 30s gecacht)
  router.get('/transit/disruptions', async (_req: Request, res: Response) => {
    try {
      const data = await fetchTrafficDisruptions(cache, cfg.cacheTtlMs);
      res.json(data);
    } catch (err) {
      console.error('[Transit] Fehler beim Abrufen der trafficInfos:', err);
      res.json({
        alerts: [],
        cached: false,
        fetchedAt: new Date().toISOString(),
        warning: 'Störungsmeldungen derzeit nicht abrufbar.',
      });
    }
  });

  // FR-1.1: Haltestellen-Suche / Autocomplete für Wien (30s gecacht)
  router.get('/transit/stops', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const stops = await searchViennaStops(q, cache, cfg.cacheTtlMs);
    res.json({ stops });
  });

  return router;
}
