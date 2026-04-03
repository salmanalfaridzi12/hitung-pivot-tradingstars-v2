require('dotenv').config();
const express    = require('express');
const session    = require('express-session');
const crypto     = require('crypto');
const fetch      = require('node-fetch');
const helmet     = require('helmet');
const cors       = require('cors');
const path       = require('path');

const app = express();

// ================================================
//  SECURITY MIDDLEWARE
// ================================================
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'", "telegram.org", "*.telegram.org"],
      styleSrc:   ["'self'", "'unsafe-inline'", "fonts.googleapis.com"],
      fontSrc:    ["'self'", "fonts.gstatic.com"],
      imgSrc:     ["'self'", "data:", "*.telegram.org", "t.me"],
      connectSrc: ["'self'"],
      frameSrc:   ["oauth.telegram.org"],
    }
  }
}));

app.use(cors({ origin: process.env.APP_URL, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ================================================
//  SESSION SETUP
//  Pakai memory store untuk development,
//  ganti ke connect-pg-simple / Redis untuk production
// ================================================
const sessionConfig = {
  secret:            process.env.SESSION_SECRET || 'fallback-secret-change-me',
  resave:            false,
  saveUninitialized: false,
  name:              'vip.sid',
  cookie: {
    secure:   process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge:   7 * 24 * 60 * 60 * 1000, // 7 hari
    sameSite: 'lax'
  }
};

// Untuk Railway / Render yang pakai reverse proxy
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(session(sessionConfig));

// ================================================
//  HELPER: Verifikasi hash dari Telegram
//  Telegram mengirim hash untuk memastikan data asli
// ================================================
function verifyTelegramAuth(data) {
  const { hash, ...userData } = data;
  if (!hash) return false;

  // Cek data tidak lebih dari 1 jam (anti replay attack)
  const authDate = parseInt(userData.auth_date);
  const now      = Math.floor(Date.now() / 1000);
  if (now - authDate > 3600) return false;

  // Buat check string dari data yang diurutkan
  const checkString = Object.keys(userData)
    .sort()
    .map(k => `${k}=${userData[k]}`)
    .join('\n');

  // Buat secret key dari bot token
  const secretKey = crypto
    .createHash('sha256')
    .update(process.env.TELEGRAM_BOT_TOKEN)
    .digest();

  // Hitung HMAC-SHA256
  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(checkString)
    .digest('hex');

  return calculatedHash === hash;
}

// ================================================
//  HELPER: Cek apakah user adalah member grup VIP
// ================================================
async function checkGroupMembership(userId) {
  const groupId = process.env.TELEGRAM_GROUP_ID;
  const token   = process.env.TELEGRAM_BOT_TOKEN;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getChatMember?chat_id=${groupId}&user_id=${userId}`
    );
    const data = await res.json();

    if (!data.ok) {
      console.error('Telegram API error:', data.description);
      return false;
    }

    // Status yang diizinkan: member aktif, admin, atau owner
    const allowedStatuses = ['member', 'administrator', 'creator'];
    return allowedStatuses.includes(data.result.status);

  } catch (err) {
    console.error('Error checking membership:', err);
    return false;
  }
}

// ================================================
//  MIDDLEWARE: Proteksi route yang butuh login
// ================================================
function requireVIP(req, res, next) {
  if (req.session && req.session.user && req.session.isVIP) {
    return next();
  }
  res.redirect('/?error=unauthorized');
}

// ================================================
//  ROUTES
// ================================================

// — Halaman Login (root)
app.get('/', (req, res) => {
  // Jika sudah login, langsung ke dashboard
  if (req.session.user && req.session.isVIP) {
    return res.redirect('/dashboard');
  }

  const error = req.query.error;
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// — Endpoint: Verifikasi Telegram Auth
app.post('/auth/telegram', async (req, res) => {
  try {
    const telegramData = req.body;

    // 1. Verifikasi hash keaslian data dari Telegram
    if (!verifyTelegramAuth(telegramData)) {
      return res.status(401).json({
        success:  false,
        message:  'Data autentikasi tidak valid atau sudah kadaluarsa.'
      });
    }

    // 2. Cek apakah user ada di grup VIP
    const isMember = await checkGroupMembership(telegramData.id);

    if (!isMember) {
      return res.status(403).json({
        success:  false,
        message:  'Kamu bukan member aktif grup VIP.',
        join_url: `https://t.me/${process.env.VIP_GROUP_INVITE || 'your_group'}`
      });
    }

    // 3. Simpan session
    req.session.regenerate((err) => {
      if (err) throw err;

      req.session.user = {
        id:         telegramData.id,
        first_name: telegramData.first_name,
        last_name:  telegramData.last_name || '',
        username:   telegramData.username || null,
        photo_url:  telegramData.photo_url || null,
        loginAt:    new Date().toISOString()
      };
      req.session.isVIP = true;

      req.session.save((err) => {
        if (err) throw err;
        res.json({ success: true, redirect: '/dashboard' });
      });
    });

  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ success: false, message: 'Server error. Coba lagi.' });
  }
});

// — Endpoint: Cek status session (untuk SPA / polling)
app.get('/auth/status', (req, res) => {
  if (req.session.user && req.session.isVIP) {
    return res.json({
      loggedIn: true,
      user:     req.session.user
    });
  }
  res.json({ loggedIn: false });
});

// — Endpoint: Logout
app.post('/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) console.error('Logout error:', err);
    res.clearCookie('vip.sid');
    res.json({ success: true, redirect: '/' });
  });
});

// — Dashboard (protected)
app.get('/dashboard', requireVIP, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// — API: Ambil data user saat ini (untuk dashboard)
app.get('/api/me', requireVIP, (req, res) => {
  res.json({ success: true, user: req.session.user });
});

// ================================================
//  ERROR HANDLER
// ================================================
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ================================================
//  START SERVER
// ================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🔐 VIP Member Area running on port ${PORT}`);
  console.log(`🌐 URL: ${process.env.APP_URL || `http://localhost:${PORT}`}`);
  console.log(`🤖 Bot: @${process.env.TELEGRAM_BOT_USERNAME}`);
  console.log(`👥 Group ID: ${process.env.TELEGRAM_GROUP_ID}\n`);
});
