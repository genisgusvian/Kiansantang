import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { query } from '../config/database';
import { env } from '../config/env';
import { requireRoles, requireCsrf } from '../middleware/auth';
import { logAudit } from '../middleware/audit';
import { demoSimulator } from '../services/demoSimulator';

const router = Router();

// Whitelist tabel aman untuk pratinjau struktur (kolom password/kredensial tidak pernah ditampilkan)
const SAFE_TABLES = [
  'turbines',
  'turbine_locations',
  'turbine_configurations',
  'sensor_readings',
  'turbine_status',
  'performance_analysis',
  'anomaly_events',
  'notifications',
  'reports',
];

const SORT_COLUMNS: Record<string, string> = {
  recorded_at: 'sr.recorded_at',
  turbine_code: 't.turbine_code',
  voltage: 'sr.voltage',
  current: 'sr.current',
  power: 'sr.power',
  wind_speed: 'sr.wind_speed',
  rpm: 'sr.rpm',
  energy_kwh: 'sr.energy_kwh',
  power_coefficient: 'sr.power_coefficient',
};

router.get('/schema', requireRoles('super_admin', 'researcher'), async (_req: Request, res: Response) => {
  const result = await query<{
    table_name: string;
    column_name: string;
    data_type: string;
    is_nullable: string;
  }>(
    `SELECT table_name, column_name, data_type, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = ANY($1)
     ORDER BY table_name, ordinal_position`,
    [SAFE_TABLES]
  );

  const grouped: Record<string, { column_name: string; data_type: string; is_nullable: string }[]> = {};
  for (const row of result.rows) {
    if (!grouped[row.table_name]) grouped[row.table_name] = [];
    grouped[row.table_name].push({
      column_name: row.column_name,
      data_type: row.data_type,
      is_nullable: row.is_nullable,
    });
  }

  res.json({ tables: grouped, read_only: true });
});

