import React, { useMemo, useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { collection, query, where, orderBy, getDocs, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { ChildProfile, AgeCategory, QuestionnaireResult, GrowthRecord, UserProfile } from '../types';
import { 
  Play, ChevronRight, Ruler, Scale,
  Activity, ChevronDown, Plus,
  Bell, Map as MapIcon, Edit3, Save, X, CircleDot, 
  Download, FileText, Sparkles, ArrowRight, BookOpen
} from 'lucide-react';
import { format, differenceInMonths } from 'date-fns';
import { id as idLocale, enUS } from 'date-fns/locale';
import { cn, formatIndonesianName, formatAgeCategory } from '../lib/utils';
import { clearScreeningDraft, findLatestChildDraft, type ScreeningDraft } from '../lib/screeningDraft';
import PuskesmasMapModal from './DeferredPuskesmasMapModal';
import StatusBadge from './domain/StatusBadge';
import ScreeningTimeline from './ScreeningTimeline';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';
import SegmentedTabs from './ui/SegmentedTabs';
import ChartA11yWrapper, { ChartTableColumn } from './ui/ChartA11yWrapper';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

// Standard WHO Median estimates based on month and gender
function getWhoMedianValue(month: number, isBoy: boolean, metric: 'weight' | 'height' | 'head'): number {
  if (metric === 'weight') {
    // WHO Weight-for-age median approximation (0-72 months)
    const base = isBoy ? 3.3 : 3.2;
    if (month <= 12) {
      return +(base + (isBoy ? 6.3 : 5.7) * Math.pow(month / 12, 0.7)).toFixed(1);
    }
    const weight12 = isBoy ? 9.6 : 8.9;
    return +(weight12 + (month - 12) * 0.18).toFixed(1);
  }
  if (metric === 'height') {
    // WHO Length/Height-for-age median approximation
    const base = isBoy ? 49.9 : 49.1;
    if (month <= 12) {
      return +(base + (isBoy ? 25.8 : 24.9) * Math.pow(month / 12, 0.72)).toFixed(1);
    }
    const height12 = isBoy ? 75.7 : 74.0;
    return +(height12 + (month - 12) * 0.7).toFixed(1);
  }
  // Head circumference median approximation
  const base = isBoy ? 34.5 : 33.9;
  if (month <= 12) {
    return +(base + (isBoy ? 11.6 : 11.1) * Math.pow(month / 12, 0.65)).toFixed(1);
  }
  const head12 = isBoy ? 46.1 : 45.0;
  return +(head12 + (month - 12) * 0.08).toFixed(1);
}

export default function DashboardView({ 
  profiles, 
  activeProfileId, 
  userProfile,
  onSelectProfile, 
  onAddProfile, 
  onStartQuestionnaire,
  onViewHistoryDetail,
  onUpdateProfile,
  onOpenEdukasi
}: { 
  key?: string;
  profiles: ChildProfile[];
  activeProfileId: string | null;
  userProfile?: UserProfile | null;
  onSelectProfile: (id: string | null) => void;
  onAddProfile: () => void;
  onStartQuestionnaire: (age: AgeCategory) => void;
  onViewHistoryDetail: (history: QuestionnaireResult) => void;
  onUpdateProfile?: (profile: ChildProfile) => void;
  onOpenEdukasi?: () => void;
}) {
  const [history, setHistory] = useState<QuestionnaireResult[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [showAgeSelectModal, setShowAgeSelectModal] = useState(false);
  const [ageOptions, setAgeOptions] = useState<number[]>([]);
  const [selectedChartMonth, setSelectedChartMonth] = useState<number | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const profileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const { language, t } = useLanguage();
  const isEn = language === 'en';

  useEffect(() => {
    if (!showProfileMenu) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowProfileMenu(false);
        profileMenuBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [showProfileMenu]);

  const profile = profiles.find(p => p.id === activeProfileId);
  const isBoy = profile?.gender === 'Laki-laki';

  const parentName = useMemo(() => {
    return formatIndonesianName(userProfile?.name, auth.currentUser?.email);
  }, [userProfile?.name, auth.currentUser?.email]);

  useEffect(() => {
    const fetchHistory = async () => {
      if (!auth.currentUser || !activeProfileId) return;
      setLoadingHistory(true);
      try {
        const q = query(
          collection(db, 'questionnaireResults'),
          where('userId', '==', auth.currentUser.uid),
          orderBy('createdAt', 'desc')
        );
        const querySnapshot = await getDocs(q);
        const results = querySnapshot.docs
          .map(doc => {
            const data = doc.data();
            return {
              id: doc.id,
              ...data,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString()
            } as QuestionnaireResult;
          })
          .filter(result => result.profileId === activeProfileId);
        setHistory(results);
      } catch (err) {
        console.error("Failed to fetch history", err);
      } finally {
        setLoadingHistory(false);
      }
    };
    fetchHistory();
  }, [activeProfileId]);
  
  // Growth Tracking States & Handlers
  const [growthRecords, setGrowthRecords] = useState<GrowthRecord[]>([]);
  const [selectedMetric, setSelectedMetric] = useState<'weight' | 'height' | 'head' | 'all'>('weight');
  const [isGrowthModalOpen, setIsGrowthModalOpen] = useState(false);
  const [editingRecordMonth, setEditingRecordMonth] = useState<number | null>(null);

  // Form states for manual growth entry
  const [formMonth, setFormMonth] = useState<number>(6);
  const [formWeight, setFormWeight] = useState<string>('7.5');
  const [formHeight, setFormHeight] = useState<string>('65');
  const [formHeadCircumference, setFormHeadCircumference] = useState<string>('42');
  const [formDate, setFormDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [formNote, setFormNote] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Generate realistic WHO / Kemenkes baseline trajectory
  const getInitialBaselineRecords = (prof: ChildProfile): GrowthRecord[] => {
    const age = prof.ageInMonths || 6;
    const currentWeight = prof.weightKg || 7.5;
    const currentHeight = prof.heightCm || 65;
    const currentHead = prof.headCircumferenceCm || 42;
    const isChildBoy = prof.gender === 'Laki-laki';

    // Birth baseline estimates (WHO median)
    const birthWeight = isChildBoy ? 3.3 : 3.2;
    const birthHeight = isChildBoy ? 49.9 : 49.1;
    const birthHead = isChildBoy ? 34.5 : 33.9;

    const records: GrowthRecord[] = [];
    const milestoneSteps = [0, 1, 2, 3, 4, 5, 6, 9, 12, 15, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72];
    const steps = milestoneSteps.filter(m => m <= age);
    if (!steps.includes(age)) steps.push(age);

    steps.sort((a, b) => a - b).forEach(m => {
      if (m === 0) {
        records.push({
          month: 0,
          weightKg: +birthWeight.toFixed(1),
          heightCm: +birthHeight.toFixed(1),
          headCircumferenceCm: +birthHead.toFixed(1),
          date: 'Saat Lahir',
          note: 'Data Lahir (Standar WHO)'
        });
      } else if (m === age) {
        records.push({
          month: age,
          weightKg: +currentWeight.toFixed(1),
          heightCm: +currentHeight.toFixed(1),
          headCircumferenceCm: +currentHead.toFixed(1),
          date: format(new Date(), 'yyyy-MM-dd'),
          note: 'Pengukuran Terkini'
        });
      } else {
        const ratio = age > 0 ? m / age : 0;
        const growthFactor = Math.pow(ratio, 0.7);
        const interpolatedWeight = birthWeight + (currentWeight - birthWeight) * growthFactor;
        const interpolatedHeight = birthHeight + (currentHeight - birthHeight) * growthFactor;
        const interpolatedHead = birthHead + (currentHead - birthHead) * growthFactor;

        records.push({
          month: m,
          weightKg: +interpolatedWeight.toFixed(1),
          heightCm: +interpolatedHeight.toFixed(1),
          headCircumferenceCm: +interpolatedHead.toFixed(1),
          date: `Bulan ke-${m}`,
          note: 'Standar WHO'
        });
      }
    });

    return records;
  };

  // Load and cache growth records when active profile changes
  useEffect(() => {
    if (!profile) return;
    const cacheKey = `growth_records_${profile.id}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setGrowthRecords(parsed);
          return;
        }
      } catch (e) {
        console.error("Error reading cached growth records", e);
      }
    }

    if (profile.growthHistory && profile.growthHistory.length > 0) {
      setGrowthRecords(profile.growthHistory);
      if (profile.id) {
        localStorage.setItem(cacheKey, JSON.stringify(profile.growthHistory));
      }
    } else {
      const initial = getInitialBaselineRecords(profile);
      setGrowthRecords(initial);
      if (profile.id) {
        localStorage.setItem(cacheKey, JSON.stringify(initial));
      }
    }
  }, [profile?.id]);

  // Real data prepared for chart visualization with WHO median baseline
  const chartData = useMemo(() => {
    return growthRecords.map(rec => {
      const metricKey = selectedMetric === 'all' || selectedMetric === 'weight' ? 'weight' : selectedMetric;
      const whoMedian = getWhoMedianValue(rec.month, isBoy, metricKey);
      return {
        rawMonth: rec.month,
        month: isEn ? `Mo ${rec.month}` : `Bln ${rec.month}`,
        weight: rec.weightKg,
        height: rec.heightCm,
        head: rec.headCircumferenceCm || 0,
        whoMedian,
        date: rec.date || '',
        note: rec.note || ''
      };
    });
  }, [growthRecords, isBoy, selectedMetric, isEn]);

  const selectedPointDetail = useMemo(() => {
    if (selectedChartMonth === null) return null;
    return chartData.find((item) => item.rawMonth === selectedChartMonth) || null;
  }, [chartData, selectedChartMonth]);

  const chartSummaryLabel = useMemo(() => {
    const childLabel = profile?.name || (isEn ? 'child' : 'anak');
    const latest = chartData[chartData.length - 1];
    if (!latest) {
      return isEn
        ? `Growth chart for ${childLabel}. No measurement records yet.`
        : `Grafik pertumbuhan ${childLabel}. Belum ada data pengukuran.`;
    }
    if (selectedMetric === 'weight') {
      return isEn
        ? `Weight growth chart for ${childLabel} across ${chartData.length} records. Latest at month ${latest.rawMonth}: ${latest.weight} kg compared to WHO median ${latest.whoMedian} kg.`
        : `Grafik pertumbuhan berat badan ${childLabel} dari ${chartData.length} titik pengukuran. Terkini bulan ke-${latest.rawMonth}: ${latest.weight} kg dengan median acuan WHO ${latest.whoMedian} kg.`;
    }
    if (selectedMetric === 'height') {
      return isEn
        ? `Height growth chart for ${childLabel} across ${chartData.length} records. Latest at month ${latest.rawMonth}: ${latest.height} cm compared to WHO median ${latest.whoMedian} cm.`
        : `Grafik pertumbuhan tinggi badan ${childLabel} dari ${chartData.length} titik pengukuran. Terkini bulan ke-${latest.rawMonth}: ${latest.height} cm dengan median acuan WHO ${latest.whoMedian} cm.`;
    }
    if (selectedMetric === 'head') {
      return isEn
        ? `Head circumference chart for ${childLabel} across ${chartData.length} records. Latest at month ${latest.rawMonth}: ${latest.head} cm compared to WHO median ${latest.whoMedian} cm.`
        : `Grafik lingkar kepala ${childLabel} dari ${chartData.length} titik pengukuran. Terkini bulan ke-${latest.rawMonth}: ${latest.head} cm dengan median acuan WHO ${latest.whoMedian} cm.`;
    }
    return isEn
      ? `Combined growth chart for ${childLabel} across ${chartData.length} records. Latest at month ${latest.rawMonth}: weight ${latest.weight} kg, height ${latest.height} cm, head circumference ${latest.head} cm.`
      : `Grafik semua metrik pertumbuhan ${childLabel} dari ${chartData.length} titik pengukuran. Terkini bulan ke-${latest.rawMonth}: berat ${latest.weight} kg, tinggi ${latest.height} cm, lingkar kepala ${latest.head} cm.`;
  }, [chartData, isEn, profile?.name, selectedMetric]);

  const latestGrowthRecord = useMemo(() => {
    if (!growthRecords || growthRecords.length === 0) return null;
    return growthRecords[growthRecords.length - 1];
  }, [growthRecords]);

  const handleOpenGrowthModal = (rec?: GrowthRecord) => {
    if (rec) {
      setEditingRecordMonth(rec.month);
      setFormMonth(rec.month);
      setFormWeight(String(rec.weightKg));
      setFormHeight(String(rec.heightCm));
      setFormHeadCircumference(String(rec.headCircumferenceCm || 40));
      setFormDate(rec.date && rec.date.includes('-') ? rec.date : format(new Date(), 'yyyy-MM-dd'));
      setFormNote(rec.note || '');
    } else {
      setEditingRecordMonth(null);
      const currentAge = profile?.ageInMonths ?? 6;
      setFormMonth(currentAge);
      setFormWeight(String(profile?.weightKg ?? 7.5));
      setFormHeight(String(profile?.heightCm ?? 65));
      setFormHeadCircumference(String(profile?.headCircumferenceCm ?? 42));
      setFormDate(format(new Date(), 'yyyy-MM-dd'));
      setFormNote('');
    }
    setFormError(null);
    setSaveStatus('idle');
    setIsGrowthModalOpen(true);
  };

  const handleSaveGrowthRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const monthNum = parseInt(String(formMonth), 10);
    const weightNum = parseFloat(String(formWeight).replace(',', '.'));
    const heightNum = parseFloat(String(formHeight).replace(',', '.'));
    const headNum = parseFloat(String(formHeadCircumference).replace(',', '.'));

    if (isNaN(monthNum) || monthNum < 0 || monthNum > 72) {
      setFormError(isEn ? 'Age in months must be between 0 and 72.' : 'Usia bulan harus antara 0 hingga 72.');
      return;
    }
    if (isNaN(weightNum) || weightNum <= 0) {
      setFormError(isEn ? 'Please enter a valid weight greater than 0 kg.' : 'Masukkan berat badan yang valid (> 0 kg).');
      return;
    }
    if (isNaN(heightNum) || heightNum <= 0) {
      setFormError(isEn ? 'Please enter a valid height greater than 0 cm.' : 'Masukkan tinggi badan yang valid (> 0 cm).');
      return;
    }
    if (isNaN(headNum) || headNum <= 0) {
      setFormError(isEn ? 'Please enter a valid head circumference greater than 0 cm.' : 'Masukkan lingkar kepala yang valid (> 0 cm).');
      return;
    }

    setFormError(null);
    setSaveStatus('saving');

    const newRecord: GrowthRecord = {
      month: monthNum,
      weightKg: weightNum,
      heightCm: heightNum,
      headCircumferenceCm: headNum,
      date: formDate || format(new Date(), 'yyyy-MM-dd'),
      note: formNote.trim() || undefined
    };

    let updatedRecords = [...growthRecords];
    const existingIdx = updatedRecords.findIndex(r => r.month === monthNum);
    if (existingIdx >= 0) {
      updatedRecords[existingIdx] = newRecord;
    } else {
      updatedRecords.push(newRecord);
    }

    updatedRecords.sort((a, b) => a.month - b.month);
    setGrowthRecords(updatedRecords);

    if (profile.id) {
      localStorage.setItem(`growth_records_${profile.id}`, JSON.stringify(updatedRecords));
    }

    const latestRec = updatedRecords[updatedRecords.length - 1];
    const updatedProfile: ChildProfile = {
      ...profile,
      weightKg: latestRec.weightKg,
      heightCm: latestRec.heightCm,
      headCircumferenceCm: latestRec.headCircumferenceCm,
      growthHistory: updatedRecords
    };

    if (onUpdateProfile) {
      onUpdateProfile(updatedProfile);
    }

    if (auth.currentUser && profile.id) {
      try {
        const docRef = doc(db, 'childProfiles', profile.id);
        await updateDoc(docRef, {
          userId: auth.currentUser.uid,
          name: profile.name,
          gender: profile.gender,
          ageInMonths: profile.ageInMonths,
          weightKg: latestRec.weightKg,
          heightCm: latestRec.heightCm,
          headCircumferenceCm: latestRec.headCircumferenceCm,
          growthHistory: updatedRecords,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Preserved in local storage (Firestore update deferred):", err);
      }
    }

    setSaveStatus('saved');
    setTimeout(() => {
      setSaveStatus('idle');
      setIsGrowthModalOpen(false);
    }, 600);
  };

  const handleExportCsv = () => {
    if (!growthRecords || growthRecords.length === 0) return;
    const childName = profile?.name || 'Anak';
    const headers = ['Bulan Ke', 'Usia (Bulan)', 'Berat Badan (kg)', 'Tinggi Badan (cm)', 'Lingkar Kepala (cm)', 'Tanggal', 'Catatan'];
    const rows = growthRecords.map(r => [
      `Bulan ${r.month}`,
      r.month,
      r.weightKg,
      r.heightCm,
      r.headCircumferenceCm || '-',
      `"${r.date || '-'}"`,
      `"${(r.note || '-').replace(/"/g, '""')}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Grafik_Pertumbuhan_${childName.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setExportStatus(
      isEn
        ? `Growth CSV exported (${growthRecords.length} records).`
        : `Data pertumbuhan CSV berhasil diunduh (${growthRecords.length} pengukuran).`,
    );
    window.setTimeout(() => setExportStatus(null), 4000);
  };

  const latestScreening = history.length > 0 ? history[0] : null;
  const [pendingDraft, setPendingDraft] = useState<ScreeningDraft | null>(null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid || !activeProfileId) {
      setPendingDraft(null);
      return;
    }
    setPendingDraft(findLatestChildDraft(uid, activeProfileId));
  }, [activeProfileId, history.length]);

  if (!profile) return null;

  const isTimeForScreening = history.length === 0 || (latestScreening && differenceInMonths(new Date(), new Date(latestScreening.createdAt)) >= 3);

  const AVAILABLE_AGES = [3, 6, 9, 12, 15, 18, 21, 24, 30, 36, 42, 48, 54, 60, 66, 72];
  
  const handleStartClicked = () => {
    if (!profile) return;
    const months = profile.ageInMonths;
    if (months < 3) {
      onStartQuestionnaire('3_bulan');
      return;
    }
    if (AVAILABLE_AGES.includes(months)) {
      onStartQuestionnaire(`${months}_bulan` as AgeCategory);
    } else {
      let options = [...AVAILABLE_AGES];
      options.sort((a, b) => Math.abs(a - months) - Math.abs(b - months));
      let closest = options.slice(0, 2);
      closest.sort((a, b) => a - b);
      setAgeOptions(closest);
      setShowAgeSelectModal(true);
    }
  };

  const metricTabs = useMemo(
    () => [
      { id: 'weight' as const, label: isEn ? 'Weight (kg)' : 'Berat (kg)', icon: Scale, accentClass: 'text-[#0D9488] dark:text-[#5EEAD4]' },
      { id: 'height' as const, label: isEn ? 'Height (cm)' : 'Tinggi (cm)', icon: Ruler, accentClass: 'text-[#0284C7] dark:text-sky-300' },
      { id: 'head' as const, label: isEn ? 'Head Circ.' : 'Lingkar Kepala', icon: CircleDot, accentClass: 'text-[#7C3AED] dark:text-purple-300' },
      { id: 'all' as const, label: isEn ? 'All Metrics' : 'Semua Metrik', icon: Activity },
    ],
    [isEn],
  );

  const chartTableColumns = useMemo<ChartTableColumn<(typeof chartData)[number]>[]>(
    () => [
      {
        key: 'month',
        header: isEn ? 'Age (Mo)' : 'Usia (Bln)',
        render: (row) => <span className="font-bold">{row.rawMonth} {isEn ? 'mo' : 'bln'}</span>,
      },
      {
        key: 'weight',
        header: isEn ? 'Weight (kg)' : 'Berat (kg)',
        align: 'right',
        render: (row) => `${row.weight} kg`,
      },
      {
        key: 'height',
        header: isEn ? 'Height (cm)' : 'Tinggi (cm)',
        align: 'right',
        render: (row) => `${row.height} cm`,
      },
      {
        key: 'head',
        header: isEn ? 'Head (cm)' : 'LK (cm)',
        align: 'right',
        render: (row) => (row.head ? `${row.head} cm` : '-'),
      },
      {
        key: 'who',
        header: isEn ? 'WHO Median' : 'Median WHO',
        align: 'right',
        render: (row) => {
          const unit = selectedMetric === 'weight' || selectedMetric === 'all' ? 'kg' : 'cm';
          return `${row.whoMedian} ${unit}`;
        },
      },
      {
        key: 'date',
        header: isEn ? 'Date / Note' : 'Tanggal / Catatan',
        render: (row) => (
          <div className="min-w-[120px]">
            <div className="font-medium text-xs">{row.date || '-'}</div>
            {row.note && <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.note}</div>}
          </div>
        ),
      },
      {
        key: 'action',
        header: isEn ? 'Action' : 'Aksi',
        align: 'right',
        render: (row) => {
          const matched = growthRecords.find((r) => r.month === row.rawMonth);
          return (
            <button
              type="button"
              onClick={() => handleOpenGrowthModal(matched)}
              className="min-h-11 px-3 rounded-xl text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] hover:bg-teal-50 dark:hover:bg-teal-950/50 inline-flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Edit' : 'Ubah'}</span>
            </button>
          );
        },
      },
    ],
    [growthRecords, isEn, selectedMetric],
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.3 }}
      className="w-full mx-auto space-y-6 pb-8 font-sans"
    >
      {/* Pending Auto-Saved Screening Draft Banner */}
      {pendingDraft && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-amber-900 dark:text-amber-200 text-base">
                {isEn
                  ? `Unfinished KPSP ${formatAgeCategory(pendingDraft.ageCategory)} Draft`
                  : `Draf Skrining KPSP ${formatAgeCategory(pendingDraft.ageCategory)} Belum Selesai`}
              </h2>
              <p className="text-sm text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                {isEn
                  ? `${Object.keys(pendingDraft.answers).length} of 10 questions were auto-saved. Continue where you left off.`
                  : `${Object.keys(pendingDraft.answers).length} dari 10 pertanyaan tersimpan otomatis. Lanjutkan dari pertanyaan terakhir.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (auth.currentUser?.uid && activeProfileId) {
                  clearScreeningDraft(auth.currentUser.uid, activeProfileId, pendingDraft.ageCategory);
                }
                setPendingDraft(null);
              }}
              className="min-h-11 px-4 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 text-xs sm:text-sm font-bold cursor-pointer"
            >
              {isEn ? 'Discard' : 'Hapus Draf'}
            </button>
            <button
              type="button"
              onClick={() => onStartQuestionnaire(pendingDraft.ageCategory)}
              className="min-h-11 px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{isEn ? 'Resume Draft' : 'Lanjutkan Draf'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Alert Jadwal Skrining Berikutnya per Section 4.3 */}
      {isTimeForScreening && !loadingHistory && (
        <div className="bg-[#F0FDFA] dark:bg-teal-950/30 border border-[#99F6E4] dark:border-teal-800/60 rounded-3xl p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4 shadow-xs">
          <div className="w-10 h-10 rounded-2xl bg-[#0F766E]/10 dark:bg-teal-900/50 flex items-center justify-center shrink-0 text-[#0F766E] dark:text-[#5EEAD4]">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-bold text-[#0F766E] dark:text-[#5EEAD4] text-base mb-1">
              {t('dashboard.screening_time')}
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 mb-3 leading-relaxed">
              {history.length === 0 
                ? t('dashboard.screening_desc_1')
                : t('dashboard.screening_desc_2')}
            </p>
            <button 
               type="button"
               onClick={handleStartClicked}
               className="min-h-11 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl text-sm font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer active:scale-98"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{t('dashboard.start_screening')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Hero Card Sapaan & Child Switcher (Teal Primary-700 / 900) */}
      <div className="rounded-3xl p-5 sm:p-8 md:p-10 relative flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6 shadow-xl text-white z-20">
         {/* Background layer with overflow-hidden to clip blur bubble while allowing dropdown to float */}
         <div className="absolute inset-0 bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#134E4A] rounded-3xl overflow-hidden -z-10 pointer-events-none">
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-white/5 blur-3xl"></div>
         </div>

         <div className="relative z-10 w-full md:w-auto">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight leading-tight">
              {t('dashboard.hello')}, {parentName} <span aria-hidden="true" className="inline-block animate-wave">👋</span>
            </h1>
            <p className="text-teal-50/95 text-sm sm:text-base font-medium mt-1.5">
              {t('dashboard.greeting', { name: profile?.name || '' })}
            </p>
         </div>

         <div className="relative z-10 flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto">
             <button 
               type="button"
               onClick={() => setIsMapOpen(true)}
               className="flex-1 md:flex-none justify-center min-h-11 px-4 sm:px-5 bg-white/15 hover:bg-white/25 text-white backdrop-blur-md rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 border border-white/20 cursor-pointer"
             >
               <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" /> 
               <span>{t('dashboard.search_clinic')}</span>
             </button>

             <button 
               type="button"
               onClick={handleStartClicked}
               className="flex-1 md:flex-none justify-center min-h-11 px-5 sm:px-6 bg-white hover:bg-teal-50 text-[#0F766E] rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer active:scale-98 shrink-0"
             >
               <Plus className="w-4 h-4 stroke-[2.5] shrink-0" aria-hidden="true" /> 
               <span>{t('dashboard.screening')}</span>
             </button>

             {/* ChildSwitcher Selector per Section 4.3 */}
             <div className="relative w-full md:w-auto mt-0.5 md:mt-0">
                 <button 
                   ref={profileMenuBtnRef}
                   type="button"
                   aria-expanded={showProfileMenu}
                   aria-haspopup="listbox"
                   aria-controls="child-switcher-listbox"
                   onClick={() => setShowProfileMenu(!showProfileMenu)}
                   className="w-full md:w-auto justify-center min-h-11 px-4 bg-white/15 hover:bg-white/25 text-white rounded-xl text-xs sm:text-sm font-bold transition-all border border-white/25 shadow-xs flex items-center gap-2 cursor-pointer"
                 >
                   <span aria-hidden="true" className="text-base leading-none">{profile.gender === 'Perempuan' ? '👧' : '👦'}</span>
                   <span className="truncate max-w-[160px]">{profile.name}</span>
                   <ChevronDown aria-hidden="true" className={cn("w-4 h-4 ml-0.5 opacity-85 transition-transform", showProfileMenu && "rotate-180")} />
                 </button>
                 
                 <AnimatePresence>
                    {showProfileMenu && (
                      <>
                        <div 
                          aria-hidden="true"
                          className="fixed inset-0 z-40" 
                          onClick={() => setShowProfileMenu(false)}
                        />
                        <motion.div 
                          id="child-switcher-listbox"
                          role="listbox"
                          aria-label={isEn ? 'Select child profile' : 'Pilih profil anak'}
                          initial={{ opacity: 0, scale: 0.95, y: 4 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: 4 }}
                          transition={{ duration: 0.15 }}
                          className="absolute right-0 top-full mt-2 w-[min(17rem,calc(100vw-2rem))] bg-white dark:bg-[#111A2B] border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl overflow-hidden z-50 text-slate-800 dark:text-slate-100"
                        >
                          <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {isEn ? 'Select Child Profile' : 'Pilih Profil Anak'}
                          </div>
                        {profiles.map(p => (
                          <button 
                            key={p.id} 
                            type="button"
                            role="option"
                            aria-selected={p.id === activeProfileId}
                            onClick={() => {
                              onSelectProfile(p.id!);
                              setShowProfileMenu(false);
                              profileMenuBtnRef.current?.focus();
                            }}
                            className={cn(
                              "w-full min-h-11 text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors text-sm font-semibold cursor-pointer",
                              p.id === activeProfileId ? "bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4]" : "hover:bg-slate-50 dark:hover:bg-slate-800"
                            )}
                          >
                             <div className="flex items-center gap-2.5 min-w-0">
                               <span aria-hidden="true" className="text-base leading-none">{p.gender === 'Perempuan' ? '👧' : '👦'}</span>
                               <span className="truncate">{p.name}</span>
                             </div>
                             <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                               {p.ageInMonths} {isEn ? 'mo' : 'bln'}
                             </span>
                          </button>
                        ))}
                        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                          <button 
                            type="button"
                            onClick={() => {
                              onAddProfile();
                              setShowProfileMenu(false);
                            }}
                            className="w-full justify-center min-h-11 px-3 flex items-center gap-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl transition-all text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
                          >
                             <Plus className="w-4 h-4" aria-hidden="true" />
                             <span>{t('dashboard.add_new_child')}</span>
                          </button>
                        </div>
                      </motion.div>
                    </>
                  )}
                 </AnimatePresence>
             </div>
         </div>
      </div>

      {/* Row 1: Stat Cards with Tabular Numerals & High Contrast */}
      <div className="flex items-center justify-between mb-1 px-1">
         <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">{t('dashboard.overview')}</h2>
      </div>

      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Usia */}
        <div className="bg-white dark:bg-[#111A2B] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-card hover:shadow-raised transition-all">
           <div className="flex justify-between items-start">
             <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs sm:text-sm">{t('dashboard.child_age')}</span>
             <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
               <span className="text-sm">{profile.gender === 'Perempuan' ? '👧' : '👦'}</span>
             </div>
           </div>
           <div className="mt-4">
             <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-slate-900 dark:text-white tabular-nums mb-1">
               {profile.ageInMonths}
             </div>
             <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">{t('dashboard.month')}</span>
                <span>{t('dashboard.actual')}</span>
             </div>
           </div>
        </div>

        {/* Card 2: Tinggi Badan */}
        <div className="bg-white dark:bg-[#111A2B] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-card hover:shadow-raised transition-all">
           <div className="flex justify-between items-start">
             <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs sm:text-sm">{t('dashboard.height')}</span>
             <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-[#0284C7] dark:text-sky-300 flex items-center justify-center">
               <Ruler className="w-4 h-4" />
             </div>
           </div>
           <div className="mt-4">
             <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-slate-900 dark:text-white tabular-nums mb-1">
               {profile.heightCm}
             </div>
             <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">cm</span>
                <span>{t('dashboard.current')}</span>
             </div>
           </div>
        </div>

        {/* Card 3: Berat Badan */}
        <div className="bg-white dark:bg-[#111A2B] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-card hover:shadow-raised transition-all">
           <div className="flex justify-between items-start">
             <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs sm:text-sm">{t('dashboard.weight')}</span>
             <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
               <Scale className="w-4 h-4" />
             </div>
           </div>
           <div className="mt-4">
             <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-slate-900 dark:text-white tabular-nums mb-1">
               {profile.weightKg}
             </div>
             <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">kg</span>
                <span>{t('dashboard.current')}</span>
             </div>
           </div>
        </div>

        {/* Card 4: Skor Skrining Terakhir */}
        <div className="bg-white dark:bg-[#111A2B] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-card hover:shadow-raised transition-all">
           <div className="flex justify-between items-start">
             <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs sm:text-sm">{t('dashboard.last_score')}</span>
             <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-[#7C3AED] dark:text-purple-300 flex items-center justify-center">
               <Activity className="w-4 h-4" />
             </div>
           </div>
           <div className="mt-4">
             <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-slate-900 dark:text-white tabular-nums mb-1">
               {latestScreening ? latestScreening.totalScore : '-'}
               {latestScreening && <span className="text-base text-slate-400 font-medium ml-0.5">/10</span>}
             </div>
             <div className="text-xs font-semibold">
                {latestScreening ? (
                   <StatusBadge status={latestScreening.totalScore >= 9 ? 'sesuai' : latestScreening.totalScore >= 7 ? 'meragukan' : 'penyimpangan'} size="sm" />
                ) : (
                   <span className="text-slate-500 dark:text-slate-400 font-medium">
                     {isEn ? 'Not screened yet' : 'Belum Skrining'}
                   </span>
                )}
             </div>
           </div>
        </div>
      </div>

      {/* Screening timeline: history + upcoming schedule */}
      {!loadingHistory && (<ScreeningTimeline history={history} language={language} onViewDetail={onViewHistoryDetail} onStart={handleStartClicked} />)}

      {/* Row 2: Growth Chart (AreaChart + Median WHO Dashed Line #64748B) & History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
         {/* Main Chart Column (col-span-2) */}
         <div className="lg:col-span-2 bg-white dark:bg-[#111A2B] rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
               <div>
                  <div className="flex items-center flex-wrap gap-2">
                     <h2 className="font-bold text-slate-900 dark:text-white text-lg sm:text-xl">{t('dashboard.periodic_growth')}</h2>
                     <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#F0FDFA] text-[#0F766E] border border-[#CCFBF1] dark:bg-teal-950/40 dark:text-[#5EEAD4] dark:border-teal-800/60">
                       {isEn ? 'WHO Reference' : 'Acuan WHO'}
                     </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                     {isEn
                       ? 'Dashed line represents the WHO reference median for your child’s age and sex.'
                       : 'Garis putus-putus menunjukkan median acuan WHO sesuai usia anak.'}
                  </p>
               </div>
               
               <div className="flex items-center flex-wrap gap-2">
                 <button 
                   type="button"
                   onClick={() => handleOpenGrowthModal()}
                   className="inline-flex items-center gap-1.5 min-h-11 px-4 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all cursor-pointer"
                 >
                   <Edit3 className="w-4 h-4" aria-hidden="true" />
                   <span>{isEn ? 'Add / Edit' : 'Input / Edit'}</span>
                 </button>
                 <button 
                   type="button"
                   onClick={handleExportCsv}
                   title={isEn ? 'Export data to CSV' : 'Export Data ke CSV'}
                   className="min-h-11 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                 >
                   <Download className="w-4 h-4" aria-hidden="true" />
                   <span>{t('dashboard.export')}</span>
                 </button>
               </div>
            </div>

            {exportStatus && (
              <div className="mb-4">
                <LiveStatusBanner tone="success">{exportStatus}</LiveStatusBanner>
              </div>
            )}

            {/* Metric Selector Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
               <SegmentedTabs
                 items={metricTabs}
                 value={selectedMetric}
                 onChange={(val) => setSelectedMetric(val)}
                 ariaLabel={isEn ? 'Select growth chart metric' : 'Pilih metrik grafik pertumbuhan'}
               />

               {latestGrowthRecord && (
                 <div className="flex items-center flex-wrap gap-2 text-xs font-semibold">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {isEn ? `Latest (${latestGrowthRecord.month} mo):` : `Terkini (${latestGrowthRecord.month} bln):`}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] border border-[#CCFBF1] dark:border-teal-800/60 tabular-nums">
                       <span aria-hidden="true">⚖️ </span>{latestGrowthRecord.weightKg} kg
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300 border border-[#BAE6FD] dark:border-sky-800/60 tabular-nums">
                       <span aria-hidden="true">📏 </span>{latestGrowthRecord.heightCm} cm
                    </span>
                 </div>
               )}
            </div>

            {/* Interactive Chart Area conforming to KD-4 & Section 2.4 */}
            <ChartA11yWrapper
              summaryLabel={chartSummaryLabel}
              tableCaption={
                isEn
                  ? `Periodic growth measurements for ${profile.name}`
                  : `Tabel data pengukuran pertumbuhan berkala ${profile.name}`
              }
              columns={chartTableColumns}
              rows={chartData}
              getRowKey={(row) => row.rawMonth}
            >
              <div className="h-[260px] sm:h-[290px] w-full">
                 <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
                      onClick={(state) => {
                        const activePayload = (state as { activePayload?: Array<{ payload?: { rawMonth?: number } }> } | null)?.activePayload;
                        const clickedMonth = activePayload?.[0]?.payload?.rawMonth;
                        if (typeof clickedMonth === 'number') {
                          setSelectedChartMonth(clickedMonth);
                        }
                      }}
                    >
                      <defs>
                        <linearGradient id="colorWeight" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0D9488" stopOpacity={0.25}/>
                          <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02}/>
                        </linearGradient>
                        <linearGradient id="colorHeight" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0284C7" stopOpacity={0.25}/>
                          <stop offset="95%" stopColor="#0284C7" stopOpacity={0.02}/>
                        </linearGradient>
                        <linearGradient id="colorHead" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#7C3AED" stopOpacity={0.25}/>
                          <stop offset="95%" stopColor="#7C3AED" stopOpacity={0.02}/>
                        </linearGradient>
                      </defs>
                      <XAxis 
                        dataKey="month" 
                        stroke="#64748B" 
                        fontSize={11} 
                        tickLine={false} 
                        axisLine={false}
                        minTickGap={24}
                        interval="preserveStartEnd"
                      />
                      <YAxis 
                        stroke="#64748B" 
                        fontSize={11} 
                        tickLine={false} 
                        axisLine={false} 
                        domain={['auto', 'auto']}
                      />
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#CBD5E1" strokeOpacity={0.45} />
                      <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                      <Tooltip 
                         content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                               const d = payload[0].payload;
                               return (
                                  <div className="bg-white dark:bg-[#111A2B] p-3.5 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 min-w-[200px] text-xs">
                                     <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2 mb-2 gap-2">
                                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                                           {label} ({d.rawMonth} {isEn ? 'Mo' : 'Bulan'})
                                        </span>
                                        {d.date && <span className="text-[11px] text-slate-500 dark:text-slate-400">{d.date}</span>}
                                     </div>
                                     <div className="space-y-1.5 tabular-nums">
                                        <div className="flex items-center justify-between">
                                           <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                              <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" aria-hidden="true"></span>
                                              {isEn ? 'Weight:' : 'Berat Badan:'}
                                           </span>
                                           <span className="font-bold text-slate-900 dark:text-white">{d.weight} kg</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                           <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                              <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7]" aria-hidden="true"></span>
                                              {isEn ? 'Height:' : 'Tinggi Badan:'}
                                           </span>
                                           <span className="font-bold text-slate-900 dark:text-white">{d.height} cm</span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                           <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#7C3AED]" aria-hidden="true"></span>
                                              {isEn ? 'Head Circ.:' : 'Lingkar Kepala:'}
                                           </span>
                                           <span className="font-bold text-slate-900 dark:text-white">{d.head ? d.head + ' cm' : '-'}</span>
                                        </div>
                                        {selectedMetric !== 'all' && (
                                          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                                             <span className="text-slate-600 dark:text-slate-300 font-medium">{isEn ? 'WHO Median:' : 'Median WHO:'}</span>
                                             <span className="font-bold text-slate-700 dark:text-slate-200">{d.whoMedian}</span>
                                          </div>
                                        )}
                                     </div>
                                  </div>
                               );
                            }
                            return null;
                         }}
                      />
                      
                      {/* Median WHO Dashed Line (#64748B) */}
                      {selectedMetric !== 'all' && (
                        <Area 
                          type="monotone" 
                          dataKey="whoMedian" 
                          name={isEn ? 'WHO Median' : 'Median WHO'}
                          stroke="#64748B" 
                          strokeWidth={2} 
                          strokeDasharray="4 4"
                          fill="none" 
                          dot={false}
                        />
                      )}

                      {(selectedMetric === 'weight' || selectedMetric === 'all') && (
                         <Area 
                           type="monotone" 
                           dataKey="weight" 
                           name={isEn ? 'Weight (kg)' : 'Berat (kg)'}
                           stroke="#0D9488" 
                           strokeWidth={3} 
                           fillOpacity={1} 
                           fill="url(#colorWeight)"
                           dot={{ r: 3, fill: '#0D9488', strokeWidth: 0 }}
                           activeDot={{ r: 6, fill: '#0D9488', stroke: '#fff', strokeWidth: 2 }} 
                         />
                      )}
                      {(selectedMetric === 'height' || selectedMetric === 'all') && (
                         <Area 
                           type="monotone" 
                           dataKey="height" 
                           name={isEn ? 'Height (cm)' : 'Tinggi (cm)'}
                           stroke="#0284C7" 
                           strokeWidth={3}
                           strokeDasharray={selectedMetric === 'all' ? '6 3' : undefined}
                           fillOpacity={1} 
                           fill="url(#colorHeight)"
                           dot={{ r: 3, fill: '#fff', stroke: '#0284C7', strokeWidth: 2 }}
                           activeDot={{ r: 6, fill: '#0284C7', stroke: '#fff', strokeWidth: 2 }} 
                         />
                      )}
                      {(selectedMetric === 'head' || selectedMetric === 'all') && (
                         <Area 
                           type="monotone" 
                           dataKey="head" 
                           name={isEn ? 'Head Circ. (cm)' : 'Lingkar Kepala (cm)'}
                           stroke="#7C3AED" 
                           strokeWidth={3}
                           strokeDasharray={selectedMetric === 'all' ? '2 3' : undefined}
                           fillOpacity={1} 
                           fill="url(#colorHead)"
                           dot={{ r: 3, fill: '#7C3AED', stroke: '#fff', strokeWidth: 1.5 }}
                           activeDot={{ r: 6, fill: '#7C3AED', stroke: '#fff', strokeWidth: 2 }} 
                         />
                      )}
                    </AreaChart>
                 </ResponsiveContainer>
              </div>
            </ChartA11yWrapper>

            {/* Tap-selectable dismissible readout bar for touch users */}
            {selectedPointDetail && (
              <div
                role="region"
                aria-label={isEn ? 'Selected measurement details' : 'Detail titik pengukuran terpilih'}
                className="mt-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {isEn ? `Month ${selectedPointDetail.rawMonth}` : `Usia Bulan ke-${selectedPointDetail.rawMonth}`}
                    {selectedPointDetail.date ? ` · ${selectedPointDetail.date}` : ''}
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>{isEn ? 'Weight' : 'Berat'}: <strong>{selectedPointDetail.weight} kg</strong></span>
                    <span>{isEn ? 'Height' : 'Tinggi'}: <strong>{selectedPointDetail.height} cm</strong></span>
                    <span>{isEn ? 'Head' : 'LK'}: <strong>{selectedPointDetail.head || '-'} cm</strong></span>
                    {selectedMetric !== 'all' && (
                      <span>{isEn ? 'WHO Median' : 'Median WHO'}: <strong>{selectedPointDetail.whoMedian}</strong></span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const matched = growthRecords.find((r) => r.month === selectedPointDetail.rawMonth);
                      handleOpenGrowthModal(matched);
                    }}
                    className="min-h-11 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isEn ? 'Edit' : 'Ubah'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedChartMonth(null)}
                    aria-label={t('common.close')}
                    className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
               <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  {isEn
                    ? `Total ${growthRecords.length} measurement points recorded`
                    : `Total ${growthRecords.length} titik data pengukuran tercatat`}
               </span>
               <button
                 type="button"
                 onClick={() => handleOpenGrowthModal()}
                 className="min-h-11 px-2 text-[#0F766E] dark:text-[#5EEAD4] font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
               >
                 <span>{isEn ? 'Manage Data' : 'Kelola Data'}</span>
                 <ChevronRight className="w-4 h-4" aria-hidden="true" />
               </button>
            </div>
         </div>

         {/* Riwayat Skrining (Right Col) */}
         <div className="bg-white dark:bg-[#111A2B] rounded-3xl p-5 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-5">
                 <div>
                   <h2 className="font-bold text-slate-900 dark:text-white text-lg sm:text-xl">{t('dashboard.history')}</h2>
                   <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                     {isEn ? 'Periodic KPSP screening archive' : 'Arsip skrining KPSP berkala'}
                   </p>
                 </div>
                 <span className="text-xs font-bold px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg tabular-nums shrink-0">
                   {history.length} {isEn ? 'Total' : 'Skrining'}
                 </span>
              </div>
              
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                 {loadingHistory ? (
                    <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-sm font-medium">{t('dashboard.loading')}</div>
                 ) : history.length === 0 ? (
                    <div className="text-center py-10 text-slate-500 dark:text-slate-400 text-sm font-medium bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
                      {t('dashboard.no_history')}
                    </div>
                 ) : (
                    history.map((result) => {
                       const formattedDate = format(new Date(result.createdAt), "dd MMM yyyy", { locale: language === 'id' ? idLocale : enUS });

                       return (
                         <button 
                           type="button"
                           onClick={() => onViewHistoryDetail(result)} 
                           key={result.id} 
                           className="w-full min-h-[60px] flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-[#0F766E] hover:bg-[#F0FDFA]/50 dark:hover:bg-teal-950/20 transition-all text-left cursor-pointer group"
                         >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                 <FileText className="w-5 h-5 text-slate-600 dark:text-slate-300 group-hover:text-[#0F766E] dark:group-hover:text-[#5EEAD4] transition-colors" aria-hidden="true" />
                              </div>
                              <div className="min-w-0">
                                 <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                                   KPSP {formatAgeCategory(result.ageCategory)}
                                 </div>
                                 <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">{formattedDate}</div>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                                {result.totalScore}/10
                              </span>
                              <StatusBadge status={result.totalScore >= 9 ? 'sesuai' : result.totalScore >= 7 ? 'meragukan' : 'penyimpangan'} size="sm" showIcon={true} />
                            </div>
                         </button>
                       )
                    })
                 )}
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
               <button 
                 type="button"
                 onClick={handleStartClicked} 
                 className="w-full min-h-11 bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold rounded-xl flex justify-center items-center gap-2 transition-all shadow-md cursor-pointer active:scale-98"
               >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{t('dashboard.create_new_screening')}</span>
               </button>
            </div>
         </div>
      </div>

      {/* Fitur Edukasi & Rekomendasi Stimulasi Tumbuh Kembang Spotlight Card */}
      <div className="bg-gradient-to-r from-teal-900/5 via-emerald-900/5 to-slate-50 dark:from-teal-950/40 dark:via-emerald-950/20 dark:to-[#111A2B] rounded-3xl p-6 sm:p-8 border border-teal-100 dark:border-teal-900/50 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shrink-0 shadow-md">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold text-[#0F766E] dark:text-teal-400 uppercase tracking-wider">
                {language === 'en' ? 'Child Development Hub' : 'Fitur Edukasi & Stimulasi'}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'en' ? 'KPSP Kemenkes RI Standard' : 'Standar Kemenkes RI'}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight">
              {language === 'en' ? 'Parenting Guidance & Recommended Activities' : 'Panduan Stimulasi & Rekomendasi Aktivitas Orang Tua'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {language === 'en'
                ? 'Explore customized parenting tips, aspect-based home activities, and trusted medical resources from Kemenkes RI, IDAI, WHO, and UNICEF.'
                : 'Temukan rekomendasi aktivitas fisik, bicara, kemandirian, dan panduan resmi dari Kemenkes RI, IDAI, WHO, dan UNICEF sesuai kategori hasil skrining (Sesuai, Meragukan, atau Penyimpangan).'}
            </p>
          </div>
        </div>

        {onOpenEdukasi && (
          <button
            type="button"
            onClick={onOpenEdukasi}
            className="w-full md:w-auto h-11 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shrink-0 cursor-pointer active:scale-98"
          >
            <span>{language === 'en' ? 'Explore Education Hub' : 'Buka Panduan Edukasi'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <PuskesmasMapModal isOpen={isMapOpen} onClose={() => setIsMapOpen(false)} />

      {/* Modal Input Pertumbuhan Manual */}
      <ModalSheet
        open={isGrowthModalOpen}
        onClose={() => setIsGrowthModalOpen(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-xl"
        title={
          editingRecordMonth !== null
            ? isEn ? 'Edit Growth Measurement' : 'Edit Data Pengukuran'
            : isEn ? 'Record Growth Measurement' : 'Catat Data Pertumbuhan'
        }
        description={
          isEn
            ? `Height, weight, and head circumference for ${profile?.name}`
            : `Tinggi, berat, dan lingkar kepala untuk ${profile?.name}`
        }
        headerIcon={
          <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
            <Activity className="w-5 h-5" aria-hidden="true" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setIsGrowthModalOpen(false)}
              className="min-h-11 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              form="growth-record-form"
              disabled={saveStatus === 'saving'}
              className="min-h-11 px-6 bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md cursor-pointer inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>
                {saveStatus === 'saving'
                  ? isEn ? 'Saving...' : 'Menyimpan...'
                  : saveStatus === 'saved'
                    ? isEn ? 'Saved!' : 'Tersimpan!'
                    : isEn ? 'Save Data' : 'Simpan Data'}
              </span>
            </button>
          </div>
        }
      >
        <form id="growth-record-form" onSubmit={handleSaveGrowthRecord} className="space-y-4">
          {formError && <LiveStatusBanner tone="error">{formError}</LiveStatusBanner>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={isEn ? 'Age (Months)' : 'Usia Bulan Ke'} required>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  inputMode="numeric"
                  required
                  min="0"
                  max="72"
                  value={formMonth}
                  onChange={(e) => setFormMonth(parseInt(e.target.value, 10) || 0)}
                  disabled={editingRecordMonth !== null}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>

            <FormField label={isEn ? 'Measurement Date' : 'Tanggal Ukur'}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label={isEn ? 'Weight (kg)' : 'Berat (kg)'} required>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  required
                  value={formWeight}
                  onChange={(e) => setFormWeight(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>

            <FormField label={isEn ? 'Height (cm)' : 'Tinggi (cm)'} required>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  required
                  value={formHeight}
                  onChange={(e) => setFormHeight(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>

            <FormField label={isEn ? 'Head Circ. (cm)' : 'Lingkar Kepala (cm)'} required>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  required
                  value={formHeadCircumference}
                  onChange={(e) => setFormHeadCircumference(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>
          </div>

          <FormField label={isEn ? 'Note (Optional)' : 'Catatan (Opsional)'}>
            {(props) => (
              <input
                {...props}
                type="text"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder={isEn ? 'Example: Clinic routine checkup' : 'Contoh: Pengukuran Posyandu Melati'}
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>
        </form>
      </ModalSheet>

      {/* Modal Pilihan Usia KPSP */}
      <ModalSheet
        open={showAgeSelectModal}
        onClose={() => setShowAgeSelectModal(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-md"
        title={isEn ? 'Select Screening Age Group' : 'Pilih Kelompok Usia Skrining'}
        description={
          isEn
            ? `Your child’s current age (${profile.ageInMonths} months) falls between standard KPSP age brackets. Choose the most appropriate questionnaire:`
            : `Usia anak Anda saat ini (${profile.ageInMonths} bulan) berada di antara kelompok usia KPSP standar. Silakan pilih kuesioner yang paling sesuai:`
        }
        footer={
          <button
            type="button"
            onClick={() => setShowAgeSelectModal(false)}
            className="w-full min-h-11 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm rounded-xl cursor-pointer"
          >
            {isEn ? 'Cancel' : 'Batal'}
          </button>
        }
      >
        <div className="space-y-3">
          {ageOptions.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setShowAgeSelectModal(false);
                onStartQuestionnaire(`${opt}_bulan` as AgeCategory);
              }}
              className="w-full min-h-[60px] p-4 rounded-2xl border-2 border-[#0F766E]/30 bg-[#F0FDFA] dark:bg-teal-950/40 hover:border-[#0F766E] hover:bg-[#CCFBF1]/50 text-left transition-all flex items-center justify-between gap-3 cursor-pointer"
            >
              <div>
                <div className="font-bold text-sm sm:text-base text-[#0F766E] dark:text-[#5EEAD4]">
                  {isEn ? `KPSP ${opt} Months Questionnaire` : `Kuesioner ${opt} Bulan`}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {opt < profile.ageInMonths
                    ? isEn ? 'Evaluate foundational milestones' : 'Evaluasi kemampuan dasar'
                    : isEn ? 'Evaluate advanced milestones' : 'Evaluasi kemampuan lanjutan'}
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </ModalSheet>
    </motion.div>
  );
}
