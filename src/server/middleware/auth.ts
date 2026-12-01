import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppConfig } from '../config.js';
import { DbInstance, UserRow } from '../db.js';

export const AUTH_COOKIE_NAME = 'wien_commute_token';

export interface AuthUser {
  id: number;
  username: string;
  isTemp: boolean;
  expiresAt: number | null;
  createdAt: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: number;
  username: string;
  isTemp: boolean;
}

export function signAuthToken(user: AuthUser, cfg: AppConfig): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const expiresInSec =
    user.isTemp && user.expiresAt
      ? Math.max(60, user.expiresAt - nowSec)
      : 30 * 24 * 60 * 60; // 30 Tage für permanenten Admin

  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      isTemp: user.isTemp,
    } satisfies JwtPayload,
    cfg.jwtSecret,
    { expiresIn: expiresInSec }
  );
}

function isSecureRequest(req: Request, cfg: AppConfig): boolean {
  if (cfg.cookieSecure !== undefined) {
    return cfg.cookieSecure;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto;
  return Boolean(req.secure || proto?.split(',')[0]?.trim() === 'https');
}

export function setAuthCookie(
  req: Request,
  res: Response,
  token: string,
  user: AuthUser,
  cfg: AppConfig
): void {
  const nowMs = Date.now();
  const maxAge =
    user.isTemp && user.expiresAt
      ? Math.max(1000, user.expiresAt * 1000 - nowMs)
      : 30 * 24 * 60 * 60 * 1000;

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureRequest(req, cfg),
    sameSite: 'lax',
    maxAge,
    path: '/',
  });
}

export function clearAuthCookie(req: Request, res: Response, cfg: AppConfig): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureRequest(req, cfg),
    sameSite: 'lax',
    path: '/',
  });
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function createRequireAuth(db: DbInstance, cfg: AppConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Nicht angemeldet.' });
      return;
    }

    try {
      const decoded = jwt.verify(token, cfg.jwtSecret) as unknown as JwtPayload;
      const userId = Number(decoded.sub);

      const row = db
        .prepare('SELECT id, username, password_hash, is_temp, expires_at, created_at FROM users WHERE id = ?')
        .get(userId) as UserRow | undefined;

      if (!row) {
        clearAuthCookie(req, res, cfg);
        res.status(401).json({ error: 'Sitzung ungültig oder abgelaufen.' });
        return;
      }

      const nowSec = Math.floor(Date.now() / 1000);
      if (row.is_temp === 1 && row.expires_at !== null && row.expires_at <= nowSec) {
        db.prepare('DELETE FROM users WHERE id = ?').run(row.id);
        clearAuthCookie(req, res, cfg);
        res.status(401).json({ error: 'Deine 24h-Gastsitzung ist abgelaufen.' });
        return;
      }

      req.user = {
        id: row.id,
        username: row.username,
        isTemp: row.is_temp === 1,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
      };
      next();
    } catch {
      clearAuthCookie(req, res, cfg);
      res.status(401).json({ error: 'Ungültiges oder abgelaufenes Token.' });
    }
  };
}
