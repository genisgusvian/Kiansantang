import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CloudSun,
  Wind,
  Compass,
  Thermometer,
  Droplets,
  CloudRain,
  Volume2,
  Sun,
  Gauge,
  RefreshCw,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { TelemetryChart } from '../components/TelemetryChart';
import { formatNum, formatWIB } from '../utils/format';

interface StatBlock {
  min: number | null;
  avg: number | null;
  max: number | null;
  count: number;
}

interface WeatherOverviewResponse {
  station: {
    id: string;
    code: string;
    name: string;
    location: string;
    is_online: boolean;
    last_seen_at: string | null;
  };
  available_stations: { id: string; name: string }[];
  window_minutes: number;
  current: {
    wind_speed: number | null;
    wind_gust: number | null;
    wind_direction_deg: number | null;
    wind_compass: { code: string; label: string };
    beaufort: { scale: number; label: string };
    temperature: number | null;
    humidity: number | null;
    pressure_hpa: number | null;
    heat_index_c: number | null;
    rainfall_mm: number | null;
    rain_rate_mmh: number | null;
    rainfall_category: string;
    noise_db: number | null;
    noise_category: string | null;
    solar_radiation_wm2: number | null;
    uv_index: number | null;
    uv_category: string | null;
    dew_point_c: number | null;
    air_density_kg_m3: number;
  };
  statistics: {
    wind_speed: StatBlock;
    temperature: StatBlock;
    humidity: StatBlock;
    rainfall_mm: StatBlock;
    pressure_hpa: StatBlock;
    solar_radiation_wm2: StatBlock;
    noise_db: StatBlock;
  };
  analysis: {
    dominant_direction: {
      sector: string;
      label: string;
      count: number;
      percentage: number;
      avg_wind_speed: number;
    };
    wind_power_density_avg_wm2: number;
    wind_power_density_peak_wm2: number;
    wind_potential_class: string;
    air_density_kg_m3: number;
    dew_point_c: number | null;
    summary_text_id: string;
    recommendations: string[];
  };
  wind_rose: {
    sector: string;
    label: string;
    count: number;
    percentage: number;
    avg_wind_speed: number;
  }[];
  series: {
    recorded_at: string;
    wind_speed: number | null;
    wind_direction_deg: number | null;
    temperature: number | null;
    humidity: number | null;
    rainfall_mm: number | null;
    noise_db: number | null;
    pressure_hpa: number | null;
    solar_radiation_wm2: number | null;
  }[];
}

