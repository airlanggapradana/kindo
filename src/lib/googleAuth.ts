import {
  getRedirectResult,
  GoogleAuthProvider,
  linkWithPopup,
  linkWithRedirect,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
  type User,
  type UserCredential,
} from 'firebase/auth';

export type GoogleAuthLanguage = 'id' | 'en';
export type GoogleAuthMode = 'signin' | 'link';

export type GoogleSignInOutcome =
  | { status: 'signed_in'; result: UserCredential }
  | { status: 'redirected' }
  | { status: 'cancelled' };

export type GoogleLinkOutcome =
  | { status: 'linked'; result: UserCredential }
  | { status: 'already_linked' }
  | { status: 'redirected' }
  | { status: 'cancelled' };

export interface GoogleAuthDeps {
  createProvider?: () => GoogleAuthProvider;
  signInPopup?: typeof signInWithPopup;
  signInRedirect?: typeof signInWithRedirect;
  linkPopup?: typeof linkWithPopup;
  linkRedirect?: typeof linkWithRedirect;
  resolveRedirectResult?: typeof getRedirectResult;
}

const POPUP_CANCELLED_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
]);

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

export function getFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  return '';
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export function isGoogleLinked(user: Pick<User, 'providerData'> | null | undefined): boolean {
  return Boolean(user?.providerData?.some(({ providerId }) => providerId === GoogleAuthProvider.PROVIDER_ID));
}

export function isPopupCancelledError(error: unknown): boolean {
  return POPUP_CANCELLED_CODES.has(getFirebaseErrorCode(error));
}

export function isPopupFallbackError(error: unknown): boolean {
  return POPUP_FALLBACK_CODES.has(getFirebaseErrorCode(error));
}

export async function signInWithGoogle(
  auth: Auth,
  deps: Pick<GoogleAuthDeps, 'createProvider' | 'signInPopup' | 'signInRedirect'> = {},
): Promise<GoogleSignInOutcome> {
  const provider = (deps.createProvider ?? createGoogleAuthProvider)();
  const popup = deps.signInPopup ?? signInWithPopup;
  const redirect = deps.signInRedirect ?? signInWithRedirect;

  try {
    const result = await popup(auth, provider);
    return { status: 'signed_in', result };
  } catch (error) {
    if (isPopupCancelledError(error)) {
      return { status: 'cancelled' };
    }
    if (isPopupFallbackError(error)) {
      await redirect(auth, provider);
      return { status: 'redirected' };
    }
    throw error;
  }
}

export async function linkGoogleAccount(
  user: User,
  deps: Pick<GoogleAuthDeps, 'createProvider' | 'linkPopup' | 'linkRedirect'> = {},
): Promise<GoogleLinkOutcome> {
  const provider = (deps.createProvider ?? createGoogleAuthProvider)();
  const popup = deps.linkPopup ?? linkWithPopup;
  const redirect = deps.linkRedirect ?? linkWithRedirect;

  try {
    const result = await popup(user, provider);
    return { status: 'linked', result };
  } catch (error) {
    if (isPopupCancelledError(error)) {
      return { status: 'cancelled' };
    }
    if (getFirebaseErrorCode(error) === 'auth/provider-already-linked') {
      return { status: 'already_linked' };
    }
    if (isPopupFallbackError(error)) {
      await redirect(user, provider);
      return { status: 'redirected' };
    }
    throw error;
  }
}

export async function consumeGoogleRedirectResult(
  auth: Auth,
  deps: Pick<GoogleAuthDeps, 'resolveRedirectResult'> = {},
): Promise<UserCredential | null> {
  const resolve = deps.resolveRedirectResult ?? getRedirectResult;
  return resolve(auth);
}

export function getGoogleAuthErrorMessage(
  error: unknown,
  mode: GoogleAuthMode = 'signin',
  language: GoogleAuthLanguage = 'id',
): string {
  const code = getFirebaseErrorCode(error);
  const en = language === 'en';

  if (code === 'auth/operation-not-allowed') {
    return en
      ? 'Google sign-in is not enabled on this Firebase project. Enable the Google provider in Firebase Console.'
      : 'Login Google belum diaktifkan pada proyek Firebase. Aktifkan penyedia Google di Firebase Console.';
  }
  if (code === 'auth/unauthorized-domain') {
    return en
      ? 'This domain is not authorized for Google sign-in. Add it to Authorized domains in Firebase Console.'
      : 'Domain ini belum diizinkan untuk login Google. Tambahkan domain ke Authorized domains di Firebase Console.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return en
      ? 'This email is already registered with another method. Sign in with email and password, then choose Link Google account.'
      : 'Email ini sudah terdaftar dengan metode lain. Masuk dengan email dan kata sandi, lalu pilih Hubungkan Google dari menu akun.';
  }
  if (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use') {
    return en
      ? 'This Google account is already linked to another account.'
      : 'Akun Google ini sudah terhubung ke akun lain.';
  }
  if (code === 'auth/requires-recent-login') {
    return en
      ? 'For security, sign out and sign in again before linking your Google account.'
      : 'Demi keamanan, silakan keluar lalu masuk kembali sebelum menghubungkan akun Google.';
  }
  if (code === 'auth/popup-blocked') {
    return en
      ? 'Allow pop-ups in your browser to open Google sign-in.'
      : 'Izinkan jendela pop-up di browser Anda untuk membuka login Google.';
  }
  if (code === 'auth/user-disabled') {
    return en
      ? 'Your account has been disabled by an administrator. Contact support for more information.'
      : 'Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi pengelola untuk informasi lebih lanjut.';
  }
  if (code === 'auth/network-request-failed') {
    return en
      ? 'Network error. Please check your internet connection and try again.'
      : 'Koneksi jaringan bermasalah. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (code === 'auth/too-many-requests') {
    return en
      ? 'Too many failed attempts. Please wait a moment before trying again.'
      : 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba kembali.';
  }

  if (mode === 'link') {
    return en
      ? 'Could not link Google. Sign in again and retry.'
      : 'Google belum bisa dihubungkan. Masuk ulang dan coba lagi.';
  }
  return en
    ? 'Could not sign in with Google. Please try again.'
    : 'Gagal masuk dengan Google. Silakan coba lagi.';
}
