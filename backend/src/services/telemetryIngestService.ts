import crypto from 'crypto';
import { query } from '../config/database';
import { TelemetryInput, TurbineFull } from '../types';
import { computeInstantEngineering } from './analyticsService';
import { classifyReading } from './intelligenceService';
import { createNotification } from './notificationService';
import { wsHub } from './websocketService';

export interface IngestResult {
  saved: boolean;
  duplicate?: boolean;
  reason?: string;
  reading?: Record<string, unknown>;
}

/**
 * Titik tunggal penyimpanan telemetri (dipakai oleh MQTT subscriber, Node-RED webhook, dan Demo Simulator)
 * untuk mencegah duplikasi database melalui message_hash + recorded_at.
 */
export async function ingestTelemetry(input: TelemetryInput): Promise<IngestResult> {
  const turbineRes = await query<TurbineFull>(
    `SELECT t.*, tl.location_name, tl.region, tl.latitude, tl.longitude, tl.elevation_m,
            tc.mqtt_topic, tc.nominal_capacity_w, tc.rotor_diameter_m, tc.air_density_kg_m3,
            tc.cut_in_wind_speed, tc.rated_wind_speed, tc.max_wind_speed,
            tc.max_voltage_v, tc.max_current_a, tc.max_power_w, tc.max_rpm,
            tc.offline_timeout_sec, tc.svm_model_profile, tc.payload_mapping
     FROM turbines t
     JOIN turbine_locations tl ON tl.turbine_id = t.id
     JOIN turbine_configurations tc ON tc.turbine_id = t.id
     WHERE t.turbine_code = $1 OR t.id::text = $1`,
    [input.turbine_id]
  );

  if (turbineRes.rows.length === 0) {
    return { saved: false, reason: `Turbin '${input.turbine_id}' tidak terdaftar di sistem.` };
  }

  const turbine = turbineRes.rows[0];
  if (!turbine.is_active) {
    return { saved: false, reason: `Turbin '${turbine.turbine_code}' dalam status nonaktif.` };
  }

  const recordedAt = input.timestamp ? new Date(input.timestamp) : new Date();
  if (Number.isNaN(recordedAt.getTime())) {
    return { saved: false, reason: 'Format timestamp tidak valid.' };
  }

  const voltage = input.voltage ?? null;
  const current = input.current ?? null;
  const windSpeed = input.wind_speed ?? null;
  const rpm = input.rpm ?? null;
  const temperature = input.temperature ?? null;
  const humidity = input.humidity ?? null;
  const pressure = input.pressure ?? null;

  const computed = computeInstantEngineering({
    voltage,
    current,
    power: input.power ?? null,
    windSpeed,
    rpm,
    rotorDiameterM: turbine.rotor_diameter_m,
    airDensityKgM3: turbine.air_density_kg_m3,
    nominalCapacityW: turbine.nominal_capacity_w,
  });

  const power = computed.electricalPowerW;
  const isDemo = Boolean(input.is_demo);

  // Hitung estimasi energi kumulatif jika sensor tidak mengirim energy_kwh
  let energyKwh = input.energy_kwh ?? null;
  if (energyKwh === null && power !== null) {
    const prevRes = await query<{ last_energy_kwh: number | null; last_seen_at: string | null }>(
      `SELECT last_energy_kwh, last_seen_at FROM turbine_status WHERE turbine_id = $1`,
      [turbine.id]
    );
    const prevEnergy = prevRes.rows[0]?.last_energy_kwh || 0;
    const prevSeen = prevRes.rows[0]?.last_seen_at ? new Date(prevRes.rows[0].last_seen_at).getTime() : null;
    const deltaHours = prevSeen
      ? Math.min(Math.max((recordedAt.getTime() - prevSeen) / 3600000, 0), 0.25)
      : 5 / 3600;
    energyKwh = Number((prevEnergy + (power * deltaHours) / 1000).toFixed(5));
  }

  const cls = await classifyReading(turbine, {
    voltage,
    current,
    power,
    wind_speed: windSpeed,
    rpm,
    cp: computed.powerCoefficientCp,
  });

  const connectionState =
    input.status === 'offline'
      ? 'offline'
      : cls.classification === 'Anomaly' || cls.classification === 'Inefficient'
      ? 'warning'
      : 'online';

  const messageHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        t: turbine.id,
        ts: recordedAt.toISOString(),
        v: voltage,
        i: current,
        p: power,
        w: windSpeed,
        r: rpm,
        d: isDemo,
      })
    )
    .digest('hex');

  const insertRes = await query(
    `INSERT INTO sensor_readings (
       turbine_id, recorded_at, voltage, current, power, wind_speed, rpm, energy_kwh,
       temperature, humidity, pressure, power_coefficient, turbine_efficiency,
       operating_status, performance_class, source, is_demo, message_hash, raw_payload
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb)
     ON CONFLICT (turbine_id, recorded_at, message_hash) WHERE message_hash IS NOT NULL DO NOTHING
     RETURNING id, recorded_at`,
    [
      turbine.id,
      recordedAt.toISOString(),
      voltage,
      current,
      power,
      windSpeed,
      rpm,
      energyKwh,
      temperature,
      humidity,
      pressure,
      computed.powerCoefficientCp,
      computed.turbineEfficiencyPct,
      connectionState,
      cls.classification,
      input.source || 'mqtt',
      isDemo,
      messageHash,
      input.raw_payload ? JSON.stringify(input.raw_payload) : null,
    ]
  );

  if (insertRes.rows.length === 0) {
    return { saved: false, duplicate: true };
  }

  // Upsert snapshot turbine_status
  await query(
    `INSERT INTO turbine_status (
       turbine_id, connection_state, performance_class, last_voltage, last_current, last_power,
       last_wind_speed, last_rpm, last_energy_kwh, last_temperature, last_humidity, last_pressure,
       last_cp, last_efficiency, last_seen_at, is_demo, updated_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW())
     ON CONFLICT (turbine_id) DO UPDATE SET
       connection_state = EXCLUDED.connection_state,
       performance_class = EXCLUDED.performance_class,
       last_voltage = COALESCE(EXCLUDED.last_voltage, turbine_status.last_voltage),
       last_current = COALESCE(EXCLUDED.last_current, turbine_status.last_current),
       last_power = COALESCE(EXCLUDED.last_power, turbine_status.last_power),
       last_wind_speed = COALESCE(EXCLUDED.last_wind_speed, turbine_status.last_wind_speed),
       last_rpm = COALESCE(EXCLUDED.last_rpm, turbine_status.last_rpm),
       last_energy_kwh = COALESCE(EXCLUDED.last_energy_kwh, turbine_status.last_energy_kwh),
       last_temperature = COALESCE(EXCLUDED.last_temperature, turbine_status.last_temperature),
       last_humidity = COALESCE(EXCLUDED.last_humidity, turbine_status.last_humidity),
       last_pressure = COALESCE(EXCLUDED.last_pressure, turbine_status.last_pressure),
       last_cp = COALESCE(EXCLUDED.last_cp, turbine_status.last_cp),
       last_efficiency = COALESCE(EXCLUDED.last_efficiency, turbine_status.last_efficiency),
       last_seen_at = EXCLUDED.last_seen_at,
       is_demo = EXCLUDED.is_demo,
       updated_at = NOW()`,
    [
      turbine.id,
      connectionState,
      cls.classification,
      voltage,
      current,
      power,
      windSpeed,
      rpm,
      energyKwh,
      temperature,
      humidity,
      pressure,
      computed.powerCoefficientCp,
      computed.turbineEfficiencyPct,
      recordedAt.toISOString(),
      isDemo,
    ]
  );

  // Rekam anomali & kirim notifikasi jika terdeteksi
  if (cls.classification === 'Anomaly' && cls.anomalyType) {
    await query(
      `INSERT INTO anomaly_events (
         turbine_id, anomaly_type, severity, metric_name, observed_value,
         description, recommendation, detection_source, is_demo
       ) VALUES ($1,$2,'critical',$3,$4,$5,$6,$7,$8)`,
      [
        turbine.id,
        cls.anomalyType,
        cls.anomalyType,
        power ?? voltage ?? windSpeed ?? 0,
        `Indikasi ${cls.anomalyType} terdeteksi pada ${turbine.turbine_code}.`,
        cls.recommendation,
        cls.engine === 'svm_model' ? 'svm_model' : 'rule_engine',
        isDemo,
      ]
    );
    await createNotification({
      turbineId: turbine.id,
      severity: 'critical',
      category: cls.anomalyType,
      title: `Anomali Terdeteksi — ${turbine.turbine_code}`,
      message: cls.recommendation || `Parameter operasional ${turbine.turbine_code} melampaui batas normal.`,
      isDemo,
      dedupKey: `anomaly:${turbine.id}:${cls.anomalyType}`,
    });
  } else if (cls.classification === 'Inefficient') {
    await createNotification({
      turbineId: turbine.id,
      severity: 'warning',
      category: 'inefficient_performance',
      title: `Efisiensi Rendah — ${turbine.turbine_code}`,
      message: cls.recommendation || `Performa konversi energi ${turbine.turbine_code} berada di bawah rentang optimal.`,
      isDemo,
      dedupKey: `ineff:${turbine.id}`,
    });
  }

  const realtimePacket = {
    turbine_id: turbine.id,
    turbine_code: turbine.turbine_code,
    turbine_name: turbine.name,
    recorded_at: recordedAt.toISOString(),
    voltage,
    current,
    power,
    wind_speed: windSpeed,
    rpm,
    energy_kwh: energyKwh,
    temperature,
    humidity,
    pressure,
    power_coefficient: computed.powerCoefficientCp,
    turbine_efficiency: computed.turbineEfficiencyPct,
    connection_state: connectionState,
    performance_class: cls.classification,
    is_demo: isDemo,
  };

  wsHub.broadcastTelemetry({
    turbine_id: turbine.id,
    turbine_code: turbine.turbine_code,
    guest_visible: turbine.guest_visible,
    data: realtimePacket,
  });

  return { saved: true, reading: realtimePacket };
}
