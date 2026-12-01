import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AppConfig, config as defaultConfig } from './config.js';
import { DbInstance, getDb } from './db.js';
import { apiCache, TimedCache } from './cache.js';
import { createAuthRouter } from './routes/auth.js';
import { createRoutesRouter } from './routes/routes.js';
import { createPublicDataRouter } from './routes/publicData.js';

export function createApp(
  db: DbInstance = getDb(),
  cfg: AppConfig = defaultConfig,
  cache: TimedCache = apiCache
): Express {
  const app = express();

  // Hinter Reverse-Proxies (Nginx / Traefik / Caddy / Docker) echte Client-IP für Rate-Limiting auswerten
  app.set('trust proxy', 1);

  // NFR-3: Strikte Security-Header ohne externe Skripte oder Drittanbieter-Fonts (DSGVO-konform)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
      strictTransportSecurity: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(compression());
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  // REST-API Endpunkte
  app.use('/api/auth', createAuthRouter(db, cfg));
  app.use('/api/routes', createRoutesRouter(db, cfg, cache));
  app.use('/api', createPublicDataRouter(cfg, cache));

  // Unbekannte API-Routen sauber mit JSON 404 beantworten
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API-Endpunkt nicht gefunden.' });
  });

  // NFR-1.2: Statisches React-Frontend direkt vom Node-Backend ausliefern (Zero-CORS-Overhead)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDistCandidates = [
    path.resolve(process.cwd(), 'dist/client'),
    path.resolve(__dirname, '../client'),
  ];
  const clientDist = clientDistCandidates.find((dir) =>
    fs.existsSync(path.join(dir, 'index.html'))
  );

  if (clientDist) {
    app.use(
      express.static(clientDist, {
        maxAge: '1y',
        immutable: true,
        index: false,
      })
    );

    app.get('*', (req: Request, res: Response) => {
      if (path.extname(req.path)) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
