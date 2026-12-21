import React, { useEffect, useState } from 'react';
import { Radio, Save, Wifi, WifiOff } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatWIB } from '../utils/format';

export const MqttConfigPage: React.FC = () => {
  const { pushToast } = useRealtime();
  const [config, setConfig] = useState({
    enabled: true,
    protocol: 'mqtt',
    host: 'citaitb.com',
    port: 1883,
    username: '',
    password: '',
    topic: 'TurbinAngin/#',
    qos: 1,
    tls_reject_unauthorized: true,
    payload_mapping: {
      turbine_id: 'turbine_id',
      timestamp: 'timestamp',
      voltage: 'voltage',
      current: 'current',
      power: 'power',
      wind_speed: 'wind_speed',
      rpm: 'rpm',
      temperature: 'temperature',
      humidity: 'humidity',
      pressure: 'pressure',
    },
  });
  const [runtime, setRuntime] = useState<{ connected: boolean; last_message_at: string | null; last_error: string | null } | null>(null);
  const [hasPassword, setHasPassword] = useState(false);

  useEffect(() => {
    apiRequest<{
      settings: { mqtt_config?: typeof config };
      mqtt_has_password: boolean;
      mqtt_runtime: typeof runtime;
    }>('/settings/admin')
      .then((res) => {
        if (res.settings.mqtt_config) {
          setConfig((prev) => ({ ...prev, ...res.settings.mqtt_config, password: '' }));
        }
        setHasPassword(res.mqtt_has_password);
        setRuntime(res.mqtt_runtime);
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ mqtt_runtime: typeof runtime }>('/settings/mqtt', {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      setRuntime(res.mqtt_runtime);
      setConfig((prev) => ({ ...prev, password: '' }));
      pushToast({ severity: 'normal', title: 'Konfigurasi MQTT Disimpan', message: 'Klien MQTT backend sedang menyambung ulang.' });
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal', message: (err as Error).message });
    }
  };

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1100px] mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Radio className="w-5 h-5 text-windCyan" /> MQTT Broker & JSON Payload Mapping
          </h2>
          <p className="text-xs text-slate-400">
            Koneksi dilakukan aman dari backend (kredensial tidak pernah dikirim ke browser). Mendukung MQTT TLS (mqtts).
          </p>
        </div>
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold ${runtime?.connected ? 'bg-sysGreen/15 text-sysGreen' : 'bg-warnAmber/15 text-warnAmber'}`}>
          {runtime?.connected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          <span>{runtime?.connected ? 'Connected' : 'Disconnected / Standby'}</span>
        </div>
      </div>

      {runtime && (
        <div className="glass-card p-3.5 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
          <span>Pesan terakhir: <strong>{formatWIB(runtime.last_message_at)}</strong></span>
          {runtime.last_error && <span className="text-critRed">Error: {runtime.last_error}</span>}
        </div>
      )}

      <form onSubmit={handleSave} className="glass-card p-5 space-y-5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Protokol</label>
            <select value={config.protocol} onChange={(e) => setConfig({ ...config, protocol: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10">
              <option value="mqtt" className="bg-slate-900">mqtt:// (TCP 1883)</option>
              <option value="mqtts" className="bg-slate-900">mqtts:// (TLS 8883)</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Broker Host</label>
            <input value={config.host} onChange={(e) => setConfig({ ...config, host: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Port</label>
            <input type="number" value={config.port} onChange={(e) => setConfig({ ...config, port: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Topic Subscribe</label>
            <input value={config.topic} onChange={(e) => setConfig({ ...config, topic: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Username</label>
            <input value={config.username} onChange={(e) => setConfig({ ...config, username: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">
              Password {hasPassword ? '(tersimpan — kosongkan jika tidak diubah)' : ''}
            </label>
            <input type="password" value={config.password} onChange={(e) => setConfig({ ...config, password: e.target.value })} placeholder="••••••••" className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
        </div>

        <div className="pt-3 border-t border-white/10">
          <h3 className="text-sm font-semibold mb-2">Konfigurasi Pemetaan Field JSON (Payload Existing)</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {Object.entries(config.payload_mapping).map(([key, val]) => (
              <div key={key}>
                <label className="block text-[11px] text-slate-400 mb-1">{key}</label>
                <input
                  value={val}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      payload_mapping: { ...config.payload_mapping, [key]: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 font-mono"
                />
              </div>
            ))}
          </div>
        </div>

        <button type="submit" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-appleBlue hover:bg-blue-600 text-white font-semibold">
          <Save className="w-4 h-4" /> Simpan & Reconnect MQTT
        </button>
      </form>
    </div>
  );
};
