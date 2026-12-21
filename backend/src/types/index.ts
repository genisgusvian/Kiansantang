export type RoleCode = 'super_admin' | 'researcher' | 'guest';

export type PerformanceClass =
  | 'Optimal'
  | 'Inefficient'
  | 'Anomaly'
  | 'Offline'
  | 'Insufficient Data';

export type ConnectionState = 'online' | 'warning' | 'offline';

export interface AuthUser {
  id: string | null;
  username: string;
  fullName: string;
  email: string | null;
  role: RoleCode;
  allowedTurbineIds: string[] | null;
  csrfToken: string;
  sessionId: string;
}

export interface TelemetryInput {
  turbine_id: string;
  timestamp?: string;
  voltage?: number | null;
  current?: number | null;
  power?: number | null;
  wind_speed?: number | null;
  rpm?: number | null;
  energy_kwh?: number | null;
  temperature?: number | null;
  humidity?: number | null;
  pressure?: number | null;
  status?: string;
  source?: 'mqtt' | 'nodered_webhook' | 'demo_simulator';
  is_demo?: boolean;
  raw_payload?: Record<string, unknown>;
}

export interface TurbineFull {
  id: string;
  turbine_code: string;
  name: string;
  description: string | null;
  installation_info: string | null;
  photo_url: string | null;
  is_active: boolean;
  guest_visible: boolean;
  location_name: string;
  region: string | null;
  latitude: number;
  longitude: number;
  elevation_m: number;
  mqtt_topic: string;
  nominal_capacity_w: number;
  rotor_diameter_m: number;
  air_density_kg_m3: number;
  cut_in_wind_speed: number;
  rated_wind_speed: number;
  max_wind_speed: number;
  max_voltage_v: number;
  max_current_a: number;
  max_power_w: number;
  max_rpm: number;
  offline_timeout_sec: number;
  svm_model_profile: string;
  payload_mapping: Record<string, string>;
  connection_state?: ConnectionState;
  performance_class?: PerformanceClass;
  last_voltage?: number | null;
  last_current?: number | null;
  last_power?: number | null;
  last_wind_speed?: number | null;
  last_rpm?: number | null;
  last_energy_kwh?: number | null;
  last_temperature?: number | null;
  last_humidity?: number | null;
  last_pressure?: number | null;
  last_cp?: number | null;
  last_efficiency?: number | null;
  last_seen_at?: string | null;
  is_demo?: boolean;
}
