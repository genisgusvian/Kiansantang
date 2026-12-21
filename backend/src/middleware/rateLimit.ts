import rateLimit from 'express-rate-limit';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Terlalu banyak percobaan login. Silakan coba kembali dalam 15 menit.',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 menit
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Batas permintaan API tercapai. Silakan kurangi frekuensi permintaan.',
  },
});
