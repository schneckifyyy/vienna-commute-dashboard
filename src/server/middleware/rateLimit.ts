import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { AppConfig } from '../config.js';

/**
 * FR-4.3: Unsichtbares Honeypot-Feld blockiert automatisierte Formular-Bots.
 * Wenn eines der typischen Honeypot-Felder ausgefüllt ist, wird die Anfrage sofort abgewiesen.
 */
export function honeypotGuard(req: Request, res: Response, next: NextFunction): void {
  const body = req.body ?? {};
  const trapFields = ['website', 'company_url', 'fax_number', 'hp_field'];

  for (const field of trapFields) {
    const val = body[field];
    if (typeof val === 'string' && val.trim().length > 0) {
      res.status(400).json({ error: 'Ungültige Anfrage (Bot-Schutz ausgelöst).' });
      return;
    }
  }

  next();
}

/**
 * FR-4.3: Maximal 3 temporäre Gast-Accounts pro IP-Adresse und Stunde.
 */
export function createGuestRateLimiter(cfg: AppConfig) {
  return rateLimit({
    windowMs: cfg.tempRateLimitWindowMs,
    limit: cfg.tempRateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: `Zu viele Gast-Accounts von dieser IP-Adresse erstellt. Maximal ${cfg.tempRateLimitMax} Gast-Sitzungen pro Stunde erlaubt.`,
    },
  });
}

/**
 * Schutz vor Brute-Force-Versuchen beim Admin-Login.
 */
export function createLoginRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Zu viele Anmeldeversuche. Bitte versuche es in 15 Minuten erneut.',
    },
  });
}
