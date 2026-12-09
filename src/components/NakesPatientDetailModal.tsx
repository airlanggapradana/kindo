import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Activity,
  Baby,
  CheckCircle2,
  ClipboardList,
  FileText,
  Loader2,
  Scale,
  Send,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../lib/firebase';
import { cn } from '../lib/utils';
import { computeChildAgeInMonths, formatChildAgeLabel } from '../lib/childAge';
import {
  assessChildAnthropometry,
  getWhoSdBands,
  isEstimatedGrowthRecord,
} from '../lib/whoGrowth';
import { QUESTIONS_DATA } from '../data/questions';
import {
  IMMUNIZATION_SCHEDULE,
  evaluateImmunizationStatus,
  summarizeImmunizationProgress,
} from '../data/immunizationSchedule';
import { useLanguage } from '../contexts/LanguageContext';
import type {
  ChildProfile,
  ClinicalSoapNote,
  ImmunizationRecord,
  QuestionnaireResult,
  UserProfile,
} from '../types';
import ModalSheet from './ui/ModalSheet';
import StatusBadge from './domain/StatusBadge';
import DisclaimerNote from './domain/DisclaimerNote';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';
import { LiveStatusBanner } from './ui/LiveStatus';

export interface NakesPatientChild extends ChildProfile {
  history: QuestionnaireResult[];
}

export interface NakesPatientRecord extends UserProfile {
  children: NakesPatientChild[];
}

interface NakesPatientDetailModalProps {
  open: boolean;
  onClose: () => void;
  nakesProfile: UserProfile;
  patient: NakesPatientRecord | null;
  initialChildId?: string;
}

type DetailTab = 'growth' | 'kpsp' | 'immunization' | 'soap';

