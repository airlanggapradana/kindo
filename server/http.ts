import type { RequestHandler } from 'express';
import { getAdminAuth, getAdminDb } from './admin/auth.ts';

export function createRequireUser(
  verifyToken: (token: string) => Promise<{ uid: string; auth_time: number; firebase: { sign_in_provider: string } }> =
    token => getAdminAuth().verifyIdToken(token, true),
  canUseApp = async (uid: string, authenticatedAt: number) => {
    const profile = await getAdminDb().collection('users').doc(uid).get();
    const cutoff = profile.get('sessionsRevokedAt') ?? 0;
    return profile.exists && (profile.get('status') ?? 'active') === 'active'
      && (cutoff === 0 || authenticatedAt > cutoff);
  },
): RequestHandler {
  return async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    if (!token) {
      res.status(401).json({ error: 'Silakan masuk kembali untuk menggunakan fitur ini.' });
      return;
    }

    let uid: string;
    let authenticatedAt: number;
    try {
      const decoded = await verifyToken(token);
      const provider = decoded.firebase.sign_in_provider;
      if (provider !== 'password' && provider !== 'google.com') {
        res.status(401).json({ error: 'Silakan masuk dengan email dan kata sandi atau Google.' });
        return;
      }
      uid = decoded.uid;
      authenticatedAt = decoded.auth_time;
    } catch {
      res.status(401).json({ error: 'Sesi tidak valid atau kedaluwarsa. Silakan masuk kembali.' });
      return;
    }

    try {
      if (!await canUseApp(uid, authenticatedAt)) {
        res.status(403).json({ error: 'Akun Anda belum dapat menggunakan fitur ini.' });
        return;
      }
    } catch {
      res.status(503).json({ error: 'Status akun belum dapat diverifikasi.' });
      return;
    }

    res.locals.uid = uid;
    next();
  };
}

export const requireUser = createRequireUser();

// In-memory quotas are bounded and deliberately reset on restart; run one API instance
// or replace this store with a shared quota store before horizontal scaling.
export function rateLimit(perMinute = 10, perDay = 100): RequestHandler {
  const entries = new Map<string, { minute: number; day: number; minuteCount: number; dayCount: number }>();
  return (req, res, next) => {
    const now = Date.now(); const minute = Math.floor(now / 60000); const day = Math.floor(now / 86400000);
    if (entries.size > 10000) for (const [key, entry] of entries) if (entry.day !== day) entries.delete(key);
    const keys = [`uid:${res.locals.uid || req.ip}`, `ip:${req.ip}`];
    for (const key of keys) {
      const entry = entries.get(key) ?? { minute, day, minuteCount: 0, dayCount: 0 };
      if (entry.minute !== minute) { entry.minute = minute; entry.minuteCount = 0; }
      if (entry.day !== day) { entry.day = day; entry.dayCount = 0; }
      const multiplier = key.startsWith('ip:') ? 5 : 1;
      if (entry.minuteCount >= perMinute * multiplier || entry.dayCount >= perDay * multiplier || entries.size >= 20000 && !entries.has(key)) {
        res.set('Retry-After', '60').status(429).json({ error: 'Batas penggunaan tercapai. Silakan coba lagi nanti.' }); return;
      }
      entries.set(key, entry);
    }
    for (const key of new Set(keys)) { const entry = entries.get(key)!; entry.minuteCount++; entry.dayCount++; }
    next();
  };
}
