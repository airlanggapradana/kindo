import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import {
  UserProfile,
  ChildProfile,
  QuestionnaireResult,
  ImmunizationRecord,
  ClinicalSoapNote,
} from '../types';
import {
  Loader2,
  Users,
  Search,
  MessageSquare,
  MessageSquareText,
  ShieldCheck,
  ShieldAlert,
  X,
  Baby,
  FileText,
  Calendar,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Circle,
  ClipboardList,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../lib/childAge';
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
} from '../data/immunizationSchedule';
import {
  DEFAULT_PRACTICE_SCHEDULE,
  isDateMatchingPracticeDays,
} from '../lib/teleconsultation';
import StatusBadge, { getKpspStatusInfo } from './domain/StatusBadge';
import NakesPatientDetailModal from './NakesPatientDetailModal';
import ConsultationSchedulePanel from './ConsultationSchedulePanel';
import NakesRecapPanel from './NakesRecapPanel';
import { useLanguage } from '../contexts/LanguageContext';
import dayjs from 'dayjs';
import 'dayjs/locale/id';
dayjs.locale('id');

interface ChildWithHistory extends ChildProfile {
  history: QuestionnaireResult[];
  immunizations: ImmunizationRecord[];
  soapNotesCount: number;
}

interface ParentData extends UserProfile {
  children: ChildWithHistory[];
}

interface PriorityCaseItem {
  parent: ParentData;
  child: ChildWithHistory;
  latestHistory: QuestionnaireResult;
  score: number;
  ageMonths: number;
}

function getShortVaccineLabel(name: string): string {
  return name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\bPolio Tetes\b/gi, 'Polio')
    .replace(/\bOral Polio\b/gi, 'Polio')
    .trim();
}

function getUpcomingImmunizationLabel(
  child: ChildWithHistory,
  isEn: boolean,
): string {
  const ageMonths = computeChildAgeInMonths(child);
  const recordsByCode = new Map<string, ImmunizationRecord>();
  child.immunizations.forEach((rec) => {
    recordsByCode.set(rec.vaccineCode, rec);
  });

  const dueNow: string[] = [];
  const overdue: string[] = [];
  const upcoming: string[] = [];

  for (const item of IMMUNIZATION_SCHEDULE) {
    const rec = recordsByCode.get(item.code) ?? null;
    const status = evaluateImmunizationStatus(item, ageMonths, rec);
    const shortName = getShortVaccineLabel(isEn ? item.nameEn : item.nameId);
    if (status === 'due_now') dueNow.push(shortName);
    else if (status === 'overdue') overdue.push(shortName);
    else if (status === 'upcoming') upcoming.push(shortName);
  }

  const picked =
    dueNow.length > 0
      ? dueNow.slice(0, 2)
      : overdue.length > 0
        ? overdue.slice(0, 2)
        : upcoming.slice(0, 2);

  if (picked.length === 0) {
    return isEn ? 'Up to date for age' : 'Lengkap sesuai usia';
  }
  return picked.join(' & ');
}

function formatMonitoringDate(
  child: ChildWithHistory,
  regency: string | undefined,
  isEn: boolean,
): string {
  const candidates: number[] = [];

  const latestScreening = child.history?.[0]?.createdAt;
  if (latestScreening) {
    const ts = dayjs(latestScreening).valueOf();
    if (!Number.isNaN(ts)) candidates.push(ts);
  }

  if (Array.isArray(child.growthHistory)) {
    child.growthHistory.forEach((g) => {
      if (g.date) {
        const ts = dayjs(g.date).valueOf();
        if (!Number.isNaN(ts)) candidates.push(ts);
      }
    });
  }

  let datePart = isEn ? 'No data yet' : 'Belum ada data';
  if (candidates.length > 0) {
    const latest = dayjs(Math.max(...candidates)).locale(isEn ? 'en' : 'id');
    const today = dayjs();
    if (latest.isSame(today, 'day')) {
      datePart = isEn ? 'Today' : 'Hari ini';
    } else if (latest.isSame(today.subtract(1, 'day'), 'day')) {
      datePart = isEn ? 'Yesterday' : 'Kemarin';
    } else {
      datePart = latest.format('DD MMM YYYY');
    }
  }

  if (regency) {
    return `${datePart} • ${isEn ? 'Area' : 'Area'} ${regency}`;
  }
  return datePart;
}

