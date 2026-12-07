import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AgeCategory } from '../types';
import { QUESTIONS_DATA, AGE_EQUIPMENT_DATA } from '../data/questions';
import { cn, formatAgeCategory } from '../lib/utils';
import { Info, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle, Check, ClipboardList, Eye, ZoomIn } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import ModalSheet from './ui/ModalSheet';

const categoryI18nKeyMap: Record<string, string> = {
  "Gerak Kasar": "questionnaire.category.gross_motor",
  "Gerak Halus": "questionnaire.category.fine_motor",
  "Bicara dan Bahasa": "questionnaire.category.speech",
  "Sosialisasi dan Kemandirian": "questionnaire.category.social"
};

const categoryBadgeColor: Record<string, string> = {
  "Gerak Kasar": "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800",
  "Gerak Halus": "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800",
  "Bicara dan Bahasa": "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
  "Sosialisasi dan Kemandirian": "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
};

const ILLUSTRATION_FALLBACKS: Record<string, string> = {
  q_3_9: "/illustrations/baby_head_45_deg.jpg",
  q_9_9: "/illustrations/baby_sitting_alone.jpg"
};

interface QuestionnaireViewProps {
  age: AgeCategory;
  answers: Record<string, number>;
  initialIndex?: number;
  initialPrepared?: boolean;
  restoredDraftCount?: number;
  onDraftMetaChange?: (meta: { currentIndex: number; isPrepared: boolean }) => void;
  onDiscardDraft?: () => void;
  onAnswer: (id: string, score: number) => void;
  onSubmit: () => void;
}

