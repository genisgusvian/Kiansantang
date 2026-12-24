import React, { useEffect, useState } from 'react';
import { Database, RefreshCw, Download, FileSpreadsheet, Search, Table2, Layers, ChevronLeft, ChevronRight, HardDriveDownload, ShieldCheck } from 'lucide-react';
import { apiRequest, getExportUrl } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatNum, formatWIB } from '../utils/format';

interface BackupItem {
  filename: string;
  size_bytes: number;
  created_at: string;
}

interface DbRow {
  id: number;
  recorded_at: string;
  turbine_code: string;
  voltage: number | null;
  current: number | null;
  power: number | null;
  wind_speed: number | null;
  rpm: number | null;
  energy_kwh: number | null;
  power_coefficient: number | null;
  performance_class: string;
  source: string;
}

export const DatabaseExplorerPage: React.FC = () => {
  const { user } = useAuth();
  const { turbines, summary, pushToast } = useRealtime();
  const isAdmin = user?.role === 'super_admin';
  const [tab, setTab] = useState<'records' | 'schema' | 'backup'>('records');
  const [rows, setRows] = useState<DbRow[]>([]);
  const [total, setTotal] = useState(0);
  const [readOnly, setReadOnly] = useState(true);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [search, setSearch] = useState('');
  const [turbineCode, setTurbineCode] = useState('');
  const [dataScope, setDataScope] = useState<'demo' | 'actual'>(summary?.demo_mode ? 'demo' : 'actual');
  const [sortBy, setSortBy] = useState('recorded_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [schema, setSchema] = useState<Record<string, { column_name: string; data_type: string; is_nullable: string }[]>>({});
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [creatingBackup, setCreatingBackup] = useState(false);

  const fetchBackups = async () => {
    if (!isAdmin) return;
    try {
      const res = await apiRequest<{ backups: BackupItem[] }>('/database/backups');
      setBackups(res.backups);
    } catch {
      // ignore
    }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await apiRequest<{ filename: string; rows_count: number; size_bytes: number }>('/database/backup/create', {
        method: 'POST',
      });
      pushToast({
        severity: 'normal',
        title: 'Backup Database Berhasil',
        message: `${res.filename} (${res.rows_count.toLocaleString('id-ID')} baris) tersimpan di server.`,
      });
      await fetchBackups();
    } catch (err) {
      pushToast({
        severity: 'critical',
        title: 'Gagal Membuat Backup',
        message: (err as Error).message,
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const fetchRows = async () => {
    const q = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sortBy,
      sortDir,
      dataScope,
      ...(search ? { search } : {}),
      ...(turbineCode ? { turbineCode } : {}),
    });
    const res = await apiRequest<{ rows: DbRow[]; total_records: number; read_only: boolean }>(`/database/readings?${q.toString()}`);
    setRows(res.rows);
    setTotal(res.total_records);
    setReadOnly(res.read_only);
  };

  useEffect(() => {
    fetchRows().catch(() => {});
  }, [page, turbineCode, sortBy, sortDir, dataScope]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    apiRequest<{ tables: typeof schema }>('/database/schema')
      .then((res) => setSchema(res.tables))
      .catch(() => {});
    if (isAdmin) fetchBackups();
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Database className="w-5 h-5 text-windCyan" /> Database Explorer
          </h2>
          <p className="text-xs text-slate-400">
            Total {total.toLocaleString('id-ID')} record · Mode {readOnly ? 'Read-Only (Researcher)' : 'Administrator'} · Kredensial & password tidak pernah ditampilkan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('records')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${tab === 'records' ? 'bg-appleBlue text-white' : 'bg-white/10'}`}
          >
            <Table2 className="w-3.5 h-3.5" /> Data Telemetri
          </button>
          <button
            onClick={() => setTab('schema')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${tab === 'schema' ? 'bg-appleBlue text-white' : 'bg-white/10'}`}
          >
            <Layers className="w-3.5 h-3.5" /> Struktur Tabel
          </button>
          {isAdmin && (
            <button
              onClick={() => {
                setTab('backup');
                fetchBackups();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium ${tab === 'backup' ? 'bg-appleBlue text-white' : 'bg-white/10'}`}
            >
              <HardDriveDownload className="w-3.5 h-3.5" /> Backup Database
            </button>
          )}
          <a
            href={getExportUrl(`/database/export?format=csv&dataScope=${dataScope}&turbineCode=${turbineCode}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 text-xs font-medium hover:bg-appleBlue/20"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </a>
          <a
            href={getExportUrl(`/database/export?format=xlsx&dataScope=${dataScope}&turbineCode=${turbineCode}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sysGreen/15 text-sysGreen text-xs font-medium"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </a>
        </div>
      </div>

      {tab === 'records' ? (
        <>
          <div className="glass-card p-3.5 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchRows()}
                placeholder="Cari kode turbin atau klasifikasi..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
            </div>
            <select
              value={turbineCode}
              onChange={(e) => {
                setTurbineCode(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10"
            >
              <option value="" className="bg-slate-900">Semua Turbin</option>
              {turbines.map((t) => (
                <option key={t.id} value={t.turbine_code} className="bg-slate-900">{t.turbine_code}</option>
              ))}
            </select>
            <select
              value={dataScope}
              onChange={(e) => {
                setDataScope(e.target.value as 'demo' | 'actual');
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-white/5 border border-white/10"
            >
              <option value="actual" className="bg-slate-900">Data Aktual</option>
              <option value="demo" className="bg-slate-900">Data Demo</option>
            </select>
            <button onClick={fetchRows} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-appleBlue text-white font-medium">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>

          <div className="glass-card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                <tr>
                  {[
                    ['recorded_at', 'Timestamp (WIB)'],
                    ['turbine_code', 'Turbine'],
                    ['voltage', 'V'],
                    ['current', 'A'],
                    ['power', 'W'],
                    ['wind_speed', 'Wind'],
                    ['rpm', 'RPM'],
                    ['power_coefficient', 'Cp'],
                  ].map(([col, label]) => (
                    <th key={col} onClick={() => toggleSort(col)} className="p-3 cursor-pointer hover:text-white">
                      {label} {sortBy === col ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                    </th>
                  ))}
                  <th className="p-3">Status</th>
                  <th className="p-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 tabular-nums">
                {rows.map((r) => (
                  <tr key={`${r.id}-${r.recorded_at}`} className="hover:bg-white/5">
                    <td className="p-2.5">{formatWIB(r.recorded_at)}</td>
                    <td className="p-2.5 font-mono font-semibold">{r.turbine_code}</td>
                    <td className="p-2.5">{formatNum(r.voltage, 1)}</td>
                    <td className="p-2.5">{formatNum(r.current, 2)}</td>
                    <td className="p-2.5 font-semibold text-appleBlue">{formatNum(r.power, 1)}</td>
                    <td className="p-2.5">{formatNum(r.wind_speed, 2)}</td>
                    <td className="p-2.5">{formatNum(r.rpm, 0)}</td>
                    <td className="p-2.5">{formatNum(r.power_coefficient, 3)}</td>
                    <td className="p-2.5">{r.performance_class}</td>
                    <td className="p-2.5 text-slate-400 font-mono text-[11px]">{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Halaman {page} dari {totalPages}</span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-2 rounded-xl bg-white/10 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-2 rounded-xl bg-white/10 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      ) : tab === 'schema' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Object.entries(schema).map(([tableName, cols]) => (
            <div key={tableName} className="glass-card p-4">
              <h3 className="text-sm font-semibold font-mono text-windCyan mb-2">{tableName}</h3>
              <div className="space-y-1 text-xs">
                {cols.map((c) => (
                  <div key={c.column_name} className="flex items-center justify-between py-1 border-b border-white/5">
                    <span className="font-mono">{c.column_name}</span>
                    <span className="text-[11px] text-slate-400">{c.data_type}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="glass-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-sysGreen" /> Backup Snapshot Database (.SQL)
              </h3>
              <p className="text-xs text-slate-400 max-w-2xl">
                Membuat cadangan penuh seluruh tabel turbin, konfigurasi, pengaturan institusi (non-secret), telemetri sensor, analisis performa, anomali, notifikasi, dan laporan dalam format SQL yang dapat langsung di-restore ke PostgreSQL.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                onClick={handleCreateBackup}
                disabled={creatingBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-appleBlue hover:bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold transition"
              >
                <HardDriveDownload className="w-4 h-4" />
                <span>{creatingBackup ? 'Membuat Backup...' : 'Simpan Backup di Server'}</span>
              </button>
              <a
                href={getExportUrl('/database/backup/download')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sysGreen/15 hover:bg-sysGreen/25 text-sysGreen text-xs font-semibold transition"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup Sekarang (.sql)</span>
              </a>
            </div>
          </div>

          <div className="glass-card overflow-x-auto">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-semibold">Riwayat File Backup Tersimpan di Server ({backups.length})</span>
              <button
                onClick={fetchBackups}
                className="inline-flex items-center gap-1 text-xs text-appleBlue hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="p-3">Nama File Backup</th>
                  <th className="p-3">Ukuran</th>
                  <th className="p-3">Dibuat (WIB)</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 tabular-nums">
                {backups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-400">
                      Belum ada file backup tersimpan di server. Klik "Simpan Backup di Server" untuk membuat cadangan pertama.
                    </td>
                  </tr>
                ) : (
                  backups.map((b) => (
                    <tr key={b.filename} className="hover:bg-white/5">
                      <td className="p-3 font-mono font-medium">{b.filename}</td>
                      <td className="p-3">{(b.size_bytes / 1024).toFixed(1)} KB</td>
                      <td className="p-3">{formatWIB(b.created_at)}</td>
                      <td className="p-3 text-right">
                        <a
                          href={getExportUrl(`/database/backups/${encodeURIComponent(b.filename)}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-appleBlue/15 text-appleBlue hover:bg-appleBlue/25 font-medium"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
