import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'id.ac.itb.cita.kiansantang',
  appName: 'KIANSANTANG',
  webDir: 'dist',
  backgroundColor: '#0B1220',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0B1220',
      overlaysWebView: false,
    },
  },
};

export default config;
