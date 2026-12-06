import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';

export default function DisclaimerNote({ className }: { className?: string }) {
  const { t } = useLanguage();

  return (
    <aside
      aria-label={t('app.medical_disclaimer_title') || 'Pernyataan Batasan Klinis'}
      className={cn(
        "p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 flex items-start gap-3.5 text-sm sm:text-base text-slate-700 dark:text-slate-200",
        className
      )}
    >
      <ShieldAlert aria-hidden="true" className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4] shrink-0 mt-0.5" />
      <div className="leading-relaxed">
        <span className="font-bold text-slate-900 dark:text-white">
          {t('app.medical_disclaimer_title') || 'Pernyataan Batasan Klinis'}:{' '}
        </span>
        <span>
          {t('app.medical_disclaimer_text') || 'Hasil ini adalah skrining awal, bukan diagnosis. Keputusan klinis tetap berada pada tenaga kesehatan.'}
        </span>
      </div>
    </aside>
  );
}
