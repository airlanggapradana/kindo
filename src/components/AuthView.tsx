import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  createUserWithEmailAndPassword,
  getMultiFactorResolver,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  TotpMultiFactorGenerator,
  type MultiFactorResolver,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { Loader2, Users, Stethoscope, ArrowLeft, AlertCircle, ShieldCheck, Zap, Check, Languages } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { UserRole } from '../types';
import { applySEO, PAGE_SEO } from '../lib/seo';
import { resolveQuickLoginAccounts, type QuickLoginAccount } from '../lib/quickLogin';
import { auth, db } from '../lib/firebase';
import { getGoogleAuthErrorMessage, signInWithGoogle } from '../lib/googleAuth';
import { useLanguage } from '../contexts/LanguageContext';
import { KINDO_LOGO_URL } from './PageTransition';
import { FormField, MOBILE_INPUT_CLASS, PasswordInput } from './ui/FormField';

function GoogleMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
      />
    </svg>
  );
}

const QUICK_LOGIN_ACCOUNTS: QuickLoginAccount[] = import.meta.env.DEV
  ? resolveQuickLoginAccounts(true, {
      pasienEmail: import.meta.env.VITE_QUICK_LOGIN_PASIEN_EMAIL,
      pasienPassword: import.meta.env.VITE_QUICK_LOGIN_PASIEN_PASSWORD,
      nakesEmail: import.meta.env.VITE_QUICK_LOGIN_NAKES_EMAIL,
      nakesPassword: import.meta.env.VITE_QUICK_LOGIN_NAKES_PASSWORD,
      adminEmail: import.meta.env.VITE_QUICK_LOGIN_ADMIN_EMAIL,
      adminPassword: import.meta.env.VITE_QUICK_LOGIN_ADMIN_PASSWORD,
    })
  : [];

const QUICK_LOGIN_ICONS: Record<UserRole, React.ComponentType<{ className?: string }>> = {
  orang_tua: Users,
  nakes: Stethoscope,
  admin: ShieldCheck,
};

function getAuthErrorMessage(err: any, lang: 'id' | 'en'): string {
  const isEn = lang === 'en';
  const code = err?.code;
  if (code === 'auth/email-already-in-use') {
    return isEn
      ? 'This email is already registered. Please sign in or use another email.'
      : 'Email ini sudah terdaftar. Silakan login atau gunakan email lain.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return isEn
      ? 'Email or password is incorrect. Please check and try again.'
      : 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.';
  }
  if (code === 'auth/weak-password') {
    return isEn
      ? 'Password is too short. Use at least 6 characters.'
      : 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return isEn
      ? 'Invalid email format. Please check and try again.'
      : 'Format alamat email tidak valid. Silakan periksa kembali.';
  }
  if (code === 'auth/user-disabled') {
    return isEn
      ? 'Your account has been suspended by an administrator.'
      : 'Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi pengelola untuk informasi lebih lanjut.';
  }
  if (code === 'auth/too-many-requests') {
    return isEn
      ? 'Too many failed attempts. Please wait a moment and try again.'
      : 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba kembali.';
  }
  if (code === 'auth/network-request-failed') {
    return isEn
      ? 'Network issue detected. Check your internet connection and try again.'
      : 'Koneksi jaringan bermasalah. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-allowed' ||
    code === 'auth/unauthorized-domain'
  ) {
    return getGoogleAuthErrorMessage(err, 'signin', lang);
  }
  return isEn ? 'Something went wrong. Please try again.' : 'Terjadi kendala. Silakan coba lagi.';
}

