import { Router, Request, Response } from 'express';
import { query } from '../config/database';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';
import { demoSimulator } from '../services/demoSimulator';

const router = Router();

interface WeatherReadingRow {
  recorded_at: string;
  topic: string | null;
  wind_speed: number | null;
  temperature: number | null;
  humidity: number | null;
  pressure: number | null;
  wind_dir_raw: string | null;
  rainfall_raw: string | null;
  noise_raw: string | null;
  wind_station_raw: string | null;
}

interface SangiangSample {
  recorded_at: string;
  wind_speed: number | null;
  wind_gust: number | null;
  wind_direction_deg: number | null;
  temperature: number | null;
  humidity: number | null;
  pressure_hpa: number | null;
  dew_point_c: number | null;
  heat_index_c: number | null;
  rainfall_mm: number | null;
  rain_rate_mmh: number | null;
  solar_radiation_wm2: number | null;
  uv_index: number | null;
}

const COMPASS_SECTORS = [
  { code: 'U', label: 'Utara (N)', min: 337.5, max: 360 },
  { code: 'TL', label: 'Timur Laut (NE)', min: 22.5, max: 67.5 },
  { code: 'T', label: 'Timur (E)', min: 67.5, max: 112.5 },
  { code: 'TG', label: 'Tenggara (SE)', min: 112.5, max: 157.5 },
  { code: 'S', label: 'Selatan (S)', min: 157.5, max: 202.5 },
  { code: 'BD', label: 'Barat Daya (SW)', min: 202.5, max: 247.5 },
  { code: 'B', label: 'Barat (W)', min: 247.5, max: 292.5 },
  { code: 'BL', label: 'Barat Laut (NW)', min: 292.5, max: 337.5 },
];

function degToCompass(deg: number | null): { code: string; label: string } {
  if (deg === null || !Number.isFinite(deg)) return { code: '—', label: 'Tidak Tersedia' };
  const norm = ((deg % 360) + 360) % 360;
  if (norm >= 337.5 || norm < 22.5) return COMPASS_SECTORS[0];
  for (let i = 1; i < COMPASS_SECTORS.length; i++) {
    if (norm >= COMPASS_SECTORS[i].min && norm < COMPASS_SECTORS[i].max) {
      return COMPASS_SECTORS[i];
    }
  }
  return COMPASS_SECTORS[0];
}

function getBeaufort(windMs: number | null): { scale: number; label: string } {
  if (windMs === null || !Number.isFinite(windMs)) return { scale: 0, label: 'Tidak Tersedia' };
  if (windMs < 0.3) return { scale: 0, label: 'Tenang (Calm)' };
  if (windMs < 1.6) return { scale: 1, label: 'Udara Lemah (Light Air)' };
  if (windMs < 3.4) return { scale: 2, label: 'Angin Sepoi Lemah (Light Breeze)' };
  if (windMs < 5.5) return { scale: 3, label: 'Angin Sepoi (Gentle Breeze)' };
  if (windMs < 8.0) return { scale: 4, label: 'Angin Sedang (Moderate Breeze)' };
  if (windMs < 10.8) return { scale: 5, label: 'Angin Segar (Fresh Breeze)' };
  if (windMs < 13.9) return { scale: 6, label: 'Angin Kuat (Strong Breeze)' };
  if (windMs < 17.2) return { scale: 7, label: 'Angin Sangat Kuat (Near Gale)' };
  return { scale: 8, label: 'Angin Kencang (Gale+)' };
}

