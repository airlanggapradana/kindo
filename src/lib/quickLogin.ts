import type { UserRole } from '../types';

export interface QuickLoginEnvCredentials {
  pasienEmail?: string;
  pasienPassword?: string;
  nakesEmail?: string;
  nakesPassword?: string;
  adminEmail?: string;
  adminPassword?: string;
}

export interface QuickLoginAccount {
  role: UserRole;
  label: string;
  subtitle: string;
  email: string;
  password: string;
  isConfigured: boolean;
  emailEnvKey: string;
  passwordEnvKey: string;
}

function normalizeEnvValue(value?: string): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveQuickLoginAccounts(
  isDev: boolean,
  creds: QuickLoginEnvCredentials,
): QuickLoginAccount[] {
  if (!isDev) {
    return [];
  }

  const definitions: Array<{
    role: UserRole;
    label: string;
    subtitle: string;
    email?: string;
    password?: string;
    emailEnvKey: string;
    passwordEnvKey: string;
  }> = [
    {
      role: 'orang_tua',
      label: 'Pasien',
      subtitle: 'Orang Tua',
      email: creds.pasienEmail,
      password: creds.pasienPassword,
      emailEnvKey: 'VITE_QUICK_LOGIN_PASIEN_EMAIL',
      passwordEnvKey: 'VITE_QUICK_LOGIN_PASIEN_PASSWORD',
    },
    {
      role: 'nakes',
      label: 'Nakes',
      subtitle: 'Tenaga Medis',
      email: creds.nakesEmail,
      password: creds.nakesPassword,
      emailEnvKey: 'VITE_QUICK_LOGIN_NAKES_EMAIL',
      passwordEnvKey: 'VITE_QUICK_LOGIN_NAKES_PASSWORD',
    },
    {
      role: 'admin',
      label: 'Admin',
      subtitle: 'Administrator',
      email: creds.adminEmail,
      password: creds.adminPassword,
      emailEnvKey: 'VITE_QUICK_LOGIN_ADMIN_EMAIL',
      passwordEnvKey: 'VITE_QUICK_LOGIN_ADMIN_PASSWORD',
    },
  ];

  return definitions.map((item) => {
    const email = normalizeEnvValue(item.email);
    const password = normalizeEnvValue(item.password);
    return {
      role: item.role,
      label: item.label,
      subtitle: item.subtitle,
      email,
      password,
      isConfigured: Boolean(email && password),
      emailEnvKey: item.emailEnvKey,
      passwordEnvKey: item.passwordEnvKey,
    };
  });
}
