import React, { useState } from 'react';
import { FileText, Printer, Eye } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { useAuth } from '../contexts/AuthContext';
import { LogoCitaITB } from '../components/LogoCitaITB';
import { TelemetryChart } from '../components/TelemetryChart';
import { formatNum, formatWIB } from '../utils/format';

interface GeneratedReportPayload {
  report_code: string;
  title: string;
  report_type: string;
  period_start: string;
  period_end: string;
  generated_at: string;
  generated_by: string;
  is_demo: boolean;
  turbines: {
    turbine: {
      id: string;
      turbine_code: string;
      name: string;
      location_name: string;
      nominal_capacity_w: number;
      rotor_diameter_m: number;
    };
    statistics: {
      sample_count: number;
      avg_voltage: number | null;
      max_voltage: number | null;
      avg_current: number | null;
      max_current: number | null;
      avg_power: number | null;
      peak_power: number | null;
      avg_wind_speed: number | null;
      max_wind_speed: number | null;
      avg_rpm: number | null;
      max_rpm: number | null;
      avg_cp: number | null;
      total_energy_kwh: number;
    };
    series: {
      recorded_at: string;
      voltage: number | null;
      current: number | null;
      power: number | null;
      wind_speed: number | null;
      rpm: number | null;
    }[];
    anomalies: {
      detected_at: string;
      anomaly_type: string;
      severity: string;
      description: string;
      recommendation: string | null;
    }[];
    intelligence: {
      classification: string;
      summary_id: string;
      recommendations: string[];
    } | null;
  }[];
}

