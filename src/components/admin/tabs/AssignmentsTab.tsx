import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { ArrowRightLeft, Loader2, RefreshCw, Sparkles, UserCheck, Users } from 'lucide-react';
import { db } from '../../../lib/firebase';
import { UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import { ToastTone } from '../components/AdminToast';
import { formatDateTimeId, formatRelativeDays, writeAdminLog } from '../lib/adminActions';
import ResponsiveTable from '../../ui/ResponsiveTable';

interface AssignmentsTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

export default function AssignmentsTab({ userProfile, pushToast }: AssignmentsTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [nakesList, setNakesList] = useState<UserProfile[]>([]);
  const [parents, setParents] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [selectedParentIds, setSelectedParentIds] = useState<string[]>([]);
  const [bulkNakesId, setBulkNakesId] = useState('');
  const [viewMode, setViewMode] = useState<'unassigned' | 'assigned'>('unassigned');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [nakesSnap, parentsSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('role', '==', 'nakes'), where('isVerified', '==', true))),
        getDocs(query(collection(db, 'users'), where('role', '==', 'orang_tua'))),
      ]);
      setNakesList(nakesSnap.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile));
      setParents(parentsSnap.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile));
    } catch (err: any) {
      pushToast('Gagal memuat data penugasan', 'error', err?.message);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const patientCountByNakes = useMemo(() => {
    const map: Record<string, number> = {};
    nakesList.forEach((n) => (map[n.uid] = 0));
    parents.forEach((p) => {
      if (p.approvedNakesId && map[p.approvedNakesId] !== undefined) {
        map[p.approvedNakesId] += 1;
      }
    });
    return map;
  }, [nakesList, parents]);

  const nakesById = useMemo(() => {
    const m: Record<string, UserProfile> = {};
    nakesList.forEach((n) => (m[n.uid] = n));
    return m;
  }, [nakesList]);

  // Recommend Nakes matching regency -> province -> lowest patient count
  const recommendNakes = useCallback(
    (parent: UserProfile): UserProfile | null => {
      if (nakesList.length === 0) return null;
      const scored = [...nakesList].sort((a, b) => {
        const aReg = parent.regency && a.regency === parent.regency ? 0 : 1;
        const bReg = parent.regency && b.regency === parent.regency ? 0 : 1;
        if (aReg !== bReg) return aReg - bReg;
        const aProv = parent.province && a.province === parent.province ? 0 : 1;
        const bProv = parent.province && b.province === parent.province ? 0 : 1;
        if (aProv !== bProv) return aProv - bProv;
        return (patientCountByNakes[a.uid] || 0) - (patientCountByNakes[b.uid] || 0);
      });
      return scored[0];
    },
    [nakesList, patientCountByNakes],
  );

  const assignSingle = async (parent: UserProfile, targetNakesId: string | null) => {
    setBusy(true);
    try {
      const prevNakesId = parent.assignedNakesId || null;
      await updateDoc(doc(db, 'users', parent.uid), { assignedNakesId: targetNakesId, approvedNakesId: targetNakesId });
      await writeAdminLog({
        action: 'REASSIGN_PATIENT',
        adminProfile: userProfile,
        targetUid: parent.uid,
        targetEmail: parent.email,
        targetType: 'user',
        details: {
          fromNakesId: prevNakesId,
          toNakesId: targetNakesId,
          toNakesName: targetNakesId ? nakesById[targetNakesId]?.name || targetNakesId : 'Unassigned',
        },
      });
      pushToast('Penugasan Nakes berhasil diperbarui', 'success', 'Riwayat chat lama tetap tersimpan; pesan baru mengikuti Nakes terbaru.');
      await loadData();
    } catch (err: any) {
      pushToast('Gagal mengubah penugasan', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const assignBulk = async () => {
    if (selectedParentIds.length === 0 || !bulkNakesId) return;
    setBusy(true);
    try {
      const targets = parents.filter((p) => selectedParentIds.includes(p.uid));
      const batch = writeBatch(db);
      targets.forEach((p) => {
        batch.update(doc(db, 'users', p.uid), { assignedNakesId: bulkNakesId, approvedNakesId: bulkNakesId });
      });
      await batch.commit();
      await Promise.all(
        targets.map((p) =>
          writeAdminLog({
            action: 'REASSIGN_PATIENT',
            adminProfile: userProfile,
            targetUid: p.uid,
            targetEmail: p.email,
            targetType: 'user',
            details: { bulk: true, fromNakesId: p.assignedNakesId || null, toNakesId: bulkNakesId },
          }),
        ),
      );
      setSelectedParentIds([]);
      setBulkNakesId('');
      pushToast(`${targets.length} orang tua berhasil ditugaskan`, 'success');
      await loadData();
    } catch (err: any) {
      pushToast('Gagal penugasan massal', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const unassignedParents = useMemo(
    () =>
      parents
        .filter((p) => !p.approvedNakesId)
        .sort((a, b) => formatRelativeDays(b.createdAt) - formatRelativeDays(a.createdAt)),
    [parents],
  );

  const assignedParents = useMemo(() => parents.filter((p) => Boolean(p.approvedNakesId)), [parents]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Workload Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.assignments.title')}</h2>
            <p className="text-xs text-slate-500">
              {isEn
                ? 'Workload balance across verified health workers and patient reassignment controls.'
                : 'Pemantauan beban pasien tiap Nakes terverifikasi dan kontrol pengalihan pasien.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            aria-label={isEn ? 'Refresh assignments' : 'Muat ulang penugasan'}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <ResponsiveTable
          ariaLabel={isEn ? 'Verified health worker workload' : 'Tabel beban pasien tenaga kesehatan'}
          mobileCards={
            nakesList.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                {isEn ? 'No verified health workers yet.' : 'Belum ada Nakes terverifikasi.'}
              </p>
            ) : (
              nakesList.map((n) => (
                <article key={n.uid} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{n.name || n.email}</p>
                      <p className="text-xs text-slate-500 font-mono truncate">{n.sip || '-'}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 font-bold text-xs tabular-nums shrink-0">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" /> {patientCountByNakes[n.uid] || 0}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="text-slate-500 dark:text-slate-400">{isEn ? 'Region:' : 'Wilayah:'} </span>
                    {n.regency ? `${n.regency}, ${n.province}` : '-'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Last active:' : 'Aktif terakhir:'} {formatDateTimeId(n.lastActive)}
                  </div>
                </article>
              ))
            )
          }
        >
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                <th scope="col" className="py-2.5 px-3">Tenaga Kesehatan</th>
                <th scope="col" className="py-2.5 px-3">Wilayah</th>
                <th scope="col" className="py-2.5 px-3 text-center">Jumlah Pasien</th>
                <th scope="col" className="py-2.5 px-3">Aktif Terakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {nakesList.map((n) => (
                <tr key={n.uid}>
                  <td className="py-2.5 px-3">
                    <p className="font-bold text-slate-900 dark:text-white">{n.name || n.email}</p>
                    <p className="text-xs text-slate-500 font-mono">{n.sip || '-'}</p>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300">
                    {n.regency ? `${n.regency}, ${n.province}` : '-'}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-300 font-bold text-xs tabular-nums">
                      <Users className="w-3 h-3" aria-hidden="true" /> {patientCountByNakes[n.uid] || 0}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-500">{formatDateTimeId(n.lastActive)}</td>
                </tr>
              ))}
              {nakesList.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                    Belum ada Nakes terverifikasi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ResponsiveTable>
      </div>

      {/* Patient Queue / Reassignment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={isEn ? 'Assignment queue view' : 'Filter antrean penugasan'}>
            <button
              type="button"
              aria-pressed={viewMode === 'unassigned'}
              onClick={() => {
                setViewMode('unassigned');
                setSelectedParentIds([]);
              }}
              className={`min-h-11 px-4 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                viewMode === 'unassigned' ? 'bg-[#263c32] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              Belum Ada Nakes ({unassignedParents.length})
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'assigned'}
              onClick={() => {
                setViewMode('assigned');
                setSelectedParentIds([]);
              }}
              className={`min-h-11 px-4 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                viewMode === 'assigned' ? 'bg-[#263c32] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              Sudah Ditugaskan ({assignedParents.length})
            </button>
          </div>

          {selectedParentIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <select
                aria-label={isEn ? 'Select target health worker' : 'Pilih Nakes tujuan'}
                value={bulkNakesId}
                onChange={(e) => setBulkNakesId(e.target.value)}
                className="flex-1 sm:flex-none min-h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-base sm:text-sm dark:text-white"
              >
                <option value="">Pilih Nakes Tujuan...</option>
                {nakesList.map((n) => (
                  <option key={n.uid} value={n.uid}>
                    {n.name || n.email} ({patientCountByNakes[n.uid] || 0} pasien)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !bulkNakesId}
                onClick={assignBulk}
                className="min-h-11 px-4 rounded-xl bg-[#0F766E] text-white text-xs sm:text-sm font-bold disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
                Tugaskan ({selectedParentIds.length})
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
          {(viewMode === 'unassigned' ? unassignedParents : assignedParents).map((p) => {
            const suggested = viewMode === 'unassigned' ? recommendNakes(p) : null;
            const currentNakes = p.assignedNakesId ? nakesById[p.assignedNakesId] : null;
            return (
              <div
                key={p.uid}
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <input
                    type="checkbox"
                    aria-label={`Pilih ${p.name || p.email}`}
                    checked={selectedParentIds.includes(p.uid)}
                    onChange={() =>
                      setSelectedParentIds((prev) =>
                        prev.includes(p.uid) ? prev.filter((id) => id !== p.uid) : [...prev, p.uid],
                      )
                    }
                    className="mt-1 w-5 h-5 accent-[#0F766E] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{p.name || p.email}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                      {p.email} · {p.regency ? `${p.regency}, ${p.province}` : 'Wilayah belum diisi'}
                    </p>
                    {currentNakes && (
                      <p className="text-xs text-[#0F766E] dark:text-teal-400 font-semibold mt-0.5">
                      {p.approvedNakesId ? 'Nakes saat ini' : 'Penugasan lama belum disetujui'} · {currentNakes.name || currentNakes.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                  {suggested && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => assignSingle(p, suggested.uid)}
                      className="min-h-11 px-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      title="Saran berdasarkan kecocokan wilayah & beban terendah"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Saran: {suggested.name || suggested.email}</span>
                    </button>
                  )}
                  <select
                    aria-label={`Tugaskan Nakes untuk ${p.name || p.email}`}
                    disabled={busy}
                    value={p.approvedNakesId || ''}
                    onChange={(e) => assignSingle(p, e.target.value || null)}
                    className="min-h-11 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-base sm:text-xs dark:text-white"
                  >
                    <option value="">-- Lepas / Belum Ditugaskan --</option>
                    {nakesList.map((n) => (
                      <option key={n.uid} value={n.uid}>
                        {n.name || n.email} ({patientCountByNakes[n.uid] || 0})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
          {(viewMode === 'unassigned' ? unassignedParents : assignedParents).length === 0 && (
            <div className="py-10 text-center text-xs text-slate-500">
              <UserCheck className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              Tidak ada data pada daftar ini.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
