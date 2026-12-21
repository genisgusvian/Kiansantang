-- ==============================================================================
-- Migration 002: Optional TimescaleDB Hypertable Optimization
-- Menjalankan konversi sensor_readings ke hypertable bila ekstensi tersedia.
-- ==============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'timescaledb') THEN
        CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;
        PERFORM create_hypertable(
            'sensor_readings',
            'recorded_at',
            if_not_exists => TRUE,
            migrate_data => TRUE
        );
    END IF;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TimescaleDB optimization skipped: %', SQLERRM;
END
$$;