export default function QuestionnaireView({
  age,
  answers,
  initialIndex = 0,
  initialPrepared,
  restoredDraftCount = 0,
  onDraftMetaChange,
  onDiscardDraft,
  onAnswer,
  onSubmit,
}: QuestionnaireViewProps) {
  const { language, t } = useLanguage();
  const isEn = language === 'en';
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isPrepared, setIsPrepared] = useState<boolean>(
    initialPrepared !== undefined ? initialPrepared : !AGE_EQUIPMENT_DATA[age],
  );
  const [draftNoticeVisible, setDraftNoticeVisible] = useState<boolean>(restoredDraftCount > 0);
  const [showReviewModal, setShowReviewModal] = useState<boolean>(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<{ src: string; alt: string } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const questionHeadingRef = useRef<HTMLHeadingElement>(null);
  const hasNavigatedRef = useRef(false);

  useEffect(() => {
    onDraftMetaChange?.({ currentIndex, isPrepared });
  }, [currentIndex, isPrepared, onDraftMetaChange]);

  const questions = QUESTIONS_DATA[age] || [];
  const answeredCount = Object.keys(answers).length;
  const progress = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;
  const isComplete = answeredCount === questions.length;
  
  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

  // Politely move focus to the question heading when user advances between questions
  useEffect(() => {
    if (!isPrepared) return;
    if (!hasNavigatedRef.current) {
      hasNavigatedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      questionHeadingRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [currentIndex, isPrepared]);

  const handleAnswerClick = (score: number) => {
    if (!currentQuestion) return;
    onAnswer(currentQuestion.id, score);
    if (currentIndex < questions.length - 1) {
      setTimeout(() => setCurrentIndex((prev) => Math.min(prev + 1, questions.length - 1)), 250);
    } else {
      setTimeout(() => setShowReviewModal(true), 300);
    }
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  // Preparation Screen
  if (!isPrepared && AGE_EQUIPMENT_DATA[age]) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16 }}
        className="w-full max-w-3xl mx-auto py-4 sm:py-6"
      >
        <div className="bg-white dark:bg-slate-900 rounded-[24px] border border-slate-200 dark:border-slate-800 p-5 sm:p-8 md:p-10 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-teal-400 flex items-center justify-center mb-5">
            <ClipboardList className="w-6 h-6" aria-hidden="true" />
          </div>

          <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-teal-400">
            {isEn ? 'KPSP Kemenkes RI Guide' : 'Panduan KPSP Kemenkes RI'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 mb-3">
            {isEn
              ? `Screening Preparation — Age ${formatAgeCategory(age)}`
              : `Persiapan Alat Skrining Usia ${formatAgeCategory(age)}`}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
            {isEn
              ? 'Before starting the 10 developmental screening questions, please prepare the following items so observation can be performed objectively.'
              : 'Sebelum memulai 10 pertanyaan skrining perkembangan, mohon siapkan peralatan berikut agar proses pengamatan dapat dilakukan secara objektif.'}
          </p>

          <div className="bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60 rounded-2xl p-4 sm:p-5 mb-6">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  {isEn ? 'Required Items & Media:' : 'Alat & Media yang Diperlukan:'}
                </h2>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                  {AGE_EQUIPMENT_DATA[age]}
                </p>
              </div>
            </div>
          </div>

          <ul className="space-y-3 mb-8">
            <li className="flex items-start gap-3 text-sm sm:text-base text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Make sure your child is comfortable, not sleepy or hungry.'
                  : 'Pastikan anak dalam kondisi nyaman, tidak sedang mengantuk atau lapar.'}
              </span>
            </li>
            <li className="flex items-start gap-3 text-sm sm:text-base text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Conduct the observation in a relaxed and playful setting.'
                  : 'Lakukan dalam suasana santai dan menyenangkan seperti bermain bersama.'}
              </span>
            </li>
            <li className="flex items-start gap-3 text-sm sm:text-base text-slate-700 dark:text-slate-300">
              <CheckCircle2 className="w-5 h-5 text-[#0F766E] dark:text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Answer based on your child’s current ability without forcing.'
                  : 'Jawab berdasarkan kemampuan anak saat ini tanpa dipaksakan.'}
              </span>
            </li>
          </ul>

          <button
            type="button"
            onClick={() => setIsPrepared(true)}
            className="w-full min-h-[52px] py-3.5 px-6 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl font-bold text-base transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isEn ? 'I’m Ready, Start Screening' : 'Saya Siap, Mulai Skrining'}</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    );
  }

  if (!currentQuestion) return null;

  const questionText = t(`question.${currentQuestion.id}`);
  const categoryLabel = t(categoryI18nKeyMap[currentQuestion.kategori] || currentQuestion.kategori);
  const resolvedImageSrc =
    failedImages[currentQuestion.id]
      ? null
      : currentQuestion.imageUrl || null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.3 }}
      className="w-full space-y-5 pb-6 max-w-4xl mx-auto"
    >
      {/* Screen-reader live announcement on question change */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {isEn
          ? `Question ${currentIndex + 1} of ${questions.length}. Category ${categoryLabel}. ${answeredCount} answered.`
          : `Pertanyaan ${currentIndex + 1} dari ${questions.length}. Aspek ${categoryLabel}. ${answeredCount} sudah dijawab.`}
      </p>

      {/* Auto-saved draft restored notice */}
      {draftNoticeVisible && (
        <div
          role="status"
          className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span className="font-medium">
              {isEn
                ? `Draft restored automatically (${restoredDraftCount}/${questions.length} answers saved). Your progress is auto-saved.`
                : `Draf skrining dipulihkan otomatis (${restoredDraftCount}/${questions.length} jawaban tersimpan). Progres Anda disimpan otomatis.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onDiscardDraft && (
              <button
                type="button"
                onClick={() => {
                  onDiscardDraft();
                  setCurrentIndex(0);
                  setDraftNoticeVisible(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-bold text-xs hover:bg-amber-100/60 cursor-pointer"
              >
                {isEn ? 'Start Over' : 'Mulai Ulang'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setDraftNoticeVisible(false)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold text-xs hover:bg-amber-700 cursor-pointer"
            >
              {isEn ? 'Continue' : 'Lanjutkan'}
            </button>
          </div>
        </div>
      )}

      {/* Top Progress Card with Teal palette */}
      <div className="w-full bg-[#0F766E] dark:bg-slate-900 p-5 sm:p-6 lg:p-7 rounded-[24px] shadow-sm relative overflow-hidden shrink-0 border border-teal-700/40 dark:border-slate-800 text-white">
        <div className="relative z-10 flex flex-wrap justify-between items-end gap-3 mb-4">
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-widest text-teal-100 dark:text-slate-300 mb-1">
              {t('app.progress')}
            </span>
            <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white leading-none tracking-tight tabular-nums">
              {answeredCount}
              <span className="text-teal-100/90 text-base sm:text-lg font-medium ml-1.5">
                / {questions.length} {isEn ? 'Questions' : 'Pertanyaan'}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold px-3 py-1 bg-white/15 dark:bg-slate-800 text-white rounded-full">
              {isEn
                ? `Question ${currentIndex + 1} of ${questions.length}`
                : `Pertanyaan ${currentIndex + 1} dari ${questions.length}`}
            </span>
            <span className="text-xs font-bold bg-white text-[#0F766E] px-3 py-1 rounded-full shadow-sm tabular-nums">
              {Math.round(progress)}% {isEn ? 'Done' : 'Selesai'}
            </span>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={isEn ? 'Screening completion progress' : 'Progres pengisian kuesioner skrining'}
          aria-valuenow={answeredCount}
          aria-valuemin={0}
          aria-valuemax={questions.length}
          aria-valuetext={`${answeredCount} / ${questions.length}`}
          className="h-2.5 bg-black/25 dark:bg-slate-800 rounded-full overflow-hidden relative z-10"
        >
          <motion.div
            className="h-full bg-teal-300 dark:bg-teal-500 rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ ease: "easeOut", duration: 0.3 }}
          />
        </div>
      </div>

      {/* Equipment Reminder Badge if present */}
      {AGE_EQUIPMENT_DATA[age] && (
        <div className="w-full bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-800/60 rounded-xl p-3.5 flex items-start gap-3 text-xs sm:text-sm text-slate-700 dark:text-teal-200 shrink-0">
          <Info className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-teal-400 mt-0.5" aria-hidden="true" />
          <span className="font-medium leading-relaxed">
            <strong className="font-bold text-[#0F766E] dark:text-teal-300">
              {isEn ? 'Props needed: ' : 'Alat peraga: '}
            </strong>
            {AGE_EQUIPMENT_DATA[age]}
          </span>
        </div>
      )}

      {/* Main Question Card */}
      <div className="w-full">
        <AnimatePresence mode="wait">
          <motion.div 
            key={currentQuestion.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.22 }}
            className="w-full bg-white dark:bg-slate-900 p-5 sm:p-8 lg:p-10 rounded-[24px] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col"
          >
            <div className={cn(
              "w-full",
              currentQuestion.imageUrl ? "grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start" : "flex flex-col"
            )}>
              <div className={cn(currentQuestion.imageUrl ? "lg:col-span-7 flex flex-col" : "w-full flex flex-col")}>
                <span className={cn(
                  "inline-flex px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-4 self-start border",
                  categoryBadgeColor[currentQuestion.kategori] || "bg-slate-100 text-slate-700 border-slate-200"
                )}>
                  {categoryLabel}
                </span>
                
                <h1
                  ref={questionHeadingRef}
                  tabIndex={-1}
                  className="text-xl sm:text-2xl lg:text-3xl font-extrabold leading-snug text-slate-900 dark:text-white mb-5 outline-none"
                >
                  <span className="text-slate-400 dark:text-slate-500 font-semibold mr-2">{currentIndex + 1}.</span>
                  {questionText}
                </h1>

                <div className="mb-6 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                   <div className="flex items-start gap-2.5">
                     <Info className="w-4 h-4 shrink-0 text-[#0F766E] dark:text-teal-400 mt-0.5" aria-hidden="true" />
                     <div className="space-y-1">
                       <p>&bull; <span dangerouslySetInnerHTML={{ __html: t('app.instruction_yes') }} /></p>
                       <p>&bull; <span dangerouslySetInnerHTML={{ __html: t('app.instruction_no') }} /></p>
                     </div>
                   </div>
                </div>
                
                {/* 56px Ya / Tidak buttons with touch target >= 44px */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 mt-auto">
                  <button
                    type="button"
                    aria-pressed={currentAnswer === 1}
                    onClick={() => handleAnswerClick(1)}
                    className={cn(
                      "min-h-[56px] py-3.5 px-5 sm:px-6 rounded-2xl border-2 transition-all duration-200 flex items-center justify-center gap-3 cursor-pointer select-none",
                      currentAnswer === 1
                        ? "border-[#0F766E] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-teal-300 shadow-sm ring-2 ring-[#0F766E]/20"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-[#0F766E]/40 text-slate-800 dark:text-slate-100"
                    )}
                  >
                    <CheckCircle2 aria-hidden="true" className={cn("w-6 h-6 shrink-0", currentAnswer === 1 ? "text-[#0F766E] dark:text-teal-400" : "text-slate-400")} />
                    <span className="text-lg sm:text-xl font-bold">{t('app.yes')}</span>
                    <span className={cn(
                      "text-xs font-bold px-2.5 py-0.5 rounded-full ml-auto tabular-nums",
                      currentAnswer === 1 ? "bg-[#0F766E] text-white" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    )}>
                      {isEn ? 'Score 1' : 'Skor 1'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={currentAnswer === 0}
                    onClick={() => handleAnswerClick(0)}
                    className={cn(
                      "min-h-[56px] py-3.5 px-5 sm:px-6 rounded-2xl border-2 transition-all duration-200 flex items-center justify-center gap-3 cursor-pointer select-none",
                      currentAnswer === 0
                        ? "border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 shadow-sm ring-2 ring-amber-500/20"
                        : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 hover:border-amber-400 text-slate-800 dark:text-slate-100"
                    )}
                  >
                    <AlertCircle aria-hidden="true" className={cn("w-6 h-6 shrink-0", currentAnswer === 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400")} />
                    <span className="text-lg sm:text-xl font-bold">{t('app.no')}</span>
                    <span className={cn(
                      "text-xs font-bold px-2.5 py-0.5 rounded-full ml-auto tabular-nums",
                      currentAnswer === 0 ? "bg-amber-600 text-white" : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    )}>
                      {isEn ? 'Score 0' : 'Skor 0'}
                    </span>
                  </button>
                </div>
              </div>

              {currentQuestion.imageUrl && (
                <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/40 p-4 min-h-[240px]">
                  {resolvedImageSrc ? (
                    <>
                      <img 
                        src={resolvedImageSrc} 
                        alt={
                          isEn
                            ? `Movement guide illustration for question ${currentIndex + 1}: ${questionText}`
                            : `Ilustrasi panduan gerakan untuk pertanyaan ${currentIndex + 1}: ${questionText}`
                        }
                        className="max-h-60 w-auto max-w-full object-contain rounded-xl shadow-xs"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const fallback = ILLUSTRATION_FALLBACKS[currentQuestion.id];
                          const img = e.currentTarget as HTMLImageElement;
                          if (fallback && img.getAttribute('src') !== fallback) {
                            img.src = fallback;
                          } else {
                            setFailedImages((prev) => ({ ...prev, [currentQuestion.id]: true }));
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setZoomImageUrl({
                            src: resolvedImageSrc,
                            alt: isEn
                              ? `Movement guide illustration for question ${currentIndex + 1}: ${questionText}`
                              : `Ilustrasi panduan gerakan untuk pertanyaan ${currentIndex + 1}: ${questionText}`,
                          })
                        }
                        className="mt-3 min-h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-[#0F766E] dark:text-[#5EEAD4] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ZoomIn className="w-4 h-4" aria-hidden="true" />
                        <span>{isEn ? 'Enlarge Illustration' : 'Perbesar Ilustrasi'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="w-full flex flex-col items-center justify-center py-6 px-4 text-center">
                      <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-teal-400 flex items-center justify-center mb-3">
                        <ClipboardList className="w-7 h-7" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-bold text-[#0F766E] dark:text-teal-400 uppercase tracking-wider mb-1">
                        {isEn ? 'KPSP Observation Guide' : 'Panduan Observasi KPSP'}
                      </span>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xs leading-relaxed">
                        {isEn
                          ? 'Observe your child’s direct response and body movement according to the question prompt.'
                          : 'Lakukan pengamatan langsung pada respon dan gerakan tubuh anak sesuai arahan pertanyaan.'}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 text-center font-medium">
                    {isEn ? 'Movement Guide Illustration' : 'Ilustrasi Panduan Gerakan'}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* 320px-safe 2-row sticky bottom control bar (KD-1) */}
      <div className="sticky bottom-2 sm:bottom-4 w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-900 dark:text-white p-3.5 sm:p-4 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 rounded-2xl z-30 shadow-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mt-4">
        <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
           <button
              type="button"
              onClick={handlePrev}
              disabled={currentIndex === 0}
              className={cn(
                 "min-h-11 px-3.5 sm:px-4 rounded-xl transition-all flex items-center justify-center gap-1.5 font-semibold text-sm border border-slate-200 dark:border-slate-700 sm:border-transparent",
                 currentIndex === 0 ? "text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60" : "text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              )}
           >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'Previous' : 'Sebelumnya'}</span>
           </button>
           <button
              type="button"
              onClick={handleNext}
              disabled={currentIndex === questions.length - 1}
              className={cn(
                 "min-h-11 px-3.5 sm:px-4 rounded-xl transition-all flex items-center justify-center gap-1.5 font-semibold text-sm border border-slate-200 dark:border-slate-700 sm:border-transparent",
                 currentIndex === questions.length - 1 ? "text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60" : "text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              )}
           >
              <span>{isEn ? 'Next' : 'Berikutnya'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
           </button>
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => setShowReviewModal(true)}
            className="min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isEn ? `Review (${answeredCount}/${questions.length})` : `Periksa (${answeredCount}/${questions.length})`}</span>
          </button>

          <button
            type="button"
            disabled={!isComplete}
            onClick={onSubmit}
            className={cn(
              "min-h-11 px-5 rounded-xl font-bold text-sm transition-all shrink-0 flex items-center justify-center gap-2 shadow-sm",
              isComplete 
                ? "bg-[#0F766E] hover:bg-[#115E59] text-white cursor-pointer" 
                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
            )}
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {isComplete
                ? isEn ? 'Submit Screening' : 'Kirim Hasil Skrining'
                : isEn ? `Answer All (${answeredCount}/${questions.length})` : `Jawab Semua (${answeredCount}/${questions.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Pinch-independent Enlarged Illustration Modal */}
      <ModalSheet
        open={Boolean(zoomImageUrl)}
        onClose={() => setZoomImageUrl(null)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-2xl"
        title={isEn ? 'Movement Guide Illustration' : 'Ilustrasi Panduan Gerakan'}
        footer={
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            className="w-full min-h-11 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-sm cursor-pointer"
          >
            {isEn ? 'Close Illustration' : 'Tutup Ilustrasi'}
          </button>
        }
      >
        {zoomImageUrl && (
          <div className="flex flex-col items-center gap-4">
            <img
              src={zoomImageUrl.src}
              alt={zoomImageUrl.alt}
              className="w-full max-h-[65dvh] object-contain rounded-2xl bg-slate-50 dark:bg-slate-800"
              referrerPolicy="no-referrer"
            />
            <p className="text-sm text-slate-600 dark:text-slate-300 text-center leading-relaxed">
              {questionText}
            </p>
          </div>
        )}
      </ModalSheet>

      {/* Review Answers Modal (ModalSheet + semantic <button> items) */}
      <ModalSheet
        open={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-2xl"
        title={isEn ? 'Summary of 10 KPSP Answers' : 'Ringkasan 10 Jawaban KPSP'}
        description={
          isEn
            ? 'Review all answers before submitting. Tap any question to revisit and edit.'
            : 'Pastikan seluruh jawaban telah sesuai dengan kondisi anak Anda. Ketuk pertanyaan untuk mengubah jawaban.'
        }
        footer={
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => setShowReviewModal(false)}
              className="flex-1 min-h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-sm cursor-pointer"
            >
              {isEn ? 'Back to Questions' : 'Kembali Mengisi'}
            </button>
            <button
              type="button"
              disabled={!isComplete}
              onClick={() => {
                setShowReviewModal(false);
                onSubmit();
              }}
              className={cn(
                "flex-1 min-h-11 px-4 rounded-xl font-bold text-sm text-white shadow-sm transition-all",
                isComplete 
                  ? "bg-[#0F766E] hover:bg-[#115E59] cursor-pointer" 
                  : "bg-slate-400 cursor-not-allowed opacity-60"
              )}
            >
              {isEn ? 'Submit Screening' : 'Kirim Hasil Skrining'}
            </button>
          </div>
        }
      >
        <div className="space-y-2.5">
          {questions.map((q, idx) => {
            const ans = answers[q.id];
            const hasAnswered = ans !== undefined;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setShowReviewModal(false);
                }}
                className="w-full min-h-[56px] p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0F766E] bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-0.5">
                      {t(categoryI18nKeyMap[q.kategori] || q.kategori)}
                    </span>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 line-clamp-2 font-medium leading-snug">
                      {t(`question.${q.id}`)}
                    </p>
                  </div>
                </div>

                <span className={cn(
                  "text-xs font-bold px-3 py-1 rounded-full shrink-0 tabular-nums",
                  hasAnswered && ans === 1 && "bg-teal-50 text-teal-800 border border-teal-200 dark:bg-teal-950/40 dark:text-teal-300",
                  hasAnswered && ans === 0 && "bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300",
                  !hasAnswered && "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                )}>
                  {hasAnswered
                    ? ans === 1
                      ? isEn ? 'Yes (1)' : 'Ya (1)'
                      : isEn ? 'No (0)' : 'Tidak (0)'
                    : isEn ? 'Unanswered' : 'Belum'}
                </span>
              </button>
            );
          })}
        </div>
      </ModalSheet>
    </motion.div>
  );
}
