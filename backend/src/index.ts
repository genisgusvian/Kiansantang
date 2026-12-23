import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';

import { env } from './config/env';
import { attachSession } from './middleware/auth';
import { apiRateLimiter } from './middleware/rateLimit';
import { runBootstrap } from './services/bootstrapService';
import { wsHub } from './services/websocketService';
import { mqttService } from './services/mqttService';
import { demoSimulator } from './services/demoSimulator';

import authRoutes from './routes/auth';
import turbinesRoutes from './routes/turbines';
import telemetryRoutes from './routes/telemetry';
import analyticsRoutes from './routes/analytics';
import databaseRoutes from './routes/database';
import reportsRoutes from './routes/reports';
import usersRoutes from './routes/users';
import settingsRoutes from './routes/settings';
import notificationsRoutes from './routes/notifications';
import auditRoutes from './routes/audit';
import weatherRoutes from './routes/weather';

async function main() {
  fs.mkdirSync(env.uploadDir, { recursive: true });

  const app = express();
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  const allowedOrigins = new Set([
    ...env.frontendUrl.split(',').map((o) => o.trim()).filter(Boolean),
    'https://kiansantang.citaitb.web.id',
    'http://kiansantang.citaitb.web.id',
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
    'http://localhost:5173',
  ]);

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (native mobile HTTP clients, curl) or whitelisted web/Capacitor origins
        if (!origin || allowedOrigins.has(origin) || allowedOrigins.has('*')) {
          callback(null, true);
          return;
        }
        // Also allow localhost on any port during development
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  // Static uploads (Logo resmi CITA ITB & Foto Turbin)
  app.use('/uploads', express.static(path.resolve(env.uploadDir)));

  // API Rate Limiting & Routes
  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/turbines', turbinesRoutes);
  app.use('/api/telemetry', telemetryRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/database', databaseRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/weather', weatherRoutes);

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'kiansantang-monitoring-backend', timestamp: new Date().toISOString() });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Backend] Unhandled error:', err.message);
    res.status(500).json({ error: err.message || 'Terjadi kesalahan internal server.' });
  });

  const server = http.createServer(app);
  wsHub.init(server);

  await runBootstrap();
  await mqttService.start();
  await demoSimulator.init();

  server.listen(env.port, () => {
    console.log(`========================================================`);
    console.log(`  KIANSANTANG — Kendali, Instrumentasi, Analisis, dan Sistem Autologger Turbin Angin Nusantara`);
    console.log(`  Developed by CITA ITB | Port: ${env.port} (${env.nodeEnv})`);
    console.log(`  Tagline: "Ngajaga Angin, Ngawangun Nagri"`);
    console.log(`========================================================`);
  });
}

main().catch((err) => {
  console.error('[Backend] Fatal startup error:', err);
  process.exit(1);
});
