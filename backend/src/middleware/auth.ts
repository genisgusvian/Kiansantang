import { Request, Response, NextFunction } from 'express';
import { query } from '../config/database';
import { AuthUser, RoleCode } from '../types';

export const SESSION_COOKIE_NAME = 'kiansantang_sid';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    return token.length > 0 ? token : null;
  }
  return null;
}

export async function attachSession(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieSid = req.cookies?.[SESSION_COOKIE_NAME];
    const bearerSid = extractBearerToken(req.headers.authorization);
    const exportQuerySid =
      req.method === 'GET' &&
      (req.path.includes('/export') || req.path.includes('/backup')) &&
      typeof req.query?.token === 'string'
        ? req.query.token
        : null;
    const sid = (typeof cookieSid === 'string' && cookieSid) ? cookieSid : (bearerSid || exportQuerySid);
    if (!sid || typeof sid !== 'string') {
      return next();
    }

    const result = await query<{
      session_id: string;
      user_id: string | null;
      role_code: RoleCode;
      csrf_token: string;
      expires_at: string;
      username: string | null;
      full_name: string | null;
      email: string | null;
      allowed_turbine_ids: string[] | null;
      is_active: boolean | null;
    }>(
      `SELECT s.session_id, s.user_id, s.role_code, s.csrf_token, s.expires_at,
              u.username, u.full_name, u.email, u.allowed_turbine_ids, u.is_active
       FROM user_sessions s
       LEFT JOIN users u ON u.id = s.user_id
       WHERE s.session_id = $1 AND s.expires_at > NOW()`,
      [sid]
    );

    if (result.rows.length === 0) {
      return next();
    }

    const row = result.rows[0];
    if (row.role_code !== 'guest' && row.is_active === false) {
      return next();
    }

    req.user = {
      id: row.user_id,
      username: row.username || 'guest',
      fullName: row.full_name || 'Guest Viewer',
      email: row.email || null,
      role: row.role_code,
      allowedTurbineIds: row.allowed_turbine_ids || null,
      csrfToken: row.csrf_token,
      sessionId: row.session_id,
    };
  } catch (err) {
    console.error('[Auth] Failed to resolve session:', err);
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Autentikasi diperlukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  next();
}

export function requireRoles(...roles: RoleCode[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Akses ditolak. Peran Anda tidak memiliki izin untuk mengakses sumber daya ini.',
      });
      return;
    }
    next();
  };
}

export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  if (!req.user) {
    return next();
  }
  const token = req.headers['x-csrf-token'];
  if (!token || token !== req.user.csrfToken) {
    res.status(403).json({ error: 'Token CSRF tidak valid atau kadaluarsa.' });
    return;
  }
  next();
}
