import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  multiFactor,
  sendEmailVerification,
  sendPasswordResetEmail,
  TotpMultiFactorGenerator,
  type TotpSecret,
  type User,
} from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  MailCheck,
  MapPin,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  UserCog,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { buildNakesDirectoryPayload } from '../lib/nakesDirectory';
import { useLanguage } from '../contexts/LanguageContext';
import type { UserProfile } from '../types';
import ModalSheet from './ui/ModalSheet';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

interface WilayahItem {
  code: string;
  name: string;
}

interface AccountSettingsModalProps {
  open: boolean;
  user: User;
  userProfile: UserProfile;
  googleLinked: boolean;
  linkingGoogle: boolean;
  googleLinkMessage: string;
  onLinkGoogle: () => void;
  onClose: () => void;
}

export default function AccountSettingsModal({
  open,
  user,
  userProfile,
  googleLinked,
  linkingGoogle,
  googleLinkMessage,
  onLinkGoogle,
  onClose,
}: AccountSettingsModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [name, setName] = useState(userProfile.name || '');
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [regencies, setRegencies] = useState<WilayahItem[]>([]);
  const [districts, setDistricts] = useState<WilayahItem[]>([]);
  const [villages, setVillages] = useState<WilayahItem[]>([]);

  const [provinceCode, setProvinceCode] = useState(userProfile.provinceCode || '');
  const [regencyCode, setRegencyCode] = useState(userProfile.regencyCode || '');
  const [districtCode, setDistrictCode] = useState(userProfile.districtCode || '');
  const [villageCode, setVillageCode] = useState(userProfile.villageCode || '');
  const [editingRegion, setEditingRegion] = useState(false);

  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [emailVerifiedState, setEmailVerifiedState] = useState(Boolean(user.emailVerified));
  const [enrolledMfaCount, setEnrolledMfaCount] = useState(() => {
    try {
      return multiFactor(user).enrolledFactors.length;
    } catch {
      return 0;
    }
  });
  const [totpSecret, setTotpSecret] = useState<TotpSecret | null>(null);
  const [totpUri, setTotpUri] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);

  const handleSendEmailVerify = async () => {
    setSendingVerify(true);
    setStatusMsg(null);
    try {
      await sendEmailVerification(user);
      setStatusMsg({
        tone: 'success',
        text: isEn
          ? `Verification email sent to ${user.email}. Check your inbox and spam folder.`
          : `Email verifikasi dikirim ke ${user.email}. Cek kotak masuk atau folder spam Anda.`,
      });
    } catch {
      setStatusMsg({
        tone: 'error',
        text: isEn ? 'Failed to send verification email. Try again shortly.' : 'Gagal mengirim email verifikasi. Coba beberapa saat lagi.',
      });
    } finally {
      setSendingVerify(false);
    }
  };

  const handleRefreshEmailVerify = async () => {
    try {
      await user.reload();
      setEmailVerifiedState(Boolean(auth.currentUser?.emailVerified));
      if (auth.currentUser?.emailVerified) {
        setStatusMsg({
          tone: 'success',
          text: isEn ? 'Email address verified!' : 'Alamat email Anda sudah terverifikasi!',
        });
      }
    } catch {
      // ignore
    }
  };

  const handleStartTotpEnrollment = async () => {
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const mfaSession = await multiFactor(user).getSession();
      const secret = await TotpMultiFactorGenerator.generateSecret(mfaSession);
      const uri = secret.generateQrCodeUrl(user.email || user.uid, 'KINDO');
      setTotpSecret(secret);
      setTotpUri(uri);
      setTotpCode('');
    } catch (err: any) {
      const msg =
        err?.code === 'auth/requires-recent-login'
          ? isEn
            ? 'Please sign out and sign in again before activating TOTP MFA.'
            : 'Demi keamanan, silakan keluar lalu masuk kembali sebelum mengaktifkan MFA TOTP.'
          : err?.code === 'auth/unverified-email'
            ? isEn
              ? 'Verify your email address first before enrolling TOTP MFA.'
              : 'Verifikasi alamat email Anda terlebih dahulu sebelum mengaktifkan MFA TOTP.'
            : err?.code === 'auth/operation-not-allowed'
              ? isEn
                ? 'TOTP MFA is not yet enabled in Firebase Console (Identity Platform > Multi-factor authentication).'
                : 'MFA TOTP belum diaktifkan di Firebase Console (Identity Platform > Multi-factor authentication).'
              : isEn
                ? 'Could not start TOTP enrollment.'
                : 'Gagal memulai pendaftaran MFA TOTP.';
      setStatusMsg({ tone: 'error', text: msg });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleFinishTotpEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpSecret || !/^\d{6}$/.test(totpCode)) return;
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(totpSecret, totpCode);
      await multiFactor(user).enroll(assertion, 'KINDO Authenticator');
      setTotpSecret(null);
      setTotpUri('');
      setTotpCode('');
      setEnrolledMfaCount(multiFactor(user).enrolledFactors.length);
      setStatusMsg({
        tone: 'success',
        text: isEn ? 'TOTP MFA enabled successfully!' : 'MFA TOTP berhasil diaktifkan pada akun Anda!',
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'error',
        text:
          err?.code === 'auth/invalid-verification-code'
            ? isEn
              ? 'Invalid 6-digit code. Check your authenticator app.'
              : 'Kode 6 digit tidak valid. Periksa aplikasi Authenticator Anda.'
            : isEn
              ? 'Failed to complete TOTP enrollment.'
              : 'Gagal menyelesaikan pendaftaran MFA TOTP.',
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisableTotp = async () => {
    setMfaBusy(true);
    setStatusMsg(null);
    try {
      const factors = multiFactor(user).enrolledFactors;
      if (factors[0]) {
        await multiFactor(user).unenroll(factors[0]);
      }
      setEnrolledMfaCount(multiFactor(user).enrolledFactors.length);
      setStatusMsg({
        tone: 'info',
        text: isEn ? 'TOTP MFA removed from this account.' : 'MFA TOTP telah dinonaktifkan dari akun ini.',
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'error',
        text:
          err?.code === 'auth/requires-recent-login'
            ? isEn
              ? 'Please re-login recently to remove MFA.'
              : 'Silakan login ulang untuk menonaktifkan MFA.'
            : isEn
              ? 'Failed to remove MFA.'
              : 'Gagal menonaktifkan MFA.',
      });
    } finally {
      setMfaBusy(false);
    }
  };
  const [statusMsg, setStatusMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(userProfile.name || '');
    setProvinceCode(userProfile.provinceCode || '');
    setRegencyCode(userProfile.regencyCode || '');
    setDistrictCode(userProfile.districtCode || '');
    setVillageCode(userProfile.villageCode || '');
    setEditingRegion(false);
    setStatusMsg(null);
  }, [open, userProfile]);

  useEffect(() => {
    if (!open || !editingRegion || provinces.length > 0) return;
    fetch('/api/wilayah/provinces')
      .then((res) => res.json())
      .then((data) => setProvinces(data.data || []))
      .catch(() => {});
  }, [open, editingRegion, provinces.length]);

  useEffect(() => {
    if (!editingRegion || !provinceCode) {
      setRegencies([]);
      return;
    }
    fetch(`/api/wilayah/regencies/${provinceCode}`)
      .then((res) => res.json())
      .then((data) => setRegencies(data.data || []))
      .catch(() => {});
  }, [editingRegion, provinceCode]);

  useEffect(() => {
    if (!editingRegion || !regencyCode) {
      setDistricts([]);
      return;
    }
    fetch(`/api/wilayah/districts/${regencyCode}`)
      .then((res) => res.json())
      .then((data) => setDistricts(data.data || []))
      .catch(() => {});
  }, [editingRegion, regencyCode]);

  useEffect(() => {
    if (!editingRegion || !districtCode) {
      setVillages([]);
      return;
    }
    fetch(`/api/wilayah/villages/${districtCode}`)
      .then((res) => res.json())
      .then((data) => setVillages(data.data || []))
      .catch(() => {});
  }, [editingRegion, districtCode]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setStatusMsg({ tone: 'error', text: isEn ? 'Name cannot be empty.' : 'Nama tidak boleh kosong.' });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const updates: Record<string, unknown> = {
        name: name.trim(),
      };

      if (editingRegion && provinceCode) {
        const provName = provinces.find((p) => p.code === provinceCode)?.name || userProfile.province || '';
        const regName = regencies.find((r) => r.code === regencyCode)?.name || '';
        const distName = districts.find((d) => d.code === districtCode)?.name || '';
        const villName = villages.find((v) => v.code === villageCode)?.name || '';
        updates.province = provName;
        updates.provinceCode = provinceCode;
        updates.regency = regName;
        updates.regencyCode = regencyCode;
        updates.district = distName;
        updates.districtCode = districtCode;
        updates.village = villName;
        updates.villageCode = villageCode;
      }

      await updateDoc(doc(db, 'users', user.uid), updates);

      // Keep sanitized public nakesDirectory in sync for verified clinicians
      if (userProfile.role === 'nakes' && userProfile.isVerified) {
        await setDoc(
          doc(db, 'nakesDirectory', user.uid),
          buildNakesDirectoryPayload(
            {
              ...userProfile,
              ...(updates as Partial<UserProfile>),
              uid: user.uid,
            },
            { isVerified: true, lastActive: serverTimestamp() },
          ),
          { merge: true },
        ).catch(() => {});
      }

      setEditingRegion(false);
      setStatusMsg({
        tone: 'success',
        text: isEn ? 'Account profile updated.' : 'Profil akun berhasil diperbarui.',
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'error',
        text: err?.message || (isEn ? 'Failed to update account.' : 'Gagal menyimpan perubahan akun.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!user.email) return;
    setSendingReset(true);
    setStatusMsg(null);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setStatusMsg({
        tone: 'success',
        text: isEn
          ? `Password reset link sent to ${user.email}.`
          : `Tautan ubah/reset kata sandi telah dikirim ke ${user.email}.`,
      });
    } catch (err: any) {
      setStatusMsg({
        tone: 'error',
        text: err?.message || (isEn ? 'Failed to send password reset email.' : 'Gagal mengirim email reset kata sandi.'),
      });
    } finally {
      setSendingReset(false);
    }
  };

  const currentRegionText = [userProfile.village, userProfile.district, userProfile.regency, userProfile.province]
    .filter(Boolean)
    .join(', ');

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      mobileVariant="sheet"
      maxWidthClass="sm:max-w-lg"
      title={isEn ? 'Account Settings' : 'Pengaturan Akun'}
      description={
        isEn
          ? 'Manage your profile name, domicile region, password, and linked sign-in methods.'
          : 'Kelola nama tampilan, wilayah domisili, kata sandi, dan metode login tertaut.'
      }
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
          <UserCog className="w-5 h-5" aria-hidden="true" />
        </div>
      }
    >
      <div className="space-y-5">
        {statusMsg && <LiveStatusBanner tone={statusMsg.tone}>{statusMsg.text}</LiveStatusBanner>}

        {/* Account Summary Pill */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Email</p>
            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.email}</p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200 dark:border-teal-800 shrink-0">
            {userProfile.role === 'orang_tua'
              ? isEn ? 'Parent' : 'Orang Tua'
              : userProfile.role === 'nakes'
                ? 'Nakes'
                : 'Admin'}
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <FormField label={isEn ? 'Full Name' : 'Nama Lengkap'} required>
            {(props) => (
              <input
                {...props}
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          {/* Domicile Region Section */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <MapPin className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
                <span>{isEn ? 'Domicile Region' : 'Wilayah Domisili'}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditingRegion((v) => !v)}
                className="text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:underline cursor-pointer"
              >
                {editingRegion
                  ? isEn ? 'Keep Current' : 'Batal Ubah'
                  : isEn ? 'Change Region' : 'Ubah Wilayah'}
              </button>
            </div>

            {!editingRegion ? (
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {currentRegionText || (isEn ? 'No region specified yet.' : 'Wilayah domisili belum dilengkapi.')}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  aria-label={isEn ? 'Province' : 'Provinsi'}
                  value={provinceCode}
                  onChange={(e) => {
                    setProvinceCode(e.target.value);
                    setRegencyCode('');
                    setDistrictCode('');
                    setVillageCode('');
                  }}
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="">{isEn ? 'Select Province...' : 'Pilih Provinsi...'}</option>
                  {provinces.map((p) => (
                    <option key={p.code} value={p.code}>{p.name}</option>
                  ))}
                </select>
                <select
                  aria-label={isEn ? 'Regency / City' : 'Kabupaten / Kota'}
                  value={regencyCode}
                  disabled={!provinceCode}
                  onChange={(e) => {
                    setRegencyCode(e.target.value);
                    setDistrictCode('');
                    setVillageCode('');
                  }}
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="">{isEn ? 'Select Regency...' : 'Pilih Kab/Kota...'}</option>
                  {regencies.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </select>
                <select
                  aria-label={isEn ? 'District' : 'Kecamatan'}
                  value={districtCode}
                  disabled={!regencyCode}
                  onChange={(e) => {
                    setDistrictCode(e.target.value);
                    setVillageCode('');
                  }}
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="">{isEn ? 'Select District...' : 'Pilih Kecamatan...'}</option>
                  {districts.map((d) => (
                    <option key={d.code} value={d.code}>{d.name}</option>
                  ))}
                </select>
                <select
                  aria-label={isEn ? 'Village' : 'Kelurahan / Desa'}
                  value={villageCode}
                  disabled={!districtCode}
                  onChange={(e) => setVillageCode(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="">{isEn ? 'Select Village...' : 'Pilih Kelurahan/Desa...'}</option>
                  {villages.map((v) => (
                    <option key={v.code} value={v.code}>{v.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-12 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
            <span>{saving ? (isEn ? 'Saving...' : 'Menyimpan...') : (isEn ? 'Save Profile Changes' : 'Simpan Perubahan Profil')}</span>
          </button>
        </form>

        {/* Security & Sign-in Methods */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isEn ? 'Security & Linked Accounts' : 'Keamanan & Tautan Akun'}
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => void handleSendPasswordReset()}
              disabled={sendingReset || !user.email}
              className="flex-1 min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {sendingReset ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <KeyRound className="w-4 h-4" aria-hidden="true" />}
              <span>{isEn ? 'Reset Password via Email' : 'Ubah / Reset Kata Sandi'}</span>
            </button>

            {googleLinked ? (
              <div className="flex-1 min-h-11 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center justify-center gap-2">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? 'Google Linked' : 'Google Terhubung'}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={onLinkGoogle}
                disabled={linkingGoogle}
                className="flex-1 min-h-11 px-4 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 hover:bg-teal-100/70 text-xs sm:text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {linkingGoogle ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Link2 className="w-4 h-4" aria-hidden="true" />}
                <span>{isEn ? 'Link Google Account' : 'Hubungkan Google'}</span>
              </button>
            )}
          </div>
          {googleLinkMessage && (
            <p role="status" className="text-xs text-slate-600 dark:text-slate-300">{googleLinkMessage}</p>
          )}

          {/* Email Verification Status (#24) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <MailCheck className={emailVerifiedState ? 'w-4 h-4 text-emerald-600 shrink-0' : 'w-4 h-4 text-amber-600 shrink-0'} aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  {emailVerifiedState
                    ? isEn
                      ? 'Email Verified'
                      : 'Email Terverifikasi'
                    : isEn
                      ? 'Email Not Verified'
                      : 'Email Belum Diverifikasi'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
              </div>
            </div>
            {!emailVerifiedState && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={sendingVerify}
                  onClick={() => void handleSendEmailVerify()}
                  className="min-h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {sendingVerify ? (isEn ? 'Sending...' : 'Mengirim...') : isEn ? 'Send Verification' : 'Kirim Verifikasi'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleRefreshEmailVerify()}
                  title={isEn ? 'Refresh status' : 'Cek ulang status'}
                  className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* MFA TOTP Enrollment (Recommended for Admin & Verified Accounts - #24) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <span>{isEn ? 'Two-Factor Authentication (TOTP MFA)' : 'Keamanan 2 Langkah (MFA TOTP)'}</span>
                    {userProfile.role === 'admin' && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                        {isEn ? 'Recommended for Admin' : 'Wajib Disarankan Admin'}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {enrolledMfaCount > 0
                      ? isEn
                        ? 'Active — protected with Authenticator App'
                        : 'Aktif — terlindungi aplikasi Authenticator'
                      : isEn
                        ? 'Protect sign-in with Google Authenticator / Authy'
                        : 'Lindungi akun dengan kode 6 digit Google Authenticator / Authy'}
                  </p>
                </div>
              </div>

              {enrolledMfaCount > 0 ? (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleDisableTotp()}
                  className="min-h-9 px-3 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 font-bold cursor-pointer disabled:opacity-60"
                >
                  {isEn ? 'Disable MFA' : 'Nonaktifkan'}
                </button>
              ) : !totpSecret ? (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => void handleStartTotpEnrollment()}
                  className="min-h-9 px-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {mfaBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isEn ? 'Enable TOTP' : 'Aktifkan MFA'}</span>
                </button>
              ) : null}
            </div>

            {totpSecret && (
              <form onSubmit={handleFinishTotpEnrollment} className="pt-2.5 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isEn
                    ? 'Add this setup key manually in Google Authenticator or Authy, then enter the 6-digit code below:'
                    : 'Tambahkan kunci rahasia berikut ke Google Authenticator / Authy (atau salin tautan otpauth), lalu masukkan kode 6 digit di bawah:'}
                </p>
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  <code className="flex-1 font-mono text-xs font-bold text-slate-900 dark:text-white break-all">
                    {totpSecret.secretKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(totpSecret.secretKey);
                      setStatusMsg({ tone: 'info', text: isEn ? 'Secret key copied.' : 'Kunci rahasia disalin.' });
                    }}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 cursor-pointer"
                    title={isEn ? 'Copy secret key' : 'Salin kunci'}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                {totpUri && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(totpUri);
                      setStatusMsg({ tone: 'info', text: isEn ? 'otpauth URI copied.' : 'Tautan otpauth disalin.' });
                    }}
                    className="text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4] hover:underline cursor-pointer"
                  >
                    {isEn ? 'Copy full otpauth:// URI' : 'Salin tautan otpauth:// lengkap'}
                  </button>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="flex-1 min-h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm tracking-widest text-center"
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy || totpCode.length !== 6}
                    className="min-h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Confirm' : 'Konfirmasi'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </ModalSheet>
  );
}
