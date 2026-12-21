import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { apiRequest } from '../services/api';
import { GlobalSummary, NotificationItem, TelemetryPoint, TurbineItem } from '../types';
import { useAuth } from './AuthContext';

export interface ToastMessage {
  id: string;
  severity: 'info' | 'normal' | 'warning' | 'critical';
  title: string;
  message: string;
}

interface RealtimeContextValue {
  turbines: TurbineItem[];
  summary: GlobalSummary | null;
  notifications: NotificationItem[];
  toasts: ToastMessage[];
  wsState: 'connected' | 'reconnecting' | 'disconnected';
  selectedTurbineId: string | null;
  setSelectedTurbineId: (id: string | null) => void;
  liveSeriesByTurbine: Record<string, TelemetryPoint[]>;
  refreshAll: () => Promise<void>;
  dismissToast: (id: string) => void;
  pushToast: (t: Omit<ToastMessage, 'id'>) => void;
  markAllNotificationsRead: () => Promise<void>;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  turbines: [],
  summary: null,
  notifications: [],
  toasts: [],
  wsState: 'disconnected',
  selectedTurbineId: null,
  setSelectedTurbineId: () => {},
  liveSeriesByTurbine: {},
  refreshAll: async () => {},
  dismissToast: () => {},
  pushToast: () => {},
  markAllNotificationsRead: async () => {},
});

const telemetryFields = [
  'voltage',
  'current',
  'power',
  'wind_speed',
  'rpm',
  'energy_kwh',
  'temperature',
  'humidity',
  'pressure',
  'power_coefficient',
  'turbine_efficiency',
] as const;

function retainLastTelemetry(point: TelemetryPoint, previous?: TelemetryPoint): TelemetryPoint {
  const retained = { ...point };
  for (const field of telemetryFields) {
    retained[field] = point[field] ?? previous?.[field] ?? null;
  }
  return retained;
}

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [turbines, setTurbines] = useState<TurbineItem[]>([]);
  const [summary, setSummary] = useState<GlobalSummary | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [wsState, setWsState] = useState<'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const [selectedTurbineId, setSelectedTurbineId] = useState<string | null>(null);
  const [liveSeriesByTurbine, setLiveSeriesByTurbine] = useState<Record<string, TelemetryPoint[]>>({});
  const wsRef = useRef<WebSocket | null>(null);

  const pushToast = useCallback((t: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    try {
      const [tRes, sRes, nRes, rRes] = await Promise.all([
        apiRequest<{ turbines: TurbineItem[] }>('/turbines'),
        apiRequest<GlobalSummary>('/telemetry/summary'),
        apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
        apiRequest<{ readings: TelemetryPoint[] }>('/telemetry/realtime?minutes=15'),
      ]);
      setTurbines(tRes.turbines);
      setSummary(sRes);
      setNotifications(nRes.notifications);

      const grouped: Record<string, TelemetryPoint[]> = {};
      for (const pt of rRes.readings) {
        const key = pt.turbine_id || pt.turbine_code;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(pt);
      }
      for (const key of Object.keys(grouped)) {
        const sorted = grouped[key].sort(
          (a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime()
        );
        grouped[key] = sorted.reduce<TelemetryPoint[]>((filled, point) => {
          filled.push(retainLastTelemetry(point, filled[filled.length - 1]));
          return filled;
        }, []);
      }
      setLiveSeriesByTurbine(grouped);
    } catch (err) {
      console.error('[Realtime] Failed initial refresh:', err);
    }
  }, [user]);

  const markAllNotificationsRead = useCallback(async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, []);

  useEffect(() => {
    if (!user) {
      setTurbines([]);
      setSummary(null);
      setNotifications([]);
      return;
    }

    refreshAll();
    const summaryPoller = setInterval(() => {
      apiRequest<GlobalSummary>('/telemetry/summary').then(setSummary).catch(() => {});
    }, 10000);

    let reconnectTimer: number | null = null;
    let active = true;

    const connectWs = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = import.meta.env.VITE_WS_URL || `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => setWsState('connected');

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'telemetry' && msg.payload) {
            const pt = msg.payload as TelemetryPoint & {
              turbine_id: string;
              connection_state: 'online' | 'warning' | 'offline';
              performance_class: TurbineItem['performance_class'];
            };

            setTurbines((prev) =>
              prev.map((t) =>
                t.id === pt.turbine_id
                  ? {
                      ...t,
                      connection_state: pt.connection_state,
                      performance_class: pt.performance_class,
                      last_voltage: pt.voltage ?? t.last_voltage,
                      last_current: pt.current ?? t.last_current,
                      last_power: pt.power ?? t.last_power,
                      last_wind_speed: pt.wind_speed ?? t.last_wind_speed,
                      last_rpm: pt.rpm ?? t.last_rpm,
                      last_energy_kwh: pt.energy_kwh ?? t.last_energy_kwh,
                      last_temperature: pt.temperature ?? t.last_temperature,
                      last_humidity: pt.humidity ?? t.last_humidity,
                      last_pressure: pt.pressure ?? t.last_pressure,
                      last_cp: pt.power_coefficient ?? t.last_cp,
                      last_efficiency: pt.turbine_efficiency ?? t.last_efficiency,
                      last_seen_at: pt.recorded_at,
                      is_demo: pt.is_demo,
                    }
                  : t
              )
            );

            setLiveSeriesByTurbine((prev) => {
              const existing = prev[pt.turbine_id] || [];
              const nextPoint = retainLastTelemetry(pt, existing[existing.length - 1]);
              const next = [...existing, nextPoint].slice(-180);
              return { ...prev, [pt.turbine_id]: next };
            });
          } else if (msg.type === 'notification' && msg.payload) {
            const notif = msg.payload as NotificationItem;
            setNotifications((prev) => [notif, ...prev].slice(0, 50));
            if (notif.severity === 'critical' || notif.severity === 'warning') {
              pushToast({ severity: notif.severity, title: notif.title, message: notif.message });
            }
          } else if (msg.type === 'demo_mode_changed' || msg.type === 'turbine_offline') {
            refreshAll();
          }
        } catch {
          // ignore malformed ws frame
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setWsState('reconnecting');
        reconnectTimer = window.setTimeout(connectWs, 3500);
      };
      ws.onerror = () => ws.close();
    };

    connectWs();

    return () => {
      active = false;
      clearInterval(summaryPoller);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [user, refreshAll, pushToast]);

  return (
    <RealtimeContext.Provider
      value={{
        turbines,
        summary,
        notifications,
        toasts,
        wsState,
        selectedTurbineId,
        setSelectedTurbineId,
        liveSeriesByTurbine,
        refreshAll,
        dismissToast,
        pushToast,
        markAllNotificationsRead,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = () => useContext(RealtimeContext);