function toNum(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function calcStats(values: number[]) {
  if (values.length === 0) return { min: null, avg: null, max: null, count: 0 };
  let min = values[0];
  let max = values[0];
  let sum = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return {
    min: Number(min.toFixed(2)),
    avg: Number((sum / values.length).toFixed(2)),
    max: Number(max.toFixed(2)),
    count: values.length,
  };
}

function calcDewPoint(tempC: number | null, rh: number | null): number | null {
  if (tempC === null || rh === null || rh <= 0) return null;
  const a = 17.27;
  const b = 237.7;
  const alpha = (a * tempC) / (b + tempC) + Math.log(Math.min(rh, 100) / 100);
  return Number(((b * alpha) / (a - alpha)).toFixed(2));
}

function calcAirDensity(tempC: number | null, rh: number | null, pressureHpa: number | null): number {
  const t = tempC ?? 25;
  const pPa = (pressureHpa ?? 1013.25) * 100;
  const tK = t + 273.15;
  const pSat = 610.78 * Math.exp((17.27 * t) / (t + 237.3));
  const pV = ((rh ?? 70) / 100) * pSat;
  const pD = Math.max(pPa - pV, 0);
  const rho = pD / (287.058 * tK) + pV / (461.495 * tK);
  return Number(rho.toFixed(4));
}

function getWindPotentialClass(avgWind: number): string {
  if (avgWind >= 7.0) return 'Sangat Potensial (Kelas 4+)';
  if (avgWind >= 5.0) return 'Potensial Baik (Kelas 3)';
  if (avgWind >= 3.0) return 'Potensial Moderat (Kelas 2)';
  if (avgWind >= 2.0) return 'Rendah — Mendekati Cut-in';
  return 'Sangat Rendah (Di bawah Cut-in)';
}

function getRainfallCategory(rainMm: number | null): string {
  if (rainMm === null) return 'Tidak Tersedia';
  if (rainMm <= 0.1) return 'Cerah / Kering';
  if (rainMm < 5) return 'Hujan Ringan';
  if (rainMm < 20) return 'Hujan Sedang';
  return 'Hujan Lebat / Akumulasi Tinggi';
}

function getUvCategory(uvi: number | null): string {
  if (uvi === null) return 'Tidak Tersedia';
  if (uvi <= 2) return 'Rendah';
  if (uvi <= 5) return 'Sedang';
  if (uvi <= 7) return 'Tinggi';
  if (uvi <= 10) return 'Sangat Tinggi';
  return 'Ekstrem';
}

// ==============================================================================
// Server-side private collector for Weather Station Pulau Sangiang
// (Upstream endpoint & device ID strictly hidden on backend)
// ==============================================================================
const sangiangHistory: SangiangSample[] = [];
let sangiangLastFetchMs = 0;
let sangiangLatest: SangiangSample | null = null;
let sangiangDailyStats: Record<string, unknown> | null = null;

function extractStatVal(stats: Record<string, unknown> | null, key: string): number | null {
  if (!stats || !(key in stats)) return null;
  const entry = stats[key];
  if (Array.isArray(entry) && entry.length >= 2) return toNum(entry[1]);
  return toNum(entry);
}

async function fetchSangiangWeather(force = false): Promise<void> {
  const deviceId = env.sangiangWsDeviceId;
  if (!deviceId) return;
  const now = Date.now();
  if (!force && now - sangiangLastFetchMs < 30_000 && sangiangLatest) return;

  sangiangLastFetchMs = now;
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };

  try {
    const [valRes, statRes] = await Promise.all([
      fetch(`https://app.weathercloud.net/device/values?code=${encodeURIComponent(deviceId)}`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://app.weathercloud.net/device/stats?code=${encodeURIComponent(deviceId)}&type=day`, {
        headers,
        signal: AbortSignal.timeout(8000),
      }).catch(() => null),
    ]);

    if (valRes.ok) {
      const raw = (await valRes.json()) as Record<string, unknown>;
      const epochSec = toNum(raw.epoch);
      const recordedAt = epochSec ? new Date(epochSec * 1000).toISOString() : new Date().toISOString();
      const sample: SangiangSample = {
        recorded_at: recordedAt,
        wind_speed: toNum(raw.wspd ?? raw.wspdavg),
        wind_gust: toNum(raw.wspdhi),
        wind_direction_deg: toNum(raw.wdir ?? raw.wdiravg),
        temperature: toNum(raw.temp),
        humidity: toNum(raw.hum),
        pressure_hpa: toNum(raw.bar),
        dew_point_c: toNum(raw.dew),
        heat_index_c: toNum(raw.heat),
        rainfall_mm: toNum(raw.rain),
        rain_rate_mmh: toNum(raw.rainrate),
        solar_radiation_wm2: toNum(raw.solarrad),
        uv_index: toNum(raw.uvi),
      };
      sangiangLatest = sample;

      const lastHist = sangiangHistory[sangiangHistory.length - 1];
      if (!lastHist || lastHist.recorded_at !== sample.recorded_at) {
        sangiangHistory.push(sample);
        if (sangiangHistory.length > 720) sangiangHistory.shift();
      }
    }

    if (statRes && statRes.ok) {
      sangiangDailyStats = (await statRes.json()) as Record<string, unknown>;
    }
  } catch (err) {
    console.warn('[Weather] Sangiang station sync warning:', (err as Error).message);
  }
}

