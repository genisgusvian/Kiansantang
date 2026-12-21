import React, { useEffect, useState } from 'react';
import { Settings, Upload, Save, FlaskConical } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { LogoCitaITB } from '../components/LogoCitaITB';

export const SettingsPage: React.FC = () => {
  const { identity, refreshIdentity } = useAuth();
  const { refreshAll, pushToast } = useRealtime();

  const [idForm, setIdForm] = useState(identity);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [demoInterval, setDemoInterval] = useState(5000);
  const [mapDefaults, setMapDefaults] = useState({ center_lat: -6.8915, center_lng: 107.6107, default_zoom: 10 });

  useEffect(() => {
    apiRequest<{
      settings: {
        platform_identity?: typeof identity;
        demo_mode?: { enabled: boolean; interval_ms: number };
        map_defaults?: typeof mapDefaults;
      };
      demo_runtime: { enabled: boolean };
    }>('/settings/admin')
      .then((res) => {
        if (res.settings.platform_identity) setIdForm(res.settings.platform_identity);
        if (res.settings.map_defaults) setMapDefaults(res.settings.map_defaults);
        setDemoEnabled(res.demo_runtime.enabled);
        if (res.settings.demo_mode?.interval_ms) setDemoInterval(res.settings.demo_mode.interval_ms);
      })
      .catch(() => {});
  }, []);

  const handleLogoUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    try {
      const res = await apiRequest<{ logo_url: string }>('/settings/logo', { method: 'POST', body: fd });
      setIdForm((prev) => ({ ...prev, logo_url: res.logo_url }));
      await refreshIdentity();
      pushToast({ severity: 'normal', title: 'Logo Resmi CITA ITB Diunggah', message: 'Logo tampil otomatis di Login, Sidebar, Header, Footer, dan Laporan PDF.' });
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal Upload Logo', message: (err as Error).message });
    }
  };

  const saveIdentity = async () => {
    await apiRequest('/settings/admin/platform_identity', { method: 'PUT', body: JSON.stringify(idForm) });
    await apiRequest('/settings/admin/map_defaults', { method: 'PUT', body: JSON.stringify(mapDefaults) });
    await refreshIdentity();
    pushToast({ severity: 'normal', title: 'Pengaturan Disimpan', message: 'Identitas institusi dan default peta diperbarui.' });
  };

  const toggleDemo = async () => {
    const next = !demoEnabled;
    await apiRequest('/settings/demo-mode', { method: 'PUT', body: JSON.stringify({ enabled: next, interval_ms: demoInterval }) });
    setDemoEnabled(next);
    await refreshAll();
    pushToast({ severity: 'info', title: next ? 'Demo Mode Aktif' : 'Demo Mode Dinonaktifkan', message: 'Data simulasi terpisah dari data penelitian aktual.' });
  };

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1200px] mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <Settings className="w-5 h-5 text-appleBlue" /> System Settings & Identitas Institusi
        </h2>
        <p className="text-xs text-slate-400">
          Unggah logo resmi CITA ITB, kelola identitas laporan, konfigurasi peta default, dan Demo Mode.
        </p>
      </div>

      {/* Official CITA ITB Logo Upload */}
      <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <LogoCitaITB size="lg" />
          <div>
            <h3 className="text-sm font-semibold">Logo Resmi CITA ITB</h3>
            <p className="text-xs text-slate-400">
              Format PNG/SVG transparan direkomendasikan. Sistem tidak pernah membuat logo institusi palsu.
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-appleBlue hover:bg-blue-600 text-white text-xs font-semibold cursor-pointer shrink-0">
          <Upload className="w-4 h-4" />
          <span>Upload Logo Resmi</span>
          <input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && handleLogoUpload(e.target.files[0])} />
        </label>
      </div>

      {/* Demo Mode Card */}
      <div className="glass-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <FlaskConical className="w-5 h-5 text-warnAmber mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold">Demo Mode (Simulasi Fisika Pengembangan)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Menghasilkan telemetri realistis (P = V×I, Pwind = ½ρAv³) hingga 10 turbin dengan flag terpisah dari data penelitian aktual.
            </p>
          </div>
        </div>
        <button
          onClick={toggleDemo}
          className={`px-4 py-2 rounded-xl text-xs font-semibold shrink-0 transition ${
            demoEnabled ? 'bg-warnAmber text-midnight' : 'bg-white/10 text-slate-200 hover:bg-white/20'
          }`}
        >
          {demoEnabled ? 'Nonaktifkan Demo Mode' : 'Aktifkan Demo Mode'}
        </button>
      </div>

      {/* Platform Identity & Map Form */}
      <div className="glass-card p-5 space-y-4 text-xs">
        <h3 className="text-sm font-semibold">Identitas Platform & Default Peta</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-400 mb-1">Nama Platform</label>
            <input value={idForm.platform_name} onChange={(e) => setIdForm({ ...idForm, platform_name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Kepanjangan</label>
            <input value={idForm.full_name} onChange={(e) => setIdForm({ ...idForm, full_name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-slate-400 mb-1">Institusi</label>
            <input value={idForm.institution} onChange={(e) => setIdForm({ ...idForm, institution: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Tagline Utama</label>
            <input value={idForm.tagline_primary} onChange={(e) => setIdForm({ ...idForm, tagline_primary: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Default Map Lat / Lng / Zoom</label>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" step="any" value={mapDefaults.center_lat} onChange={(e) => setMapDefaults({ ...mapDefaults, center_lat: Number(e.target.value) })} className="px-2 py-2 rounded-xl bg-white/5 border border-white/10" />
              <input type="number" step="any" value={mapDefaults.center_lng} onChange={(e) => setMapDefaults({ ...mapDefaults, center_lng: Number(e.target.value) })} className="px-2 py-2 rounded-xl bg-white/5 border border-white/10" />
              <input type="number" value={mapDefaults.default_zoom} onChange={(e) => setMapDefaults({ ...mapDefaults, default_zoom: Number(e.target.value) })} className="px-2 py-2 rounded-xl bg-white/5 border border-white/10" />
            </div>
          </div>
        </div>
        <button onClick={saveIdentity} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-appleBlue text-white font-semibold hover:bg-blue-600">
          <Save className="w-4 h-4" /> Simpan Perubahan
        </button>
      </div>
    </div>
  );
};
