import mqtt, { MqttClient } from 'mqtt';
import { query } from '../config/database';
import { env } from '../config/env';
import { ingestTelemetry } from './telemetryIngestService';
import { createNotification } from './notificationService';
import { wsHub } from './websocketService';

export interface MqttConfigState {
  enabled: boolean;
  protocol: string;
  host: string;
  port: number;
  username: string;
  password: string;
  topic: string;
  qos: 0 | 1 | 2;
  tls_reject_unauthorized: boolean;
  payload_mapping: Record<string, string>;
}

function getNestedValue(obj: Record<string, unknown>, pathExpr: string): unknown {
  if (!pathExpr) return undefined;
  return pathExpr.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function toNum(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

class MqttService {
  private client: MqttClient | null = null;
  private connected = false;
  private lastMessageAt: string | null = null;
  private lastError: string | null = null;
  private currentConfig: MqttConfigState | null = null;

  getStatus() {
    return {
      connected: this.connected,
      enabled: this.currentConfig?.enabled ?? env.mqtt.enabled,
      host: this.currentConfig?.host ?? env.mqtt.host,
      port: this.currentConfig?.port ?? env.mqtt.port,
      protocol: this.currentConfig?.protocol ?? env.mqtt.protocol,
      topic: this.currentConfig?.topic ?? env.mqtt.topic,
      last_message_at: this.lastMessageAt,
      last_error: this.lastError,
    };
  }

  async loadConfigFromDb(): Promise<MqttConfigState> {
    const res = await query<{ key: string; value: Record<string, unknown> }>(
      `SELECT key, value FROM system_settings WHERE key IN ('mqtt_config', 'mqtt_secret')`
    );
    const map = new Map(res.rows.map((r) => [r.key, r.value]));
    const cfg = (map.get('mqtt_config') || {}) as Partial<MqttConfigState>;
    const secret = (map.get('mqtt_secret') || {}) as { password?: string };

    return {
      enabled: cfg.enabled ?? env.mqtt.enabled,
      protocol: cfg.protocol || env.mqtt.protocol,
      host: cfg.host || env.mqtt.host,
      port: Number(cfg.port || env.mqtt.port),
      username: cfg.username ?? env.mqtt.username,
      password: secret.password || env.mqtt.password,
      topic: cfg.topic || env.mqtt.topic,
      qos: (cfg.qos ?? env.mqtt.qos) as 0 | 1 | 2,
      tls_reject_unauthorized: cfg.tls_reject_unauthorized ?? env.mqtt.tlsRejectUnauthorized,
      payload_mapping: (cfg.payload_mapping as Record<string, string>) || {
        turbine_id: 'turbine_id',
        timestamp: 'timestamp',
        voltage: 'voltage',
        current: 'current',
        power: 'power',
        wind_speed: 'wind_speed',
        rpm: 'rpm',
        energy_kwh: 'energy_kwh',
        temperature: 'temperature',
        humidity: 'humidity',
        pressure: 'pressure',
        status: 'status',
      },
    };
  }

  async start(): Promise<void> {
    this.stop();
    const config = await this.loadConfigFromDb();
    this.currentConfig = config;

    if (!config.enabled || !config.host) {
      this.connected = false;
      return;
    }

    const url = `${config.protocol}://${config.host}:${config.port}`;
    this.client = mqtt.connect(url, {
      clientId: `kiansantang-cita-${Math.random().toString(16).slice(2, 10)}`,
      username: config.username || undefined,
      password: config.password || undefined,
      reconnectPeriod: 5000,
      connectTimeout: 10000,
      rejectUnauthorized: config.tls_reject_unauthorized,
      clean: true,
    });

    this.client.on('connect', () => {
      this.connected = true;
      this.lastError = null;
      const topics = config.topic.split(',').map((topic) => topic.trim()).filter(Boolean);
      console.log(`[MQTT] Connected to ${url}, subscribing to ${topics.join(', ')}`);
      for (const topic of topics) {
        this.client?.subscribe(topic, { qos: config.qos });
      }
      wsHub.broadcastSystemEvent('mqtt_status', this.getStatus());
    });

    this.client.on('reconnect', () => {
      wsHub.broadcastSystemEvent('mqtt_status', { ...this.getStatus(), reconnecting: true });
    });

    this.client.on('close', () => {
      if (this.connected) {
        this.connected = false;
        wsHub.broadcastSystemEvent('mqtt_status', this.getStatus());
        createNotification({
          severity: 'warning',
          category: 'mqtt_disconnected',
          title: 'Koneksi Broker MQTT Terputus',
          message: `Broker MQTT (${config.host}:${config.port}) terputus. Sistem mencoba reconnect otomatis.`,
          dedupKey: 'mqtt:disconnected',
        });
      }
    });

    this.client.on('error', (err) => {
      this.lastError = err.message;
      this.connected = false;
      console.warn('[MQTT] Connection warning:', err.message);
    });

    this.client.on('message', async (topic, messageBuffer) => {
      this.lastMessageAt = new Date().toISOString();
      try {
        const text = messageBuffer.toString('utf8');
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = {};
        }

        const topicPrefix = topic.includes('/') ? topic.split('/')[0] : topic;
        const leaf = topic.includes('/') ? topic.split('/').slice(1).join('/') : '';
        const m = config.payload_mapping;
        const rawTurbineId =
          getNestedValue(parsed, m.turbine_id || 'turbine_id') ||
          parsed.id ||
          (topicPrefix === 'TurbinAngin' ? 'T01' : topicPrefix);

        if (!rawTurbineId) return;

        const turbineId = String(rawTurbineId).trim();
        const isTurbine1 = turbineId === 'T01' || topicPrefix === 'TurbinAngin';

        const scalarKeyMap: Record<string, string> = {
          voltage: 'voltage',
          current: 'current',
          power: 'power',
          energy: 'energy_kwh',
          Windspeed: isTurbine1 ? 'wind_speed_arduino' : 'wind_speed',
          windspeedstation: isTurbine1 ? 'wind_speed' : 'wind_speed_station',
          winddirdeg: 'wind_direction_deg',
          temperature: 'temperature',
          humidity: 'humidity',
          noise: 'noise_db',
          rainfall: 'rainfall_mm',
          ML_Status: 'ml_status',
          V: 'voltage',
          I: 'current',
          W: 'power',
          WH: 'energy_kwh',
          status: 'status',
        };
        const scalarKey = scalarKeyMap[leaf];
        const scalarValue = scalarKey ? text : null;

        await ingestTelemetry({
          turbine_id: turbineId,
          timestamp: (getNestedValue(parsed, m.timestamp || 'timestamp') as string) || new Date().toISOString(),
          voltage: toNum(scalarKey === 'voltage' ? scalarValue : getNestedValue(parsed, m.voltage || 'voltage')),
          current: toNum(scalarKey === 'current' ? scalarValue : getNestedValue(parsed, m.current || 'current')),
          power: toNum(scalarKey === 'power' ? scalarValue : getNestedValue(parsed, m.power || 'power')),
          wind_speed: toNum(
            scalarKey === 'wind_speed'
              ? scalarValue
              : isTurbine1
              ? getNestedValue(parsed, 'windspeedstation') ??
                getNestedValue(parsed, 'wind_speed_station') ??
                getNestedValue(parsed, m.wind_speed || 'wind_speed')
              : getNestedValue(parsed, m.wind_speed || 'wind_speed')
          ),
          rpm: toNum(getNestedValue(parsed, m.rpm || 'rpm')),
          energy_kwh: toNum(scalarKey === 'energy_kwh' ? scalarValue : getNestedValue(parsed, m.energy_kwh || 'energy_kwh')),
          temperature: toNum(scalarKey === 'temperature' ? scalarValue : getNestedValue(parsed, m.temperature || 'temperature')),
          humidity: toNum(scalarKey === 'humidity' ? scalarValue : getNestedValue(parsed, m.humidity || 'humidity')),
          pressure: toNum(getNestedValue(parsed, m.pressure || 'pressure')),
          status: String(scalarKey === 'status' ? scalarValue : getNestedValue(parsed, m.status || 'status') || 'online'),
          source: 'mqtt',
          is_demo: false,
          raw_payload: scalarKey ? { [scalarKey]: scalarValue, topic } : parsed,
        });
      } catch (err) {
        console.warn('[MQTT] Failed to process payload on topic', topic, (err as Error).message);
      }
    });
  }

  stop(): void {
    if (this.client) {
      this.client.end(true);
      this.client = null;
    }
    this.connected = false;
  }
}

export const mqttService = new MqttService();
