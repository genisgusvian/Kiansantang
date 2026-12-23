import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Map as MapIcon,
  Wind,
  Activity,
  CloudSun,
  TrendingUp,
  History,
  Database,
  FileText,
  Brain,
  Users,
  Settings,
  Radio,
  ScrollText,
  Menu,
  X,
  LogOut,
  Shield,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { RoleCode } from '../types';
import { formatNum } from '../utils/format';

interface NavEntry {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: RoleCode[];
  group: 'Monitoring' | 'Data & Riset' | 'Administrasi';
}

const ALL_MOBILE_ITEMS: NavEntry[] = [
  { to: '/', label: 'Overview & Peta', icon: LayoutDashboard, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/map', label: 'Live Map Penuh', icon: MapIcon, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/turbines', label: 'Wind Turbines', icon: Wind, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/monitoring', label: 'Realtime Monitoring', icon: Activity, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/weather', label: 'Weather Station', icon: CloudSun, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/performance', label: 'Performance Analysis', icon: TrendingUp, roles: ['super_admin', 'researcher', 'guest'], group: 'Monitoring' },
  { to: '/intelligence', label: 'KIANSANTANG Intelligence', icon: Brain, roles: ['super_admin', 'researcher', 'guest'], group: 'Data & Riset' },
  { to: '/history', label: 'Historical Data', icon: History, roles: ['super_admin', 'researcher'], group: 'Data & Riset' },
  { to: '/database', label: 'Database Explorer', icon: Database, roles: ['super_admin', 'researcher'], group: 'Data & Riset' },
  { to: '/reports', label: 'Report Center (PDF)', icon: FileText, roles: ['super_admin', 'researcher'], group: 'Data & Riset' },
  { to: '/users', label: 'User Management', icon: Users, roles: ['super_admin'], group: 'Administrasi' },
  { to: '/settings', label: 'System Settings', icon: Settings, roles: ['super_admin'], group: 'Administrasi' },
  { to: '/mqtt', label: 'MQTT Configuration', icon: Radio, roles: ['super_admin'], group: 'Administrasi' },
  { to: '/audit', label: 'Audit Log', icon: ScrollText, roles: ['super_admin'], group: 'Administrasi' },
];

export const MobileNav: React.FC = () => {
  const { user, logout } = useAuth();
  const { turbines, selectedTurbineId, setSelectedTurbineId, wsState } = useRealtime();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const roleLabel =
    user?.role === 'super_admin'
      ? 'Super Administrator'
      : user?.role === 'researcher'
      ? 'Researcher / Operator'
      : 'Guest Viewer';

  const permittedItems = ALL_MOBILE_ITEMS.filter((item) => user && item.roles.includes(user.role));
  const primaryPaths = new Set(['/', '/monitoring', '/weather', '/turbines']);
  const isSecondaryRouteActive = !primaryPaths.has(location.pathname);

  const groups: ('Monitoring' | 'Data & Riset' | 'Administrasi')[] = ['Monitoring', 'Data & Riset', 'Administrasi'];

  return (
    <>
      {/* Full Mobile Menu Bottom-Sheet Drawer */}
      {drawerOpen && (
        <div className="no-print md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 max-h-[84dvh] rounded-t-3xl bg-white dark:bg-[#0F1829] border-t border-slate-200/80 dark:border-white/15 shadow-2xl flex flex-col overflow-hidden pb-safe">
            {/* Drag Handle & Header */}
            <div className="pt-2.5 pb-3 px-4 border-b border-slate-200/70 dark:border-white/10">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mb-3" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {user?.fullName || 'Pengguna KIANSANTANG'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <Shield className="w-3.5 h-3.5 text-appleBlue shrink-0" />
                    <span>{roleLabel}</span>
                    <span>·</span>
                    <span className={`inline-flex items-center gap-1 font-medium ${wsState === 'connected' ? 'text-sysGreen' : 'text-critRed'}`}>
                      {wsState === 'connected' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                      {wsState === 'connected' ? 'Live' : 'Offline'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 active:scale-95"
                  aria-label="Tutup Menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Navigation Groups & Quick Fleet Selector */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {groups.map((grp) => {
                const items = permittedItems.filter((i) => i.group === grp);
                if (items.length === 0) return null;
                return (
                  <div key={grp}>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
                      {grp}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {items.map((item) => {
                        const Icon = item.icon;
                        const active = location.pathname === item.to;
                        return (
                          <button
                            key={item.to}
                            onClick={() => {
                              setDrawerOpen(false);
                              navigate(item.to);
                            }}
                            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left text-xs font-medium active:scale-[0.98] transition ${
                              active
                                ? 'bg-appleBlue/15 border-appleBlue/40 text-appleBlue dark:text-[#70B5FF]'
                                : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/70 dark:border-white/[0.07] text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Quick Fleet Selector */}
              {turbines.length > 0 && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2 px-1">
                    Pilih Cepat Lokasi Turbin ({turbines.length})
                  </div>
                  <div className="space-y-1.5">
                    {turbines.map((t) => {
                      const dot =
                        t.connection_state === 'online'
                          ? 'bg-sysGreen'
                          : t.connection_state === 'warning'
                          ? 'bg-warnAmber'
                          : 'bg-critRed';
                      return (
                        <button
                          key={t.id}
                          onClick={() => {
                            setSelectedTurbineId(t.id);
                            setDrawerOpen(false);
                            navigate('/');
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs transition ${
                            selectedTurbineId === t.id
                              ? 'bg-appleBlue/15 border-appleBlue/40 text-appleBlue dark:text-white'
                              : 'bg-slate-50/80 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/[0.06] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                            <span className="font-medium truncate">{t.name}</span>
                            <span className="text-[10px] text-slate-400">({t.turbine_code})</span>
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums shrink-0 ml-2">
                            {formatNum(t.last_voltage, 1, 'V')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Logout Button */}
              <div className="pt-1 pb-2">
                <button
                  onClick={() => {
                    setDrawerOpen(false);
                    logout();
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-critRed/12 hover:bg-critRed/20 border border-critRed/30 text-critRed text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Keluar dari Akun</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Tab Bar with Safe Area Support */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe border-t border-slate-200/80 dark:border-white/10 bg-white/92 dark:bg-[#0B1220]/95 backdrop-blur-xl">
        <div className="h-[60px] px-1.5 grid grid-cols-5 items-center">
          <NavLink
            to="/"
            end
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] active:scale-95 transition ${
                isActive ? 'text-appleBlue font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Peta</span>
          </NavLink>

          <NavLink
            to="/monitoring"
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] active:scale-95 transition ${
                isActive ? 'text-appleBlue font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Activity className="w-5 h-5" />
            <span>Realtime</span>
          </NavLink>

          <NavLink
            to="/weather"
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] active:scale-95 transition ${
                isActive ? 'text-appleBlue font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <CloudSun className="w-5 h-5" />
            <span>Cuaca</span>
          </NavLink>

          <NavLink
            to="/turbines"
            onClick={() => setDrawerOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] active:scale-95 transition ${
                isActive ? 'text-appleBlue font-semibold' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Wind className="w-5 h-5" />
            <span>Turbin</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] active:scale-95 transition ${
              drawerOpen || isSecondaryRouteActive
                ? 'text-appleBlue font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
};
