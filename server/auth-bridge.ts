import { Router } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { getAdminAuth, getAdminDb, hasAdminSdkCredentials } from './admin/auth.ts';
import {
  getAuthInstance,
  getAuthPool,
  getEffectiveUid,
  isBetterAuthConfigured,
} from './lib/auth.ts';

interface BetterAuthUserRecord {
  id: string;
  email: string;
  name: string;
  role?: string | null;
  firebaseUid?: string | null;
  sip?: string | null;
  province?: string | null;
  regency?: string | null;
  district?: string | null;
  village?: string | null;
  provinceCode?: string | null;
  regencyCode?: string | null;
  districtCode?: string | null;
  villageCode?: string | null;
  isVerified?: boolean | null;
  status?: string | null;
}

function forwardSetCookies(source: Response, target: { appendHeader?: (name: string, value: string | string[]) => void; setHeader: (name: string, value: string | string[]) => void }) {
  const headersAny = source.headers as Headers & { getSetCookie?: () => string[] };
  const cookies = typeof headersAny.getSetCookie === 'function'
    ? headersAny.getSetCookie()
    : source.headers.get('set-cookie')
      ? [source.headers.get('set-cookie')!]
      : [];

  if (cookies.length > 0) {
    target.setHeader('Set-Cookie', cookies);
  }
}

