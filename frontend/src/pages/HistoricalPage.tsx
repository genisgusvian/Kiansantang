import React, { useEffect, useMemo, useState } from 'react';
import { History, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiRequest, getExportUrl } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { TelemetryChart } from '../components/TelemetryChart';
import { TelemetryPoint } from '../types';
import { formatNum, formatWIB } from '../utils/format';

interface HistoryStats {
  total_records: number;
  min_power: number | null;
  max_power: number | null;
  avg_power: number | null;
  std_power: number | null;
  min_wind: number | null;
  max_wind: number | null;
  avg_wind: number | null;
  std_wind: number | null;
  avg_voltage: number | null;
  avg_current: number | null;
  total_energy_kwh: number;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const HistoricalPage: React.FC = () => {
  const { turbines, summary } = useRealtime();
  const navigate = useNavigate();

  const [turbineId, setTurbineId] = useState('');
  const [parameter, setParameter] = useState<'power' | 'voltage' | 'current' | 'wind_speed' | 'rpm'>('voltage');
  const [from, setFrom] = useState(() => toLocalDateTimeInput(new Date(Date.now() - 24 * 3600 * 1000)));
  const [to, setTo] = useState(() => toLocalDateTimeInput(new Date()));
  const [dataScope, setDataScope] = useState<'demo' | 'actual'>(summary?.demo_mode ? 'demo' : 'actual');
  const [readings, setReadings] = useState<TelemetryPoint[]>([]);
  const [stats, setStats] = useState<HistoryStats | null>(null);
  const [bucketSec, setBucketSec] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        from: new Date(from).toISOString(),
        to: new Date(to).toISOString(),
        dataScope,
      });
      if (turbineId) q.set('turbineId', turbineId);
      const res = await apiRequest<{
        readings: TelemetryPoint[];
        statistics: HistoryStats;
        aggregated_bucket_sec: number;
      }>(`/telemetry/history?${q.toString()}`);
      setReadings(res.readings);
      setStats(res.statistics);
      setBucketSec(res.aggregated_bucket_sec);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 20 }],
      grid: { left: 52, right: 24, top: 24, bottom: 52 },
      xAxis: {
        type: 'category',
        data: readings.map((r) => formatWIB(r.recorded_at)),
      },
      yAxis: { type: 'value' },
      series: [
        {
          name: parameter.toUpperCase(),
          type: 'line',
          smooth: true,
          connectNulls: true,
          showSymbol: false,
          lineStyle: { width: 2, color: '#007AFF' },
          areaStyle: { opacity: 0.14 },
          data: readings.map((r) => r[parameter]),
        },
      ],
    }),
    [readings, parameter]
  );

  const selectedCode = turbines.find((t) => t.id === turbineId)?.turbine_code || '';
  const exportQuery = new URLSearchParams({
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    dataScope,
    ...(selectedCode ? { turbineCode: selectedCode } : {}),
  });

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <History className="w-5 h-5 text-appleBlue" /> Historical Data & Statistik Pengukuran
          </h2>
          <p className="text-xs text-slate-400">
            Akses khusus Administrator & Researcher · Mendukung agregasi otomatis untuk rentang panjang.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={getExportUrl(`/database/export?format=csv&${exportQuery.toString()}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200/80 dark:bg-white/10 text-xs font-medium hover:bg-appleBlue/20"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <a
            href={getExportUrl(`/database/export?format=xlsx&${exportQuery.toString()}`)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sysGreen/15 text-sysGreen text-xs font-medium hover:bg-sysGreen/25"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
          </a>
          <button
            onClick={() => navigate('/reports')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-appleBlue text-white text-xs font-semibold hover:bg-blue-600"
          >
            <FileText className="w-3.5 h-3.5" /> Buat Laporan PDF
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="glass-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <div>
          <label className="block text-slate-400 mb-1">Turbin</label>
          <select
            value={turbineId}
            onChange={(e) => setTurbineId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
          >
            <option value="" className="bg-slate-900">Semua Turbin</option>
            {turbines.map((t) => (
              <option key={t.id} value={t.id} className="bg-slate-900">
                {t.turbine_code} — {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Parameter</label>
          <select
            value={parameter}
            onChange={(e) => setParameter(e.target.value as typeof parameter)}
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
          >
            <option value="power" className="bg-slate-900">Daya (W)</option>
            <option value="wind_speed" className="bg-slate-900">Kecepatan Angin (m/s)</option>
            <option value="voltage" className="bg-slate-900">Tegangan (V)</option>
            <option value="current" className="bg-slate-900">Arus (A)</option>
            <option value="rpm" className="bg-slate-900">Rotor Speed (RPM)</option>
          </select>
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Dari Tanggal</label>
          <input
            type="datetime-local"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
          />
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Sampai Tanggal</label>
          <input
            type="datetime-local"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
          />
        </div>
        <div>
          <label className="block text-slate-400 mb-1">Sumber Data</label>
          <select
            value={dataScope}
            onChange={(e) => setDataScope(e.target.value as 'demo' | 'actual')}
            className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
          >
            <option value="actual" className="bg-slate-900">Data Penelitian Aktual</option>
            <option value="demo" className="bg-slate-900">Data Simulasi (Demo)</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            onClick={loadHistory}
            disabled={loading}
            className="w-full py-2 px-4 rounded-xl bg-appleBlue hover:bg-blue-600 text-white font-semibold"
          >
            {loading ? 'Memuat...' : 'Terapkan Filter'}
          </button>
        </div>
      </div>

      {/* Statistics Summary Cards */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Total Sampel</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{stats.total_records.toLocaleString('id-ID')}</div>
          </div>
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Daya Minimum</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{formatNum(stats.min_power, 1, 'W')}</div>
          </div>
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Daya Maksimum</div>
            <div className="text-lg font-bold tabular-nums mt-0.5 text-appleBlue">{formatNum(stats.max_power, 1, 'W')}</div>
          </div>
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Rata-rata Daya</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{formatNum(stats.avg_power, 1, 'W')}</div>
          </div>
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Std Dev Daya</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{formatNum(stats.std_power, 1, 'W')}</div>
          </div>
          <div className="glass-card p-3.5">
            <div className="text-[11px] text-slate-400">Total Energi</div>
            <div className="text-lg font-bold tabular-nums mt-0.5 text-sysGreen">{formatNum(stats.total_energy_kwh, 4, 'kWh')}</div>
          </div>
        </div>
      )}

      <TelemetryChart
        title={`Grafik Historis — ${parameter.toUpperCase()}`}
        subtitle={bucketSec > 0 ? `Agregasi otomatis per ${bucketSec} detik untuk performa optimal` : 'Resolusi data penuh'}
        option={chartOption}
        height="330px"
      />

      {/* Compact Historical Table */}
      <div className="glass-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-white/10 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="p-3">Timestamp (WIB)</th>
              <th className="p-3">Turbin</th>
              <th className="p-3">V (V)</th>
              <th className="p-3">I (A)</th>
              <th className="p-3">P (W)</th>
              <th className="p-3">Wind (m/s)</th>
              <th className="p-3">RPM</th>
              <th className="p-3">Cp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 tabular-nums">
            {readings.slice(-80).reverse().map((r, i) => (
              <tr key={`${r.recorded_at}-${i}`} className="hover:bg-white/5">
                <td className="p-2.5">{formatWIB(r.recorded_at)}</td>
                <td className="p-2.5 font-mono">{r.turbine_code}</td>
                <td className="p-2.5">{formatNum(r.voltage, 1)}</td>
                <td className="p-2.5">{formatNum(r.current, 2)}</td>
                <td className="p-2.5 font-semibold text-appleBlue">{formatNum(r.power, 1)}</td>
                <td className="p-2.5">{formatNum(r.wind_speed, 2)}</td>
                <td className="p-2.5">{formatNum(r.rpm, 0)}</td>
                <td className="p-2.5">{formatNum(r.power_coefficient, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
