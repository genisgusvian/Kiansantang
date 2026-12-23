import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

/**
 * Inisialisasi integrasi native Capacitor untuk Android & iOS:
 * - Mengatur warna Status Bar gelap (#0B1220) selaras tema KIANSANTANG
 * - Menangani tombol Back fisik/gesture pada Android agar kembali ke halaman sebelumnya
 * - Menyembunyikan Splash Screen setelah React siap
 */
export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#0B1220' });
    }
  } catch {
    // Abaikan bila plugin tidak aktif pada platform tertentu
  }

  try {
    await CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1 && window.location.pathname !== '/') {
        window.history.back();
      } else {
        CapApp.exitApp();
      }
    });
  } catch {
    // Abaikan bila gagal mendaftarkan listener
  }

  try {
    await SplashScreen.hide();
  } catch {
    // Abaikan bila splash screen sudah tertutup otomatis
  }
}
