# Panduan Konfigurasi MQTT — KIANSANTANG by CITA ITB

## 1. Parameter Default Existing CITA ITB
- **Broker Host:** `citaitb.com`
- **Port Non-TLS:** `1883` (`mqtt://`)
- **Port TLS Produksi:** `8883` (`mqtts://`)
- **Topic Default:** `TurbinAngin/#` (atau per unit: `TurbinAngin/WTB01SHG`)
- **Contoh ID Turbin:** `WTB01SHG`, `WTB02SHG`, `WTB03SHG`

## 2. Mengubah Konfigurasi melalui Dashboard Administrator
1. Masuk sebagai **Super Administrator**.
2. Buka menu **MQTT Configuration** di sidebar.
3. Masukkan Host, Port, Protocol (`mqtt` atau `mqtts`), Topic, Username, dan Password (jika broker memerlukan autentikasi).
4. Sesuaikan **JSON Payload Mapping** agar cocok dengan struktur JSON dari ESP32 existing (mendukung nested key seperti `sensor.voltage`).
5. Klik **Simpan & Reconnect MQTT**.

> **Catatan Keamanan:** Browser frontend tidak pernah terhubung langsung ke broker MQTT dan tidak pernah menerima password MQTT. Backend bertindak sebagai subscriber aman lalu meneruskan data realtime via WebSocket terautentikasi.

## 3. Contoh Payload JSON Standar
```json
{
  "turbine_id": "WTB01SHG",
  "timestamp": "2026-12-21T03:00:00Z",
  "voltage": 74.5,
  "current": 2.13,
  "power": 158.7,
  "wind_speed": 3.8,
  "rpm": 112,
  "temperature": 29.5,
  "humidity": 78,
  "pressure": 1011.2,
  "status": "online"
}
```
