# Panduan Menambahkan Turbin, Logo Resmi CITA ITB, dan Akun Pengguna

## 1. Mengunggah Logo Resmi CITA ITB
1. Login sebagai **Super Administrator**.
2. Buka menu **System Settings**.
3. Pada panel **Logo Resmi CITA ITB**, klik **Upload Logo Resmi** dan pilih file PNG/SVG resmi dari CITA ITB.
4. Logo akan otomatis tampil pada halaman Login, Sidebar, Header, Footer, dan Laporan PDF A4.

## 2. Menambahkan Turbin Angin Baru (Hingga 10 Unit)
1. Buka menu **Wind Turbines** -> klik **Tambah Turbin**.
2. Isi **ID Unik Turbin** (harus sama persis dengan `turbine_id` pada payload MQTT/ESP32, contoh: `WTB06SHG`).
3. Isi Nama Turbin, Nama Lokasi, dan klik tombol ikon **Pin Peta** di samping kolom Longitude untuk memilih koordinat langsung dari peta interaktif.
4. Atur **Kapasitas Nominal (W)**, **Diameter Rotor (m)**, **MQTT Topic**, serta ambang batas peringatan (**Tegangan, Arus, Kecepatan Angin, Offline Timeout**).
5. Klik **Simpan ke Database**. Setelah tersimpan, Anda dapat mengunggah foto instalasi turbin langsung pada kartu turbin.

## 3. Membuat Akun Pengguna Lokal
1. Buka menu **User Management** (khusus Super Administrator).
2. Isi Username, Nama Lengkap, Email (opsional), Password (minimal 8 karakter), dan pilih Role:
   - **Super Administrator:** Kendali penuh sistem.
   - **Researcher / Operator:** Monitoring, analisis teknik, data historis, Database Explorer (read-only), export CSV/Excel, dan laporan PDF.
3. Klik **Tambah Akun**. Password otomatis dienkripsi menggunakan bcrypt cost 12.
4. Untuk akses publik tanpa login, pengunjung cukup menekan tombol **Continue as Guest** di halaman login.
