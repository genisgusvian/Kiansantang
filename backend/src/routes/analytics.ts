import { Router, Request, Response } from 'express';
import { query } from '../config/database';
import { requireAuth } from '../middleware/auth';
import { demoSimulator } from '../services/demoSimulator';
import { generateTurbineIntelligenceSummary } from '../services/intelligenceService';

const router = Router();

// Analisis Performa Teknik Turbin Angin (P, Pwind, Swept Area, Cp, Capacity Factor, Availability, Power Curve)
router.get('/performance', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const isDemo = req.query.dataScope === 'actual' ? false : demoSimulator.isEnabled();
  // Guest dibatasi window 1 jam terakhir saja, Researcher/Admin bebas hingga 30 hari
  let hours = Number(req.query.hours || 24);
  if (user.role === 'guest') hours = Math.min(hours, 1);
  else hours = Math.min(Math.max(hours, 1), 720);

  const turbineFilter = user.role === 'guest' ? 'WHERE t.guest_visible = TRUE AND t.is_active = TRUE' : '';
  const turbinesRes = await query<{
    id: string;
    turbine_code: string;
    name: string;
    location_name: string;
    nominal_capacity_w: number;
    rotor_diameter_m: number;
    air_density_kg_m3: number;
  }>(
    `SELECT t.id, t.turbine_code, t.name, tl.location_name,
            tc.nominal_capacity_w, tc.rotor_diameter_m, tc.air_density_kg_m3
     FROM turbines t
     JOIN turbine_locations tl ON tl.turbine_id = t.id
     JOIN turbine_configurations tc ON tc.turbine_id = t.id
     ${turbineFilter}
     ORDER BY t.turbine_code ASC`
  );

  const expectedSamples = Math.max(1, Math.floor((hours * 3600) / 5));
  const analyses = [];

  for (const t of turbinesRes.rows) {
    const sweptArea = (Math.PI * Math.pow(t.rotor_diameter_m, 2)) / 4;
    const agg = await query<{
      cnt: string;
      avg_power: string | null;
      peak_power: string | null;
      avg_wind: string | null;
      max_wind: string | null;
      avg_cp: string | null;
      avg_eff: string | null;
      energy_yield: string | null;
      operating_cnt: string;
    }>(
      `SELECT
         COUNT(*) AS cnt,
         AVG(power) AS avg_power,
         MAX(power) AS peak_power,
         AVG(wind_speed) AS avg_wind,
         MAX(wind_speed) AS max_wind,
         AVG(power_coefficient) AS avg_cp,
         AVG(turbine_efficiency) AS avg_eff,
         COALESCE(MAX(energy_kwh) - MIN(energy_kwh), 0) AS energy_yield,
         COUNT(*) FILTER (WHERE power > 1) AS operating_cnt
       FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2 AND recorded_at >= NOW() - ($3 || ' hours')::interval`,
      [t.id, isDemo, hours]
    );

    const s = agg.rows[0];
    const cnt = Number(s.cnt || 0);
    const avgPower = s.avg_power !== null ? Number(Number(s.avg_power).toFixed(2)) : null;
    const peakPower = s.peak_power !== null ? Number(Number(s.peak_power).toFixed(2)) : null;
    const avgWind = s.avg_wind !== null ? Number(Number(s.avg_wind).toFixed(2)) : null;
    const maxWind = s.max_wind !== null ? Number(Number(s.max_wind).toFixed(2)) : null;
    const availableWindPower =
      avgWind !== null ? Number((0.5 * t.air_density_kg_m3 * sweptArea * Math.pow(avgWind, 3)).toFixed(2)) : null;
    const capacityFactor =
      avgPower !== null && t.nominal_capacity_w > 0
        ? Number(((avgPower / t.nominal_capacity_w) * 100).toFixed(2))
        : null;
    const operatingHours = Number(((Number(s.operating_cnt || 0) * 5) / 3600).toFixed(2));
    const dataCompleteness = Number(Math.min(100, (cnt / expectedSamples) * 100).toFixed(1));
    const availabilityPct = cnt > 0 ? Number(Math.min(100, (Number(s.operating_cnt || 0) / cnt) * 100).toFixed(1)) : 0;

    analyses.push({
      turbine_id: t.id,
      turbine_code: t.turbine_code,
      name: t.name,
      location_name: t.location_name,
      nominal_capacity_w: t.nominal_capacity_w,
      rotor_diameter_m: t.rotor_diameter_m,
      air_density_kg_m3: t.air_density_kg_m3,
      swept_area_m2: Number(sweptArea.toFixed(3)),
      sample_count: cnt,
      avg_power_w: avgPower,
      peak_power_w: peakPower,
      available_wind_power_w: availableWindPower,
      avg_wind_speed: avgWind,
      max_wind_speed: maxWind,
      avg_cp: s.avg_cp !== null ? Number(Number(s.avg_cp).toFixed(4)) : null,
      avg_efficiency_pct: s.avg_eff !== null ? Number(Number(s.avg_eff).toFixed(2)) : null,
      capacity_factor_pct: capacityFactor,
      energy_yield_kwh: Number(Number(s.energy_yield || 0).toFixed(4)),
      operating_hours: operatingHours,
      data_completeness_pct: dataCompleteness,
      availability_pct: availabilityPct,
    });
  }

  // Power curve scatter points untuk turbin tertentu jika diminta
  const selectedId = String(req.query.turbineId || (turbinesRes.rows[0]?.id ?? ''));
  let powerCurve: unknown[] = [];
  if (selectedId) {
    const pcRes = await query(
      `SELECT wind_speed, power, rpm, power_coefficient
       FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2 AND wind_speed IS NOT NULL AND power IS NOT NULL
         AND recorded_at >= NOW() - ($3 || ' hours')::interval
       ORDER BY recorded_at DESC
       LIMIT 400`,
      [selectedId, isDemo, hours]
    );
    powerCurve = pcRes.rows;
  }

  res.json({ hours, demo_mode: isDemo, analyses, power_curve: powerCurve });
});

// KIANSANTANG Intelligence — Ringkasan otomatis berbahasa Indonesia & log anomali
router.get('/intelligence', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const isDemo = req.query.dataScope === 'actual' ? false : demoSimulator.isEnabled();
  const filter = user.role === 'guest' ? 'WHERE guest_visible = TRUE AND is_active = TRUE' : 'WHERE is_active = TRUE';
  const turbines = await query<{ id: string }>(`SELECT id FROM turbines ${filter} ORDER BY turbine_code ASC`);

  const summaries = [];
  for (const t of turbines.rows) {
    const s = await generateTurbineIntelligenceSummary(t.id, isDemo);
    if (s) summaries.push(s);
  }

  const anomalies =
    user.role === 'guest'
      ? []
      : (
          await query(
            `SELECT ae.id, t.turbine_code, t.name AS turbine_name, ae.detected_at,
                    ae.anomaly_type, ae.severity, ae.observed_value, ae.description,
                    ae.recommendation, ae.detection_source, ae.is_resolved
             FROM anomaly_events ae
             JOIN turbines t ON t.id = ae.turbine_id
             WHERE ae.is_demo = $1
             ORDER BY ae.detected_at DESC
             LIMIT 30`,
            [isDemo]
          )
        ).rows;

  res.json({ demo_mode: isDemo, summaries, anomalies });
});

export default router;
