import React, { useState } from 'react';
import {
  Wind,
  Plus,
  Pencil,
  Trash2,
  MapPin,
  Upload,
  CheckCircle2,
  XCircle,
  Radio,
  X,
} from 'lucide-react';
import { useRealtime } from '../contexts/RealtimeContext';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest, resolveAssetUrl } from '../services/api';
import { TurbineItem } from '../types';
import { CoordinatePickerModal } from '../components/CoordinatePickerModal';
import { formatPowerAuto, formatNum } from '../utils/format';

const EMPTY_FORM = {
  turbine_code: '',
  name: '',
  description: '',
  installation_info: '',
  is_active: true,
  guest_visible: true,
  location_name: '',
  region: '',
  latitude: -6.8915,
  longitude: 107.6107,
  elevation_m: 0,
  mqtt_topic: 'TurbinAngin',
  nominal_capacity_w: 1000,
  rotor_diameter_m: 2.4,
  air_density_kg_m3: 1.225,
  cut_in_wind_speed: 2.5,
  rated_wind_speed: 10.5,
  max_wind_speed: 18,
  max_voltage_v: 240,
  max_current_a: 15,
  max_power_w: 1200,
  max_rpm: 350,
  offline_timeout_sec: 60,
};

export const TurbinesPage: React.FC = () => {
  const { turbines, refreshAll, pushToast } = useRealtime();
  const { hasRole } = useAuth();
  const isAdmin = hasRole('super_admin');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    const nextNum = String(turbines.length + 1).padStart(2, '0');
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      turbine_code: `WTB${nextNum}SHG`,
      name: `Turbin Angin ${nextNum}`,
      mqtt_topic: `TurbinAngin/WTB${nextNum}SHG`,
    });
    setModalOpen(true);
  };

  const openEdit = (t: TurbineItem) => {
    setEditingId(t.id);
    setForm({
      turbine_code: t.turbine_code,
      name: t.name,
      description: t.description || '',
      installation_info: t.installation_info || '',
      is_active: t.is_active,
      guest_visible: t.guest_visible,
      location_name: t.location_name,
      region: t.region || '',
      latitude: t.latitude,
      longitude: t.longitude,
      elevation_m: t.elevation_m || 0,
      mqtt_topic: t.mqtt_topic,
      nominal_capacity_w: t.nominal_capacity_w,
      rotor_diameter_m: t.rotor_diameter_m,
      air_density_kg_m3: t.air_density_kg_m3,
      cut_in_wind_speed: t.cut_in_wind_speed,
      rated_wind_speed: t.rated_wind_speed,
      max_wind_speed: t.max_wind_speed,
      max_voltage_v: t.max_voltage_v,
      max_current_a: t.max_current_a,
      max_power_w: t.max_power_w,
      max_rpm: t.max_rpm,
      offline_timeout_sec: t.offline_timeout_sec,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/turbines/${editingId}`, { method: 'PUT', body: JSON.stringify(form) });
        pushToast({ severity: 'normal', title: 'Turbin Diperbarui', message: `${form.name} berhasil disimpan.` });
      } else {
        await apiRequest('/turbines', { method: 'POST', body: JSON.stringify(form) });
        pushToast({ severity: 'normal', title: 'Turbin Ditambahkan', message: `${form.name} berhasil didaftarkan.` });
      }
      setModalOpen(false);
      await refreshAll();
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal Menyimpan', message: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t: TurbineItem) => {
    if (!window.confirm(`Hapus permanen turbin ${t.name} (${t.turbine_code}) beserta seluruh data historisnya?`)) return;
    try {
      await apiRequest(`/turbines/${t.id}`, { method: 'DELETE' });
      pushToast({ severity: 'info', title: 'Turbin Dihapus', message: `${t.turbine_code} telah dihapus.` });
      await refreshAll();
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Gagal Menghapus', message: (err as Error).message });
    }
  };

  const handlePhotoUpload = async (turbineId: string, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    try {
      await apiRequest(`/turbines/${turbineId}/photo`, { method: 'POST', body: fd });
      pushToast({ severity: 'normal', title: 'Foto Diunggah', message: 'Foto instalasi turbin berhasil diperbarui.' });
      await refreshAll();
    } catch (err) {
      pushToast({ severity: 'critical', title: 'Upload Gagal', message: (err as Error).message });
    }
  };

  return (
    <div className="p-4 lg:p-6 pb-24 md:pb-8 max-w-[1500px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Wind className="w-5 h-5 text-windCyan" /> Manajemen Turbin Angin Multilokasi
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Terdaftar {turbines.length} dari kapasitas maksimal 10 unit turbin angin. Semua lokasi dan parameter dapat dikonfigurasi.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={openCreate}
            disabled={turbines.length >= 10}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-appleBlue hover:bg-blue-600 disabled:opacity-40 text-white text-xs font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Turbin ({turbines.length}/10)</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {turbines.map((t) => (
          <div key={t.id} className="glass-card overflow-hidden flex flex-col">
            <div className="h-36 bg-slate-900/70 relative flex items-center justify-center overflow-hidden">
              {t.photo_url ? (
                <img src={resolveAssetUrl(t.photo_url) || t.photo_url} alt={t.name} className="w-full h-full object-cover" />
              ) : (
                <div className="flex flex-col items-center text-slate-500">
                  <Wind className="w-10 h-10 text-windCyan/40" />
                  <span className="text-[11px] mt-1">{t.turbine_code}</span>
                </div>
              )}
              <div className="absolute top-3 left-3 flex gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md ${
                    t.connection_state === 'online'
                      ? 'bg-sysGreen/25 text-sysGreen border border-sysGreen/40'
                      : t.connection_state === 'warning'
                      ? 'bg-warnAmber/25 text-warnAmber border border-warnAmber/40'
                      : 'bg-critRed/25 text-critRed border border-critRed/40'
                  }`}
                >
                  {t.connection_state.toUpperCase()}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/50 text-white">
                  {t.nominal_capacity_w} W · Ø {t.rotor_diameter_m}m
                </span>
              </div>
              {isAdmin && (
                <label className="absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white cursor-pointer" title="Upload Foto Turbin">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handlePhotoUpload(t.id, e.target.files[0])}
                  />
                </label>
              )}
            </div>

            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</h3>
                    <div className="text-[11px] text-appleBlue font-mono">{t.turbine_code}</div>
                  </div>
                  {t.is_active ? (
                    <CheckCircle2 className="w-4 h-4 text-sysGreen shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </div>

                <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{t.location_name}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate font-mono text-[11px]">{t.mqtt_topic}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">Tegangan</div>
                    <div className="text-xs font-semibold tabular-nums">{formatNum(t.last_voltage, 1, 'V')}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Arus</div>
                    <div className="text-xs font-semibold tabular-nums">{formatNum(t.last_current, 2, 'A')}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Daya</div>
                    <div className="text-xs font-semibold tabular-nums">{formatPowerAuto(t.last_power)}</div>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <button
                    onClick={() => openEdit(t)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-200/70 dark:bg-white/10 hover:bg-appleBlue/20 text-xs font-medium transition"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => handleDelete(t)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-critRed/15 hover:bg-critRed/25 text-critRed text-xs font-medium transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Hapus
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="glass-panel rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-semibold">{editingId ? 'Edit Konfigurasi Turbin' : 'Tambah Turbin Angin Baru'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">ID Unik Turbin (contoh: WTB01SHG)</label>
                <input
                  required
                  value={form.turbine_code}
                  onChange={(e) => setForm({ ...form, turbine_code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Nama Turbin</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Lokasi</label>
                <input
                  required
                  value={form.location_name}
                  onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">MQTT Topic</label>
                <input
                  required
                  value={form.mqtt_topic}
                  onChange={(e) => setForm({ ...form, mqtt_topic: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Longitude</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    required
                    value={form.longitude}
                    onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="px-2.5 rounded-xl bg-appleBlue/20 text-appleBlue hover:bg-appleBlue/30 shrink-0"
                    title="Pilih langsung dari peta"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Kapasitas Nominal (W)</label>
                <input
                  type="number"
                  value={form.nominal_capacity_w}
                  onChange={(e) => setForm({ ...form, nominal_capacity_w: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Diameter Rotor (m)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.rotor_diameter_m}
                  onChange={(e) => setForm({ ...form, rotor_diameter_m: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Batas Tegangan (V)</label>
                <input
                  type="number"
                  value={form.max_voltage_v}
                  onChange={(e) => setForm({ ...form, max_voltage_v: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Batas Arus (A)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.max_current_a}
                  onChange={(e) => setForm({ ...form, max_current_a: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Batas Kecepatan Angin (m/s)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.max_wind_speed}
                  onChange={(e) => setForm({ ...form, max_wind_speed: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Offline Timeout (detik)</label>
                <input
                  type="number"
                  value={form.offline_timeout_sec}
                  onChange={(e) => setForm({ ...form, offline_timeout_sec: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1">Deskripsi Perangkat & Informasi Instalasi</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10"
                />
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                <span>Turbin Aktif</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.guest_visible}
                  onChange={(e) => setForm({ ...form, guest_visible: e.target.checked })}
                />
                <span>Izinkan Tampil pada Mode Guest</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-white/15 text-xs">
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-appleBlue text-white text-xs font-semibold hover:bg-blue-600"
              >
                {saving ? 'Menyimpan...' : 'Simpan ke Database'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pickerOpen && (
        <CoordinatePickerModal
          initialLat={form.latitude}
          initialLng={form.longitude}
          onSelect={(lat, lng) => {
            setForm({ ...form, latitude: lat, longitude: lng });
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
};
