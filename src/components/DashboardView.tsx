import React, { useMemo, useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { collection, query, where, orderBy, getDocs, doc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { ChildProfile, AgeCategory, QuestionnaireResult, GrowthRecord, UserProfile } from '../types';
import { 
  Play, ChevronRight, Ruler, Scale,
  Activity, ChevronDown, Plus,
  Bell, Map as MapIcon, Edit3, Save, X, CircleDot, 
  Download, FileText, Sparkles, ArrowRight, BookOpen,
  Trash2, ShieldCheck, AlertTriangle, Cloud, CloudOff, Syringe, Settings2
} from 'lucide-react';
import { format, differenceInMonths } from 'date-fns';
import { id as idLocale, enUS } from 'date-fns/locale';
import { cn, formatIndonesianName, formatAgeCategory } from '../lib/utils';
import { clearScreeningDraft, findLatestChildDraft, type ScreeningDraft } from '../lib/screeningDraft';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../lib/childAge';
import {
  assessChildAnthropometry,
  getWhoSdBands,
  isEstimatedGrowthRecord,
  type NutritionalTone,
  type WhoIndicator,
} from '../lib/whoGrowth';
import PuskesmasMapModal from './DeferredPuskesmasMapModal';
import StatusBadge from './domain/StatusBadge';
import DisclaimerNote from './domain/DisclaimerNote';
import ScreeningTimeline from './ScreeningTimeline';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';
import SegmentedTabs from './ui/SegmentedTabs';
import ChartA11yWrapper, { ChartTableColumn } from './ui/ChartA11yWrapper';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

const NUTRITIONAL_TONE_CLASSES: Record<NutritionalTone, string> = {
  normal: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
  info: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/70',
  warning: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
  danger: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70',
};

const INDICATOR_UNIVERSAL_LABELS: Record<
  WhoIndicator,
  { titleId: string; titleEn: string; rangeId: string; rangeEn: string }
> = {
  bb_u: {
    titleId: 'Berat Badan (Usia)',
    titleEn: 'Weight (for Age)',
    rangeId: 'Normal seusianya',
    rangeEn: 'Normal for age',
  },
  tb_u: {
    titleId: 'Tinggi Badan (Usia)',
    titleEn: 'Height (for Age)',
    rangeId: 'Normal seusianya',
    rangeEn: 'Normal for age',
  },
  bb_tb: {
    titleId: 'Berat vs Tinggi',
    titleEn: 'Weight for Height',
    rangeId: 'Normal utk tingginya',
    rangeEn: 'Normal for height',
  },
  lk_u: {
    titleId: 'Lingkar Kepala (Usia)',
    titleEn: 'Head Circ. (for Age)',
    rangeId: 'Normal seusianya',
    rangeEn: 'Normal for age',
  },
  imt_u: {
    titleId: 'IMT (Usia)',
    titleEn: 'BMI (for Age)',
    rangeId: 'Normal seusianya',
    rangeEn: 'Normal for age',
  },
};

export default function DashboardView({ 
  profiles, 
  activeProfileId, 
  userProfile,
  onSelectProfile, 
  onAddProfile, 
  onStartQuestionnaire,
  onViewHistoryDetail,
  onUpdateProfile,
  onDeleteProfile,
  onOpenEdukasi,
  onOpenImmunization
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
  onDeleteProfile?: (profileId: string) => void;
  onOpenEdukasi?: () => void;
  onOpenImmunization?: () => void;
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
  const liveAgeInMonths = profile ? computeChildAgeInMonths(profile) : 0;

  // Edit / Delete Child Profile modal states (#4)
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editBirthWeight, setEditBirthWeight] = useState('');
  const [editBirthHeight, setEditBirthHeight] = useState('');
  const [editBirthHead, setEditBirthHead] = useState('');
  const [editGestation, setEditGestation] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDeleteChild, setConfirmDeleteChild] = useState(false);
  const [deletingChild, setDeletingChild] = useState(false);

  const openEditProfileModal = () => {
    if (!profile) return;
    setEditName(profile.name);
    setEditGender(profile.gender);
    setEditBirthDate(profile.birthDate || '');
    setEditBirthWeight(profile.birthWeightKg ? String(profile.birthWeightKg) : '');
    setEditBirthHeight(profile.birthHeightCm ? String(profile.birthHeightCm) : '');
    setEditBirthHead(profile.birthHeadCircumferenceCm ? String(profile.birthHeadCircumferenceCm) : '');
    setEditGestation(profile.gestationalAgeWeeks ? String(profile.gestationalAgeWeeks) : '');
    setEditError(null);
    setConfirmDeleteChild(false);
    setShowProfileMenu(false);
    setIsEditProfileOpen(true);
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id || !auth.currentUser) return;
    if (!editName.trim()) {
      setEditError(isEn ? 'Child name is required.' : 'Nama anak wajib diisi.');
      return;
    }
    const nextAge = editBirthDate
      ? computeChildAgeInMonths({ birthDate: editBirthDate, ageInMonths: profile.ageInMonths })
      : profile.ageInMonths;

    const parsedBW = editBirthWeight ? parseFloat(editBirthWeight.replace(',', '.')) : undefined;
    const parsedBH = editBirthHeight ? parseFloat(editBirthHeight.replace(',', '.')) : undefined;
    const parsedBHead = editBirthHead ? parseFloat(editBirthHead.replace(',', '.')) : undefined;
    const parsedGest = editGestation ? parseInt(editGestation, 10) : undefined;

    if (parsedBW !== undefined && (Number.isNaN(parsedBW) || parsedBW < 0.5 || parsedBW > 7)) {
      setEditError(isEn ? 'Birth weight must be between 0.5 and 7 kg.' : 'Berat lahir harus antara 0,5 – 7 kg.');
      return;
    }
    if (parsedBH !== undefined && (Number.isNaN(parsedBH) || parsedBH < 25 || parsedBH > 65)) {
      setEditError(isEn ? 'Birth length must be between 25 and 65 cm.' : 'Panjang lahir harus antara 25 – 65 cm.');
      return;
    }
    if (parsedGest !== undefined && (Number.isNaN(parsedGest) || parsedGest < 22 || parsedGest > 44)) {
      setEditError(isEn ? 'Gestational age must be between 22 and 44 weeks.' : 'Usia kehamilan harus antara 22 – 44 minggu.');
      return;
    }

    setEditSaving(true);
    setEditError(null);
    try {
      const updated: ChildProfile = {
        ...profile,
        name: editName.trim(),
        gender: editGender,
        ...(editBirthDate ? { birthDate: editBirthDate } : {}),
        ageInMonths: nextAge,
        ...(parsedBW !== undefined ? { birthWeightKg: parsedBW } : {}),
        ...(parsedBH !== undefined ? { birthHeightCm: parsedBH } : {}),
        ...(parsedBHead !== undefined ? { birthHeadCircumferenceCm: parsedBHead } : {}),
        ...(parsedGest !== undefined ? { gestationalAgeWeeks: parsedGest } : {}),
      };

      const firestorePayload: Record<string, unknown> = {
        userId: auth.currentUser.uid,
        name: updated.name,
        gender: updated.gender,
        ageInMonths: updated.ageInMonths,
        heightCm: updated.heightCm,
        weightKg: updated.weightKg,
        ...(updated.headCircumferenceCm !== undefined ? { headCircumferenceCm: updated.headCircumferenceCm } : {}),
        ...(updated.birthDate ? { birthDate: updated.birthDate } : {}),
        ...(parsedBW !== undefined ? { birthWeightKg: parsedBW } : {}),
        ...(parsedBH !== undefined ? { birthHeightCm: parsedBH } : {}),
        ...(parsedBHead !== undefined ? { birthHeadCircumferenceCm: parsedBHead } : {}),
        ...(parsedGest !== undefined ? { gestationalAgeWeeks: parsedGest } : {}),
        ...(updated.growthHistory ? { growthHistory: updated.growthHistory } : {}),
        updatedAt: serverTimestamp(),
      };

      await updateDoc(doc(db, 'childProfiles', profile.id), firestorePayload);
      onUpdateProfile?.(updated);
      setIsEditProfileOpen(false);
      setExportStatus(isEn ? 'Child profile updated.' : 'Profil anak berhasil diperbarui.');
      window.setTimeout(() => setExportStatus(null), 3500);
    } catch (err: any) {
      setEditError(err?.message || (isEn ? 'Failed to update child profile.' : 'Gagal memperbarui profil anak.'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDeleteProfile = async () => {
    if (!profile?.id || !auth.currentUser) return;
    setDeletingChild(true);
    setEditError(null);
    try {
      await deleteDoc(doc(db, 'childProfiles', profile.id));
      localStorage.removeItem(`growth_records_${profile.id}`);
      localStorage.removeItem(`kindo_tasks_${auth.currentUser.uid}_${profile.id}`);
      setIsEditProfileOpen(false);
      setConfirmDeleteChild(false);
      onDeleteProfile?.(profile.id);
    } catch (err: any) {
      setEditError(err?.message || (isEn ? 'Failed to delete child profile.' : 'Gagal menghapus profil anak.'));
    } finally {
      setDeletingChild(false);
    }
  };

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
  
  // Growth Tracking States & Handlers (#5 WHO LMS Z-Score + #6 Real vs Estimated separation)
  const [growthRecords, setGrowthRecords] = useState<GrowthRecord[]>([]);
  const [selectedMetric, setSelectedMetric] = useState<'weight' | 'height' | 'head' | 'all'>('weight');
  const [showSdBands, setShowSdBands] = useState<boolean>(true);
  const [showEstimatedPoints, setShowEstimatedPoints] = useState<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'local_only' | null>(null);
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

  // Seed ONLY genuinely recorded measurements (never fabricate interpolated WHO points as child data)
  const getInitialRealRecords = (prof: ChildProfile): GrowthRecord[] => {
    const age = computeChildAgeInMonths(prof);
    const records: GrowthRecord[] = [];

    if (age > 0 && (prof.birthWeightKg || prof.birthHeightCm)) {
      records.push({
        month: 0,
        weightKg: +(prof.birthWeightKg || 3.2).toFixed(1),
        heightCm: +(prof.birthHeightCm || 49.5).toFixed(1),
        headCircumferenceCm: prof.birthHeadCircumferenceCm ? +prof.birthHeadCircumferenceCm.toFixed(1) : undefined,
        date: prof.birthDate || (isEn ? 'At birth' : 'Saat Lahir'),
        note: isEn ? 'Recorded birth measurement' : 'Data Lahir Tercatat',
        isEstimated: false,
      });
    }

    records.push({
      month: age,
      weightKg: +(prof.weightKg || 7.5).toFixed(1),
      heightCm: +(prof.heightCm || 65).toFixed(1),
      headCircumferenceCm: prof.headCircumferenceCm ? +prof.headCircumferenceCm.toFixed(1) : undefined,
      date: format(new Date(), 'yyyy-MM-dd'),
      note: isEn ? 'Recorded measurement' : 'Pengukuran Tercatat',
      isEstimated: false,
    });

    return records;
  };

  // Load real growth records from Firestore profile first, falling back to local cache
  useEffect(() => {
    if (!profile) return;
    setCloudSyncStatus(null);
    const cacheKey = `growth_records_${profile.id}`;

    if (profile.growthHistory && profile.growthHistory.length > 0) {
      const normalized = profile.growthHistory
        .map((rec) => ({ ...rec, isEstimated: isEstimatedGrowthRecord(rec) }))
        .sort((a, b) => a.month - b.month);
      setGrowthRecords(normalized);
      if (profile.id) {
        localStorage.setItem(cacheKey, JSON.stringify(normalized));
      }
      return;
    }

    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed
            .map((rec: GrowthRecord) => ({ ...rec, isEstimated: isEstimatedGrowthRecord(rec) }))
            .sort((a: GrowthRecord, b: GrowthRecord) => a.month - b.month);
          setGrowthRecords(normalized);
          return;
        }
      } catch (e) {
        console.error('Error reading cached growth records', e);
      }
    }

    const initial = getInitialRealRecords(profile);
    setGrowthRecords(initial);
  }, [profile?.id, profile?.growthHistory]);

  const legacyEstimatedCount = useMemo(
    () => growthRecords.filter((rec) => isEstimatedGrowthRecord(rec)).length,
    [growthRecords],
  );

  const visibleGrowthRecords = useMemo(() => {
    const real = growthRecords.filter((rec) => !isEstimatedGrowthRecord(rec));
    if (showEstimatedPoints || real.length === 0) return growthRecords;
    return real;
  }, [growthRecords, showEstimatedPoints]);

  // Smooth WHO reference timeline merged with actual recorded months
  const chartData = useMemo(() => {
    if (!profile) return [];
    const gender = profile.gender;
    const metricKey = selectedMetric === 'all' || selectedMetric === 'weight' ? 'weight' : selectedMetric;
    const byMonth = new Map<number, GrowthRecord>();
    visibleGrowthRecords.forEach((rec) => byMonth.set(rec.month, rec));

    const maxMonth = Math.min(
      72,
      Math.max(
        12,
        liveAgeInMonths,
        ...visibleGrowthRecords.map((r) => r.month),
      ),
    );
    const axisMonths = new Set<number>([0, 3, 6, 9, 12, 15, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72].filter((m) => m <= maxMonth));
    axisMonths.add(maxMonth);
    visibleGrowthRecords.forEach((r) => axisMonths.add(r.month));

    return [...axisMonths]
      .sort((a, b) => a - b)
      .map((m) => {
        const rec = byMonth.get(m);
        const bands = getWhoSdBands(m, gender, metricKey);
        return {
          rawMonth: m,
          month: isEn ? `Mo ${m}` : `Bln ${m}`,
          weight: rec ? rec.weightKg : null,
          height: rec ? rec.heightCm : null,
          head: rec && rec.headCircumferenceCm ? rec.headCircumferenceCm : null,
          whoMedian: bands.median,
          whoSd3Neg: bands.sd3neg,
          whoSd2Neg: bands.sd2neg,
          whoSd2Pos: bands.sd2pos,
          whoSd3Pos: bands.sd3pos,
          hasMeasurement: Boolean(rec),
          isEstimated: rec ? isEstimatedGrowthRecord(rec) : false,
          date: rec?.date || '',
          note: rec?.note || '',
        };
      });
  }, [profile, visibleGrowthRecords, liveAgeInMonths, selectedMetric, isEn]);

  const recordedTableRows = useMemo(
    () => chartData.filter((row) => row.hasMeasurement),
    [chartData],
  );

  const selectedPointDetail = useMemo(() => {
    if (selectedChartMonth === null) return null;
    return chartData.find((item) => item.rawMonth === selectedChartMonth) || null;
  }, [chartData, selectedChartMonth]);

  const latestGrowthRecord = useMemo(() => {
    const real = growthRecords.filter((r) => !isEstimatedGrowthRecord(r));
    const source = real.length > 0 ? real : growthRecords;
    if (!source.length) return null;
    return source[source.length - 1];
  }, [growthRecords]);

  // WHO LMS Z-Score & Permenkes No. 2/2020 Nutritional Assessment (#5)
  const anthropometryAssessment = useMemo(() => {
    if (!profile) return null;
    const latest = latestGrowthRecord;
    const month = latest ? latest.month : liveAgeInMonths;
    const weightKg = latest ? latest.weightKg : profile.weightKg;
    const heightCm = latest ? latest.heightCm : profile.heightCm;
    const headCircumferenceCm = latest?.headCircumferenceCm ?? profile.headCircumferenceCm;
    if (!weightKg || !heightCm) return null;
    return assessChildAnthropometry({
      month,
      gender: profile.gender,
      weightKg,
      heightCm,
      headCircumferenceCm,
    });
  }, [profile, latestGrowthRecord, liveAgeInMonths]);

  const chartSummaryLabel = useMemo(() => {
    const childLabel = profile?.name || (isEn ? 'child' : 'anak');
    const latest = recordedTableRows[recordedTableRows.length - 1];
    if (!latest) {
      return isEn
        ? `Growth chart for ${childLabel}. No measurement records yet.`
        : `Grafik pertumbuhan ${childLabel}. Belum ada data pengukuran.`;
    }
    if (selectedMetric === 'weight') {
      return isEn
        ? `Weight-for-age WHO Z-score chart for ${childLabel} (${recordedTableRows.length} recorded measurements). Latest at month ${latest.rawMonth}: ${latest.weight} kg (WHO median ${latest.whoMedian} kg, -2 SD ${latest.whoSd2Neg} kg, +2 SD ${latest.whoSd2Pos} kg).`
        : `Grafik berat badan Z-Score WHO ${childLabel} (${recordedTableRows.length} pengukuran tercatat). Terkini bulan ke-${latest.rawMonth}: ${latest.weight} kg (Median WHO ${latest.whoMedian} kg, -2 SD ${latest.whoSd2Neg} kg, +2 SD ${latest.whoSd2Pos} kg).`;
    }
    if (selectedMetric === 'height') {
      return isEn
        ? `Height-for-age WHO Z-score chart for ${childLabel} (${recordedTableRows.length} recorded measurements). Latest at month ${latest.rawMonth}: ${latest.height} cm (WHO median ${latest.whoMedian} cm, -2 SD ${latest.whoSd2Neg} cm).`
        : `Grafik tinggi badan Z-Score WHO ${childLabel} (${recordedTableRows.length} pengukuran tercatat). Terkini bulan ke-${latest.rawMonth}: ${latest.height} cm (Median WHO ${latest.whoMedian} cm, -2 SD ${latest.whoSd2Neg} cm).`;
    }
    if (selectedMetric === 'head') {
      return isEn
        ? `Head circumference WHO chart for ${childLabel}. Latest at month ${latest.rawMonth}: ${latest.head || '-'} cm (WHO median ${latest.whoMedian} cm).`
        : `Grafik lingkar kepala WHO ${childLabel}. Terkini bulan ke-${latest.rawMonth}: ${latest.head || '-'} cm (Median WHO ${latest.whoMedian} cm).`;
    }
    return isEn
      ? `Combined growth chart for ${childLabel} (${recordedTableRows.length} recorded measurements).`
      : `Grafik semua metrik pertumbuhan ${childLabel} (${recordedTableRows.length} pengukuran tercatat).`;
  }, [recordedTableRows, isEn, profile?.name, selectedMetric]);

  const handleCleanupLegacyEstimated = async () => {
    if (!profile?.id || !auth.currentUser) return;
    const realOnly = growthRecords.filter((rec) => !isEstimatedGrowthRecord(rec));
    if (realOnly.length === 0) return;
    setGrowthRecords(realOnly);
    localStorage.setItem(`growth_records_${profile.id}`, JSON.stringify(realOnly));
    const latestRec = realOnly[realOnly.length - 1];
    try {
      await updateDoc(doc(db, 'childProfiles', profile.id), {
        userId: auth.currentUser.uid,
        name: profile.name,
        gender: profile.gender,
        ageInMonths: liveAgeInMonths,
        weightKg: latestRec.weightKg,
        heightCm: latestRec.heightCm,
        ...(latestRec.headCircumferenceCm !== undefined ? { headCircumferenceCm: latestRec.headCircumferenceCm } : {}),
        growthHistory: realOnly,
        updatedAt: serverTimestamp(),
      });
      onUpdateProfile?.({ ...profile, growthHistory: realOnly });
      setCloudSyncStatus('synced');
      setExportStatus(isEn ? 'Legacy estimated points removed.' : 'Titik estimasi lama berhasil dibersihkan.');
      window.setTimeout(() => setExportStatus(null), 3500);
    } catch {
      setCloudSyncStatus('local_only');
    }
  };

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
      const currentAge = liveAgeInMonths;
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
      note: formNote.trim() || undefined,
      isEstimated: false,
    };

    const updatedRecords = [...growthRecords];
    const existingIdx = updatedRecords.findIndex(r => r.month === monthNum);
    if (existingIdx >= 0) {
      updatedRecords[existingIdx] = newRecord;
    } else {
      updatedRecords.push(newRecord);
    }

    updatedRecords.sort((a, b) => a.month - b.month);
    const realOnly = updatedRecords.filter((r) => !isEstimatedGrowthRecord(r));
    const latestRec = (realOnly.length > 0 ? realOnly : updatedRecords)[(realOnly.length > 0 ? realOnly : updatedRecords).length - 1];

    const updatedProfile: ChildProfile = {
      ...profile,
      ageInMonths: liveAgeInMonths,
      weightKg: latestRec.weightKg,
      heightCm: latestRec.heightCm,
      headCircumferenceCm: latestRec.headCircumferenceCm,
      growthHistory: updatedRecords,
    };

    // Firestore-first persistence (#6) with explicit sync state feedback
    let syncedToCloud = false;
    if (auth.currentUser && profile.id) {
      try {
        const docRef = doc(db, 'childProfiles', profile.id);
        await updateDoc(docRef, {
          userId: auth.currentUser.uid,
          name: profile.name,
          gender: profile.gender,
          ageInMonths: liveAgeInMonths,
          weightKg: latestRec.weightKg,
          heightCm: latestRec.heightCm,
          headCircumferenceCm: latestRec.headCircumferenceCm,
          growthHistory: updatedRecords,
          updatedAt: serverTimestamp(),
        });
        syncedToCloud = true;
      } catch (err) {
        console.warn('Firestore update failed; retained locally:', err);
      }
    }

    setGrowthRecords(updatedRecords);
    if (profile.id) {
      localStorage.setItem(`growth_records_${profile.id}`, JSON.stringify(updatedRecords));
    }
    setCloudSyncStatus(syncedToCloud ? 'synced' : 'local_only');
    onUpdateProfile?.(updatedProfile);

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
    const months = liveAgeInMonths;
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
      ...(selectedMetric === 'weight' || selectedMetric === 'all'
        ? [
            {
              key: 'weight',
              header: isEn ? 'Weight (kg)' : 'Berat (kg)',
              align: 'right' as const,
              render: (row: (typeof chartData)[number]) => (row.weight !== null ? `${row.weight} kg` : '-'),
            },
          ]
        : []),
      ...(selectedMetric === 'height' || selectedMetric === 'all'
        ? [
            {
              key: 'height',
              header: isEn ? 'Height (cm)' : 'Tinggi (cm)',
              align: 'right' as const,
              render: (row: (typeof chartData)[number]) => (row.height !== null ? `${row.height} cm` : '-'),
            },
          ]
        : []),
      ...(selectedMetric === 'head' || selectedMetric === 'all'
        ? [
            {
              key: 'head',
              header: isEn ? 'Head (cm)' : 'LK (cm)',
              align: 'right' as const,
              render: (row: (typeof chartData)[number]) => (row.head ? `${row.head} cm` : '-'),
            },
          ]
        : []),
      {
        key: 'who',
        header: isEn ? 'WHO Median (-2/+2 SD)' : 'Median WHO (-2/+2 SD)',
        align: 'right',
        render: (row) => {
          const unit = selectedMetric === 'weight' || selectedMetric === 'all' ? 'kg' : 'cm';
          return `${row.whoMedian} ${unit} (${row.whoSd2Neg}–${row.whoSd2Pos})`;
        },
      },
      {
        key: 'date',
        header: isEn ? 'Date / Note' : 'Tanggal / Catatan',
        render: (row) => (
          <div className="min-w-[120px]">
            <div className="font-medium text-xs flex items-center gap-1.5">
              <span>{row.date || '-'}</span>
              {row.isEstimated && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                  {isEn ? 'Est.' : 'Estimasi'}
                </span>
              )}
            </div>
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
                               {formatChildAgeLabel(computeChildAgeInMonths(p), isEn)}
                             </span>
                          </button>
                        ))}
                        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2">
                          <button
                            type="button"
                            onClick={openEditProfileModal}
                            className="w-full justify-center min-h-10 px-3 flex items-center gap-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl transition-all text-xs font-bold cursor-pointer"
                          >
                            <Settings2 className="w-4 h-4" aria-hidden="true" />
                            <span>{isEn ? 'Edit / Manage Profile' : 'Edit / Kelola Profil Anak'}</span>
                          </button>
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
      <div className="flex items-center justify-between mb-1 px-1 gap-2">
         <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">{t('dashboard.overview')}</h2>
         <button
           type="button"
           onClick={openEditProfileModal}
           className="min-h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-[#5EEAD4] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
         >
           <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
           <span>{isEn ? 'Edit Child Profile' : 'Edit Profil Anak'}</span>
         </button>
      </div>

      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Usia (Dynamic from birthDate) */}
        <div className="bg-white dark:bg-[#111A2B] p-5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-card hover:shadow-raised transition-all">
           <div className="flex justify-between items-start">
             <span className="font-semibold text-slate-500 dark:text-slate-400 text-xs sm:text-sm">{t('dashboard.child_age')}</span>
             <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
               <span className="text-sm">{profile.gender === 'Perempuan' ? '👧' : '👦'}</span>
             </div>
           </div>
           <div className="mt-4">
             <div className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none text-slate-900 dark:text-white tabular-nums mb-1">
               {liveAgeInMonths}
             </div>
             <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-1.5">
                <span className="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">{t('dashboard.month')}</span>
                <span>{profile.birthDate ? (isEn ? 'Auto-updated' : 'Otomatis') : t('dashboard.actual')}</span>
                {profile.gestationalAgeWeeks && profile.gestationalAgeWeeks < 37 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                    {isEn ? `Preterm ${profile.gestationalAgeWeeks}w` : `Prematur ${profile.gestationalAgeWeeks} mgg`}
                  </span>
                )}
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
                       {isEn ? 'WHO LMS Z-Score' : 'Standar Z-Score WHO'}
                     </span>
                     {cloudSyncStatus === 'synced' && (
                       <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                         <Cloud className="w-3 h-3" aria-hidden="true" />
                         <span>{isEn ? 'Cloud synced' : 'Tersimpan Cloud'}</span>
                       </span>
                     )}
                     {cloudSyncStatus === 'local_only' && (
                       <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                         <CloudOff className="w-3 h-3" aria-hidden="true" />
                         <span>{isEn ? 'Saved locally' : 'Tersimpan Lokal'}</span>
                       </span>
                     )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                     {isEn
                       ? 'WHO reference curves (-3 SD, -2 SD, Median, +2 SD, +3 SD) compared against your child’s recorded measurements.'
                       : 'Kurva acuan WHO (-3 SD, -2 SD, Median, +2 SD, +3 SD) dibandingkan dengan pengukuran nyata anak Anda.'}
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

            {legacyEstimatedCount > 0 && (
              <div className="mb-4 p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  {isEn
                    ? `${legacyEstimatedCount} legacy estimated WHO points are hidden so only real measurements appear.`
                    : `${legacyEstimatedCount} titik estimasi WHO lama disembunyikan agar grafik hanya menampilkan pengukuran nyata.`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEstimatedPoints((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-bold cursor-pointer"
                  >
                    {showEstimatedPoints
                      ? isEn ? 'Hide Estimated' : 'Sembunyikan Estimasi'
                      : isEn ? 'Show Estimated' : 'Tampilkan Estimasi'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCleanupLegacyEstimated()}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                  >
                    {isEn ? 'Remove Legacy Points' : 'Bersihkan Estimasi Lama'}
                  </button>
                </div>
              </div>
            )}

            {/* Metric Selector Tabs + SD Bands Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100 dark:border-slate-800">
               <SegmentedTabs
                 items={metricTabs}
                 value={selectedMetric}
                 onChange={(val) => setSelectedMetric(val)}
                 ariaLabel={isEn ? 'Select growth chart metric' : 'Pilih metrik grafik pertumbuhan'}
               />

               <div className="flex items-center flex-wrap gap-2 text-xs font-semibold">
                 {selectedMetric !== 'all' && (
                   <button
                     type="button"
                     onClick={() => setShowSdBands((v) => !v)}
                     aria-pressed={showSdBands}
                     className={cn(
                       'px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer',
                       showSdBands
                         ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-800 text-[#0F766E] dark:text-[#5EEAD4]'
                         : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300',
                     )}
                   >
                     {showSdBands
                       ? isEn ? 'SD Bands: ON' : 'Pita SD: Aktif'
                       : isEn ? 'SD Bands: OFF' : 'Pita SD: Mati'}
                   </button>
                 )}
                 {latestGrowthRecord && (
                   <>
                     {(selectedMetric === 'weight' || selectedMetric === 'all') && (
                       <span className="px-2.5 py-1 rounded-lg bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] border border-[#CCFBF1] dark:border-teal-800/60 tabular-nums">
                          <span aria-hidden="true">⚖️ </span>{latestGrowthRecord.weightKg} kg
                       </span>
                     )}
                     {(selectedMetric === 'height' || selectedMetric === 'all') && (
                       <span className="px-2.5 py-1 rounded-lg bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300 border border-[#BAE6FD] dark:border-sky-800/60 tabular-nums">
                          <span aria-hidden="true">📏 </span>{latestGrowthRecord.heightCm} cm
                       </span>
                     )}
                     {(selectedMetric === 'head' || selectedMetric === 'all') && Boolean(latestGrowthRecord.headCircumferenceCm) && (
                       <span className="px-2.5 py-1 rounded-lg bg-[#F5F3FF] dark:bg-purple-950/40 text-[#6D28D9] dark:text-purple-300 border border-[#DDD6FE] dark:border-purple-800/60 tabular-nums">
                          <span aria-hidden="true">◉ </span>{latestGrowthRecord.headCircumferenceCm} cm
                       </span>
                     )}
                   </>
                 )}
               </div>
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
              rows={recordedTableRows}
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
                                        {d.hasMeasurement ? (
                                          <>
                                            {(selectedMetric === 'weight' || selectedMetric === 'all') && (
                                              <div className="flex items-center justify-between">
                                                 <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                                    <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" aria-hidden="true"></span>
                                                    {isEn ? 'Weight:' : 'Berat Badan:'}
                                                 </span>
                                                 <span className="font-bold text-slate-900 dark:text-white">{d.weight !== null ? `${d.weight} kg` : '-'}</span>
                                              </div>
                                            )}
                                            {(selectedMetric === 'height' || selectedMetric === 'all') && (
                                              <div className="flex items-center justify-between">
                                                 <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0284C7]" aria-hidden="true"></span>
                                                    {isEn ? 'Height:' : 'Tinggi Badan:'}
                                                 </span>
                                                 <span className="font-bold text-slate-900 dark:text-white">{d.height !== null ? `${d.height} cm` : '-'}</span>
                                              </div>
                                            )}
                                            {(selectedMetric === 'head' || selectedMetric === 'all') && (
                                              <div className="flex items-center justify-between">
                                                 <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                                                    <span className="w-2.5 h-2.5 rounded-full border-2 border-[#7C3AED]" aria-hidden="true"></span>
                                                    {isEn ? 'Head Circ.:' : 'Lingkar Kepala:'}
                                                 </span>
                                                 <span className="font-bold text-slate-900 dark:text-white">{d.head ? `${d.head} cm` : '-'}</span>
                                              </div>
                                            )}
                                          </>
                                        ) : (
                                          <div className="text-[11px] italic text-slate-500 dark:text-slate-400">
                                            {isEn ? 'No child measurement recorded at this age' : 'Belum ada pengukuran tercatat pada usia ini'}
                                          </div>
                                        )}
                                        {selectedMetric !== 'all' && (
                                          <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                                            <div className="flex items-center justify-between">
                                              <span className="text-slate-600 dark:text-slate-300 font-medium">{isEn ? 'WHO Median (0 SD):' : 'Median WHO (0 SD):'}</span>
                                              <span className="font-bold text-slate-800 dark:text-slate-100">{d.whoMedian}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-amber-700 dark:text-amber-300">
                                              <span>-2 SD / +2 SD:</span>
                                              <span className="font-semibold">{d.whoSd2Neg} – {d.whoSd2Pos}</span>
                                            </div>
                                            <div className="flex items-center justify-between text-rose-700 dark:text-rose-300">
                                              <span>-3 SD / +3 SD:</span>
                                              <span className="font-semibold">{d.whoSd3Neg} – {d.whoSd3Pos}</span>
                                            </div>
                                          </div>
                                        )}
                                     </div>
                                  </div>
                               );
                            }
                            return null;
                         }}
                      />

                      {/* WHO Z-Score SD Reference Bands (-3, -2, Median, +2, +3 SD) */}
                      {selectedMetric !== 'all' && showSdBands && (
                        <>
                          <Area type="monotone" dataKey="whoSd3Pos" name="+3 SD" stroke="#F43F5E" strokeOpacity={0.55} strokeWidth={1.25} strokeDasharray="3 3" fill="none" dot={false} />
                          <Area type="monotone" dataKey="whoSd2Pos" name="+2 SD" stroke="#F59E0B" strokeOpacity={0.65} strokeWidth={1.25} strokeDasharray="4 4" fill="none" dot={false} />
                          <Area type="monotone" dataKey="whoSd2Neg" name="-2 SD" stroke="#F59E0B" strokeOpacity={0.75} strokeWidth={1.4} strokeDasharray="4 4" fill="none" dot={false} />
                          <Area type="monotone" dataKey="whoSd3Neg" name="-3 SD" stroke="#E11D48" strokeOpacity={0.75} strokeWidth={1.4} strokeDasharray="3 3" fill="none" dot={false} />
                        </>
                      )}

                      {/* Median WHO Dashed Line (#64748B) */}
                      {selectedMetric !== 'all' && (
                        <Area 
                          type="monotone" 
                          dataKey="whoMedian" 
                          name={isEn ? 'WHO Median (0 SD)' : 'Median WHO (0 SD)'}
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
                           connectNulls
                           name={isEn ? 'Weight (kg)' : 'Berat (kg)'}
                           stroke="#0D9488" 
                           strokeWidth={3} 
                           fillOpacity={1} 
                           fill="url(#colorWeight)"
                           dot={{ r: 4, fill: '#0D9488', stroke: '#fff', strokeWidth: 1.5 }}
                           activeDot={{ r: 6, fill: '#0D9488', stroke: '#fff', strokeWidth: 2 }} 
                         />
                      )}
                      {(selectedMetric === 'height' || selectedMetric === 'all') && (
                         <Area 
                           type="monotone" 
                           dataKey="height" 
                           connectNulls
                           name={isEn ? 'Height (cm)' : 'Tinggi (cm)'}
                           stroke="#0284C7" 
                           strokeWidth={3}
                           strokeDasharray={selectedMetric === 'all' ? '6 3' : undefined}
                           fillOpacity={1} 
                           fill="url(#colorHeight)"
                           dot={{ r: 4, fill: '#fff', stroke: '#0284C7', strokeWidth: 2 }}
                           activeDot={{ r: 6, fill: '#0284C7', stroke: '#fff', strokeWidth: 2 }} 
                         />
                      )}
                      {(selectedMetric === 'head' || selectedMetric === 'all') && (
                         <Area 
                           type="monotone" 
                           dataKey="head" 
                           connectNulls
                           name={isEn ? 'Head Circ. (cm)' : 'Lingkar Kepala (cm)'}
                           stroke="#7C3AED" 
                           strokeWidth={3}
                           strokeDasharray={selectedMetric === 'all' ? '2 3' : undefined}
                           fillOpacity={1} 
                           fill="url(#colorHead)"
                           dot={{ r: 4, fill: '#7C3AED', stroke: '#fff', strokeWidth: 1.5 }}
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
                    {selectedPointDetail.hasMeasurement ? (
                      <>
                        {(selectedMetric === 'weight' || selectedMetric === 'all') && (
                          <span>{isEn ? 'Weight' : 'Berat'}: <strong>{selectedPointDetail.weight !== null ? `${selectedPointDetail.weight} kg` : '-'}</strong></span>
                        )}
                        {(selectedMetric === 'height' || selectedMetric === 'all') && (
                          <span>{isEn ? 'Height' : 'Tinggi'}: <strong>{selectedPointDetail.height !== null ? `${selectedPointDetail.height} cm` : '-'}</strong></span>
                        )}
                        {(selectedMetric === 'head' || selectedMetric === 'all') && (
                          <span>{isEn ? 'Head' : 'LK'}: <strong>{selectedPointDetail.head ? `${selectedPointDetail.head} cm` : '-'}</strong></span>
                        )}
                      </>
                    ) : (
                      <span className="italic">{isEn ? 'WHO reference point (no measurement recorded)' : 'Titik acuan WHO (belum ada pengukuran tercatat)'}</span>
                    )}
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
                      if (matched) {
                        handleOpenGrowthModal(matched);
                      } else {
                        setEditingRecordMonth(null);
                        setFormMonth(selectedPointDetail.rawMonth);
                        setFormWeight(String(profile.weightKg ?? 7.5));
                        setFormHeight(String(profile.heightCm ?? 65));
                        setFormHeadCircumference(String(profile.headCircumferenceCm ?? 42));
                        setFormDate(format(new Date(), 'yyyy-MM-dd'));
                        setFormNote('');
                        setFormError(null);
                        setSaveStatus('idle');
                        setIsGrowthModalOpen(true);
                      }
                    }}
                    className="min-h-11 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{selectedPointDetail.hasMeasurement ? (isEn ? 'Edit' : 'Ubah') : (isEn ? 'Log Here' : 'Catat di Sini')}</span>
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
            
            {/* WHO Nutritional Status Summary Cards in Universal Units (Permenkes RI No. 2/2020) */}
            {anthropometryAssessment && (
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
                    <span>{isEn ? 'WHO Anthropometry Status (Permenkes No. 2/2020)' : 'Status Antropometri WHO (Permenkes No. 2/2020)'}</span>
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  {[
                    anthropometryAssessment.wfa,
                    anthropometryAssessment.lhfa,
                    anthropometryAssessment.bmifa,
                    anthropometryAssessment.hcfa,
                  ]
                    .filter((item): item is NonNullable<typeof item> => item !== null)
                    .map((item) => {
                      const meta = INDICATOR_UNIVERSAL_LABELS[item.indicator];
                      return (
                        <div
                          key={item.indicator}
                          className={cn('p-3 rounded-2xl border space-y-1', NUTRITIONAL_TONE_CLASSES[item.tone])}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-extrabold tracking-wide">
                            <span>{isEn ? meta.titleEn : meta.titleId}</span>
                            <span className="tabular-nums font-black text-xs whitespace-nowrap shrink-0">
                              {item.actualValue} {item.unit}
                            </span>
                          </div>
                          <div className="text-xs font-bold leading-snug">
                            {isEn ? item.labelEn : item.labelId}
                          </div>
                          <div className="text-[11px] opacity-85 tabular-nums">
                            {isEn ? meta.rangeEn : meta.rangeId}: {item.normalMin}–{item.normalMax} {item.unit}
                          </div>
                        </div>
                      );
                    })}
                </div>
                <DisclaimerNote
                  compact
                  text={
                    isEn
                      ? 'Status classifications and normal ranges follow WHO Child Growth Standards & Permenkes RI No. 2/2020 for early home monitoring, not a medical diagnosis. Confirm out-of-range values with a pediatrician or Puskesmas.'
                      : 'Status dan rentang normal mengacu pada Standar Antropometri WHO & Permenkes RI No. 2/2020 sebagai alat pantau awal, bukan diagnosis klinis. Konfirmasikan hasil di luar rentang normal ke dokter anak atau Puskesmas.'
                  }
                />
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
               <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                  {isEn
                    ? `${recordedTableRows.length} recorded measurement point(s)`
                    : `${recordedTableRows.length} titik pengukuran nyata tercatat`}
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

      {/* Pelacak Imunisasi & Vitamin A + Edukasi Tumbuh Kembang Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {onOpenImmunization && (
          <div className="bg-gradient-to-r from-sky-900/5 via-teal-900/5 to-slate-50 dark:from-sky-950/35 dark:via-teal-950/20 dark:to-[#111A2B] rounded-3xl p-6 border border-sky-100 dark:border-sky-900/50 shadow-sm flex flex-col justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#0284C7] text-white flex items-center justify-center shrink-0 shadow-md">
                <Syringe className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <span className="text-[11px] font-bold text-[#0284C7] dark:text-sky-400 uppercase tracking-wider">
                  {isEn ? 'Digital KIA Book • Kemenkes / IDAI' : 'Buku KIA Digital • Kemenkes / IDAI'}
                </span>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 tracking-tight mt-0.5">
                  {isEn ? 'Immunization, Vitamin A & Deworming Tracker' : 'Pelacak Imunisasi Dasar, Vitamin A & Obat Cacing'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                  {isEn
                    ? 'Track national immunization doses (HB0, BCG, Polio, DPT-HB-Hib, PCV, MR), February/August Vitamin A capsules, and deworming schedules.'
                    : 'Catat jadwal imunisasi nasional (HB0, BCG, Polio, DPT-HB-Hib, PCV, MR), kapsul Vitamin A (Februari & Agustus), serta obat cacing berkala.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenImmunization}
              className="w-full sm:w-max h-11 px-5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <span>{isEn ? 'Open Immunization Tracker' : 'Buka Jadwal Imunisasi'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className={cn(
          'bg-gradient-to-r from-teal-900/5 via-emerald-900/5 to-slate-50 dark:from-teal-950/40 dark:via-emerald-950/20 dark:to-[#111A2B] rounded-3xl p-6 border border-teal-100 dark:border-teal-900/50 shadow-sm flex flex-col justify-between gap-5',
          !onOpenImmunization && 'lg:col-span-2',
        )}>
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center shrink-0 shadow-md">
              <BookOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-[#0F766E] dark:text-teal-400 uppercase tracking-wider">
                {language === 'en' ? 'Child Development Hub • Kemenkes RI' : 'Fitur Edukasi & Stimulasi • Kemenkes RI'}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50 tracking-tight mt-0.5">
                {language === 'en' ? 'Parenting Guidance & Recommended Activities' : 'Panduan Stimulasi & Rekomendasi Aktivitas Orang Tua'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {language === 'en'
                  ? 'Explore customized parenting tips, aspect-based home activities, and trusted medical resources from Kemenkes RI, IDAI, WHO, and UNICEF.'
                  : 'Temukan rekomendasi aktivitas fisik, bicara, kemandirian, dan panduan resmi dari Kemenkes RI, IDAI, WHO, dan UNICEF sesuai kategori hasil skrining.'}
              </p>
            </div>
          </div>

          {onOpenEdukasi && (
            <button
              type="button"
              onClick={onOpenEdukasi}
              className="w-full sm:w-max h-11 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
            >
              <span>{language === 'en' ? 'Explore Education Hub' : 'Buka Panduan Edukasi'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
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
                  {opt < liveAgeInMonths
                    ? isEn ? 'Evaluate foundational milestones' : 'Evaluasi kemampuan dasar'
                    : isEn ? 'Evaluate advanced milestones' : 'Evaluasi kemampuan lanjutan'}
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </ModalSheet>

      {/* Modal Edit & Hapus Profil Anak (#4) */}
      <ModalSheet
        open={isEditProfileOpen}
        onClose={() => {
          setIsEditProfileOpen(false);
          setConfirmDeleteChild(false);
        }}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-xl"
        title={isEn ? 'Edit Child Profile' : 'Edit Profil Anak'}
        description={
          isEn
            ? 'Update child identity, birth date (age recalculates automatically), and optional birth history.'
            : 'Perbarui identitas anak, tanggal lahir (usia dihitung otomatis), dan riwayat kelahiran opsional.'
        }
        headerIcon={
          <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center">
            <Settings2 className="w-5 h-5" aria-hidden="true" />
          </div>
        }
      >
        <form onSubmit={handleSaveProfileEdit} className="space-y-4">
          {editError && <LiveStatusBanner tone="error">{editError}</LiveStatusBanner>}

          <FormField label={isEn ? 'Child Name' : 'Nama Lengkap Anak'} required>
            {(props) => (
              <input
                {...props}
                required
                maxLength={100}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className={MOBILE_INPUT_CLASS}
              />
            )}
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label={isEn ? 'Gender' : 'Jenis Kelamin'} required>
              {(props) => (
                <select
                  {...props}
                  value={editGender}
                  onChange={(e) => setEditGender(e.target.value as 'Laki-laki' | 'Perempuan')}
                  className={MOBILE_INPUT_CLASS}
                >
                  <option value="Laki-laki">{isEn ? 'Boy' : 'Laki-laki'}</option>
                  <option value="Perempuan">{isEn ? 'Girl' : 'Perempuan'}</option>
                </select>
              )}
            </FormField>

            <FormField label={isEn ? 'Date of Birth' : 'Tanggal Lahir'}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={editBirthDate}
                  onChange={(e) => setEditBirthDate(e.target.value)}
                  className={MOBILE_INPUT_CLASS}
                />
              )}
            </FormField>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isEn ? 'Birth History (Optional)' : 'Riwayat Kelahiran (Opsional)'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <FormField label={isEn ? 'Birth Wt (kg)' : 'BB Lahir (kg)'}>
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    step="0.05"
                    inputMode="decimal"
                    placeholder="3.2"
                    value={editBirthWeight}
                    onChange={(e) => setEditBirthWeight(e.target.value)}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'Birth Len (cm)' : 'PB Lahir (cm)'}>
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    placeholder="49.5"
                    value={editBirthHeight}
                    onChange={(e) => setEditBirthHeight(e.target.value)}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'Birth HC (cm)' : 'LK Lahir (cm)'}>
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    placeholder="34.0"
                    value={editBirthHead}
                    onChange={(e) => setEditBirthHead(e.target.value)}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
              <FormField label={isEn ? 'Gestation (wks)' : 'Usia Hamil (mgg)'}>
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    min="22"
                    max="44"
                    inputMode="numeric"
                    placeholder="39"
                    value={editGestation}
                    onChange={(e) => setEditGestation(e.target.value)}
                    className={MOBILE_INPUT_CLASS}
                  />
                )}
              </FormField>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            {onDeleteProfile ? (
              !confirmDeleteChild ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteChild(true)}
                  className="min-h-11 px-3.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>{isEn ? 'Delete Profile' : 'Hapus Profil'}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-1.5 rounded-xl">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                    {isEn ? 'Delete permanently?' : 'Hapus permanen?'}
                  </span>
                  <button
                    type="button"
                    disabled={deletingChild}
                    onClick={() => void handleConfirmDeleteProfile()}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {deletingChild ? '...' : isEn ? 'Yes' : 'Ya'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteChild(false)}
                    className="px-2 py-1 rounded-lg text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'Batal'}
                  </button>
                </div>
              )
            ) : <span />}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="min-h-11 px-4 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>{editSaving ? (isEn ? 'Saving...' : 'Menyimpan...') : (isEn ? 'Save Changes' : 'Simpan Perubahan')}</span>
              </button>
            </div>
          </div>
        </form>
      </ModalSheet>
    </motion.div>
  );
}
