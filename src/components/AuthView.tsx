import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { Loader2, Users, Stethoscope, ArrowLeft, AlertCircle, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { UserRole } from '../types';
import { applySEO, PAGE_SEO } from '../lib/seo';
import { resolveQuickLoginAccounts, type QuickLoginAccount } from '../lib/quickLogin';
import { auth, db } from '../lib/firebase';
import { getGoogleAuthErrorMessage, signInWithGoogle } from '../lib/googleAuth';
import { KINDO_LOGO_URL } from './PageTransition';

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

function getAuthErrorMessage(err: any): string {
  const code = err?.code;
  if (code === 'auth/email-already-in-use') {
    return 'Email ini sudah terdaftar. Silakan login atau gunakan email lain.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.';
  }
  if (code === 'auth/weak-password') {
    return 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format alamat email tidak valid. Silakan periksa kembali.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Anda sedang dinonaktifkan oleh Administrator. Hubungi pengelola untuk informasi lebih lanjut.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa saat sebelum mencoba kembali.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi jaringan bermasalah. Periksa koneksi internet Anda lalu coba lagi.';
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-allowed' ||
    code === 'auth/unauthorized-domain'
  ) {
    return getGoogleAuthErrorMessage(err, 'signin', 'id');
  }
  return 'Terjadi kendala. Silakan coba lagi.';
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
  const [isLogin, setIsLogin] = useState(initialMode === 'login');

  useEffect(() => {
    setIsLogin(initialMode === 'login');
  }, [initialMode]);

  // Apply per-page SEO metadata & BreadcrumbList for auth pages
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
  const [notice, setNotice] = useState('');
  const isBusy = loading || googleLoading;

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);

  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedRegency, setSelectedRegency] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');

  useEffect(() => {
    if (!isLogin) {
      fetch('/api/wilayah/provinces')
        .then(res => res.json())
        .then(data => setProvinces(data.data || []))
        .catch(console.error);
    }
  }, [isLogin]);

  useEffect(() => {
    if (selectedProvince) {
      fetch(`/api/wilayah/regencies/${selectedProvince}`)
        .then(res => res.json())
        .then(data => setRegencies(data.data || []))
        .catch(console.error);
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
      fetch(`/api/wilayah/districts/${selectedRegency}`)
        .then(res => res.json())
        .then(data => setDistricts(data.data || []))
        .catch(console.error);
      setSelectedDistrict('');
      setVillages([]);
      setSelectedVillage('');
    } else {
      setDistricts([]);
    }
  }, [selectedRegency]);

  useEffect(() => {
    if (selectedDistrict) {
      fetch(`/api/wilayah/villages/${selectedDistrict}`)
        .then(res => res.json())
        .then(data => setVillages(data.data || []))
        .catch(console.error);
      setSelectedVillage('');
    } else {
      setVillages([]);
    }
  }, [selectedDistrict]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError('');
    setNotice('');
    onClearInitialError?.();
    
    if (!email || !password) {
      setError('Email dan kata sandi harus diisi.');
      return;
    }

    if (!isLogin) {
      if (!fullName) {
        setError(role === 'orang_tua' ? 'Nama Orang Tua harus diisi.' : 'Nama Lengkap Tenaga Kesehatan harus diisi.');
        return;
      }
      if (role === 'nakes' && !sip) {
        setError('Nomor SIP (Surat Izin Praktik) harus diisi.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
      if (!selectedProvince || !selectedRegency || !selectedDistrict || !selectedVillage) {
        setError('Mohon lengkapi data wilayah tempat tinggal / faskes.');
        return;
      }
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
      }
    } catch (err: any) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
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
      setError(getGoogleAuthErrorMessage(err, 'signin', 'id'));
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
      setError('Isi alamat email untuk mengatur ulang kata sandi.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.');
    } catch (err: any) {
      if (err?.code === 'auth/user-not-found') {
        setNotice('Jika email terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim.');
      } else {
        setError(getAuthErrorMessage(err));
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
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
      setQuickLoginRole(null);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans bg-[#F8FAFC] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] relative overflow-hidden">
      {/* Subtle background ambient blur */}
      <div className="absolute top-[-10%] left-[-5%] w-96 h-96 rounded-full bg-[#CCFBF1]/60 dark:bg-teal-950/20 blur-3xl pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-5%] w-96 h-96 rounded-full bg-[#E0F2FE]/60 dark:bg-sky-950/20 blur-3xl pointer-events-none" />

      <motion.div 
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-[480px] bg-white dark:bg-[#111A2B] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 lg:p-10 relative z-10"
      >
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          <ol className="flex items-center gap-1.5">
            <li>
              <Link
                to="/"
                className="hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors"
              >
                Beranda
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
              {isLogin ? 'Masuk' : 'Daftar Akun'}
            </li>
          </ol>
        </nav>

        {/* Top Header & Back Button */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img 
              src={KINDO_LOGO_URL} 
              alt="Kindo Logo" 
              className="w-10 h-10 object-contain drop-shadow-xs" 
              referrerPolicy="no-referrer"
            />
            <div>
              <span className="block text-xl font-bold tracking-tight text-[#0F172A] dark:text-white leading-tight">
                KINDO
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tumbuh Kembang Anak
              </p>
            </div>
          </div>

          <Link
            to="/"
            onClick={(e) => {
              if (onBack) {
                e.preventDefault();
                onBack();
              }
            }}
            className="text-xs font-semibold text-slate-500 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] flex items-center gap-1.5 transition-colors p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </Link>
        </div>

        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isLogin ? 'Masuk ke Akun Anda' : 'Buat Akun Baru'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isLogin 
              ? 'Lanjutkan pemantauan tumbuh kembang buah hati secara terpadu.'
              : 'Daftar untuk mulai skrining KPSP dan konsultasi tenaga medis.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl text-xs sm:text-sm text-[#B91C1C] dark:text-rose-300 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{error}</span>
          </div>
        )}

        {notice && (
          <p role="status" className="mb-5 rounded-xl bg-teal-50 p-3 text-sm text-teal-900 dark:bg-teal-950 dark:text-teal-200">{notice}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pilih Peran Pengguna
              </label>
              {/* Dua Kartu Besar Sesuai Section 4.2 */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('orang_tua')}
                  className={cn(
                    "p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer",
                    role === 'orang_tua'
                      ? "border-[#0F766E] bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] shadow-xs ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40 text-slate-600 dark:text-slate-400"
                  )}
                >
                  <Users className="w-6 h-6 mb-2 text-[#0F766E] dark:text-[#5EEAD4]" />
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white leading-tight">Orang Tua</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Pantau tumbuh kembang anak</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole('nakes')}
                  className={cn(
                    "p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer",
                    role === 'nakes'
                      ? "border-[#0F766E] bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] shadow-xs ring-1 ring-[#0F766E]"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40 text-slate-600 dark:text-slate-400"
                  )}
                >
                  <Stethoscope className="w-6 h-6 mb-2 text-[#0F766E] dark:text-[#5EEAD4]" />
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white leading-tight">Tenaga Kesehatan</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Dokter, bidan, kader</div>
                  </div>
                </button>
              </div>

              {role === 'nakes' && (
                <div className="p-3 bg-[#F0F9FF] dark:bg-sky-950/30 border border-[#BAE6FD] dark:border-sky-800/60 rounded-xl flex items-start gap-2.5 text-xs text-[#0369A1] dark:text-sky-300">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#0284C7]" />
                  <span>Akun Nakes akan aktif setelah nomor SIP diverifikasi oleh Admin.</span>
                </div>
              )}
            </div>
          )}

          {!isLogin && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {role === 'orang_tua' ? 'Nama Orang Tua' : 'Nama Lengkap & Gelar'}
              </label>
              <input 
                type="text" 
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-12 px-4 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] focus:ring-2 focus:ring-[#99F6E4] rounded-xl outline-none transition-all text-sm text-slate-900 dark:text-white"
                placeholder={role === 'orang_tua' ? "Contoh: Siti Rahmawati" : "Contoh: dr. Budi Santoso, Sp.A"}
                required
              />
            </div>
          )}

          {role === 'nakes' && !isLogin && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nomor SIP (Surat Izin Praktik)
              </label>
              <input 
                type="text" 
                value={sip}
                onChange={(e) => setSip(e.target.value)}
                className="w-full h-12 px-4 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] focus:ring-2 focus:ring-[#99F6E4] rounded-xl outline-none transition-all text-sm text-slate-900 dark:text-white"
                placeholder="Nomor SIP resmi Anda"
                required
              />
            </div>
          )}


          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Alamat Email
            </label>
            <input 
              type="email" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full h-12 px-4 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] focus:ring-2 focus:ring-[#99F6E4] rounded-xl outline-none transition-all text-sm text-slate-900 dark:text-white"
              placeholder="nama@email.com"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Kata Sandi
            </label>
            <input 
              type="password" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isLogin ? "current-password" : "new-password"}
              className="w-full h-12 px-4 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] focus:ring-2 focus:ring-[#99F6E4] rounded-xl outline-none transition-all text-sm text-slate-900 dark:text-white"
              placeholder="Minimal 6 karakter"
              required
              minLength={6}
            />
          </div>

          {!isLogin && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Konfirmasi Kata Sandi
              </label>
              <input 
                type="password" 
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full h-12 px-4 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] focus:ring-2 focus:ring-[#99F6E4] rounded-xl outline-none transition-all text-sm text-slate-900 dark:text-white"
                placeholder="Ulangi kata sandi"
                required
                minLength={6}
              />
            </div>
          )}

          {!isLogin && (
            <div className="space-y-3 pt-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Domisili / Wilayah Faskes
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={selectedProvince}
                  onChange={(e) => setSelectedProvince(e.target.value)}
                  className="w-full h-12 px-3 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white"
                  required
                >
                  <option value="" disabled>Pilih Provinsi</option>
                  {provinces.map((p) => (
                    <option key={p.code} value={p.code}>{p.name}</option>
                  ))}
                </select>

                <select
                  value={selectedRegency}
                  onChange={(e) => setSelectedRegency(e.target.value)}
                  disabled={!selectedProvince}
                  className="w-full h-12 px-3 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                  required
                >
                  <option value="" disabled>Pilih Kab/Kota</option>
                  {regencies.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </select>

                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  disabled={!selectedRegency}
                  className="w-full h-12 px-3 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                  required
                >
                  <option value="" disabled>Pilih Kecamatan</option>
                  {districts.map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>

                <select
                  value={selectedVillage}
                  onChange={(e) => setSelectedVillage(e.target.value)}
                  disabled={!selectedDistrict}
                  className="w-full h-12 px-3 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] rounded-xl text-xs sm:text-sm text-slate-900 dark:text-white disabled:opacity-50"
                  required
                >
                  <option value="" disabled>Pilih Kelurahan/Desa</option>
                  {villages.map((v) => (
                    <option key={v.code} value={v.code}>{v.name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <button 
            type="submit" 
            disabled={isBusy}
            className="w-full h-12 mt-4 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99]"
          >
            {loading && !quickLoginRole ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              isLogin ? 'Masuk' : 'Daftar Sekarang'
            )}
          </button>
        </form>

        {(isLogin || role === 'orang_tua') && (
          <div className="mt-5 space-y-3">
            <div className="relative flex items-center py-0.5">
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                atau
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isBusy}
              aria-busy={googleLoading}
              className="w-full min-h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-3 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 dark:focus-visible:ring-[#5EEAD4] dark:focus-visible:ring-offset-[#111A2B] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {googleLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#0F766E] dark:text-[#5EEAD4]" />
              ) : (
                <GoogleMark className="w-5 h-5 shrink-0" />
              )}
              <span>{isLogin ? 'Masuk dengan Google' : 'Daftar Cepat dengan Google'}</span>
            </button>

            {isLogin && (
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={isBusy}
                className="block mx-auto text-sm font-medium text-teal-800 dark:text-teal-300 hover:underline cursor-pointer disabled:opacity-60"
              >
                Lupa kata sandi?
              </button>
            )}
          </div>
        )}

        {import.meta.env.DEV && isLogin && QUICK_LOGIN_ACCOUNTS.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#5EEAD4]" />
                Quick Login
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Dev Only
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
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
                      "min-h-[84px] p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] focus-visible:ring-offset-2 dark:focus-visible:ring-[#5EEAD4] dark:focus-visible:ring-offset-[#111A2B] disabled:opacity-60 disabled:cursor-not-allowed",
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
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>
                    <div className="w-full min-w-0">
                      <div className="text-xs sm:text-sm font-bold leading-tight truncate text-slate-900 dark:text-white">
                        {account.label}
                      </div>
                      <div className="text-[11px] leading-tight truncate text-[#5B6B82] dark:text-[#8E9CB3] mt-0.5">
                        {account.isConfigured ? account.subtitle : 'Atur .env'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-6 text-center text-xs sm:text-sm">
          <span className="text-slate-500 dark:text-slate-400">
            {isLogin ? 'Belum memiliki akun?' : 'Sudah memiliki akun?'}
          </span>{' '}
          <Link
            to={isLogin ? '/auth/register' : '/auth/login'}
            onClick={() => {
              setError('');
              setNotice('');
              onClearInitialError?.();
              setPassword('');
              setConfirmPassword('');
            }}
            className="text-[#0F766E] dark:text-[#5EEAD4] font-bold hover:underline"
          >
            {isLogin ? 'Daftar di sini' : 'Masuk di sini'}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
