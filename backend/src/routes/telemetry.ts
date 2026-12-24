import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, checkDatabaseHealth } from '../config/database';
import { env } from '../config/env';
import { requireAuth, requireRoles } from '../middleware/auth';
import { ingestTelemetry } from '../services/telemetryIngestService';
import { mqttService } from '../services/mqttService';
import { demoSimulator } from '../services/demoSimulator';

const router = Router();

const webhookSchema = z.object({
  turbine_id: z.string().min(1),
  timestamp: z.string().optional(),
  voltage: z.number().nullable().optional(),
  current: z.number().nullable().optional(),
  power: z.number().nullable().optional(),
  wind_speed: z.number().nullable().optional(),
  rpm: z.number().nullable().optional(),
  energy_kwh: z.number().nullable().optional(),
  temperature: z.number().nullable().optional(),
  humidity: z.number().nullable().optional(),
  pressure: z.number().nullable().optional(),
  status: z.string().optional(),
});

// Node-RED Webhook Endpoint (anti-duplikasi terpadu dengan MQTT ingest)
router.post('/webhook', async (req: Request, res: Response) => {
  if (env.webhookSharedSecret) {
    const provided = req.headers['x-webhook-secret'];
    if (provided !== env.webhookSharedSecret) {
      res.status(401).json({ error: 'Webhook secret tidak valid.' });
      return;
    }
  }

  const parsed = webhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload webhook tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const result = await ingestTelemetry({
    ...parsed.data,
    source: 'nodered_webhook',
    is_demo: false,
    raw_payload: req.body,
  });

  if (!result.saved && !result.duplicate) {
    res.status(422).json({ error: result.reason });
    return;
  }
  res.status(result.duplicate ? 200 : 201).json(result);
});

