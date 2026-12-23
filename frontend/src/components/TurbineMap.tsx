import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import {
  Search,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Crosshair,
  Layers,
  X,
  ArrowUpRight,
  MapPin,
  Wind,
  Zap,
  Gauge,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { TurbineItem } from '../types';
import { formatNum, formatWIB } from '../utils/format';

export type MapStyleKey = 'dark' | 'standard' | 'satellite' | 'terrain';

const TILE_LAYERS: Record<MapStyleKey, { label: string; url: string; attribution: string; previewBg: string }> = {
  dark: {
    label: 'Dark',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    previewBg: 'linear-gradient(135deg, #17243A 0%, #0B1220 100%)',
  },
  standard: {
    label: 'Standard',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    previewBg: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 100%)',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    previewBg: 'linear-gradient(135deg, #1b4332 0%, #081c15 100%)',
  },
  terrain: {
    label: 'Terrain',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    previewBg: 'linear-gradient(135deg, #d9cbb8 0%, #8fa88b 100%)',
  },
};

function createWindTurbineMarkerIcon(state: TurbineItem['connection_state'], code: string, selected: boolean) {
  const color = state === 'online' ? '#30D158' : state === 'warning' ? '#FF9F0A' : '#FF453A';
  const ring = selected ? '0 0 0 5px rgba(0, 122, 255, 0.45)' : '0 6px 16px rgba(0,0,0,0.45)';
  const html = `
    <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="
        width:38px;height:38px;border-radius:14px;background:rgba(16,26,42,0.92);
        border:2px solid ${color};box-shadow:${ring};display:flex;align-items:center;justify-content:center;
      ">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 12L12 21" />
          <path d="M9 21h6" />
          <circle cx="12" cy="10" r="1.5" fill="${color}" />
          <path d="M12 8.5L12 2.5" />
          <path d="M13.3 10.8L18.5 13.8" />
          <path d="M10.7 10.8L5.5 13.8" />
        </svg>
      </div>
      <div style="
        margin-top:3px;padding:1px 6px;border-radius:6px;background:rgba(11,18,32,0.88);
        color:#f8fafc;font-size:10px;font-weight:600;border:1px solid rgba(255,255,255,0.14);white-space:nowrap;
      ">${code}</div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'kiansantang-turbine-marker',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

interface TurbineMapProps {
  turbines: TurbineItem[];
  selectedTurbineId: string | null;
  onSelectTurbine: (id: string | null) => void;
  className?: string;
}

export const TurbineMap: React.FC<TurbineMapProps> = ({
  turbines,
  selectedTurbineId,
  onSelectTurbine,
  className = 'h-full w-full',
}) => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapWrapperRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);

  const [mapStyle, setMapStyle] = useState<MapStyleKey>('dark');
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const selectedTurbine = turbines.find((t) => t.id === selectedTurbineId) || null;

  // Inisialisasi peta Leaflet
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-6.8915, 107.6107], // Default Jawa Barat (configurable via settings)
      zoom: 9,
      zoomControl: false,
      attributionControl: true,
    });

    const layer = L.tileLayer(TILE_LAYERS.dark.url, {
      attribution: TILE_LAYERS.dark.attribution,
      maxZoom: 19,
    }).addTo(map);

    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 42,
      iconCreateFunction: (c) =>
        L.divIcon({
          html: `<div class="turbine-cluster-badge" style="width:36px;height:36px;">${c.getChildCount()}</div>`,
          className: '',
          iconSize: [36, 36],
        }),
    });
    map.addLayer(cluster);

    mapRef.current = map;
    tileRef.current = layer;
    clusterRef.current = cluster;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Ganti basemap (Dark / Standard / Satellite / Terrain)
  useEffect(() => {
    if (!mapRef.current) return;
    if (tileRef.current) mapRef.current.removeLayer(tileRef.current);
    const cfg = TILE_LAYERS[mapStyle];
    tileRef.current = L.tileLayer(cfg.url, { attribution: cfg.attribution, maxZoom: 19 }).addTo(mapRef.current);
  }, [mapStyle]);

  // Sinkronisasi marker turbin
  useEffect(() => {
    const cluster = clusterRef.current;
    if (!cluster) return;
    cluster.clearLayers();

    turbines.forEach((t) => {
      const marker = L.marker([t.latitude, t.longitude], {
        icon: createWindTurbineMarkerIcon(t.connection_state, t.turbine_code, t.id === selectedTurbineId),
      });
      marker.on('click', () => {
        onSelectTurbine(t.id);
        mapRef.current?.flyTo([t.latitude, t.longitude], Math.max(mapRef.current.getZoom(), 12), {
          duration: 1.0,
        });
      });
      cluster.addLayer(marker);
    });
  }, [turbines, selectedTurbineId, onSelectTurbine]);

  // Auto fly-to saat turbin dipilih dari sidebar
  useEffect(() => {
    if (!selectedTurbine || !mapRef.current) return;
    mapRef.current.flyTo([selectedTurbine.latitude, selectedTurbine.longitude], 12, { duration: 1.1 });
  }, [selectedTurbineId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fitAllTurbines = () => {
    if (!mapRef.current || turbines.length === 0) return;
    const bounds = L.latLngBounds(turbines.map((t) => [t.latitude, t.longitude] as [number, number]));
    mapRef.current.fitBounds(bounds, { padding: [70, 70], maxZoom: 13 });
  };

  const toggleFullscreen = () => {
    if (!mapWrapperRef.current) return;
    if (!document.fullscreenElement) {
      mapWrapperRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const filteredSearch = searchQuery.trim()
    ? turbines.filter(
        (t) =>
          t.turbine_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          t.location_name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <div ref={mapWrapperRef} className={`relative overflow-hidden ${className}`}>
      <div ref={containerRef} className="h-full w-full z-0" />

      {/* Top Bar: Responsive Search Pill & Layer Switcher */}
      <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 z-[400] flex items-start justify-between gap-2 pointer-events-none">
        {/* Top-Left Apple Maps Style Search Pill */}
        <div className="flex-1 max-w-[230px] sm:max-w-[288px] pointer-events-auto">
          <div className="glass-pill rounded-2xl flex items-center px-3 py-2 gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari turbin..."
              className="w-full bg-transparent text-xs sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              style={{ fontSize: '13px' }}
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {filteredSearch.length > 0 && (
            <div className="mt-1.5 glass-panel rounded-2xl p-1.5 space-y-1">
              {filteredSearch.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onSelectTurbine(t.id);
                    setSearchQuery('');
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs hover:bg-appleBlue/15 transition"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{t.name} ({t.turbine_code})</div>
                    <div className="text-[10px] text-slate-400">{t.location_name}</div>
                  </div>
                  <MapPin className="w-3.5 h-3.5 text-appleBlue shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Top-Right Apple Maps Style Layer Switcher (Standard / Dark / Satellite / Terrain) */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
          <button
            onClick={() => setStyleMenuOpen((v) => !v)}
            className="glass-pill px-2.5 sm:px-3 py-2 rounded-xl flex items-center gap-1.5 sm:gap-2 text-xs font-medium text-slate-800 dark:text-white hover:border-appleBlue/50 transition"
          >
            <Layers className="w-4 h-4 text-appleBlue" />
            <span>{TILE_LAYERS[mapStyle].label}</span>
          </button>

          {styleMenuOpen && (
            <div className="glass-panel rounded-2xl p-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(TILE_LAYERS) as MapStyleKey[]).map((key) => {
                const item = TILE_LAYERS[key];
                const active = mapStyle === key;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setMapStyle(key);
                      setStyleMenuOpen(false);
                    }}
                    className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition ${
                      active ? 'ring-2 ring-appleBlue bg-appleBlue/10' : 'hover:bg-white/10'
                    }`}
                  >
                    <div
                      className="w-14 h-10 rounded-lg border border-white/20"
                      style={{ background: item.previewBg }}
                    />
                    <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Vertical Apple Maps Controls */}
      <div
        className={`absolute right-3 sm:right-4 z-[400] flex flex-col gap-2 transition-all ${
          selectedTurbine ? 'bottom-[232px] sm:bottom-6' : 'bottom-4 sm:bottom-6'
        }`}
      >
        <div className="glass-pill rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/70 dark:divide-white/10">
          <button
            onClick={() => mapRef.current?.zoomIn()}
            className="p-2.5 text-slate-700 dark:text-slate-100 hover:bg-appleBlue/15 transition"
            title="Zoom In"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => mapRef.current?.zoomOut()}
            className="p-2.5 text-slate-700 dark:text-slate-100 hover:bg-appleBlue/15 transition"
            title="Zoom Out"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
        <button
          onClick={fitAllTurbines}
          className="glass-pill p-2.5 rounded-xl text-slate-700 dark:text-slate-100 hover:bg-appleBlue/15 transition"
          title="Auto Fit Seluruh Turbin"
        >
          <Crosshair className="w-4 h-4" />
        </button>
        <button
          onClick={toggleFullscreen}
          className="glass-pill p-2.5 rounded-xl text-slate-700 dark:text-slate-100 hover:bg-appleBlue/15 transition"
          title="Fullscreen Map"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Floating Information Card saat marker diklik */}
      {selectedTurbine && (
        <div className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:bottom-6 sm:left-4 z-[405] sm:w-[348px] glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    selectedTurbine.connection_state === 'online'
                      ? 'bg-sysGreen'
                      : selectedTurbine.connection_state === 'warning'
                      ? 'bg-warnAmber'
                      : 'bg-critRed'
                  }`}
                />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{selectedTurbine.name}</h3>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedTurbine.turbine_code} · {selectedTurbine.location_name}
              </p>
              <p className="text-[10px] text-slate-400 tabular-nums">
                {selectedTurbine.latitude.toFixed(5)}, {selectedTurbine.longitude.toFixed(5)}
              </p>
            </div>
            <button
              onClick={() => onSelectTurbine(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mb-3">
            <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 p-2.5">
              <div className="text-[10px] text-indigo-400 font-medium flex items-center gap-1">
                <Zap className="w-3 h-3 text-[#5E5CE6]" /> Tegangan
              </div>
              <div className="text-sm font-bold tabular-nums mt-0.5 text-slate-900 dark:text-white">
                {formatNum(selectedTurbine.last_voltage, 1, 'V')}
              </div>
            </div>
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5">
              <div className="text-[10px] text-warnAmber font-medium">Arus</div>
              <div className="text-sm font-bold tabular-nums mt-0.5 text-slate-900 dark:text-white">
                {formatNum(selectedTurbine.last_current, 2, 'A')}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pb-3 mb-3 border-b border-slate-200/70 dark:border-white/10">
            <span>{formatNum(selectedTurbine.last_wind_speed, 1, 'm/s')} angin · {formatNum(selectedTurbine.last_rpm, 0)} RPM</span>
            <span className="font-semibold text-appleBlue">{selectedTurbine.performance_class}</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 truncate">
              Update: {formatWIB(selectedTurbine.last_seen_at, false)}
            </span>
            <button
              onClick={() => navigate(`/monitoring?turbine=${selectedTurbine.id}`)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-appleBlue text-white text-xs font-medium hover:bg-blue-600 transition shrink-0"
            >
              <span>Detail Monitoring</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