// Background sync every 60 seconds so Sangiang builds up trend & wind rose data continuously
if (env.sangiangWsDeviceId) {
  fetchSangiangWeather(true).catch(() => {});
  setInterval(() => {
    fetchSangiangWeather(true).catch(() => {});
  }, 60_000);
}

async function buildSangiangOverview(minutes: number) {
  await fetchSangiangWeather(false);

  const cur = sangiangLatest;
  const cutoffMs = Date.now() - minutes * 60_000;
  const filtered = sangiangHistory.filter((s) => new Date(s.recorded_at).getTime() >= cutoffMs);
  const seriesSource = filtered.length > 0 ? filtered : cur ? [cur] : [];

  const sectorCounts: Record<string, { count: number; windSum: number; windCount: number }> = {};
  for (const s of COMPASS_SECTORS) {
    sectorCounts[s.code] = { count: 0, windSum: 0, windCount: 0 };
  }

  const allWind: number[] = [];
  const allTemp: number[] = [];
  const allHum: number[] = [];
  const allRain: number[] = [];
  const allBar: number[] = [];
  const allSolar: number[] = [];

  for (const s of seriesSource) {
    if (s.wind_speed !== null) allWind.push(s.wind_speed);
    if (s.temperature !== null) allTemp.push(s.temperature);
    if (s.humidity !== null) allHum.push(s.humidity);
    if (s.rainfall_mm !== null) allRain.push(s.rainfall_mm);
    if (s.pressure_hpa !== null) allBar.push(s.pressure_hpa);
    if (s.solar_radiation_wm2 !== null) allSolar.push(s.solar_radiation_wm2);

    if (s.wind_direction_deg !== null) {
      const sec = degToCompass(s.wind_direction_deg);
      if (sectorCounts[sec.code]) {
        sectorCounts[sec.code].count += 1;
        if (s.wind_speed !== null) {
          sectorCounts[sec.code].windSum += s.wind_speed;
          sectorCounts[sec.code].windCount += 1;
        }
      }
    }
  }

  const totalDirSamples = Object.values(sectorCounts).reduce((s, c) => s + c.count, 0);
  const windRose = COMPASS_SECTORS.map((s) => {
    const item = sectorCounts[s.code];
    return {
      sector: s.code,
      label: s.label,
      count: item.count,
      percentage: totalDirSamples > 0 ? Number(((item.count / totalDirSamples) * 100).toFixed(1)) : 0,
      avg_wind_speed: item.windCount > 0 ? Number((item.windSum / item.windCount).toFixed(2)) : 0,
    };
  });

  const dominantSector =
    [...windRose].sort((a, b) => b.count - a.count)[0] || {
      sector: '—',
      label: 'Tidak Tersedia',
      count: 0,
      percentage: 0,
      avg_wind_speed: 0,
    };

  const st = sangiangDailyStats;
  const windStats = calcStats(allWind);
  const tempStats = calcStats(allTemp);
  const humStats = calcStats(allHum);
  const rainStats = calcStats(allRain);
  const barStats = calcStats(allBar);
  const solarStats = calcStats(allSolar);

  // Perkaya statistik harian dengan min/max harian stasiun
  const dailyTempMin = extractStatVal(st, 'temp_day_min') ?? tempStats.min;
  const dailyTempMax = extractStatVal(st, 'temp_day_max') ?? tempStats.max;
  const dailyHumMin = extractStatVal(st, 'hum_day_min') ?? humStats.min;
  const dailyHumMax = extractStatVal(st, 'hum_day_max') ?? humStats.max;
  const dailyBarMin = extractStatVal(st, 'bar_day_min') ?? barStats.min;
  const dailyBarMax = extractStatVal(st, 'bar_day_max') ?? barStats.max;
  const dailyWindMax = extractStatVal(st, 'wspdhi_day_max') ?? extractStatVal(st, 'wspd_day_max') ?? windStats.max;
  const dailySolarMax = extractStatVal(st, 'solarrad_day_max') ?? solarStats.max;

  const currentTemp = cur?.temperature ?? null;
  const currentHum = cur?.humidity ?? null;
  const currentBar = cur?.pressure_hpa ?? null;
  const currentWind = cur?.wind_speed ?? null;
  const currentGust = cur?.wind_gust ?? null;
  const currentDir = cur?.wind_direction_deg ?? null;
  const currentRain = cur?.rainfall_mm ?? null;
  const currentSolar = cur?.solar_radiation_wm2 ?? null;
  const currentUv = cur?.uv_index ?? null;
  const dewPoint = cur?.dew_point_c ?? calcDewPoint(currentTemp, currentHum);
  const airDensity = calcAirDensity(currentTemp, currentHum, currentBar);

  const avgWindForPower = windStats.avg ?? currentWind ?? 0;
  const maxWindForPower = Math.max(dailyWindMax ?? 0, currentGust ?? 0, windStats.max ?? 0);
  const windPowerDensityAvg = Number((0.5 * airDensity * Math.pow(avgWindForPower, 3)).toFixed(2));
  const windPowerDensityPeak = Number((0.5 * airDensity * Math.pow(maxWindForPower, 3)).toFixed(2));
  const windPotentialClass = getWindPotentialClass(avgWindForPower);
  const compassNow = degToCompass(currentDir);
  const beaufortNow = getBeaufort(currentWind);
  const rainfallCategory = getRainfallCategory(currentRain);
  const uvCategory = getUvCategory(currentUv);

  const isOnline = cur?.recorded_at ? Date.now() - new Date(cur.recorded_at).getTime() <= 30 * 60_000 : false;

  const recommendations: string[] = [];
  if (avgWindForPower >= 2.5) {
    recommendations.push(
      `Kecepatan angin Pulau Sangiang (${avgWindForPower.toFixed(2)} m/s, gust ${currentGust ?? '—'} m/s) dengan Wind Power Density ${windPowerDensityAvg} W/m² berada pada zona produktif untuk turbin WTB01SHG–WTB03SHG.`
    );
  } else {
    recommendations.push(
      `Kecepatan angin Pulau Sangiang (${avgWindForPower.toFixed(2)} m/s) sedang berada di bawah ambang cut-in (2,5 m/s); daya keluaran turbin cenderung rendah.`
    );
  }
  if (dominantSector.count > 0) {
    recommendations.push(
      `Arah angin dominan berasal dari ${dominantSector.label} (${Math.round(currentDir ?? 0)}°); pantau orientasi yaw turbin Sangiang terhadap angin pesisir.`
    );
  }
  if ((currentHum ?? 0) >= 75 || (currentRain ?? 0) > 5) {
    recommendations.push(
      'Lingkungan pesisir dengan kelembapan/curah hujan cukup tinggi; lakukan inspeksi berkala terhadap korosi garam pada konektor, bearing, dan panel kontrol.'
    );
  }
  if ((currentBar ?? 1013) < 1005) {
    recommendations.push(
      `Tekanan barometrik relatif rendah (${currentBar} hPa) yang dapat mengindikasikan potensi peningkatan kecepatan angin atau hujan lokal.`
    );
  }

  const summaryTextId =
    `Stasiun Cuaca Pulau Sangiang mencatat kecepatan angin terkini ${currentWind !== null ? currentWind.toFixed(2) : '—'} m/s ` +
    `(hembusan maks. ${currentGust !== null ? currentGust.toFixed(1) : '—'} m/s, ${beaufortNow.label}) dari arah ${compassNow.label}` +
    `${currentDir !== null ? ` (${Math.round(currentDir)}°)` : ''}. ` +
    `Densitas udara aktual berdasarkan tekanan ${currentBar ?? '—'} hPa dan suhu ${currentTemp ?? '—'} °C adalah ${airDensity} kg/m³, ` +
    `menghasilkan Wind Power Density rata-rata ${windPowerDensityAvg} W/m² (${windPotentialClass}). ` +
    `Kelembapan ${currentHum ?? '—'}%, curah hujan harian ${currentRain ?? '—'} mm (${rainfallCategory}), dan radiasi matahari ${currentSolar ?? '—'} W/m² (UV ${currentUv ?? '—'} — ${uvCategory}).`;

  return {
    station: {
      id: 'sangiang',
      code: 'WS01SHG',
      name: 'Weather Station Pulau Sangiang',
      location: 'Pulau Sangiang, Banten',
      is_online: isOnline,
      last_seen_at: cur?.recorded_at ?? null,
    },
    available_stations: [
      { id: 'cita', name: 'CITA ITB — Bandung' },
      { id: 'sangiang', name: 'Pulau Sangiang — Banten' },
    ],
    window_minutes: minutes,
    current: {
      wind_speed: currentWind,
      wind_gust: currentGust,
      wind_direction_deg: currentDir,
      wind_compass: compassNow,
      beaufort: beaufortNow,
      temperature: currentTemp,
      humidity: currentHum,
      pressure_hpa: currentBar,
      heat_index_c: cur?.heat_index_c ?? null,
      rainfall_mm: currentRain,
      rain_rate_mmh: cur?.rain_rate_mmh ?? null,
      rainfall_category: rainfallCategory,
      noise_db: null,
      noise_category: null,
      solar_radiation_wm2: currentSolar,
      uv_index: currentUv,
      uv_category: uvCategory,
      dew_point_c: dewPoint,
      air_density_kg_m3: airDensity,
    },
    statistics: {
      wind_speed: { ...windStats, max: dailyWindMax },
      temperature: { ...tempStats, min: dailyTempMin, max: dailyTempMax },
      humidity: { ...humStats, min: dailyHumMin, max: dailyHumMax },
      rainfall_mm: rainStats,
      pressure_hpa: { ...barStats, min: dailyBarMin, max: dailyBarMax },
      solar_radiation_wm2: { ...solarStats, max: dailySolarMax },
      noise_db: { min: null, avg: null, max: null, count: 0 },
    },
    analysis: {
      dominant_direction: dominantSector,
      wind_power_density_avg_wm2: windPowerDensityAvg,
      wind_power_density_peak_wm2: windPowerDensityPeak,
      wind_potential_class: windPotentialClass,
      air_density_kg_m3: airDensity,
      dew_point_c: dewPoint,
      summary_text_id: summaryTextId,
      recommendations,
    },
    wind_rose: windRose,
    series: seriesSource.map((s) => ({
      recorded_at: s.recorded_at,
      wind_speed: s.wind_speed,
      wind_direction_deg: s.wind_direction_deg,
      temperature: s.temperature,
      humidity: s.humidity,
      rainfall_mm: s.rainfall_mm,
      noise_db: null,
      pressure_hpa: s.pressure_hpa,
      solar_radiation_wm2: s.solar_radiation_wm2,
    })),
  };
}