function getKpspSummaryLabel(score: number | null, isEn: boolean): string {
  if (score === null) {
    return isEn ? 'Not screened yet' : 'Belum Skrining';
  }
  if (score >= 9) {
    return isEn ? 'Development Appropriate' : 'Perkembangan Sesuai';
  }
  if (score >= 7) {
    return isEn ? 'Needs Stimulation' : 'Meragukan (Perlu Stimulasi)';
  }
  return isEn ? 'Developmental Deviation' : 'Penyimpangan Perkembangan';
}

export default function NakesDashboardView({
  userProfile,
  unreadCountsBySender = {},
  onOpenChat,
}: {
  userProfile: UserProfile;
  unreadCountsBySender?: Record<string, number>;
  onOpenChat: (parentData: ParentData) => void;
}) {
  const [parents, setParents] = useState<ParentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSection, setActiveSection] = useState<'patients' | 'schedule' | 'recap'>('patients');
  const [selectedPatientDetail, setSelectedPatientDetail] = useState<{
    patient: ParentData;
    childId?: string;
  } | null>(null);

  const { language, t } = useLanguage();
  const isEn = language === 'en';

  useEffect(() => {
    if (!userProfile.isVerified) {
      setParents([]);
      setLoading(false);
      return;
    }
    let request = 0;
    setLoading(true);
    const usersQ = query(
      collection(db, 'users'),
      where('role', '==', 'orang_tua'),
      where('approvedNakesId', '==', userProfile.uid),
    );
    const unsubscribe = onSnapshot(
      usersQ,
      async (usersSnap) => {
        const requestId = ++request;
        const currentIds = new Set(usersSnap.docs.map((record) => record.id));
        setParents((previous) => previous.filter((parent) => currentIds.has(parent.uid)));

        const parentPromises = usersSnap.docs.map(async (userDoc) => {
          const userData = userDoc.data() as UserProfile;
          const uid = userDoc.id;
          const childrenQ = query(collection(db, 'childProfiles'), where('userId', '==', uid));
          const childrenSnap = await getDocs(childrenQ);

          const childrenWithHistoryPromises = childrenSnap.docs.map(async (docSnap) => {
            const childData = { id: docSnap.id, ...docSnap.data() } as ChildProfile;

            const [historySnap, immSnap, notesSnap] = await Promise.all([
              getDocs(
                query(
                  collection(db, 'questionnaireResults'),
                  where('profileId', '==', docSnap.id),
                  where('userId', '==', uid),
                ),
              ),
              getDocs(
                query(
                  collection(db, 'childImmunizations'),
                  where('userId', '==', uid),
                  where('profileId', '==', docSnap.id),
                ),
              ).catch(() => null),
              getDocs(
                query(
                  collection(db, 'clinicalNotes'),
                  where('nakesId', '==', userProfile.uid),
                  where('userId', '==', uid),
                  where('profileId', '==', docSnap.id),
                ),
              ).catch(() => null),
            ]);

            const historyData = historySnap.docs.map((hDoc) => {
              const data = hDoc.data();
              return {
                id: hDoc.id,
                ...data,
                createdAt: data.createdAt?.toDate
                  ? data.createdAt.toDate().toISOString()
                  : typeof data.createdAt === 'string'
                    ? data.createdAt
                    : new Date().toISOString(),
              } as QuestionnaireResult;
            });

            historyData.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
            );

            const immunizations = (immSnap?.docs || []).map(
              (d) => ({ id: d.id, ...d.data() }) as ImmunizationRecord,
            );

            const soapNotesCount = (notesSnap?.docs || []).filter(
              (d) => Boolean(d.data() as ClinicalSoapNote),
            ).length;

            return {
              ...childData,
              history: historyData,
              immunizations,
              soapNotesCount,
            };
          });

          const childrenData = await Promise.all(childrenWithHistoryPromises);

          return {
            ...userData,
            uid,
            children: childrenData,
          };
        });

        const loaded = await Promise.allSettled(parentPromises);
        if (request === requestId) {
          setParents(loaded.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])));
          setLoading(false);
        }
      },
      () => {
        request++;
        setParents([]);
        setLoading(false);
      },
    );

    return () => {
      request++;
      unsubscribe();
    };
  }, [userProfile.uid, userProfile.isVerified]);

  const getParentPriorityScore = (parent: ParentData): number => {
    let minScore = 10;
    parent.children.forEach((c) => {
      const latest = c.history?.[0];
      if (latest && typeof latest.totalScore === 'number') {
        if (latest.totalScore < minScore) minScore = latest.totalScore;
      }
    });
    return minScore;
  };

  const myPatients = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    const list = parents.filter(
      (p) =>
        p.email.toLowerCase().includes(keyword) ||
        p.name?.toLowerCase().includes(keyword) ||
        p.children.some((c) => c.name.toLowerCase().includes(keyword)),
    );

    return list.sort((a, b) => getParentPriorityScore(a) - getParentPriorityScore(b));
  }, [parents, searchTerm]);

  const priorityCases = useMemo<PriorityCaseItem[]>(() => {
    const cases: PriorityCaseItem[] = [];
    parents.forEach((parent) => {
      parent.children.forEach((child) => {
        const latest = child.history?.[0];
        if (latest && typeof latest.totalScore === 'number' && latest.totalScore < 9) {
          cases.push({
            parent,
            child,
            latestHistory: latest,
            score: latest.totalScore,
            ageMonths: computeChildAgeInMonths(child),
          });
        }
      });
    });
    return cases.sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return new Date(b.latestHistory.createdAt).getTime() - new Date(a.latestHistory.createdAt).getTime();
    });
  }, [parents]);

  const stats = useMemo(() => {
    let unreadTotal = 0;
    let unreadParents = 0;
    let severeCount = 0;
    let attentionCount = 0;

    parents.forEach((p) => {
      const count = unreadCountsBySender[p.uid] || 0;
      if (count > 0) {
        unreadTotal += count;
        unreadParents += 1;
      }
      p.children.forEach((c) => {
        const latest = c.history?.[0];
        if (latest && latest.totalScore < 9) {
          attentionCount += 1;
          if (latest.totalScore < 7) severeCount += 1;
        }
      });
    });

    return {
      totalPatients: parents.length,
      unreadTotal,
      unreadParents,
      attentionCount,
      severeCount,
    };
  }, [parents, unreadCountsBySender]);

  const practiceSchedule = userProfile.practiceSchedule || DEFAULT_PRACTICE_SCHEDULE;
  const isPracticeTodayActive = useMemo(
    () => isDateMatchingPracticeDays(dayjs().format('YYYY-MM-DD'), practiceSchedule),
    [practiceSchedule],
  );
  const serviceAreaLabel =
    userProfile.regency || userProfile.province || (isEn ? 'Not set' : 'Belum diatur');

  const topPriorityCase = priorityCases[0] ?? null;

  return (
    <div className="w-full h-full flex flex-col font-sans pb-8">
      <div className="w-full space-y-5">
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
            <ShieldAlert
              aria-hidden="true"
              className={cn(
                'w-5 h-5 shrink-0 mt-0.5',
                userProfile.verificationStatus === 'rejected' || userProfile.verificationStatus === 'revoked'
                  ? 'text-rose-600'
                  : 'text-amber-600',
              )}
            />
            <div>
              <span className="font-bold block mb-0.5">
                {userProfile.verificationStatus === 'rejected'
                  ? isEn
                    ? 'SIP Verification Request Rejected'
                    : 'Permohonan Verifikasi SIP Ditolak'
                  : userProfile.verificationStatus === 'revoked'
                    ? isEn
                      ? 'Health Worker Verification Revoked'
                      : 'Verifikasi Tenaga Kesehatan Dicabut'
                    : isEn
                      ? 'Awaiting SIP Verification'
                      : 'Menunggu Verifikasi SIP'}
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

        {/* Header */}
        <header className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                {t('nakes.title')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {t('nakes.subtitle')}
              </p>
            </div>
            <div className="flex items-center flex-wrap gap-2">
              {(userProfile.regency || userProfile.province) && (
                <span className="bg-white dark:bg-[#111A2B] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm px-3.5 py-1.5 rounded-full font-semibold inline-flex items-center gap-1.5 shadow-2xs">
                  <MapPin className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>{userProfile.regency || userProfile.province}</span>
                </span>
              )}
              {userProfile.isVerified ? (
                <span className="bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#0F766E] dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-800/60 text-xs sm:text-sm px-3.5 py-1.5 rounded-full font-bold inline-flex items-center gap-1.5 shadow-2xs">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-emerald-400" aria-hidden="true" />
                  <span>{t('nakes.verified')}</span>
                </span>
              ) : (
                <span className="bg-[#FFFBEB] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-[#FDE68A] dark:border-amber-800/60 text-xs sm:text-sm px-3.5 py-1.5 rounded-full font-bold inline-flex items-center gap-1.5 shadow-2xs">
                  <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
                  <span>{t('nakes.waiting_verification')}</span>
                </span>
              )}
            </div>
          </div>

          {/* 3 Header Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-[#111A2B] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Assigned Patients' : 'Total Pasien Dampingan'}
                </span>
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-[#E6F4F1] dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0"
                >
                  <Users className="w-4.5 h-4.5" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                  {stats.totalPatients}
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 text-right">
                  {isEn
                    ? `${stats.totalPatients} active ${stats.totalPatients === 1 ? 'family' : 'families'}`
                    : `${stats.totalPatients} keluarga aktif`}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111A2B] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Unread Incoming Messages' : 'Pesan Masuk Belum Dibaca'}
                </span>
                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0"
                >
                  <MessageSquareText className="w-4.5 h-4.5" />
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {stats.unreadTotal}
                  </span>
                  {stats.unreadTotal > 0 && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                      {isEn ? 'New' : 'Baru'}
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 text-right">
                  {stats.unreadTotal === 0
                    ? isEn
                      ? 'All messages read'
                      : 'Semua pesan terbaca'
                    : isEn
                      ? `${stats.unreadParents} ${stats.unreadParents === 1 ? 'parent' : 'parents'}`
                      : `${stats.unreadParents} orang tua`}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111A2B] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  {isEn ? 'Cases Needing Attention' : 'Kasus Butuh Perhatian Khusus'}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                    stats.attentionCount > 0
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-[#B91C1C] dark:text-rose-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300',
                  )}
                >
                  {stats.attentionCount > 0 ? (
                    <AlertCircle className="w-4.5 h-4.5" />
                  ) : (
                    <CheckCircle2 className="w-4.5 h-4.5" />
                  )}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'text-3xl font-bold tabular-nums leading-none',
                      stats.attentionCount > 0
                        ? 'text-[#B91C1C] dark:text-rose-400'
                        : 'text-slate-900 dark:text-white',
                    )}
                  >
                    {stats.attentionCount}
                  </span>
                  {stats.attentionCount > 0 && (
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-[#B91C1C] dark:text-rose-300 font-bold">
                      {isEn ? 'Attention' : 'Perhatian'}
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 text-right">
                  {stats.severeCount > 0
                    ? isEn
                      ? 'Medical referral needed'
                      : 'Perlu rujukan medis'
                    : stats.attentionCount > 0
                      ? isEn
                        ? 'Extra stimulation needed'
                        : 'Perlu stimulasi tambahan'
                      : isEn
                        ? 'All on track'
                        : 'Semua terpantau baik'}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content: Full-width for Rekapan, 2-Column Layout for Patients/Schedule */}
        <div
          className={cn(
            'grid grid-cols-1 gap-5 items-start',
            activeSection !== 'recap' && 'lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_350px]',
          )}
        >
          {/* Left Column: Toolbar + Patient List, Schedule, or Recap */}
          <div className="space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                className="inline-flex items-center gap-1 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 p-1 rounded-full w-full sm:w-auto overflow-x-auto"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'patients'}
                  onClick={() => setActiveSection('patients')}
                  className={cn(
                    'flex-1 sm:flex-none min-h-10 px-4 py-1.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                    activeSection === 'patients'
                      ? 'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] shadow-2xs border border-slate-200/70 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent',
                  )}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t('nakes.my_patients')}</span>
                  <span className="tabular-nums">({myPatients.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'schedule'}
                  onClick={() => setActiveSection('schedule')}
                  className={cn(
                    'flex-1 sm:flex-none min-h-10 px-4 py-1.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                    activeSection === 'schedule'
                      ? 'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] shadow-2xs border border-slate-200/70 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent',
                  )}
                >
                  <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isEn ? 'Schedule & Hours' : 'Jadwal & Jam Praktik'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeSection === 'recap'}
                  onClick={() => setActiveSection('recap')}
                  className={cn(
                    'flex-1 sm:flex-none min-h-10 px-4 py-1.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap',
                    activeSection === 'recap'
                      ? 'bg-white dark:bg-slate-900 text-[#0F766E] dark:text-[#5EEAD4] shadow-2xs border border-slate-200/70 dark:border-slate-700'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-transparent',
                  )}
                >
                  <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isEn ? 'Data Recap' : 'Rekapan Data'}</span>
                </button>
              </div>

              {activeSection === 'patients' && (
                <div className="relative w-full sm:w-64 xl:w-72">
                  <Search
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label={t('nakes.search')}
                    placeholder={t('nakes.search')}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full min-h-11 pl-10 pr-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:border-[#0F766E] rounded-full text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none shadow-2xs"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeSection === 'recap' ? (
              <NakesRecapPanel
                nakesProfile={userProfile}
                parents={parents}
                unreadCountsBySender={unreadCountsBySender}
                loading={loading}
                onOpenPatientDetail={(patient, childId) =>
                  setSelectedPatientDetail({ patient: patient as ParentData, childId })
                }
              />
            ) : activeSection === 'schedule' ? (
              <div className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-card">
                <ConsultationSchedulePanel currentUser={userProfile} />
              </div>
            ) : loading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center justify-center py-20 gap-2 text-slate-500 bg-white dark:bg-[#111A2B] rounded-3xl border border-slate-200 dark:border-slate-800"
              >
                <Loader2 className="w-8 h-8 animate-spin text-[#0F766E]" aria-hidden="true" />
                <span className="text-sm">{isEn ? 'Loading patients…' : 'Memuat data pasien…'}</span>
              </div>
            ) : (
              <div className="space-y-4">
                {myPatients.map((parent) => {
                  const unreadCount = unreadCountsBySender[parent.uid] || 0;

                  return (
                    <article
                      key={parent.uid}
                      className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-card space-y-4"
                    >
                      {/* Parent Header */}
                      <div className="flex items-start gap-3.5">
                        <div
                          aria-hidden="true"
                          className="w-12 h-12 rounded-full bg-[#E6F4F1] dark:bg-teal-950/50 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0 border border-[#CCFBF1] dark:border-teal-800/60 font-bold text-lg"
                        >
                          {parent.name?.charAt(0).toUpperCase() || parent.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h2 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg truncate max-w-full">
                              {parent.name || parent.email.split('@')[0]}
                            </h2>
                            {parent.regency && (
                              <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                                • {parent.regency}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                            {parent.email}
                          </p>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPatientDetail({ patient: parent })}
                          className="min-h-10 px-4 rounded-full bg-white dark:bg-slate-900 hover:bg-[#F0FDFA] dark:hover:bg-teal-950/40 text-slate-800 dark:text-slate-100 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] border border-slate-200 dark:border-slate-700 font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{isEn ? 'Medical Record & SOAP' : 'Rekam Medis & SOAP'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenChat(parent)}
                          className="min-h-10 px-5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-sm transition-colors shadow-xs inline-flex items-center justify-center gap-2 relative cursor-pointer active:scale-98"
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

                      {/* Children Rows + 3 Sub-cards */}
                      {parent.children.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-500 dark:text-slate-400 italic">
                          {t('nakes.no_child_profile')}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {parent.children.map((child) => {
                            const latestHistory = child.history?.[0] ?? null;
                            const kpspStatus = latestHistory
                              ? getKpspStatusInfo(latestHistory.totalScore, isEn ? 'en' : 'id').status
                              : null;
                            const ageMonths = computeChildAgeInMonths(child);
                            const immunizationText = getUpcomingImmunizationLabel(child, isEn);
                            const lastMonitoredText = formatMonitoringDate(child, parent.regency, isEn);
                            const kpspSummaryText = getKpspSummaryLabel(
                              latestHistory ? latestHistory.totalScore : null,
                              isEn,
                            );

                            return (
                              <div key={child.id} className="space-y-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedPatientDetail({ patient: parent, childId: child.id })
                                  }
                                  title={
                                    isEn
                                      ? 'Open WHO curve, KPSP & SOAP notes'
                                      : 'Buka kurva WHO, rincian KPSP & catatan SOAP'
                                  }
                                  className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 hover:border-[#0F766E] hover:bg-[#F0FDFA]/60 dark:hover:bg-teal-950/30 flex flex-wrap items-center justify-between gap-2.5 transition-colors cursor-pointer text-left"
                                >
                                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    <Baby
                                      className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                                      {child.name}
                                    </span>
                                    <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums font-medium">
                                      ({formatChildAgeLabel(ageMonths, isEn)})
                                    </span>
                                    {latestHistory && (
                                      <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs tabular-nums font-bold text-slate-800 dark:text-slate-100">
                                        KPSP {latestHistory.totalScore}/10
                                      </span>
                                    )}
                                  </div>
                                  {kpspStatus ? (
                                    <StatusBadge status={kpspStatus} size="sm" />
                                  ) : (
                                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                      {isEn ? 'Not screened' : 'Belum skrining'}
                                    </span>
                                  )}
                                </button>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                      {isEn ? 'Latest KPSP Screening' : 'Skrining KPSP Terakhir'}
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                                      {kpspSummaryText}
                                    </div>
                                  </div>
                                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                      {isEn ? 'Immunization Schedule' : 'Jadwal Imunisasi'}
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                                      {immunizationText}
                                    </div>
                                  </div>
                                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                      {isEn ? 'Last Monitored' : 'Pemantauan Terakhir'}
                                    </div>
                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                                      {lastMonitoredText}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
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

          {/* Right Sidebar (shown on Patients & Schedule tabs) */}
          {activeSection !== 'recap' && (
          <aside className="space-y-4">
            {/* Priority Follow-Up Card */}
            <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {isEn ? 'Priority Follow-Up' : 'Tindak Lanjut Prioritas'}
                </h2>
                <span
                  className={cn(
                    'text-xs font-bold px-2.5 py-1 rounded-full tabular-nums shrink-0',
                    priorityCases.length > 0
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-[#B91C1C] dark:text-rose-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
                  )}
                >
                  {priorityCases.length} {isEn ? (priorityCases.length === 1 ? 'Case' : 'Cases') : 'Kasus'}
                </span>
              </div>

              {topPriorityCase ? (
                <>
                  <div className="space-y-2.5">
                    {priorityCases.slice(0, 3).map((item) => {
                      const isSevere = item.score < 7;
                      const parentName =
                        item.parent.name || item.parent.email.split('@')[0];
                      return (
                        <button
                          key={`${item.parent.uid}-${item.child.id}`}
                          type="button"
                          onClick={() =>
                            setSelectedPatientDetail({
                              patient: item.parent,
                              childId: item.child.id,
                            })
                          }
                          className="w-full text-left p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 hover:border-[#0F766E] transition-colors cursor-pointer space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                              {item.child.name} ({formatChildAgeLabel(item.ageMonths, isEn)})
                            </span>
                            <span
                              className={cn(
                                'text-xs font-extrabold tabular-nums shrink-0',
                                isSevere
                                  ? 'text-[#B91C1C] dark:text-rose-400'
                                  : 'text-[#B45309] dark:text-amber-300',
                              )}
                            >
                              {item.score}/10
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {isSevere
                              ? isEn
                                ? `KPSP score is below normal threshold. Coordinate pediatric referral with ${parentName}.`
                                : `Hasil KPSP menunjukkan skor di bawah ambang normal. Segera koordinasikan rujukan poli anak bersama ${parentName}.`
                              : isEn
                                ? `KPSP needs extra stimulation. Schedule follow-up evaluation with ${parentName}.`
                                : `Hasil KPSP perlu stimulasi tambahan. Jadwalkan evaluasi ulang dalam 2 minggu bersama ${parentName}.`}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPatientDetail({
                          patient: topPriorityCase.parent,
                          childId: topPriorityCase.child.id,
                        })
                      }
                      className="w-full flex items-center gap-2 text-left text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors cursor-pointer"
                    >
                      <CheckCircle2
                        className={cn(
                          'w-4 h-4 shrink-0',
                          topPriorityCase.child.soapNotesCount > 0
                            ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                            : 'text-[#0F766E]/80 dark:text-[#5EEAD4]/80',
                        )}
                        aria-hidden="true"
                      />
                      <span>
                        {isEn
                          ? 'Review SOAP notes & KPSP history'
                          : 'Tinjau catatan SOAP & riwayat KPSP'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenChat(topPriorityCase.parent)}
                      className="w-full flex items-center gap-2 text-left text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors cursor-pointer"
                    >
                      <Circle
                        className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500"
                        aria-hidden="true"
                      />
                      <span>
                        {topPriorityCase.score < 7
                          ? isEn
                            ? 'Send referral guidance to parent'
                            : 'Kirim arahan rujukan ke orang tua'
                          : isEn
                            ? 'Send stimulation guidance to parent'
                            : 'Kirim arahan stimulasi ke orang tua'}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                  {isEn
                    ? 'All assigned patients are tracking appropriately for their age. No priority follow-ups right now.'
                    : 'Semua pasien terpantau sesuai usia. Belum ada kasus yang memerlukan tindak lanjut prioritas.'}
                </p>
              )}
            </section>

            {/* Today's Practice Card */}
            <section className="bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {isEn ? "Today's Practice" : 'Praktik Hari Ini'}
                </h2>
                <span
                  className={cn(
                    'text-xs font-bold px-2.5 py-1 rounded-full shrink-0',
                    isPracticeTodayActive && userProfile.isVerified
                      ? 'bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-[#5EEAD4]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
                  )}
                >
                  {isPracticeTodayActive && userProfile.isVerified
                    ? isEn
                      ? 'Active'
                      : 'Aktif'
                    : isEn
                      ? 'Off Schedule'
                      : 'Di Luar Jadwal'}
                </span>
              </div>

              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">
                    {isEn ? 'Service Hours' : 'Jam Layanan'}
                  </dt>
                  <dd className="font-bold text-slate-900 dark:text-white tabular-nums text-right">
                    {practiceSchedule.startTime} - {practiceSchedule.endTime} WIB
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">
                    {isEn ? 'Service Area' : 'Wilayah Dampingan'}
                  </dt>
                  <dd className="font-bold text-slate-900 dark:text-white text-right">
                    {serviceAreaLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">
                    {isEn ? 'Online Consultation' : 'Konsultasi Daring'}
                  </dt>
                  <dd
                    className={cn(
                      'font-bold text-right',
                      isPracticeTodayActive && userProfile.isVerified
                        ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                        : 'text-slate-500 dark:text-slate-400',
                    )}
                  >
                    {!userProfile.isVerified
                      ? isEn
                        ? 'Pending SIP'
                        : 'Menunggu SIP'
                      : isPracticeTodayActive
                        ? isEn
                          ? 'Available'
                          : 'Tersedia'
                        : isEn
                          ? 'Unavailable'
                          : 'Tutup'}
                  </dd>
                </div>
              </dl>
            </section>
          </aside>
          )}
        </div>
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
