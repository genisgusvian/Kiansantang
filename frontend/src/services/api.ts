const SERVER_URL_KEY = 'kiansantang_server_url';
const SESSION_TOKEN_KEY = 'kiansantang_session_token';
export const DEFAULT_MOBILE_SERVER_URL = 'https://kiansantang.citaitb.web.id';

let csrfTokenMemory = '';

/**
 * Deteksi apakah aplikasi berjalan di dalam Capacitor Native Shell (Android / iOS).
 */
export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  return window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:';
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  // Hilangkan trailing /api jika user tidak sengaja mengetiknya
  return trimmed.replace(/\/api$/i, '');
}

export function getConfiguredServerUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(SERVER_URL_KEY);
      if (saved && saved.trim()) return normalizeServerUrl(saved);
    } catch {
      // ignore storage access issues
    }
  }
  const envUrl = import.meta.env.VITE_MOBILE_SERVER_URL;
  if (envUrl && String(envUrl).trim()) {
    return normalizeServerUrl(String(envUrl));
  }
  if (isCapacitorNative()) {
    return DEFAULT_MOBILE_SERVER_URL;
  }
  return '';
}

export function setConfiguredServerUrl(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeServerUrl(url);
    if (normalized) {
      window.localStorage.setItem(SERVER_URL_KEY, normalized);
    } else {
      window.localStorage.removeItem(SERVER_URL_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export function getApiBaseUrl(): string {
  const customOrigin = getConfiguredServerUrl();
  if (customOrigin) {
    return `${customOrigin}/api`;
  }
  const envBase = import.meta.env.VITE_API_BASE_URL;
  if (envBase && /^https?:\/\//i.test(String(envBase))) {
    return String(envBase).replace(/\/+$/, '');
  }
  if (isCapacitorNative()) {
    // Default fallback untuk Android Emulator (10.0.2.2 mengarah ke host localhost)
    const isAndroid = /android/i.test(navigator.userAgent);
    return isAndroid ? 'http://10.0.2.2/api' : 'http://localhost/api';
  }
  return envBase || '/api';
}

export function getWsUrl(): string {
  const customOrigin = getConfiguredServerUrl();
  const token = getSessionToken();
  const appendToken = (baseWs: string) =>
    token ? `${baseWs}${baseWs.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : baseWs;

  if (customOrigin) {
    const wsOrigin = customOrigin.replace(/^http/i, 'ws');
    return appendToken(`${wsOrigin}/ws`);
  }
  if (import.meta.env.VITE_WS_URL) {
    return appendToken(String(import.meta.env.VITE_WS_URL));
  }
  if (isCapacitorNative()) {
    const isAndroid = /android/i.test(navigator.userAgent);
    const host = isAndroid ? 'ws://10.0.2.2/ws' : 'ws://localhost/ws';
    return appendToken(host);
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return appendToken(`${protocol}//${window.location.host}/ws`);
}

/**
 * Mengubah path relatif seperti `/uploads/...` agar mengarah ke server backend saat berjalan di Capacitor,
 * sementara aset statis bawaan bundle seperti `/logo-cita-itb.png` tetap dimuat secara lokal.
 */
export function resolveAssetUrl(assetPath: string | null | undefined): string | null {
  if (!assetPath) return null;
  if (/^https?:\/\//i.test(assetPath) || assetPath.startsWith('data:')) return assetPath;
  if (assetPath.startsWith('/uploads/')) {
    const customOrigin = getConfiguredServerUrl();
    if (customOrigin) return `${customOrigin}${assetPath}`;
    if (isCapacitorNative()) {
      const isAndroid = /android/i.test(navigator.userAgent);
      return `${isAndroid ? 'http://10.0.2.2' : 'http://localhost'}${assetPath}`;
    }
  }
  return assetPath;
}

export function setCsrfToken(token: string) {
  csrfTokenMemory = token;
}

export function getCsrfToken(): string {
  return csrfTokenMemory;
}

export function setSessionToken(token: string) {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export async function apiRequest<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const sessionToken = getSessionToken();
  if (sessionToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }

  if (options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase()) && csrfTokenMemory) {
    headers['X-CSRF-Token'] = csrfTokenMemory;
  }

  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let errMsg = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      errMsg = body.error || errMsg;
    } catch {
      // ignore parse errors
    }
    throw new Error(errMsg);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as unknown as T;
}

export function getExportUrl(pathWithQuery: string): string {
  const base = `${getApiBaseUrl()}${pathWithQuery}`;
  const token = getSessionToken();
  if (!token) return base;
  return `${base}${base.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}
