import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  trustProxy: process.env.TRUST_PROXY === 'true',

  sessionSecret: process.env.SESSION_SECRET || 'dev-only-change-in-production-kiansantang-secret',
  sessionMaxAgeHours: Number(process.env.SESSION_MAX_AGE_HOURS || 24),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',

  initialAdmin: {
    username: process.env.INITIAL_ADMIN_USERNAME || 'admin_cita',
    email: process.env.INITIAL_ADMIN_EMAIL || 'admin@citaitb.com',
    fullName: process.env.INITIAL_ADMIN_FULLNAME || 'Super Administrator CITA ITB',
    password: process.env.INITIAL_ADMIN_PASSWORD || 'ChangeMeStrongPass2026!',
  },

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME || 'kiansantang_db',
    user: process.env.DB_USER || 'kiansantang_user',
    password: process.env.DB_PASSWORD || 'change_me_db_password',
    ssl: process.env.DB_SSL === 'true',
    max: Number(process.env.DB_POOL_MAX || 20),
  },

  mqtt: {
    enabled: process.env.MQTT_ENABLED !== 'false',
    protocol: process.env.MQTT_PROTOCOL || 'mqtt',
    host: process.env.MQTT_HOST || 'citaitb.com',
    port: Number(process.env.MQTT_PORT || 1883),
    username: process.env.MQTT_USERNAME || '',
    password: process.env.MQTT_PASSWORD || '',
    topic: process.env.MQTT_TOPIC || 'TurbinAngin/#',
    qos: Number(process.env.MQTT_QOS || 1) as 0 | 1 | 2,
    tlsRejectUnauthorized: process.env.MQTT_TLS_REJECT_UNAUTHORIZED !== 'false',
  },

  webhookSharedSecret: process.env.WEBHOOK_SHARED_SECRET || '',
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  mlServiceEnabled: process.env.ML_SERVICE_ENABLED !== 'false',

  demoModeDefault: process.env.DEMO_MODE_DEFAULT === 'true',
  demoIntervalMs: Number(process.env.DEMO_INTERVAL_MS || 5000),
  uploadDir: process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads'),
  sangiangWsDeviceId: process.env.SANGIANG_WS_DEVICE_ID || '',
};
