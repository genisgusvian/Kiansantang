import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { RealtimeProvider } from './contexts/RealtimeContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { ToastContainer } from './components/ToastContainer';
import { LogoCitaITB } from './components/LogoCitaITB';
import { RoleCode } from './types';

import { LoginPage } from './pages/LoginPage';
import { OverviewMapPage } from './pages/OverviewMapPage';
import { TurbinesPage } from './pages/TurbinesPage';
import { RealtimeMonitorPage } from './pages/RealtimeMonitorPage';
import { PerformancePage } from './pages/PerformancePage';
import { WeatherStationPage } from './pages/WeatherStationPage';
import { HistoricalPage } from './pages/HistoricalPage';
import { DatabaseExplorerPage } from './pages/DatabaseExplorerPage';
import { ReportCenterPage } from './pages/ReportCenterPage';
import { IntelligencePage } from './pages/IntelligencePage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';
import { MqttConfigPage } from './pages/MqttConfigPage';
import { AuditLogPage } from './pages/AuditLogPage';

const RoleGuard: React.FC<{ roles?: RoleCode[]; children: React.ReactNode }> = ({ roles, children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-midnight text-slate-300 text-sm">
        Memuat platform KIANSANTANG by CITA ITB...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const DashboardLayout: React.FC<{ children: React.ReactNode; hideFooter?: boolean }> = ({ children, hideFooter = false }) => {
  const [collapsed, setCollapsed] = useState(false);
  const { identity } = useAuth();

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-midnight text-slate-900 dark:text-slate-100">
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1">{children}</main>
        {!hideFooter && (
          <footer className="no-print px-4 sm:px-6 py-4 mb-[calc(60px+env(safe-area-inset-bottom,0px))] md:mb-0 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
            <div className="flex items-center gap-2.5">
              <LogoCitaITB size="sm" />
              <span className="line-clamp-1">{identity.institution}</span>
            </div>
            <span>{identity.platform_name} · “{identity.tagline_primary}”</span>
          </footer>
        )}
      </div>
      <MobileNav />
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RealtimeProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<RoleGuard><DashboardLayout hideFooter><OverviewMapPage /></DashboardLayout></RoleGuard>} />
              <Route path="/map" element={<RoleGuard><DashboardLayout hideFooter><OverviewMapPage mapOnly /></DashboardLayout></RoleGuard>} />
              <Route path="/turbines" element={<RoleGuard><DashboardLayout><TurbinesPage /></DashboardLayout></RoleGuard>} />
              <Route path="/monitoring" element={<RoleGuard><DashboardLayout><RealtimeMonitorPage /></DashboardLayout></RoleGuard>} />
              <Route path="/weather" element={<RoleGuard><DashboardLayout><WeatherStationPage /></DashboardLayout></RoleGuard>} />
              <Route path="/performance" element={<RoleGuard><DashboardLayout><PerformancePage /></DashboardLayout></RoleGuard>} />
              <Route path="/intelligence" element={<RoleGuard><DashboardLayout><IntelligencePage /></DashboardLayout></RoleGuard>} />

              {/* Restricted to Super Admin & Researcher */}
              <Route path="/history" element={<RoleGuard roles={['super_admin', 'researcher']}><DashboardLayout><HistoricalPage /></DashboardLayout></RoleGuard>} />
              <Route path="/database" element={<RoleGuard roles={['super_admin', 'researcher']}><DashboardLayout><DatabaseExplorerPage /></DashboardLayout></RoleGuard>} />
              <Route path="/reports" element={<RoleGuard roles={['super_admin', 'researcher']}><DashboardLayout><ReportCenterPage /></DashboardLayout></RoleGuard>} />

              {/* Restricted to Super Admin Only */}
              <Route path="/users" element={<RoleGuard roles={['super_admin']}><DashboardLayout><UsersPage /></DashboardLayout></RoleGuard>} />
              <Route path="/settings" element={<RoleGuard roles={['super_admin']}><DashboardLayout><SettingsPage /></DashboardLayout></RoleGuard>} />
              <Route path="/mqtt" element={<RoleGuard roles={['super_admin']}><DashboardLayout><MqttConfigPage /></DashboardLayout></RoleGuard>} />
              <Route path="/audit" element={<RoleGuard roles={['super_admin']}><DashboardLayout><AuditLogPage /></DashboardLayout></RoleGuard>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </RealtimeProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
