import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { query } from '../config/database';
import { env } from '../config/env';
import { requireAuth, requireRoles, requireCsrf } from '../middleware/auth';
import { logAudit } from '../middleware/audit';

const router = Router();

const turbinePhotoDir = path.join(env.uploadDir, 'turbines');
fs.mkdirSync(turbinePhotoDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, turbinePhotoDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `turbine-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(png|jpeg|jpg|webp)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Format gambar harus PNG, JPG, atau WEBP.'));
  },
});

const turbineBodySchema = z.object({
  turbine_code: z.string().min(2).max(32).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().min(2).max(128),
  description: z.string().max(1000).optional().nullable(),
  installation_info: z.string().max(1000).optional().nullable(),
  is_active: z.boolean().optional().default(true),
  guest_visible: z.boolean().optional().default(true),
  location_name: z.string().min(1).max(160),
  region: z.string().max(120).optional().nullable(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  elevation_m: z.number().optional().default(0),
  mqtt_topic: z.string().min(1).max(255).default('TurbinAngin'),
  nominal_capacity_w: z.number().positive().default(1000),
  rotor_diameter_m: z.number().positive().default(2.4),
  air_density_kg_m3: z.number().positive().default(1.225),
  cut_in_wind_speed: z.number().min(0).default(2.5),
  rated_wind_speed: z.number().positive().default(10.5),
  max_wind_speed: z.number().positive().default(18.0),
  max_voltage_v: z.number().positive().default(240.0),
  max_current_a: z.number().positive().default(15.0),
  max_power_w: z.number().positive().default(1200.0),
  max_rpm: z.number().positive().default(350.0),
  offline_timeout_sec: z.number().int().min(10).max(3600).default(60),
});

router.get('/', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (user.role === 'guest') {
    conditions.push('t.guest_visible = TRUE');
    conditions.push('t.is_active = TRUE');
  } else if (user.allowedTurbineIds && user.allowedTurbineIds.length > 0) {
    params.push(user.allowedTurbineIds);
    conditions.push(`t.id::text = ANY($${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await query(
    `SELECT t.id, t.turbine_code, t.name, t.description, t.installation_info, t.photo_url,
            t.is_active, t.guest_visible, t.created_at, t.updated_at,
            tl.location_name, tl.region, tl.latitude, tl.longitude, tl.elevation_m,
            tc.mqtt_topic, tc.nominal_capacity_w, tc.rotor_diameter_m, tc.air_density_kg_m3,
            tc.cut_in_wind_speed, tc.rated_wind_speed, tc.max_wind_speed,
            tc.max_voltage_v, tc.max_current_a, tc.max_power_w, tc.max_rpm,
            tc.offline_timeout_sec, tc.svm_model_profile,
            COALESCE(ts.connection_state, 'offline') AS connection_state,
            COALESCE(ts.performance_class, 'Offline') AS performance_class,
            ts.last_voltage, ts.last_current, ts.last_power, ts.last_wind_speed,
            ts.last_rpm, ts.last_energy_kwh, ts.last_temperature, ts.last_humidity,
            ts.last_pressure, ts.last_cp, ts.last_efficiency, ts.last_seen_at, ts.is_demo
     FROM turbines t
     JOIN turbine_locations tl ON tl.turbine_id = t.id
     JOIN turbine_configurations tc ON tc.turbine_id = t.id
     LEFT JOIN turbine_status ts ON ts.turbine_id = t.id
     ${whereClause}
     ORDER BY t.turbine_code ASC`,
    params
  );

  res.json({ turbines: result.rows, max_capacity: 10 });
});

router.post('/', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const parsed = turbineBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validasi data turbin gagal.', details: parsed.error.flatten() });
    return;
  }

  const cntRes = await query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM turbines');
  if (Number(cntRes.rows[0].cnt) >= 10) {
    res.status(400).json({ error: 'Batas maksimum 10 unit turbin angin telah tercapai.' });
    return;
  }

  const d = parsed.data;
  try {
    const tRes = await query<{ id: string }>(
      `INSERT INTO turbines (turbine_code, name, description, installation_info, is_active, guest_visible)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [d.turbine_code.trim(), d.name.trim(), d.description || null, d.installation_info || null, d.is_active, d.guest_visible]
    );
    const tid = tRes.rows[0].id;

    await query(
      `INSERT INTO turbine_locations (turbine_id, location_name, region, latitude, longitude, elevation_m)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tid, d.location_name, d.region || null, d.latitude, d.longitude, d.elevation_m]
    );

    await query(
      `INSERT INTO turbine_configurations (
         turbine_id, mqtt_topic, nominal_capacity_w, rotor_diameter_m, air_density_kg_m3,
         cut_in_wind_speed, rated_wind_speed, max_wind_speed, max_voltage_v, max_current_a,
         max_power_w, max_rpm, offline_timeout_sec
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        tid, d.mqtt_topic, d.nominal_capacity_w, d.rotor_diameter_m, d.air_density_kg_m3,
        d.cut_in_wind_speed, d.rated_wind_speed, d.max_wind_speed, d.max_voltage_v, d.max_current_a,
        d.max_power_w, d.max_rpm, d.offline_timeout_sec,
      ]
    );

    await query(
      `INSERT INTO turbine_status (turbine_id, connection_state, performance_class)
       VALUES ($1, 'offline', 'Offline')`,
      [tid]
    );

    await logAudit(req, 'create_turbine', 'turbines', tid, { turbine_code: d.turbine_code, name: d.name });
    res.status(201).json({ id: tid, turbine_code: d.turbine_code });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put('/:id', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const parsed = turbineBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validasi data turbin gagal.', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const id = req.params.id as string;

  try {
    const upd = await query(
      `UPDATE turbines
       SET turbine_code = $1, name = $2, description = $3, installation_info = $4,
           is_active = $5, guest_visible = $6, updated_at = NOW()
       WHERE id = $7 RETURNING id`,
      [d.turbine_code.trim(), d.name.trim(), d.description || null, d.installation_info || null, d.is_active, d.guest_visible, id]
    );
    if (upd.rows.length === 0) {
      res.status(404).json({ error: 'Turbin tidak ditemukan.' });
      return;
    }

    await query(
      `UPDATE turbine_locations
       SET location_name = $1, region = $2, latitude = $3, longitude = $4, elevation_m = $5, updated_at = NOW()
       WHERE turbine_id = $6`,
      [d.location_name, d.region || null, d.latitude, d.longitude, d.elevation_m, id]
    );

    await query(
      `UPDATE turbine_configurations
       SET mqtt_topic = $1, nominal_capacity_w = $2, rotor_diameter_m = $3, air_density_kg_m3 = $4,
           cut_in_wind_speed = $5, rated_wind_speed = $6, max_wind_speed = $7, max_voltage_v = $8,
           max_current_a = $9, max_power_w = $10, max_rpm = $11, offline_timeout_sec = $12, updated_at = NOW()
       WHERE turbine_id = $13`,
      [
        d.mqtt_topic, d.nominal_capacity_w, d.rotor_diameter_m, d.air_density_kg_m3,
        d.cut_in_wind_speed, d.rated_wind_speed, d.max_wind_speed, d.max_voltage_v,
        d.max_current_a, d.max_power_w, d.max_rpm, d.offline_timeout_sec, id,
      ]
    );

    await logAudit(req, 'update_turbine', 'turbines', id, { turbine_code: d.turbine_code });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.post('/:id/photo', requireRoles('super_admin'), requireCsrf, upload.single('photo'), async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'File foto turbin tidak ditemukan.' });
    return;
  }
  const photoUrl = `/uploads/turbines/${req.file.filename}`;
  const id = req.params.id as string;
  await query(`UPDATE turbines SET photo_url = $1, updated_at = NOW() WHERE id = $2`, [photoUrl, id]);
  await logAudit(req, 'upload_turbine_photo', 'turbines', id, { photoUrl });
  res.json({ photo_url: photoUrl });
});

router.delete('/:id', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const existing = await query<{ turbine_code: string }>(`SELECT turbine_code FROM turbines WHERE id = $1`, [id]);
  if (existing.rows.length === 0) {
    res.status(404).json({ error: 'Turbin tidak ditemukan.' });
    return;
  }
  await query(`DELETE FROM turbines WHERE id = $1`, [id]);
  await logAudit(req, 'delete_turbine', 'turbines', id, { turbine_code: existing.rows[0].turbine_code });
  res.json({ success: true });
});

export default router;
