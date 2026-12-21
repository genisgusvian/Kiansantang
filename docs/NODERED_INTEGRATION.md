# Panduan Integrasi Node-RED — KIANSANTANG by CITA ITB

## 1. Arsitektur Anti-Duplikasi (Single Writer Principle)
Agar tidak terjadi pencatatan ganda pada tabel `sensor_readings`, pilih salah satu pola berikut untuk setiap topik turbin:
1. **Pola A (Disarankan bila Node-RED melakukan preprocessing):** Node-RED subscribe ke broker MQTT `citaitb.com`, melakukan validasi/normalisasi, lalu mengirim HTTP `POST` ke `/api/telemetry/webhook` (nonaktifkan `MQTT_ENABLED=false` di backend untuk topik yang sama).
2. **Pola B (Langsung via Backend):** Backend KIANSANTANG subscribe langsung ke MQTT broker; Node-RED hanya digunakan untuk kontrol atau forwarding lain tanpa menulis langsung ke tabel `sensor_readings`.

Sebagai lapisan proteksi tambahan, tabel `sensor_readings` dilengkapi indeks unik `(turbine_id, recorded_at, message_hash)` sehingga pesan identik otomatis diabaikan.

## 2. Import Flow Node-RED
1. Buka antarmuka Node-RED pada VPS CITA ITB.
2. Pilih menu **Import** -> unggah file `nodered/kiansantang-nodered-flow.json`.
3. Buka node **POST to KIANSANTANG Webhook** dan pastikan URL mengarah ke backend (misal `http://127.0.0.1:4000/api/telemetry/webhook` atau `https://domain-anda/api/telemetry/webhook`).
4. Atur environment variable `WEBHOOK_SHARED_SECRET` di Node-RED agar sama dengan `.env` backend.
5. Klik **Deploy**.
