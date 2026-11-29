import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FileWarning,
  LifeBuoy,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { db } from '../../../lib/firebase';
import {
  AgeCategory,
  DataRequest,
  DataRequestStatus,
  EducationContentOverride,
  SupportTicket,
  SupportTicketStatus,
  UserProfile,
} from '../../../types';
import { EDUKASI_CATEGORIES } from '../../../data/edukasiData';
import { QUESTIONS_DATA } from '../../../data/questions';
import { ToastTone } from '../components/AdminToast';
import ConfirmModal from '../components/ConfirmModal';
import { adminApiFetch, formatDateTimeId, writeAdminLog } from '../lib/adminActions';
import { invalidateAdminCountCaches } from '../hooks/useAdminCounts';

type SubTab = 'tickets' | 'pdp' | 'content';

interface GovernanceTabProps {
  userProfile: UserProfile;
  pushToast: (title: string, tone?: ToastTone, description?: string) => void;
  onStatsChanged: () => void;
}

export default function GovernanceTab({ userProfile, pushToast, onStatsChanged }: GovernanceTabProps) {
  const [subTab, setSubTab] = useState<SubTab>('tickets');

  // EF-16: Support Tickets
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketFilter, setTicketFilter] = useState<'all' | SupportTicketStatus>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // EF-15: UU PDP Data Requests & Incident Log
  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [deleteTargetReq, setDeleteTargetReq] = useState<DataRequest | null>(null);
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentAction, setIncidentAction] = useState('');

  // EF-13: Education Content Override & Read-Only KPSP Viewer
  const [eduKey, setEduKey] = useState<'sesuai' | 'meragukan' | 'penyimpangan'>('sesuai');
  const [eduDraft, setEduDraft] = useState<EducationContentOverride | null>(null);
  const [loadingEdu, setLoadingEdu] = useState(false);
  const [kpspAge, setKpspAge] = useState<AgeCategory>('3_bulan');

  const [busy, setBusy] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const snap = await getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc')));
      setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SupportTicket));
    } catch (err: any) {
      pushToast('Gagal memuat tiket bantuan', 'error', err?.message);
    } finally {
      setLoadingTickets(false);
    }
  }, [pushToast]);

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const snap = await getDocs(query(collection(db, 'dataRequests'), orderBy('createdAt', 'desc')));
      setRequests(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as DataRequest));
    } catch (err: any) {
      pushToast('Gagal memuat permintaan data UU PDP', 'error', err?.message);
    } finally {
      setLoadingRequests(false);
    }
  }, [pushToast]);

  const loadEduOverride = useCallback(async (key: 'sesuai' | 'meragukan' | 'penyimpangan') => {
    setLoadingEdu(true);
    try {
      const base = EDUKASI_CATEGORIES[key];
      const snap = await getDoc(doc(db, 'content', key)).catch(() => null);
      if (snap?.exists()) {
        setEduDraft({ id: key, ...snap.data() } as EducationContentOverride);
      } else {
        setEduDraft({
          id: key,
          title: base.title,
          titleEn: base.titleEn,
          summary: base.summary,
          summaryEn: base.summaryEn,
          clinicalMeaning: base.clinicalMeaning,
          clinicalMeaningEn: base.clinicalMeaningEn,
          status: 'draft',
          version: 0,
        });
      }
    } finally {
      setLoadingEdu(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'tickets') loadTickets();
    if (subTab === 'pdp') loadRequests();
    if (subTab === 'content') loadEduOverride(eduKey);
  }, [subTab, eduKey, loadTickets, loadRequests, loadEduOverride]);

  const handleUpdateTicket = async (ticket: SupportTicket, nextStatus: SupportTicketStatus) => {
    if (!ticket.id) return;
    setBusy(true);
    try {
      const reply = (replyDrafts[ticket.id] ?? ticket.adminReply ?? '').trim();
      await updateDoc(doc(db, 'supportTickets', ticket.id), {
        status: nextStatus,
        adminReply: reply,
        ...(reply ? { repliedAt: serverTimestamp() } : {}),
      });
      await writeAdminLog({
        action: 'UPDATE_TICKET',
        adminProfile: userProfile,
        targetUid: ticket.userId,
        targetEmail: ticket.userEmail,
        targetType: 'ticket',
        details: { ticketId: ticket.id, status: nextStatus },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast('Tiket bantuan diperbarui', 'success');
      await loadTickets();
    } catch (err: any) {
      pushToast('Gagal memperbarui tiket', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportUserBundle = async (req: DataRequest) => {
    setBusy(true);
    try {
      const [uSnap, cSnap, rSnap] = await Promise.all([
        getDoc(doc(db, 'users', req.userId)),
        getDocs(query(collection(db, 'childProfiles'), where('userId', '==', req.userId))),
        getDocs(query(collection(db, 'questionnaireResults'), where('userId', '==', req.userId))),
      ]);
      const bundle = {
        exportedAt: new Date().toISOString(),
        requestId: req.id,
        user: uSnap.exists() ? uSnap.data() : null,
        childProfiles: cSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        questionnaireResults: rSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kindo-pdp-export-${req.userId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (req.id) {
        await updateDoc(doc(db, 'dataRequests', req.id), {
          status: 'completed',
          completedAt: serverTimestamp(),
          adminNote: 'Bundel JSON diekspor oleh admin.',
        });
      }
      await writeAdminLog({
        action: 'EXPORT_DATA',
        adminProfile: userProfile,
        targetUid: req.userId,
        targetEmail: req.userEmail,
        targetType: 'data_request',
        details: { requestId: req.id, type: 'pdp_subject_export' },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast('Bundel data subjek UU PDP berhasil diekspor', 'success');
      await loadRequests();
    } catch (err: any) {
      pushToast('Gagal mengekspor data pengguna', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteDeletion = async (reason: string) => {
    if (!deleteTargetReq?.id) return;
    setBusy(true);
    try {
      const res = await adminApiFetch(`/data-requests/${deleteTargetReq.id}/execute`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      if (res.ok) {
        pushToast('Data pengguna & akun Auth berhasil dihapus menyeluruh', 'success');
      } else {
        pushToast(
          'Penghapusan otomatis memerlukan kredensial Admin SDK',
          'warning',
          res.error || 'Tandai status secara manual setelah menghapus dari Firebase Console.',
        );
      }
      setDeleteTargetReq(null);
      invalidateAdminCountCaches();
      onStatsChanged();
      await loadRequests();
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateRequestStatus = async (req: DataRequest, nextStatus: DataRequestStatus) => {
    if (!req.id) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, 'dataRequests', req.id), {
        status: nextStatus,
        ...(nextStatus === 'completed' ? { completedAt: serverTimestamp() } : {}),
      });
      await writeAdminLog({
        action: 'UPDATE_DATA_REQUEST',
        adminProfile: userProfile,
        targetUid: req.userId,
        targetEmail: req.userEmail,
        targetType: 'data_request',
        details: { requestId: req.id, status: nextStatus },
      });
      invalidateAdminCountCaches();
      onStatsChanged();
      pushToast('Status permintaan UU PDP diperbarui', 'success');
      await loadRequests();
    } catch (err: any) {
      pushToast('Gagal memperbarui permintaan', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentDesc.trim() || !incidentAction.trim()) return;
    setBusy(true);
    try {
      await writeAdminLog({
        action: 'LOG_INCIDENT',
        adminProfile: userProfile,
        targetType: 'system',
        details: { description: incidentDesc.trim(), mitigation: incidentAction.trim() },
      });
      setIncidentDesc('');
      setIncidentAction('');
      pushToast('Insiden keamanan data tercatat di Audit Log', 'warning');
    } catch (err: any) {
      pushToast('Gagal mencatat insiden', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdu = async (publish: boolean) => {
    if (!eduDraft) return;
    setBusy(true);
    try {
      const nextVersion = (eduDraft.version || 0) + 1;
      await setDoc(doc(db, 'content', eduDraft.id), {
        ...eduDraft,
        status: publish ? 'published' : 'draft',
        version: nextVersion,
        updatedAt: serverTimestamp(),
        updatedBy: userProfile.uid,
      });
      await writeAdminLog({
        action: 'UPDATE_CONTENT',
        adminProfile: userProfile,
        targetType: 'content',
        details: { category: eduDraft.id, status: publish ? 'published' : 'draft', version: nextVersion },
      });
      pushToast(publish ? 'Konten edukasi diterbitkan ke aplikasi' : 'Draft konten disimpan', 'success');
      await loadEduOverride(eduDraft.id);
    } catch (err: any) {
      pushToast('Gagal menyimpan konten edukasi', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetEdu = async () => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'content', eduKey));
      await writeAdminLog({
        action: 'UPDATE_CONTENT',
        adminProfile: userProfile,
        targetType: 'content',
        details: { category: eduKey, resetToDefault: true },
      });
      pushToast('Konten dikembalikan ke bawaan aplikasi', 'info');
      await loadEduOverride(eduKey);
    } catch (err: any) {
      pushToast('Gagal mereset konten', 'error', err?.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'tickets' as SubTab, label: 'Kotak Masuk Bantuan (EF-16)', icon: LifeBuoy },
          { key: 'pdp' as SubTab, label: 'Kepatuhan UU PDP (EF-15)', icon: FileWarning },
          { key: 'content' as SubTab, label: 'Konten Edukasi & KPSP (EF-13)', icon: BookOpen },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === key
                ? 'bg-[#263c32] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* EF-16: Support Tickets */}
      {subTab === 'tickets' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex gap-1.5">
              {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    ticketFilter === st ? 'bg-[#0F766E] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 'all' ? 'Semua' : st}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={loadTickets}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loadingTickets ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {loadingTickets ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-[#0F766E]" />
            </div>
          ) : (
            <div className="space-y-3">
              {tickets
                .filter((tk) => ticketFilter === 'all' || tk.status === ticketFilter)
                .map((tk) => (
                  <div
                    key={tk.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 mr-2">
                          {tk.category}
                        </span>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{tk.subject}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">{formatDateTimeId(tk.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{tk.message}</p>
                    {tk.reportedMessageExcerpt && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
                        <strong>Kutipan Pesan Dilaporkan:</strong> &ldquo;{tk.reportedMessageExcerpt}&rdquo;
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Pelapor: {tk.userName || tk.userEmail} ({tk.userRole})
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={replyDrafts[tk.id!] ?? tk.adminReply ?? ''}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [tk.id!]: e.target.value }))}
                        placeholder="Tulis balasan admin..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateTicket(tk, 'in_progress')}
                        className="px-3 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
                      >
                        Diproses
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleUpdateTicket(tk, 'resolved')}
                        className="px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" /> Selesaikan
                      </button>
                    </div>
                  </div>
                ))}
              {tickets.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-8">Belum ada tiket bantuan dari pengguna.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* EF-15: UU PDP Compliance */}
      {subTab === 'pdp' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Antrean Permintaan Hak Subjek Data (UU PDP)</h3>
                <p className="text-xs text-slate-500">Ekspor portabilitas data (JSON), koreksi, dan penghapusan akun beserta data turunannya.</p>
              </div>
              <button
                type="button"
                onClick={loadRequests}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingRequests ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loadingRequests ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#0F766E]" />
              </div>
            ) : requests.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Belum ada permintaan subjek data.</p>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold uppercase px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                          {req.type}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{req.userEmail}</span>
                        <span className="text-slate-500">Status: <strong>{req.status}</strong></span>
                      </div>
                      {req.reason && <p className="text-slate-600 dark:text-slate-300">Alasan: {req.reason}</p>}
                      <p className="text-slate-400">
                        Dibuat: {formatDateTimeId(req.createdAt)} {req.dueDate ? `· Tenggat: ${formatDateTimeId(req.dueDate)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      {req.type === 'export' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleExportUserBundle(req)}
                          className="px-3 py-1.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Ekspor JSON
                        </button>
                      )}
                      {req.type === 'deletion' && req.status !== 'completed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteTargetReq(req)}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Eksekusi Hapus
                        </button>
                      )}
                      {req.status !== 'completed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleUpdateRequestStatus(req, 'completed')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Selesai
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Security Incident Logger */}
          <form
            onSubmit={handleLogIncident}
            className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" /> Catatan Insiden Keamanan Data
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea
                rows={2}
                required
                value={incidentDesc}
                onChange={(e) => setIncidentDesc(e.target.value)}
                placeholder="Ringkasan insiden keamanan / akses tak sah..."
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
              />
              <textarea
                rows={2}
                required
                value={incidentAction}
                onChange={(e) => setIncidentAction(e.target.value)}
                placeholder="Tindakan mitigasi dan pemberitahuan yang diambil..."
                className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              Simpan ke Audit Log
            </button>
          </form>
        </div>
      )}

      {/* EF-13: Education Content Editor + Read-Only KPSP Bank */}
      {subTab === 'content' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">Editor Konten Edukasi (Override Dinamis)</h3>
                <p className="text-xs text-slate-500">Perubahan yang diterbitkan langsung tampil di modul Edukasi dengan fallback otomatis ke data bawaan.</p>
              </div>
              <div className="flex gap-1.5">
                {(['sesuai', 'meragukan', 'penyimpangan'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setEduKey(k)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                      eduKey === k ? 'bg-[#0F766E] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            {loadingEdu || !eduDraft ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#0F766E]" />
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Status: <strong className="uppercase">{eduDraft.status}</strong> · Versi {eduDraft.version}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleResetEdu}
                    className="inline-flex items-center gap-1 text-rose-600 hover:underline font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset ke Bawaan
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-200">Judul (ID)</label>
                    <input
                      value={eduDraft.title}
                      onChange={(e) => setEduDraft({ ...eduDraft, title: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-200">Title (EN)</label>
                    <input
                      value={eduDraft.titleEn}
                      onChange={(e) => setEduDraft({ ...eduDraft, titleEn: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200">Ringkasan (ID)</label>
                  <textarea
                    rows={2}
                    value={eduDraft.summary}
                    onChange={(e) => setEduDraft({ ...eduDraft, summary: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200">Summary (EN)</label>
                  <textarea
                    rows={2}
                    value={eduDraft.summaryEn}
                    onChange={(e) => setEduDraft({ ...eduDraft, summaryEn: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200">Penjelasan Klinis Kemenkes (ID)</label>
                  <textarea
                    rows={3}
                    value={eduDraft.clinicalMeaning}
                    onChange={(e) => setEduDraft({ ...eduDraft, clinicalMeaning: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveEdu(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Simpan Draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSaveEdu(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Terbitkan Perubahan
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Read-only KPSP Bank Inspector (§9 invariant) */}
          <div className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[28px] p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-slate-400" /> Bank Soal KPSP (Hanya Baca)
                </h3>
                <p className="text-[11px] text-slate-500">Instrumen resmi Kemenkes RI tidak dapat diubah bebas dari UI (§9).</p>
              </div>
              <select
                value={kpspAge}
                onChange={(e) => setKpspAge(e.target.value as AgeCategory)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs dark:text-white"
              >
                {Object.keys(QUESTIONS_DATA).map((age) => (
                  <option key={age} value={age}>{age.replace('_bulan', ' Bulan')}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
              {(QUESTIONS_DATA[kpspAge] || []).map((q, i) => (
                <div key={q.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#0F766E] dark:text-teal-400 mb-1">
                    <span>#{i + 1} · {q.id}</span>
                    <span>{q.kategori}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{q.pertanyaan}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTargetReq)}
        title="Eksekusi Penghapusan Data (UU PDP)"
        description={`Menghapus permanen akun ${deleteTargetReq?.userEmail} beserta profil anak, riwayat skrining, dan pesan terkait. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus Permanen"
        tone="danger"
        requireReason
        loading={busy}
        onCancel={() => setDeleteTargetReq(null)}
        onConfirm={handleExecuteDeletion}
      />
    </div>
  );
}
