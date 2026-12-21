import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { query } from '../config/database';
import { env } from '../config/env';
import { requireRoles, requireCsrf } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { mqttService } from '../services/mqttService';
import { demoSimulator } from '../services/demoSimulator';

const router = Router();

const logoDir = path.join(env.uploadDir, 'logos');
fs.mkdirSync(logoDir, { recursive: true });

const logoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, logoDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `cita-itb-official-logo-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(png|jpeg|jpg|svg\+xml|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Logo resmi CITA ITB harus berformat PNG, SVG, JPG, atau WEBP.'));
  },
});

// Pengaturan publik non-sensitif (identitas institusi, default peta, tema, status demo)
router.get('/public', async (_req: Request, res: Response) => {
  const result = await query<{ key: string; value: Record<string, unknown> }>(
    `SELECT key, value FROM system_settings
     WHERE is_secret = FALSE AND key IN ('platform_identity', 'map_defaults', 'monitoring_config', 'theme_config', 'demo_mode')`
  );
  const settings = Object.fromEntries(result.rows.map((r) => [r.key, r.value]));
  res.json({ settings });
});

// Pengaturan lengkap Administrator (tidak pernah mengembalikan password plaintext)
router.get('/admin', requireRoles('super_admin'), async (_req: Request, res: Response) => {
  const result = await query<{ key: string; value: Record<string, unknown>; is_secret: boolean }>(
    `SELECT key, value, is_secret FROM system_settings WHERE is_secret = FALSE`
  );
  const settings = Object.fromEntries(result.rows.map((r) => [r.key, r.value]));
  const secretRes = await query<{ value: { password?: string } }>(
    `SELECT value FROM system_settings WHERE key = 'mqtt_secret'`
  );
  res.json({
    settings,
    mqtt_has_password: Boolean(secretRes.rows[0]?.value?.password),
    mqtt_runtime: mqttService.getStatus(),
    demo_runtime: { enabled: demoSimulator.isEnabled() },
  });
});

router.put('/admin/:key', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const allowedKeys = ['platform_identity', 'map_defaults', 'monitoring_config', 'theme_config'];
  const key = req.params.key as string;
  if (!allowedKeys.includes(key)) {
    res.status(400).json({ error: 'Kunci pengaturan tidak diizinkan.' });
    return;
  }

  await query(
    `INSERT INTO system_settings (key, value, is_secret, updated_by, updated_at)
     VALUES ($1, $2::jsonb, FALSE, $3, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [key, JSON.stringify(req.body), req.user!.id]
  );

  await logAudit(req, 'update_settings', 'system_settings', key);
  res.json({ success: true });
});

// Upload Logo Resmi CITA ITB (Admin Only)
router.post('/logo', requireRoles('super_admin'), requireCsrf, logoUpload.single('logo'), async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'File logo resmi CITA ITB tidak ditemukan.' });
    return;
  }
  const logoUrl = `/uploads/logos/${req.file.filename}`;
  await query(
    `UPDATE system_settings
     SET value = jsonb_set(value, '{logo_url}', to_jsonb($1::text), true),
         updated_by = $2,
         updated_at = NOW()
     WHERE key = 'platform_identity'`,
    [logoUrl, req.user!.id]
  );
  await logAudit(req, 'upload_official_logo', 'system_settings', 'platform_identity', { logoUrl });
  res.json({ logo_url: logoUrl });
});

// Konfigurasi MQTT & Reconnect
router.put('/mqtt', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const { password, ...publicMqtt } = req.body as Record<string, unknown>;
  await query(
    `INSERT INTO system_settings (key, value, is_secret, updated_by, updated_at)
     VALUES ('mqtt_config', $1::jsonb, FALSE, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [JSON.stringify(publicMqtt), req.user!.id]
  );

  if (typeof password === 'string' && password.length > 0) {
    await query(
      `INSERT INTO system_settings (key, value, is_secret, updated_by, updated_at)
       VALUES ('mqtt_secret', $1::jsonb, TRUE, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify({ password }), req.user!.id]
    );
  }

  await mqttService.start();
  await logAudit(req, 'update_mqtt_config', 'mqtt', String(publicMqtt.host || ''), {
    host: publicMqtt.host,
    port: publicMqtt.port,
    topic: publicMqtt.topic,
  });

  res.json({ success: true, mqtt_runtime: mqttService.getStatus() });
});

// Toggle Demo Mode
router.put('/demo-mode', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const enabled = Boolean(req.body?.enabled);
  const intervalMs = req.body?.interval_ms ? Number(req.body.interval_ms) : undefined;
  await demoSimulator.setEnabled(enabled, intervalMs);
  await logAudit(req, 'toggle_demo_mode', 'system_settings', 'demo_mode', { enabled });
  res.json({ enabled: demoSimulator.isEnabled() });
});

export default router;
