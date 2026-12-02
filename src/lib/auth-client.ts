import { createAuthClient } from 'better-auth/react';
import {
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth as firebaseAuth } from './firebase';
import type { UserRole } from '../types';

export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : undefined,
});

export interface BetterAuthSignUpInput {
  email: string;
  password: string;
  name: string;
  role: Extract<UserRole, 'orang_tua' | 'nakes'>;
  sip?: string;
  province: string;
  regency: string;
  district: string;
  village: string;
  provinceCode: string;
  regencyCode: string;
  districtCode: string;
  villageCode: string;
}

export class AppAuthError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'AppAuthError';
    this.code = code;
    this.status = status;
  }
}

export async function syncBetterAuthToFirebase(): Promise<{ uid: string }> {
  const res = await fetch('/api/auth-bridge/session', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload?.firebaseCustomToken || !payload?.uid) {
    throw new AppAuthError(
      payload?.error || 'Gagal menyinkronkan sesi autentikasi dengan layanan aplikasi.',
      payload?.code || 'AUTH_BRIDGE_FAILED',
      res.status,
    );
  }

  if (firebaseAuth.currentUser?.uid !== payload.uid) {
    await signInWithCustomToken(firebaseAuth, payload.firebaseCustomToken);
  }

  return { uid: payload.uid };
}

export async function signUpWithBetterAuth(input: BetterAuthSignUpInput): Promise<{ uid: string }> {
  const signUpPayload: Record<string, unknown> = {
    email: input.email.trim(),
    password: input.password,
    name: input.name.trim(),
    role: input.role,
    province: input.province,
    regency: input.regency,
    district: input.district,
    village: input.village,
    provinceCode: input.provinceCode,
    regencyCode: input.regencyCode,
    districtCode: input.districtCode,
    villageCode: input.villageCode,
  };

  if (input.role === 'nakes' && input.sip) {
    signUpPayload.sip = input.sip.trim();
  }

  const { error } = await authClient.signUp.email(signUpPayload as any);
  if (error) {
    throw new AppAuthError(
      error.message || 'Gagal mendaftarkan akun baru.',
      error.code,
      error.status,
    );
  }

  try {
    return await syncBetterAuthToFirebase();
  } catch (syncError) {
    await authClient.signOut().catch(() => {});
    throw syncError;
  }
}

function isInvalidCredentialsError(code?: string, status?: number): boolean {
  return (
    status === 401 ||
    code === 'INVALID_EMAIL_OR_PASSWORD' ||
    code === 'USER_NOT_FOUND' ||
    code === 'INVALID_PASSWORD'
  );
}

export async function signInWithBetterAuth(email: string, password: string): Promise<{ uid: string }> {
  const trimmedEmail = email.trim();
  const { error } = await authClient.signIn.email({
    email: trimmedEmail,
    password,
  });

  if (!error) {
    return await syncBetterAuthToFirebase();
  }

  // Transparent one-time migration for pre-existing Firebase Auth accounts
  if (isInvalidCredentialsError(error.code, error.status)) {
    try {
      const legacyCredential = await signInWithEmailAndPassword(firebaseAuth, trimmedEmail, password);
      const idToken = await legacyCredential.user.getIdToken();
      const migrateRes = await fetch('/api/auth-bridge/migrate-firebase', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ password }),
      });

      if (migrateRes.ok) {
        return { uid: legacyCredential.user.uid };
      }

      const migratePayload = await migrateRes.json().catch(() => ({}));
      await firebaseSignOut(firebaseAuth).catch(() => {});

      if (migrateRes.status === 409) {
        throw new AppAuthError(
          'Email atau kata sandi tidak sesuai. Silakan periksa kembali.',
          'INVALID_EMAIL_OR_PASSWORD',
          401,
        );
      }

      throw new AppAuthError(
        migratePayload?.error || 'Gagal menyinkronkan akun ke Better Auth.',
        migratePayload?.code || 'MIGRATION_FAILED',
        migrateRes.status,
      );
    } catch (legacyErr: any) {
      if (legacyErr instanceof AppAuthError) throw legacyErr;
      if (legacyErr?.code === 'auth/user-disabled') {
        throw legacyErr;
      }
      throw new AppAuthError(
        error.message || 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.',
        error.code || 'INVALID_EMAIL_OR_PASSWORD',
        error.status || 401,
      );
    }
  }

  throw new AppAuthError(
    error.message || 'Gagal masuk ke akun.',
    error.code,
    error.status,
  );
}

export async function signOutBetterAuth(): Promise<void> {
  await authClient.signOut().catch(() => {});
  await firebaseSignOut(firebaseAuth).catch(() => {});
}
