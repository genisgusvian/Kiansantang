export type RoleCode = 'super_admin' | 'researcher' | 'guest';

export interface UserProfile {
  id: string | null;
  username: string;
  fullName: string;
  email: string | null;
  role: RoleCode;
  allowedTurbineIds: string[] | null;
}

export interface PlatformIdentity {
  platform_name: string;
  full_name: string;
  developed_by: string;
  institution: string;
  tagline_primary: string;
  tagline_professional: string;
  tagline_tech: string;
  logo_url: string | null;
}

export interface TurbineItem {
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
  connection_state: 'online' | 'warning' | 'offline';
  performance_class: 'Optimal' | 'Inefficient' | 'Anomaly' | 'Offline' | 'Insufficient Data';
  last_voltage: number | null;
  last_current: number | null;
  last_power: number | null;
  last_wind_speed: number | null;
  last_rpm: number | null;
  last_energy_kwh: number | null;
  last_temperature: number | null;
  last_humidity: number | null;
  last_pressure: number | null;
  last_cp: number | null;
  last_efficiency: number | null;
  last_seen_at: string | null;
  is_demo?: boolean;
}

export interface GlobalSummary {
  total_turbines: number;
  online_turbines: number;
  offline_turbines: number;
  total_voltage_v: number;
  total_current_a: number;
  total_power_w: number;
  total_energy_kwh: number;
  avg_wind_speed: number | null;
  top_turbine: {
    turbine_code: string;
    name: string;
    voltage_v: number | null;
    current_a: number | null;
    power_w: number | null;
  } | null;
  mqtt: {
    connected: boolean;
    enabled: boolean;
    host: string;
    port: number;
    topic: string;
    last_message_at: string | null;
    last_error: string | null;
  };
  database: { connected: boolean; latencyMs: number | null };
  last_data_received_at: string | null;
  active_anomalies: number;
  demo_mode: boolean;
}

export interface TelemetryPoint {
  recorded_at: string;
  turbine_id?: string;
  turbine_code: string;
  turbine_name?: string;
  voltage: number | null;
  current: number | null;
  power: number | null;
  wind_speed: number | null;
  rpm: number | null;
  energy_kwh: number | null;
  temperature: number | null;
  humidity: number | null;
  pressure: number | null;
  power_coefficient: number | null;
  turbine_efficiency: number | null;
  operating_status?: string;
  performance_class?: string;
  is_demo?: boolean;
}

export interface NotificationItem {
  id: string;
  turbine_id: string | null;
  turbine_code?: string | null;
  severity: 'info' | 'normal' | 'warning' | 'critical';
  category: string;
  title: string;
  message: string;
  is_read: boolean;
  is_demo: boolean;
  created_at: string;
}
