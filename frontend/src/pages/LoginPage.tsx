import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, ArrowRight, Radio, Database, Server, Compass } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/api';
import { LogoCitaITB } from '../components/LogoCitaITB';

interface ServerStatus {
  server: string;
  database: { connected: boolean; latencyMs: number | null };
  mqtt: { connected: boolean; enabled: boolean };
  demo_mode: boolean;
}

export const LoginPage: React.FC = () => {
  const { login, loginAsGuest, identity } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<ServerStatus | null>(null);

  useEffect(() => {
    apiRequest<ServerStatus>('/auth/status').then(setStatus).catch(() => setStatus(null));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password, rememberMe);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginAsGuest();
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 overflow-hidden bg-[#070D19] text-white">
      {/* Blue-Hour Coastal & Mountain Wind Landscape Backdrop (Clean Vector Atmosphere) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(0,122,255,0.22), transparent 45%), radial-gradient(circle at 82% 28%, rgba(0,199,190,0.18), transparent 42%), linear-gradient(180deg, #0B1220 0%, #0F1C32 55%, #08111F 100%)',
        }}
      />
      <svg
        className="absolute bottom-0 inset-x-0 w-full h-[46vh] opacity-35 pointer-events-none"
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
      >
        <path
          d="M0,310 Q220,210 470,275 T980,235 T1440,290 L1440,420 L0,420 Z"
          fill="#10213B"
        />
        <path
          d="M0,355 Q340,270 720,330 T1440,320 L1440,420 L0,420 Z"
          fill="#0B1629"
        />
        {/* Silhouette Wind Turbines */}
        {[240, 410, 1080, 1240].map((x, i) => (
          <g key={x} transform={`translate(${x}, ${205 + (i % 2) * 35})`} stroke="#00C7BE" strokeOpacity="0.45" strokeWidth="2">
            <line x1="0" y1="0" x2="0" y2="95" />
            <circle cx="0" cy="0" r="3" fill="#00C7BE" />
            <line x1="0" y1="0" x2="0" y2="-36" />
            <line x1="0" y1="0" x2="31" y2="18" />
            <line x1="0" y1="0" x2="-31" y2="18" />
          </g>
        ))}
      </svg>

      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
        {/* Left Institutional Hero */}
        <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
          <div className="inline-flex items-center gap-3">
            <LogoCitaITB size="lg" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-windCyan font-medium">
              <Compass className="w-3.5 h-3.5" />
              <span>{identity.tagline_primary}</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white">
              {identity.platform_name}
            </h1>
            <p className="text-base sm:text-lg text-slate-300 font-medium">
              {identity.full_name}
            </p>
            <p className="text-sm text-slate-400 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              {identity.tagline_professional} {identity.tagline_tech}
            </p>
          </div>

          {/* Live Server Telemetry Status */}
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <Server className={`w-3.5 h-3.5 ${status?.server === 'online' ? 'text-sysGreen' : 'text-critRed'}`} />
              <span>Server: {status?.server === 'online' ? 'Online' : 'Menghubungkan...'}</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <Database className={`w-3.5 h-3.5 ${status?.database?.connected ? 'text-sysGreen' : 'text-warnAmber'}`} />
              <span>Database: {status?.database?.connected ? `Terhubung (${status.database.latencyMs}ms)` : 'Offline'}</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
              <Radio className={`w-3.5 h-3.5 ${status?.mqtt?.connected ? 'text-windCyan' : 'text-slate-400'}`} />
              <span>MQTT: {status?.mqtt?.connected ? 'Connected' : 'Standby'}</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 pt-2">
            Developed by <strong className="text-slate-300">{identity.developed_by}</strong> · {identity.institution}
          </p>
        </div>

        {/* Right Glassmorphism Login Card */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl bg-[#101A2A]/85 backdrop-blur-2xl border border-white/12 p-6 sm:p-8 shadow-glass">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-white">Masuk ke Platform Monitoring</h2>
              <p className="text-xs text-slate-400 mt-1">
                Autentikasi lokal terkelola Administrator CITA ITB. Tidak tersedia registrasi publik.
              </p>
            </div>

            {error && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-critRed/15 border border-critRed/35 text-xs text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username institusi"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/5 border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-appleBlue transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white/5 border border-white/12 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-appleBlue transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-white/20 bg-white/10 text-appleBlue focus:ring-appleBlue"
                />
                <span>Remember me (7 hari)</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-appleBlue hover:bg-blue-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition shadow-lg shadow-appleBlue/25"
              >
                <span>{submitting ? 'Memverifikasi...' : 'Masuk'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-[11px] text-slate-500">
              <div className="flex-1 h-px bg-white/10" />
              <span>ATAU AKSES PEMANTAUAN PUBLIK</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleGuest}
              className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 text-sm font-medium transition"
            >
              Continue as Guest
            </button>
            <p className="text-[11px] text-slate-500 text-center mt-2">
              Guest hanya dapat memantau peta realtime, gauge, dan tren singkat tanpa akses data historis.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
