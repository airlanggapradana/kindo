import React, { useEffect, useState } from 'react';
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { CheckCircle2, FileWarning, LifeBuoy, Loader2, Send, X } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  DataRequest,
  DataRequestType,
  SupportTicket,
  SupportTicketCategory,
  UserProfile,
} from '../types';
import { useLanguage } from '../contexts/LanguageContext';

interface SupportModalProps {
  open: boolean;
  userProfile: UserProfile;
  onClose: () => void;
}

export default function SupportModal({ open, userProfile, onClose }: SupportModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [tab, setTab] = useState<'ticket' | 'pdp'>('ticket');
  const [category, setCategory] = useState<SupportTicketCategory>('technical');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [reportedExcerpt, setReportedExcerpt] = useState('');

  const [pdpType, setPdpType] = useState<DataRequestType>('export');
  const [pdpReason, setPdpReason] = useState('');

  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [myRequests, setMyRequests] = useState<DataRequest[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMine = async () => {
    const [tSnap, rSnap] = await Promise.all([
      getDocs(query(collection(db, 'supportTickets'), where('userId', '==', userProfile.uid))).catch(() => null),
      getDocs(query(collection(db, 'dataRequests'), where('userId', '==', userProfile.uid))).catch(() => null),
    ]);
    setMyTickets((tSnap?.docs || []).map((d) => ({ id: d.id, ...d.data() }) as SupportTicket));
    setMyRequests((rSnap?.docs || []).map((d) => ({ id: d.id, ...d.data() }) as DataRequest));
  };

  useEffect(() => {
    if (open) {
      setSuccessMsg(null);
      setErrorMsg(null);
      loadMine();
    }
  }, [open]);

  if (!open) return null;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: userProfile.uid,
        userEmail: userProfile.email,
        userName: userProfile.name || '',
        userRole: userProfile.role,
        category,
        subject: subject.trim(),
        message: message.trim(),
        ...(category === 'abuse' && reportedExcerpt.trim()
          ? { reportedMessageExcerpt: reportedExcerpt.trim() }
          : {}),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      setSubject('');
      setMessage('');
      setReportedExcerpt('');
      setSuccessMsg(isEn ? 'Support ticket submitted.' : 'Laporan / saran berhasil dikirim ke Admin.');
      await loadMine();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengirim tiket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPdp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const dueDate = new Date(Date.now() + 14 * 86_400_000).toISOString();
      await addDoc(collection(db, 'dataRequests'), {
        userId: userProfile.uid,
        userEmail: userProfile.email,
        userName: userProfile.name || '',
        type: pdpType,
        reason: pdpReason.trim(),
        status: 'pending',
        dueDate,
        createdAt: serverTimestamp(),
      });
      setPdpReason('');
      setSuccessMsg(isEn ? 'Data privacy request submitted.' : 'Permintaan hak data UU PDP berhasil diajukan.');
      await loadMine();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengajukan permintaan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-[28px] p-6 max-w-lg w-full shadow-2xl border border-slate-200 dark:border-slate-800 relative max-h-[90vh] overflow-y-auto space-y-4">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          {isEn ? 'Help & Data Privacy' : 'Bantuan & Hak Privasi Data'}
        </h3>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('ticket')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'ticket' ? 'bg-[#263c32] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" /> {isEn ? 'Report / Feedback' : 'Laporkan Masalah / Saran'}
          </button>
          <button
            type="button"
            onClick={() => setTab('pdp')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'pdp' ? 'bg-[#263c32] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileWarning className="w-3.5 h-3.5" /> {isEn ? 'My Data Rights (PDP)' : 'Hak Data (UU PDP)'}
          </button>
        </div>

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {tab === 'ticket' ? (
          <>
            <form onSubmit={handleSubmitTicket} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                >
                  <option value="technical">Kendala Teknis</option>
                  <option value="account">Akun & Login</option>
                  <option value="verification">Verifikasi Nakes</option>
                  <option value="content">Konten & Edukasi</option>
                  <option value="abuse">Laporkan Penyalahgunaan Percakapan</option>
                  <option value="other">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200">Subjek</label>
                <input
                  required
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ringkasan masalah atau saran Anda..."
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200">Pesan</label>
                <textarea
                  required
                  rows={3}
                  maxLength={3000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Jelaskan detail kendala atau masukan Anda..."
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                />
              </div>
              {category === 'abuse' && (
                <div>
                  <label className="font-bold text-rose-700 dark:text-rose-300">
                    Kutipan Pesan yang Dilaporkan (Dengan persetujuan Anda untuk ditinjau Admin)
                  </label>
                  <textarea
                    rows={2}
                    value={reportedExcerpt}
                    onChange={(e) => setReportedExcerpt(e.target.value)}
                    placeholder="Salin pesan yang ingin dilaporkan..."
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-rose-50/50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 dark:text-white"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Kirim Laporan
              </button>
            </form>

            {myTickets.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <p className="font-bold text-slate-600 dark:text-slate-300">Tiket Saya ({myTickets.length})</p>
                {myTickets.slice(0, 5).map((tk) => (
                  <div key={tk.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <div className="flex justify-between font-bold text-slate-800 dark:text-slate-200">
                      <span>{tk.subject}</span>
                      <span className="uppercase text-[10px] text-[#0F766E]">{tk.status}</span>
                    </div>
                    {tk.adminReply && (
                      <p className="text-slate-600 dark:text-slate-300 mt-1">
                        <strong>Balasan Admin:</strong> {tk.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleSubmitPdp} className="space-y-3 text-xs">
              <p className="text-slate-500 leading-relaxed">
                Sesuai UU No. 27 Tahun 2022 (UU PDP), Anda dapat mengajukan permintaan salinan data pribadi, koreksi, atau penghapusan akun beserta data anak.
              </p>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200">Jenis Permintaan</label>
                <select
                  value={pdpType}
                  onChange={(e) => setPdpType(e.target.value as DataRequestType)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                >
                  <option value="export">Ekspor / Salinan Data Pribadi</option>
                  <option value="correction">Permintaan Koreksi Data</option>
                  <option value="deletion">Penghapusan Akun & Seluruh Data</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200">Keterangan Tambahan</label>
                <textarea
                  rows={2}
                  value={pdpReason}
                  onChange={(e) => setPdpReason(e.target.value)}
                  placeholder="Opsional: detail data yang ingin dikoreksi atau alasan..."
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#263c32] hover:bg-[#1b2c24] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Ajukan Permintaan Data
              </button>
            </form>

            {myRequests.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <p className="font-bold text-slate-600 dark:text-slate-300">Riwayat Permintaan ({myRequests.length})</p>
                {myRequests.slice(0, 5).map((r) => (
                  <div key={r.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex justify-between">
                    <span className="font-bold uppercase">{r.type}</span>
                    <span className="text-[#0F766E] font-bold">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