export const WeatherStationPage: React.FC = () => {
  const { user } = useAuth();
  const [stationId, setStationId] = useState<'cita' | 'sangiang'>('cita');
  const [windowMin, setWindowMin] = useState<number>(user?.role === 'guest' ? 15 : 60);
  const [data, setData] = useState<WeatherOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const timeRanges =
    user?.role === 'guest'
      ? [{ label: '15 Menit', min: 15 }]
      : [
          { label: '15m', min: 15 },
          { label: '1 Jam', min: 60 },
          { label: '6 Jam', min: 360 },
          { label: '24 Jam', min: 1440 },
          { label: '7 Hari', min: 10080 },
        ];

  const fetchWeather = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await apiRequest<WeatherOverviewResponse>(
          `/weather/overview?station=${stationId}&minutes=${windowMin}`
        );
        setData(res);
      } catch (err) {
        console.error('[WeatherStation] Failed to fetch weather overview:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [stationId, windowMin]
  );

  useEffect(() => {
    fetchWeather(false);
    const timer = setInterval(() => fetchWeather(true), 15000);
    return () => clearInterval(timer);
  }, [fetchWeather]);

  const times = useMemo(
    () => (data?.series || []).map((s) => formatWIB(s.recorded_at, false).replace(' WIB', '')),
    [data]
  );

  const windRoseOption = useMemo(() => {
    const rose = data?.wind_rose || [];
    return {
      tooltip: {
        trigger: 'item',
        formatter: (params: { dataIndex: number }) => {
          const item = rose[params.dataIndex];
          if (!item) return '';
          return `<b>${item.label}</b><br/>Frekuensi: ${item.percentage}% (${item.count} sampel)<br/>Rerata Angin: ${item.avg_wind_speed} m/s`;
        },
      },
      polar: { radius: '74%' },
      angleAxis: {
        type: 'category',
        data: rose.map((r) => r.sector),
        startAngle: 90,
        clockwise: true,
        axisLabel: { fontSize: 11, fontWeight: 600 },
      },
      radiusAxis: {
        min: 0,
        axisLabel: { formatter: '{value}%', fontSize: 10 },
      },
      series: [
        {
          name: 'Frekuensi Arah Angin (%)',
          type: 'bar',
          coordinateSystem: 'polar',
          roundCap: true,
          itemStyle: {
            color: '#00C7BE',
            opacity: 0.82,
          },
          data: rose.map((r) => r.percentage),
        },
      ],
    };
  }, [data]);

  const windRainOption = useMemo(() => {
    const s = data?.series || [];
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      dataZoom: [{ type: 'inside' }],
      grid: { left: 48, right: 48, top: 34, bottom: 28 },
      xAxis: { type: 'category', data: times, axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: 'value', name: 'Angin (m/s)', axisLabel: { fontSize: 10 } },
        { type: 'value', name: 'Hujan (mm)', axisLabel: { fontSize: 10 } },
      ],
      series: [
        {
          name: 'Kecepatan Angin (m/s)',
          type: 'line',
          smooth: true,
          showSymbol: s.length <= 2,
          areaStyle: { opacity: 0.16 },
          lineStyle: { width: 2.2, color: '#00C7BE' },
          itemStyle: { color: '#00C7BE' },
          data: s.map((p) => p.wind_speed),
        },
        {
          name: 'Curah Hujan (mm)',
          type: 'bar',
          yAxisIndex: 1,
          barMaxWidth: 14,
          itemStyle: { color: '#007AFF', opacity: 0.65, borderRadius: [4, 4, 0, 0] },
          data: s.map((p) => p.rainfall_mm),
        },
      ],
    };
  }, [data, times]);

  const tempHumOption = useMemo(() => {
    const s = data?.series || [];
    return {
      tooltip: { trigger: 'axis' },
      legend: { top: 0, textStyle: { fontSize: 11 } },
      dataZoom: [{ type: 'inside' }],
      grid: { left: 48, right: 48, top: 34, bottom: 28 },
      xAxis: { type: 'category', data: times, axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: 'value', name: 'Suhu (°C)', axisLabel: { fontSize: 10 } },
        { type: 'value', name: 'Kelembapan (%)', min: 0, max: 100, axisLabel: { fontSize: 10 } },
      ],
      series: [
        {
          name: 'Suhu (°C)',
          type: 'line',
          smooth: true,
          showSymbol: s.length <= 2,
          lineStyle: { width: 2.2, color: '#FF9F0A' },
          itemStyle: { color: '#FF9F0A' },
          data: s.map((p) => p.temperature),
        },
        {
          name: 'Kelembapan (%)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: s.length <= 2,
          areaStyle: { opacity: 0.12 },
          lineStyle: { width: 2, color: '#38BDF8' },
          itemStyle: { color: '#38BDF8' },
          data: s.map((p) => p.humidity),
        },
      ],
    };
  }, [data, times]);

  const thirdChartOption = useMemo(() => {
    const s = data?.series || [];
    if (stationId === 'sangiang') {
      return {
        tooltip: { trigger: 'axis' },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        dataZoom: [{ type: 'inside' }],
        grid: { left: 52, right: 52, top: 34, bottom: 28 },
        xAxis: { type: 'category', data: times, axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: 'value', name: 'Radiasi (W/m²)', axisLabel: { fontSize: 10 } },
          { type: 'value', name: 'Tekanan (hPa)', scale: true, axisLabel: { fontSize: 10 } },
        ],
        series: [
          {
            name: 'Radiasi Matahari (W/m²)',
            type: 'line',
            smooth: true,
            showSymbol: s.length <= 2,
            areaStyle: { opacity: 0.16 },
            lineStyle: { width: 2.2, color: '#F59E0B' },
            itemStyle: { color: '#F59E0B' },
            data: s.map((p) => p.solar_radiation_wm2),
          },
          {
            name: 'Tekanan Udara (hPa)',
            type: 'line',
            yAxisIndex: 1,
            smooth: true,
            showSymbol: s.length <= 2,
            lineStyle: { width: 2, color: '#5E5CE6' },
            itemStyle: { color: '#5E5CE6' },
            data: s.map((p) => p.pressure_hpa),
          },
        ],
      };
    }

    return {
      tooltip: { trigger: 'axis' },
      dataZoom: [{ type: 'inside' }],
      grid: { left: 48, right: 24, top: 24, bottom: 28 },
      xAxis: { type: 'category', data: times, axisLabel: { fontSize: 10 } },
      yAxis: { type: 'value', name: 'dB', axisLabel: { fontSize: 10 } },
      series: [
        {
          name: 'Kebisingan (dB)',
          type: 'line',
          smooth: true,
          showSymbol: false,
          areaStyle: { opacity: 0.15 },
          lineStyle: { width: 2.2, color: '#AF52DE' },
          itemStyle: { color: '#AF52DE' },
          data: s.map((p) => p.noise_db),
        },
      ],
    };
  }, [data, times, stationId]);

  const windDirDeg = data?.current.wind_direction_deg ?? 0;
  const isSangiang = stationId === 'sangiang';

  return (
    <div className="p-4 sm:p-6 pb-24 md:pb-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <CloudSun className="w-6 h-6 text-windCyan" />
            <span>Weather Station & Analisis Meteorologi</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {data?.station.name || (isSangiang ? 'Weather Station Pulau Sangiang' : 'Weather Station CITA ITB')}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {data?.station.location || (isSangiang ? 'Pulau Sangiang, Banten' : 'CITA ITB, Bandung, Jawa Barat')}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Update: {formatWIB(data?.station.last_seen_at, false)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Station Switcher */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
            <button
              onClick={() => setStationId('cita')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                stationId === 'cita'
                  ? 'bg-windCyan text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              CITA ITB (Bandung)
            </button>
            <button
              onClick={() => setStationId('sangiang')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                stationId === 'sangiang'
                  ? 'bg-windCyan text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Pulau Sangiang (Banten)
            </button>
          </div>

          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
              data?.station.is_online
                ? 'bg-sysGreen/15 text-sysGreen'
                : 'bg-critRed/15 text-critRed'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                data?.station.is_online ? 'bg-sysGreen animate-pulse' : 'bg-critRed'
              }`}
            />
            {data?.station.is_online ? 'STASIUN ONLINE' : 'STASIUN OFFLINE'}
          </span>

          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
            {timeRanges.map((tr) => (
              <button
                key={tr.min}
                onClick={() => setWindowMin(tr.min)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  windowMin === tr.min
                    ? 'bg-appleBlue text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tr.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => fetchWeather(true)}
            disabled={refreshing}
            className="glass-pill px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 hover:border-appleBlue/40 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="glass-card p-10 text-center text-sm text-slate-400">
          Memuat data stasiun cuaca dan analisis meteorologi...
        </div>
      ) : (
        <>
          {/* Live Weather KPI Cards */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${isSangiang ? 'xl:grid-cols-4' : 'xl:grid-cols-6'} gap-4`}>
            {/* 1. Wind Speed */}
            <div className="glass-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium">Kecepatan Angin</span>
                <Wind className="w-4 h-4 text-windCyan" />
              </div>
              <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                {formatNum(data?.current.wind_speed, 2, 'm/s')}
              </div>
              <div className="text-[11px] text-windCyan font-medium mt-1 truncate">
                {isSangiang && data?.current.wind_gust !== null
                  ? `Gust: ${formatNum(data?.current.wind_gust, 1, 'm/s')} · Skala ${data?.current.beaufort.scale ?? 0}`
                  : `Skala ${data?.current.beaufort.scale ?? 0} · ${data?.current.beaufort.label}`}
              </div>
            </div>

            {/* 2. Wind Direction + Compass */}
            <div className="glass-card p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Compass className="w-4 h-4 text-appleBlue" />
                  <span className="font-medium">Arah Angin</span>
                </div>
                <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                  {data?.current.wind_direction_deg !== null && data?.current.wind_direction_deg !== undefined
                    ? `${Math.round(data.current.wind_direction_deg)}°`
                    : '—'}
                </div>
                <div className="text-[11px] text-appleBlue font-medium mt-1 truncate">
                  {data?.current.wind_compass.label}
                </div>
              </div>
              <div className="w-12 h-12 rounded-full border border-slate-300/70 dark:border-white/15 bg-slate-100/70 dark:bg-white/5 flex items-center justify-center relative shrink-0">
                <span className="absolute top-0.5 text-[8px] font-bold text-slate-400">U</span>
                <svg
                  viewBox="0 0 24 24"
                  className="w-6 h-6 text-windCyan transition-transform duration-500"
                  style={{ transform: `rotate(${windDirDeg}deg)` }}
                >
                  <path d="M12 2L16 14L12 11L8 14L12 2Z" fill="currentColor" />
                  <circle cx="12" cy="12" r="1.5" fill="#fff" />
                </svg>
              </div>
            </div>

            {/* 3. Temperature */}
            <div className="glass-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium">Suhu Udara</span>
                <Thermometer className="w-4 h-4 text-warnAmber" />
              </div>
              <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                {formatNum(data?.current.temperature, 1, '°C')}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {isSangiang && data?.current.heat_index_c !== null
                  ? `Heat Index: ${formatNum(data?.current.heat_index_c, 1, '°C')}`
                  : `Titik embun: ${formatNum(data?.current.dew_point_c, 1, '°C')}`}
              </div>
            </div>

            {/* 4. Humidity */}
            <div className="glass-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium">Kelembapan</span>
                <Droplets className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                {formatNum(data?.current.humidity, 1, '%')}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                ρ udara: {formatNum(data?.current.air_density_kg_m3, 3, 'kg/m³')}
              </div>
            </div>

            {/* 5. Rainfall */}
            <div className="glass-card p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="font-medium">Curah Hujan</span>
                <CloudRain className="w-4 h-4 text-appleBlue" />
              </div>
              <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                {formatNum(data?.current.rainfall_mm, 1, 'mm')}
              </div>
              <div className="text-[11px] text-appleBlue font-medium mt-1 truncate">
                {isSangiang && data?.current.rain_rate_mmh !== null
                  ? `Laju: ${formatNum(data?.current.rain_rate_mmh, 1, 'mm/j')} · ${data?.current.rainfall_category}`
                  : data?.current.rainfall_category}
              </div>
            </div>

            {/* 6. Station-specific sensors */}
            {isSangiang ? (
              <>
                <div className="glass-card p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium">Tekanan Udara</span>
                    <Gauge className="w-4 h-4 text-[#5E5CE6]" />
                  </div>
                  <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                    {formatNum(data?.current.pressure_hpa, 1, 'hPa')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Titik embun: {formatNum(data?.current.dew_point_c, 1, '°C')}
                  </div>
                </div>

                <div className="glass-card p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium">Radiasi Matahari</span>
                    <Sun className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                    {formatNum(data?.current.solar_radiation_wm2, 1, 'W/m²')}
                  </div>
                  <div className="text-[11px] text-amber-400 font-medium mt-1">
                    Intensitas surya aktual
                  </div>
                </div>

                <div className="glass-card p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-medium">Indeks UV</span>
                    <CloudSun className="w-4 h-4 text-orange-400" />
                  </div>
                  <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                    {formatNum(data?.current.uv_index, 0)}
                  </div>
                  <div className="text-[11px] text-orange-400 font-medium mt-1">
                    Kategori: {data?.current.uv_category || '—'}
                  </div>
                </div>
              </>
            ) : (
              <div className="glass-card p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-medium">Kebisingan</span>
                  <Volume2 className="w-4 h-4 text-purple-400" />
                </div>
                <div className="text-2xl font-bold tabular-nums mt-2 text-slate-900 dark:text-white">
                  {formatNum(data?.current.noise_db, 1, 'dB')}
                </div>
                <div className="text-[11px] text-purple-400 font-medium mt-1 truncate">
                  {data?.current.noise_category}
                </div>
              </div>
            )}
          </div>

          {/* Analisis Meteorologi & Potensi Energi Angin */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2 glass-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-windCyan" />
                  <span>Analisis Meteorologi & Potensi Energi Angin</span>
                </h2>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-windCyan/15 text-windCyan">
                  {data?.analysis.wind_potential_class}
                </span>
              </div>

              <p className="text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200 bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 rounded-xl p-3.5">
                {data?.analysis.summary_text_id}
              </p>

              {/* Key Engineering Weather Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Arah Dominan</div>
                  <div className="text-sm font-bold mt-1 text-slate-900 dark:text-white">
                    {data?.analysis.dominant_direction.label}
                  </div>
                  <div className="text-[11px] text-windCyan">
                    {data?.analysis.dominant_direction.percentage}% · {data?.analysis.dominant_direction.avg_wind_speed} m/s
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Wind Power Density</div>
                  <div className="text-sm font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                    {formatNum(data?.analysis.wind_power_density_avg_wm2, 2, 'W/m²')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Puncak: {formatNum(data?.analysis.wind_power_density_peak_wm2, 2, 'W/m²')}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Densitas Udara (ρ)</div>
                  <div className="text-sm font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                    {formatNum(data?.analysis.air_density_kg_m3, 4, 'kg/m³')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isSangiang ? 'Terkoreksi P, T & RH' : 'Terkoreksi suhu & RH'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-100/80 dark:bg-white/5 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Titik Embun</div>
                  <div className="text-sm font-bold tabular-nums mt-1 text-slate-900 dark:text-white">
                    {formatNum(data?.analysis.dew_point_c, 1, '°C')}
                  </div>
                  <div className="text-[11px] text-slate-400">Indeks kondensasi</div>
                </div>
              </div>

              {/* Operational Recommendations */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Rekomendasi Operasional Turbin
                </div>
                <div className="space-y-2">
                  {(data?.analysis.recommendations || []).map((rec, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/[0.06] rounded-xl p-2.5"
                    >
                      {idx === 0 ? (
                        <CheckCircle2 className="w-4 h-4 text-windCyan shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-warnAmber shrink-0 mt-0.5" />
                      )}
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Wind Rose Polar Chart */}
            <TelemetryChart
              title="Wind Rose (Distribusi Arah Angin)"
              subtitle="Persentase frekuensi berdasarkan 8 sektor mata angin"
              option={windRoseOption}
              height="340px"
            />
          </div>

          {/* Time-series Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <TelemetryChart
              title="Tren Kecepatan Angin & Curah Hujan"
              subtitle="Perbandingan kecepatan angin (m/s) terhadap curah hujan (mm)"
              option={windRainOption}
              height="270px"
            />
            <TelemetryChart
              title="Tren Suhu Udara & Kelembapan Relatif"
              subtitle="Profil termal lingkungan stasiun cuaca"
              option={tempHumOption}
              height="270px"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <TelemetryChart
              title={
                isSangiang
                  ? 'Tren Radiasi Matahari & Tekanan Udara'
                  : 'Tren Tingkat Kebisingan Lingkungan (Noise)'
              }
              subtitle={
                isSangiang
                  ? 'Intensitas radiasi surya (W/m²) dan tekanan barometrik (hPa)'
                  : 'Sensor akustik stasiun cuaca dalam satuan dB'
              }
              option={thirdChartOption}
              height="250px"
            />

            {/* Statistical Summary Table */}
            <div className="glass-card p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                  <Gauge className="w-4 h-4 text-appleBlue" />
                  <span>Ringkasan Statistik Sensor Cuaca</span>
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-400">
                        <th className="text-left py-2 font-medium">Parameter</th>
                        <th className="text-right py-2 font-medium">Min</th>
                        <th className="text-right py-2 font-medium">Rata-rata</th>
                        <th className="text-right py-2 font-medium">Maks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 tabular-nums">
                      <tr>
                        <td className="py-2.5 font-medium">Kecepatan Angin (m/s)</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.wind_speed.min, 2)}</td>
                        <td className="py-2.5 text-right font-semibold text-windCyan">{formatNum(data?.statistics.wind_speed.avg, 2)}</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.wind_speed.max, 2)}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-medium">Suhu Udara (°C)</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.temperature.min, 1)}</td>
                        <td className="py-2.5 text-right font-semibold text-warnAmber">{formatNum(data?.statistics.temperature.avg, 1)}</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.temperature.max, 1)}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-medium">Kelembapan (%)</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.humidity.min, 1)}</td>
                        <td className="py-2.5 text-right font-semibold text-sky-400">{formatNum(data?.statistics.humidity.avg, 1)}</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.humidity.max, 1)}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 font-medium">Curah Hujan (mm)</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.rainfall_mm.min, 1)}</td>
                        <td className="py-2.5 text-right font-semibold text-appleBlue">{formatNum(data?.statistics.rainfall_mm.avg, 1)}</td>
                        <td className="py-2.5 text-right">{formatNum(data?.statistics.rainfall_mm.max, 1)}</td>
                      </tr>
                      {isSangiang ? (
                        <>
                          <tr>
                            <td className="py-2.5 font-medium">Tekanan Udara (hPa)</td>
                            <td className="py-2.5 text-right">{formatNum(data?.statistics.pressure_hpa.min, 1)}</td>
                            <td className="py-2.5 text-right font-semibold text-[#5E5CE6]">{formatNum(data?.statistics.pressure_hpa.avg, 1)}</td>
                            <td className="py-2.5 text-right">{formatNum(data?.statistics.pressure_hpa.max, 1)}</td>
                          </tr>
                          <tr>
                            <td className="py-2.5 font-medium">Radiasi Matahari (W/m²)</td>
                            <td className="py-2.5 text-right">{formatNum(data?.statistics.solar_radiation_wm2.min, 1)}</td>
                            <td className="py-2.5 text-right font-semibold text-amber-400">{formatNum(data?.statistics.solar_radiation_wm2.avg, 1)}</td>
                            <td className="py-2.5 text-right">{formatNum(data?.statistics.solar_radiation_wm2.max, 1)}</td>
                          </tr>
                        </>
                      ) : (
                        <tr>
                          <td className="py-2.5 font-medium">Kebisingan (dB)</td>
                          <td className="py-2.5 text-right">{formatNum(data?.statistics.noise_db.min, 1)}</td>
                          <td className="py-2.5 text-right font-semibold text-purple-400">{formatNum(data?.statistics.noise_db.avg, 1)}</td>
                          <td className="py-2.5 text-right">{formatNum(data?.statistics.noise_db.max, 1)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="text-[11px] text-slate-400 mt-3 pt-2.5 border-t border-slate-200/60 dark:border-white/10">
                Stasiun aktif: <span className="text-slate-600 dark:text-slate-300 font-medium">{data?.station.name} ({data?.station.code})</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
