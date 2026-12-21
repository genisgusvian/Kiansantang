import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Wind, Activity, CloudSun, TrendingUp, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const MobileNav: React.FC = () => {
  const { logout } = useAuth();

  return (
    <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 h-16 px-2 flex items-center justify-around border-t border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#0B1220]/95 backdrop-blur-xl">
      <NavLink
        to="/"
        end
        className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[10px] ${isActive ? 'text-appleBlue font-semibold' : 'text-slate-500'}`}
      >
        <LayoutDashboard className="w-5 h-5" />
        <span>Map</span>
      </NavLink>
      <NavLink
        to="/monitoring"
        className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[10px] ${isActive ? 'text-appleBlue font-semibold' : 'text-slate-500'}`}
      >
        <Activity className="w-5 h-5" />
        <span>Realtime</span>
      </NavLink>
      <NavLink
        to="/turbines"
        className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[10px] ${isActive ? 'text-appleBlue font-semibold' : 'text-slate-500'}`}
      >
        <Wind className="w-5 h-5" />
        <span>Turbin</span>
      </NavLink>
      <NavLink
        to="/weather"
        className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[10px] ${isActive ? 'text-appleBlue font-semibold' : 'text-slate-500'}`}
      >
        <CloudSun className="w-5 h-5" />
        <span>Cuaca</span>
      </NavLink>
      <NavLink
        to="/performance"
        className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[10px] ${isActive ? 'text-appleBlue font-semibold' : 'text-slate-500'}`}
      >
        <TrendingUp className="w-5 h-5" />
        <span>Analisis</span>
      </NavLink>
      <button onClick={logout} className="flex flex-col items-center gap-0.5 text-[10px] text-critRed">
        <LogOut className="w-5 h-5" />
        <span>Keluar</span>
      </button>
    </nav>
  );
};
