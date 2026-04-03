# 🔐 VIP Member Area — Telegram Login

Website eksklusif dengan login Telegram, hanya member aktif grup VIP yang bisa masuk.

---

## ⚡ Cara Setup (Step by Step)

### 1. Buat Bot Telegram

1. Buka Telegram → cari **@BotFather**
2. Ketik `/newbot` → ikuti instruksi → catat **Bot Token**
3. Kirim perintah `/setdomain` → pilih bot kamu → masukkan domain website
4. Catat juga **username bot** (tanpa @)

### 2. Dapatkan Chat ID Grup VIP

1. Tambahkan bot **@getidsbot** ke grup VIP kamu
2. Ketik `/id` di grup → catat Chat ID (format: `-100XXXXXXXXXX`)
3. Hapus @getidsbot dari grup setelah selesai
4. **Penting:** Tambahkan bot kamu ke grup VIP sebagai **Administrator** (minimal bisa lihat member)

### 3. Konfigurasi File

**Salin dan isi file environment:**
```bash
cp .env.example .env
```

Isi nilai di `.env`:
```
TELEGRAM_BOT_TOKEN=TOKEN_DARI_BOTFATHER
TELEGRAM_BOT_USERNAME=username_bot_kamu
TELEGRAM_GROUP_ID=-100XXXXXXXXXX
SESSION_SECRET=random_string_panjang_minimal_32_karakter
APP_URL=https://domainmu.com
```

**Update file HTML:**

Di `public/index.html`, ganti:
- `YOUR_BOT_USERNAME` → username bot kamu
- `https://yourdomain.com/auth/telegram/callback-redirect` → domain kamu
- `YOUR_GROUP_LINK` → link undangan grup

Di `public/dashboard.html`, ganti:
- `YOUR_GROUP_LINK` → link undangan grup

### 4. Install & Jalankan Lokal

```bash
npm install
npm run dev   # development (pakai nodemon)
npm start     # production
```

Buka: `http://localhost:3000`

---

## 🚀 Deploy ke Railway (Rekomendasi)

1. Push project ke GitHub:
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/username/repo.git
git push -u origin main
```

2. Buka [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub**
3. Pilih repo kamu
4. Masuk ke tab **Variables** → tambahkan semua env dari `.env`
5. Railway otomatis detect `railway.json` dan deploy

---

## 🌐 Deploy ke Render

1. Push ke GitHub (sama seperti di atas)
2. Buka [render.com](https://render.com) → **New Web Service**
3. Connect GitHub repo
4. Render otomatis baca `render.yaml`
5. Masuk ke **Environment** → isi variabel yang belum ada (TELEGRAM_BOT_TOKEN, dll)

---

## 🗂️ Struktur Project

```
vip-project/
├── server.js          # Backend Express + auth logic
├── public/
│   ├── index.html     # Halaman login
│   └── dashboard.html # Dashboard member VIP
├── .env.example       # Template environment variables
├── package.json
├── railway.json       # Config deploy Railway
└── render.yaml        # Config deploy Render
```

---

## 🔄 Alur Kerja Sistem

```
User klik "Login with Telegram"
        ↓
Telegram Widget muncul → User otorisasi
        ↓
Data user dikirim ke /auth/telegram (POST)
        ↓
Server verifikasi hash Telegram (anti-tamper)
        ↓
Server cek getChatMember API
        ↓
Member aktif?  → Simpan session → Redirect /dashboard
Bukan member?  → Tolak akses → Tampilkan pesan error
```

---

## 🔧 Kustomisasi

### Tambah konten di Dashboard
Edit `public/dashboard.html` — bagian `.content-list` untuk tambah item konten VIP.

### Ubah durasi session
Di `server.js`, cari `maxAge` → ubah nilai (dalam milidetik):
```js
maxAge: 7 * 24 * 60 * 60 * 1000  // 7 hari
```

### Multiple grup VIP
Di `server.js` fungsi `checkGroupMembership`, bisa dicek multiple group ID:
```js
const groupIds = ['-100GROUP1', '-100GROUP2'];
for (const gid of groupIds) {
  const isMember = await checkGroup(userId, gid);
  if (isMember) return true;
}
```

---

## 🆘 Troubleshooting

| Masalah | Solusi |
|---|---|
| Widget tidak muncul | Pastikan domain sudah di-set via `/setdomain` di BotFather |
| Selalu "Akses Ditolak" | Pastikan bot sudah jadi admin di grup, cek TELEGRAM_GROUP_ID |
| Hash invalid | Pastikan TELEGRAM_BOT_TOKEN benar dan data tidak lebih 1 jam |
| Session tidak tersimpan | Pastikan SESSION_SECRET sudah diset, cek cookie settings |

---

## 📄 Lisensi

MIT — bebas digunakan dan dimodifikasi.
