# Panduan Deployment VPS Ubuntu Server — KIANSANTANG by CITA ITB

## 1. Persiapan Server Ubuntu (22.04 / 24.04 LTS)
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg ufw certbot
```

Instal Docker & Docker Compose Plugin:
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker
```

## 2. Konfigurasi Firewall (UFW)
```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## 3. Deploy Aplikasi
```bash
unzip kiansantang-monitoring.zip
cd kiansantang-monitoring
cp .env.example .env
nano .env
```

Pastikan variabel berikut sudah diatur untuk produksi:
- `NODE_ENV=production`
- `COOKIE_SECURE=true`
- `TRUST_PROXY=true`
- `FRONTEND_URL=https://kiansantang.citaitb.com`
- `SESSION_SECRET` (acak 64+ karakter: `openssl rand -hex 48`)
- `DB_PASSWORD` dan `INITIAL_ADMIN_PASSWORD` yang kuat.

Jalankan stack:
```bash
docker compose up -d --build
docker compose logs -f backend
```

## 4. Aktivasi HTTPS (Let's Encrypt)
1. Hentikan sementara container nginx atau gunakan webroot Certbot:
   ```bash
   sudo certbot certonly --standalone -d kiansantang.citaitb.com
   mkdir -p nginx/ssl
   sudo cp /etc/letsencrypt/live/kiansantang.citaitb.com/fullchain.pem nginx/ssl/
   sudo cp /etc/letsencrypt/live/kiansantang.citaitb.com/privkey.pem nginx/ssl/
   ```
2. Tambahkan blok `listen 443 ssl http2;` pada `nginx/nginx.conf` dan restart `docker compose restart nginx`.

## 5. Backup Otomatis Database PostgreSQL (Cron)
Tambahkan jadwal harian di `crontab -e`:
```cron
0 2 * * * docker exec kiansantang-postgres pg_dump -U kiansantang_user kiansantang_db | gzip > /backups/kiansantang_$(date +\%Y\%m\%d).sql.gz
```
