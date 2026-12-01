import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isProduction: boolean;
  cookieSecure?: boolean;
  dbPath: string;
  jwtSecret: string;
  adminUser: string;
  adminPasswordHash: string;
  cacheTtlMs: number;
  tempAccountTtlSeconds: number;
  tempMaxRoutes: number;
  tempRateLimitMax: number;
  tempRateLimitWindowMs: number;
}

function stripWrappingQuotes(value: string): string {
  return value.trim().replace(/^['"]+|['"]+$/g, '');
}

export function loadConfig(): AppConfig {
  const nodeEnv = (process.env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';
  const jwtSecret = stripWrappingQuotes(
    process.env.JWT_SECRET ||
      (isProduction ? '' : 'dev-only-wien-commute-jwt-secret-do-not-use-in-prod')
  );

  if (isProduction && (!jwtSecret || jwtSecret === 'change-me-to-a-strong-random-secret-min-32-chars')) {
    console.warn(
      '[WARN] JWT_SECRET ist nicht gesetzt oder nutzt den Platzhalterwert. Bitte in Produktion ein starkes Secret konfigurieren!'
    );
  }

  const rawCookieSecure = process.env.COOKIE_SECURE?.trim().toLowerCase();
  const cookieSecure =
    rawCookieSecure === 'true' || rawCookieSecure === '1'
      ? true
      : rawCookieSecure === 'false' || rawCookieSecure === '0'
        ? false
        : undefined;

  const rawDbPath = stripWrappingQuotes(process.env.DB_PATH || './data/commute.db');
  const dbPath = rawDbPath === ':memory:' ? ':memory:' : path.resolve(process.cwd(), rawDbPath);

  return {
    port: Number(process.env.PORT) || 3000,
    nodeEnv,
    isProduction,
    cookieSecure,
    dbPath,
    jwtSecret: jwtSecret || 'fallback-ephemeral-secret-' + Date.now(),
    adminUser: stripWrappingQuotes(process.env.ADMIN_USER || ''),
    adminPasswordHash: stripWrappingQuotes(process.env.ADMIN_PASSWORD_HASH || ''),
    cacheTtlMs: Number(process.env.CACHE_TTL_MS) || 30_000, // NFR-1.1: 30 Sekunden
    tempAccountTtlSeconds: 24 * 60 * 60, // FR-4.1: 24 Stunden
    tempMaxRoutes: 5, // FR-4.2: Max. 5 Routen für Gast-Accounts
    tempRateLimitMax: 3, // FR-4.3: Max. 3 Temp-Accounts pro IP/Stunde
    tempRateLimitWindowMs: 60 * 60 * 1000,
  };
}

export const config = loadConfig();
