import { query } from '../config/database';
import { ingestTelemetry } from './telemetryIngestService';
import { wsHub } from './websocketService';
import { createNotification } from './notificationService';

interface DemoTurbineState {
  windBase: number;
  phase: number;
  tempBase: number;
  humidityBase: number;
  pressureBase: number;
}

/**
 * Demo Mode Simulator — Menghasilkan data fisika yang realistis & saling berkaitan:
 * - Pwind = 0.5 * rho * A * v^3
 * - Pelectrical = Pwind * Cp(v) (dibatasi kapasitas nominal)
 * - P = V * I (dengan V proporsional terhadap RPM, dan I = P / V)
 * Data dipisahkan melalui flag is_demo = true agar tidak bercampur dengan data penelitian aktual.
 */
class DemoSimulatorService {
  private timer: NodeJS.Timeout | null = null;
  private offlineCheckTimer: NodeJS.Timeout | null = null;
  private enabled = false;
  private intervalMs = 5000;
  private states = new Map<string, DemoTurbineState>();

  isEnabled(): boolean {
    return this.enabled;
  }

  async init(): Promise<void> {
    const res = await query<{ value: { enabled?: boolean; interval_ms?: number } }>(
      `SELECT value FROM system_settings WHERE key = 'demo_mode'`
    );
    const cfg = res.rows[0]?.value || { enabled: true, interval_ms: 5000 };
    this.intervalMs = Math.max(2000, Number(cfg.interval_ms || 5000));
    if (cfg.enabled) {
      await this.start();
    }
    this.startOfflineWatchdog();
  }

