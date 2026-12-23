# Panduan Aplikasi Mobile Android & iOS (Capacitor) — KIANSANTANG CITA ITB

Platform web **KIANSANTANG** telah dikonfigurasi menggunakan **Capacitor 7** sehingga kode React/TypeScript yang sama di folder `frontend/` dapat dibangun langsung menjadi aplikasi native **Android (`.apk` / `.aab`)** dan **iOS (`.ipa`)** dengan tampilan UI yang ramah layar HP (dukungan *Safe-Area Notch/Dynamic Island*, *Bottom Tab Bar*, *Slide-Up Menu Drawer*, *Bottom-Sheet Map Summary*, serta konfigurasi URL Server dinamis).

---

## 1. Struktur Proyek Mobile

- `frontend/capacitor.config.ts` — Konfigurasi utama Capacitor (`appId: id.ac.itb.cita.kiansantang`, `appName: KIANSANTANG`).
- `frontend/android/` — Proyek native **Android Studio (Gradle)**.
- `frontend/ios/` — Proyek native **Xcode (Swift Package Manager / SPM)** — tidak memerlukan CocoaPods.
- `frontend/src/utils/nativeApp.ts` — Integrasi Status Bar gelap (`#0B1220`), tombol *Back* fisik Android, dan *Splash Screen*.

---

## 2. Mengatur URL Server Backend dari Aplikasi HP

Saat aplikasi berjalan di HP Android atau iPhone, aplikasi tidak berjalan pada domain yang sama dengan server backend. Ada **2 cara** menghubungkannya ke server KIANSANTANG:

### Cara A — Langsung dari Halaman Login Aplikasi (Tanpa Rebuild APK/IPA)
1. Buka aplikasi **KIANSANTANG** di HP.
2. Pada kartu **Login**, ketuk ikon **Pengaturan Server** (ikon *slider* di kanan atas kartu login).
3. Masukkan alamat server backend Anda:
   - **Server Produksi Default (Otomatis):** `https://kiansantang.citaitb.web.id`
   - **Jaringan Wi-Fi / LAN Lokal yang sama dengan laptop server:** `http://192.168.x.x` (cek IP laptop dengan `ipconfig getifaddr en0`)
   - **Android Emulator ke Docker lokal di laptop:** `http://10.0.2.2`
   - **iOS Simulator ke Docker lokal di Mac:** `http://localhost`
4. Ketuk **Simpan** — indikator **Server / DB / MQTT** akan otomatis berubah menjadi **Online** dan Anda dapat login atau memilih **Continue as Guest**.

### Cara B — Menetapkan URL Default Saat Build (Opsional)
Sebelum menjalankan build untuk produksi, Anda dapat menetapkan variabel `VITE_MOBILE_SERVER_URL`:
```bash
cd frontend
VITE_MOBILE_SERVER_URL=https://kiansantang.citaitb.web.id npm run cap:sync
```

---

## 3. Alur Update Kode Web ke Android & iOS

Setiap kali Anda mengubah kode UI di `frontend/src/`, jalankan satu perintah ini untuk mem-build ulang React dan menyalin aset terbaru ke proyek Android & iOS:

```bash
cd frontend
npm run cap:sync
```

---

## 4. Membangun Aplikasi Android (`.apk` / `.aab`)

### Prasyarat
- **Android Studio** (termasuk Android SDK & JDK 17/21).

### Langkah Build di Android Studio
1. Buka proyek Android:
   ```bash
   cd frontend
   npm run cap:android
   ```
   *(Atau buka Android Studio → **Open** → pilih folder `kiansantang-monitoring/frontend/android`).*
2. Tunggu proses **Gradle Sync** selesai.
3. Hubungkan HP Android (dengan *USB Debugging* aktif) atau jalankan *Android Emulator*, lalu klik tombol **Run (▶)**.
4. Untuk menghasilkan file installer **APK**:
   - Pilih menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
   - File APK siap dipasang berada di: `frontend/android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 5. Membangun Aplikasi iOS (iPhone / iPad)

### Prasyarat
- **macOS** dengan **Xcode 15+** terpasang (menggunakan Swift Package Manager bawaan Xcode, tanpa perlu menginstal CocoaPods).

### Langkah Build di Xcode
1. Buka proyek iOS di Xcode:
   ```bash
   cd frontend
   npm run cap:ios
   ```
   *(Atau buka file `frontend/ios/App/App.xcodeproj` langsung di Xcode).*
2. Di panel kiri Xcode, klik target **App**, buka tab **Signing & Capabilities**, lalu pilih **Team** (Apple ID / Apple Developer Account Anda).
3. Pilih **iPhone Simulator** atau perangkat iPhone fisik yang terhubung via kabel/Wi-Fi di toolbar atas Xcode.
4. Klik tombol **Run (▶)** (`Cmd + R`) untuk memasang dan menjalankan aplikasi **KIANSANTANG** di iPhone.
