-- ==============================================================================
-- KIANSANTANG — Kendali, Instrumentasi, Analisis, dan Sistem Autologger Turbin Angin Nusantara (CITA ITB)
-- Migration 001: Core Relational & Time-Series Schema (UTC Timestamps)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. ROLES
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    code VARCHAR(32) UNIQUE NOT NULL,
    name VARCHAR(64) NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. USERS
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(64) UNIQUE NOT NULL,
    email VARCHAR(128) UNIQUE,
    full_name VARCHAR(128) NOT NULL,
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    allowed_turbine_ids TEXT[] DEFAULT NULL, -- NULL berarti semua turbin diizinkan
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role_id ON users(role_id);

-- 3. TURBINES (Maksimal 10 unit dikontrol di aplikasi & trigger)
CREATE TABLE IF NOT EXISTS turbines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_code VARCHAR(32) UNIQUE NOT NULL, -- Contoh: WTB01SHG, WTB01
    name VARCHAR(128) NOT NULL,
    description TEXT,
    installation_info TEXT,
    photo_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    guest_visible BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_turbines_code ON turbines(turbine_code);

-- Enforce max 10 registered turbines at DB level
CREATE OR REPLACE FUNCTION check_max_turbines() RETURNS TRIGGER AS $$
BEGIN
    IF (SELECT COUNT(*) FROM turbines) >= 10 THEN
        RAISE EXCEPTION 'Batas maksimum 10 turbin angin telah tercapai.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_max_turbines ON turbines;
CREATE TRIGGER trg_max_turbines
    BEFORE INSERT ON turbines
    FOR EACH ROW EXECUTE FUNCTION check_max_turbines();

-- 4. TURBINE LOCATIONS
CREATE TABLE IF NOT EXISTS turbine_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_id UUID UNIQUE NOT NULL REFERENCES turbines(id) ON DELETE CASCADE,
    location_name VARCHAR(160) NOT NULL DEFAULT 'Configurable',
    region VARCHAR(120),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    elevation_m DOUBLE PRECISION DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TURBINE CONFIGURATIONS
CREATE TABLE IF NOT EXISTS turbine_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_id UUID UNIQUE NOT NULL REFERENCES turbines(id) ON DELETE CASCADE,
    mqtt_topic VARCHAR(255) NOT NULL DEFAULT 'TurbinAngin',
    nominal_capacity_w DOUBLE PRECISION NOT NULL DEFAULT 1000,
    rotor_diameter_m DOUBLE PRECISION NOT NULL DEFAULT 2.4,
    air_density_kg_m3 DOUBLE PRECISION NOT NULL DEFAULT 1.225,
    cut_in_wind_speed DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    rated_wind_speed DOUBLE PRECISION NOT NULL DEFAULT 10.5,
    max_wind_speed DOUBLE PRECISION NOT NULL DEFAULT 18.0,
    max_voltage_v DOUBLE PRECISION NOT NULL DEFAULT 240.0,
    max_current_a DOUBLE PRECISION NOT NULL DEFAULT 15.0,
    max_power_w DOUBLE PRECISION NOT NULL DEFAULT 1200.0,
    max_rpm DOUBLE PRECISION NOT NULL DEFAULT 350.0,
    offline_timeout_sec INTEGER NOT NULL DEFAULT 60,
    svm_model_profile VARCHAR(64) DEFAULT 'default_small_wind',
    payload_mapping JSONB NOT NULL DEFAULT '{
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
    }'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. SENSOR READINGS (Time-series utama, mendukung deduplikasi & pemisahan demo/aktual)
