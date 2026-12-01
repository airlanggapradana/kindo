import { useMemo } from 'react';
import { addMonths, differenceInCalendarDays, format } from 'date-fns';
import { id as idLocale, enUS } from 'date-fns/locale';
import { CalendarClock, CalendarCheck2, Play } from 'lucide-react';
import { QuestionnaireResult } from '../types';
import { cn, formatAgeCategory } from '../lib/utils';

// KPSP screening is repeated every 3 months (same rule as the dashboard reminder).
// The plan covers 12 months after the last screening = 4 follow-up visits.
export const SCREENING_INTERVAL_MONTHS = 3;
export const SCREENING_PLAN_MONTHS = 12;
const MAX_HISTORY_SHOWN = 6;

type Item =
  | { kind: 'done'; date: Date; result: QuestionnaireResult }
  | { kind: 'overdue' | 'upcoming' | 'now'; date: Date };

function scoreTone(score: number) {
  if (score >= 9) return { dot: 'bg-emerald-500 border-emerald-200 dark:border-emerald-900', text: 'text-emerald-700 dark:text-emerald-300' };
  if (score >= 7) return { dot: 'bg-amber-500 border-amber-200 dark:border-amber-900', text: 'text-amber-700 dark:text-amber-300' };
  return { dot: 'bg-red-500 border-red-200 dark:border-red-900', text: 'text-red-700 dark:text-red-300' };
}

