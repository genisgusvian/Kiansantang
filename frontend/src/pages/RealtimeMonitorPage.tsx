import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Brain, Activity, Clock, ShieldCheck } from 'lucide-react';
import { useRealtime } from '../contexts/RealtimeContext';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { CircularGauge } from '../components/CircularGauge';
import { TelemetryChart } from '../components/TelemetryChart';
import { TelemetryPoint } from '../types';
import { formatNum, formatWIB } from '../utils/format';

export const RealtimeMonitorPage: React.FC = () => {
  const { turbines, liveSeriesByTurbine, selectedTurbineId, setSelectedTurbineId } = useRealtime();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [windowMin, setWindowMin] = useState<number>(15);
  const [rangeData, setRangeData] = useState<TelemetryPoint[]>([]);
  const [activeMetric, setActiveMetric] = useState<'power' | 'voltage' | 'current' | 'wind_speed' | 'rpm' | 'power_coefficient'>('voltage');
  const [intelSummary, setIntelSummary] = useState<{ summary_id: string; classification: string; recommendations: string[] } | null>(null);

  const queryTid = searchParams.get('turbine');
  const currentId = queryTid || selectedTurbineId || turbines[0]?.id || '';
  const turbine = turbines.find((t) => t.id === currentId);

  useEffect(() => {
    if (queryTid && queryTid !== selectedTurbineId) setSelectedTurbineId(queryTid);
  }, [queryTid, selectedTurbineId, setSelectedTurbineId]);

  useEffect(() => {
    if (!currentId) return;
    let active = true;
    const fetchRange = () => {
      apiRequest<{ readings: TelemetryPoint[] }>(`/telemetry/realtime?turbineId=${currentId}&minutes=${windowMin}`)
        .then((res) => {
          if (active) setRangeData(res.readings);
        })
        .catch(() => {});
    };

    fetchRange();
    const pollMs = windowMin <= 15 ? 5000 : windowMin <= 60 ? 15000 : 30000;
    const timer = setInterval(fetchRange, pollMs);

    apiRequest<{ summaries: { turbine_id: string; summary_id: string; classification: string; recommendations: string[] }[] }>(
      '/analytics/intelligence'
    )
      .then((res) => {
        if (!active) return;
        const match = res.summaries.find((s) => s.turbine_id === currentId);
        setIntelSummary(match || null);
      })
      .catch(() => {});

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentId, windowMin]);

  const series = useMemo(() => {
    if (windowMin <= 15) {
      const cutoff = Date.now() - windowMin * 60 * 1000;
      const liveFiltered = (liveSeriesByTurbine[currentId] || []).filter(
        (p) => new Date(p.recorded_at).getTime() >= cutoff
      );
      if (rangeData.length > 0 && rangeData.length >= liveFiltered.length) {
        return rangeData;
      }
      return liveFiltered.length > 0 ? liveFiltered : rangeData;
    }
    return rangeData;
  }, [currentId, liveSeriesByTurbine, rangeData, windowMin]);

  const prevPoint = series.length >= 2 ? series[series.length - 2] : null;

  const metricMeta: Record<typeof activeMetric, { label: string; unit: string; color: string }> = {
    power: { label: 'Daya Listrik', unit: 'W', color: '#007AFF' },
    wind_speed: { label: 'Kecepatan Angin', unit: 'm/s', color: '#00C7BE' },
    voltage: { label: 'Tegangan', unit: 'V', color: '#5E5CE6' },
    current: { label: 'Arus Listrik', unit: 'A', color: '#FF9F0A' },
    rpm: { label: 'Kecepatan Rotor', unit: 'RPM', color: '#30D158' },
    power_coefficient: { label: 'Koefisien Daya (Cp)', unit: 'Cp', color: '#38BDF8' },
  };

  const timeRanges =
    user?.role === 'guest'
      ? [
          { label: '1 Menit', min: 1 },
          { label: '5 Menit', min: 5 },
          { label: '15 Menit', min: 15 },
        ]
      : [
          { label: '1m', min: 1 },
          { label: '5m', min: 5 },
          { label: '15m', min: 15 },
          { label: '30m', min: 30 },
          { label: '1j', min: 60 },
          { label: '6j', min: 360 },
          { label: '24j', min: 1440 },
        ];

  const mainChartOption = useMemo(() => {
    const meta = metricMeta[activeMetric];
    return {
      tooltip: { trigger: 'axis' },
      dataZoom: [{ type: 'inside' }],
      grid: { left: 52, right: 24, top: 24, bottom: 32 },
      xAxis: {
        type: 'category',
        data: series.map((p) =>
          windowMin >= 360
            ? formatWIB(p.recorded_at, true).replace(' WIB', '')
            : formatWIB(p.recorded_at, false).replace(' WIB', '')
        ),
      },
      yAxis: { type: 'value', name: meta.unit },
      series: [
        {
          name: meta.label,
          type: 'line',
          smooth: true,
          connectNulls: true,
          showSymbol: false,
          lineStyle: { width: 2.5, color: meta.color },
          itemStyle: { color: meta.color },
          areaStyle: { opacity: 0.16 },
          data: series.map((p) => p[activeMetric]),
        },
      ],
    };
  }, [series, activeMetric]); // eslint-disable-line react-hooks/exhaustive-deps

  const windPowerScatterOption = useMemo(
    () => ({
      tooltip: {
        trigger: 'item',
        formatter: (p: { value: number[] }) => `Angin: ${p.value[0]} m/s<br/>Daya: ${p.value[1]} W`,
      },
      grid: { left: 52, right: 24, top: 24, bottom: 36 },
      xAxis: { type: 'value', name: 'Wind Speed (m/s)', nameLocation: 'middle', nameGap: 24 },
      yAxis: { type: 'value', name: 'Power (W)' },
      series: [
        {
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { color: '#00C7BE', opacity: 0.85 },
          data: series
            .filter((p) => p.wind_speed !== null && p.power !== null)
            .map((p) => [p.wind_speed, p.power]),
        },
      ],
    }),
    [series]
  );

  if (!turbine) {
    return (
      <div className="p-6 text-sm text-slate-400">
        Belum ada turbin angin yang aktif. Administrator dapat menambahkan turbin melalui menu Wind Turbines.
      </div>
    );
  }

  const offline = turbine.connection_state === 'offline';

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 space-y-6 max-w-[1600px] mx-auto">
      {/* Top Selector & Status Bar */}
      <div className="glass-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-appleBlue" />
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Realtime Monitoring — {turbine.name} ({turbine.turbine_code})
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {turbine.location_name} · Kapasitas {turbine.nominal_capacity_w} W · Rotor Ø {turbine.rotor_diameter_m} m
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={turbine.id}
            onChange={(e) => setSelectedTurbineId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium focus:outline-none focus:border-appleBlue"
          >
            {turbines.map((t) => (
              <option key={t.id} value={t.id} className="bg-slate-900 text-white">
                {t.turbine_code} — {t.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 text-xs">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{formatWIB(turbine.last_seen_at)}</span>
          </div>

          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
              turbine.connection_state === 'online'
                ? 'bg-sysGreen/15 text-sysGreen'
                : turbine.connection_state === 'warning'
                ? 'bg-warnAmber/15 text-warnAmber'
                : 'bg-critRed/15 text-critRed'
            }`}
          >
            {turbine.connection_state.toUpperCase()} · {turbine.performance_class}
          </span>
        </div>
      </div>

      {/* Circular Gauges Grid (Semua parameter utama + sensor lingkungan) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        <CircularGauge
          label="Tegangan"
          value={turbine.last_voltage}
          previousValue={prevPoint?.voltage}
          unit="V"
          max={turbine.max_voltage_v}
          warningThreshold={turbine.max_voltage_v * 0.85}
          criticalThreshold={turbine.max_voltage_v}
          accentColor="#5E5CE6"
        />
        <CircularGauge
          label="Arus"
          value={turbine.last_current}
          previousValue={prevPoint?.current}
          unit="A"
          max={turbine.max_current_a}
          warningThreshold={turbine.max_current_a * 0.85}
          criticalThreshold={turbine.max_current_a}
          accentColor="#FF9F0A"
          digits={2}
        />
        <CircularGauge
          label="Daya"
          value={turbine.last_power}
          previousValue={prevPoint?.power}
          unit="W"
          max={turbine.max_power_w}
          warningThreshold={turbine.nominal_capacity_w * 0.9}
          criticalThreshold={turbine.max_power_w}
          accentColor="#007AFF"
        />
        <CircularGauge
          label="Angin"
          value={turbine.last_wind_speed}
          previousValue={prevPoint?.wind_speed}
          unit="m/s"
          max={turbine.max_wind_speed}
          warningThreshold={turbine.rated_wind_speed}
          criticalThreshold={turbine.max_wind_speed * 0.92}
          accentColor="#00C7BE"
        />
        <CircularGauge
          label="Rotor Speed"
          value={turbine.last_rpm}
          previousValue={prevPoint?.rpm}
          unit="RPM"
          max={turbine.max_rpm}
          warningThreshold={turbine.max_rpm * 0.85}
          criticalThreshold={turbine.max_rpm}
          accentColor="#30D158"
          digits={0}
        />
        <CircularGauge
          label="Power Coefficient"
          value={turbine.last_cp}
          unit="Cp"
          max={0.6}
          accentColor="#38BDF8"
          digits={3}
        />
        <CircularGauge
          label="Turbine Efficiency"
          value={turbine.last_efficiency}
          unit="%"
          max={100}
          accentColor="#30D158"
          digits={1}
        />
        <CircularGauge
          label="Temperature"
          value={turbine.last_temperature}
          unit="°C"
          max={60}
          accentColor="#F97316"
          digits={1}
        />
        <CircularGauge
          label="Humidity"
          value={turbine.last_humidity}
          unit="%"
          max={100}
          accentColor="#06B6D4"
          digits={1}
        />
        <CircularGauge
          label="Atmospheric Pressure"
          value={turbine.last_pressure}
          unit="hPa"
          min={950}
          max={1050}
          accentColor="#8B5CF6"
          digits={1}
        />
      </div>

      {/* Status Summary Strip (Energy, Operating Status, Performance Classification) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">Energi Terakumulasi</div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatNum(turbine.last_energy_kwh, 4, 'kWh')}
            </div>
          </div>
          <ShieldCheck className="w-7 h-7 text-sysGreen opacity-80" />
        </div>
        <div className="glass-card p-4 md:col-span-2 flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-appleBlue/15 text-appleBlue shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-appleBlue uppercase tracking-wider">
                KIANSANTANG Intelligence
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 font-medium">
                {intelSummary?.classification || turbine.performance_class}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {intelSummary?.summary_id || 'Mengumpulkan data aktual untuk analisis kondisi operasional turbin...'}
            </p>
          </div>
        </div>
      </div>

      {/* Realtime ECharts Controls + Charts */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(metricMeta) as (keyof typeof metricMeta)[]).map((k) => (
              <button
                key={k}
                onClick={() => setActiveMetric(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                  activeMetric === k
                    ? 'bg-appleBlue text-white'
                    : 'bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-white/15'
                }`}
              >
                {metricMeta[k].label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {timeRanges.map((r) => (
              <button
                key={r.min}
                onClick={() => setWindowMin(r.min)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  windowMin === r.min
                    ? 'bg-windCyan text-midnight font-semibold'
                    : 'bg-slate-200/70 dark:bg-white/5 text-slate-500 dark:text-slate-300'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <TelemetryChart
            title={`${metricMeta[activeMetric].label} vs Waktu`}
            subtitle={`Rolling window ${windowMin} menit · Zona waktu WIB`}
            option={mainChartOption}
            height="300px"
            className="lg:col-span-2"
          />
          <TelemetryChart
            title="Wind Speed vs Power"
            subtitle="Sebaran titik daya terhadap kecepatan angin"
            option={windPowerScatterOption}
            height="300px"
          />
        </div>
      </div>
    </div>
  );
};
