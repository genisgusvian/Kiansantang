# KIANSANTANG — Kendali, Instrumentasi, Analisis, dan Sistem Autologger Turbin Angin Nusantara

> **“Ngajaga Angin, Ngawangun Nagri”**  
> *Presisi Kendali Energi Angin untuk Kemandirian Energi Nusantara.*  
> Developed by **CITA ITB** (Center for Instrumentation Technology and Automation – Institut Teknologi Bandung).

Platform monitoring, analitik teknik, dan manajemen turbin angin multilokasi (hingga 10 unit) berbasis web modern dengan desain *Map-First* bergaya Apple Maps/macOS, terintegrasi penuh dengan **MQTT**, **Node-RED**, **PostgreSQL/TimescaleDB**, dan layanan inferensi **Python SVM**.

---

## Ringkasan Fitur Utama

- **Map-First Dashboard (Apple Maps Style):** Peta interaktif Leaflet.js (Dark, Standard, Satellite, Terrain), custom wind turbine SVG marker dengan status warna (`Online`, `Warning`, `Offline`), marker clustering, pencarian lokasi, *smooth fly-to*, floating info card, dan fullscreen mode.
- **Manajemen Multilokasi (Maks. 10 Turbin):** Tambah/Edit/Hapus turbin, pilih koordinat langsung di peta, konfigurasi topic MQTT, kapasitas nominal, diameter rotor, threshold tegangan/arus/angin/RPM, offline timeout, dan upload foto instalasi.
- **Realtime Monitoring & ECharts:** 10+ circular/semi-circular animated gauges (Voltage, Current, Power, Wind Speed, RPM, Cp, Efficiency, Temperature, Humidity, Pressure), N/A fallback otomatis, serta grafik Apache ECharts realtime (PNG export, zoom/pan, fullscreen, scatter power curve).
- **Role-Based Access Control (Frontend & Backend):**
  - `Super Administrator`: Akses penuh (Turbin, Pengguna, MQTT, Pengaturan Institusi & Logo CITA ITB, Audit Log).
  - `Researcher / Operator`: Monitoring, Analisis Performa, Data Historis, Database Explorer (Read-Only), Export CSV/Excel, Laporan PDF.
  - `Guest`: Akses langsung (*Continue as Guest*) khusus peta & tren realtime terbatas (rolling window maks. 15 menit), diblokir pada tingkat API untuk historis/DB/export.
- **KIANSANTANG Intelligence & Performance Analysis:** Perhitungan fisika ($P = V \times I$, $P_{wind} = 0.5\rho A v^3$, $A = \pi D^2/4$, $C_p$, Capacity Factor, Availability), ringkasan kondisi bahasa Indonesia otomatis, dan jembatan inferensi Python SVM (`ml-service`).
- **KIANSANTANG Report Center (A4 PDF):** Generator laporan harian/mingguan/bulanan/tahunan/custom/perbandingan berformat A4 institusi lengkap dengan logo resmi CITA ITB dan layout cetak khusus.
- **Demo Mode Realistis:** Simulasi berbasis fisika yang dipisahkan secara tegas (`is_demo = TRUE`) dari data penelitian aktual.

---

## Instalasi Cepat (Docker Compose — Direkomendasikan)

1. Salin file konfigurasi environment:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env`, minimal ubah `SESSION_SECRET`, `DB_PASSWORD`, dan `INITIAL_ADMIN_PASSWORD`.
3. Jalankan seluruh layanan (PostgreSQL/TimescaleDB, Python SVM Service, Backend Node.js, Frontend React, Nginx):
   ```bash
   docker compose up -d --build
   ```
4. Buka browser di `http://localhost` dan login menggunakan kredensial `INITIAL_ADMIN_USERNAME` & `INITIAL_ADMIN_PASSWORD` dari `.env` (atau klik **Continue as Guest**).
5. Unggah **Logo Resmi CITA ITB** melalui menu **System Settings** (hanya Super Administrator).

---

## Menjalankan Secara Lokal (Development)

### Prasyarat
- Node.js 20+
- PostgreSQL 16 (opsional TimescaleDB)
- Python 3.11+ (opsional untuk `ml-service`)

### Langkah
```bash
# 1. Buat database PostgreSQL bernama kiansantang_db dan atur .env
cp .env.example .env

# 2. Jalankan Backend (migrasi SQL & seed berjalan otomatis saat startup)
cd backend
npm install
npm run dev

# 3. Jalankan Frontend (terminal baru)
cd frontend
npm install
npm run dev

# 4. (Opsional) Jalankan layanan inferensi Python SVM
cd ml-service
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```

Frontend tersedia di `http://localhost:5173` dan Backend API di `http://localhost:4000`.

---

## Panduan Lanjutan
- `docs/DEPLOYMENT_VPS.md` — Deployment Ubuntu Server VPS, HTTPS Certbot, dan Backup PostgreSQL.
- `docs/MQTT_CONFIGURATION.md` — Konfigurasi Broker MQTT (`citaitb.com:1883`), TLS, dan Mapping JSON.
- `docs/NODERED_INTEGRATION.md` — Import Flow Node-RED (`nodered/kiansantang-nodered-flow.json`) dan pencegahan duplikasi.
- `docs/USER_AND_TURBINE_GUIDE.md` — Panduan Menambah Turbin, Mengelola Akun Lokal, dan Upload Logo Resmi CITA ITB.
