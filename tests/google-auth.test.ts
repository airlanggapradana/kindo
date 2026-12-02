import test from 'node:test';
import assert from 'node:assert/strict';
import { GoogleAuthProvider, type Auth, type User, type UserCredential } from 'firebase/auth';
import {
  consumeGoogleRedirectResult,
  createGoogleAuthProvider,
  getGoogleAuthErrorMessage,
  isGoogleLinked,
  linkGoogleAccount,
  signInWithGoogle,
} from '../src/lib/googleAuth.ts';

test('createGoogleAuthProvider configures account selector prompt and email/profile scopes', () => {
  const provider = createGoogleAuthProvider();
  assert.equal(provider.providerId, GoogleAuthProvider.PROVIDER_ID);
  assert.deepEqual((provider as unknown as { customParameters?: Record<string, string> }).customParameters, {
    prompt: 'select_account',
  });
});

test('isGoogleLinked detects google.com provider cleanly', () => {
  assert.equal(isGoogleLinked(null), false);
  assert.equal(isGoogleLinked({ providerData: [{ providerId: 'password' } as User['providerData'][number]] }), false);
  assert.equal(
    isGoogleLinked({
      providerData: [
        { providerId: 'password' } as User['providerData'][number],
        { providerId: 'google.com' } as User['providerData'][number],
      ],
    }),
    true,
  );
});

test('signInWithGoogle completes popup, suppresses cancellation, and falls back to redirect when popup is blocked', async () => {
  const fakeAuth = {} as Auth;
  const fakeCred = { user: { uid: 'google-user' } } as UserCredential;

  const signedIn = await signInWithGoogle(fakeAuth, {
    signInPopup: async () => fakeCred,
  });
  assert.deepEqual(signedIn, { status: 'signed_in', result: fakeCred });

  const cancelled = await signInWithGoogle(fakeAuth, {
    signInPopup: async () => {
      throw { code: 'auth/popup-closed-by-user' };
    },
  });
  assert.deepEqual(cancelled, { status: 'cancelled' });

  let redirected = false;
  const fallback = await signInWithGoogle(fakeAuth, {
    signInPopup: async () => {
      throw { code: 'auth/popup-blocked' };
    },
    signInRedirect: async () => {
      redirected = true;
      return undefined as never;
    },
  });
  assert.equal(redirected, true);
  assert.deepEqual(fallback, { status: 'redirected' });

  await assert.rejects(
    () =>
      signInWithGoogle(fakeAuth, {
        signInPopup: async () => {
          throw { code: 'auth/operation-not-allowed' };
        },
      }),
    (err: { code?: string }) => err.code === 'auth/operation-not-allowed',
  );
});

test('linkGoogleAccount handles popup success, already-linked, cancellation, and redirect fallback', async () => {
  const fakeUser = { uid: 'u1' } as User;
  const fakeCred = { user: fakeUser, operationType: 'link' } as UserCredential;

  const linked = await linkGoogleAccount(fakeUser, {
    linkPopup: async () => fakeCred,
  });
  assert.deepEqual(linked, { status: 'linked', result: fakeCred });

  const alreadyLinked = await linkGoogleAccount(fakeUser, {
    linkPopup: async () => {
      throw { code: 'auth/provider-already-linked' };
    },
  });
  assert.deepEqual(alreadyLinked, { status: 'already_linked' });

  const cancelled = await linkGoogleAccount(fakeUser, {
    linkPopup: async () => {
      throw { code: 'auth/cancelled-popup-request' };
    },
  });
  assert.deepEqual(cancelled, { status: 'cancelled' });

  let linkRedirected = false;
  const fallback = await linkGoogleAccount(fakeUser, {
    linkPopup: async () => {
      throw { code: 'auth/operation-not-supported-in-this-environment' };
    },
    linkRedirect: async () => {
      linkRedirected = true;
      return undefined as never;
    },
  });
  assert.equal(linkRedirected, true);
  assert.deepEqual(fallback, { status: 'redirected' });
});

test('consumeGoogleRedirectResult resolves redirect credential cleanly', async () => {
  const fakeAuth = {} as Auth;
  const fakeCred = { user: { uid: 'u2' }, operationType: 'signIn' } as UserCredential;

  const result = await consumeGoogleRedirectResult(fakeAuth, {
    resolveRedirectResult: async () => fakeCred,
  });
  assert.equal(result, fakeCred);
});

test('getGoogleAuthErrorMessage maps Firebase Google auth errors in Indonesian and English', () => {
  assert.match(getGoogleAuthErrorMessage({ code: 'auth/operation-not-allowed' }, 'signin', 'id'), /Firebase Console/i);
  assert.match(getGoogleAuthErrorMessage({ code: 'auth/unauthorized-domain' }, 'signin', 'id'), /Authorized domains/i);
  assert.match(
    getGoogleAuthErrorMessage({ code: 'auth/account-exists-with-different-credential' }, 'signin', 'id'),
    /Hubungkan Google/i,
  );
  assert.match(
    getGoogleAuthErrorMessage({ code: 'auth/credential-already-in-use' }, 'link', 'en'),
    /already linked to another account/i,
  );
  assert.match(
    getGoogleAuthErrorMessage({ code: 'auth/requires-recent-login' }, 'link', 'id'),
    /keluar lalu masuk kembali/i,
  );
  assert.match(getGoogleAuthErrorMessage({ code: 'auth/network-request-failed' }, 'signin', 'en'), /Network error/i);
});
