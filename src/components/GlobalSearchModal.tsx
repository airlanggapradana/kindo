import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import {
  Activity,
  Baby,
  BookMarked,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardList,
  CornerDownLeft,
  Loader2,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Smile,
  UserRound,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../lib/childAge';
import { useLanguage } from '../contexts/LanguageContext';
import { EDUKASI_CATEGORIES, TRUSTED_RESOURCES } from '../data/edukasiData';
import { GUIDE_CHAPTERS } from '../data/guideData';
import { IMMUNIZATION_SCHEDULE } from '../data/immunizationSchedule';
import type { ChildProfile, QuestionnaireResult, UserProfile } from '../types';

export type SearchAction =
  | { type: 'select_child'; profileId: string }
  | { type: 'open_history'; history: QuestionnaireResult }
  | { type: 'navigate_view'; view: string }
  | { type: 'open_puskesmas' }
  | { type: 'open_account_settings' }
  | { type: 'open_rusdi' }
  | { type: 'open_guide' }
  | { type: 'open_nakes_chat'; targetParent: UserProfile };

type SearchGroup = 'children' | 'history' | 'actions' | 'immunization' | 'education' | 'guide' | 'patients';
type FilterTab = 'all' | SearchGroup;

interface SearchItem {
  id: string;
  group: SearchGroup;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: {
    label: string;
    tone: 'emerald' | 'amber' | 'rose' | 'teal' | 'slate';
  };
  action: SearchAction;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile;
  childProfiles: ChildProfile[];
  onExecute: (action: SearchAction) => void;
}

const BADGE_STYLES: Record<NonNullable<SearchItem['badge']>['tone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80',
  amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/80',
  teal: 'bg-teal-50 text-[#0F766E] border-teal-200 dark:bg-teal-950/60 dark:text-[#5EEAD4] dark:border-teal-800/80',
  slate: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export default function GlobalSearchModal({
  open,
  onClose,
  userProfile,
  childProfiles,
  onExecute,
}: GlobalSearchModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [queryText, setQueryText] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [histories, setHistories] = useState<QuestionnaireResult[]>([]);
  const [nakesPatients, setNakesPatients] = useState<UserProfile[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);

  // Reset search text, tab & focus input on open
  useEffect(() => {
    if (!open) return;
    setQueryText('');
    setActiveTab('all');
    setActiveIndex(0);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(timer);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Lazy load dynamic Firestore items when palette opens
  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const load = async () => {
      setLoadingRemote(true);
      try {
        if (userProfile.role === 'orang_tua') {
          const snap = await getDocs(
            query(
              collection(db, 'questionnaireResults'),
              where('userId', '==', userProfile.uid),
              orderBy('createdAt', 'desc'),
            ),
          );
          if (!cancelled) {
            const list: QuestionnaireResult[] = snap.docs.slice(0, 20).map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ...data,
                createdAt: data.createdAt?.toDate
                  ? data.createdAt.toDate().toISOString()
                  : typeof data.createdAt === 'string'
                    ? data.createdAt
                    : new Date().toISOString(),
              } as QuestionnaireResult;
            });
            setHistories(list);
          }
        } else if (userProfile.role === 'nakes') {
          const snap = await getDocs(
            query(collection(db, 'users'), where('approvedNakesId', '==', userProfile.uid)),
          );
          if (!cancelled) {
            setNakesPatients(
              snap.docs.map((d) => ({ uid: d.id, ...d.data() }) as UserProfile),
            );
          }
        }
      } catch {
        // fail silently; static results remain searchable
      } finally {
        if (!cancelled) setLoadingRemote(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, userProfile.role, userProfile.uid]);

  const filterTabs = useMemo<Array<{ key: FilterTab; label: string }>>(() => {
    const role = userProfile.role;
    const tabs: Array<{ key: FilterTab; label: string }> = [
      { key: 'all', label: isEn ? 'All' : 'Semua' },
    ];
    if (role === 'orang_tua') {
      if (childProfiles.length > 0) {
        tabs.push({ key: 'children', label: isEn ? 'Children' : 'Anak' });
      }
      tabs.push(
        { key: 'actions', label: isEn ? 'Modules' : 'Menu' },
        { key: 'history', label: isEn ? 'KPSP' : 'Riwayat' },
        { key: 'immunization', label: isEn ? 'Vaccines' : 'Imunisasi' },
        { key: 'education', label: isEn ? 'Education' : 'Edukasi' },
      );
    } else if (role === 'nakes') {
      tabs.push(
        { key: 'patients', label: isEn ? 'Patients' : 'Pasien' },
        { key: 'actions', label: isEn ? 'Modules' : 'Menu' },
      );
    } else {
      tabs.push({ key: 'actions', label: isEn ? 'Modules' : 'Menu' });
    }
    tabs.push({ key: 'guide', label: isEn ? 'Guide' : 'Panduan' });
    return tabs;
  }, [userProfile.role, childProfiles.length, isEn]);

  const allItems = useMemo<SearchItem[]>(() => {
    const items: SearchItem[] = [];
    const role = userProfile.role;

    // 1. Child profiles (parent)
    if (role === 'orang_tua') {
      for (const child of childProfiles) {
        if (!child.id) continue;
        const ageMonths = computeChildAgeInMonths(child);
        items.push({
          id: `child_${child.id}`,
          group: 'children',
          title: child.name,
          subtitle: `${child.weightKg} kg • ${child.heightCm} cm`,
          keywords: `${child.name} ${child.gender} anak profil child ${ageMonths}`,
          icon: Baby,
          badge: {
            label: formatChildAgeLabel(ageMonths, isEn),
            tone: 'teal',
          },
          action: { type: 'select_child', profileId: child.id },
        });
      }
    }

    // 2. Assigned patients (nakes)
    if (role === 'nakes') {
      for (const patient of nakesPatients) {
        items.push({
          id: `patient_${patient.uid}`,
          group: 'patients',
          title: patient.name || patient.email,
          subtitle: `${patient.regency || patient.province || patient.email}`,
          keywords: `${patient.name} ${patient.email} ${patient.regency || ''} ${patient.province || ''} pasien parent`,
          icon: UserRound,
          action: { type: 'open_nakes_chat', targetParent: patient },
        });
      }
    }

    // 3. Quick actions / modules
    items.push({
      id: 'act_dashboard',
      group: 'actions',
      title: isEn ? 'Dashboard' : 'Dashboard Utama',
      subtitle: isEn ? 'Overview of growth, screenings, and summaries' : 'Ringkasan pertumbuhan, skrining, dan statistik',
      keywords: 'dashboard beranda home utama grafik kurva who z-score',
      icon: Activity,
      action: {
        type: 'navigate_view',
        view: role === 'admin' ? 'ADMIN_DASHBOARD' : role === 'nakes' ? 'NAKES_DASHBOARD' : 'DASHBOARD',
      },
    });

    if (role === 'orang_tua') {
      items.push(
        {
          id: 'act_tasks',
          group: 'actions',
          title: isEn ? 'Daily Stimulation Tasks' : 'Tugas Stimulasi Harian',
          subtitle: isEn ? 'Personalized KPSP checklists & daily streaks' : 'Checklist aktivitas stimulasi harian & jadwal KPSP',
          keywords: 'tugas tasks stimulasi harian checklist streak jadwal',
          icon: CheckCircle2,
          action: { type: 'navigate_view', view: 'TASKS' },
        },
        {
          id: 'act_immunization',
          group: 'actions',
          title: isEn ? 'Immunization, Vitamin A & Deworming' : 'Pelacak Imunisasi, Vitamin A & Obat Cacing',
          subtitle: isEn ? 'Kemenkes RI / IDAI vaccine schedule & logs' : 'Jadwal vaksin dasar, booster, Vitamin A & obat cacing',
          keywords: 'imunisasi vaksin vitamin a obat cacing bcg polio dpt campak mr pcv rotavirus',
          icon: ShieldCheck,
          action: { type: 'navigate_view', view: 'IMMUNIZATION' },
        },
        {
          id: 'act_edukasi',
          group: 'actions',
          title: isEn ? 'Growth & Development Education' : 'Edukasi Tumbuh Kembang',
          subtitle: isEn ? 'Official Kemenkes, IDAI & WHO materials' : 'Materi edukasi resmi Kemenkes, IDAI & WHO',
          keywords: 'edukasi artikel materi stimulasi gizi stunting',
          icon: BookOpen,
          action: { type: 'navigate_view', view: 'EDUKASI' },
        },
        {
          id: 'act_chat',
          group: 'actions',
          title: isEn ? 'Health Professional Consultation' : 'Konsultasi Tenaga Kesehatan',
          subtitle: isEn ? 'Chat with your assigned Nakes' : 'Pesan langsung bersama Nakes pendamping',
          keywords: 'konsultasi chat dokter bidan nakes pesan',
          icon: MessageSquare,
          action: { type: 'navigate_view', view: 'PARENT_CHAT_LIST' },
        },
        {
          id: 'act_add_child',
          group: 'actions',
          title: isEn ? 'Add New Child Profile' : 'Tambah Profil Anak Baru',
          subtitle: isEn ? 'Register another child for growth tracking' : 'Daftarkan data anak baru untuk dipantau',
          keywords: 'tambah anak profil baru onboarding',
          icon: Smile,
          action: { type: 'navigate_view', view: 'ONBOARDING' },
        },
      );
    }

    if (role === 'nakes') {
      items.push({
        id: 'act_nakes_chat',
        group: 'actions',
        title: isEn ? 'Patient Consultation Chat' : 'Konsultasi Pasien',
        subtitle: isEn ? 'Open messages with assigned parents' : 'Buka daftar percakapan orang tua dampingan',
        keywords: 'konsultasi chat pasien orang tua pesan',
        icon: MessageSquare,
        action: { type: 'navigate_view', view: 'NAKES_CHAT' },
      });
    }

    items.push(
      {
        id: 'act_puskesmas',
        group: 'actions',
        title: isEn ? 'Find Nearest Puskesmas / Clinic' : 'Cari Puskesmas & Faskes Terdekat',
        subtitle: isEn ? 'Interactive map of nearby public health facilities' : 'Peta interaktif Puskesmas dan fasilitas kesehatan',
        keywords: 'puskesmas faskes klinik rumah sakit peta lokasi map',
        icon: Building2,
        action: { type: 'open_puskesmas' },
      },
      {
        id: 'act_account',
        group: 'actions',
        title: isEn ? 'Account & Profile Settings' : 'Pengaturan Akun & Wilayah',
        subtitle: isEn ? 'Edit display name, region, password & Google link' : 'Ubah nama tampilan, wilayah domisili, kata sandi & Google',
        keywords: 'akun pengaturan profil wilayah nama password sandi google settings',
        icon: Settings,
        action: { type: 'open_account_settings' },
      },
      {
        id: 'act_rusdi',
        group: 'actions',
        title: isEn ? 'Ask Kinar (AI Assistant)' : 'Tanya Kinar (Asisten AI)',
        subtitle: isEn ? 'Get instant help navigating KINDO features' : 'Tanyakan panduan fitur KINDO kepada Kinar',
        keywords: 'kinar rusdi ai asisten bantuan tanya',
        icon: Bot,
        action: { type: 'open_rusdi' },
      },
    );

    // 4. Screening History (parent)
    if (role === 'orang_tua') {
      const childMap = new Map(childProfiles.map((c) => [c.id, c.name]));
      for (const h of histories) {
        const childName = childMap.get(h.profileId) || (isEn ? 'Child' : 'Anak');
        const statusLabel =
          h.totalScore >= 9
            ? isEn
              ? 'Appropriate'
              : 'Sesuai'
            : h.totalScore >= 7
              ? isEn
                ? 'Doubtful'
                : 'Meragukan'
              : isEn
                ? 'Deviation'
                : 'Penyimpangan';
        const statusTone: 'emerald' | 'amber' | 'rose' =
          h.totalScore >= 9 ? 'emerald' : h.totalScore >= 7 ? 'amber' : 'rose';
        const ageLabel = h.ageCategory.replace(/_/g, ' ');
        items.push({
          id: `hist_${h.id}`,
          group: 'history',
          title: `KPSP ${ageLabel} — ${childName}`,
          subtitle: `${isEn ? 'Score' : 'Skor'} ${h.totalScore}/10 • ${String(h.createdAt || '').slice(0, 10)}`,
          keywords: `kpsp skrining riwayat ${ageLabel} ${childName} ${statusLabel} skor ${h.totalScore}`,
          icon: ClipboardList,
          badge: {
            label: statusLabel,
            tone: statusTone,
          },
          action: { type: 'open_history', history: h },
        });
      }
    }

    // 5. Immunization schedule items (parent)
    if (role === 'orang_tua') {
      for (const v of IMMUNIZATION_SCHEDULE) {
        items.push({
          id: `imm_${v.code}`,
          group: 'immunization',
          title: isEn ? v.nameEn : v.nameId,
          subtitle: isEn ? v.protectionEn : v.protectionId,
          keywords: `${v.code} ${v.nameId} ${v.nameEn} ${v.protectionId} ${v.targetAgeLabelId} imunisasi vaksin vitamin`,
          icon: ShieldCheck,
          badge: {
            label: isEn ? v.targetAgeLabelEn : v.targetAgeLabelId,
            tone: 'slate',
          },
          action: { type: 'navigate_view', view: 'IMMUNIZATION' },
        });
      }
    }

    // 6. Education categories & resources (parent)
    if (role === 'orang_tua') {
      for (const cat of Object.values(EDUKASI_CATEGORIES)) {
        items.push({
          id: `edu_${cat.categoryKey}`,
          group: 'education',
          title: isEn ? cat.titleEn : cat.title,
          subtitle: isEn ? cat.badgeTextEn : cat.badgeText,
          keywords: `${cat.title} ${cat.titleEn} ${cat.summary} edukasi kpsp`,
          icon: BookOpen,
          action: { type: 'navigate_view', view: 'EDUKASI' },
        });
      }
      for (const res of TRUSTED_RESOURCES) {
        items.push({
          id: `res_${res.id}`,
          group: 'education',
          title: res.title,
          subtitle: `${res.organization} • ${isEn ? res.badgeEn : res.badge}`,
          keywords: `${res.title} ${res.organization} ${res.description} edukasi referensi`,
          icon: BookOpen,
          action: { type: 'navigate_view', view: 'EDUKASI' },
        });
      }
    }

    // 7. User Guide chapters
    for (const ch of GUIDE_CHAPTERS) {
      if (!ch.audiences.includes('all') && !ch.audiences.includes(role)) continue;
      items.push({
        id: `guide_${ch.id}`,
        group: 'guide',
        title: isEn ? ch.title.en : ch.title.id,
        subtitle: isEn ? ch.description.en : ch.description.id,
        keywords: `${ch.title.id} ${ch.title.en} ${ch.keywords.join(' ')} panduan guide`,
        icon: BookMarked,
        action: { type: 'open_guide' },
      });
    }

    return items;
  }, [userProfile.role, childProfiles, histories, nakesPatients, isEn]);

  const filteredItems = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const scoped = activeTab === 'all' ? allItems : allItems.filter((i) => i.group === activeTab);

    if (!q) {
      if (activeTab !== 'all') {
        return scoped.slice(0, 14);
      }
      // Concise balanced default overview
      return [
        ...scoped.filter((i) => i.group === 'children' || i.group === 'patients').slice(0, 3),
        ...scoped.filter((i) => i.group === 'actions').slice(0, 5),
        ...scoped.filter((i) => i.group === 'history').slice(0, 3),
      ];
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    return scoped
      .filter((item) => {
        const haystack = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase();
        return tokens.every((tok) => haystack.includes(tok));
      })
      .slice(0, 18);
  }, [allItems, queryText, activeTab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [queryText, activeTab, open]);

  // Keep keyboard-selected item scrolled into view
  useEffect(() => {
    if (!open) return;
    const node = itemRefs.current[activeIndex];
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filteredItems.length ? (prev + 1) % filteredItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length ? (prev - 1 + filteredItems.length) % filteredItems.length : 0,
        );
      } else if (e.key === 'Enter' && filteredItems[activeIndex]) {
        e.preventDefault();
        const chosen = filteredItems[activeIndex];
        onClose();
        onExecute(chosen.action);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, filteredItems, activeIndex, onClose, onExecute]);

  const groupLabels: Record<SearchGroup, string> = {
    children: isEn ? 'Child Profiles' : 'Profil Anak',
    patients: isEn ? 'Assigned Patients' : 'Pasien Dampingan',
    actions: isEn ? 'Quick Actions & Modules' : 'Menu & Aksi Cepat',
    history: isEn ? 'KPSP Screening History' : 'Riwayat Skrining KPSP',
    immunization: isEn ? 'Immunization & Vitamin A' : 'Imunisasi & Vitamin A',
    education: isEn ? 'Education Library' : 'Edukasi Tumbuh Kembang',
    guide: isEn ? 'User Guide' : 'Buku Panduan',
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="global-search-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[130] flex items-start justify-center pt-[7vh] sm:pt-[10vh] px-3 sm:px-5 bg-slate-950/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Global search' : 'Pencarian cepat KINDO'}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            key="global-search-panel"
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[600px] bg-white dark:bg-[#111A2B] rounded-[26px] border border-slate-200/90 dark:border-slate-700/80 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)] overflow-hidden flex flex-col max-h-[min(580px,82dvh)]"
          >
            {/* Header Search Bar */}
            <div className="px-4 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800/90 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-100/85 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 focus-within:bg-white dark:focus-within:bg-slate-900 focus-within:border-[#0F766E] dark:focus-within:border-[#5EEAD4] focus-within:ring-2 focus-within:ring-[#0F766E]/15 dark:focus-within:ring-[#5EEAD4]/20 transition-all">
                  <Search className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    type="text"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Search children, KPSP history, vaccines, or menu...'
                        : 'Cari profil anak, riwayat KPSP, vaksin, atau menu...'
                    }
                    style={{ outline: 'none' }}
                    className="flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border-0 shadow-none"
                    aria-label={isEn ? 'Search query' : 'Kata kunci pencarian'}
                  />
                  {loadingRemote && (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  )}
                  {queryText && (
                    <button
                      type="button"
                      onClick={() => {
                        setQueryText('');
                        inputRef.current?.focus();
                      }}
                      aria-label={isEn ? 'Clear search' : 'Hapus kata kunci'}
                      className="w-6 h-6 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isEn ? 'Close search' : 'Tutup pencarian'}
                  className="w-10 h-10 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Category Filter Pills */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
                role="tablist"
                aria-label={isEn ? 'Filter search category' : 'Filter kategori pencarian'}
              >
                {filterTabs.map((tab) => {
                  const selected = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveTab(tab.key);
                        inputRef.current?.focus();
                      }}
                      className={cn(
                        'px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer border',
                        selected
                          ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70 hover:bg-slate-100 dark:hover:bg-slate-800',
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1">
              {filteredItems.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <div className="w-11 h-11 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                    <Search className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {isEn ? 'No matching results found' : 'Tidak ada hasil yang cocok'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                    {isEn
                      ? 'Try searching for a child name, vaccine (e.g. BCG, MR), or a module like Tasks or Settings.'
                      : 'Coba cari nama anak, jenis vaksin (mis. BCG, MR, Vitamin A), atau menu seperti Tugas atau Akun.'}
                  </p>
                </div>
              ) : (
                filteredItems.map((item, idx) => {
                  const showGroupHeader = idx === 0 || filteredItems[idx - 1].group !== item.group;
                  const isHighlighted = idx === activeIndex;
                  const Icon = item.icon;
                  return (
                    <React.Fragment key={item.id}>
                      {showGroupHeader && (
                        <div
                          className={cn(
                            'px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500',
                            idx === 0 ? 'pt-1' : 'pt-3',
                          )}
                        >
                          {groupLabels[item.group]}
                        </div>
                      )}
                      <button
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onClose();
                          onExecute(item.action);
                        }}
                        className={cn(
                          'w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer border',
                          isHighlighted
                            ? 'bg-[#F0FDFA] dark:bg-teal-950/50 border-[#99F6E4]/90 dark:border-teal-800/80 text-[#0F766E] dark:text-[#5EEAD4] shadow-[0_1px_2px_rgba(15,118,110,0.06)]'
                            : 'border-transparent text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60',
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={cn(
                              'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                              isHighlighted
                                ? 'bg-[#0F766E] text-white shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
                            )}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p
                              className={cn(
                                'text-sm font-bold truncate leading-snug',
                                isHighlighted
                                  ? 'text-[#0F766E] dark:text-[#5EEAD4]'
                                  : 'text-slate-900 dark:text-slate-100',
                              )}
                            >
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.badge && (
                            <span
                              className={cn(
                                'hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap',
                                BADGE_STYLES[item.badge.tone],
                              )}
                            >
                              {item.badge.label}
                            </span>
                          )}
                          <span
                            className={cn(
                              'w-6 h-6 rounded-lg flex items-center justify-center transition-opacity',
                              isHighlighted
                                ? 'opacity-100 bg-[#0F766E]/10 dark:bg-teal-400/15 text-[#0F766E] dark:text-[#5EEAD4]'
                                : 'opacity-0',
                            )}
                            aria-hidden="true"
                          >
                            <CornerDownLeft className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Footer Keyboard Legend */}
            <div className="px-4 sm:px-5 py-3 bg-slate-50/90 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-300/80 dark:border-slate-600 shadow-[0_1px_0_rgba(15,23,42,0.08)] font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    ↑↓
                  </kbd>
                  <span>{isEn ? 'Navigate' : 'Pilih'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-300/80 dark:border-slate-600 shadow-[0_1px_0_rgba(15,23,42,0.08)] font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Enter
                  </kbd>
                  <span>{isEn ? 'Open' : 'Buka'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-300/80 dark:border-slate-600 shadow-[0_1px_0_rgba(15,23,42,0.08)] font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    Esc
                  </kbd>
                  <span>{isEn ? 'Close' : 'Tutup'}</span>
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#0F766E] dark:text-[#5EEAD4] shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E] dark:bg-[#5EEAD4]" aria-hidden="true" />
                KINDO Search
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
