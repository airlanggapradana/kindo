import React, { useEffect, useState } from 'react';
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { FileWarning, LifeBuoy, Loader2, Send } from 'lucide-react';
import { db } from '../lib/firebase';
import {
  DataRequest,
  DataRequestType,
  SupportTicket,
  SupportTicketCategory,
  UserProfile,
} from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';
import SegmentedTabs from './ui/SegmentedTabs';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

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
      setErrorMsg(err?.message || (isEn ? 'Failed to submit support ticket.' : 'Gagal mengirim tiket.'));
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
      setErrorMsg(err?.message || (isEn ? 'Failed to submit data request.' : 'Gagal mengajukan permintaan.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      mobileVariant="sheet"
      maxWidthClass="sm:max-w-lg"
      title={isEn ? 'Help & Data Privacy' : 'Bantuan & Hak Privasi Data'}
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
          <LifeBuoy className="w-5 h-5" aria-hidden="true" />
        </div>
      }
    >
      <div className="space-y-4">
        <SegmentedTabs
          mode="tabs"
          ariaLabel={isEn ? 'Support and privacy tabs' : 'Tab bantuan dan privasi data'}
          value={tab}
          onChange={(val) => {
            setTab(val as 'ticket' | 'pdp');
            setSuccessMsg(null);
            setErrorMsg(null);
          }}
          items={[
            { id: 'ticket', label: isEn ? 'Report / Feedback' : 'Laporkan / Saran', icon: LifeBuoy },
            { id: 'pdp', label: isEn ? 'Data Rights (PDP)' : 'Hak Data (UU PDP)', icon: FileWarning },
          ]}
        />

        {successMsg && <LiveStatusBanner tone="success">{successMsg}</LiveStatusBanner>}
        {errorMsg && <LiveStatusBanner tone="error">{errorMsg}</LiveStatusBanner>}

        {tab === 'ticket' ? (
          <>
            <form onSubmit={handleSubmitTicket} className="space-y-4">
              <FormField label={isEn ? 'Category' : 'Kategori'}>
                {(props) => (
                  <select
                    {...props}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                    className={MOBILE_INPUT_CLASS}
                  >
                    <option value="technical">{isEn ? 'Technical Issue' : 'Kendala Teknis'}</option>
                    <option value="account">{isEn ? 'Account & Login' : 'Akun & Login'}</option>
                    <option value="verification">{isEn ? 'Health Worker Verification' : 'Verifikasi Nakes'}</option>
                    <option value="content">{isEn ? 'Content & Education' : 'Konten & Edukasi'}</option>
                    <option value="abuse">{isEn ? 'Report Chat Abuse' : 'Laporkan Penyalahgunaan Percakapan'}</option>
                    <option value="other">{isEn ? 'Other' : 'Lainnya'}</option>
                  </select>
                )}
              </FormField>

              <FormField label={isEn ? 'Subject' : 'Subjek'} required>
                {(props) => (
                  <input
                    {...props}
                    required
                    maxLength={200}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={isEn ? 'Summary of your issue or feedback...' : 'Ringkasan masalah atau saran Anda...'}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>

              <FormField label={isEn ? 'Message' : 'Pesan'} required>
                {(props) => (
                  <textarea
                    {...props}
                    required
                    rows={3}
                    maxLength={3000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={isEn ? 'Describe your issue or suggestion in detail...' : 'Jelaskan detail kendala atau masukan Anda...'}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>

              {category === 'abuse' && (
                <FormField
                  label={
                    <span className="text-rose-700 dark:text-rose-300">
                      {isEn
                        ? 'Reported Message Excerpt (with your consent for Admin review)'
                        : 'Kutipan Pesan yang Dilaporkan (Dengan persetujuan Anda untuk ditinjau Admin)'}
                    </span>
                  }
                >
                  {(props) => (
                    <textarea
                      {...props}
                      rows={2}
                      value={reportedExcerpt}
                      onChange={(e) => setReportedExcerpt(e.target.value)}
                      placeholder={isEn ? 'Paste the message to report...' : 'Salin pesan yang ingin dilaporkan...'}
                      className={MOBILE_INPUT_CLASS}
                    />
                  )}
                </FormField>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-12 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                <span>{isEn ? 'Submit Report' : 'Kirim Laporan'}</span>
              </button>
            </form>

            {myTickets.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-sm">
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  {isEn ? `My Tickets (${myTickets.length})` : `Tiket Saya (${myTickets.length})`}
                </p>
                {myTickets.slice(0, 5).map((tk) => (
                  <div key={tk.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    <div className="flex items-start justify-between gap-2 font-bold text-slate-800 dark:text-slate-100">
                      <span className="break-words">{tk.subject}</span>
                      <span className="uppercase text-xs text-[#0F766E] dark:text-[#5EEAD4] shrink-0">{tk.status}</span>
                    </div>
                    {tk.adminReply && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                        <strong>{isEn ? 'Admin Reply:' : 'Balasan Admin:'}</strong> {tk.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleSubmitPdp} className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isEn
                  ? 'Under Indonesian Law No. 27 of 2022 (UU PDP), you may request a copy of your personal data, data correction, or full deletion of your account and child records.'
                  : 'Sesuai UU No. 27 Tahun 2022 (UU PDP), Anda dapat mengajukan permintaan salinan data pribadi, koreksi, atau penghapusan akun beserta data anak.'}
              </p>

              <FormField label={isEn ? 'Request Type' : 'Jenis Permintaan'}>
                {(props) => (
                  <select
                    {...props}
                    value={pdpType}
                    onChange={(e) => setPdpType(e.target.value as DataRequestType)}
                    className={MOBILE_INPUT_CLASS}
                  >
                    <option value="export">{isEn ? 'Export / Copy of Personal Data' : 'Ekspor / Salinan Data Pribadi'}</option>
                    <option value="correction">{isEn ? 'Data Correction Request' : 'Permintaan Koreksi Data'}</option>
                    <option value="deletion">{isEn ? 'Delete Account & All Data' : 'Penghapusan Akun & Seluruh Data'}</option>
                  </select>
                )}
              </FormField>

              <FormField label={isEn ? 'Additional Notes' : 'Keterangan Tambahan'}>
                {(props) => (
                  <textarea
                    {...props}
                    rows={2}
                    value={pdpReason}
                    onChange={(e) => setPdpReason(e.target.value)}
                    placeholder={isEn ? 'Optional: details on data to correct or reason...' : 'Opsional: detail data yang ingin dikoreksi atau alasan...'}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-12 rounded-xl bg-[#263c32] hover:bg-[#1b2c24] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{isEn ? 'Submit Data Request' : 'Ajukan Permintaan Data'}</span>
              </button>
            </form>

            {myRequests.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-sm">
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  {isEn ? `Request History (${myRequests.length})` : `Riwayat Permintaan (${myRequests.length})`}
                </p>
                {myRequests.slice(0, 5).map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex justify-between gap-2">
                    <span className="font-bold uppercase">{r.type}</span>
                    <span className="text-[#0F766E] dark:text-[#5EEAD4] font-bold">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </ModalSheet>
  );
}
