import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setCsrfToken, setSessionToken } from '../services/api';
import { PlatformIdentity, RoleCode, UserProfile } from '../types';

const DEFAULT_IDENTITY: PlatformIdentity = {
  platform_name: 'KIANSANTANG',
  full_name: 'Kendali, Instrumentasi, Analisis, dan Sistem Autologger Turbin Angin Nusantara',
  developed_by: 'CITA ITB',
  institution: 'Center for Instrumentation Technology and Automation – Institut Teknologi Bandung',
  tagline_primary: 'Ngajaga Angin, Ngawangun Nagri',
  tagline_professional: 'Presisi Kendali Energi Angin untuk Kemandirian Energi Nusantara.',
  tagline_tech: 'Pemantauan Cerdas, Kendali Cepat, Energi Berkelanjutan.',
  logo_url: '/logo-cita-itb.png',
};

interface AuthContextValue {
  user: UserProfile | null;
  identity: PlatformIdentity;
  loading: boolean;
  login: (username: string, password: string, rememberMe: boolean) => Promise<void>;
  loginAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  refreshIdentity: () => Promise<void>;
  hasRole: (...roles: RoleCode[]) => boolean;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  identity: DEFAULT_IDENTITY,
  loading: true,
  login: async () => {},
  loginAsGuest: async () => {},
  logout: async () => {},
  refreshIdentity: async () => {},
  hasRole: () => false,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [identity, setIdentity] = useState<PlatformIdentity>(DEFAULT_IDENTITY);
  const [loading, setLoading] = useState(true);

  const refreshIdentity = useCallback(async () => {
    try {
      const res = await apiRequest<{ settings: { platform_identity?: PlatformIdentity } }>('/settings/public');
      if (res.settings?.platform_identity) {
        setIdentity({ ...DEFAULT_IDENTITY, ...res.settings.platform_identity });
      }
    } catch {
      // Gunakan default identity institusi
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await refreshIdentity();
      try {
        const res = await apiRequest<{ user: UserProfile; csrfToken: string }>('/auth/me');
        setUser(res.user);
        setCsrfToken(res.csrfToken);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [refreshIdentity]);

  const login = async (username: string, password: string, rememberMe: boolean) => {
    const res = await apiRequest<{ user: UserProfile; csrfToken: string; sessionToken?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, rememberMe }),
    });
    setCsrfToken(res.csrfToken);
    if (res.sessionToken) setSessionToken(res.sessionToken);
    setUser(res.user);
  };

  const loginAsGuest = async () => {
    const res = await apiRequest<{ user: UserProfile; csrfToken: string; sessionToken?: string }>('/auth/guest', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setCsrfToken(res.csrfToken);
    if (res.sessionToken) setSessionToken(res.sessionToken);
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken('');
      setSessionToken('');
      setUser(null);
    }
  };

  const hasRole = (...roles: RoleCode[]) => Boolean(user && roles.includes(user.role));

  return (
    <AuthContext.Provider value={{ user, identity, loading, login, loginAsGuest, logout, refreshIdentity, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