export const ReportCenterPage: React.FC = () => {
  const { turbines, summary, pushToast } = useRealtime();
  const { identity } = useAuth();

  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly' | 'annual' | 'custom' | 'comparison'>('daily');
  const [title, setTitle] = useState('Laporan Monitoring dan Evaluasi Performa Turbin Angin');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => (turbines[0] ? [turbines[0].id] : []));
  const toLocalDt = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [from, setFrom] = useState(() => toLocalDt(new Date(Date.now() - 24 * 3600 * 1000)));
  const [to, setTo] = useState(() => toLocalDt(new Date()));
  const [dataScope, setDataScope] = useState<'demo' | 'actual'>(summary?.demo_mode ? 'demo' : 'actual');
  const [report, setReport] = useState<GeneratedReportPayload | null>(null);
  const [generating, setGenerating] = useState(false);

  const toggleTurbine = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleGenerate = async () => {
    const ids = selectedIds.length > 0 ? selectedIds : turbines.slice(0, 1).map((t) => t.id);
    if (ids.length === 0) return;
    setGenerating(true);
    try {
      const res = await apiRequest<GeneratedReportPayload>('/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          title,
          report_type: reportType,
          turbine_ids: ids,
          period_start: new Date(from).toISOString(),
          period_end: new Date(to).toISOString(),
          data_scope: dataScope,
        }),
      });
      setReport(res);
      pushToast({ severity: 'normal', title: 'Laporan Siap', message: `Kode laporan ${res.report_code} berhasil dibuat.` });
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal Membuat Laporan', message: (err as Error).message });
    } finally {
      setGenerating(false);
    }
  };

  const makeLineOpt = (label: string, color: string, data: (number | null)[], times: string[]) => ({
    animation: false,
    grid: { left: 45, right: 16, top: 20, bottom: 26 },
    xAxis: { type: 'category', data: times, axisLabel: { fontSize: 9 } },
    yAxis: { type: 'value', axisLabel: { fontSize: 9 } },
    series: [{ name: label, type: 'line', showSymbol: false, lineStyle: { width: 1.8, color }, data }],
  });

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1200px] mx-auto space-y-6">
      {/* Configuration Controls (Hidden on Print) */}
      <div className="no-print space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <FileText className="w-5 h-5 text-appleBlue" /> KIANSANTANG Report Center
            </h2>
            <p className="text-xs text-slate-400">
              Pembuatan laporan penelitian & operasional format A4 resmi CITA ITB (siap cetak / simpan PDF).
            </p>
          </div>
          {report && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sysGreen text-midnight font-semibold text-xs hover:opacity-90"
            >
              <Printer className="w-4 h-4" /> Print / Save as PDF (A4)
            </button>
          )}
        </div>

        <div className="glass-card p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-400 mb-1">Judul Laporan</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Jenis Laporan</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as typeof reportType)}
                className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
              >
                <option value="daily" className="bg-slate-900">Daily Report</option>
                <option value="weekly" className="bg-slate-900">Weekly Report</option>
                <option value="monthly" className="bg-slate-900">Monthly Report</option>
                <option value="annual" className="bg-slate-900">Annual Report</option>
                <option value="custom" className="bg-slate-900">Custom Period</option>
                <option value="comparison" className="bg-slate-900">Multi-Turbine Comparison</option>
              </select>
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
            <div>
              <label className="block text-slate-400 mb-1">Periode Awal</label>
              <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Periode Akhir</label>
              <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <button
                onClick={handleGenerate}
                disabled={generating}
                className="w-full py-2.5 px-4 rounded-xl bg-appleBlue hover:bg-blue-600 text-white font-semibold flex items-center justify-center gap-2"
              >
                <Eye className="w-4 h-4" />
                <span>{generating ? 'Menyusun Laporan...' : 'Preview & Generate Laporan A4'}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="text-slate-400 mb-1.5">Pilih Turbin dalam Laporan:</div>
            <div className="flex flex-wrap gap-2">
              {turbines.map((t) => {
                const checked = selectedIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTurbine(t.id)}
                    className={`px-3 py-1.5 rounded-xl border text-xs transition ${
                      checked ? 'bg-appleBlue/20 border-appleBlue text-appleBlue font-semibold' : 'border-white/10 text-slate-400'
                    }`}
                  >
                    {t.turbine_code} — {t.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Institutional A4 Report Preview & Printable Document */}
      {report && (
        <article className="a4-sheet bg-white text-slate-900 rounded-2xl shadow-2xl p-8 sm:p-10 space-y-6 border border-slate-200">
          {/* 1-9. Header Institusi, Logo Resmi CITA ITB, Metadata Laporan */}
          <header className="flex items-start justify-between gap-4 pb-5 border-b-2 border-[#0B1220]">
            <div className="space-y-1">
              <LogoCitaITB size="md" />
              <div className="text-xl font-bold tracking-tight text-[#0B1220] pt-1">{identity.platform_name}</div>
              <div className="text-xs font-medium text-slate-600">{identity.full_name}</div>
              <div className="text-[11px] text-slate-500">{identity.institution}</div>
            </div>
            <div className="text-right text-xs space-y-1">
              <div className="inline-block px-2.5 py-0.5 rounded bg-[#0B1220] text-white font-mono text-[11px]">
                {report.report_code}
              </div>
              {report.is_demo && (
                <div className="text-[10px] font-bold text-amber-700 uppercase">DATA SIMULASI (DEMO MODE)</div>
              )}
              <div className="text-slate-600">Tipe: <strong className="uppercase">{report.report_type}</strong></div>
              <div className="text-slate-600">Dibuat: {formatWIB(report.generated_at)}</div>
              <div className="text-slate-600">Penyusun: {report.generated_by}</div>
            </div>
          </header>

          <div>
            <h1 className="text-2xl font-bold text-[#0B1220]">{report.title}</h1>
            <p className="text-xs text-slate-600 mt-1">
              Periode Evaluasi: <strong>{formatWIB(report.period_start)}</strong> s.d. <strong>{formatWIB(report.period_end)}</strong>
            </p>
          </div>

          {report.turbines.map((item, idx) => {
            const times = item.series.map((s) => formatWIB(s.recorded_at, false).replace(' WIB', ''));
            return (
              <section key={item.turbine.id} className={`space-y-5 ${idx > 0 ? 'page-break pt-4' : ''}`}>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2 text-xs">
                  <div>
                    <div className="text-sm font-bold text-[#0B1220]">
                      {item.turbine.name} ({item.turbine.turbine_code})
                    </div>
                    <div className="text-slate-600">Lokasi: {item.turbine.location_name}</div>
                  </div>
                  <div className="text-right text-slate-600">
                    <div>Kapasitas Nominal: <strong>{item.turbine.nominal_capacity_w} W</strong></div>
                    <div>Diameter Rotor: <strong>{item.turbine.rotor_diameter_m} m</strong></div>
                  </div>
                </div>

                {/* 10. Ringkasan Eksekutif & 18. Analisis Performa */}
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#0B1220] mb-1.5">
                    Ringkasan Eksekutif & Analisis Performa
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-700">
                    {item.intelligence?.summary_id ||
                      `Selama periode laporan, tercatat ${item.statistics.sample_count} sampel pengukuran dengan total produksi energi ${formatNum(item.statistics.total_energy_kwh, 4, 'kWh')}.`}
                  </p>
                </div>

                {/* 11 & 17. Statistik Pengukuran & Total Energi */}
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#0B1220] mb-2">
                    Statistik Pengukuran & Produksi Energi
                  </h2>
                  <table className="w-full text-xs border border-slate-300">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2 border border-slate-300 text-left">Parameter</th>
                        <th className="p-2 border border-slate-300 text-right">Rata-rata</th>
                        <th className="p-2 border border-slate-300 text-right">Maksimum</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums">
                      <tr><td className="p-2 border border-slate-300">Tegangan (V)</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.avg_voltage, 2)}</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.max_voltage, 2)}</td></tr>
                      <tr><td className="p-2 border border-slate-300">Arus (A)</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.avg_current, 3)}</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.max_current, 3)}</td></tr>
                      <tr><td className="p-2 border border-slate-300">Daya Listrik (W)</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.avg_power, 2)}</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.peak_power, 2)}</td></tr>
                      <tr><td className="p-2 border border-slate-300">Kecepatan Angin (m/s)</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.avg_wind_speed, 2)}</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.max_wind_speed, 2)}</td></tr>
                      <tr><td className="p-2 border border-slate-300">Kecepatan Rotor (RPM)</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.avg_rpm, 1)}</td><td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.max_rpm, 1)}</td></tr>
                      <tr className="bg-slate-50 font-semibold">
                        <td className="p-2 border border-slate-300">Total Energi & Rata-rata Cp</td>
                        <td className="p-2 border border-slate-300 text-right">{formatNum(item.statistics.total_energy_kwh, 4, 'kWh')}</td>
                        <td className="p-2 border border-slate-300 text-right">Cp: {formatNum(item.statistics.avg_cp, 4)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 12-16. Grafik Tegangan, Arus, Daya, Kecepatan Angin, RPM */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <TelemetryChart title="Grafik Daya (W)" option={makeLineOpt('Power', '#007AFF', item.series.map((s) => s.power), times)} height="175px" className="!bg-slate-50 !border-slate-200 !shadow-none !text-slate-900" />
                  <TelemetryChart title="Grafik Kecepatan Angin (m/s)" option={makeLineOpt('Wind', '#00C7BE', item.series.map((s) => s.wind_speed), times)} height="175px" className="!bg-slate-50 !border-slate-200 !shadow-none !text-slate-900" />
                  <TelemetryChart title="Grafik Tegangan (V)" option={makeLineOpt('Voltage', '#5E5CE6', item.series.map((s) => s.voltage), times)} height="175px" className="!bg-slate-50 !border-slate-200 !shadow-none !text-slate-900" />
                  <TelemetryChart title="Grafik Arus (A)" option={makeLineOpt('Current', '#FF9F0A', item.series.map((s) => s.current), times)} height="175px" className="!bg-slate-50 !border-slate-200 !shadow-none !text-slate-900" />
                  <TelemetryChart title="Grafik Kecepatan Rotor (RPM)" option={makeLineOpt('RPM', '#30D158', item.series.map((s) => s.rpm), times)} height="175px" className="md:col-span-2 !bg-slate-50 !border-slate-200 !shadow-none !text-slate-900" />
                </div>

                {/* 19. Catatan Anomali */}
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#0B1220] mb-1.5">Catatan Anomali</h2>
                  {item.anomalies.length === 0 ? (
                    <p className="text-xs text-slate-600">Tidak tercatat anomali kritis selama periode evaluasi ini.</p>
                  ) : (
                    <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
                      {item.anomalies.slice(0, 8).map((a, i) => (
                        <li key={i}>
                          <strong>{formatWIB(a.detected_at)}</strong> — [{a.anomaly_type}] {a.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 20 & 21. Kesimpulan & Rekomendasi */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <h3 className="font-bold uppercase text-[#0B1220] mb-1">Kesimpulan</h3>
                    <p className="text-slate-700 leading-relaxed">
                      Klasifikasi performa {item.turbine.turbine_code}: <strong>{item.intelligence?.classification || 'Terpantau'}</strong>. Total sampel valid: {item.statistics.sample_count} titik data.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <h3 className="font-bold uppercase text-[#0B1220] mb-1">Rekomendasi</h3>
                    <ul className="list-disc pl-4 text-slate-700 space-y-1">
                      {(item.intelligence?.recommendations || ['Lanjutkan pemantauan berkala dan verifikasi kalibrasi sensor.']).map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            );
          })}

          {/* 22. Footer Institusi & Nomor Halaman */}
          <footer className="pt-4 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
            <span>{identity.platform_name} — {identity.tagline_primary} · {identity.developed_by}</span>
            <span>Dokumen Resmi Pemantauan · {report.report_code} · Hal. 1</span>
          </footer>
        </article>
      )}
    </div>
  );
};
