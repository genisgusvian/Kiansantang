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
  app.use(
    cors({
      origin: env.frontendUrl,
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