CREATE TABLE IF NOT EXISTS sensor_readings (
    id BIGSERIAL,
    turbine_id UUID NOT NULL REFERENCES turbines(id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    voltage DOUBLE PRECISION,
    current DOUBLE PRECISION,
    power DOUBLE PRECISION,
    wind_speed DOUBLE PRECISION,
    rpm DOUBLE PRECISION,
    energy_kwh DOUBLE PRECISION,
    temperature DOUBLE PRECISION,
    humidity DOUBLE PRECISION,
    pressure DOUBLE PRECISION,
    power_coefficient DOUBLE PRECISION,
    turbine_efficiency DOUBLE PRECISION,
    operating_status VARCHAR(32) DEFAULT 'online',
    performance_class VARCHAR(32) DEFAULT 'Insufficient Data',
    source VARCHAR(32) NOT NULL DEFAULT 'mqtt', -- mqtt | nodered_webhook | demo_simulator
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    message_hash VARCHAR(64),
    raw_payload JSONB,
    PRIMARY KEY (id, recorded_at)
);

CREATE INDEX IF NOT EXISTS idx_readings_turbine_time ON sensor_readings (turbine_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_readings_demo_time ON sensor_readings (is_demo, recorded_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_readings_dedup ON sensor_readings (turbine_id, recorded_at, message_hash) WHERE message_hash IS NOT NULL;

-- 7. TURBINE STATUS (Snapshot terkini untuk akses cepat Dashboard Map-First)
CREATE TABLE IF NOT EXISTS turbine_status (
    turbine_id UUID PRIMARY KEY REFERENCES turbines(id) ON DELETE CASCADE,
    connection_state VARCHAR(24) NOT NULL DEFAULT 'offline', -- online | warning | offline
    performance_class VARCHAR(32) NOT NULL DEFAULT 'Offline', -- Optimal | Inefficient | Anomaly | Offline | Insufficient Data
    last_voltage DOUBLE PRECISION,
    last_current DOUBLE PRECISION,
    last_power DOUBLE PRECISION,
    last_wind_speed DOUBLE PRECISION,
    last_rpm DOUBLE PRECISION,
    last_energy_kwh DOUBLE PRECISION,
    last_temperature DOUBLE PRECISION,
    last_humidity DOUBLE PRECISION,
    last_pressure DOUBLE PRECISION,
    last_cp DOUBLE PRECISION,
    last_efficiency DOUBLE PRECISION,
    last_seen_at TIMESTAMPTZ,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. PERFORMANCE ANALYSIS (Snapshot & periodic summary)
CREATE TABLE IF NOT EXISTS performance_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_id UUID NOT NULL REFERENCES turbines(id) ON DELETE CASCADE,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    avg_voltage DOUBLE PRECISION,
    avg_current DOUBLE PRECISION,
    avg_power DOUBLE PRECISION,
    peak_power DOUBLE PRECISION,
    avg_wind_speed DOUBLE PRECISION,
    max_wind_speed DOUBLE PRECISION,
    avg_cp DOUBLE PRECISION,
    capacity_factor DOUBLE PRECISION,
    energy_yield_kwh DOUBLE PRECISION,
    operating_hours DOUBLE PRECISION,
    data_completeness_pct DOUBLE PRECISION,
    availability_pct DOUBLE PRECISION,
    classification VARCHAR(32),
    summary_text_id TEXT,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_perf_turbine_period ON performance_analysis (turbine_id, period_end DESC);

-- 9. ANOMALY EVENTS
CREATE TABLE IF NOT EXISTS anomaly_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_id UUID NOT NULL REFERENCES turbines(id) ON DELETE CASCADE,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    anomaly_type VARCHAR(64) NOT NULL,
    severity VARCHAR(24) NOT NULL DEFAULT 'warning', -- info | normal | warning | critical
    metric_name VARCHAR(64),
    observed_value DOUBLE PRECISION,
    threshold_value DOUBLE PRECISION,
    description TEXT NOT NULL,
    recommendation TEXT,
    detection_source VARCHAR(32) NOT NULL DEFAULT 'rule_engine', -- rule_engine | svm_model
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_at TIMESTAMPTZ,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_anomaly_turbine_time ON anomaly_events (turbine_id, detected_at DESC);

-- 10. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    turbine_id UUID REFERENCES turbines(id) ON DELETE SET NULL,
    severity VARCHAR(24) NOT NULL DEFAULT 'info', -- info | normal | warning | critical
    category VARCHAR(48) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications (created_at DESC);

-- 11. REPORTS
CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_code VARCHAR(64) UNIQUE NOT NULL,
    title VARCHAR(200) NOT NULL,
    report_type VARCHAR(32) NOT NULL, -- daily | weekly | monthly | annual | custom | comparison
    turbine_ids UUID[] NOT NULL,
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    summary_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. SYSTEM SETTINGS
CREATE TABLE IF NOT EXISTS system_settings (
    key VARCHAR(64) PRIMARY KEY,
    value JSONB NOT NULL,
    is_secret BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT,
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    username VARCHAR(64),
    role_code VARCHAR(32),
    action VARCHAR(80) NOT NULL,
    resource VARCHAR(80) NOT NULL,
    resource_id VARCHAR(128),
    details JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs (user_id);

-- 14. USER SESSIONS (Secure server-side sessions)
CREATE TABLE IF NOT EXISTS user_sessions (
    session_id VARCHAR(128) PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_code VARCHAR(32) NOT NULL,
    csrf_token VARCHAR(128) NOT NULL,
    ip_address VARCHAR(64),
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires ON user_sessions (expires_at);