export function authBridgeRouter() {
  const router = Router();

  /**
   * Exchanges an active Better Auth session cookie for a Firebase Custom Token
   * and ensures the user's Firestore `users/{uid}` document is synchronized.
   */
  router.post('/session', async (req, res) => {
    if (!isBetterAuthConfigured()) {
      res.status(503).json({ error: 'Better Auth belum dikonfigurasi pada server.' });
      return;
    }

    try {
      const auth = getAuthInstance();
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!session?.user) {
        res.status(401).json({ error: 'Sesi Better Auth tidak ditemukan atau telah berakhir.' });
        return;
      }

      const baUser = session.user as unknown as BetterAuthUserRecord;
      let effectiveUid = getEffectiveUid(baUser);

      if (!hasAdminSdkCredentials()) {
        res.status(503).json({
          code: 'FIREBASE_ADMIN_UNAVAILABLE',
          error: 'Kredensial Firebase Admin SDK belum dikonfigurasi di server.',
        });
        return;
      }

      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();

      // Ensure Firebase Auth user exists and is linked cleanly to Better Auth user
      try {
        await adminAuth.getUser(effectiveUid);
      } catch (err: any) {
        if (err?.code === 'auth/user-not-found') {
          try {
            const byEmail = await adminAuth.getUserByEmail(baUser.email);
            effectiveUid = byEmail.uid;
            await getAuthPool().query(
              'UPDATE "user" SET "firebaseUid" = $1, "updatedAt" = NOW() WHERE "id" = $2',
              [effectiveUid, baUser.id],
            );
          } catch (emailErr: any) {
            if (emailErr?.code === 'auth/user-not-found') {
              await adminAuth.createUser({
                uid: effectiveUid,
                email: baUser.email,
                displayName: baUser.name || undefined,
              });
            } else {
              throw emailErr;
            }
          }
        } else {
          throw err;
        }
      }

      // Sync Firestore profile document if missing (e.g. newly registered Better Auth user)
      const userDocRef = adminDb.collection('users').doc(effectiveUid);
      const userDocSnap = await userDocRef.get();

      if (!userDocSnap.exists) {
        const safeRole = baUser.role === 'nakes' ? 'nakes' : 'orang_tua';
        const profilePayload: Record<string, unknown> = {
          uid: effectiveUid,
          name: baUser.name || '',
          email: baUser.email,
          role: safeRole,
          province: baUser.province || '',
          regency: baUser.regency || '',
          district: baUser.district || '',
          village: baUser.village || '',
          provinceCode: baUser.provinceCode || '',
          regencyCode: baUser.regencyCode || '',
          districtCode: baUser.districtCode || '',
          villageCode: baUser.villageCode || '',
          status: 'active',
          createdAt: new Date().toISOString(),
        };

        if (safeRole === 'nakes') {
          profilePayload.sip = baUser.sip || '';
          profilePayload.isVerified = false;
          profilePayload.verificationStatus = 'pending';
        }

        await userDocRef.set(profilePayload);
      } else {
        const firestoreData = userDocSnap.data() || {};
        // Keep Better Auth role/status metadata aligned with authoritative Firestore profile
        const fsRole = typeof firestoreData.role === 'string' ? firestoreData.role : baUser.role || 'orang_tua';
        const fsVerified = Boolean(firestoreData.isVerified);
        const fsStatus = typeof firestoreData.status === 'string' ? firestoreData.status : 'active';

        if (
          baUser.firebaseUid !== effectiveUid ||
          baUser.role !== fsRole ||
          Boolean(baUser.isVerified) !== fsVerified ||
          baUser.status !== fsStatus
        ) {
          await getAuthPool()
            .query(
              'UPDATE "user" SET "firebaseUid" = $1, "role" = $2, "isVerified" = $3, "status" = $4, "updatedAt" = NOW() WHERE "id" = $5',
              [effectiveUid, fsRole, fsVerified, fsStatus, baUser.id],
            )
            .catch(() => {});
        }
      }

      const firebaseCustomToken = await adminAuth.createCustomToken(effectiveUid);

      res.json({
        uid: effectiveUid,
        firebaseCustomToken,
        user: {
          id: baUser.id,
          email: baUser.email,
          name: baUser.name,
          role: (userDocSnap.exists ? userDocSnap.data()?.role : baUser.role) || 'orang_tua',
        },
      });
    } catch (error: any) {
      console.error('[AUTH-BRIDGE] Gagal menyinkronkan sesi Better Auth:', error);
      res.status(500).json({ error: 'Gagal menyinkronkan sesi autentikasi.' });
    }
  });

  /**
   * One-time transparent migration for pre-existing Firebase Auth accounts
   * (e.g. legacy accounts & dev quick-login accounts) into Better Auth PostgreSQL.
   * Requires a verified Firebase ID token proving ownership of the legacy account.
   */
  router.post('/migrate-firebase', async (req, res) => {
    if (!isBetterAuthConfigured()) {
      res.status(503).json({ error: 'Better Auth belum dikonfigurasi pada server.' });
      return;
    }
    if (!hasAdminSdkCredentials()) {
      res.status(503).json({ error: 'Kredensial Firebase Admin SDK belum dikonfigurasi di server.' });
      return;
    }

    const token = req.headers.authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!token || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Permintaan migrasi akun tidak valid.' });
      return;
    }

    try {
      const adminAuth = getAdminAuth();
      const adminDb = getAdminDb();
      const decoded = await adminAuth.verifyIdToken(token);
      const email = decoded.email?.trim().toLowerCase();

      if (!email) {
        res.status(400).json({ error: 'Akun Firebase tidak memiliki alamat email.' });
        return;
      }

      const pool = getAuthPool();
      const existing = await pool.query<{ id: string }>(
        'SELECT "id" FROM "user" WHERE LOWER("email") = $1 LIMIT 1',
        [email],
      );
      if (existing.rows.length > 0) {
        res.status(409).json({
          code: 'ALREADY_MIGRATED',
          error: 'Akun sudah terdaftar di Better Auth. Gunakan kata sandi Better Auth Anda.',
        });
        return;
      }

      const userSnap = await adminDb.collection('users').doc(decoded.uid).get();
      const fsData = userSnap.exists ? (userSnap.data() ?? {}) : {};
      const displayName =
        (typeof fsData.name === 'string' && fsData.name.trim()) ||
        decoded.name ||
        email.split('@')[0];

      const auth = getAuthInstance();
      const signUpResponse = await auth.api.signUpEmail({
        body: {
          email,
          password,
          name: displayName,
          role: fsData.role === 'nakes' ? 'nakes' : 'orang_tua',
          sip: typeof fsData.sip === 'string' ? fsData.sip : undefined,
          province: typeof fsData.province === 'string' ? fsData.province : undefined,
          regency: typeof fsData.regency === 'string' ? fsData.regency : undefined,
          district: typeof fsData.district === 'string' ? fsData.district : undefined,
          village: typeof fsData.village === 'string' ? fsData.village : undefined,
          provinceCode: typeof fsData.provinceCode === 'string' ? fsData.provinceCode : undefined,
          regencyCode: typeof fsData.regencyCode === 'string' ? fsData.regencyCode : undefined,
          districtCode: typeof fsData.districtCode === 'string' ? fsData.districtCode : undefined,
          villageCode: typeof fsData.villageCode === 'string' ? fsData.villageCode : undefined,
        },
        headers: fromNodeHeaders(req.headers),
        asResponse: true,
      });

      if (!signUpResponse.ok) {
        const errBody = await signUpResponse.json().catch(() => ({}));
        res.status(signUpResponse.status).json({
          error: (errBody as any)?.message || 'Gagal memigrasikan akun ke Better Auth.',
        });
        return;
      }

      const payload = (await signUpResponse.json().catch(() => ({}))) as { user?: { id?: string } };
      const createdId = payload?.user?.id;
      const authoritativeRole =
        fsData.role === 'admin' || fsData.role === 'nakes' || fsData.role === 'orang_tua'
          ? fsData.role
          : 'orang_tua';
      const authoritativeVerified = Boolean(fsData.isVerified);
      const authoritativeStatus =
        typeof fsData.status === 'string' && fsData.status ? fsData.status : 'active';

      if (createdId) {
        await pool.query(
          'UPDATE "user" SET "firebaseUid" = $1, "role" = $2, "isVerified" = $3, "status" = $4, "updatedAt" = NOW() WHERE "id" = $5',
          [decoded.uid, authoritativeRole, authoritativeVerified, authoritativeStatus, createdId],
        );
      }

      forwardSetCookies(signUpResponse, res);
      res.status(200).json({
        migrated: true,
        uid: decoded.uid,
      });
    } catch (error: any) {
      console.error('[AUTH-BRIDGE] Gagal memigrasikan akun Firebase ke Better Auth:', error);
      res.status(401).json({ error: 'Token Firebase tidak valid untuk migrasi akun.' });
    }
  });

  return router;
}
