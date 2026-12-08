import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { sendPasswordResetEmail, type User } from 'firebase/auth';
import { KeyRound, Link2, Loader2, MapPin, Save, ShieldCheck, UserCog } from 'lucide-react';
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
        </div>
      </div>
    </ModalSheet>
  );
}
