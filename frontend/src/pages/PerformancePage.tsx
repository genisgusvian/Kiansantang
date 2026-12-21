import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, Calculator } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { TelemetryChart } from '../components/TelemetryChart';
import { formatNum } from '../utils/format';

interface PerformanceRow {
  turbine_id: string;
  turbine_code: string;
  name: string;
  location_name: string;
  nominal_capacity_w: number;
  rotor_diameter_m: number;
  air_density_kg_m3: number;
  swept_area_m2: number;
  sample_count: number;
  avg_power_w: number | null;
  peak_power_w: number | null;
  available_wind_power_w: number | null;
  avg_wind_speed: number | null;
  max_wind_speed: number | null;
  avg_cp: number | null;
  capacity_factor_pct: number | null;
  energy_yield_kwh: number;
  operating_hours: number;
  data_completeness_pct: number;
  availability_pct: number;
}

export const PerformancePage: React.FC = () => {
  const { user } = useAuth();
  const [hours, setHours] = useState(user?.role === 'guest' ? 1 : 24);
  const [selectedId, setSelectedId] = useState('');
  const [analyses, setAnalyses] = useState<PerformanceRow[]>([]);
  const [powerCurve, setPowerCurve] = useState<{ wind_speed: number; power: number; rpm: number }[]>([]);

  useEffect(() => {
    const q = new URLSearchParams({ hours: String(hours) });
    if (selectedId) q.set('turbineId', selectedId);
    apiRequest<{ analyses: PerformanceRow[]; power_curve: { wind_speed: number; power: number; rpm: number }[] }>(
      `/analytics/performance?${q.toString()}`
    )
      .then((res) => {
        setAnalyses(res.analyses);
        setPowerCurve(res.power_curve);
        if (!selectedId && res.analyses[0]) setSelectedId(res.analyses[0].turbine_id);
      })
      .catch(() => {});
  }, [hours, selectedId]);

  const comparisonOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: { top: 0 },
      grid: { left: 48, right: 24, top: 34, bottom: 32 },
      xAxis: { type: 'category', data: analyses.map((a) => a.turbine_code) },
      yAxis: { type: 'value', name: 'Watt' },
      series: [
        { name: 'Avg Power (W)', type: 'bar', itemStyle: { color: '#007AFF', borderRadius: [6, 6, 0, 0] }, data: analyses.map((a) => a.avg_power_w ?? 0) },
        { name: 'Peak Power (W)', type: 'bar', itemStyle: { color: '#00C7BE', borderRadius: [6, 6, 0, 0] }, data: analyses.map((a) => a.peak_power_w ?? 0) },
      ],
    }),
    [analyses]
  );

  const curveOption = useMemo(
    () => ({
      tooltip: { trigger: 'item' },
      grid: { left: 52, right: 24, top: 24, bottom: 36 },
      xAxis: { type: 'value', name: 'Wind Speed (m/s)', nameLocation: 'middle', nameGap: 24 },
      yAxis: { type: 'value', name: 'Electrical Power (W)' },
      series: [
        {
          name: 'Power Curve',
          type: 'scatter',
          symbolSize: 7,
          itemStyle: { color: '#30D158', opacity: 0.8 },
          data: powerCurve.map((p) => [p.wind_speed, p.power]),
        },
      ],
    }),
    [powerCurve]
  );

  const windRpmOption = useMemo(
    () => ({
      tooltip: { trigger: 'item' },
      grid: { left: 52, right: 24, top: 24, bottom: 36 },
      xAxis: { type: 'value', name: 'Wind Speed (m/s)', nameLocation: 'middle', nameGap: 24 },
      yAxis: { type: 'value', name: 'Rotor Speed (RPM)' },
      series: [
        {
          name: 'Wind vs RPM',
          type: 'scatter',
          symbolSize: 7,
          itemStyle: { color: '#FF9F0A', opacity: 0.8 },
          data: powerCurve.filter((p) => p.rpm !== null).map((p) => [p.wind_speed, p.rpm]),
        },
      ],
    }),
    [powerCurve]
  );

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-appleBlue" /> Wind Turbine Performance Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Analisis teknik berbasis model fisika CITA ITB: P = V × I · Pwind = ½ρAv³ · A = πD²/4 · Cp = Pelectrical / Pwind
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 border border-white/10 text-xs"
          >
            {analyses.map((a) => (
              <option key={a.turbine_id} value={a.turbine_id} className="bg-slate-900">
                Power Curve: {a.turbine_code}
              </option>
            ))}
          </select>

          {user?.role !== 'guest' && (
            <select
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 border border-white/10 text-xs"
            >
              <option value={1} className="bg-slate-900">1 Jam</option>
              <option value={6} className="bg-slate-900">6 Jam</option>
              <option value={24} className="bg-slate-900">24 Jam</option>
              <option value={168} className="bg-slate-900">7 Hari</option>
              <option value={720} className="bg-slate-900">30 Hari</option>
            </select>
          )}
        </div>
      </div>

      {/* Engineering Formula Reference Note */}
      <div className="glass-card p-3.5 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-300">
        <Calculator className="w-4 h-4 text-windCyan shrink-0" />
        <span>
          Parameter densitas udara (ρ), diameter rotor (D), dan kapasitas nominal diatur per turbin. Nilai tidak dipaksakan apabila data sensor tidak tersedia.
        </span>
      </div>

      {/* Engineering Matrix Table */}
      <div className="glass-card overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-slate-200/70 dark:border-white/10 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="p-3">Turbin</th>
              <th className="p-3">Swept Area</th>
              <th className="p-3">Avg / Peak Power</th>
              <th className="p-3">Wind Power (Avail)</th>
              <th className="p-3">Avg / Max Wind</th>
              <th className="p-3">Avg Cp</th>
              <th className="p-3">Capacity Factor</th>
              <th className="p-3">Energy Yield</th>
              <th className="p-3">Op. Hours</th>
              <th className="p-3">Completeness</th>
              <th className="p-3">Availability</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 tabular-nums">
            {analyses.map((a) => (
              <tr key={a.turbine_id} className="hover:bg-slate-100/50 dark:hover:bg-white/5">
                <td className="p-3">
                  <div className="font-semibold text-slate-900 dark:text-white">{a.turbine_code}</div>
                  <div className="text-[10px] text-slate-400">Ø {a.rotor_diameter_m}m · {a.nominal_capacity_w}W</div>
                </td>
                <td className="p-3">{formatNum(a.swept_area_m2, 2, 'm²')}</td>
                <td className="p-3">
                  {formatNum(a.avg_power_w, 1, 'W')} / <span className="text-appleBlue">{formatNum(a.peak_power_w, 1, 'W')}</span>
                </td>
                <td className="p-3">{formatNum(a.available_wind_power_w, 1, 'W')}</td>
                <td className="p-3">
                  {formatNum(a.avg_wind_speed, 2)} / {formatNum(a.max_wind_speed, 2, 'm/s')}
                </td>
                <td className="p-3 font-semibold text-windCyan">{formatNum(a.avg_cp, 3)}</td>
                <td className="p-3">{formatNum(a.capacity_factor_pct, 1, '%')}</td>
                <td className="p-3">{formatNum(a.energy_yield_kwh, 4, 'kWh')}</td>
                <td className="p-3">{formatNum(a.operating_hours, 2, 'jam')}</td>
                <td className="p-3">{formatNum(a.data_completeness_pct, 1, '%')}</td>
                <td className="p-3">{formatNum(a.availability_pct, 1, '%')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <TelemetryChart title="Multi-Turbine Power Comparison" option={comparisonOption} height="290px" />
        <TelemetryChart title="Power Curve (Wind vs Power)" option={curveOption} height="290px" />
        <TelemetryChart title="Karakteristik Rotor (Wind vs RPM)" option={windRpmOption} height="290px" />
      </div>
    </div>
  );
};
