import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { query } from '../config/database';
import { env } from '../config/env';

/**
 * Menjalankan migrasi SQL, seeding peran/pengaturan default, dan membuat akun Super Admin
 * pertama dari environment variable apabila tabel users masih kosong.
 */
export async function runBootstrap(): Promise<void> {
  const migrationDirs = [
    path.resolve(process.cwd(), 'migrations'),
    path.resolve(process.cwd(), '../database/migrations'),
  ];
  const seedDirs = [
    path.resolve(process.cwd(), 'seeds'),
    path.resolve(process.cwd(), '../database/seeds'),
  ];

  const migDir = migrationDirs.find((d) => fs.existsSync(d));
  const seedDir = seedDirs.find((d) => fs.existsSync(d));

  if (migDir) {
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
      await query(sql);
      console.log(`[Bootstrap] Applied migration: ${file}`);
    }
  }

  if (seedDir) {
    const files = fs.readdirSync(seedDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = fs.readFileSync(path.join(seedDir, file), 'utf8');
      await query(sql);
      console.log(`[Bootstrap] Applied seed: ${file}`);
    }
  }

  // Buat Super Administrator awal dari ENV bila belum ada pengguna sama sekali
  const userCount = await query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM users');
  if (Number(userCount.rows[0].cnt) === 0) {
    const roleRes = await query<{ id: number }>(`SELECT id FROM roles WHERE code = 'super_admin'`);
    const hash = await bcrypt.hash(env.initialAdmin.password, 12);
    await query(
      `INSERT INTO users (username, email, full_name, password_hash, role_id)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        env.initialAdmin.username,
        env.initialAdmin.email,
        env.initialAdmin.fullName,
        hash,
        roleRes.rows[0].id,
      ]
    );
    console.log(`[Bootstrap] Initial Super Administrator created: ${env.initialAdmin.username}`);
  }

  // Pastikan konfigurasi awal turbin contoh tersedia saat instalasi pertama (semua dapat diubah/dihapus Admin)
  const turbineCount = await query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM turbines');
  if (Number(turbineCount.rows[0].cnt) === 0) {
    const sampleFleet = [
      { code: 'T01', name: 'Turbin Angin 1', loc: 'CITA ITB', region: 'Bandung, Jawa Barat', lat: -6.8915, lng: 107.6107, cap: 1000, dia: 2.4, topic: 'TurbinAngin/#' },
      { code: 'WTB01SHG', name: 'Turbin Angin 2', loc: 'Pulau Sangiang', region: 'Banten', lat: -5.9611, lng: 106.0178, cap: 1000, dia: 2.4, topic: 'WTB01SHG/#' },
      { code: 'WTB02SHG', name: 'Turbin Angin 3', loc: 'Pulau Sangiang', region: 'Banten', lat: -5.9611, lng: 106.0178, cap: 1000, dia: 2.4, topic: 'WTB02SHG/#' },
      { code: 'WTB03SHG', name: 'Turbin Angin 4', loc: 'Pulau Sangiang', region: 'Banten', lat: -5.9611, lng: 106.0178, cap: 1000, dia: 2.4, topic: 'WTB03SHG/#' },
    ];
    for (const s of sampleFleet) {
      const tRes = await query<{ id: string }>(
        `INSERT INTO turbines (turbine_code, name, description, installation_info, is_active, guest_visible)
         VALUES ($1, $2, $3, $4, TRUE, TRUE) RETURNING id`,
        [
          s.code,
          s.name,
          'Konfigurasi awal instrumen turbin angin CITA ITB. Dapat diubah melalui menu Wind Turbines.',
          'ESP32 Telemetry Node · Sensor Tegangan, Arus, Anemometer, Hall RPM, DHT/BME',
        ]
      );
      const tid = tRes.rows[0].id;
      await query(
        `INSERT INTO turbine_locations (turbine_id, location_name, region, latitude, longitude, elevation_m)
         VALUES ($1, $2, $3, $4, $5, 0)`,
        [tid, s.loc, s.region, s.lat, s.lng]
      );
      await query(
        `INSERT INTO turbine_configurations (turbine_id, mqtt_topic, nominal_capacity_w, rotor_diameter_m)
         VALUES ($1, $2, $3, $4)`,
        [tid, s.topic, s.cap, s.dia]
      );
      await query(
        `INSERT INTO turbine_status (turbine_id, connection_state, performance_class)
         VALUES ($1, 'offline', 'Offline')`,
        [tid]
      );
    }
    console.log('[Bootstrap] Initial 5 configurable turbine slots seeded (max capacity: 10).');
  }
}
