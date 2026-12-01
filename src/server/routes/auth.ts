import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppConfig } from '../config.js';
import { DbInstance, UserRow } from '../db.js';
import {
  AUTH_COOKIE_NAME,
  AuthUser,
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';
import {
  createGuestRateLimiter,
  createLoginRateLimiter,
  honeypotGuard,
} from '../middleware/rateLimit.js';

export function createAuthRouter(db: DbInstance, cfg: AppConfig): Router {
  const router = Router();
  const guestLimiter = createGuestRateLimiter(cfg);
  const loginLimiter = createLoginRateLimiter();

  // Aktuellen Sitzungsstatus abfragen (gibt 200 zurück, damit keine 401-Konsolenfehler entstehen)
  router.get('/me', (req: Request, res: Response) => {
    const adminConfigured = Boolean(cfg.adminUser && cfg.adminPasswordHash);
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    const authHeader = req.headers.authorization;
    const token =
      typeof cookieToken === 'string' && cookieToken
        ? cookieToken
        : authHeader?.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : null;

    if (!token) {
      res.json({ authenticated: false, user: null, adminConfigured });
      return;
    }

    try {
      const decoded = jwt.verify(token, cfg.jwtSecret) as unknown as { sub: number };
      const row = db
        .prepare('SELECT id, username, is_temp, expires_at, created_at FROM users WHERE id = ?')
        .get(Number(decoded.sub)) as Omit<UserRow, 'password_hash'> | undefined;

      const nowSec = Math.floor(Date.now() / 1000);
      if (!row || (row.is_temp === 1 && row.expires_at !== null && row.expires_at <= nowSec)) {
        if (row) {
          db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
        }
        clearAuthCookie(req, res, cfg);
        res.json({ authenticated: false, user: null, adminConfigured });
        return;
      }

      const routeCountRow = db
        .prepare('SELECT COUNT(*) as cnt FROM routes WHERE user_id = ?')
        .get(row.id) as { cnt: number };

      const user: AuthUser = {
        id: row.id,
        username: row.username,
        isTemp: row.is_temp === 1,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      };

      res.json({
        authenticated: true,
        user,
        routeCount: routeCountRow.cnt,
        maxRoutes: user.isTemp ? cfg.tempMaxRoutes : null,
        adminConfigured,
      });
    } catch {
      clearAuthCookie(req, res, cfg);
      res.json({ authenticated: false, user: null, adminConfigured });
    }
  });

  // FR-3.1: Permanenter Admin-Login
  router.post('/login', honeypotGuard, loginLimiter, async (req: Request, res: Response) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!username || !password) {
        res.status(400).json({ error: 'Bitte Benutzername und Passwort eingeben.' });
        return;
      }

      const row = db
        .prepare(
          'SELECT id, username, password_hash, is_temp, expires_at, created_at FROM users WHERE username = ? AND is_temp = 0'
        )
        .get(username) as UserRow | undefined;

      if (!row || !row.password_hash) {
        res.status(401).json({ error: 'Ungültige Zugangsdaten.' });
        return;
      }

      const valid = await bcrypt.compare(password, row.password_hash);
      if (!valid) {
        res.status(401).json({ error: 'Ungültige Zugangsdaten.' });
        return;
      }

      const user: AuthUser = {
        id: row.id,
        username: row.username,
        isTemp: false,
        expiresAt: null,
        createdAt: row.created_at,
      };

      const token = signAuthToken(user, cfg);
      setAuthCookie(req, res, token, user, cfg);

      res.json({
        authenticated: true,
        user,
        maxRoutes: null,
      });
    } catch (err) {
      console.error('[Auth] Login-Fehler:', err);
      res.status(500).json({ error: 'Interner Serverfehler bei der Anmeldung.' });
    }
  });

  // FR-3.2, FR-4.1, FR-4.3: 1-Klick Temporärer 24h Gast-Account mit Honeypot & IP-Rate-Limit
  router.post('/guest', honeypotGuard, guestLimiter, (req: Request, res: Response) => {
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const expiresAt = nowSec + cfg.tempAccountTtlSeconds; // Erstellung + 24h
      const guestUsername = `gast_${crypto.randomBytes(4).toString('hex')}`;

      const info = db
        .prepare(
          'INSERT INTO users (username, password_hash, is_temp, expires_at, created_at) VALUES (?, NULL, 1, ?, ?)'
        )
        .run(guestUsername, expiresAt, nowSec);

      const userId = Number(info.lastInsertRowid);
      const user: AuthUser = {
        id: userId,
        username: guestUsername,
        isTemp: true,
        expiresAt,
        createdAt: nowSec,
      };

      const token = signAuthToken(user, cfg);
      setAuthCookie(req, res, token, user, cfg);

      res.status(201).json({
        authenticated: true,
        user,
        routeCount: 0,
        maxRoutes: cfg.tempMaxRoutes,
      });
    } catch (err) {
      console.error('[Auth] Gast-Erstellung fehlgeschlagen:', err);
      res.status(500).json({ error: 'Gast-Sitzung konnte nicht gestartet werden.' });
    }
  });

  // Logout
  router.post('/logout', (req: Request, res: Response) => {
    clearAuthCookie(req, res, cfg);
    res.json({ ok: true });
  });

  return router;
}
