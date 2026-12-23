import React, { useState } from 'react';
import {
  Bell,
  Sun,
  Moon,
  Monitor,
  LogOut,
  Wifi,
  WifiOff,
  AlertTriangle,
  CheckCheck,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme, ThemeMode } from '../contexts/ThemeContext';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatWIB } from '../utils/format';
import { LogoCitaITB } from './LogoCitaITB';

export const Header: React.FC = () => {
  const { user, identity, logout } = useAuth();
  const { mode, setMode } = useTheme();
  const { summary, notifications, wsState, markAllNotificationsRead } = useRealtime();
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const cycleTheme = () => {
    const order: ThemeMode[] = ['dark', 'light', 'system'];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    setMode(next);
  };

  const roleLabel =
    user?.role === 'super_admin'
      ? 'Super Administrator'
      : user?.role === 'researcher'
      ? 'Researcher / Operator'
      : 'Guest Viewer';

  return (
    <header className="no-print sticky top-0 z-30 pt-safe border-b border-slate-200/75 dark:border-white/10 bg-white/85 dark:bg-[#0B1220]/88 backdrop-blur-xl">
      <div className="h-14 sm:h-16 px-3.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="md:hidden shrink-0">
            <LogoCitaITB size="sm" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                {identity.platform_name}
              </h1>
              {/* Mobile Live Dot */}
              <span
                className={`sm:hidden w-2 h-2 rounded-full shrink-0 ${
                  wsState === 'connected' ? 'bg-sysGreen animate-pulse' : 'bg-critRed'
                }`}
                title={wsState === 'connected' ? 'Realtime Live' : 'Reconnecting...'}
              />
              <span className="hidden lg:inline-block text-xs text-slate-400">·</span>
              <span className="hidden lg:inline-block text-xs text-slate-500 dark:text-slate-400 truncate">
                {identity.full_name}
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {identity.institution}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* DEMO MODE Badge */}
          {summary?.demo_mode && (
            <div className="flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-warnAmber/15 text-amber-700 dark:text-warnAmber border border-warnAmber/35">
              <AlertTriangle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden xs:inline">DEMO</span>
            </div>
          )}

          {/* Realtime Stream Status (Desktop/Tablet) */}
          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              wsState === 'connected'
                ? 'bg-sysGreen/10 text-emerald-700 dark:text-sysGreen border-sysGreen/25'
                : 'bg-critRed/10 text-red-600 dark:text-critRed border-critRed/25'
            }`}
          >
            {wsState === 'connected' ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{wsState === 'connected' ? 'Realtime Live' : 'Reconnecting...'}</span>
          </div>

          {/* Theme Toggle (Dark / Light / Auto System) */}
          <button
            onClick={cycleTheme}
            title={`Tema saat ini: ${mode.toUpperCase()} (klik untuk mengganti)`}
            className="p-2.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 active:scale-95 transition"
          >
            {mode === 'dark' ? (
              <Moon className="w-4 h-4" />
            ) : mode === 'light' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Monitor className="w-4 h-4" />
            )}
          </button>

          {/* Notification Center */}
          <div className="relative">
            <button
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 active:scale-95 transition"
              aria-label="Notification Center"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-critRed text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 sm:hidden"
                  onClick={() => setNotifOpen(false)}
                />
                <div className="fixed inset-x-3 top-[calc(3.75rem+env(safe-area-inset-top,0px))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-2xl glass-panel p-3.5 z-50">
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-200/70 dark:border-white/10">
                    <span className="text-xs font-semibold">Notification Center</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={markAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-[11px] text-appleBlue hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Tandai dibaca
                      </button>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="sm:hidden p-1 rounded-lg text-slate-400 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[60vh] sm:max-h-80 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">Tidak ada notifikasi sistem.</p>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <div
                          key={n.id}
                          className={`p-2.5 rounded-xl border text-xs ${
                            n.severity === 'critical'
                              ? 'bg-critRed/10 border-critRed/25'
                              : n.severity === 'warning'
                              ? 'bg-warnAmber/10 border-warnAmber/25'
                              : 'bg-slate-100/70 dark:bg-white/5 border-slate-200/60 dark:border-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">{n.title}</span>
                            <span className="text-[10px] uppercase font-bold opacity-75">{n.severity}</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">{n.message}</p>
                          <div className="mt-1 text-[10px] text-slate-400">{formatWIB(n.created_at)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* User Badge & Logout (Desktop/Tablet) */}
          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200/80 dark:border-white/10">
            <div className="text-right leading-tight">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{user?.fullName}</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1">
                <Shield className="w-3 h-3 text-appleBlue" />
                {roleLabel}
              </div>
            </div>
            <button
              onClick={logout}
              title="Keluar"
              className="p-2 rounded-xl text-slate-500 hover:text-critRed hover:bg-critRed/10 transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
