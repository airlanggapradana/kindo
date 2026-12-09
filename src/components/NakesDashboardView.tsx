import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { UserProfile, ChildProfile, QuestionnaireResult } from '../types';
import { 
  Loader2, Users, Search,
  MessageSquare, ShieldCheck, ShieldAlert, X, Baby, FileText, Calendar
} from 'lucide-react';
import { cn } from '../lib/utils';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../lib/childAge';
import StatusBadge from './domain/StatusBadge';
import NakesPatientDetailModal from './NakesPatientDetailModal';
import ConsultationSchedulePanel from './ConsultationSchedulePanel';
import { useLanguage } from '../contexts/LanguageContext';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
dayjs.locale('id');

interface ChildWithHistory extends ChildProfile {
  history: QuestionnaireResult[];
}

interface ParentData extends UserProfile {
  children: ChildWithHistory[];
}

export default function NakesDashboardView({ 
  userProfile, 
  unreadCountsBySender = {}, 
  onOpenChat 
}: { 
  userProfile: UserProfile, 
  unreadCountsBySender?: Record<string, number>,
  onOpenChat: (parentData: ParentData) => void 
}) {
  const [parents, setParents] = useState<ParentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSection, setActiveSection] = useState<'patients' | 'schedule'>('patients');
  const [selectedPatientDetail, setSelectedPatientDetail] = useState<{
    patient: ParentData;
    childId?: string;
  } | null>(null);

  const { language, t } = useLanguage();
  const isEn = language === 'en';

  useEffect(() => {
    if (!userProfile.isVerified) { setParents([]); setLoading(false); return; }
    let request = 0;
    setLoading(true);
    const usersQ = query(collection(db, 'users'), where('role', '==', 'orang_tua'), where('approvedNakesId', '==', userProfile.uid));
    const unsubscribe = onSnapshot(usersQ, async usersSnap => {
      const requestId = ++request;
      const currentIds = new Set(usersSnap.docs.map(record => record.id));
      setParents(previous => previous.filter(parent => currentIds.has(parent.uid)));
      const parentPromises = usersSnap.docs.map(async (userDoc) => {
        const userData = userDoc.data() as UserProfile;
        const uid = userDoc.id;
        const childrenQ = query(collection(db, 'childProfiles'), where('userId', '==', uid));
        const childrenSnap = await getDocs(childrenQ);
        
        const childrenWithHistoryPromises = childrenSnap.docs.map(async (docSnap) => {
          const childData = { id: docSnap.id, ...docSnap.data() } as ChildProfile;
          
          const historyQ = query(collection(db, 'questionnaireResults'), where('profileId', '==', docSnap.id), where('userId', '==', uid));
          const historySnap = await getDocs(historyQ);
          const historyData = historySnap.docs.map(hDoc => {
            const data = hDoc.data();
            return {
              id: hDoc.id,
              ...data,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : (typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString())
            } as QuestionnaireResult;
          });
          
          historyData.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

          return {
            ...childData,
            history: historyData
          };
        });

        const childrenData = await Promise.all(childrenWithHistoryPromises);

        return {
          ...userData,
          uid,
          children: childrenData
        };
      });

      const loaded = await Promise.allSettled(parentPromises);
      if (request === requestId) {
        setParents(loaded.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
        setLoading(false);
      }
    }, () => {
      request++;
      setParents([]);
      setLoading(false);
    });
    return () => {
      request++;
      unsubscribe();
    };
  }, [userProfile.uid, userProfile.isVerified]);

  // Helper to determine worst status for sorting priority (Penyimpangan top, then Meragukan, then Sesuai)
  const getParentPriorityScore = (parent: ParentData): number => {
    let minScore = 10;
    parent.children.forEach(c => {
      const latest = c.history?.[0];
      if (latest && typeof latest.totalScore === 'number') {
        if (latest.totalScore < minScore) minScore = latest.totalScore;
      }
    });
    return minScore;
  };

  const myPatients = useMemo(() => {
    const list = parents.filter(p => 
      p.email.toLowerCase().includes(searchTerm.toLowerCase()) || 
      p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.children.some(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );

    return list.sort((a, b) => getParentPriorityScore(a) - getParentPriorityScore(b));
  }, [parents, searchTerm]);

  const stats = useMemo(() => {
    let unreadTotal = 0;
    let deviationCount = 0;
    myPatients.forEach(p => {
      if (unreadCountsBySender[p.uid]) {
        unreadTotal += unreadCountsBySender[p.uid];
      }
      p.children.forEach(c => {
        const latest = c.history?.[0];
        if (latest && latest.totalScore < 9) {
          deviationCount += 1;
        }
      });
    });
    return {
      totalPatients: myPatients.length,
      unreadTotal,
      deviationCount
    };
  }, [myPatients, unreadCountsBySender]);

  return (
    <div className="w-full h-full flex flex-col items-center font-sans pb-8">
      <div className="w-full max-w-5xl space-y-6">
        
        {/* Unverified / Rejected / Revoked Account Alert Panel */}
        {!userProfile.isVerified && (
          <div
            role="status"
            className={cn(
              'p-4 sm:p-5 rounded-2xl border flex items-start gap-3 text-sm',
              userProfile.verificationStatus === 'rejected' || userProfile.verificationStatus === 'revoked'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-[#B45309] dark:text-amber-200',
            )}
          >
            <ShieldAlert aria-hidden="true" className={cn('w-5 h-5 shrink-0 mt-0.5', userProfile.verificationStatus === 'rejected' || userProfile.verificationStatus === 'revoked' ? 'text-rose-600' : 'text-amber-600')} />
            <div>
              <span className="font-bold block mb-0.5">
                {userProfile.verificationStatus === 'rejected'
                  ? isEn ? 'SIP Verification Request Rejected' : 'Permohonan Verifikasi SIP Ditolak'
                  : userProfile.verificationStatus === 'revoked'
                    ? isEn ? 'Health Worker Verification Revoked' : 'Verifikasi Tenaga Kesehatan Dicabut'
                    : isEn ? 'Awaiting SIP Verification' : 'Menunggu Verifikasi SIP'}
              </span>
              <p className="leading-relaxed">
                {userProfile.verificationStatus === 'rejected' || userProfile.verificationStatus === 'revoked'
                  ? isEn
                    ? `Administrator note: ${userProfile.rejectionReason || 'Please contact the Administrator via the Help & Privacy menu.'}`
                    : `Alasan dari Administrator: ${userProfile.rejectionReason || 'Silakan hubungi Administrator melalui menu Bantuan & Privasi.'}`
                  : isEn
                    ? 'Your health worker account is under Administrator review. Patient monitoring and follow-up features will unlock once your SIP license is verified.'
                    : 'Akun tenaga kesehatan Anda sedang dalam peninjauan oleh Administrator. Fitur klaim pasien dan tindak lanjut aktif akan terbuka penuh segera setelah nomor SIP Anda diverifikasi.'}
              </p>
            </div>
          </div>
        )}

        <header>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
             <div>
               <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                 {t('nakes.title')}
               </h1>
               <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                 {t('nakes.subtitle')}
               </p>
             </div>
             <div className="flex items-center gap-2">
               {userProfile.isVerified ? (
                 <span className="bg-[#F0FDF4] dark:bg-emerald-950/40 text-[#15803D] dark:text-emerald-300 border border-[#BBF7D0] dark:border-emerald-800/60 text-xs sm:text-sm px-3.5 py-1.5 rounded-full font-bold inline-flex items-center gap-1.5 shadow-2xs">
                   <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" /> {t('nakes.verified')}
                 </span>
               ) : (
                 <span className="bg-[#FFFBEB] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-[#FDE68A] dark:border-amber-800/60 text-xs sm:text-sm px-3.5 py-1.5 rounded-full font-bold inline-flex items-center gap-1.5 shadow-2xs">
                   <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" /> {t('nakes.waiting_verification')}
                 </span>
               )}
             </div>
          </div>

          {/* 3 Header Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
            <div className="bg-white dark:bg-[#111A2B] p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
              <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isEn ? 'Assigned Patients' : 'Total Pasien Dampingan'}
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
                {stats.totalPatients}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111A2B] p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
              <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isEn ? 'Unread Incoming Messages' : 'Pesan Masuk Belum Dibaca'}
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1 flex items-center gap-2">
                <span>{stats.unreadTotal}</span>
                {stats.unreadTotal > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                    {isEn ? 'New' : 'Baru'}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111A2B] p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
              <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isEn ? 'Cases Needing Attention' : 'Kasus Butuh Perhatian Khusus'}
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#B91C1C] dark:text-rose-400 tabular-nums mt-1 flex items-center gap-2">
                <span>{stats.deviationCount}</span>
                {stats.deviationCount > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/50 text-[#B91C1C] dark:text-rose-300 font-bold">
                    {isEn ? 'Attention' : 'Perhatian'}
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="flex items-center gap-1.5 bg-slate-100/90 dark:bg-slate-800/90 p-1 rounded-xl w-full sm:w-max" role="tablist">
               <button
                 type="button"
                 role="tab"
                 aria-selected={activeSection === 'patients'}
                 onClick={() => setActiveSection('patients')}
                 className={cn(
                   'flex-1 sm:flex-none min-h-10 px-4 sm:px-5 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                   activeSection === 'patients'
                     ? 'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] shadow-2xs'
                     : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white',
                 )}
               >
                 <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                 <span>{t('nakes.my_patients')}</span>
                 <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 tabular-nums">({myPatients.length})</span>
               </button>
               <button
                 type="button"
                 role="tab"
                 aria-selected={activeSection === 'schedule'}
                 onClick={() => setActiveSection('schedule')}
                 className={cn(
                   'flex-1 sm:flex-none min-h-10 px-4 sm:px-5 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer',
                   activeSection === 'schedule'
                     ? 'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] shadow-2xs'
                     : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white',
                 )}
               >
                 <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                 <span>{isEn ? 'Schedule & Hours' : 'Jadwal & Jam Praktik'}</span>
               </button>
            </div>

            {activeSection === 'patients' && (
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" aria-hidden="true" />
                <input 
                  type="search" 
                  aria-label={t('nakes.search')}
                  placeholder={t('nakes.search')} 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full min-h-12 pl-10 pr-11 bg-white dark:bg-slate-900 border border-[#7C8BA1] dark:border-[#5B6F92] focus:border-[#0F766E] rounded-xl text-base text-slate-900 dark:text-white outline-none"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {activeSection === 'schedule' ? (
          <div className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-card">
            <ConsultationSchedulePanel currentUser={userProfile} />
          </div>
        ) : loading ? (
          <div role="status" aria-live="polite" className="flex flex-col items-center justify-center py-20 gap-2 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-[#0F766E]" aria-hidden="true" />
            <span className="text-sm">{isEn ? 'Loading patients…' : 'Memuat data pasien…'}</span>
          </div>
        ) : (
          <div className="space-y-4">
             {myPatients.map((parent) => {
               const unreadCount = unreadCountsBySender[parent.uid] || 0;
               return (
                 <article key={parent.uid} className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-card hover:shadow-raised transition-all flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 sm:gap-5">
                   
                   <div className="flex items-start gap-3.5 sm:gap-4 flex-1 min-w-0">
                      <div aria-hidden="true" className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0 border border-[#CCFBF1] dark:border-teal-800/60 font-bold text-base">
                        {parent.name?.charAt(0) || parent.email.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h2 className="font-bold text-slate-900 dark:text-white text-base truncate max-w-full">
                            {parent.name || parent.email.split('@')[0]}
                          </h2>
                          {parent.regency && (
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                              • {parent.regency}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium truncate">
                          {parent.email}
                        </p>
                        
                        <div className="mt-3">
                           {parent.children.length === 0 ? (
                              <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 italic">{t('nakes.no_child_profile')}</span>
                           ) : (
                             <div className="flex flex-wrap gap-2">
                               {parent.children.map(child => {
                                 const latestHistory = child.history?.[0];
                                 const kpspStatus = latestHistory
                                   ? latestHistory.totalScore >= 9
                                     ? 'sesuai'
                                     : latestHistory.totalScore >= 7
                                       ? 'meragukan'
                                       : 'penyimpangan'
                                   : null;

                                 return (
                                   <button 
                                     type="button"
                                     key={child.id}
                                     onClick={() => setSelectedPatientDetail({ patient: parent, childId: child.id })}
                                     title={isEn ? 'Open WHO curve, KPSP & SOAP notes' : 'Buka kurva WHO, rincian KPSP & catatan SOAP'}
                                     className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 hover:border-[#0F766E] hover:bg-[#F0FDFA] dark:hover:bg-teal-950/40 flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer text-left"
                                   >
                                     <Baby className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                                     <span>{child.name}</span>
                                     <span className="text-slate-500 dark:text-slate-400 tabular-nums font-medium">
                                       ({formatChildAgeLabel(computeChildAgeInMonths(child), isEn)})
                                     </span>
                                     {latestHistory && kpspStatus ? (
                                       <div className="flex items-center gap-1.5">
                                         <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular-nums font-extrabold">
                                           {latestHistory.totalScore}/10
                                         </span>
                                         <StatusBadge status={kpspStatus} size="sm" />
                                       </div>
                                     ) : (
                                       <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                         {isEn ? 'Not screened' : 'Belum skrining'}
                                       </span>
                                     )}
                                   </button>
                                 );
                               })}
                             </div>
                           )}
                        </div>
                      </div>
                   </div>

                   <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedPatientDetail({ patient: parent })}
                          className="w-full sm:w-auto min-h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#F0FDFA] dark:hover:bg-teal-950/50 text-slate-800 dark:text-slate-100 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] border border-slate-200 dark:border-slate-700 font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{isEn ? 'Medical Record & SOAP' : 'Rekam Medis & SOAP'}</span>
                        </button>
                        <button 
                          type="button"
                          onClick={() => onOpenChat(parent)}
                          className="w-full sm:w-auto min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-sm transition-all shadow-md flex items-center justify-center gap-2 relative cursor-pointer active:scale-98"
                        >
                          <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t('nakes.chat_parent')}</span>
                          {unreadCount > 0 && (
                            <span className="bg-rose-600 text-white text-xs font-extrabold px-2 py-0.5 rounded-full ring-2 ring-white tabular-nums">
                              {unreadCount > 99 ? '99+' : unreadCount}
                              <span className="sr-only">
                                {isEn ? ' unread messages' : ' pesan belum dibaca'}
                              </span>
                            </span>
                          )}
                        </button>
                   </div>
                 </article>
               );
             })}
             
             {myPatients.length === 0 && (
                <div className="py-16 text-center flex flex-col items-center gap-3 bg-white dark:bg-[#111A2B] rounded-3xl border border-slate-200 dark:border-slate-800 p-8">
                  <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400">
                    <Users className="w-7 h-7" aria-hidden="true" />
                  </div>
                  <div className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {t('nakes.empty_patients')}
                  </div>
                </div>
             )}
          </div>
        )}
      </div>

      <NakesPatientDetailModal
        open={Boolean(selectedPatientDetail)}
        onClose={() => setSelectedPatientDetail(null)}
        nakesProfile={userProfile}
        patient={selectedPatientDetail?.patient || null}
        initialChildId={selectedPatientDetail?.childId}
      />
    </div>
  );
}