// Global Monitoring Summary (Realtime aktual dari DB + status sistem)
router.get('/summary', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const isDemo = demoSimulator.isEnabled();
  const dbHealth = await checkDatabaseHealth();

  const filterSql = user.role === 'guest' ? 'WHERE t.guest_visible = TRUE AND t.is_active = TRUE' : '';
  const turbinesRes = await query<{
    id: string;
    turbine_code: string;
    name: string;
    connection_state: string;
    performance_class: string;
    last_voltage: number | null;
    last_current: number | null;
    last_power: number | null;
    last_energy_kwh: number | null;
    last_wind_speed: number | null;
    last_seen_at: string | null;
  }>(
    `SELECT t.id, t.turbine_code, t.name,
            COALESCE(ts.connection_state, 'offline') AS connection_state,
            COALESCE(ts.performance_class, 'Offline') AS performance_class,
            ts.last_voltage, ts.last_current, ts.last_power, ts.last_energy_kwh, ts.last_wind_speed, ts.last_seen_at
     FROM turbines t
     LEFT JOIN turbine_status ts ON ts.turbine_id = t.id
     ${filterSql}`
  );

  const rows = turbinesRes.rows;
  const totalRegistered = rows.length;
  const totalOnline = rows.filter((r) => r.connection_state === 'online' || r.connection_state === 'warning').length;
  const totalOffline = totalRegistered - totalOnline;
  const totalVoltageV = rows.reduce((sum, r) => sum + (r.connection_state !== 'offline' ? Number(r.last_voltage || 0) : 0), 0);
  const totalCurrentA = rows.reduce((sum, r) => sum + (r.connection_state !== 'offline' ? Number(r.last_current || 0) : 0), 0);
  const totalPowerW = rows.reduce((sum, r) => sum + (r.connection_state !== 'offline' ? Number(r.last_power || 0) : 0), 0);
  const totalEnergyKwh = rows.reduce((sum, r) => sum + Number(r.last_energy_kwh || 0), 0);

  const windRows = rows.filter((r) => r.connection_state !== 'offline' && r.last_wind_speed !== null);
  const avgWindSpeed =
    windRows.length > 0
      ? windRows.reduce((sum, r) => sum + Number(r.last_wind_speed || 0), 0) / windRows.length
      : null;

  const topTurbine = rows
    .filter((r) => r.connection_state !== 'offline' && r.last_voltage !== null)
    .sort((a, b) => Number(b.last_voltage || 0) - Number(a.last_voltage || 0))[0] || null;

  const lastReceived = rows
    .map((r) => r.last_seen_at)
    .filter(Boolean)
    .sort()
    .pop() || null;

  const anomalyRes = await query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM anomaly_events WHERE is_resolved = FALSE AND is_demo = $1 AND detected_at >= NOW() - INTERVAL '24 hours'`,
    [isDemo]
  );

  res.json({
    total_turbines: totalRegistered,
    online_turbines: totalOnline,
    offline_turbines: totalOffline,
    total_voltage_v: Number(totalVoltageV.toFixed(2)),
    total_current_a: Number(totalCurrentA.toFixed(2)),
    total_power_w: Number(totalPowerW.toFixed(2)),
    total_energy_kwh: Number(totalEnergyKwh.toFixed(4)),
    avg_wind_speed: avgWindSpeed !== null ? Number(avgWindSpeed.toFixed(2)) : null,
    top_turbine: topTurbine
      ? {
          turbine_code: topTurbine.turbine_code,
          name: topTurbine.name,
          voltage_v: topTurbine.last_voltage !== null ? Number(topTurbine.last_voltage) : null,
          current_a: topTurbine.last_current !== null ? Number(topTurbine.last_current) : null,
          power_w: topTurbine.last_power !== null ? Number(topTurbine.last_power) : null,
        }
      : null,
    mqtt: mqttService.getStatus(),
    database: dbHealth,
    last_data_received_at: lastReceived,
    active_anomalies: Number(anomalyRes.rows[0]?.cnt || 0),
    demo_mode: isDemo,
  });
});

// Realtime rolling trend (Guest dibatasi maksimal 15 menit!)
router.get('/realtime', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const turbineId = String(req.query.turbineId || '');
  let minutes = Number(req.query.minutes || 15);
  if (!Number.isFinite(minutes)) minutes = 15;
  if (user.role === 'guest') {
    minutes = Math.min(Math.max(minutes, 1), 15); // Ketat untuk Guest
  } else {
    minutes = Math.min(Math.max(minutes, 1), 1440);
  }

  const isDemo = req.query.mode === 'actual' ? false : demoSimulator.isEnabled();
  const params: unknown[] = [isDemo, String(minutes)];
  let turbineFilter = '';

  if (turbineId) {
    params.push(turbineId);
    turbineFilter = `AND (sr.turbine_id::text = $${params.length} OR t.turbine_code = $${params.length})`;
  }
  if (user.role === 'guest') {
    turbineFilter += ' AND t.guest_visible = TRUE';
  }

  // Bucket agregasi otomatis agar rentang 1m..24j selalu penuh sampai NOW()
  // dan menggabungkan payload MQTT skalar yang terpisah (voltage, current, power, wind_speed)
  const bucketSec =
    minutes <= 1
      ? 2
      : minutes <= 5
      ? 5
      : minutes <= 15
      ? 10
      : minutes <= 30
      ? 20
      : minutes <= 60
      ? 30
      : minutes <= 360
      ? 180
      : 600;

  const result = await query(
    `SELECT to_timestamp(floor(extract(epoch from sr.recorded_at) / ${bucketSec}) * ${bucketSec}) AT TIME ZONE 'UTC' AS recorded_at,
            t.turbine_code,
            t.name AS turbine_name,
            sr.turbine_id,
            ROUND(AVG(sr.voltage)::numeric, 2)::float AS voltage,
            ROUND(AVG(sr.current)::numeric, 3)::float AS current,
            ROUND(AVG(sr.power)::numeric, 2)::float AS power,
            ROUND(AVG(sr.wind_speed)::numeric, 2)::float AS wind_speed,
            ROUND(AVG(sr.rpm)::numeric, 1)::float AS rpm,
            MAX(sr.energy_kwh)::float AS energy_kwh,
            ROUND(AVG(sr.temperature)::numeric, 1)::float AS temperature,
            ROUND(AVG(sr.humidity)::numeric, 1)::float AS humidity,
            ROUND(AVG(sr.pressure)::numeric, 1)::float AS pressure,
            ROUND(AVG(sr.power_coefficient)::numeric, 4)::float AS power_coefficient,
            ROUND(AVG(sr.turbine_efficiency)::numeric, 2)::float AS turbine_efficiency,
            MAX(sr.operating_status) AS operating_status,
            MAX(sr.performance_class) AS performance_class,
            BOOL_OR(sr.is_demo) AS is_demo
     FROM sensor_readings sr
     JOIN turbines t ON t.id = sr.turbine_id
     WHERE sr.is_demo = $1
       AND sr.recorded_at >= NOW() - ($2 || ' minutes')::interval
       ${turbineFilter}
     GROUP BY 1, t.turbine_code, t.name, sr.turbine_id
     ORDER BY 1 ASC
     LIMIT 1500`,
    params
  );

  res.json({
    window_minutes: minutes,
    bucket_seconds: bucketSec,
    demo_mode: isDemo,
    readings: result.rows,
  });
});

// Historical Data — KHUSUS Super Admin & Researcher (Guest mendapat 403 Forbidden)
router.get('/history', requireRoles('super_admin', 'researcher'), async (req: Request, res: Response) => {
  const turbineId = String(req.query.turbineId || '');
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(Date.now() - 24 * 3600 * 1000);
  const to = req.query.to ? new Date(String(req.query.to)) : new Date();
  const dataScope = String(req.query.dataScope || (demoSimulator.isEnabled() ? 'demo' : 'actual'));

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    res.status(400).json({ error: 'Rentang tanggal tidak valid.' });
    return;
  }

  const spanHours = Math.max(0.01, (to.getTime() - from.getTime()) / 3600000);
  // Agregasi otomatis untuk semua rentang agar selalu mencakup seluruh periode hingga 'to'
  const bucketSeconds =
    spanHours > 168
      ? 3600
      : spanHours > 24
      ? 900
      : spanHours > 6
      ? 300
      : spanHours > 2
      ? 60
      : 15;

  const params: unknown[] = [from.toISOString(), to.toISOString(), dataScope === 'demo'];
  let turbineClause = '';
  if (turbineId) {
    params.push(turbineId);
    turbineClause = `AND (sr.turbine_id::text = $${params.length} OR t.turbine_code = $${params.length})`;
  }

  let rows;
  if (bucketSeconds > 0) {
    const aggRes = await query(
      `SELECT to_timestamp(floor(extract(epoch from sr.recorded_at) / ${bucketSeconds}) * ${bucketSeconds}) AT TIME ZONE 'UTC' AS recorded_at,
              t.turbine_code,
              ROUND(AVG(sr.voltage)::numeric, 2)::float AS voltage,
              ROUND(AVG(sr.current)::numeric, 3)::float AS current,
              ROUND(AVG(sr.power)::numeric, 2)::float AS power,
              ROUND(AVG(sr.wind_speed)::numeric, 2)::float AS wind_speed,
              ROUND(AVG(sr.rpm)::numeric, 1)::float AS rpm,
              MAX(sr.energy_kwh)::float AS energy_kwh,
              ROUND(AVG(sr.power_coefficient)::numeric, 4)::float AS power_coefficient,
              ROUND(AVG(sr.temperature)::numeric, 1)::float AS temperature,
              ROUND(AVG(sr.humidity)::numeric, 1)::float AS humidity
       FROM sensor_readings sr
       JOIN turbines t ON t.id = sr.turbine_id
       WHERE sr.recorded_at BETWEEN $1 AND $2 AND sr.is_demo = $3 ${turbineClause}
       GROUP BY 1, t.turbine_code
       ORDER BY 1 ASC
       LIMIT 3000`,
      params
    );
    rows = aggRes.rows;
  } else {
    const rawRes = await query(
      `SELECT sr.recorded_at, t.turbine_code, sr.voltage, sr.current, sr.power, sr.wind_speed,
              sr.rpm, sr.energy_kwh, sr.power_coefficient, sr.temperature, sr.humidity,
              sr.operating_status, sr.performance_class
       FROM sensor_readings sr
       JOIN turbines t ON t.id = sr.turbine_id
       WHERE sr.recorded_at BETWEEN $1 AND $2 AND sr.is_demo = $3 ${turbineClause}
       ORDER BY sr.recorded_at ASC
       LIMIT 3000`,
      params
    );
    rows = rawRes.rows;
  }

  const statsRes = await query(
    `SELECT
       COUNT(*)::int AS total_records,
       MIN(sr.voltage) AS min_voltage, MAX(sr.voltage) AS max_voltage, AVG(sr.voltage) AS avg_voltage, STDDEV_POP(sr.voltage) AS std_voltage,
       MIN(sr.current) AS min_current, MAX(sr.current) AS max_current, AVG(sr.current) AS avg_current, STDDEV_POP(sr.current) AS std_current,
       MIN(sr.power) AS min_power, MAX(sr.power) AS max_power, AVG(sr.power) AS avg_power, STDDEV_POP(sr.power) AS std_power,
       MIN(sr.wind_speed) AS min_wind, MAX(sr.wind_speed) AS max_wind, AVG(sr.wind_speed) AS avg_wind, STDDEV_POP(sr.wind_speed) AS std_wind,
       MIN(sr.rpm) AS min_rpm, MAX(sr.rpm) AS max_rpm, AVG(sr.rpm) AS avg_rpm,
       COALESCE(MAX(sr.energy_kwh) - MIN(sr.energy_kwh), 0) AS total_energy_kwh
     FROM sensor_readings sr
     JOIN turbines t ON t.id = sr.turbine_id
     WHERE sr.recorded_at BETWEEN $1 AND $2 AND sr.is_demo = $3 ${turbineClause}`,
    params
  );

  res.json({
    from: from.toISOString(),
    to: to.toISOString(),
    aggregated_bucket_sec: bucketSeconds,
    data_scope: dataScope,
    statistics: statsRes.rows[0],
    readings: rows,
  });
});

export default router;
