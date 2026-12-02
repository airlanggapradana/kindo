import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { auth, db } from '../../../lib/firebase';
import { AdminLog, UserProfile, UserRole } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import { cn } from '../../../lib/utils';
import ConfirmModal from '../components/ConfirmModal';
import { ToastTone } from '../components/AdminToast';
import {
  ACTION_META,
  adminApiFetch,
  fetchWilayahCached,
  formatDateTimeId,
  getNakesEffectiveStatus,
  WilayahItem,
  writeAdminLog,
} from '../lib/adminActions';
import { invalidateAdminCountCaches } from '../hooks/useAdminCounts';

const PAGE_SIZE = 25;

interface UsersTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
  onStatsChanged: () => void;
}

export default function UsersTab({ userProfile, pushToast, onStatsChanged }: UsersTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Detail modal
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [detailMeta, setDetailMeta] = useState<{
    childCount: number;
    screeningCount: number;
    patientCount: number;
    recentLogs: AdminLog[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Action states
  const [suspendTarget, setSuspendTarget] = useState<UserProfile | null>(null);
  const [busy, setBusy] = useState(false);

  // Edit region modal
  const [editRegionTarget, setEditRegionTarget] = useState<UserProfile | null>(null);
  const [provinces, setProvinces] = useState<WilayahItem[]>([]);
  const [regencies, setRegencies] = useState<WilayahItem[]>([]);
  const [provCode, setProvCode] = useState('');
  const [regCode, setRegCode] = useState('');

  const fetchUsersPage = useCallback(
    async (cursor: DocumentSnapshot | null, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const constraints: any[] = [];
        if (roleFilter !== 'all') {
          constraints.push(where('role', '==', roleFilter));
        }
        constraints.push(limit(PAGE_SIZE));
        if (cursor) {
          constraints.push(startAfter(cursor));
        }

        const snap = await getDocs(query(collection(db, 'users'), ...constraints));
        const items = snap.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile);
        setUsers((prev) => (append ? [...prev, ...items] : items));
        setLastDoc(snap.docs[snap.docs.length - 1] || null);
        setHasMore(snap.docs.length === PAGE_SIZE);
      } catch (err: any) {
        pushToast('Gagal memuat daftar pengguna', 'error', err?.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [roleFilter, pushToast],
  );

  useEffect(() => {
    fetchUsersPage(null, false);
  }, [fetchUsersPage]);

  useEffect(() => {
    if (editRegionTarget && provinces.length === 0) {
      fetchWilayahCached('/api/wilayah/provinces').then(setProvinces).catch(() => {});
    }
  }, [editRegionTarget, provinces.length]);

  useEffect(() => {
    if (provCode) {
      fetchWilayahCached(`/api/wilayah/regencies/${provCode}`).then(setRegencies).catch(() => {});
    } else {
      setRegencies([]);
    }
    setRegCode('');
  }, [provCode]);

  const openDetail = async (u: UserProfile) => {
    setSelectedUser(u);
    setDetailMeta(null);
    setLoadingDetail(true);
    try {
      const [childSnap, screenSnap, patSnap, logSnap] = await Promise.all([
        u.role === 'orang_tua'
          ? getCountFromServer(query(collection(db, 'childProfiles'), where('userId', '==', u.uid))).catch(() => null)
          : Promise.resolve(null),
        u.role === 'orang_tua'
          ? getCountFromServer(query(collection(db, 'questionnaireResults'), where('userId', '==', u.uid))).catch(() => null)
          : Promise.resolve(null),
        u.role === 'nakes'
          ? getCountFromServer(query(collection(db, 'users'), where('role', '==', 'orang_tua'), where('approvedNakesId', '==', u.uid))).catch(() => null)
          : Promise.resolve(null),
        getDocs(query(collection(db, 'adminLogs'), orderBy('timestamp', 'desc'), limit(20))).catch(() => null),
      ]);

      const recentLogs = (logSnap?.docs || [])
        .map((d) => ({ id: d.id, ...d.data() }) as AdminLog)
        .filter((l) => l.targetUid === u.uid || l.targetEmail === u.email)
        .slice(0, 6);

      setDetailMeta({
        childCount: childSnap?.data().count ?? 0,
        screeningCount: screenSnap?.data().count ?? 0,
        patientCount: patSnap?.data().count ?? 0,
        recentLogs,
      });
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleConfirmSuspend = async (reason: string) => {
    if (!suspendTarget) return;
    if (suspendTarget.uid === userProfile.uid || suspendTarget.role === 'admin') {
      pushToast('Akun admin tunggal tidak dapat dinonaktifkan.', 'error');
      setSuspendTarget(null);
      return;
    }

    setBusy(true);
    try {
      const serverRes = await adminApiFetch<{ enforcedInAuth?: boolean }>(`/users/${suspendTarget.uid}/suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });

      if (serverRes.ok) {
        pushToast(`Akun ${suspendTarget.email} dinonaktifkan di Auth & Firestore`, 'warning');
      } else if (serverRes.code === 'ADMIN_SDK_UNAVAILABLE') {
        await updateDoc(doc(db, 'users', suspendTarget.uid), {
          status: 'suspended',
          suspendedReason: reason,
          suspendedAt: serverTimestamp(),
          sessionsRevokedAt: Math.floor(Date.now() / 1000),
        });
        await writeAdminLog({
          action: 'SUSPEND_USER',
          adminProfile: userProfile,
          targetUid: suspendTarget.uid,
          targetEmail: suspendTarget.email,
          targetType: 'user',
          details: { reason, enforcedInAuth: false },
        });
        pushToast(
          `Status ${suspendTarget.email} diset nonaktif di Firestore`,
          'warning',
          'Aktifkan kredensial Admin SDK server agar pencabutan sesi Auth berjalan otomatis.',
        );
      } else {
        throw new Error(serverRes.error);
      }

      setSuspendTarget(null);
      setSelectedUser(null);
      invalidateAdminCountCaches();
      onStatsChanged();
      await fetchUsersPage(null, false);
    } catch (err: any) {
      pushToast('Gagal menonaktifkan akun', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async (u: UserProfile) => {
    setBusy(true);
    try {
      const serverRes = await adminApiFetch(`/users/${u.uid}/reactivate`, { method: 'POST' });
      if (!serverRes.ok) {
        if (serverRes.code !== 'ADMIN_SDK_UNAVAILABLE') throw new Error(serverRes.error);
        await updateDoc(doc(db, 'users', u.uid), {
          status: 'active',
          suspendedReason: '',
          sessionsRevokedAt: Math.floor(Date.now() / 1000),
        });
        await writeAdminLog({
          action: 'REACTIVATE_USER',
          adminProfile: userProfile,
          targetUid: u.uid,
          targetEmail: u.email,
          targetType: 'user',
          details: { enforcedInAuth: false },
        });
      }
      pushToast(`Akun ${u.email} diaktifkan kembali`, 'success');
      setSelectedUser(null);
      await fetchUsersPage(null, false);
    } catch (err: any) {
      pushToast('Gagal mengaktifkan akun', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async (u: UserProfile) => {
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, u.email);
      await writeAdminLog({
        action: 'RESET_PASSWORD',
        adminProfile: userProfile,
        targetUid: u.uid,
        targetEmail: u.email,
        targetType: 'user',
      });
      pushToast(`Email reset kata sandi dikirim ke ${u.email}`, 'success');
    } catch (err: any) {
      pushToast('Gagal mengirim email reset password', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRegionTarget || !provCode || !regCode) return;
    setBusy(true);
    try {
      const province = provinces.find((p) => p.code === provCode)?.name || '';
      const regency = regencies.find((r) => r.code === regCode)?.name || '';
      await updateDoc(doc(db, 'users', editRegionTarget.uid), {
        province,
        regency,
        provinceCode: provCode,
        regencyCode: regCode,
      });
      await writeAdminLog({
        action: 'UPDATE_USER_REGION',
        adminProfile: userProfile,
        targetUid: editRegionTarget.uid,
        targetEmail: editRegionTarget.email,
        targetType: 'user',
        details: { from: `${editRegionTarget.regency || '-'}, ${editRegionTarget.province || '-'}`, to: `${regency}, ${province}` },
      });
      pushToast('Wilayah pengguna diperbarui', 'success');
      setEditRegionTarget(null);
      setSelectedUser(null);
      await fetchUsersPage(null, false);
    } catch (err: any) {
      pushToast('Gagal memperbarui wilayah', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const visibleUsers = users.filter((u) => {
    const isSuspended = u.status === 'suspended';
    if (statusFilter === 'active' && isSuspended) return false;
    if (statusFilter === 'suspended' && !isSuspended) return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.regency || '').toLowerCase().includes(q) ||
      (u.province || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.users.title')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Cursor-paginated directory for all roles. Role escalation is disabled (single admin K-2).'
              : 'Direktori pengguna berpaginasi kursor untuk semua peran. Perubahan peran dinonaktifkan (admin tunggal K-2).'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchUsersPage(null, false)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('admin.refresh')}
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('admin.users.search')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/50"
          />
        </div>
        <div className="md:col-span-3">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as any)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm dark:text-white"
          >
            <option value="all">{isEn ? 'All Roles' : 'Semua Peran'}</option>
            <option value="orang_tua">{isEn ? 'Parents' : 'Orang Tua'}</option>
            <option value="nakes">{isEn ? 'Health Workers' : 'Tenaga Kesehatan'}</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm dark:text-white"
          >
            <option value="all">{isEn ? 'All Status' : 'Semua Status'}</option>
            <option value="active">{isEn ? 'Active' : 'Aktif'}</option>
            <option value="suspended">{isEn ? 'Suspended' : 'Nonaktif'}</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Pengguna</th>
                <th className="py-3 px-3">Peran</th>
                <th className="py-3 px-3">Wilayah</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Aktif Terakhir</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {visibleUsers.map((u) => {
                const isSelfOrAdmin = u.uid === userProfile.uid || u.role === 'admin';
                const suspended = u.status === 'suspended';
                return (
                  <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{u.name || '-'}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={cn(
                          'text-xs font-bold px-2.5 py-1 rounded-full',
                          u.role === 'admin' && 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
                          u.role === 'nakes' && 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300',
                          u.role === 'orang_tua' && 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
                        )}
                      >
                        {u.role}
                      </span>
                      {u.role === 'nakes' && (
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-500">
                          ({getNakesEffectiveStatus(u)})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                      {u.regency ? `${u.regency}, ${u.province}` : u.province || '-'}
                    </td>
                    <td className="py-3 px-3">
                      {suspended ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          <Ban className="w-3 h-3" /> Nonaktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> Aktif
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">{formatDateTimeId(u.lastActive)}</td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(u)}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                          title="Detail"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!isSelfOrAdmin &&
                          (suspended ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReactivate(u)}
                              className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-700 cursor-pointer"
                              title={t('admin.users.reactivate')}
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setSuspendTarget(u)}
                              className="p-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                              title={t('admin.users.suspend')}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {visibleUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => fetchUsersPage(lastDoc, true)}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {t('admin.users.load_more')}
          </button>
        </div>
      )}

      {/* User Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-[28px] p-6 max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedUser.name || selectedUser.email}</h3>
              <p className="text-xs text-slate-500">{selectedUser.email} · {selectedUser.role}</p>
            </div>

            {loadingDetail ? (
              <div className="py-6 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-[#0F766E]" />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 text-xs">
                {selectedUser.role === 'orang_tua' && (
                  <>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-slate-500">Jumlah Anak</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">{detailMeta?.childCount ?? 0}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-slate-500">Total Skrining</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">{detailMeta?.screeningCount ?? 0}</p>
                    </div>
                  </>
                )}
                {selectedUser.role === 'nakes' && (
                  <>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-slate-500">Nomor SIP</p>
                      <p className="font-bold font-mono text-slate-900 dark:text-white">{selectedUser.sip || '-'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                      <p className="text-slate-500">Pasien Terhubung</p>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">{detailMeta?.patientCount ?? 0}</p>
                    </div>
                  </>
                )}
                <div className="col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <p className="text-slate-500">Wilayah</p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {[selectedUser.village, selectedUser.district, selectedUser.regency, selectedUser.province].filter(Boolean).join(', ') || '-'}
                  </p>
                </div>
                {selectedUser.suspendedReason && (
                  <div className="col-span-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300">
                    <p className="font-bold">Alasan Nonaktif:</p>
                    <p>{selectedUser.suspendedReason}</p>
                  </div>
                )}
              </div>
            )}

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSendReset(selectedUser)}
                className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> {t('admin.users.reset_password')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setEditRegionTarget(selectedUser);
                  setProvCode(selectedUser.provinceCode || '');
                }}
                className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" /> {t('admin.users.edit_region')}
              </button>
              {selectedUser.role !== 'admin' && selectedUser.uid !== userProfile.uid && (
                selectedUser.status === 'suspended' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReactivate(selectedUser)}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> {t('admin.users.reactivate')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSuspendTarget(selectedUser)}
                    className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" /> {t('admin.users.suspend')}
                  </button>
                )
              )}
            </div>

            {/* Related Audit Logs */}
            {detailMeta && detailMeta.recentLogs.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Riwayat Aksi Admin Terkait</p>
                {detailMeta.recentLogs.map((l) => (
                  <div key={l.id} className="text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex justify-between gap-2">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {ACTION_META[l.action]?.labelId || l.action}
                    </span>
                    <span className="text-slate-400">{formatDateTimeId(l.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Region Modal */}
      {editRegionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <form
            onSubmit={handleSaveRegion}
            className="bg-white dark:bg-slate-900 rounded-[28px] p-6 max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Ubah Wilayah — {editRegionTarget.name || editRegionTarget.email}
            </h3>
            <div className="space-y-3">
              <select
                required
                value={provCode}
                onChange={(e) => setProvCode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm dark:text-white"
              >
                <option value="" disabled>Pilih Provinsi</option>
                {provinces.map((p) => (
                  <option key={p.code} value={p.code}>{p.name}</option>
                ))}
              </select>
              <select
                required
                value={regCode}
                disabled={!regencies.length}
                onChange={(e) => setRegCode(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm dark:text-white disabled:opacity-50"
              >
                <option value="" disabled>Pilih Kabupaten/Kota</option>
                {regencies.map((r) => (
                  <option key={r.code} value={r.code}>{r.name}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditRegionTarget(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || !provCode || !regCode}
                className="flex-1 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                Simpan Wilayah
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend Confirm Modal */}
      <ConfirmModal
        open={Boolean(suspendTarget)}
        title="Nonaktifkan Akun Pengguna"
        description={`Nonaktifkan akun ${suspendTarget?.email}? Pengguna tidak akan dapat masuk dan sesi aktifnya dicabut.`}
        confirmLabel="Nonaktifkan Akun"
        tone="danger"
        requireReason
        reasonPresets={['Pelanggaran ketentuan layanan', 'Permintaan pengguna', 'Akun duplikat / tidak valid']}
        loading={busy}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={handleConfirmSuspend}
      />
    </div>
  );
}
