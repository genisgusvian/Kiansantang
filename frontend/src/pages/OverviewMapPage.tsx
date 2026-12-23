import React, { useMemo, useState } from 'react';
import {
  PanelRightClose,
  PanelRightOpen,
  ChevronUp,
  ChevronDown,
  Zap,
  Wind,
  Activity,
  Radio,
  Database,
  AlertTriangle,
  Award,
  X,
} from 'lucide-react';
import { useRealtime } from '../contexts/RealtimeContext';
import { TurbineMap } from '../components/TurbineMap';
import { TelemetryChart } from '../components/TelemetryChart';
import { formatNum, formatWIB } from '../utils/format';

interface OverviewMapPageProps {
  mapOnly?: boolean;
}

function isDesktopViewport(): boolean {
  return typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
}

export const OverviewMapPage: React.FC<OverviewMapPageProps> = ({ mapOnly = false }) => {
  const { turbines, summary, selectedTurbineId, setSelectedTurbineId, liveSeriesByTurbine } = useRealtime();
  const [rightPanelOpen, setRightPanelOpen] = useState(() => !mapOnly && isDesktopViewport());
  const [trendOpen, setTrendOpen] = useState(() => !mapOnly && isDesktopViewport());

  const activeSeries = useMemo(() => {
    const targetId = selectedTurbineId || turbines[0]?.id;
    return targetId ? liveSeriesByTurbine[targetId] || [] : [];
  }, [selectedTurbineId, turbines, liveSeriesByTurbine]);

  const activeTurbine = turbines.find((t) => t.id === (selectedTurbineId || turbines[0]?.id));

  const trendOption = useMemo(() => {
    const times = activeSeries.map((p) => formatWIB(p.recorded_at, false).replace(' WIB', ''));
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 42, top: 32, bottom: 24 },
      xAxis: { type: 'category', data: times, axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: 'value', name: 'V', axisLabel: { fontSize: 10 } },
        { type: 'value', name: 'A', axisLabel: { fontSize: 10 } },
      ],
      series: [
        {
          name: 'Tegangan (V)',
          type: 'line',
          smooth: true,
          showSymbol: false,
          areaStyle: { opacity: 0.16 },
          lineStyle: { width: 2.2, color: '#5E5CE6' },
          itemStyle: { color: '#5E5CE6' },
          data: activeSeries.map((p) => p.voltage),
        },
        {
          name: 'Arus (A)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 2, color: '#FF9F0A' },
          itemStyle: { color: '#FF9F0A' },
          data: activeSeries.map((p) => p.current),
        },
      ],
    };
  }, [activeSeries]);

  return (
    <div className="relative h-[calc(100dvh-3.5rem-60px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:h-[calc(100dvh-4rem-60px-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] md:h-[calc(100dvh-4rem)] w-full flex flex-col overflow-hidden">
      {/* Main Dominant Interactive Map Area */}
      <div className="relative flex-1 min-h-[260px]">
        <TurbineMap
          turbines={turbines}
          selectedTurbineId={selectedTurbineId}
          onSelectTurbine={(id) => {
            setSelectedTurbineId(id);
            if (id && !isDesktopViewport()) {
              setRightPanelOpen(false);
            }
          }}
          className="h-full w-full"
        />

        {/* Mobile Quick KPI Summary Pill (Tap to open full summary sheet) */}
        {!rightPanelOpen && (
          <button
            onClick={() => {
              if (!isDesktopViewport()) setSelectedTurbineId(null);
              setRightPanelOpen(true);
            }}
            className="md:hidden absolute top-14 left-3 right-3 z-[385] glass-pill px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px] active:scale-[0.99] transition"
          >
            <span className="inline-flex items-center gap-1.5 font-semibold text-sysGreen shrink-0">
              <span className="w-2 h-2 rounded-full bg-sysGreen animate-pulse" />
              {summary?.online_turbines ?? 0}/{summary?.total_turbines ?? 0} On
            </span>
            <span className="truncate font-semibold tabular-nums text-slate-800 dark:text-white">
              <span className="text-indigo-400">{formatNum(summary?.total_voltage_v, 1, 'V')}</span>
              <span className="mx-1.5 text-slate-400">·</span>
              <span className="text-warnAmber">{formatNum(summary?.total_current_a, 2, 'A')}</span>
            </span>
            <span className="text-[10px] font-semibold text-appleBlue shrink-0">Ringkasan ›</span>
          </button>
        )}

        {/* Desktop Toggle Right Floating Panel Button */}
        <button
          onClick={() => setRightPanelOpen((v) => !v)}
          className="hidden md:flex absolute top-16 right-4 z-[400] glass-pill px-3 py-2 rounded-xl items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-white hover:border-appleBlue/50 transition"
        >
          {rightPanelOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          <span>{rightPanelOpen ? 'Sembunyikan Panel' : 'Panel Ringkasan'}</span>
        </button>

        {/* Right Floating Monitoring Summary Panel (Bottom-Sheet on Mobile, Floating Right Card on Desktop) */}
        {rightPanelOpen && (
          <aside className="absolute inset-x-2.5 bottom-2.5 max-h-[70%] md:inset-x-auto md:max-h-none md:top-28 md:right-4 md:bottom-6 z-[410] md:w-[356px] glass-panel rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Global Monitoring Summary
                </h2>
                <p className="text-[11px] text-slate-400 truncate">
                  Terakhir diterima: {formatWIB(summary?.last_data_received_at, false)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sysGreen/15 text-sysGreen">
                  {summary?.online_turbines ?? 0}/{summary?.total_turbines ?? 0} Online
                </span>
                <button
                  onClick={() => setRightPanelOpen(false)}
                  className="md:hidden p-1.5 rounded-lg bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300"
                  aria-label="Tutup Ringkasan"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Primary KPI Grid */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 p-3">
                  <div className="text-[11px] text-indigo-400 font-medium flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-[#5E5CE6]" /> Total Tegangan
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                    {formatNum(summary?.total_voltage_v, 1, 'V')}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
                  <div className="text-[11px] text-warnAmber font-medium flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-warnAmber" /> Total Arus
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                    {formatNum(summary?.total_current_a, 2, 'A')}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-windCyan" /> Rerata Angin
                  </div>
                  <div className="text-base font-semibold tabular-nums mt-1">
                    {formatNum(summary?.avg_wind_speed, 2, 'm/s')}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-warnAmber" /> Anomali Aktif
                  </div>
                  <div className="text-base font-semibold tabular-nums mt-1">
                    {summary?.active_anomalies ?? 0}
                  </div>
                </div>
              </div>

              {/* Highest Voltage Turbine */}
              <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/25 p-3 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-indigo-400 font-semibold flex items-center gap-1">
                    <Award className="w-3.5 h-3.5" /> Tegangan Tertinggi Saat Ini
                  </div>
                  <div className="text-xs font-semibold truncate mt-0.5">
                    {summary?.top_turbine ? `${summary.top_turbine.name} (${summary.top_turbine.turbine_code})` : 'Belum ada data aktif'}
                  </div>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <div className="text-sm font-bold tabular-nums text-[#5E5CE6] dark:text-indigo-300">
                    {summary?.top_turbine ? formatNum(summary.top_turbine.voltage_v, 1, 'V') : '—'}
                  </div>
                  {summary?.top_turbine && (
                    <div className="text-[11px] font-semibold tabular-nums text-warnAmber">
                      {formatNum(summary.top_turbine.current_a, 2, 'A')}
                    </div>
                  )}
                </div>
              </div>

              {/* Infrastructure Health */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl bg-slate-100/70 dark:bg-white/5 px-3 py-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Radio className="w-3.5 h-3.5" /> MQTT
                  </span>
                  <span className={summary?.mqtt?.connected ? 'text-sysGreen font-semibold' : 'text-warnAmber font-semibold'}>
                    {summary?.mqtt?.connected ? 'Online' : 'Standby'}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-100/70 dark:bg-white/5 px-3 py-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <Database className="w-3.5 h-3.5" /> DB
                  </span>
                  <span className={summary?.database?.connected ? 'text-sysGreen font-semibold' : 'text-critRed font-semibold'}>
                    {summary?.database?.connected ? `${summary.database.latencyMs}ms` : 'Offline'}
                  </span>
                </div>
              </div>

              {/* Live Fleet Breakdown */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  <span>Status Turbin ({summary?.online_turbines ?? 0} On · {summary?.offline_turbines ?? 0} Off)</span>
                </div>
                <div className="space-y-1.5">
                  {turbines.map((t) => {
                    const badge =
                      t.connection_state === 'online'
                        ? 'bg-sysGreen/15 text-sysGreen'
                        : t.connection_state === 'warning'
                        ? 'bg-warnAmber/15 text-warnAmber'
                        : 'bg-critRed/15 text-critRed';
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          setSelectedTurbineId(t.id);
                          if (!isDesktopViewport()) setRightPanelOpen(false);
                        }}
                        className={`w-full p-2.5 rounded-xl border text-left transition flex items-center justify-between ${
                          selectedTurbineId === t.id
                            ? 'bg-appleBlue/12 border-appleBlue/40'
                            : 'bg-slate-50/70 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/[0.06] hover:bg-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{t.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {t.turbine_code} · {formatNum(t.last_wind_speed, 1, 'm/s')}
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <div className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                            <span>{formatNum(t.last_voltage, 1, 'V')}</span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className="text-warnAmber">{formatNum(t.last_current, 2, 'A')}</span>
                          </div>
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${badge}`}>
                            {t.connection_state}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Collapsible Bottom Realtime Trend Drawer */}
      {!mapOnly && (
        <div className="border-t border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0B1220]/95 backdrop-blur-xl z-10">
          <button
            onClick={() => setTrendOpen((v) => !v)}
            className="w-full px-3.5 sm:px-4 py-2.5 sm:py-2 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Activity className="w-4 h-4 text-windCyan shrink-0" />
              <span className="truncate">
                Tren Realtime — {activeTurbine ? `${activeTurbine.name} (${activeTurbine.turbine_code})` : 'Pilih Turbin'}
              </span>
            </span>
            {trendOpen ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronUp className="w-4 h-4 shrink-0" />}
          </button>
          {trendOpen && (
            <div className="px-3 sm:px-4 pb-2.5 sm:pb-3">
              <TelemetryChart
                title="Tegangan & Arus (15 Menit Terakhir)"
                option={trendOption}
                height="155px"
                className="!p-2.5 sm:!p-3"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
