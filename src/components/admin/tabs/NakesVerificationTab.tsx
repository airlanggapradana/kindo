import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { deleteApp, initializeApp } from 'firebase/app';
import { createUserWithEmailAndPassword, deleteUser, getAuth, sendPasswordResetEmail, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { auth, db } from '../../../lib/firebase';
import firebaseConfig from '../../../../firebase-applet-config.json';
import { NakesVerificationStatus, UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import { cn } from '../../../lib/utils';
import ConfirmModal from '../components/ConfirmModal';
import {
  adminApiFetch,
  fetchWilayahCached,
  formatDateTimeId,
  formatRelativeDays,
  getNakesEffectiveStatus,
  WilayahItem,
  writeAdminLog,
} from '../lib/adminActions';
import { buildNakesDirectoryPayload } from '../../../lib/nakesDirectory';
import { ToastTone } from '../components/AdminToast';
import { invalidateAdminCountCaches } from '../hooks/useAdminCounts';
import ModalSheet from '../../ui/ModalSheet';
import { MOBILE_INPUT_CLASS } from '../../ui/FormField';

const SIP_VERIFY_URL = (import.meta.env.VITE_SIP_VERIFY_URL as string | undefined) || 'https://satusehat.kemkes.go.id/sdmk';

const REJECTION_PRESETS = [
  'Nomor SIP tidak valid / tidak ditemukan di direktori resmi',
  'Data identitas atau wilayah praktik tidak lengkap',
  'Duplikasi akun tenaga kesehatan',
];

interface NakesVerificationTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
  onStatsChanged: () => void;
}

export default function NakesVerificationTab({
  userProfile,
  pushToast,
  onStatsChanged,
}: NakesVerificationTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [allNakes, setAllNakes] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<NakesVerificationStatus | 'all'>('pending');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [detailNakes, setDetailNakes] = useState<UserProfile | null>(null);
  const [verifierNote, setVerifierNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Confirm modal state for reject / revoke
  const [rejectTarget, setRejectTarget] = useState<UserProfile | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<UserProfile | null>(null);
  const [reassignTargetNakesId, setReassignTargetNakesId] = useState<string>('');

  // Add Nakes form
  const [newName, setNewName] = useState('');
  const [newSIP, setNewSIP] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sendResetAfterAdd, setSendResetAfterAdd] = useState(false);
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedRegency, setSelectedRegency] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedVillage, setSelectedVillage] = useState('');
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [regencies, setRegencies] = useState<WilayahItem[]>([]);
  const [districts, setDistricts] = useState<WilayahItem[]>([]);
  const [villages, setVillages] = useState<WilayahItem[]>([]);
  const [isRegistering, setIsRegistering] = useState(false);

  const loadNakes = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'users'), where('role', '==', 'nakes')));
      const list = snap.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile);
      list.sort((a, b) => formatRelativeDays(b.createdAt) - formatRelativeDays(a.createdAt));
      setAllNakes(list);
    } catch (err: any) {
      pushToast('Gagal memuat daftar Nakes', 'error', err?.message);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadNakes();
    fetchWilayahCached('/api/wilayah/provinces').then(setProvinces).catch(() => {});
  }, [loadNakes]);

  useEffect(() => {
    if (selectedProvince) {
      fetchWilayahCached(`/api/wilayah/regencies/${selectedProvince}`).then(setRegencies).catch(() => {});
    } else {
      setRegencies([]);
    }
    setSelectedRegency('');
    setSelectedDistrict('');
    setSelectedVillage('');
  }, [selectedProvince]);

  useEffect(() => {
    if (selectedRegency) {
      fetchWilayahCached(`/api/wilayah/districts/${selectedRegency}`).then(setDistricts).catch(() => {});
    } else {
      setDistricts([]);
    }
    setSelectedDistrict('');
    setSelectedVillage('');
  }, [selectedRegency]);

  useEffect(() => {
    if (selectedDistrict) {
      fetchWilayahCached(`/api/wilayah/villages/${selectedDistrict}`).then(setVillages).catch(() => {});
    } else {
      setVillages([]);
    }
    setSelectedVillage('');
  }, [selectedDistrict]);

  const counts = useMemo(() => {
    const c = { pending: 0, verified: 0, rejected: 0, revoked: 0 };
    allNakes.forEach((n) => {
      c[getNakesEffectiveStatus(n)] += 1;
    });
    return c;
  }, [allNakes]);

  const filteredNakes = useMemo(() => {
    if (statusFilter === 'all') return allNakes;
    return allNakes.filter((n) => getNakesEffectiveStatus(n) === statusFilter);
  }, [allNakes, statusFilter]);

  const verifiedOthers = useMemo(
    () => allNakes.filter((n) => getNakesEffectiveStatus(n) === 'verified' && n.uid !== revokeTarget?.uid),
    [allNakes, revokeTarget],
  );

  const verifySingle = async (nakes: UserProfile, note?: string) => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', nakes.uid), {
        isVerified: true,
        verificationStatus: 'verified',
        verifiedAt: serverTimestamp(),
        verifiedBy: userProfile.uid,
        rejectionReason: '',
        ...(note !== undefined ? { verificationNote: note } : {}),
      });
      await setDoc(
        doc(db, 'nakesDirectory', nakes.uid),
        buildNakesDirectoryPayload(nakes, { isVerified: true }),
        { merge: true },
      ).catch(() => {});
      await writeAdminLog({
        action: 'VERIFY_NAKES',
        adminProfile: userProfile,
        targetUid: nakes.uid,
        targetEmail: nakes.email,
        targetType: 'user',
        details: { sip: nakes.sip || '-', note: note || '' },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast(`Nakes ${nakes.name || nakes.email} berhasil diverifikasi`, 'success');
      setDetailNakes(null);
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal memverifikasi Nakes', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkVerify = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const targets = allNakes.filter((n) => selectedIds.includes(n.uid));
      const batch = writeBatch(db);
      targets.forEach((n) => {
        batch.update(doc(db, 'users', n.uid), {
          isVerified: true,
          verificationStatus: 'verified',
          verifiedAt: serverTimestamp(),
          verifiedBy: userProfile.uid,
          rejectionReason: '',
        });
        batch.set(
          doc(db, 'nakesDirectory', n.uid),
          buildNakesDirectoryPayload(n, { isVerified: true }),
          { merge: true },
        );
      });
      await batch.commit();
      await Promise.all(
        targets.map((n) =>
          writeAdminLog({
            action: 'VERIFY_NAKES',
            adminProfile: userProfile,
            targetUid: n.uid,
            targetEmail: n.email,
            targetType: 'user',
            details: { bulk: true, sip: n.sip || '-' },
          }),
        ),
      );
      setSelectedIds([]);
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast(`${targets.length} Nakes berhasil diverifikasi sekaligus`, 'success');
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal verifikasi massal', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = async (reason: string) => {
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', rejectTarget.uid), {
        isVerified: false,
        verificationStatus: 'rejected',
        rejectionReason: reason,
        verifiedBy: userProfile.uid,
        verifiedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'nakesDirectory', rejectTarget.uid)).catch(() => {});
      await writeAdminLog({
        action: 'REJECT_NAKES',
        adminProfile: userProfile,
        targetUid: rejectTarget.uid,
        targetEmail: rejectTarget.email,
        targetType: 'user',
        details: { reason, sip: rejectTarget.sip || '-' },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast(`Permohonan ${rejectTarget.name || rejectTarget.email} ditolak`, 'warning');
      setRejectTarget(null);
      setDetailNakes(null);
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal menolak permohonan Nakes', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevoke = async (reason: string) => {
    if (!revokeTarget) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', revokeTarget.uid), {
        isVerified: false,
        verificationStatus: 'revoked',
        rejectionReason: reason,
        verifiedBy: userProfile.uid,
        verifiedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'nakesDirectory', revokeTarget.uid)).catch(() => {});

      // Optional bulk patient reassignment (EF-03 + EF-06)
      let reassignedCount = 0;
      const assignedSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'orang_tua'), where('assignedNakesId', '==', revokeTarget.uid)),
      );
      if (!assignedSnap.empty) {
        const batch = writeBatch(db);
        const nextNakesId = reassignTargetNakesId || null;
        assignedSnap.docs.forEach((pDoc) => {
          batch.update(pDoc.ref, { assignedNakesId: nextNakesId, approvedNakesId: nextNakesId });
        });
        await batch.commit();
        reassignedCount = assignedSnap.size;
      }

      await writeAdminLog({
        action: 'REVOKE_NAKES',
        adminProfile: userProfile,
        targetUid: revokeTarget.uid,
        targetEmail: revokeTarget.email,
        targetType: 'user',
        details: {
          reason,
          reassignedPatients: reassignedCount,
          reassignedTo: reassignTargetNakesId || 'unassigned',
        },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast(
        `Verifikasi ${revokeTarget.name || revokeTarget.email} dicabut`,
        'warning',
        reassignedCount > 0 ? `${reassignedCount} pasien telah dialihkan.` : undefined,
      );
      setRevokeTarget(null);
      setReassignTargetNakesId('');
      setDetailNakes(null);
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal mencabut verifikasi Nakes', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNote = async () => {
    if (!detailNakes) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'users', detailNakes.uid), { verificationNote: verifierNote });
      pushToast('Catatan internal disimpan', 'success');
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal menyimpan catatan', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddNakes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newSIP || !newEmail || !newPassword || !selectedProvince || !selectedRegency || !selectedDistrict || !selectedVillage) {
      pushToast('Lengkapi semua field form pendaftaran Nakes', 'warning');
      return;
    }

    setIsRegistering(true);
    const provName = provinces.find((p) => p.code === selectedProvince)?.name || '';
    const regName = regencies.find((r) => r.code === selectedRegency)?.name || '';
    const distName = districts.find((d) => d.code === selectedDistrict)?.name || '';
    const villName = villages.find((v) => v.code === selectedVillage)?.name || '';

    try {
      // Try atomic server Admin SDK endpoint first (B-5)
      const serverRes = await adminApiFetch<{ uid: string; resetLink?: string }>('/nakes', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          sip: newSIP.trim(),
          email: newEmail.trim(),
          password: newPassword,
          province: provName,
          regency: regName,
          district: distName,
          village: villName,
          provinceCode: selectedProvince,
          regencyCode: selectedRegency,
          districtCode: selectedDistrict,
          villageCode: selectedVillage,
          sendResetLink: sendResetAfterAdd,
        }),
      });

      if (!serverRes.ok) {
        if (serverRes.code !== 'ADMIN_SDK_UNAVAILABLE') {
          throw new Error(serverRes.error || 'Gagal mendaftarkan Nakes.');
        }

        // Safe client fallback with rollback + guaranteed deleteApp() in finally (B-5, B-6)
        const secondaryApp = initializeApp(firebaseConfig, `Secondary-${Date.now()}`);
        const secondaryAuth = getAuth(secondaryApp);
        let createdUser: any = null;
        try {
          const cred = await createUserWithEmailAndPassword(secondaryAuth, newEmail.trim(), newPassword);
          createdUser = cred.user;
          await setDoc(doc(db, 'users', cred.user.uid), {
            uid: cred.user.uid,
            name: newName.trim(),
            sip: newSIP.trim(),
            email: newEmail.trim(),
            role: 'nakes',
            isVerified: true,
            verificationStatus: 'verified',
            verifiedAt: serverTimestamp(),
            verifiedBy: userProfile.uid,
            status: 'active',
            province: provName,
            regency: regName,
            district: distName,
            village: villName,
            provinceCode: selectedProvince,
            regencyCode: selectedRegency,
            districtCode: selectedDistrict,
            villageCode: selectedVillage,
            createdAt: new Date().toISOString(),
          });
          await setDoc(
            doc(db, 'nakesDirectory', cred.user.uid),
            buildNakesDirectoryPayload(
              {
                uid: cred.user.uid,
                name: newName.trim(),
                province: provName,
                regency: regName,
                district: distName,
                village: villName,
              },
              { isVerified: true },
            ),
          ).catch(() => {});
          await writeAdminLog({
            action: 'ADD_NAKES',
            adminProfile: userProfile,
            targetUid: cred.user.uid,
            targetEmail: newEmail.trim(),
            targetType: 'user',
            details: { name: newName.trim(), sip: newSIP.trim(), regency: regName, province: provName },
          });
          if (sendResetAfterAdd) {
            await sendPasswordResetEmail(auth, newEmail.trim()).catch(() => {});
          }
          await signOut(secondaryAuth).catch(() => {});
        } catch (innerErr) {
          if (createdUser) {
            await deleteUser(createdUser).catch(() => {});
          }
          throw innerErr;
        } finally {
          await deleteApp(secondaryApp).catch(() => {});
        }
      }

      setNewName('');
      setNewSIP('');
      setNewEmail('');
      setNewPassword('');
      setSelectedProvince('');
      setSelectedRegency('');
      setSelectedDistrict('');
      setSelectedVillage('');
      setSendResetAfterAdd(false);
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast(t('admin.nakes.add_success'), 'success');
      await loadNakes();
    } catch (err: any) {
      pushToast('Gagal menambahkan Nakes', 'error', err?.message);
    } finally {
      setIsRegistering(false);
    }
  };

  const toggleSelect = (uid: string) => {
    setSelectedIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Verification Queue & Directory */}
      <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-white text-lg">
              {isEn ? 'Health Worker Verification Lifecycle' : 'Siklus Verifikasi Tenaga Kesehatan'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isEn
                ? 'Manual SIP check without document upload (per K-3).'
                : 'Verifikasi manual nomor SIP tanpa unggah dokumen (sesuai K-3).'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={SIP_VERIFY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-teal-300 text-xs sm:text-sm font-bold hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              {isEn ? 'Check SIP Portal' : 'Cek Direktori SIP'}
            </a>
            <button
              type="button"
              onClick={loadNakes}
              className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-2" role="group" aria-label={isEn ? 'Filter by verification status' : 'Filter status verifikasi'}>
            {(
              [
                ['pending', isEn ? 'Pending' : 'Menunggu', counts.pending],
                ['verified', isEn ? 'Verified' : 'Terverifikasi', counts.verified],
                ['rejected', isEn ? 'Rejected' : 'Ditolak', counts.rejected],
                ['revoked', isEn ? 'Revoked' : 'Dicabut', counts.revoked],
                ['all', isEn ? 'All' : 'Semua', allNakes.length],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={statusFilter === key}
                onClick={() => {
                  setStatusFilter(key);
                  setSelectedIds([]);
                }}
                className={cn(
                  'min-h-11 px-3.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer flex items-center gap-1.5',
                  statusFilter === key
                    ? 'bg-[#263c32] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700',
                )}
              >
                {label}
                <span className="px-1.5 py-0.5 rounded-full text-xs bg-black/10 dark:bg-white/10 tabular-nums">{count}</span>
              </button>
            ))}
          </div>

          {statusFilter === 'pending' && selectedIds.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleBulkVerify}
              className="min-h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {t('admin.nakes.bulk_verify', { count: selectedIds.length })}
            </button>
          )}
        </div>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
          </div>
        ) : filteredNakes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-slate-500">
            <CheckCircle2 className="w-11 h-11 text-slate-300 dark:text-slate-700 mb-3" />
            <p className="font-semibold text-sm text-slate-600 dark:text-slate-300">
              {isEn ? 'No health workers in this status.' : 'Tidak ada tenaga kesehatan pada status ini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {filteredNakes.map((nakes) => {
              const effStatus = getNakesEffectiveStatus(nakes);
              const waitDays = formatRelativeDays(nakes.createdAt);
              const overdue = effStatus === 'pending' && waitDays > 3;

              return (
                <div
                  key={nakes.uid}
                  className={cn(
                    'p-4 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                    overdue
                      ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800',
                  )}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {effStatus === 'pending' && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(nakes.uid)}
                        onChange={() => toggleSelect(nakes.uid)}
                        className="mt-1 rounded border-slate-300 accent-[#0F766E] cursor-pointer"
                        aria-label={`Select ${nakes.name || nakes.email}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDetailNakes(nakes);
                        setVerifierNote(nakes.verificationNote || '');
                      }}
                      className="min-w-0 text-left cursor-pointer rounded-xl focus-visible:outline-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {nakes.name || nakes.email}
                        </p>
                        <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                          SIP: {nakes.sip || '-'}
                        </span>
                        {overdue && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full bg-amber-600 text-white">
                            <Clock className="w-3 h-3" aria-hidden="true" /> {waitDays} hari
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">{nakes.email}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {nakes.regency ? `${nakes.regency}, ${nakes.province}` : 'Lokasi belum diisi'}
                        {nakes.createdAt ? ` · Daftar: ${formatDateTimeId(nakes.createdAt)}` : ''}
                      </p>
                      {nakes.rejectionReason && (effStatus === 'rejected' || effStatus === 'revoked') && (
                        <p className="text-xs text-rose-700 dark:text-rose-400 mt-1 font-medium">
                          Alasan: {nakes.rejectionReason}
                        </p>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {effStatus === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => verifySingle(nakes)}
                          className="min-h-11 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          {t('admin.nakes.verify')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setRejectTarget(nakes)}
                          className="min-h-11 px-4 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-950 dark:hover:bg-rose-900 text-rose-800 dark:text-rose-200 text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          {t('admin.nakes.reject')}
                        </button>
                      </>
                    )}
                    {effStatus === 'verified' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRevokeTarget(nakes);
                          setReassignTargetNakesId('');
                        }}
                        className="min-h-11 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-800 dark:text-rose-200 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldOff className="w-4 h-4" aria-hidden="true" />
                        {t('admin.nakes.revoke')}
                      </button>
                    )}
                    {(effStatus === 'rejected' || effStatus === 'revoked') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => verifySingle(nakes)}
                        className="min-h-11 px-4 rounded-xl bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-xs sm:text-sm font-bold cursor-pointer"
                      >
                        {isEn ? 'Re-verify' : 'Verifikasi Ulang'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Nakes Form */}
      <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm">
        <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
          <UserPlus className="w-5 h-5 text-[#0F766E]" />
          <h3 className="font-bold text-slate-900 dark:text-white text-lg">{t('admin.nakes.add_title')}</h3>
        </div>

        <form onSubmit={handleAddNakes} className="space-y-4">
          <div>
            <label htmlFor="add-nakes-name" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {isEn ? 'Full Name' : 'Nama Lengkap'}
            </label>
            <input
              id="add-nakes-name"
              type="text"
              required
              autoComplete="name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="dr. / Bd. Nama Lengkap"
              className={cn('mt-1', MOBILE_INPUT_CLASS)}
            />
          </div>
          <div>
            <label htmlFor="add-nakes-sip" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {isEn ? 'SIP License Number' : 'Nomor SIP'}
            </label>
            <input
              id="add-nakes-sip"
              type="text"
              required
              value={newSIP}
              onChange={(e) => setNewSIP(e.target.value)}
              placeholder="Contoh: 503/SIP/2026/001"
              className={cn('mt-1 font-mono', MOBILE_INPUT_CLASS)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-nakes-email" className="text-xs font-semibold text-slate-700 dark:text-slate-200">Email</label>
              <input
                id="add-nakes-email"
                type="email"
                required
                autoComplete="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nakes@klinik.id"
                className={cn('mt-1', MOBILE_INPUT_CLASS)}
              />
            </div>
            <div>
              <label htmlFor="add-nakes-password" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isEn ? 'Initial Password' : 'Password Awal'}
              </label>
              <input
                id="add-nakes-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isEn ? 'Min 6 characters' : 'Minimal 6 karakter'}
                className={cn('mt-1', MOBILE_INPUT_CLASS)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-nakes-prov" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isEn ? 'Province' : 'Provinsi'}
              </label>
              <select
                id="add-nakes-prov"
                value={selectedProvince}
                onChange={(e) => setSelectedProvince(e.target.value)}
                required
                className={cn('mt-1', MOBILE_INPUT_CLASS)}
              >
                <option value="" disabled>{isEn ? 'Select Province' : 'Pilih Provinsi'}</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="add-nakes-reg" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isEn ? 'Regency/City' : 'Kabupaten/Kota'}
              </label>
              <select
                id="add-nakes-reg"
                value={selectedRegency}
                onChange={(e) => setSelectedRegency(e.target.value)}
                required
                disabled={!regencies.length}
                className={cn('mt-1 disabled:opacity-50', MOBILE_INPUT_CLASS)}
              >
                <option value="" disabled>{isEn ? 'Select Regency/City' : 'Pilih Kab/Kota'}</option>
                {regencies.map((r) => (
                  <option key={r.code} value={r.code}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="add-nakes-dist" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isEn ? 'District' : 'Kecamatan'}
              </label>
              <select
                id="add-nakes-dist"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                required
                disabled={!districts.length}
                className={cn('mt-1 disabled:opacity-50', MOBILE_INPUT_CLASS)}
              >
                <option value="" disabled>{isEn ? 'Select District' : 'Pilih Kecamatan'}</option>
                {districts.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="add-nakes-vil" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isEn ? 'Village' : 'Kelurahan/Desa'}
              </label>
              <select
                id="add-nakes-vil"
                value={selectedVillage}
                onChange={(e) => setSelectedVillage(e.target.value)}
                required
                disabled={!villages.length}
                className={cn('mt-1 disabled:opacity-50', MOBILE_INPUT_CLASS)}
              >
                <option value="" disabled>{isEn ? 'Select Village' : 'Pilih Kelurahan'}</option>
                {villages.map((v) => (
                  <option key={v.code} value={v.code}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300 pt-1 cursor-pointer min-h-11">
            <input
              type="checkbox"
              checked={sendResetAfterAdd}
              onChange={(e) => setSendResetAfterAdd(e.target.checked)}
              className="mt-0.5 w-5 h-5 rounded accent-[#0F766E] shrink-0"
            />
            <span className="leading-relaxed">
              {isEn
                ? 'Send password reset email so Health Worker updates password immediately (B-7)'
                : 'Kirim email reset password agar Nakes segera mengganti kata sandi (B-7)'}
            </span>
          </label>

          <button
            type="submit"
            disabled={isRegistering}
            className="w-full min-h-12 bg-[#263c32] hover:bg-[#1c2e26] disabled:opacity-60 text-white px-4 py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isRegistering ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            {isRegistering ? (isEn ? 'Registering...' : 'Mendaftarkan...') : t('admin.nakes.add_submit')}
          </button>
        </form>
      </div>

      {/* Detail Modal (ModalSheet) */}
      <ModalSheet
        open={Boolean(detailNakes)}
        onClose={() => setDetailNakes(null)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-md"
        title={isEn ? 'Health Worker Details' : 'Detail Tenaga Kesehatan'}
        footer={
          detailNakes ? (
            <div className="flex gap-2.5">
              {getNakesEffectiveStatus(detailNakes) !== 'verified' ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => verifySingle(detailNakes, verifierNote)}
                    className="flex-1 min-h-11 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold cursor-pointer"
                  >
                    Verifikasi
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectTarget(detailNakes)}
                    className="flex-1 min-h-11 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-950 text-rose-800 dark:text-rose-200 text-sm font-bold cursor-pointer"
                  >
                    Tolak
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRevokeTarget(detailNakes)}
                  className="flex-1 min-h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
                >
                  Cabut Verifikasi
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        {detailNakes && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm">
              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500 dark:text-slate-400">Nama Lengkap</p>
                <p className="font-bold text-slate-900 dark:text-white">{detailNakes.name || '-'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500 dark:text-slate-400">Nomor SIP</p>
                <p className="font-bold font-mono text-slate-900 dark:text-white break-all">{detailNakes.sip || '-'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500 dark:text-slate-400">Status</p>
                <p className="font-bold uppercase text-[#0F766E] dark:text-teal-400">{getNakesEffectiveStatus(detailNakes)}</p>
              </div>
              <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500 dark:text-slate-400">Email & Wilayah</p>
                <p className="font-bold text-slate-900 dark:text-white break-all">{detailNakes.email}</p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {[detailNakes.village, detailNakes.district, detailNakes.regency, detailNakes.province].filter(Boolean).join(', ') || '-'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="nakes-verifier-note" className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Catatan Internal Pemeriksa
              </label>
              <textarea
                id="nakes-verifier-note"
                rows={2}
                value={verifierNote}
                onChange={(e) => setVerifierNote(e.target.value)}
                placeholder="Catatan hasil pengecekan SIP..."
                className={MOBILE_INPUT_CLASS}
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveNote}
                className="min-h-11 px-3 rounded-xl text-sm font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
              >
                Simpan Catatan
              </button>
            </div>
          </div>
        )}
      </ModalSheet>

      {/* Reject Modal */}
      <ConfirmModal
        open={Boolean(rejectTarget)}
        title="Tolak Permohonan Nakes"
        description={`Tolak pendaftaran ${rejectTarget?.name || rejectTarget?.email}? Alasan akan terlihat oleh Nakes saat masuk.`}
        confirmLabel="Tolak Permohonan"
        tone="danger"
        requireReason
        reasonPresets={REJECTION_PRESETS}
        loading={busy}
        onCancel={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />

      {/* Revoke Modal with Patient Reassignment */}
      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Cabut Verifikasi Nakes"
        description={`Mencabut verifikasi ${revokeTarget?.name || revokeTarget?.email} akan langsung menghentikan akses klinisnya.`}
        confirmLabel="Cabut Verifikasi"
        tone="danger"
        requireReason
        reasonPresets={['Masa berlaku SIP habis', 'Permintaan pengunduran diri Nakes', 'Pelanggaran ketentuan layanan']}
        loading={busy}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleConfirmRevoke}
        extraContent={
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Alihkan Pasien Terhubung ke Nakes Lain (Opsional)
            </label>
            <select
              value={reassignTargetNakesId}
              onChange={(e) => setReassignTargetNakesId(e.target.value)}
              className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs dark:text-white"
            >
              <option value="">Lepas penugasan (kembalikan ke antrean unassigned)</option>
              {verifiedOthers.map((n) => (
                <option key={n.uid} value={n.uid}>
                  {n.name || n.email} ({n.regency || n.province || 'Wilayah -'})
                </option>
              ))}
            </select>
          </div>
        }
      />
    </div>
  );
}
