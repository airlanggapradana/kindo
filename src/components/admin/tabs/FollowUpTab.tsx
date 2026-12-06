import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { CheckCircle2, Clock, Eye, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { db } from '../../../lib/firebase';
import { ChildProfile, FollowUpCase, FollowUpStatus, QuestionnaireResult, UserProfile } from '../../../types';
import { useLanguage } from '../../../contexts/LanguageContext';
import ModalSheet from '../../ui/ModalSheet';
import { MOBILE_INPUT_CLASS } from '../../ui/FormField';
import { ToastTone } from '../components/AdminToast';
import {
  formatDateTimeId,
  formatRelativeDays,
  getInitials,
  writeAdminLog,
} from '../lib/adminActions';
import DisclaimerNote from '../../domain/DisclaimerNote';

interface HighRiskRow {
  result: QuestionnaireResult & { id: string };
  childInitials: string;
  childAgeMonths?: number;
  regionLabel: string;
  assignedNakesId?: string | null;
  followUp?: FollowUpCase;
  ageDays: number;
}

interface FollowUpTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
}

const STATUS_LABELS: Record<FollowUpStatus, { label: string; badge: string }> = {
  unassigned: { label: 'Belum Ada Nakes', badge: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' },
  assigned_pending: { label: 'Ada Nakes, Belum Konsultasi', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  consulted: { label: 'Sudah Dikonsultasikan', badge: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300' },
  resolved: { label: 'Selesai Ditindaklanjuti', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' },
};

export default function FollowUpTab({ userProfile, pushToast }: FollowUpTabProps) {
  const { t, language } = useLanguage();
  const isEn = language === 'en';

  const [rows, setRows] = useState<HighRiskRow[]>([]);
  const [verifiedNakes, setVerifiedNakes] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | FollowUpStatus>('all');

  // Explicit PII reveal modal (logged to audit log!)
  const [revealedCase, setRevealedCase] = useState<{
    row: HighRiskRow;
    parent: UserProfile | null;
    child: ChildProfile | null;
    note: string;
  } | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [resultsSnap, followUpsSnap, nakesSnap] = await Promise.all([
        getDocs(query(collection(db, 'questionnaireResults'), where('totalScore', '<', 7), orderBy('totalScore', 'asc'), limit(60))),
        getDocs(collection(db, 'followUps')).catch(() => null),
        getDocs(query(collection(db, 'users'), where('role', '==', 'nakes'), where('isVerified', '==', true))),
      ]);

      setVerifiedNakes(nakesSnap.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile));

      const followUpMap: Record<string, FollowUpCase> = {};
      followUpsSnap?.docs.forEach((d) => {
        followUpMap[d.id] = { id: d.id, ...d.data() } as FollowUpCase;
      });

      const results = resultsSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as QuestionnaireResult & { id: string });

      // Fetch minimal metadata per unique parent/child to construct privacy-minimized queue
      const parentIds = Array.from(new Set(results.map((r) => r.userId)));
      const childIds = Array.from(new Set(results.map((r) => r.profileId)));
      const parentMap: Record<string, UserProfile> = {};
      const childMap: Record<string, ChildProfile> = {};

      await Promise.all([
        ...parentIds.map(async (uid) => {
          const snap = await getDoc(doc(db, 'users', uid)).catch(() => null);
          if (snap?.exists()) parentMap[uid] = { ...snap.data(), uid: snap.id } as UserProfile;
        }),
        ...childIds.map(async (cid) => {
          const snap = await getDoc(doc(db, 'childProfiles', cid)).catch(() => null);
          if (snap?.exists()) childMap[cid] = { id: snap.id, ...snap.data() } as ChildProfile;
        }),
      ]);

      const built: HighRiskRow[] = results.map((res) => {
        const parent = parentMap[res.userId];
        const child = childMap[res.profileId];
        const fu = followUpMap[res.id];
        return {
          result: res,
          childInitials: getInitials(child?.name),
          childAgeMonths: child?.ageInMonths,
          regionLabel: parent?.regency ? `${parent.regency}, ${parent.province}` : parent?.province || 'Wilayah -',
          assignedNakesId: parent?.approvedNakesId ?? null,
          followUp: fu,
          ageDays: formatRelativeDays(res.createdAt),
        };
      });

      built.sort((a, b) => b.ageDays - a.ageDays);
      setRows(built);
    } catch (err: any) {
      pushToast('Gagal memuat antrean kasus berisiko', 'error', err?.message);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const effectiveStatus = (row: HighRiskRow): FollowUpStatus => {
    if (row.followUp?.status) return row.followUp.status;
    return row.assignedNakesId ? 'assigned_pending' : 'unassigned';
  };

  const updateFollowUp = async (
    row: HighRiskRow,
    nextStatus: FollowUpStatus,
    note?: string,
    assignNakesId?: string | null,
  ) => {
    setBusyId(row.result.id);
    try {
      const targetNakesId = assignNakesId !== undefined ? assignNakesId : row.assignedNakesId ?? null;
      if (assignNakesId !== undefined && assignNakesId !== row.assignedNakesId) {
        await updateDoc(doc(db, 'users', row.result.userId), { assignedNakesId: targetNakesId, approvedNakesId: targetNakesId });
      }

      await setDoc(
        doc(db, 'followUps', row.result.id),
        {
          resultId: row.result.id,
          userId: row.result.userId,
          profileId: row.result.profileId,
          assignedNakesId: targetNakesId,
          status: nextStatus,
          note: note ?? row.followUp?.note ?? '',
          lastActionAt: serverTimestamp(),
          updatedBy: userProfile.uid,
          ...(nextStatus === 'resolved' ? { resolvedAt: serverTimestamp() } : {}),
        },
        { merge: true },
      );

      await writeAdminLog({
        action: 'UPDATE_FOLLOW_UP',
        adminProfile: userProfile,
        targetUid: row.result.userId,
        targetType: 'case',
        details: { resultId: row.result.id, status: nextStatus, assignedNakesId: targetNakesId, note: note || '' },
      });

      pushToast('Status tindak lanjut kasus diperbarui', 'success');
      setRevealedCase(null);
      await loadQueue();
    } catch (err: any) {
      pushToast('Gagal memperbarui tindak lanjut', 'error', err?.message);
    } finally {
      setBusyId(null);
    }
  };

  const revealCaseDetail = async (row: HighRiskRow) => {
    setBusyId(row.result.id);
    try {
      const [pSnap, cSnap] = await Promise.all([
        getDoc(doc(db, 'users', row.result.userId)),
        getDoc(doc(db, 'childProfiles', row.result.profileId)),
      ]);
      // Mandatory audit log when revealing full case PII (EF-08 privacy rule)
      await writeAdminLog({
        action: 'VIEW_CASE_DETAIL',
        adminProfile: userProfile,
        targetUid: row.result.userId,
        targetEmail: pSnap.exists() ? pSnap.data()?.email : undefined,
        targetType: 'case',
        details: { resultId: row.result.id, score: row.result.totalScore },
      });
      setRevealedCase({
        row,
        parent: pSnap.exists() ? ({ ...pSnap.data(), uid: pSnap.id } as UserProfile) : null,
        child: cSnap.exists() ? ({ id: cSnap.id, ...cSnap.data() } as ChildProfile) : null,
        note: row.followUp?.note || '',
      });
    } catch (err: any) {
      pushToast('Gagal membuka detail kasus', 'error', err?.message);
    } finally {
      setBusyId(null);
    }
  };

  const visibleRows = rows.filter((r) => statusFilter === 'all' || effectiveStatus(r) === statusFilter);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{t('admin.followups.title')}</h2>
            <p className="text-xs text-slate-500">
              {isEn
                ? 'Privacy-minimized queue (initials only). Opening full identity details is recorded in Audit Log.'
                : 'Tampilan minim data pribadi (hanya inisial anak & wilayah). Membuka detail lengkap tercatat di Audit Log.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadQueue}
            aria-label={isEn ? 'Refresh high-risk queue' : 'Muat ulang antrean tindak lanjut'}
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'unassigned', 'assigned_pending', 'consulted', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={`min-h-11 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#263c32] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {st === 'all' ? `Semua (${rows.length})` : STATUS_LABELS[st].label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
            Tidak ada kasus berisiko pada filter ini.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleRows.map((row) => {
              const st = effectiveStatus(row);
              const overdue = st !== 'resolved' && row.ageDays > 7;
              return (
                <div
                  key={row.result.id}
                  className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    overdue
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900'
                      : 'bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-700 dark:text-rose-300 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {row.childInitials}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          Inisial {row.childInitials} · Skor {row.result.totalScore}/10
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          KPSP {row.result.ageCategory.replace('_bulan', ' Bln')}
                        </span>
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${STATUS_LABELS[st].badge}`}>
                          {STATUS_LABELS[st].label}
                        </span>
                        {overdue && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                            <Clock className="w-3 h-3" /> {row.ageDays} hari
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {row.regionLabel} · Skrining: {formatDateTimeId(row.result.createdAt)}
                      </p>
                      {row.followUp?.note && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 italic">Catatan: {row.followUp.note}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={isEn ? `Assign health worker for ${row.childInitials}` : `Tugaskan Nakes untuk inisial ${row.childInitials}`}
                      disabled={busyId === row.result.id}
                      value={row.assignedNakesId || ''}
                      onChange={(e) =>
                        updateFollowUp(
                          row,
                          e.target.value ? (st === 'unassigned' ? 'assigned_pending' : st) : 'unassigned',
                          undefined,
                          e.target.value || null,
                        )
                      }
                      className="min-h-11 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-base sm:text-xs dark:text-white max-w-full"
                    >
                      <option value="">-- Tugaskan Nakes --</option>
                      {verifiedNakes.map((n) => (
                        <option key={n.uid} value={n.uid}>
                          {n.name || n.email}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={isEn ? `Follow-up status for ${row.childInitials}` : `Status tindak lanjut untuk inisial ${row.childInitials}`}
                      disabled={busyId === row.result.id}
                      value={st}
                      onChange={(e) => updateFollowUp(row, e.target.value as FollowUpStatus)}
                      className="min-h-11 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-base sm:text-xs dark:text-white max-w-full"
                    >
                      <option value="unassigned">Belum Ada Nakes</option>
                      <option value="assigned_pending">Ada Nakes, Belum Konsultasi</option>
                      <option value="consulted">Sudah Dikonsultasikan</option>
                      <option value="resolved">Selesai</option>
                    </select>

                    <button
                      type="button"
                      disabled={busyId === row.result.id}
                      onClick={() => revealCaseDetail(row)}
                      className="min-h-11 px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      title="Membuka detail identitas akan dicatat di Audit Log"
                    >
                      <Eye className="w-4 h-4" aria-hidden="true" /> Detail
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <DisclaimerNote />

      {/* Logged Detail Modal (ModalSheet) */}
      <ModalSheet
        open={Boolean(revealedCase)}
        onClose={() => setRevealedCase(null)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-md"
        title={isEn ? 'Case Follow-Up Details' : 'Detail Kasus Tindak Lanjut'}
        headerIcon={<ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
        footer={
          revealedCase ? (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => updateFollowUp(revealedCase.row, effectiveStatus(revealedCase.row), revealedCase.note)}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold cursor-pointer"
              >
                {isEn ? 'Save Note' : 'Simpan Catatan'}
              </button>
              <button
                type="button"
                onClick={() => updateFollowUp(revealedCase.row, 'resolved', revealedCase.note)}
                className="flex-1 min-h-11 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
              >
                {isEn ? 'Mark Resolved' : 'Tandai Selesai'}
              </button>
            </div>
          ) : undefined
        }
      >
        {revealedCase && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-bold bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2 rounded-xl">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'This access has been logged to the Audit Log' : 'Akses detail ini telah dicatat di Audit Log'}</span>
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500">{isEn ? 'Parent' : 'Orang Tua'}</p>
                <p className="font-bold text-slate-900 dark:text-white">{revealedCase.parent?.name || '-'}</p>
                <p className="text-slate-500 break-all">{revealedCase.parent?.email || '-'}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-slate-500">{isEn ? 'Child' : 'Anak'}</p>
                <p className="font-bold text-slate-900 dark:text-white">
                  {revealedCase.child?.name || '-'} ({revealedCase.child?.gender || '-'}, {revealedCase.child?.ageInMonths ?? '-'} bln)
                </p>
                <p className="text-rose-600 font-bold mt-0.5">
                  Skor KPSP {revealedCase.row.result.ageCategory.replace('_bulan', ' Bulan')}: {revealedCase.row.result.totalScore}/10
                </p>
              </div>
            </div>
            <div>
              <label htmlFor="followup-admin-note" className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {isEn ? 'Admin Follow-Up Note' : 'Catatan Tindak Lanjut Admin'}
              </label>
              <textarea
                id="followup-admin-note"
                rows={3}
                value={revealedCase.note}
                onChange={(e) => setRevealedCase({ ...revealedCase, note: e.target.value })}
                placeholder="Contoh: Sudah menghubungi Nakes wilayah untuk tindak lanjut rujukan Puskesmas."
                className={`mt-1 ${MOBILE_INPUT_CLASS} min-h-[88px] py-2.5`}
              />
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
