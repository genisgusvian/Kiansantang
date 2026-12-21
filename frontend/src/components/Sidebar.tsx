import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Map as MapIcon,
  Wind,
  CloudSun,
  Activity,
  TrendingUp,
  History,
  Database,
  FileText,
  Brain,
  Users,
  Settings,
  Radio,
  ScrollText,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { LogoCitaITB } from './LogoCitaITB';
import { RoleCode } from '../types';
import { formatNum } from '../utils/format';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: RoleCode[];
}

const MONITORING_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['super_admin', 'researcher', 'guest'] },
  { to: '/map', label: 'Live Map', icon: MapIcon, roles: ['super_admin', 'researcher', 'guest'] },
  { to: '/turbines', label: 'Wind Turbines', icon: Wind, roles: ['super_admin', 'researcher', 'guest'] },
  { to: '/monitoring', label: 'Realtime Monitoring', icon: Activity, roles: ['super_admin', 'researcher', 'guest'] },
  { to: '/weather', label: 'Weather Station', icon: CloudSun, roles: ['super_admin', 'researcher', 'guest'] },
  { to: '/performance', label: 'Performance Analysis', icon: TrendingUp, roles: ['super_admin', 'researcher', 'guest'] },
];

const DATA_ITEMS: NavItem[] = [
  { to: '/history', label: 'Historical Data', icon: History, roles: ['super_admin', 'researcher'] },
  { to: '/database', label: 'Database Explorer', icon: Database, roles: ['super_admin', 'researcher'] },
  { to: '/reports', label: 'Report Center', icon: FileText, roles: ['super_admin', 'researcher'] },
  { to: '/intelligence', label: 'KIANSANTANG Intelligence', icon: Brain, roles: ['super_admin', 'researcher', 'guest'] },
];

const ADMIN_ITEMS: NavItem[] = [
  { to: '/users', label: 'User Management', icon: Users, roles: ['super_admin'] },
  { to: '/settings', label: 'System Settings', icon: Settings, roles: ['super_admin'] },
  { to: '/mqtt', label: 'MQTT Configuration', icon: Radio, roles: ['super_admin'] },
  { to: '/audit', label: 'Audit Log', icon: ScrollText, roles: ['super_admin'] },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggle }) => {
  const { user, identity } = useAuth();
  const { turbines, selectedTurbineId, setSelectedTurbineId } = useRealtime();
  const navigate = useNavigate();

  const filterByRole = (items: NavItem[]) =>
    items.filter((i) => user && i.roles.includes(user.role));

  const monitoring = filterByRole(MONITORING_ITEMS);
  const dataResearch = filterByRole(DATA_ITEMS);
  const admin = filterByRole(ADMIN_ITEMS);

  const renderGroup = (title: string, items: NavItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        {!collapsed && (
          <div className="px-3 mb-1.5 text-[10px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
            {title}
          </div>
        )}
        <nav className="space-y-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-appleBlue/15 text-appleBlue dark:bg-[#173A65] dark:text-[#70B5FF] shadow-sm'
                      : 'text-slate-600 dark:text-[#CBD5E1] hover:bg-slate-200/60 dark:hover:bg-white/5'
                  }`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <aside
      className={`no-print hidden md:flex flex-col shrink-0 h-screen sticky top-0 z-30 transition-all duration-200 border-r border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#101A2A]/95 backdrop-blur-2xl ${
        collapsed ? 'w-[72px]' : 'w-[264px]'
      }`}
    >
      {/* Header Brand */}
      <div className="h-16 px-3.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10">
        {!collapsed ? (
          <LogoCitaITB size="sm" showText />
        ) : (
          <div className="mx-auto">
            <Wind className="w-6 h-6 text-windCyan" />
          </div>
        )}
        <button
          onClick={onToggle}
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition"
          aria-label="Toggle Sidebar"
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-2.5 py-4">
        {renderGroup('Monitoring', monitoring)}
        {renderGroup('Data & Research', dataResearch)}
        {renderGroup('Administration', admin)}

        {/* Quick Fleet Selector — klik otomatis fly-to lokasi turbin di peta */}
        {!collapsed && turbines.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-white/10">
            <div className="px-3 mb-2 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase text-slate-400 dark:text-slate-500">
              <span>Fleet Turbin ({turbines.length}/10)</span>
            </div>
            <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
              {turbines.map((t) => {
                const dotColor =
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
                      navigate('/');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-left text-xs transition ${
                      selectedTurbineId === t.id
                        ? 'bg-appleBlue/15 text-appleBlue dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                      <span className="truncate font-medium">{t.turbine_code}</span>
                    </span>
                    <span className="tabular-nums text-[11px] text-slate-400">
                      {t.last_voltage !== null
                        ? `${formatNum(t.last_voltage, 1, 'V')} · ${formatNum(t.last_current, 2, 'A')}`
                        : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Institutional Footer */}
      {!collapsed && (
        <div className="p-3 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="font-medium text-slate-700 dark:text-slate-300 truncate">
            {identity.tagline_primary}
          </div>
          <div className="text-[10px] opacity-80 truncate">Developed by {identity.developed_by}</div>
        </div>
      )}
    </aside>
  );
};