export default function ScreeningTimeline({ history, language, onViewDetail, onStart }: {
  history: QuestionnaireResult[]; // newest first
  language: 'id' | 'en' | string;
  onViewDetail: (result: QuestionnaireResult) => void;
  onStart: () => void;
}) {
  const en = language === 'en';
  const locale = en ? enUS : idLocale;

  const { items, nextLabel } = useMemo(() => {
    const today = new Date();
    const done: Item[] = history.slice(0, MAX_HISTORY_SHOWN).reverse()
      .map(result => ({ kind: 'done' as const, date: new Date(result.createdAt), result }));
    const planned: Item[] = [];
    const last = history[0] ? new Date(history[0].createdAt) : null;

    if (!last) {
      planned.push({ kind: 'now', date: today });
      for (let k = 1; k <= SCREENING_PLAN_MONTHS / SCREENING_INTERVAL_MONTHS - 1; k++) planned.push({ kind: 'upcoming', date: addMonths(today, k * SCREENING_INTERVAL_MONTHS) });
    } else {
      const steps = SCREENING_PLAN_MONTHS / SCREENING_INTERVAL_MONTHS;
      const dates: Date[] = [];
      for (let k = 1; k <= steps; k++) dates.push(addMonths(last, k * SCREENING_INTERVAL_MONTHS));
      // If the child is behind schedule, keep going so there are always upcoming dates ahead.
      while (dates.filter(d => d > today).length < steps) dates.push(addMonths(dates[dates.length - 1], SCREENING_INTERVAL_MONTHS));
      const past = dates.filter(d => d <= today);
      if (past.length) planned.push({ kind: 'overdue', date: past[past.length - 1] });
      dates.filter(d => d > today).slice(0, steps).forEach(date => planned.push({ kind: 'upcoming', date }));
    }
    const first = planned[0];
    const days = first ? differenceInCalendarDays(first.date, today) : 0;
    const label = !first ? '' : first.kind === 'now'
      ? (en ? 'Time for the first screening' : 'Saatnya skrining pertama')
      : first.kind === 'overdue'
        ? (en ? `Overdue by ${Math.abs(days)} days` : `Terlambat ${Math.abs(days)} hari`)
        : days === 0 ? (en ? 'Next screening is today' : 'Skrining berikutnya hari ini')
          : (en ? `Next screening in ${days} days` : `Skrining berikutnya ${days} hari lagi`);
    return { items: [...done, ...planned], nextLabel: label };
  }, [history, en]);

  const lastDoneIndex = items.reduce((acc, item, index) => item.kind === 'done' ? index : acc, -1);
  const overdue = items.some(item => item.kind === 'overdue') || (history.length === 0);

  return (
    <section aria-label={en ? 'Screening schedule' : 'Jadwal skrining'} className="bg-white dark:bg-[#111A2B] rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-card">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-lg sm:text-xl">
            <CalendarClock className="w-5 h-5 text-[#0F766E] dark:text-[#5EEAD4]" />
            {en ? 'Screening Timeline' : 'Timeline Jadwal Skrining'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {en
              ? `Screening history and the next ${SCREENING_PLAN_MONTHS} months of schedule (every ${SCREENING_INTERVAL_MONTHS} months after the last screening).`
              : `Riwayat skrining dan jadwal ${SCREENING_PLAN_MONTHS} bulan ke depan (setiap ${SCREENING_INTERVAL_MONTHS} bulan sejak skrining terakhir).`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {nextLabel && (
            <span className={cn('text-xs font-bold px-3 py-1.5 rounded-full border', overdue
              ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900'
              : 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1] dark:bg-teal-950/40 dark:text-[#5EEAD4] dark:border-teal-800/60')}>
              {nextLabel}
            </span>
          )}
          {overdue && (
            <button onClick={onStart} className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer">
              <Play className="w-3.5 h-3.5" />{en ? 'Start now' : 'Mulai sekarang'}
            </button>
          )}
        </div>
      </div>

      <ol className="flex gap-0 overflow-x-auto pb-2 -mx-2 px-2 snap-x">
        {items.map((item, index) => {
          const isDone = item.kind === 'done';
          const tone = item.kind === 'done' ? scoreTone(item.result.totalScore) : null;
          const connectorBefore = index > 0;
          const connectorSolid = index <= lastDoneIndex;
          return (
            <li key={`${item.kind}-${item.date.toISOString()}-${index}`} className="relative flex-1 min-w-[132px] snap-start">
              {connectorBefore && <span aria-hidden className={cn('absolute top-[11px] left-0 right-1/2', connectorSolid ? 'h-0.5 bg-[#0F766E]/70' : 'border-t-2 border-dashed border-slate-300 dark:border-slate-600')} />}
              {index < items.length - 1 && <span aria-hidden className={cn('absolute top-[11px] left-1/2 right-0', index < lastDoneIndex ? 'h-0.5 bg-[#0F766E]/70' : 'border-t-2 border-dashed border-slate-300 dark:border-slate-600')} />}
              <div className="relative flex flex-col items-center text-center px-2">
                <span className={cn('relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-4',
                  isDone ? tone!.dot
                    : item.kind === 'overdue' ? 'bg-amber-100 border-amber-500 dark:bg-amber-950'
                      : item.kind === 'now' ? 'bg-[#0F766E] border-teal-200 dark:border-teal-900'
                        : 'bg-white border-slate-300 dark:bg-slate-900 dark:border-slate-600')}>
                  {isDone && <CalendarCheck2 className="h-3 w-3 text-white" />}
                </span>
                <p className="mt-3 text-xs font-bold text-slate-900 dark:text-white">{format(item.date, 'dd MMM yyyy', { locale })}</p>
                {item.kind === 'done' ? (
                  <button onClick={() => onViewDetail(item.result)} className="mt-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#5EEAD4] hover:underline cursor-pointer">
                    <span className={tone!.text}>{en ? 'Score' : 'Skor'} {item.result.totalScore}/10</span> · {formatAgeCategory(item.result.ageCategory)}
                  </button>
                ) : (
                  <p className={cn('mt-1 text-[11px] font-semibold', item.kind === 'overdue' ? 'text-amber-700 dark:text-amber-300' : item.kind === 'now' ? 'text-[#0F766E] dark:text-[#5EEAD4]' : 'text-slate-500 dark:text-slate-400')}>
                    {item.kind === 'overdue' ? (en ? 'Overdue' : 'Terlambat') : item.kind === 'now' ? (en ? 'First screening' : 'Skrining pertama') : (en ? 'Scheduled' : 'Terjadwal')}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
