import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveQuickLoginAccounts } from '../src/lib/quickLogin.ts';

test('resolveQuickLoginAccounts returns empty list outside development mode', () => {
  const accounts = resolveQuickLoginAccounts(false, {
    pasienEmail: 'pasien@example.com',
    pasienPassword: 'secret',
    nakesEmail: 'nakes@example.com',
    nakesPassword: 'secret',
    adminEmail: 'admin@example.com',
    adminPassword: 'secret',
  });

  assert.deepEqual(accounts, []);
});

test('resolveQuickLoginAccounts returns Pasien, Nakes, and Admin accounts in development mode', () => {
  const accounts = resolveQuickLoginAccounts(true, {
    pasienEmail: '  pasien@example.com  ',
    pasienPassword: ' pasien123 ',
    nakesEmail: 'nakes@example.com',
    nakesPassword: '',
    adminEmail: 'admin@example.com',
    adminPassword: 'admin123',
  });

  assert.equal(accounts.length, 3);
  assert.deepEqual(
    accounts.map((a) => ({
      role: a.role,
      label: a.label,
      email: a.email,
      isConfigured: a.isConfigured,
    })),
    [
      {
        role: 'orang_tua',
        label: 'Pasien',
        email: 'pasien@example.com',
        isConfigured: true,
      },
      {
        role: 'nakes',
        label: 'Nakes',
        email: 'nakes@example.com',
        isConfigured: false,
      },
      {
        role: 'admin',
        label: 'Admin',
        email: 'admin@example.com',
        isConfigured: true,
      },
    ],
  );
});