export default function AuthView({
  onBack,
  initialMode = 'login',
  initialError = '',
  onClearInitialError,
}: {
  onBack?: () => void;
  initialMode?: 'login' | 'register';
  initialError?: string;
  onClearInitialError?: () => void;
}) {
  const { language, setLanguage, t } = useLanguage();
  const lang: 'id' | 'en' = language === 'en' ? 'en' : 'id';
  const isEn = lang === 'en';
  const [isLogin, setIsLogin] = useState(initialMode === 'login');

  useEffect(() => {
    setIsLogin(initialMode === 'login');
  }, [initialMode]);

  useEffect(() => {
    if (initialMode === 'login') {
      applySEO(PAGE_SEO.login());
    } else {
      applySEO(PAGE_SEO.register());
    }
  }, [initialMode]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [sip, setSip] = useState('');
  const [role, setRole] = useState<UserRole>('orang_tua');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [quickLoginRole, setQuickLoginRole] = useState<UserRole | null>(null);
  const [error, setError] = useState(initialError);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [mfaResolver, setMfaResolver] = useState<MultiFactorResolver | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const isBusy = loading || googleLoading || verifyingMfa;

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);
  const [loadingRegion, setLoadingRegion] = useState<string | null>(null);

  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedRegency, setSelectedRegency] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');

  useEffect(() => {
    if (!isLogin) {
      setLoadingRegion('province');
      fetch('/api/wilayah/provinces')
        .then(res => res.json())
        .then(data => setProvinces(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
    }
  }, [isLogin]);

  useEffect(() => {
    if (selectedProvince) {
      setLoadingRegion('regency');
      fetch(`/api/wilayah/regencies/${selectedProvince}`)
        .then(res => res.json())
        .then(data => setRegencies(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedRegency('');
      setDistricts([]);
      setSelectedDistrict('');
      setVillages([]);
      setSelectedVillage('');
    } else {
      setRegencies([]);
    }
  }, [selectedProvince]);

  useEffect(() => {
    if (selectedRegency) {
      setLoadingRegion('district');
      fetch(`/api/wilayah/districts/${selectedRegency}`)
        .then(res => res.json())
        .then(data => setDistricts(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedDistrict('');
      setVillages([]);
      setSelectedVillage('');
    } else {
      setDistricts([]);
    }
  }, [selectedRegency]);

  useEffect(() => {
    if (selectedDistrict) {
      setLoadingRegion('village');
      fetch(`/api/wilayah/villages/${selectedDistrict}`)
        .then(res => res.json())
        .then(data => setVillages(data.data || []))
        .catch(console.error)
        .finally(() => setLoadingRegion(null));
      setSelectedVillage('');
    } else {
      setVillages([]);
    }
  }, [selectedDistrict]);

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError('');
    setFieldErrors({});
    setNotice('');
    onClearInitialError?.();

    const nextFieldErrors: Record<string, string> = {};

    if (!email.trim()) {
      nextFieldErrors.email = isEn ? 'Email address is required.' : 'Alamat email harus diisi.';
    }
    if (!password) {
      nextFieldErrors.password = isEn ? 'Password is required.' : 'Kata sandi harus diisi.';
    } else if (password.length < 6) {
      nextFieldErrors.password = isEn ? 'Password must be at least 6 characters.' : 'Kata sandi minimal 6 karakter.';
    }

    if (!isLogin) {
      if (!fullName.trim()) {
        nextFieldErrors.fullName =
          role === 'orang_tua'
            ? isEn ? 'Parent full name is required.' : 'Nama Orang Tua harus diisi.'
            : isEn ? 'Health worker full name is required.' : 'Nama Lengkap Tenaga Kesehatan harus diisi.';
      }
      if (role === 'nakes' && !sip.trim()) {
        nextFieldErrors.sip = isEn ? 'Practice license number (SIP) is required.' : 'Nomor SIP (Surat Izin Praktik) harus diisi.';
      }
      if (password !== confirmPassword) {
        nextFieldErrors.confirmPassword = isEn ? 'Passwords do not match.' : 'Konfirmasi kata sandi tidak cocok.';
      }
      if (!selectedProvince || !selectedRegency || !selectedDistrict || !selectedVillage) {
        nextFieldErrors.region = isEn
          ? 'Please complete your province, regency, district, and village.'
          : 'Mohon lengkapi data wilayah tempat tinggal / faskes.';
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(Object.values(nextFieldErrors)[0]);
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const selectedProvName = provinces.find(p => p.code === selectedProvince)?.name || '';
        const selectedRegName = regencies.find(r => r.code === selectedRegency)?.name || '';
        const selectedDistName = districts.find(d => d.code === selectedDistrict)?.name || '';
        const selectedVillName = villages.find(v => v.code === selectedVillage)?.name || '';

        const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const isNakes = role === 'nakes';
        try {
          await setDoc(doc(db, 'users', user.uid), {
            uid: user.uid,
            email: user.email,
            name: fullName.trim(),
            role: isNakes ? 'nakes' : 'orang_tua',
            ...(isNakes ? { sip: sip.trim(), isVerified: false, verificationStatus: 'pending' } : {}),
            province: selectedProvName,
            regency: selectedRegName,
            district: selectedDistName,
            village: selectedVillName,
            provinceCode: selectedProvince,
            regencyCode: selectedRegency,
            districtCode: selectedDistrict,
            villageCode: selectedVillage,
            createdAt: new Date().toISOString(),
          });
        } catch (error) {
          await signOut(auth);
          throw error;
        }
        // Phase 4 (#24): Send email verification automatically upon Email/Password signup
        void sendEmailVerification(user).catch(() => {});
      }
    } catch (err: any) {
      if (err?.code === 'auth/multi-factor-auth-required') {
        try {
          const resolver = getMultiFactorResolver(auth, err);
          setMfaResolver(resolver);
          setMfaCode('');
          setNotice(
            isEn
              ? 'Two-factor authentication (TOTP) is enabled on this account. Enter the 6-digit code from your authenticator app.'
              : 'Autentikasi dua faktor (TOTP) aktif pada akun ini. Masukkan kode 6 digit dari aplikasi Authenticator Anda.',
          );
          return;
        } catch {
          // fall through to generic message
        }
      }
      setError(getAuthErrorMessage(err, lang));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaResolver) return;
    const cleaned = mfaCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError(isEn ? 'Enter a valid 6-digit TOTP code.' : 'Masukkan 6 digit kode TOTP yang valid.');
      return;
    }
    setError('');
    setVerifyingMfa(true);
    try {
      const totpHint = mfaResolver.hints.find(
        (h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID,
      ) || mfaResolver.hints[0];
      if (!totpHint) {
        throw new Error('No TOTP hint found');
      }
      const assertion = TotpMultiFactorGenerator.assertionForSignIn(totpHint.uid, cleaned);
      await mfaResolver.resolveSignIn(assertion);
      setMfaResolver(null);
      setMfaCode('');
    } catch (err: any) {
      setError(
        err?.code === 'auth/invalid-verification-code'
          ? isEn
            ? 'Invalid or expired TOTP code. Check your authenticator app and try again.'
            : 'Kode TOTP tidak cocok atau kedaluwarsa. Periksa aplikasi Authenticator lalu coba lagi.'
          : getAuthErrorMessage(err, lang),
      );
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isBusy) return;
    setError('');
    setNotice('');
    onClearInitialError?.();
    setGoogleLoading(true);
    try {
      const outcome = await signInWithGoogle(auth);
      if (outcome.status === 'redirected') {
        return;
      }
    } catch (err: any) {
      setError(getGoogleAuthErrorMessage(err, 'signin', lang));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (isBusy) return;
    setError('');
    setNotice('');
    onClearInitialError?.();
    if (!email.trim()) {
      const msg = isEn
        ? 'Enter your email address first to reset your password.'
        : 'Isi alamat email untuk mengatur ulang kata sandi.';
      setFieldErrors({ email: msg });
      setError(msg);
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice(
        isEn
          ? 'If the email is registered, a password reset link will be sent.'
          : 'Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.',
      );
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        setNotice(
          isEn
            ? 'If the email is registered, a password reset link will be sent.'
            : 'Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.',
        );
      } else {
        setError(getAuthErrorMessage(err, lang));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (account: QuickLoginAccount) => {
    if (!import.meta.env.DEV) return;
    if (isBusy || quickLoginRole) return;
    setError('');
    onClearInitialError?.();

    if (!account.isConfigured) {
      setError(
        `Akun quick login ${account.label} belum diatur. Isi ${account.emailEnvKey} dan ${account.passwordEnvKey} di .env lalu restart dev server.`
      );
      return;
    }

    setEmail(account.email);
    setPassword('');
    setQuickLoginRole(account.role);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, account.email, account.password);
    } catch (err: any) {
      setError(getAuthErrorMessage(err, lang));
    } finally {
      setLoading(false);
      setQuickLoginRole(null);
    }
  };

  return (
    <div className="min-h-screen min-h-dvh w-full flex items-center justify-center p-4 sm:p-6 lg:p-8 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] font-sans bg-[#F8FAFC] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] relative overflow-x-clip">
      <a href="#auth-main" className="skip-link">
        {t('common.skip_to_content')}
      </a>

      {/* Subtle background ambient blur */}
      <div aria-hidden="true" className="absolute top-[-10%] left-[-5%] w-96 h-96 rounded-full bg-[#CCFBF1]/60 dark:bg-teal-950/20 blur-3xl pointer-events-none" />
      <div aria-hidden="true" className="absolute bottom-[-10%] right-[-5%] w-96 h-96 rounded-full bg-[#E0F2FE]/60 dark:bg-sky-950/20 blur-3xl pointer-events-none" />

      <motion.main
        id="auth-main"
        tabIndex={-1}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-[480px] bg-white dark:bg-[#111A2B] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-8 lg:p-10 relative z-10 outline-none"
      >
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="mb-3 text-xs text-slate-600 dark:text-slate-400">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link
                to="/"
                className="inline-flex min-h-9 items-center hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors"
              >
                {isEn ? 'Home' : 'Beranda'}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
              {isLogin ? (isEn ? 'Sign In' : 'Masuk') : (isEn ? 'Register' : 'Daftar Akun')}
            </li>
          </ol>
        </nav>

        {/* Top Header & Back / Language Controls */}
        <div className="flex items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={KINDO_LOGO_URL}
              alt="KINDO"
              className="w-10 h-10 object-contain drop-shadow-xs shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <span className="block text-xl font-bold tracking-tight text-[#0F172A] dark:text-white leading-tight">
                KINDO
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {t('common.tagline')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(isEn ? 'id' : 'en')}
              aria-label={isEn ? t('common.switch_to_id') : t('common.switch_to_en')}
              className="min-h-11 min-w-11 px-2.5 inline-flex items-center justify-center gap-1 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span className="uppercase">{lang}</span>
            </button>

            <Link
              to="/"
              onClick={(e) => {
                if (onBack) {
                  e.preventDefault();
                  onBack();
                }
              }}
              className="min-h-11 px-3 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] inline-flex items-center gap-1.5 transition-colors rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>{t('common.back')}</span>
            </Link>
          </div>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isLogin
              ? isEn ? 'Sign in to your account' : 'Masuk ke Akun Anda'
              : isEn ? 'Create a new account' : 'Buat Akun Baru'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
            {isLogin
              ? isEn
                ? 'Continue monitoring your child’s growth and development.'
                : 'Lanjutkan pemantauan tumbuh kembang buah hati secara terpadu.'
              : isEn
                ? 'Sign up to start KPSP screenings and consult verified health workers.'
                : 'Daftar untuk mulai skrining KPSP dan konsultasi tenaga medis.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-sm text-[#B91C1C] dark:text-rose-200 flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {notice && (
          <p
            role="status"
            aria-live="polite"
            className="mb-5 rounded-xl bg-teal-50 border border-teal-200 dark:border-teal-800 p-3.5 text-sm text-teal-900 dark:bg-teal-950/50 dark:text-teal-200 leading-relaxed"
          >
            {notice}
          </p>
        )}

        {mfaResolver ? (
          <form onSubmit={handleVerifyMfa} noValidate className="space-y-4">
            <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 space-y-1">
              <p className="text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Authenticator Verification (MFA TOTP)' : 'Verifikasi Authenticator (MFA TOTP)'}</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {isEn
                  ? 'Enter the 6-digit one-time code from Google Authenticator, Authy, or 1Password.'
                  : 'Masukkan kode 6 digit dari Google Authenticator, Authy, atau aplikasi TOTP Anda.'}
              </p>
            </div>

            <FormField label={isEn ? '6-Digit TOTP Code' : 'Kode TOTP 6 Digit'} required>
              {(props) => (
                <input
                  {...props}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className={cn(MOBILE_INPUT_CLASS, 'text-center font-mono text-xl tracking-[0.4em]')}
                />
              )}
            </FormField>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMfaResolver(null);
                  setMfaCode('');
                  setError('');
                  setNotice('');
                }}
                className="min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                disabled={verifyingMfa || mfaCode.length !== 6}
                className="flex-1 min-h-12 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {verifyingMfa && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{isEn ? 'Verify & Sign In' : 'Verifikasi & Masuk'}</span>
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {!isLogin && (
            <fieldset className="space-y-3">
              <legend className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {isEn ? 'Choose Your Role' : 'Pilih Peran Pengguna'}
              </legend>
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={role === 'orang_tua'}
                  onClick={() => setRole('orang_tua')}
                  className={cn(
                    "min-h-[84px] p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer relative",
                    role === 'orang_tua'
                      ? "border-[#0F766E] bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] shadow-xs ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <Users className="w-6 h-6 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
                    {role === 'orang_tua' && (
                      <span className="w-5 h-5 rounded-full bg-[#0F766E] text-white flex items-center justify-center" aria-hidden="true">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                      {isEn ? 'Parent' : 'Orang Tua'}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {isEn ? 'Monitor child growth' : 'Pantau tumbuh kembang anak'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={role === 'nakes'}
                  onClick={() => setRole('nakes')}
                  className={cn(
                    "min-h-[84px] p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer relative",
                    role === 'nakes'
                      ? "border-[#0F766E] bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] shadow-xs ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-900/40 text-slate-700 dark:text-slate-300"
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <Stethoscope className="w-6 h-6 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
                    {role === 'nakes' && (
                      <span className="w-5 h-5 rounded-full bg-[#0F766E] text-white flex items-center justify-center" aria-hidden="true">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                      {isEn ? 'Health Worker' : 'Tenaga Kesehatan'}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {isEn ? 'Doctor, midwife, cadre' : 'Dokter, bidan, kader'}
                    </div>
                  </div>
                </button>
              </div>

              {role === 'nakes' && (
                <div
                  role="note"
                  className="p-3.5 bg-[#F0F9FF] dark:bg-sky-950/30 border border-[#BAE6FD] dark:border-sky-800/60 rounded-xl flex items-start gap-2.5 text-sm text-[#0369A1] dark:text-sky-200 leading-relaxed"
                >
                  <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-[#0284C7] dark:text-sky-400" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Health worker accounts become active once the SIP license is verified by an administrator.'
                      : 'Akun Nakes akan aktif setelah nomor SIP diverifikasi oleh Admin.'}
                  </span>
                </div>
              )}
            </fieldset>
          )}

          {!isLogin && (
            <FormField
              label={
                role === 'orang_tua'
                  ? isEn ? 'Parent Full Name' : 'Nama Orang Tua'
                  : isEn ? 'Full Name & Credentials' : 'Nama Lengkap & Gelar'
              }
              required
              error={fieldErrors.fullName}
            >
              {(props) => (
                <input
                  {...props}
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError('fullName');
                  }}
                  className={MOBILE_INPUT_CLASS}
                  placeholder={
                    role === 'orang_tua'
                      ? isEn ? 'e.g. Siti Rahmawati' : 'Contoh: Siti Rahmawati'
                      : isEn ? 'e.g. Dr. Budi Santoso, Sp.A' : 'Contoh: dr. Budi Santoso, Sp.A'
                  }
                  required
                />
              )}
            </FormField>
          )}

          {role === 'nakes' && !isLogin && (
            <FormField
              label={isEn ? 'Practice License Number (SIP)' : 'Nomor SIP (Surat Izin Praktik)'}
              required
              error={fieldErrors.sip}
            >
              {(props) => (
                <input
                  {...props}
                  type="text"
                  value={sip}
                  onChange={(e) => {
                    setSip(e.target.value);
                    clearFieldError('sip');
                  }}
                  className={MOBILE_INPUT_CLASS}
                  placeholder={isEn ? 'Your official SIP number' : 'Nomor SIP resmi Anda'}
                  required
                />
              )}
            </FormField>
          )}

          <FormField
            label={isEn ? 'Email Address' : 'Alamat Email'}
            required
            error={fieldErrors.email}
          >
            {(props) => (
              <input
                {...props}
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                className={MOBILE_INPUT_CLASS}
                placeholder="nama@email.com"
                required
              />
            )}
          </FormField>

          <FormField
            label={isEn ? 'Password' : 'Kata Sandi'}
            required
            error={fieldErrors.password}
          >
            {(props) => (
              <PasswordInput
                {...props}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder={isEn ? 'At least 6 characters' : 'Minimal 6 karakter'}
                required
                minLength={6}
              />
            )}
          </FormField>

          {!isLogin && (
            <FormField
              label={isEn ? 'Confirm Password' : 'Konfirmasi Kata Sandi'}
              required
              error={fieldErrors.confirmPassword}
            >
              {(props) => (
                <PasswordInput
                  {...props}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError('confirmPassword');
                  }}
                  autoComplete="new-password"
                  placeholder={isEn ? 'Re-enter password' : 'Ulangi kata sandi'}
                  required
                  minLength={6}
                />
              )}
            </FormField>
          )}

          {!isLogin && (
            <fieldset className="space-y-3 pt-2">
              <legend className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {isEn ? 'Domicile / Health Facility Region' : 'Domisili / Wilayah Faskes'}
              </legend>
              <div className="grid grid-cols-1 gap-3">
                <FormField label={isEn ? 'Province' : 'Provinsi'} required>
                  {(props) => (
                    <select
                      {...props}
                      value={selectedProvince}
                      onChange={(e) => {
                        setSelectedProvince(e.target.value);
                        clearFieldError('region');
                      }}
                      disabled={loadingRegion === 'province'}
                      className={MOBILE_INPUT_CLASS}
                      required
                    >
                      <option value="" disabled>
                        {loadingRegion === 'province'
                          ? isEn ? 'Loading provinces…' : 'Memuat provinsi…'
                          : isEn ? 'Select Province' : 'Pilih Provinsi'}
                      </option>
                      {provinces.map((p) => (
                        <option key={p.code} value={p.code}>{p.name}</option>
                      ))}
                    </select>
                  )}
                </FormField>

                <FormField label={isEn ? 'Regency / City' : 'Kabupaten / Kota'} required>
                  {(props) => (
                    <select
                      {...props}
                      value={selectedRegency}
                      onChange={(e) => {
                        setSelectedRegency(e.target.value);
                        clearFieldError('region');
                      }}
                      disabled={!selectedProvince || loadingRegion === 'regency'}
                      className={MOBILE_INPUT_CLASS}
                      required
                    >
                      <option value="" disabled>
                        {loadingRegion === 'regency'
                          ? isEn ? 'Loading regencies…' : 'Memuat kab/kota…'
                          : isEn ? 'Select Regency / City' : 'Pilih Kab/Kota'}
                      </option>
                      {regencies.map((r) => (
                        <option key={r.code} value={r.code}>{r.name}</option>
                      ))}
                    </select>
                  )}
                </FormField>

                <FormField label={isEn ? 'District' : 'Kecamatan'} required>
                  {(props) => (
                    <select
                      {...props}
                      value={selectedDistrict}
                      onChange={(e) => {
                        setSelectedDistrict(e.target.value);
                        clearFieldError('region');
                      }}
                      disabled={!selectedRegency || loadingRegion === 'district'}
                      className={MOBILE_INPUT_CLASS}
                      required
                    >
                      <option value="" disabled>
                        {loadingRegion === 'district'
                          ? isEn ? 'Loading districts…' : 'Memuat kecamatan…'
                          : isEn ? 'Select District' : 'Pilih Kecamatan'}
                      </option>
                      {districts.map((d) => (
                        <option key={d.code} value={d.code}>{d.name}</option>
                      ))}
                    </select>
                  )}
                </FormField>

                <FormField label={isEn ? 'Village / Sub-district' : 'Kelurahan / Desa'} required error={fieldErrors.region}>
                  {(props) => (
                    <select
                      {...props}
                      value={selectedVillage}
                      onChange={(e) => {
                        setSelectedVillage(e.target.value);
                        clearFieldError('region');
                      }}
                      disabled={!selectedDistrict || loadingRegion === 'village'}
                      className={MOBILE_INPUT_CLASS}
                      required
                    >
                      <option value="" disabled>
                        {loadingRegion === 'village'
                          ? isEn ? 'Loading villages…' : 'Memuat kelurahan/desa…'
                          : isEn ? 'Select Village' : 'Pilih Kelurahan/Desa'}
                      </option>
                      {villages.map((v) => (
                        <option key={v.code} value={v.code}>{v.name}</option>
                      ))}
                    </select>
                  )}
                </FormField>
              </div>
            </fieldset>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full min-h-12 py-3 mt-4 bg-[#0F766E] hover:bg-[#115E59] text-white text-base font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99]"
          >
            {loading && !quickLoginRole ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : (
              isLogin
                ? isEn ? 'Sign In' : 'Masuk'
                : isEn ? 'Create Account' : 'Daftar Sekarang'
            )}
          </button>
        </form>
        )}

        {(isLogin || role === 'orang_tua') && (
          <div className="mt-5 space-y-3">
            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              <span className="px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isEn ? 'or' : 'atau'}
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isBusy}
              aria-busy={googleLoading}
              className="w-full min-h-12 px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100 text-base font-semibold transition-all shadow-xs flex items-center justify-center gap-3 cursor-pointer active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {googleLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
              ) : (
                <GoogleMark className="w-5 h-5 shrink-0" />
              )}
              <span>
                {isLogin
                  ? isEn ? 'Sign in with Google' : 'Masuk dengan Google'
                  : isEn ? 'Quick Sign up with Google' : 'Daftar Cepat dengan Google'}
              </span>
            </button>

            {isLogin && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={isBusy}
                  className="min-h-11 px-4 text-sm font-semibold text-[#0F766E] dark:text-[#5EEAD4] hover:underline cursor-pointer disabled:opacity-60 rounded-xl"
                >
                  {isEn ? 'Forgot password?' : 'Lupa kata sandi?'}
                </button>
              </div>
            )}
          </div>
        )}

        {import.meta.env.DEV && isLogin && QUICK_LOGIN_ACCOUNTS.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
                Quick Login
              </span>
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Dev Only
              </span>
            </div>

            <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2.5">
              {QUICK_LOGIN_ACCOUNTS.map((account) => {
                const Icon = QUICK_LOGIN_ICONS[account.role];
                const isRoleLoading = quickLoginRole === account.role;
                return (
                  <button
                    key={account.role}
                    type="button"
                    disabled={isBusy}
                    aria-busy={isRoleLoading}
                    title={
                      account.isConfigured
                        ? `Masuk cepat sebagai ${account.label} (${account.email})`
                        : `Atur ${account.emailEnvKey} & ${account.passwordEnvKey} di .env`
                    }
                    onClick={() => handleQuickLogin(account)}
                    className={cn(
                      "min-h-[64px] min-[380px]:min-h-[84px] p-3 rounded-2xl border text-left min-[380px]:text-center transition-all flex min-[380px]:flex-col items-center justify-start min-[380px]:justify-center gap-3 min-[380px]:gap-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed",
                      account.isConfigured
                        ? "border-slate-200 dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-slate-900/60 hover:border-[#0F766E] hover:bg-[#F0FDFA] dark:hover:border-[#5EEAD4] dark:hover:bg-teal-950/40 text-slate-800 dark:text-slate-100"
                        : "border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 hover:border-slate-400 dark:hover:border-slate-600 text-[#5B6B82] dark:text-[#8E9CB3]"
                    )}
                  >
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                        account.isConfigured
                          ? "bg-[#CCFBF1]/80 dark:bg-teal-950/70 text-[#0F766E] dark:text-[#5EEAD4]"
                          : "bg-slate-200/70 dark:bg-slate-800 text-[#5B6B82] dark:text-[#8E9CB3]"
                      )}
                    >
                      {isRoleLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 min-[380px]:w-full">
                      <div className="text-sm font-bold leading-tight truncate text-slate-900 dark:text-white">
                        {account.label}
                      </div>
                      <div className="text-xs leading-tight truncate text-[#5B6B82] dark:text-[#8E9CB3] mt-0.5">
                        {account.isConfigured ? account.subtitle : 'Atur .env'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-6 text-center text-sm flex flex-wrap items-center justify-center gap-1">
          <span className="text-slate-600 dark:text-slate-300">
            {isLogin
              ? isEn ? "Don't have an account?" : 'Belum memiliki akun?'
              : isEn ? 'Already have an account?' : 'Sudah memiliki akun?'}
          </span>
          <Link
            to={isLogin ? '/auth/register' : '/auth/login'}
            onClick={() => {
              setError('');
              setFieldErrors({});
              setNotice('');
              onClearInitialError?.();
              setPassword('');
              setConfirmPassword('');
            }}
            className="inline-flex min-h-11 items-center px-2 text-[#0F766E] dark:text-[#5EEAD4] font-bold hover:underline rounded-lg"
          >
            {isLogin
              ? isEn ? 'Register here' : 'Daftar di sini'
              : isEn ? 'Sign in here' : 'Masuk di sini'}
          </Link>
        </div>
      </motion.main>
    </div>
  );
}