export default function NakesPatientDetailModal({
  open,
  onClose,
  nakesProfile,
  patient,
  initialChildId,
}: NakesPatientDetailModalProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<DetailTab>('growth');
  const [chartMetric, setChartMetric] = useState<'weight' | 'height' | 'head'>('weight');

  const [immunizations, setImmunizations] = useState<ImmunizationRecord[]>([]);
  const [soapNotes, setSoapNotes] = useState<ClinicalSoapNote[]>([]);
  const [loadingSubData, setLoadingSubData] = useState(false);

  // SOAP editor form
  const [subjective, setSubjective] = useState('');
  const [objective, setObjective] = useState('');
  const [assessment, setAssessment] = useState('');
  const [plan, setPlan] = useState('');
  const [sharedWithParent, setSharedWithParent] = useState(true);
  const [resolveFollowUp, setResolveFollowUp] = useState(false);
  const [savingSoap, setSavingSoap] = useState(false);
  const [soapFeedback, setSoapFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open || !patient) return;
    const defaultChild =
      patient.children.find((c) => c.id === initialChildId) || patient.children[0];
    setSelectedChildId(defaultChild?.id || '');
    setActiveTab('growth');
    setSoapFeedback(null);
  }, [open, patient, initialChildId]);

  const activeChild = useMemo(
    () => patient?.children.find((c) => c.id === selectedChildId) || patient?.children[0] || null,
    [patient, selectedChildId],
  );

  const liveAgeMonths = useMemo(
    () => (activeChild ? computeChildAgeInMonths(activeChild) : 0),
    [activeChild],
  );

  // Load child immunizations & clinical SOAP notes when activeChild changes
  useEffect(() => {
    if (!open || !patient || !activeChild?.id) {
      setImmunizations([]);
      setSoapNotes([]);
      return;
    }
    let cancelled = false;
    setLoadingSubData(true);

    Promise.all([
      getDocs(
        query(
          collection(db, 'childImmunizations'),
          where('userId', '==', patient.uid),
          where('profileId', '==', activeChild.id),
        ),
      ).catch(() => null),
      getDocs(
        query(
          collection(db, 'clinicalNotes'),
          where('userId', '==', patient.uid),
          where('profileId', '==', activeChild.id),
        ),
      ).catch(() => null),
    ])
      .then(([immSnap, notesSnap]) => {
        if (cancelled) return;
        const immList = (immSnap?.docs || []).map(
          (d) => ({ id: d.id, ...d.data() }) as ImmunizationRecord,
        );
        const noteList = (notesSnap?.docs || []).map(
          (d) => ({ id: d.id, ...d.data() }) as ClinicalSoapNote,
        );
        noteList.sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setImmunizations(immList);
        setSoapNotes(noteList);
      })
      .finally(() => {
        if (!cancelled) setLoadingSubData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, patient, activeChild?.id]);

  const anthropometry = useMemo(() => {
    if (!activeChild) return null;
    return assessChildAnthropometry({
      month: liveAgeMonths,
      gender: activeChild.gender,
      weightKg: activeChild.weightKg,
      heightCm: activeChild.heightCm,
      headCircumferenceCm: activeChild.headCircumferenceCm,
    });
  }, [activeChild, liveAgeMonths]);

  // Build WHO SD curve + real child measurements chart dataset
  const chartData = useMemo(() => {
    if (!activeChild) return [];
    const realPoints = (activeChild.growthHistory || []).filter((r) => !isEstimatedGrowthRecord(r));
    const byMonth = new Map<number, number>();
    for (const pt of realPoints) {
      const val =
        chartMetric === 'weight'
          ? pt.weightKg
          : chartMetric === 'height'
            ? pt.heightCm
            : pt.headCircumferenceCm;
      if (typeof val === 'number' && val > 0) {
        byMonth.set(Math.round(pt.month), val);
      }
    }
    const latestVal =
      chartMetric === 'weight'
        ? activeChild.weightKg
        : chartMetric === 'height'
          ? activeChild.heightCm
          : activeChild.headCircumferenceCm;
    if (typeof latestVal === 'number' && latestVal > 0 && !byMonth.has(liveAgeMonths)) {
      byMonth.set(liveAgeMonths, latestVal);
    }

    const maxMonth = Math.min(72, Math.max(12, liveAgeMonths + 6, ...Array.from(byMonth.keys())));
    const months = new Set<number>([0, maxMonth, liveAgeMonths]);
    const step = maxMonth <= 24 ? 3 : 6;
    for (let m = 0; m <= maxMonth; m += step) months.add(m);
    byMonth.forEach((_, m) => months.add(m));

    return Array.from(months)
      .sort((a, b) => a - b)
      .map((m) => {
        const bands = getWhoSdBands(m, activeChild.gender, chartMetric);
        return {
          month: m,
          label: `${m} bln`,
          childVal: byMonth.get(m) ?? null,
          sd3neg: bands.sd3neg,
          sd2neg: bands.sd2neg,
          median: bands.median,
          sd2pos: bands.sd2pos,
          sd3pos: bands.sd3pos,
        };
      });
  }, [activeChild, chartMetric, liveAgeMonths]);

  const immByCode = useMemo(() => {
    const map = new Map<string, ImmunizationRecord>();
    immunizations.forEach((r) => map.set(r.vaccineCode, r));
    return map;
  }, [immunizations]);

  const immSummary = useMemo(
    () => summarizeImmunizationProgress(liveAgeMonths, immByCode),
    [liveAgeMonths, immByCode],
  );

  const latestHighRiskScreening = useMemo(
    () => activeChild?.history?.find((h) => h.totalScore < 7) || null,
    [activeChild],
  );

  const handleSaveSoap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !activeChild?.id || !assessment.trim() || !plan.trim()) return;
    setSavingSoap(true);
    setSoapFeedback(null);
    try {
      const payload = {
        userId: patient.uid,
        profileId: activeChild.id,
        childName: activeChild.name,
        nakesId: nakesProfile.uid,
        nakesName: nakesProfile.name || nakesProfile.email,
        subjective: subjective.trim(),
        objective:
          objective.trim() ||
          `Usia ${liveAgeMonths} bln | BB ${activeChild.weightKg} kg (Z: ${anthropometry?.wfa.zScore ?? '-'}) | TB ${activeChild.heightCm} cm (Z: ${anthropometry?.lhfa.zScore ?? '-'})`,
        assessment: assessment.trim(),
        plan: plan.trim(),
        sharedWithParent,
        ...(latestHighRiskScreening?.id ? { followUpResultId: latestHighRiskScreening.id } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, 'clinicalNotes'), payload);
      setSoapNotes((prev) => [
        { id: docRef.id, ...payload, createdAt: { toDate: () => new Date() } },
        ...prev,
      ]);

      // Link to followUps queue when high-risk KPSP screening exists
      if (latestHighRiskScreening?.id) {
        await updateDoc(doc(db, 'followUps', latestHighRiskScreening.id), {
          status: resolveFollowUp ? 'resolved' : 'consulted',
          note: `${assessment.trim()} — ${plan.trim()}`.slice(0, 500),
          lastActionAt: serverTimestamp(),
          ...(resolveFollowUp ? { resolvedAt: serverTimestamp() } : {}),
          updatedBy: nakesProfile.uid,
        }).catch(() => {});
      }

      setSubjective('');
      setObjective('');
      setAssessment('');
      setPlan('');
      setResolveFollowUp(false);
      setSoapFeedback({
        tone: 'success',
        text: sharedWithParent
          ? isEn
            ? 'SOAP clinical note saved and shared with the parent.'
            : 'Catatan klinis SOAP berhasil disimpan dan dibagikan ke orang tua.'
          : isEn
            ? 'Private SOAP clinical note saved.'
            : 'Catatan klinis SOAP internal berhasil disimpan.',
      });
    } catch (err) {
      console.error('Failed to save SOAP note:', err);
      setSoapFeedback({
        tone: 'error',
        text: isEn
          ? 'Failed to save clinical note. Check permissions or connection.'
          : 'Gagal menyimpan catatan SOAP. Periksa koneksi atau izin akses.',
      });
    } finally {
      setSavingSoap(false);
    }
  };

  if (!patient) return null;

  const toneStyle = (tone: 'normal' | 'info' | 'warning' | 'danger') =>
    tone === 'normal'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
      : tone === 'info'
        ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
        : tone === 'warning'
          ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
          : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      mobileVariant="fullscreen"
      maxWidthClass="sm:max-w-4xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Stethoscope className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4]" aria-hidden="true" />
          <span>{isEn ? 'Patient Medical Record & SOAP' : 'Rekam Medis Anak & Catatan SOAP'}</span>
        </span>
      }
      description={`${patient.name || patient.email}${patient.regency ? ` • ${patient.regency}` : ''}`}
    >
      {patient.children.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500">
          {isEn ? 'This parent has not registered any child profile yet.' : 'Orang tua ini belum mendaftarkan profil anak.'}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Child selector pills */}
          {patient.children.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {patient.children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => child.id && setSelectedChildId(child.id)}
                  className={cn(
                    'min-h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 border transition-colors cursor-pointer',
                    child.id === activeChild?.id
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
                  )}
                >
                  <Baby className="w-4 h-4" aria-hidden="true" />
                  <span>{child.name}</span>
                  <span className="opacity-80">({formatChildAgeLabel(computeChildAgeInMonths(child), isEn)})</span>
                </button>
              ))}
            </div>
          )}

          {/* Active Child Header Strip */}
          {activeChild && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#0F766E] text-white flex items-center justify-center font-bold text-base shrink-0">
                  {activeChild.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{activeChild.name}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-[#0F766E] dark:text-[#5EEAD4] border border-teal-200 dark:border-teal-800">
                      {formatChildAgeLabel(liveAgeMonths, isEn)}
                    </span>
                    {activeChild.gestationalAgeWeeks && activeChild.gestationalAgeWeeks < 37 && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200">
                        {isEn ? `Preterm (${activeChild.gestationalAgeWeeks}w)` : `Prematur (${activeChild.gestationalAgeWeeks} mgg)`}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeChild.gender} • BB: <strong>{activeChild.weightKg} kg</strong> • TB: <strong>{activeChild.heightCm} cm</strong>
                    {activeChild.headCircumferenceCm ? ` • LK: ${activeChild.headCircumferenceCm} cm` : ''}
                    {activeChild.birthWeightKg ? ` • BB Lahir: ${activeChild.birthWeightKg} kg` : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Clinical Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3" role="tablist">
            {[
              { id: 'growth' as const, label: isEn ? 'WHO Z-Score Curve' : 'Kurva WHO & Gizi', icon: Scale },
              { id: 'kpsp' as const, label: isEn ? `KPSP Details (${activeChild?.history.length || 0})` : `Rincian KPSP (${activeChild?.history.length || 0})`, icon: ClipboardList },
              { id: 'immunization' as const, label: isEn ? `Immunization (${immSummary.completionPct}%)` : `Imunisasi (${immSummary.completionPct}%)`, icon: ShieldCheck },
              { id: 'soap' as const, label: isEn ? `SOAP Notes (${soapNotes.length})` : `Catatan SOAP (${soapNotes.length})`, icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'min-h-10 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                    active
                      ? 'bg-[#0F766E] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700',
                  )}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: WHO GROWTH & Z-SCORES */}
          {activeTab === 'growth' && activeChild && anthropometry && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[anthropometry.wfa, anthropometry.lhfa, anthropometry.wflh, anthropometry.hcfa]
                  .filter(Boolean)
                  .map((item) => (
                    <div
                      key={item!.indicator}
                      className={cn('p-3 rounded-2xl border text-xs space-y-1', toneStyle(item!.tone))}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{item!.shortCode}</span>
                        <span className="font-mono">Z {item!.zScore > 0 ? `+${item!.zScore}` : item!.zScore}</span>
                      </div>
                      <p className="font-bold leading-snug">{isEn ? item!.labelEn : item!.labelId}</p>
                    </div>
                  ))}
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#0F766E]" />
                    {isEn ? 'WHO Reference Curve (-3 SD to +3 SD)' : 'Kurva Standar WHO (-3 SD s.d. +3 SD)'}
                  </span>
                  <div className="flex items-center gap-1">
                    {(['weight', 'height', 'head'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setChartMetric(m)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer',
                          chartMetric === m
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
                        )}
                      >
                        {m === 'weight' ? 'BB (kg)' : m === 'height' ? 'TB (cm)' : 'LK (cm)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-[240px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.5} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                      <Tooltip />
                      <Line type="monotone" dataKey="sd3pos" name="+3 SD" stroke="#ef4444" strokeDasharray="4 4" dot={false} strokeWidth={1.2} />
                      <Line type="monotone" dataKey="sd2pos" name="+2 SD" stroke="#f59e0b" strokeDasharray="4 4" dot={false} strokeWidth={1.2} />
                      <Line type="monotone" dataKey="median" name="Median (0 SD)" stroke="#10b981" strokeDasharray="4 4" dot={false} strokeWidth={1.5} />
                      <Line type="monotone" dataKey="sd2neg" name="-2 SD" stroke="#f59e0b" strokeDasharray="4 4" dot={false} strokeWidth={1.2} />
                      <Line type="monotone" dataKey="sd3neg" name="-3 SD" stroke="#ef4444" strokeDasharray="4 4" dot={false} strokeWidth={1.2} />
                      <Line
                        type="monotone"
                        dataKey="childVal"
                        name={activeChild.name}
                        stroke="#0F766E"
                        strokeWidth={3}
                        connectNulls
                        dot={{ r: 5, fill: '#0F766E', stroke: '#fff', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DisclaimerNote compact />
            </div>
          )}

          {/* TAB 2: KPSP ITEM-BY-ITEM BREAKDOWN */}
          {activeTab === 'kpsp' && activeChild && (
            <div className="space-y-4">
              {activeChild.history.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  {isEn ? 'No KPSP screenings recorded for this child yet.' : 'Belum ada riwayat skrining KPSP untuk anak ini.'}
                </p>
              ) : (
                activeChild.history.map((res) => {
                  const status =
                    res.totalScore >= 9 ? 'sesuai' : res.totalScore >= 7 ? 'meragukan' : 'penyimpangan';
                  const questions = QUESTIONS_DATA[res.ageCategory] || [];
                  const unmetCount = questions.filter((q) => res.answers?.[q.id] === 0).length;

                  return (
                    <details
                      key={res.id || res.createdAt}
                      open={res === activeChild.history[0]}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1220] overflow-hidden"
                    >
                      <summary className="p-4 flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 list-none">
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            KPSP {res.ageCategory.replace(/_/g, ' ')} • {String(res.createdAt).slice(0, 10)}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isEn
                              ? `Score ${res.totalScore}/10 • ${unmetCount} unmet milestones`
                              : `Skor ${res.totalScore}/10 • ${unmetCount} butir dijawab "Tidak"`}
                          </p>
                        </div>
                        <StatusBadge status={status} size="sm" />
                      </summary>

                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        {questions.map((q, idx) => {
                          const ans = res.answers?.[q.id];
                          const isYes = ans === 1;
                          return (
                            <div
                              key={q.id}
                              className={cn(
                                'p-3 rounded-xl border text-xs flex items-start justify-between gap-3',
                                isYes
                                  ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/60 dark:border-emerald-900/50'
                                  : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60',
                              )}
                            >
                              <div className="space-y-0.5 min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                  #{idx + 1} • {isEn ? q.kategoriEn || q.kategori : q.kategori}
                                </span>
                                <p className="text-slate-800 dark:text-slate-100 leading-relaxed">
                                  {isEn ? q.pertanyaanEn || q.pertanyaan : q.pertanyaan}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold shrink-0',
                                  isYes
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
                                )}
                              >
                                {isYes ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <XCircle className="w-3.5 h-3.5" />
                                )}
                                {isYes ? (isEn ? 'Yes' : 'Ya') : isEn ? 'No' : 'Tidak'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: IMMUNIZATION STATUS */}
          {activeTab === 'immunization' && activeChild && (
            <div className="space-y-4">
              {loadingSubData ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                  <span>{isEn ? 'Loading immunization records...' : 'Memuat data imunisasi...'}</span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                      <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{immSummary.completed}</p>
                      <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200">{isEn ? 'Completed' : 'Sudah Diberikan'}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                      <p className="text-xl font-extrabold text-rose-700 dark:text-rose-300">{immSummary.overdue}</p>
                      <p className="text-[11px] font-bold text-rose-800 dark:text-rose-200">{isEn ? 'Catch-Up' : 'Perlu Kejar'}</p>
                    </div>
                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                      <p className="text-xl font-extrabold text-amber-700 dark:text-amber-300">{immSummary.dueNow}</p>
                      <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200">{isEn ? 'Due Now' : 'Jadwal Saat Ini'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {IMMUNIZATION_SCHEDULE.map((item) => {
                      const rec = immByCode.get(item.code);
                      const st = evaluateImmunizationStatus(item, liveAgeMonths, rec);
                      return (
                        <div
                          key={item.code}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1220] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {isEn ? item.nameEn : item.nameId}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {rec?.administeredDate
                                ? `${isEn ? 'Given' : 'Tanggal'}: ${rec.administeredDate}`
                                : isEn
                                  ? item.targetAgeLabelEn
                                  : item.targetAgeLabelId}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0',
                              st === 'completed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : st === 'overdue'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : st === 'due_now'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
                            )}
                          >
                            {st === 'completed'
                              ? isEn
                                ? 'Done'
                                : 'Sudah'
                              : st === 'overdue'
                                ? isEn
                                  ? 'Overdue'
                                  : 'Kejar'
                                : st === 'due_now'
                                  ? isEn
                                    ? 'Due'
                                    : 'Jadwal'
                                  : isEn
                                    ? 'Later'
                                    : 'Nanti'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: SOAP CLINICAL NOTES */}
          {activeTab === 'soap' && activeChild && (
            <div className="space-y-5">
              {soapFeedback && <LiveStatusBanner tone={soapFeedback.tone}>{soapFeedback.text}</LiveStatusBanner>}

              <form
                onSubmit={handleSaveSoap}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/80 space-y-3.5"
              >
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isEn ? 'New Structured SOAP Clinical Note' : 'Tambah Catatan Klinis SOAP'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="S — Subjective (Keluhan Orang Tua)">
                    {(props) => (
                      <textarea
                        {...props}
                        rows={2}
                        maxLength={800}
                        value={subjective}
                        onChange={(e) => setSubjective(e.target.value)}
                        className={cn(MOBILE_INPUT_CLASS, 'min-h-20 py-2 resize-none')}
                        placeholder={isEn ? 'Parent observations, appetite, sleep...' : 'Keluhan orang tua, nafsu makan, pola tidur...'}
                      />
                    )}
                  </FormField>
                  <FormField label="O — Objective (Temuan Fisik / Antropometri)">
                    {(props) => (
                      <textarea
                        {...props}
                        rows={2}
                        maxLength={800}
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                        className={cn(MOBILE_INPUT_CLASS, 'min-h-20 py-2 resize-none')}
                        placeholder={`BB ${activeChild.weightKg} kg, TB ${activeChild.heightCm} cm, Z-Score BB/U ${anthropometry?.wfa.zScore ?? '-'}`}
                      />
                    )}
                  </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField label="A — Assessment (Evaluasi Klinis)" required>
                    {(props) => (
                      <textarea
                        {...props}
                        rows={2}
                        required
                        maxLength={1000}
                        value={assessment}
                        onChange={(e) => setAssessment(e.target.value)}
                        className={cn(MOBILE_INPUT_CLASS, 'min-h-20 py-2 resize-none')}
                        placeholder={isEn ? 'Developmental & nutritional assessment...' : 'Kesimpulan evaluasi tumbuh kembang & status gizi...'}
                      />
                    )}
                  </FormField>
                  <FormField label="P — Plan (Rencana Stimulasi / Tindak Lanjut)" required>
                    {(props) => (
                      <textarea
                        {...props}
                        rows={2}
                        required
                        maxLength={1000}
                        value={plan}
                        onChange={(e) => setPlan(e.target.value)}
                        className={cn(MOBILE_INPUT_CLASS, 'min-h-20 py-2 resize-none')}
                        placeholder={isEn ? 'Home stimulation plan, nutrition, re-screening date...' : 'Rencana stimulasi, perbaikan gizi MPASI, jadwal kontrol/rujukan...'}
                      />
                    )}
                  </FormField>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sharedWithParent}
                        onChange={(e) => setSharedWithParent(e.target.checked)}
                        className="w-4 h-4 accent-[#0F766E] rounded"
                      />
                      <span>
                        {isEn
                          ? 'Share clinical summary with parent'
                          : 'Bagikan ringkasan catatan ini ke orang tua'}
                      </span>
                    </label>

                    {latestHighRiskScreening && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resolveFollowUp}
                          onChange={(e) => setResolveFollowUp(e.target.checked)}
                          className="w-4 h-4 accent-amber-600 rounded"
                        />
                        <span>
                          {isEn
                            ? `Mark linked high-risk KPSP (${latestHighRiskScreening.totalScore}/10) follow-up as Resolved`
                            : `Tandai tindak lanjut kasus KPSP berisiko (${latestHighRiskScreening.totalScore}/10) sebagai Selesai`}
                        </span>
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingSoap || !assessment.trim() || !plan.trim()}
                    className="min-h-11 px-5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    {savingSoap ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>{isEn ? 'Save SOAP Note' : 'Simpan Catatan SOAP'}</span>
                  </button>
                </div>
              </form>

              {/* Historical SOAP Notes */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {isEn ? 'Previous Clinical Notes' : 'Riwayat Catatan SOAP'}
                </h4>
                {soapNotes.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {isEn ? 'No SOAP notes recorded yet for this child.' : 'Belum ada catatan klinis SOAP untuk anak ini.'}
                  </p>
                ) : (
                  soapNotes.map((note) => {
                    const dateStr = note.createdAt?.toDate
                      ? note.createdAt.toDate().toISOString().slice(0, 10)
                      : '';
                    return (
                      <article
                        key={note.id}
                        className="p-4 rounded-2xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {note.nakesName} {dateStr ? `• ${dateStr}` : ''}
                          </span>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full text-[10px] font-bold',
                              note.sharedWithParent
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                            )}
                          >
                            {note.sharedWithParent
                              ? isEn
                                ? 'Shared with Parent'
                                : 'Dibagikan ke Orang Tua'
                              : isEn
                                ? 'Internal Note'
                                : 'Catatan Internal'}
                          </span>
                        </div>
                        {note.subjective && (
                          <p>
                            <strong className="text-[#0F766E] dark:text-[#5EEAD4]">S:</strong> {note.subjective}
                          </p>
                        )}
                        {note.objective && (
                          <p>
                            <strong className="text-[#0F766E] dark:text-[#5EEAD4]">O:</strong> {note.objective}
                          </p>
                        )}
                        <p>
                          <strong className="text-[#0F766E] dark:text-[#5EEAD4]">A:</strong> {note.assessment}
                        </p>
                        <p>
                          <strong className="text-[#0F766E] dark:text-[#5EEAD4]">P:</strong> {note.plan}
                        </p>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </ModalSheet>
  );
}