  async setEnabled(enabled: boolean, intervalMs?: number): Promise<void> {
    if (intervalMs) this.intervalMs = Math.max(2000, intervalMs);
    await query(
      `INSERT INTO system_settings (key, value, is_secret, description, updated_at)
       VALUES ('demo_mode', $1::jsonb, FALSE, 'Pengaturan mode simulasi pengembangan', NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify({ enabled, interval_ms: this.intervalMs })]
    );
    if (enabled) {
      await this.start();
    } else {
      this.stop();
    }
    wsHub.broadcastSystemEvent('demo_mode_changed', { enabled, interval_ms: this.intervalMs });
  }

  async start(): Promise<void> {
    this.stop();
    this.enabled = true;
    await this.tick();
    this.timer = setInterval(() => {
      this.tick().catch((err) => console.error('[DemoSimulator] Tick error:', err));
    }, this.intervalMs);
  }

  stop(): void {
    this.enabled = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tick(): Promise<void> {
    if (!this.enabled) return;

    const res = await query<{
      id: string;
      turbine_code: string;
      rotor_diameter_m: number;
      air_density_kg_m3: number;
      nominal_capacity_w: number;
      cut_in_wind_speed: number;
      rated_wind_speed: number;
      max_voltage_v: number;
      max_rpm: number;
    }>(
      `SELECT t.id, t.turbine_code, tc.rotor_diameter_m, tc.air_density_kg_m3,
              tc.nominal_capacity_w, tc.cut_in_wind_speed, tc.rated_wind_speed,
              tc.max_voltage_v, tc.max_rpm
       FROM turbines t
       JOIN turbine_configurations tc ON tc.turbine_id = t.id
       WHERE t.is_active = TRUE
       ORDER BY t.turbine_code ASC
       LIMIT 10`
    );

    const nowSec = Date.now() / 1000;

    for (let idx = 0; idx < res.rows.length; idx++) {
      const t = res.rows[idx];
      if (!this.states.has(t.id)) {
        this.states.set(t.id, {
          windBase: 4.2 + (idx % 5) * 1.15,
          phase: idx * 1.3,
          tempBase: 24 + (idx % 4) * 2.1,
          humidityBase: 68 + (idx % 5) * 3.5,
          pressureBase: 1008 + (idx % 3) * 2.5,
        });
      }
      const st = this.states.get(t.id)!;

      // Simulasikan 1 turbin offline sesekali (jika ada >= 5 turbin, turbin terakhir bisa standby/offline demonstrasi)
      if (res.rows.length >= 6 && idx === res.rows.length - 1 && Math.sin(nowSec / 90) > 0.7) {
        continue;
      }

      const gust = Math.sin(nowSec / 25 + st.phase) * 1.6 + Math.cos(nowSec / 11 + st.phase * 2) * 0.65;
      const noise = (Math.random() - 0.5) * 0.45;
      const windSpeed = Number(Math.max(1.2, st.windBase + gust + noise).toFixed(2));

      const area = (Math.PI * Math.pow(t.rotor_diameter_m, 2)) / 4;
      const pWind = 0.5 * t.air_density_kg_m3 * area * Math.pow(windSpeed, 3);

      // Kurva Cp realistis tergantung kecepatan angin (puncak ~0.37)
      let cp = 0;
      if (windSpeed >= t.cut_in_wind_speed) {
        const norm = Math.min((windSpeed - t.cut_in_wind_speed) / (t.rated_wind_speed - t.cut_in_wind_speed), 1.2);
        cp = Math.max(0.18, 0.39 * Math.sin(Math.min(norm, 1) * Math.PI * 0.65 + 0.35));
        // Simulasikan sesekali kondisi inefisiensi ringan pada turbin ke-3
        if (idx === 2 && Math.sin(nowSec / 60) > 0.55) {
          cp = 0.09;
        }
      }

      const rawPower = Math.min(pWind * cp, t.nominal_capacity_w * 1.05);
      const power = Number(Math.max(0, rawPower).toFixed(2));

      // RPM proporsional terhadap kecepatan angin & diameter rotor (Tip Speed Ratio ~5.5)
      const tsr = windSpeed >= t.cut_in_wind_speed ? 5.2 + (Math.random() - 0.5) * 0.3 : 1.0;
      const rpm = Number(
        Math.min(t.max_rpm * 0.96, (tsr * windSpeed * 60) / (Math.PI * t.rotor_diameter_m)).toFixed(1)
      );

      // Tegangan proporsional terhadap RPM, arus diturunkan dari P = V * I
      const voltage =
        power > 0
          ? Number(Math.min(t.max_voltage_v * 0.92, 22 + rpm * 0.48 + (Math.random() - 0.5) * 1.2).toFixed(2))
          : Number((12 + rpm * 0.15).toFixed(2));
      const current = power > 0 && voltage > 1 ? Number((power / voltage).toFixed(3)) : 0;
      const reconciledPower = Number((voltage * current).toFixed(2));

      const temperature = Number((st.tempBase + Math.sin(nowSec / 180 + st.phase) * 1.4).toFixed(1));
      const humidity = Number(
        Math.min(98, Math.max(40, st.humidityBase - Math.sin(nowSec / 180 + st.phase) * 3.2)).toFixed(1)
      );
      const pressure = Number((st.pressureBase + Math.cos(nowSec / 300) * 1.1).toFixed(1));

      await ingestTelemetry({
        turbine_id: t.turbine_code,
        timestamp: new Date().toISOString(),
        voltage,
        current,
        power: reconciledPower,
        wind_speed: windSpeed,
        rpm,
        temperature,
        humidity,
        pressure,
        status: 'online',
        source: 'demo_simulator',
        is_demo: true,
      });
    }
  }

  private startOfflineWatchdog(): void {
    if (this.offlineCheckTimer) clearInterval(this.offlineCheckTimer);
    this.offlineCheckTimer = setInterval(async () => {
      try {
        const res = await query<{ turbine_id: string; turbine_code: string; offline_timeout_sec: number }>(
          `UPDATE turbine_status ts
           SET connection_state = 'offline', performance_class = 'Offline', updated_at = NOW()
           FROM turbines t
           JOIN turbine_configurations tc ON tc.turbine_id = t.id
           WHERE ts.turbine_id = t.id
             AND ts.connection_state <> 'offline'
             AND ts.last_seen_at < NOW() - (tc.offline_timeout_sec || ' seconds')::interval
           RETURNING ts.turbine_id, t.turbine_code, tc.offline_timeout_sec`
        );

        for (const row of res.rows) {
          await createNotification({
            turbineId: row.turbine_id,
            severity: 'critical',
            category: 'turbine_offline',
            title: `Turbin Offline — ${row.turbine_code}`,
            message: `Tidak ada data diterima dari ${row.turbine_code} melebihi batas timeout ${row.offline_timeout_sec} detik.`,
            isDemo: this.enabled,
            dedupKey: `offline:${row.turbine_id}`,
          });
          wsHub.broadcastSystemEvent('turbine_offline', { turbine_id: row.turbine_id, turbine_code: row.turbine_code });
        }
      } catch (err) {
        console.error('[Watchdog] Offline check error:', err);
      }
    }, 15000);
  }
}

export const demoSimulator = new DemoSimulatorService();
