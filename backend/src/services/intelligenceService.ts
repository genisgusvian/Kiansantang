import { query } from '../config/database';
import { env } from '../config/env';
import { PerformanceClass, TurbineFull } from '../types';

export interface ClassificationOutput {
  classification: PerformanceClass;
  engine: 'rule_engine' | 'svm_model' | 'physics_heuristic_fallback';
  anomalyType: string | null;
  recommendation: string | null;
}

/**
 * Klasifikasi cepat berbasis aturan fisika + opsional integrasi layanan SVM Python.
 * Tidak menyatakan anomali sebagai kerusakan pasti tanpa verifikasi lapangan.
 */
export async function classifyReading(
  turbine: Pick<
    TurbineFull,
    | 'turbine_code'
    | 'rotor_diameter_m'
    | 'air_density_kg_m3'
    | 'nominal_capacity_w'
    | 'cut_in_wind_speed'
    | 'max_voltage_v'
    | 'max_current_a'
    | 'max_power_w'
    | 'max_rpm'
    | 'max_wind_speed'
  >,
  reading: {
    voltage: number | null;
    current: number | null;
    power: number | null;
    wind_speed: number | null;
    rpm: number | null;
    cp: number | null;
  }
): Promise<ClassificationOutput> {
  if (
    reading.voltage === null &&
    reading.current === null &&
    reading.power === null &&
    reading.wind_speed === null
  ) {
    return {
      classification: 'Insufficient Data',
      engine: 'rule_engine',
      anomalyType: null,
      recommendation: 'Periksa konektivitas sensor ESP32 dan kelengkapan payload telemetri.',
    };
  }

  // Deteksi batas threshold operasional (Rule-based prioritas utama, tanpa ketergantungan API eksternal berbayar)
  if (reading.voltage !== null && reading.voltage > turbine.max_voltage_v) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'high_voltage',
      recommendation: `Tegangan (${reading.voltage.toFixed(1)} V) melebihi ambang ${turbine.max_voltage_v} V. Disarankan memeriksa sistem regulasi tegangan dan dump load.`,
    };
  }
  if (reading.current !== null && reading.current > turbine.max_current_a) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'high_current',
      recommendation: `Arus (${reading.current.toFixed(2)} A) melampaui ambang ${turbine.max_current_a} A. Periksa beban dan proteksi arus lebih.`,
    };
  }
  if (reading.power !== null && reading.power > turbine.max_power_w) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'over_power',
      recommendation: `Daya (${reading.power.toFixed(1)} W) melebihi kapasitas aman ${turbine.max_power_w} W. Evaluasi sistem pengereman aerodinamis atau elektronik.`,
    };
  }
  if (reading.rpm !== null && reading.rpm > turbine.max_rpm) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'high_rpm',
      recommendation: `Putaran rotor (${reading.rpm.toFixed(0)} RPM) melampaui batas ${turbine.max_rpm} RPM. Verifikasi sensor kecepatan putar dan sistem proteksi overspeed.`,
    };
  }
  if (reading.wind_speed !== null && reading.wind_speed > turbine.max_wind_speed) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'high_wind_speed',
      recommendation: `Kecepatan angin (${reading.wind_speed.toFixed(1)} m/s) melebihi batas operasional ${turbine.max_wind_speed} m/s. Pantau keamanan mekanis menara dan bilah.`,
    };
  }
  if (reading.cp !== null && reading.cp > 0.593) {
    return {
      classification: 'Anomaly',
      engine: 'rule_engine',
      anomalyType: 'sensor_calibration_drift',
      recommendation: 'Koefisien daya terhitung melampaui batas teoritis Betz (0,593). Kemungkinan terdapat pergeseran kalibrasi anemometer atau sensor daya.',
    };
  }

  // Coba inferensi SVM Python jika aktif dan tersedia (timeout singkat 350ms agar tidak memblokir stream)
  if (env.mlServiceEnabled) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 350);
      const resp = await fetch(`${env.mlServiceUrl}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          turbine_code: turbine.turbine_code,
          voltage: reading.voltage,
          current: reading.current,
          power: reading.power,
          wind_speed: reading.wind_speed,
          rpm: reading.rpm,
          rotor_diameter_m: turbine.rotor_diameter_m,
          air_density_kg_m3: turbine.air_density_kg_m3,
          nominal_capacity_w: turbine.nominal_capacity_w,
          cut_in_wind_speed: turbine.cut_in_wind_speed,
          max_voltage_v: turbine.max_voltage_v,
          max_current_a: turbine.max_current_a,
          max_rpm: turbine.max_rpm,
        }),
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = (await resp.json()) as {
          classification: PerformanceClass;
          engine: 'svm_model' | 'physics_heuristic_fallback';
          note_id: string;
        };
        return {
          classification: data.classification,
          engine: data.engine,
          anomalyType: data.classification === 'Anomaly' ? 'svm_detected_anomaly' : null,
          recommendation: data.note_id,
        };
      }
    } catch {
      // Fallback mulus ke rule-based lokal
    }
  }

  if (reading.wind_speed !== null && reading.wind_speed >= turbine.cut_in_wind_speed) {
    if ((reading.power !== null && reading.power < 5) || (reading.cp !== null && reading.cp < 0.12)) {
      return {
        classification: 'Inefficient',
        engine: 'rule_engine',
        anomalyType: null,
        recommendation:
          'Kecepatan angin memadai namun daya listrik relatif rendah. Disarankan mengecek orientasi yaw, beban baterai/inverter, dan gesekan mekanis.',
      };
    }
  }

  return {
    classification: 'Optimal',
    engine: 'rule_engine',
    anomalyType: null,
    recommendation: null,
  };
}

/**
 * KIANSANTANG Intelligence — Menghasilkan ringkasan analisis berbahasa Indonesia dari data aktual (15 menit terakhir vs periode sebelumnya).
 */
export async function generateTurbineIntelligenceSummary(turbineId: string, includeDemo: boolean) {
  const turbineRes = await query<{
    id: string;
    turbine_code: string;
    name: string;
    nominal_capacity_w: number;
    connection_state: string | null;
    performance_class: string | null;
  }>(
    `SELECT t.id, t.turbine_code, t.name, tc.nominal_capacity_w, ts.connection_state, ts.performance_class
     FROM turbines t
     JOIN turbine_configurations tc ON tc.turbine_id = t.id
     LEFT JOIN turbine_status ts ON ts.turbine_id = t.id
     WHERE t.id = $1`,
    [turbineId]
  );

  if (turbineRes.rows.length === 0) return null;
  const t = turbineRes.rows[0];

  const statsRes = await query<{
    sample_count: string;
    avg_wind: string | null;
    avg_power: string | null;
    avg_voltage: string | null;
    std_voltage: string | null;
    avg_current: string | null;
    std_current: string | null;
    avg_cp: string | null;
    prev_avg_power: string | null;
    prev_avg_wind: string | null;
  }>(
    `WITH recent AS (
       SELECT * FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2 AND recorded_at >= NOW() - INTERVAL '15 minutes'
     ),
     previous AS (
       SELECT * FROM sensor_readings
       WHERE turbine_id = $1 AND is_demo = $2
         AND recorded_at >= NOW() - INTERVAL '30 minutes'
         AND recorded_at < NOW() - INTERVAL '15 minutes'
     )
     SELECT
       (SELECT COUNT(*) FROM recent) AS sample_count,
       (SELECT AVG(wind_speed) FROM recent) AS avg_wind,
       (SELECT AVG(power) FROM recent) AS avg_power,
       (SELECT AVG(voltage) FROM recent) AS avg_voltage,
       (SELECT STDDEV_POP(voltage) FROM recent) AS std_voltage,
       (SELECT AVG(current) FROM recent) AS avg_current,
       (SELECT STDDEV_POP(current) FROM recent) AS std_current,
       (SELECT AVG(power_coefficient) FROM recent) AS avg_cp,
       (SELECT AVG(power) FROM previous) AS prev_avg_power,
       (SELECT AVG(wind_speed) FROM previous) AS prev_avg_wind`,
    [turbineId, includeDemo]
  );

  const s = statsRes.rows[0];
  const sampleCount = Number(s.sample_count || 0);

  if (t.connection_state === 'offline' || sampleCount === 0) {
    return {
      turbine_id: t.id,
      turbine_code: t.turbine_code,
      turbine_name: t.name,
      classification: t.connection_state === 'offline' ? 'Offline' : 'Insufficient Data',
      summary_id: `Turbin ${t.turbine_code} (${t.name}) saat ini berstatus ${t.connection_state === 'offline' ? 'offline' : 'belum memiliki sampel memadai'} dalam 15 menit terakhir. Tidak ada kesimpulan performa yang dapat dipastikan hingga aliran telemetri kembali aktif.`,
      recommendations: [
        'Periksa catu daya mikrokontroler ESP32 dan koneksi jaringan ke broker MQTT.',
        'Pastikan topik MQTT pada konfigurasi perangkat sesuai dengan yang terdaftar di KIANSANTANG.',
      ],
      metrics: { sample_count: sampleCount },
    };
  }

  const avgWind = Number(s.avg_wind || 0);
  const avgPower = Number(s.avg_power || 0);
  const prevPower = s.prev_avg_power !== null ? Number(s.prev_avg_power) : null;
  const prevWind = s.prev_avg_wind !== null ? Number(s.prev_avg_wind) : null;
  const stdVoltage = Number(s.std_voltage || 0);
  const avgVoltage = Number(s.avg_voltage || 0);
  const nominalPct = t.nominal_capacity_w > 0 ? (avgPower / t.nominal_capacity_w) * 100 : 0;

  let powerTrendText = 'stabil';
  if (prevPower !== null && prevPower > 1) {
    const diffPct = ((avgPower - prevPower) / prevPower) * 100;
    if (diffPct > 5) powerTrendText = `meningkat (+${diffPct.toFixed(1)}%) dibandingkan 15 menit sebelumnya`;
    else if (diffPct < -5) powerTrendText = `menurun (${diffPct.toFixed(1)}%) dibandingkan 15 menit sebelumnya`;
    else powerTrendText = 'relatif stabil dibandingkan periode sebelumnya';
  }

  let windTrendText = 'stabil';
  if (prevWind !== null && prevWind > 0.2) {
    const wDiff = avgWind - prevWind;
    if (wDiff > 0.4) windTrendText = 'menguat';
    else if (wDiff < -0.4) windTrendText = 'melemah';
  }

  const voltageCv = avgVoltage > 1 ? (stdVoltage / avgVoltage) * 100 : 0;
  const voltageStability =
    voltageCv < 8 ? 'tegangan terjaga stabil' : voltageCv < 18 ? 'fluktuasi tegangan moderat mengikuti gust angin' : 'fluktuasi tegangan cukup tinggi';

  const classification = (t.performance_class as PerformanceClass) || 'Optimal';
  const conditionPhrase =
    classification === 'Optimal'
      ? 'beroperasi dalam kondisi normal dan optimal'
      : classification === 'Inefficient'
      ? 'menunjukkan indikasi efisiensi konversi yang lebih rendah dari ekspektasi'
      : classification === 'Anomaly'
      ? 'mencatat indikasi anomali parameter yang memerlukan verifikasi'
      : 'dalam pemantauan data awal';

  const summaryId = `Turbin ${t.turbine_code} ${conditionPhrase}. Kecepatan angin rata-rata selama 15 menit terakhir adalah ${avgWind.toFixed(1).replace('.', ',')} m/s (tren ${windTrendText}) dengan daya rata-rata ${avgPower.toFixed(1).replace('.', ',')} W (${nominalPct.toFixed(1).replace('.', ',')}% dari kapasitas nominal ${t.nominal_capacity_w} W). Daya keluaran menunjukkan tren ${powerTrendText}, dengan ${voltageStability}.`;

  const recommendations: string[] = [];
  if (classification === 'Anomaly') {
    recommendations.push('Lakukan pemeriksaan log anomali terbaru dan verifikasi pembacaan sensor sebelum menyimpulkan kerusakan komponen.');
  } else if (classification === 'Inefficient') {
    recommendations.push('Evaluasi hubungan kecepatan angin terhadap daya (power curve) serta periksa kondisi mekanis rotor atau beban kontroler.');
  } else {
    recommendations.push('Pertahankan jadwal inspeksi berkala dan perekaman data untuk validasi kurva daya CITA ITB.');
  }
  if (voltageCv >= 18) {
    recommendations.push('Pantau kestabilan rectifier/MPPT karena variabilitas tegangan melebihi 18%.');
  }

  return {
    turbine_id: t.id,
    turbine_code: t.turbine_code,
    turbine_name: t.name,
    classification,
    summary_id: summaryId,
    recommendations,
    metrics: {
      sample_count: sampleCount,
      avg_wind_speed: Number(avgWind.toFixed(2)),
      avg_power: Number(avgPower.toFixed(2)),
      avg_voltage: Number(avgVoltage.toFixed(2)),
      voltage_cv_pct: Number(voltageCv.toFixed(2)),
      nominal_load_pct: Number(nominalPct.toFixed(2)),
      avg_cp: s.avg_cp ? Number(Number(s.avg_cp).toFixed(4)) : null,
    },
  };
}
