import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, checkDatabaseHealth } from '../config/database';
import { env } from '../config/env';
import { SESSION_COOKIE_NAME, requireAuth } from '../middleware/auth';
import { loginRateLimiter } from '../middleware/rateLimit';
import { logAudit } from '../middleware/audit';
import { mqttService } from '../services/mqttService';
import { demoSimulator } from '../services/demoSimulator';
import { RoleCode } from '../types';

const router = Router();

const loginSchema = z.object({
  username: z.string().min(2).max(64),
  password: z.string().min(4).max(128),
  rememberMe: z.boolean().optional().default(false),
});

function setSessionCookie(res: Response, sid: string, maxAgeMs: number) {
  res.cookie(SESSION_COOKIE_NAME, sid, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    maxAge: maxAgeMs,
    path: '/',
  });
}

router.get('/status', async (_req: Request, res: Response) => {
  const db = await checkDatabaseHealth();
  const idRes = await query<{ value: Record<string, unknown> }>(
    `SELECT value FROM system_settings WHERE key = 'platform_identity'`
  ).catch(() => ({ rows: [] as { value: Record<string, unknown> }[] }));

  res.json({
    server: 'online',
    timestamp: new Date().toISOString(),
    database: db,
    mqtt: { connected: mqttService.getStatus().connected, enabled: mqttService.getStatus().enabled },
    demo_mode: demoSimulator.isEnabled(),
    identity: idRes.rows[0]?.value || null,
  });
});

router.post('/login', loginRateLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Format username atau password tidak valid.' });
    return;
  }

  const { username, password, rememberMe } = parsed.data;
  const userRes = await query<{
    id: string;
    username: string;
    email: string | null;
    full_name: string;
    password_hash: string;
    is_active: boolean;
    allowed_turbine_ids: string[] | null;
    role_code: RoleCode;
  }>(
    `SELECT u.id, u.username, u.email, u.full_name, u.password_hash, u.is_active,
            u.allowed_turbine_ids, r.code AS role_code
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE LOWER(u.username) = LOWER($1)`,
    [username.trim()]
  );

  if (userRes.rows.length === 0) {
    await logAudit(req, 'login_failed', 'auth', username, { reason: 'user_not_found' });
    res.status(401).json({ error: 'Username atau password tidak sesuai.' });
    return;
  }

  const user = userRes.rows[0];
  if (!user.is_active) {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Administrator.' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    await logAudit(req, 'login_failed', 'auth', user.username, { reason: 'invalid_password' });
    res.status(401).json({ error: 'Username atau password tidak sesuai.' });
    return;
  }

  const sid = crypto.randomBytes(48).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const hours = rememberMe ? 24 * 7 : env.sessionMaxAgeHours;
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);

  await query(
    `INSERT INTO user_sessions (session_id, user_id, role_code, csrf_token, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [sid, user.id, user.role_code, csrfToken, req.ip || null, req.headers['user-agent'] || null, expiresAt.toISOString()]
  );

  await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [user.id]);
  setSessionCookie(res, sid, hours * 3600 * 1000);

  req.user = {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    email: user.email,
    role: user.role_code,
    allowedTurbineIds: user.allowed_turbine_ids,
    csrfToken,
    sessionId: sid,
  };
  await logAudit(req, 'login_success', 'auth', user.id, { role: user.role_code });

  res.json({
    user: {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      email: user.email,
      role: user.role_code,
      allowedTurbineIds: user.allowed_turbine_ids,
    },
    csrfToken,
    sessionToken: sid,
  });
});

router.post('/guest', loginRateLimiter, async (req: Request, res: Response) => {
  const sid = crypto.randomBytes(48).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const hours = 6;
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);

  await query(
    `INSERT INTO user_sessions (session_id, user_id, role_code, csrf_token, ip_address, user_agent, expires_at)
     VALUES ($1, NULL, 'guest', $2, $3, $4, $5)`,
    [sid, csrfToken, req.ip || null, req.headers['user-agent'] || null, expiresAt.toISOString()]
  );

  setSessionCookie(res, sid, hours * 3600 * 1000);
  res.json({
    user: {
      id: null,
      username: 'guest',
      fullName: 'Guest Viewer',
      email: null,
      role: 'guest',
      allowedTurbineIds: null,
    },
    csrfToken,
    sessionToken: sid,
  });
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
  res.json({
    user: {
      id: req.user!.id,
      username: req.user!.username,
      fullName: req.user!.fullName,
      email: req.user!.email,
      role: req.user!.role,
      allowedTurbineIds: req.user!.allowedTurbineIds,
    },
    csrfToken: req.user!.csrfToken,
  });
});

router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  await logAudit(req, 'logout', 'auth', req.user!.id || 'guest');
  await query(`DELETE FROM user_sessions WHERE session_id = $1`, [req.user!.sessionId]);
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ success: true });
});

export default router;