router.get('/overview', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;
  const isDemo = demoSimulator.isEnabled();
  const stationParam = String(req.query.station || 'cita').toLowerCase();

  let minutes = Number(req.query.minutes || 60);
  if (!Number.isFinite(minutes) || minutes < 5) minutes = 60;
  if (user.role === 'guest') {
    minutes = Math.min(minutes, 15);
  } else {
    minutes = Math.min(minutes, 10080);
  }

  if (stationParam === 'sangiang') {
    const payload = await buildSangiangOverview(minutes);
    res.json(payload);
    return;
  }

  // Default: Weather Station CITA ITB (Bandung)
  const latestRes = await query<{
    metric: string;
    val: string | null;
    recorded_at: string;
  }>(
    `WITH latest_topics AS (
       SELECT DISTINCT ON (raw_payload->>'topic')
         raw_payload->>'topic' AS topic,
         recorded_at,
         wind_speed,
         temperature,
         humidity,
         pressure,
         raw_payload
       FROM sensor_readings
       WHERE is_demo = $1
         AND raw_payload->>'topic' IN (
           'TurbinAngin/windspeedstation',
           'TurbinAngin/winddirdeg',
           'TurbinAngin/temperature',
           'TurbinAngin/humidity',
           'TurbinAngin/rainfall',
           'TurbinAngin/noise'
         )
       ORDER BY raw_payload->>'topic', recorded_at DESC
     )
     SELECT topic AS metric,
            COALESCE(
              raw_payload->>'wind_speed',
              raw_payload->>'wind_speed_station',
              raw_payload->>'wind_direction_deg',
              raw_payload->>'temperature',
              raw_payload->>'humidity',
              raw_payload->>'rainfall_mm',
              raw_payload->>'noise_db',
              wind_speed::text,
              temperature::text,
              humidity::text
            ) AS val,
            recorded_at
     FROM latest_topics`,
    [isDemo]
  );

  const latestMap = new Map<string, { value: number | null; recorded_at: string }>();
  let latestSeenAt: string | null = null;
  for (const row of latestRes.rows) {
    latestMap.set(row.metric, { value: toNum(row.val), recorded_at: row.recorded_at });
    if (!latestSeenAt || new Date(row.recorded_at) > new Date(latestSeenAt)) {
      latestSeenAt = row.recorded_at;
    }
  }

  const currentWind = latestMap.get('TurbinAngin/windspeedstation')?.value ?? null;
  const currentWindDir = latestMap.get('TurbinAngin/winddirdeg')?.value ?? null;
  const currentTemp = latestMap.get('TurbinAngin/temperature')?.value ?? null;
  const currentHumidity = latestMap.get('TurbinAngin/humidity')?.value ?? null;
  const currentRainfall = latestMap.get('TurbinAngin/rainfall')?.value ?? null;
  const currentNoise = latestMap.get('TurbinAngin/noise')?.value ?? null;

  const isOnline = latestSeenAt ? Date.now() - new Date(latestSeenAt).getTime() <= 120_000 : false;

  const bucketSec = minutes <= 15 ? 15 : minutes <= 60 ? 60 : minutes <= 360 ? 300 : minutes <= 1440 ? 900 : 3600;

  const seriesRes = await query<WeatherReadingRow>(
    `SELECT to_timestamp(floor(extract(epoch from recorded_at) / ${bucketSec}) * ${bucketSec}) AT TIME ZONE 'UTC' AS recorded_at,
            raw_payload->>'topic' AS topic,
            AVG(wind_speed)::float AS wind_speed,
            AVG(temperature)::float AS temperature,
            AVG(humidity)::float AS humidity,
            AVG(pressure)::float AS pressure,
            AVG(NULLIF(raw_payload->>'wind_direction_deg', '')::float)::text AS wind_dir_raw,
            AVG(NULLIF(raw_payload->>'rainfall_mm', '')::float)::text AS rainfall_raw,
            AVG(NULLIF(raw_payload->>'noise_db', '')::float)::text AS noise_raw,
            AVG(NULLIF(COALESCE(raw_payload->>'wind_speed', raw_payload->>'wind_speed_station'), '')::float)::text AS wind_station_raw
     FROM sensor_readings
     WHERE is_demo = $1
       AND recorded_at >= NOW() - ($2 || ' minutes')::interval
       AND raw_payload->>'topic' IN (
         'TurbinAngin/windspeedstation',
         'TurbinAngin/winddirdeg',
         'TurbinAngin/temperature',
         'TurbinAngin/humidity',
         'TurbinAngin/rainfall',
         'TurbinAngin/noise'
       )
     GROUP BY 1, 2
     ORDER BY 1 ASC
     LIMIT 6000`,
    [isDemo, String(minutes)]
  );
  const buckets = new Map<
    number,
    {
      ts: number;
      wind: number[];
      dir: number[];
      temp: number[];
      hum: number[];
      rain: number[];
      noise: number[];
    }
  >();

  const allWind: number[] = [];
  const allTemp: number[] = [];
  const allHum: number[] = [];
  const allRain: number[] = [];
  const allNoise: number[] = [];

  const sectorCounts: Record<string, { count: number; windSum: number; windCount: number }> = {};
  for (const s of COMPASS_SECTORS) {
    sectorCounts[s.code] = { count: 0, windSum: 0, windCount: 0 };
  }
  let lastWindForRose: number | null = currentWind;

  for (const r of seriesRes.rows) {
    const ms = new Date(r.recorded_at).getTime();
    const bucketKey = Math.floor(ms / (bucketSec * 1000)) * bucketSec * 1000;
    let b = buckets.get(bucketKey);
    if (!b) {
      b = { ts: bucketKey, wind: [], dir: [], temp: [], hum: [], rain: [], noise: [] };
      buckets.set(bucketKey, b);
    }

    if (r.topic === 'TurbinAngin/windspeedstation') {
      const v = r.wind_speed ?? toNum(r.wind_station_raw);
      if (v !== null) {
        b.wind.push(v);
        allWind.push(v);
        lastWindForRose = v;
      }
    } else if (r.topic === 'TurbinAngin/winddirdeg') {
      const v = toNum(r.wind_dir_raw);
      if (v !== null) {
        b.dir.push(v);
        const sec = degToCompass(v);
        if (sectorCounts[sec.code]) {
          sectorCounts[sec.code].count += 1;
          if (lastWindForRose !== null) {
            sectorCounts[sec.code].windSum += lastWindForRose;
            sectorCounts[sec.code].windCount += 1;
          }
        }
      }
    } else if (r.topic === 'TurbinAngin/temperature') {
      const v = r.temperature;
      if (v !== null) {
        b.temp.push(v);
        allTemp.push(v);
      }
    } else if (r.topic === 'TurbinAngin/humidity') {
      const v = r.humidity;
      if (v !== null) {
        b.hum.push(v);
        allHum.push(v);
      }
    } else if (r.topic === 'TurbinAngin/rainfall') {
      const v = toNum(r.rainfall_raw);
      if (v !== null) {
        b.rain.push(v);
        allRain.push(v);
      }
    } else if (r.topic === 'TurbinAngin/noise') {
      const v = toNum(r.noise_raw);
      if (v !== null) {
        b.noise.push(v);
        allNoise.push(v);
      }
    }
  }

  const avgArr = (arr: number[]) =>
    arr.length > 0 ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;

  const series = Array.from(buckets.values())
    .sort((a, b) => a.ts - b.ts)
    .map((b) => ({
      recorded_at: new Date(b.ts).toISOString(),
      wind_speed: avgArr(b.wind),
      wind_direction_deg: avgArr(b.dir),
      temperature: avgArr(b.temp),
      humidity: avgArr(b.hum),
      rainfall_mm: avgArr(b.rain),
      noise_db: avgArr(b.noise),
      pressure_hpa: null,
      solar_radiation_wm2: null,
    }));

  const totalDirSamples = Object.values(sectorCounts).reduce((s, c) => s + c.count, 0);
  const windRose = COMPASS_SECTORS.map((s) => {
    const item = sectorCounts[s.code];
    return {
      sector: s.code,
      label: s.label,
      count: item.count,
      percentage: totalDirSamples > 0 ? Number(((item.count / totalDirSamples) * 100).toFixed(1)) : 0,
      avg_wind_speed: item.windCount > 0 ? Number((item.windSum / item.windCount).toFixed(2)) : 0,
    };
  });

  const dominantSector =
    [...windRose].sort((a, b) => b.count - a.count)[0] || {
      sector: '—',
      label: 'Tidak Tersedia',
      count: 0,
      percentage: 0,
      avg_wind_speed: 0,
    };

  const windStats = calcStats(allWind);
  const tempStats = calcStats(allTemp);
  const humStats = calcStats(allHum);
  const rainStats = calcStats(allRain);
  const noiseStats = calcStats(allNoise);

  const airDensity = calcAirDensity(currentTemp ?? tempStats.avg, currentHumidity ?? humStats.avg, null);
  const dewPoint = calcDewPoint(currentTemp ?? tempStats.avg, currentHumidity ?? humStats.avg);
  const avgWindForPower = windStats.avg ?? currentWind ?? 0;
  const maxWindForPower = windStats.max ?? currentWind ?? 0;
  const windPowerDensityAvg = Number((0.5 * airDensity * Math.pow(avgWindForPower, 3)).toFixed(2));
  const windPowerDensityPeak = Number((0.5 * airDensity * Math.pow(maxWindForPower, 3)).toFixed(2));
  const windPotentialClass = getWindPotentialClass(avgWindForPower);

  const noiseCategory =
    currentNoise === null
      ? 'Tidak Tersedia'
      : currentNoise < 50
      ? 'Tenang'
      : currentNoise < 70
      ? 'Normal Lingkungan'
      : currentNoise < 85
      ? 'Cukup Bising'
      : 'Tinggi / Bising';

  const rainfallCategory = getRainfallCategory(currentRainfall);
  const compassNow = degToCompass(currentWindDir);
  const beaufortNow = getBeaufort(currentWind);

  const recommendations: string[] = [];
  if (avgWindForPower < 2.5) {
    recommendations.push(
      `Kecepatan angin rata-rata (${avgWindForPower.toFixed(2)} m/s) berada di bawah ambang cut-in umum turbin kecil (2,5 m/s), sehingga produksi listrik turbin cenderung minimum.`
    );
  } else {
    recommendations.push(
      `Kecepatan angin rata-rata (${avgWindForPower.toFixed(2)} m/s) dengan Wind Power Density ${windPowerDensityAvg} W/m² mendukung pembangkitan daya turbin angin.`
    );
  }
  if (dominantSector.count > 0) {
    recommendations.push(
      `Arah angin dominan berasal dari ${dominantSector.label} (${dominantSector.percentage}% sampel); pastikan mekanisme yaw turbin dapat merespons sektor ini secara optimal.`
    );
  }
  if ((currentHumidity ?? 0) >= 80 || (currentRainfall ?? 0) > 5) {
    recommendations.push(
      'Kelembapan/curah hujan terukur cukup tinggi; pastikan proteksi IP enclosure sensor, konektor generator, dan penangkal petir dalam kondisi baik.'
    );
  }
  if ((currentNoise ?? 0) >= 75) {
    recommendations.push(
      `Tingkat kebisingan terukur (${currentNoise} dB) relatif tinggi; verifikasi apakah berasal dari lingkungan sekitar atau getaran mekanis turbin.`
    );
  }

  const summaryTextId =
    `Stasiun cuaca CITA ITB mencatat kecepatan angin terkini ${currentWind !== null ? currentWind.toFixed(2) : '—'} m/s ` +
    `(${beaufortNow.label}) dari arah ${compassNow.label}` +
    `${currentWindDir !== null ? ` (${Math.round(currentWindDir)}°)` : ''}. ` +
    `Selama ${minutes >= 60 ? `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1)} jam` : `${minutes} menit`} terakhir, ` +
    `rerata kecepatan angin adalah ${windStats.avg ?? '—'} m/s (maks. ${windStats.max ?? '—'} m/s) ` +
    `dengan densitas udara terhitung ${airDensity} kg/m³ dan Wind Power Density rata-rata ${windPowerDensityAvg} W/m² (${windPotentialClass}). ` +
    `Suhu lingkungan ${currentTemp !== null ? `${currentTemp.toFixed(1)} °C` : '—'}, kelembapan ${currentHumidity !== null ? `${currentHumidity.toFixed(1)}%` : '—'}, ` +
    `dan tingkat kebisingan ${currentNoise !== null ? `${currentNoise.toFixed(1)} dB (${noiseCategory})` : '—'}.`;

  res.json({
    station: {
      id: 'cita',
      code: 'WS-CITA-01',
      name: 'Weather Station CITA ITB',
      location: 'CITA ITB, Bandung, Jawa Barat',
      is_online: isOnline,
      last_seen_at: latestSeenAt,
    },
    available_stations: [
      { id: 'cita', name: 'CITA ITB — Bandung' },
      { id: 'sangiang', name: 'Pulau Sangiang — Banten' },
    ],
    window_minutes: minutes,
    current: {
      wind_speed: currentWind,
      wind_gust: null,
      wind_direction_deg: currentWindDir,
      wind_compass: compassNow,
      beaufort: beaufortNow,
      temperature: currentTemp,
      humidity: currentHumidity,
      pressure_hpa: null,
      heat_index_c: null,
      rainfall_mm: currentRainfall,
      rain_rate_mmh: null,
      rainfall_category: rainfallCategory,
      noise_db: currentNoise,
      noise_category: noiseCategory,
      solar_radiation_wm2: null,
      uv_index: null,
      uv_category: null,
      dew_point_c: dewPoint,
      air_density_kg_m3: airDensity,
    },
    statistics: {
      wind_speed: windStats,
      temperature: tempStats,
      humidity: humStats,
      rainfall_mm: rainStats,
      pressure_hpa: { min: null, avg: null, max: null, count: 0 },
      solar_radiation_wm2: { min: null, avg: null, max: null, count: 0 },
      noise_db: noiseStats,
    },
    analysis: {
      dominant_direction: dominantSector,
      wind_power_density_avg_wm2: windPowerDensityAvg,
      wind_power_density_peak_wm2: windPowerDensityPeak,
      wind_potential_class: windPotentialClass,
      air_density_kg_m3: airDensity,
      dew_point_c: dewPoint,
      summary_text_id: summaryTextId,
      recommendations,
    },
    wind_rose: windRose,
    series,
  });
});

export default router;
