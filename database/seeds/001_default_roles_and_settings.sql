-- ==============================================================================
-- Seed 001: Default Roles & Institutional System Settings (KIANSANTANG CITA ITB)
-- ==============================================================================

INSERT INTO roles (code, name, description, permissions) VALUES
(
    'super_admin',
    'Super Administrator',
    'Akses penuh ke seluruh sistem monitoring, turbin, MQTT, database, pengguna, dan pengaturan institusi.',
    '{"dashboard":true,"map":true,"gauges":true,"live_trend":true,"historical":true,"database_preview":"full","export_csv":true,"export_excel":true,"print_pdf":true,"manage_turbines":true,"manage_users":true,"system_settings":true,"mqtt_config":true,"audit_logs":true}'::jsonb
),
(
    'researcher',
    'Researcher / Operator',
    'Akses monitoring realtime, analisis performa, data historis, database preview (read-only), ekspor data, dan laporan PDF.',
    '{"dashboard":true,"map":true,"gauges":true,"live_trend":true,"historical":true,"database_preview":"readonly","export_csv":true,"export_excel":true,"print_pdf":true,"manage_turbines":false,"manage_users":false,"system_settings":false,"mqtt_config":false,"audit_logs":false}'::jsonb
),
(
    'guest',
    'Guest',
    'Akses publik terbatas hanya untuk dashboard realtime, peta lokasi yang diizinkan, gauge, dan tren singkat tanpa akses historis.',
    '{"dashboard":true,"map":true,"gauges":true,"live_trend":true,"historical":false,"database_preview":false,"export_csv":false,"export_excel":false,"print_pdf":false,"manage_turbines":false,"manage_users":false,"system_settings":false,"mqtt_config":false,"audit_logs":false}'::jsonb
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO system_settings (key, value, is_secret, description) VALUES
('platform_identity', '{
    "platform_name": "KIANSANTANG",
    "full_name": "Kendali, Instrumentasi, Analisis, dan Sistem Autologger Turbin Angin Nusantara",
    "developed_by": "CITA ITB",
    "institution": "Center for Instrumentation Technology and Automation – Institut Teknologi Bandung",
    "tagline_primary": "Ngajaga Angin, Ngawangun Nagri",
    "tagline_professional": "Presisi Kendali Energi Angin untuk Kemandirian Energi Nusantara.",
    "tagline_tech": "Pemantauan Cerdas, Kendali Cepat, Energi Berkelanjutan.",
    "logo_url": "/logo-cita-itb.png"
}'::jsonb, FALSE, 'Identitas utama platform dan logo resmi CITA ITB'),
('map_defaults', '{
    "center_lat": -6.8915,
    "center_lng": 107.6107,
    "default_zoom": 10,
    "default_style": "dark",
    "provider": "carto_esri_osm"
}'::jsonb, FALSE, 'Konfigurasi peta default'),
('monitoring_config', '{
    "refresh_interval_ms": 5000,
    "offline_timeout_sec": 60,
    "guest_rolling_window_min": 15,
    "timezone": "Asia/Jakarta",
    "date_format": "DD MMM YYYY HH:mm:ss",
    "retention_days": 365,
    "units": {"power": "W", "energy": "kWh", "wind_speed": "m/s", "temperature": "°C"}
}'::jsonb, FALSE, 'Parameter monitoring, zona waktu WIB, dan retensi data'),
('mqtt_config', '{
    "enabled": true,
    "protocol": "mqtt",
    "host": "citaitb.com",
    "port": 1883,
    "username": "cita",
    "topic": "TurbinAngin/#,WTB01SHG/#,WTB02SHG/#,WTB03SHG/#,WS01SHG/#",
    "qos": 1,
    "tls_reject_unauthorized": true,
    "payload_mapping": {
        "turbine_id": "turbine_id",
        "timestamp": "timestamp",
        "voltage": "voltage",
        "current": "current",
        "power": "power",
        "wind_speed": "wind_speed",
        "rpm": "rpm",
        "energy_kwh": "energy_kwh",
        "temperature": "temperature",
        "humidity": "humidity",
        "pressure": "pressure",
        "status": "status"
    }
}'::jsonb, FALSE, 'Konfigurasi koneksi broker MQTT dan pemetaan JSON'),
('mqtt_secret', '{"password": "izinmqtt"}'::jsonb, TRUE, 'Password MQTT terenkripsi/terproteksi'),
('demo_mode', '{"enabled": false, "interval_ms": 5000, "active_demo_turbines": 0}'::jsonb, FALSE, 'Pengaturan mode simulasi pengembangan'),
('theme_config', '{"default_mode": "system", "accent_color": "#007AFF"}'::jsonb, FALSE, 'Konfigurasi tema antarmuka')
ON CONFLICT (key) DO NOTHING;
