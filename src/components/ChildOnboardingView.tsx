import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { setDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ChildProfile } from '../types';
import { Baby, Loader2, ArrowRight, ArrowLeft, Check, Sparkles, Ruler, AlertCircle, ChevronDown, HeartPulse } from 'lucide-react';
import { User } from 'firebase/auth';
import { cn } from '../lib/utils';
import { computeChildAgeInMonths } from '../lib/childAge';
import { useLanguage } from '../contexts/LanguageContext';
import { FormField, MOBILE_INPUT_CLASS } from './ui/FormField';

export default function ChildOnboardingView({
  user,
  onComplete,
}: {
  key?: string;
  user: User;
  onComplete: (profile: ChildProfile) => void;
}) {
  const { language, t } = useLanguage();
  const isEn = language === 'en';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [computedAgeInMonths, setComputedAgeInMonths] = useState<number | null>(null);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [headCirc, setHeadCirc] = useState('');
  const [showBirthHistory, setShowBirthHistory] = useState(false);
  const [birthWeight, setBirthWeight] = useState('');
  const [birthHeight, setBirthHeight] = useState('');
  const [birthHeadCirc, setBirthHeadCirc] = useState('');
  const [gestationalAge, setGestationalAge] = useState('');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan' | ''>('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleNextStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) {
      nextErrors.name = isEn ? "Enter the child's full name." : 'Masukkan nama lengkap anak.';
    }
    if (!gender) {
      nextErrors.gender = t('onboarding.alert_gender');
    }
    if (!birthDate || computedAgeInMonths === null) {
      nextErrors.birthDate = t('onboarding.alert_dob');
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const nextErrors: Record<string, string> = {};
    const weightVal = parseFloat(weight);
    const heightVal = parseFloat(height);
    const headVal = headCirc ? parseFloat(headCirc) : undefined;
    const birthWeightVal = birthWeight ? parseFloat(birthWeight) : undefined;
    const birthHeightVal = birthHeight ? parseFloat(birthHeight) : undefined;
    const birthHeadVal = birthHeadCirc ? parseFloat(birthHeadCirc) : undefined;
    const gestVal = gestationalAge ? parseInt(gestationalAge, 10) : undefined;

    if (!weight || Number.isNaN(weightVal) || weightVal < 1 || weightVal > 40) {
      nextErrors.weight = isEn ? 'Enter a valid weight (1–40 kg).' : 'Masukkan berat badan yang valid (1–40 kg).';
    }
    if (!height || Number.isNaN(heightVal) || heightVal < 30 || heightVal > 140) {
      nextErrors.height = isEn ? 'Enter a valid height (30–140 cm).' : 'Masukkan tinggi badan yang valid (30–140 cm).';
    }
    if (headCirc && (Number.isNaN(headVal!) || headVal! < 25 || headVal! > 60)) {
      nextErrors.headCirc = isEn ? 'Enter a valid head circumference (25–60 cm).' : 'Masukkan lingkar kepala yang valid (25–60 cm).';
    }
    if (birthWeight && (Number.isNaN(birthWeightVal!) || birthWeightVal! < 0.5 || birthWeightVal! > 6.5)) {
      nextErrors.birthWeight = isEn ? 'Enter a valid birth weight (0.5–6.5 kg).' : 'Berat lahir harus antara 0,5–6,5 kg.';
    }
    if (birthHeight && (Number.isNaN(birthHeightVal!) || birthHeightVal! < 30 || birthHeightVal! > 65)) {
      nextErrors.birthHeight = isEn ? 'Enter a valid birth length (30–65 cm).' : 'Panjang lahir harus antara 30–65 cm.';
    }
    if (birthHeadCirc && (Number.isNaN(birthHeadVal!) || birthHeadVal! < 20 || birthHeadVal! > 45)) {
      nextErrors.birthHeadCirc = isEn ? 'Enter a valid birth head circumference (20–45 cm).' : 'Lingkar kepala lahir harus antara 20–45 cm.';
    }
    if (gestationalAge && (Number.isNaN(gestVal!) || gestVal! < 24 || gestVal! > 44)) {
      nextErrors.gestationalAge = isEn ? 'Gestational age must be 24–44 weeks.' : 'Usia kehamilan harus antara 24–44 minggu.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setLoading(true);
    try {
      const ageNow = computedAgeInMonths || 0;
      const initialHistory = [];
      if (ageNow > 0 && birthWeightVal !== undefined && birthHeightVal !== undefined) {
        initialHistory.push({
          date: birthDate || new Date().toISOString().split('T')[0],
          month: 0,
          weightKg: birthWeightVal,
          heightCm: birthHeightVal,
          ...(birthHeadVal !== undefined ? { headCircumferenceCm: birthHeadVal } : {}),
          note: isEn ? 'Birth measurement' : 'Pengukuran saat lahir',
          isEstimated: false,
        });
      }
      initialHistory.push({
        date: new Date().toISOString().split('T')[0],
        month: ageNow,
        weightKg: weightVal,
        heightCm: heightVal,
        ...(headVal !== undefined ? { headCircumferenceCm: headVal } : {}),
        note: isEn ? 'Initial measurement' : 'Pengukuran awal',
        isEstimated: false,
      });

      const profileData: ChildProfile = {
        name: name.trim(),
        birthDate,
        ageInMonths: ageNow,
        heightCm: heightVal,
        weightKg: weightVal,
        ...(headVal !== undefined ? { headCircumferenceCm: headVal } : {}),
        ...(birthWeightVal !== undefined ? { birthWeightKg: birthWeightVal } : {}),
        ...(birthHeightVal !== undefined ? { birthHeightCm: birthHeightVal } : {}),
        ...(birthHeadVal !== undefined ? { birthHeadCircumferenceCm: birthHeadVal } : {}),
        ...(gestVal !== undefined ? { gestationalAgeWeeks: gestVal } : {}),
        gender: gender as 'Laki-laki' | 'Perempuan',
        growthHistory: initialHistory,
      };

      const firestoreData = {
        ...profileData,
        userId: user.uid,
        updatedAt: serverTimestamp(),
      };

      const profileId = user.uid + '_' + Date.now().toString();
      await setDoc(doc(db, 'childProfiles', profileId), firestoreData);
      setStep(3);
      setTimeout(() => {
        onComplete({ id: profileId, ...profileData });
      }, 1200);
    } catch (err) {
      console.error(err);
      setSubmitError(t('onboarding.alert_error'));
    } finally {
      setLoading(false);
    }
  };

  const stepsMeta = [
    { num: 1 as const, label: isEn ? 'Identity' : 'Identitas' },
    { num: 2 as const, label: isEn ? 'Measures' : 'Pengukuran' },
    { num: 3 as const, label: isEn ? 'Done' : 'Selesai' },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.25 }}
      className="max-w-xl mx-auto space-y-6 py-2 sm:py-4"
    >
      {/* 3-Step Accessible Stepper */}
      <nav aria-label={isEn ? 'Child registration progress' : 'Langkah pendaftaran anak'}>
        <ol className="flex items-center justify-between px-1 sm:px-6">
          {stepsMeta.map((item, idx) => {
            const isCurrent = step === item.num;
            const isCompleted = step > item.num;
            return (
              <React.Fragment key={item.num}>
                <li
                  aria-current={isCurrent ? 'step' : undefined}
                  className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2"
                >
                  <span
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-colors shrink-0',
                      isCompleted || isCurrent
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
                    )}
                  >
                    {isCompleted ? <Check className="w-4 h-4" aria-hidden="true" /> : item.num}
                  </span>
                  <span
                    className={cn(
                      'text-xs font-semibold text-center',
                      isCurrent || isCompleted
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400',
                    )}
                  >
                    {item.label}
                  </span>
                </li>
                {idx < stepsMeta.length - 1 && (
                  <li aria-hidden="true" className="flex-1 mx-2 sm:mx-3 mb-4 sm:mb-0">
                    <div
                      className={cn(
                        'h-0.5 w-full transition-colors',
                        step > item.num ? 'bg-[#0F766E]' : 'bg-slate-200 dark:bg-slate-800',
                      )}
                    />
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ol>
      </nav>

      <div className="bg-white dark:bg-[#111A2B] p-5 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.form
              key="step1"
              noValidate
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              onSubmit={handleNextStep1}
              className="space-y-5"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-11 h-11 rounded-2xl bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] flex items-center justify-center shrink-0">
                  <Baby className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                    {isEn ? "Child's Identity" : 'Identitas Buah Hati'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isEn ? "Enter your child's full name and date of birth" : 'Masukkan nama lengkap dan tanggal lahir anak'}
                  </p>
                </div>
              </div>

              <FormField label={t('onboarding.name')} required error={errors.name}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearError('name');
                    }}
                    className={MOBILE_INPUT_CLASS}
                    placeholder={t('onboarding.name_placeholder')}
                    maxLength={100}
                  />
                )}
              </FormField>

              <fieldset className="space-y-2">
                <legend className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  {t('onboarding.gender')}
                  <span aria-hidden="true" className="text-rose-600 dark:text-rose-400 ml-0.5">*</span>
                </legend>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                  <button
                    type="button"
                    aria-pressed={gender === 'Laki-laki'}
                    onClick={() => {
                      setGender('Laki-laki');
                      clearError('gender');
                    }}
                    className={cn(
                      'min-h-12 px-4 rounded-xl border-2 font-semibold text-base transition-all flex items-center justify-center gap-2 cursor-pointer',
                      gender === 'Laki-laki'
                        ? 'border-[#0284C7] bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-200 ring-1 ring-[#0284C7]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300',
                    )}
                  >
                    <span aria-hidden="true">👦</span>
                    <span>{t('onboarding.boy')}</span>
                    {gender === 'Laki-laki' && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    aria-pressed={gender === 'Perempuan'}
                    onClick={() => {
                      setGender('Perempuan');
                      clearError('gender');
                    }}
                    className={cn(
                      'min-h-12 px-4 rounded-xl border-2 font-semibold text-base transition-all flex items-center justify-center gap-2 cursor-pointer',
                      gender === 'Perempuan'
                        ? 'border-pink-600 bg-pink-50 dark:bg-pink-950/40 text-pink-800 dark:text-pink-200 ring-1 ring-pink-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300',
                    )}
                  >
                    <span aria-hidden="true">👧</span>
                    <span>{t('onboarding.girl')}</span>
                    {gender === 'Perempuan' && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  </button>
                </div>
                {errors.gender && (
                  <p role="alert" className="text-xs sm:text-sm font-semibold text-[#B91C1C] dark:text-rose-300 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{errors.gender}</span>
                  </p>
                )}
              </fieldset>

              <div>
                <FormField label={t('onboarding.dob')} required error={errors.birthDate}>
                  {(props) => (
                    <input
                      {...props}
                      type="date"
                      required
                      max={new Date().toISOString().split('T')[0]}
                      value={birthDate}
                      onChange={(e) => {
                        setBirthDate(e.target.value);
                        clearError('birthDate');
                        if (e.target.value) {
                          const months = computeChildAgeInMonths({ birthDate: e.target.value, ageInMonths: 0 });
                          setComputedAgeInMonths(months);
                        } else {
                          setComputedAgeInMonths(null);
                        }
                      }}
                      className={MOBILE_INPUT_CLASS}
                    />
                  )}
                </FormField>

                <div aria-live="polite" className="mt-2.5">
                  {computedAgeInMonths !== null && (
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F0FDFA] dark:bg-teal-950/40 text-[#0F766E] dark:text-[#5EEAD4] text-sm font-bold border border-[#CCFBF1] dark:border-teal-800/60">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isEn
                          ? `Calculated Age: ${computedAgeInMonths} Months`
                          : `Usia Terhitung: ${computedAgeInMonths} Bulan`}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full min-h-12 py-3 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-base"
                >
                  <span>{isEn ? 'Continue to Measurements' : 'Lanjutkan ke Pengukuran'}</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </motion.form>
          )}

          {step === 2 && (
            <motion.form
              key="step2"
              noValidate
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              onSubmit={handleSubmit}
              className="space-y-5"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-11 h-11 rounded-2xl bg-[#F0F9FF] dark:bg-sky-950/40 text-[#0284C7] dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Ruler className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
                    {isEn ? 'Initial Physical Measurements' : 'Pengukuran Fisik Pertama'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {isEn
                      ? 'Weight and height data for WHO growth tracking'
                      : 'Data berat dan tinggi untuk kurva pertumbuhan WHO'}
                  </p>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-[#B91C1C] dark:text-rose-200 flex items-start gap-2"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label={`${t('dashboard.weight')} (kg)`} required error={errors.weight}>
                  {(props) => (
                    <div className="relative">
                      <input
                        {...props}
                        type="number"
                        inputMode="decimal"
                        required
                        min="1"
                        max="40"
                        step="0.1"
                        value={weight}
                        onChange={(e) => {
                          setWeight(e.target.value);
                          clearError('weight');
                        }}
                        className={cn(MOBILE_INPUT_CLASS, 'pr-12')}
                        placeholder={isEn ? 'e.g. 7.5' : 'Contoh: 7.5'}
                      />
                      <span aria-hidden="true" className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                        kg
                      </span>
                    </div>
                  )}
                </FormField>

                <FormField label={`${t('dashboard.height')} (cm)`} required error={errors.height}>
                  {(props) => (
                    <div className="relative">
                      <input
                        {...props}
                        type="number"
                        inputMode="decimal"
                        required
                        min="30"
                        max="140"
                        step="0.1"
                        value={height}
                        onChange={(e) => {
                          setHeight(e.target.value);
                          clearError('height');
                        }}
                        className={cn(MOBILE_INPUT_CLASS, 'pr-12')}
                        placeholder={isEn ? 'e.g. 65.0' : 'Contoh: 65.0'}
                      />
                      <span aria-hidden="true" className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                        cm
                      </span>
                    </div>
                  )}
                </FormField>
              </div>

              <FormField label={t('onboarding.head_circ')} error={errors.headCirc}>
                {(props) => (
                  <div className="relative">
                    <input
                      {...props}
                      type="number"
                      inputMode="decimal"
                      min="25"
                      max="60"
                      step="0.1"
                      value={headCirc}
                      onChange={(e) => {
                        setHeadCirc(e.target.value);
                        clearError('headCirc');
                      }}
                      className={cn(MOBILE_INPUT_CLASS, 'pr-12')}
                      placeholder={isEn ? 'e.g. 42.0' : 'Contoh: 42.0'}
                    />
                    <span aria-hidden="true" className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                      cm
                    </span>
                  </div>
                )}
              </FormField>

              {/* Optional Birth History Section */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowBirthHistory((v) => !v)}
                  aria-expanded={showBirthHistory}
                  className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <HeartPulse className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4] shrink-0" aria-hidden="true" />
                    <div>
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-100 block">
                        {isEn ? 'Birth History (Optional)' : 'Riwayat Kelahiran (Opsional)'}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {isEn
                          ? 'Birth weight, length, head circumference & gestational age'
                          : 'Berat/panjang lahir, lingkar kepala lahir & usia kehamilan'}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={cn('w-4 h-4 text-slate-500 transition-transform shrink-0', showBirthHistory && 'rotate-180')}
                    aria-hidden="true"
                  />
                </button>

                {showBirthHistory && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <FormField label={isEn ? 'Birth Weight (kg)' : 'Berat Lahir (kg)'} error={errors.birthWeight}>
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          inputMode="decimal"
                          min="0.5"
                          max="6.5"
                          step="0.05"
                          value={birthWeight}
                          onChange={(e) => {
                            setBirthWeight(e.target.value);
                            clearError('birthWeight');
                          }}
                          className={MOBILE_INPUT_CLASS}
                          placeholder={isEn ? 'e.g. 3.2' : 'Contoh: 3.2'}
                        />
                      )}
                    </FormField>

                    <FormField label={isEn ? 'Birth Length (cm)' : 'Panjang Lahir (cm)'} error={errors.birthHeight}>
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          inputMode="decimal"
                          min="30"
                          max="65"
                          step="0.1"
                          value={birthHeight}
                          onChange={(e) => {
                            setBirthHeight(e.target.value);
                            clearError('birthHeight');
                          }}
                          className={MOBILE_INPUT_CLASS}
                          placeholder={isEn ? 'e.g. 49.5' : 'Contoh: 49.5'}
                        />
                      )}
                    </FormField>

                    <FormField label={isEn ? 'Birth Head Circ. (cm)' : 'Lingkar Kepala Lahir (cm)'} error={errors.birthHeadCirc}>
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          inputMode="decimal"
                          min="20"
                          max="45"
                          step="0.1"
                          value={birthHeadCirc}
                          onChange={(e) => {
                            setBirthHeadCirc(e.target.value);
                            clearError('birthHeadCirc');
                          }}
                          className={MOBILE_INPUT_CLASS}
                          placeholder={isEn ? 'e.g. 34.0' : 'Contoh: 34.0'}
                        />
                      )}
                    </FormField>

                    <FormField label={isEn ? 'Gestational Age (weeks)' : 'Usia Kehamilan (minggu)'} error={errors.gestationalAge}>
                      {(props) => (
                        <input
                          {...props}
                          type="number"
                          inputMode="numeric"
                          min="24"
                          max="44"
                          step="1"
                          value={gestationalAge}
                          onChange={(e) => {
                            setGestationalAge(e.target.value);
                            clearError('gestationalAge');
                          }}
                          className={MOBILE_INPUT_CLASS}
                          placeholder={isEn ? 'e.g. 39 (<37 preterm)' : 'Contoh: 39 (<37 prematur)'}
                        />
                      )}
                    </FormField>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-12 px-5 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 text-base cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{t('common.back')}</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 min-h-12 px-5 bg-[#0F766E] hover:bg-[#115E59] text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer text-base disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <>
                      <span>{isEn ? 'Save & Finish' : 'Simpan & Selesai'}</span>
                      <Check className="w-5 h-5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </motion.form>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="py-8 text-center space-y-4"
            >
              <div className="w-16 h-16 rounded-full bg-[#F0FDF4] dark:bg-emerald-950/40 text-[#15803D] dark:text-emerald-300 flex items-center justify-center mx-auto shadow-sm">
                <Check className="w-8 h-8" aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                {isEn ? 'Profile Created!' : 'Profil Berhasil Dibuat!'}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-sm mx-auto leading-relaxed">
                {isEn ? `Loading growth dashboard for ${name}...` : `Memuat dasbor tumbuh kembang untuk ${name}...`}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
