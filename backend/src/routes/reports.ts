import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../config/database';
import { requireRoles, requireCsrf } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { demoSimulator } from '../services/demoSimulator';
import { generateTurbineIntelligenceSummary } from '../services/intelligenceService';

const router = Router();

const reportRequestSchema = z.object({
  title: z.string().min(3).max(200),
  report_type: z.enum(['daily', 'weekly', 'monthly', 'annual', 'custom', 'comparison']),
  turbine_ids: z.array(z.string().uuid()).min(1).max(10),
  period_start: z.string(),
  period_end: z.string(),
  data_scope: z.enum(['actual', 'demo']).optional(),
});

router.get('/', requireRoles('super_admin', 'researcher'), async (_req: Request, res: Response) => {
  const result = await query(
    `SELECT r.id, r.report_code, r.title, r.report_type, r.period_start, r.period_end,
            r.is_demo, r.created_at, u.full_name AS generated_by_name
     FROM reports r
     LEFT JOIN users u ON u.id = r.generated_by
     ORDER BY r.created_at DESC
     LIMIT 50`
  );
  res.json({ reports: result.rows });
});

router.post('/generate', requireRoles('super_admin', 'researcher'), requireCsrf, async (req: Request, res: Response) => {
  const parsed = reportRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parameter laporan tidak valid.', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const isDemo = d.data_scope ? d.data_scope === 'demo' : demoSimulator.isEnabled();
  const startIso = new Date(d.period_start).toISOString();
  const endIso = new Date(d.period_end).toISOString();

  const identityRes = await query<{ value: Record<string, unknown> }>(
    `SELECT value FROM system_settings WHERE key = 'platform_identity'`
  );

  const turbinesRes = await query(
    `SELECT t.id, t.turbine_code, t.name, tl.location_name, tl.region, tl.latitude, tl.longitude,
            tc.nominal_capacity_w, tc.rotor_diameter_m
     FROM turbines t
     JOIN turbine_locations tl ON tl.turbine_id = t.id
     JOIN turbine_configurations tc ON tc.turbine_id = t.id
     WHERE t.id = ANY($1::uuid[])
     ORDER BY t.turbine_code ASC`,
    [d.turbine_ids]
  );

  const turbineReports = [];
  for (const t of turbinesRes.rows) {
    const statsRes = await query(
      `SELECT
         COUNT(*)::int AS sample_count,
         ROUND(AVG(voltage)::numeric, 2)::float AS avg_voltage,
         ROUND(MAX(voltage)::numeric, 2)::float AS max_voltage,
         ROUND(AVG(current)::numeric, 3)::float AS avg_current,
         ROUND(MAX(current)::numeric, 3)::float AS max_current,
         ROUND(AVG(power)::numeric, 2)::float AS avg_power,
         ROUND(MAX(power)::numeric, 2)::float AS peak_power,
         ROUND(AVG(wind_speed)::numeric, 2)::float AS avg_wind_speed,
         ROUND(MAX(wind_speed)::numeric, 2)::float AS max_wind_speed,
         ROUND(AVG(rpm)::numeric, 1)::float AS avg_rpm,
         ROUND(MAX(rpm)::numeric, 1)::float AS max_rpm,
         ROUND(AVG(power_coefficient)::numeric, 4)::float AS avg_cp,
         COALESCE(MAX(energy_kwh) - MIN(energy_kwh), 0)::float AS total_energy_kwh
       FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2 AND recorded_at BETWEEN $3 AND $4`,
      [t.id, isDemo, startIso, endIso]
    );

    const seriesRes = await query(
      `SELECT recorded_at, voltage, current, power, wind_speed, rpm
       FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2 AND recorded_at BETWEEN $3 AND $4
       ORDER BY recorded_at ASC
       LIMIT 300`,
      [t.id, isDemo, startIso, endIso]
    );

    const anomaliesRes = await query(
      `SELECT detected_at, anomaly_type, severity, description, recommendation
       FROM anomaly_events
       WHERE turbine_id = $1 AND is_demo = $2 AND detected_at BETWEEN $3 AND $4
       ORDER BY detected_at DESC
       LIMIT 20`,
      [t.id, isDemo, startIso, endIso]
    );

    const intel = await generateTurbineIntelligenceSummary(t.id, isDemo);

    turbineReports.push({
      turbine: t,
      statistics: statsRes.rows[0],
      series: seriesRes.rows,
      anomalies: anomaliesRes.rows,
      intelligence: intel,
    });
  }

  const reportCode = `KST-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const payload = {
    report_code: reportCode,
    title: d.title,
    report_type: d.report_type,
    period_start: startIso,
    period_end: endIso,
    generated_at: new Date().toISOString(),
    generated_by: req.user!.fullName,
    is_demo: isDemo,
    identity: identityRes.rows[0]?.value || {},
    turbines: turbineReports,
  };

  await query(
    `INSERT INTO reports (report_code, title, report_type, turbine_ids, period_start, period_end, generated_by, summary_payload, is_demo)
     VALUES ($1,$2,$3,$4::uuid[],$5,$6,$7,$8::jsonb,$9)`,
    [reportCode, d.title, d.report_type, d.turbine_ids, startIso, endIso, req.user!.id, JSON.stringify({ turbine_count: turbineReports.length }), isDemo]
  );

  await logAudit(req, 'generate_report', 'reports', reportCode, { title: d.title, report_type: d.report_type });
  res.status(201).json(payload);
});

export default router;