router.get('/readings', requireRoles('super_admin', 'researcher'), async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(200, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim();
  const turbineCode = String(req.query.turbineCode || '').trim();
  const from = req.query.from ? String(req.query.from) : '';
  const to = req.query.to ? String(req.query.to) : '';
  const dataScope = String(req.query.dataScope || (demoSimulator.isEnabled() ? 'demo' : 'actual'));
  const sortKey = SORT_COLUMNS[String(req.query.sortBy || 'recorded_at')] || 'sr.recorded_at';
  const sortDir = String(req.query.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const conditions: string[] = ['sr.is_demo = $1'];
  const params: unknown[] = [dataScope === 'demo'];

  if (turbineCode) {
    params.push(turbineCode);
    conditions.push(`t.turbine_code = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(t.turbine_code ILIKE $${params.length} OR t.name ILIKE $${params.length} OR sr.performance_class ILIKE $${params.length})`);
  }
  if (from) {
    params.push(new Date(from).toISOString());
    conditions.push(`sr.recorded_at >= $${params.length}`);
  }
  if (to) {
    params.push(new Date(to).toISOString());
    conditions.push(`sr.recorded_at <= $${params.length}`);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM sensor_readings sr JOIN turbines t ON t.id = sr.turbine_id ${where}`,
    params
  );

  const dataParams = [...params, limit, offset];
  const rowsRes = await query(
    `SELECT sr.id, sr.recorded_at, t.turbine_code, t.name AS turbine_name,
            sr.voltage, sr.current, sr.power, sr.wind_speed, sr.rpm, sr.energy_kwh,
            sr.temperature, sr.humidity, sr.pressure, sr.power_coefficient,
            sr.turbine_efficiency, sr.operating_status, sr.performance_class, sr.source, sr.is_demo
     FROM sensor_readings sr
     JOIN turbines t ON t.id = sr.turbine_id
     ${where}
     ORDER BY ${sortKey} ${sortDir}
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams
  );

  res.json({
    page,
    limit,
    total_records: Number(countRes.rows[0]?.cnt || 0),
    data_scope: dataScope,
    read_only: req.user!.role !== 'super_admin',
    rows: rowsRes.rows,
  });
});

router.get('/export', requireRoles('super_admin', 'researcher'), async (req: Request, res: Response) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const turbineCode = String(req.query.turbineCode || '').trim();
  const from = req.query.from ? new Date(String(req.query.from)).toISOString() : new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const to = req.query.to ? new Date(String(req.query.to)).toISOString() : new Date().toISOString();
  const dataScope = String(req.query.dataScope || (demoSimulator.isEnabled() ? 'demo' : 'actual'));

  const params: unknown[] = [from, to, dataScope === 'demo'];
  let turbineClause = '';
  if (turbineCode) {
    params.push(turbineCode);
    turbineClause = `AND t.turbine_code = $${params.length}`;
  }

  const rowsRes = await query<{
    recorded_at: string;
    turbine_code: string;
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
    performance_class: string;
  }>(
    `SELECT sr.recorded_at, t.turbine_code, sr.voltage, sr.current, sr.power, sr.wind_speed,
            sr.rpm, sr.energy_kwh, sr.temperature, sr.humidity, sr.pressure,
            sr.power_coefficient, sr.performance_class
     FROM sensor_readings sr
     JOIN turbines t ON t.id = sr.turbine_id
     WHERE sr.recorded_at BETWEEN $1 AND $2 AND sr.is_demo = $3 ${turbineClause}
     ORDER BY sr.recorded_at ASC
     LIMIT 25000`,
    params
  );

  await logAudit(req, 'export_data', 'sensor_readings', turbineCode || 'all', {
    format,
    rows: rowsRes.rows.length,
    dataScope,
  });

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'KIANSANTANG by CITA ITB';
    const ws = wb.addWorksheet('Telemetry Data');
    ws.columns = [
      { header: 'Timestamp (UTC)', key: 'recorded_at', width: 24 },
      { header: 'Turbine ID', key: 'turbine_code', width: 14 },
      { header: 'Voltage (V)', key: 'voltage', width: 13 },
      { header: 'Current (A)', key: 'current', width: 13 },
      { header: 'Power (W)', key: 'power', width: 13 },
      { header: 'Wind Speed (m/s)', key: 'wind_speed', width: 16 },
      { header: 'RPM', key: 'rpm', width: 11 },
      { header: 'Energy (kWh)', key: 'energy_kwh', width: 15 },
      { header: 'Temp (C)', key: 'temperature', width: 12 },
      { header: 'Humidity (%)', key: 'humidity', width: 13 },
      { header: 'Pressure (hPa)', key: 'pressure', width: 15 },
      { header: 'Cp', key: 'power_coefficient', width: 10 },
      { header: 'Classification', key: 'performance_class', width: 18 },
    ];
    ws.getRow(1).font = { bold: true };
    ws.addRows(rowsRes.rows);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="kiansantang-telemetry-${Date.now()}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
    return;
  }

  const header = 'timestamp_utc,turbine_id,voltage_v,current_a,power_w,wind_speed_ms,rpm,energy_kwh,temperature_c,humidity_pct,pressure_hpa,cp,performance_class';
  const lines = rowsRes.rows.map((r) =>
    [
      r.recorded_at,
      r.turbine_code,
      r.voltage ?? '',
      r.current ?? '',
      r.power ?? '',
      r.wind_speed ?? '',
      r.rpm ?? '',
      r.energy_kwh ?? '',
      r.temperature ?? '',
      r.humidity ?? '',
      r.pressure ?? '',
      r.power_coefficient ?? '',
      `"${r.performance_class || ''}"`,
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="kiansantang-telemetry-${Date.now()}.csv"`);
  res.send([header, ...lines].join('\n'));
});

// ==============================================================================
// Database Backup Endpoints (Super Administrator Only)
// ==============================================================================
const BACKUP_TABLES = [
  'turbines',
  'turbine_locations',
  'turbine_configurations',
  'turbine_status',
  'system_settings',
  'sensor_readings',
  'performance_analysis',
  'anomaly_events',
  'notifications',
  'reports',
];

function getBackupDir(): string {
  const dir = path.resolve(env.uploadDir, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (val instanceof Date) return `'${val.toISOString()}'`;
  if (Array.isArray(val)) {
    const items = val.map((v) => `"${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',');
    return `'{${items.replace(/'/g, "''")}}'`;
  }
  if (typeof val === 'object') {
    return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function generateSqlBackup(): Promise<{
  filename: string;
  filepath: string;
  size_bytes: number;
  rows_count: number;
  tables_count: number;
  created_at: string;
}> {
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const filename = `kiansantang-backup-${stamp}.sql`;
  const filepath = path.join(getBackupDir(), filename);

  const chunks: string[] = [
    `-- ==============================================================================`,
    `-- KIANSANTANG — Database Backup Snapshot (CITA ITB)`,
    `-- Generated at: ${now.toISOString()}`,
    `-- ==============================================================================`,
    `BEGIN;`,
    ``,
  ];

  let totalRows = 0;

  for (const table of BACKUP_TABLES) {
    // Jangan sertakan secret kredensial pada system_settings
    const whereClause = table === 'system_settings' ? 'WHERE is_secret = FALSE' : '';
    const limitClause = table === 'sensor_readings' ? 'ORDER BY recorded_at DESC LIMIT 50000' : '';
    const res = await query<Record<string, unknown>>(`SELECT * FROM ${table} ${whereClause} ${limitClause}`);
    chunks.push(`-- Table: ${table} (${res.rows.length} rows)`);

    for (const row of res.rows) {
      const cols = Object.keys(row);
      const colList = cols.map((c) => `"${c}"`).join(', ');
      const valList = cols.map((c) => sqlLiteral(row[c])).join(', ');
      chunks.push(`INSERT INTO ${table} (${colList}) VALUES (${valList}) ON CONFLICT DO NOTHING;`);
      totalRows += 1;
    }
    chunks.push('');
  }

  chunks.push(`COMMIT;`);
  const content = chunks.join('\n');
  fs.writeFileSync(filepath, content, 'utf8');
  const stat = fs.statSync(filepath);

  return {
    filename,
    filepath,
    size_bytes: stat.size,
    rows_count: totalRows,
    tables_count: BACKUP_TABLES.length,
    created_at: now.toISOString(),
  };
}

router.get('/backups', requireRoles('super_admin'), async (_req: Request, res: Response) => {
  const dir = getBackupDir();
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^kiansantang-backup-[\w.-]+\.sql(\.gz)?$/.test(f))
    .map((filename) => {
      const stat = fs.statSync(path.join(dir, filename));
      return {
        filename,
        size_bytes: stat.size,
        created_at: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  res.json({ backups: files });
});

router.post('/backup/create', requireRoles('super_admin'), requireCsrf, async (req: Request, res: Response) => {
  const meta = await generateSqlBackup();
  await logAudit(req, 'create_database_backup', 'database', meta.filename, {
    size_bytes: meta.size_bytes,
    rows_count: meta.rows_count,
  });
  res.status(201).json({
    filename: meta.filename,
    size_bytes: meta.size_bytes,
    rows_count: meta.rows_count,
    tables_count: meta.tables_count,
    created_at: meta.created_at,
  });
});

router.get('/backup/download', requireRoles('super_admin'), async (req: Request, res: Response) => {
  const meta = await generateSqlBackup();
  await logAudit(req, 'download_database_backup', 'database', meta.filename, {
    size_bytes: meta.size_bytes,
    rows_count: meta.rows_count,
  });
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${meta.filename}"`);
  fs.createReadStream(meta.filepath).pipe(res);
});

router.get('/backups/:filename', requireRoles('super_admin'), async (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!/^kiansantang-backup-[\w.-]+\.sql(\.gz)?$/.test(filename)) {
    res.status(400).json({ error: 'Nama file backup tidak valid.' });
    return;
  }
  const filepath = path.join(getBackupDir(), filename);
  if (!fs.existsSync(filepath)) {
    res.status(404).json({ error: 'File backup tidak ditemukan.' });
    return;
  }
  await logAudit(req, 'download_database_backup', 'database', filename);
  res.setHeader('Content-Type', 'application/sql; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  fs.createReadStream(filepath).pipe(res);
});

export default router;
