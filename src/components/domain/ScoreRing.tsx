import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../contexts/LanguageContext';
import { getKpspStatusInfo } from './StatusBadge';

interface ScoreRingProps {
  score: number;
  maxScore?: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
  label?: string;
}

export default function ScoreRing({
  score,
  maxScore = 10,
  size = 140,
  strokeWidth = 10,
  className,
  label,
}: ScoreRingProps) {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const prefersReducedMotion = useReducedMotion();

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = Math.min(Math.max(score / maxScore, 0), 1);
  const strokeDashoffset = circumference - ratio * circumference;

  const statusInfo = getKpspStatusInfo(score, isEn ? 'en' : 'id');
  const displayLabel = label ?? (isEn ? 'KPSP Score' : 'Skor KPSP');

  let color = '#0F766E';
  if (score >= 9) {
    color = '#16A34A';
  } else if (score >= 7) {
    color = '#D97706';
  } else {
    color = '#DC2626';
  }

  const accessibleText = isEn
    ? `${displayLabel}: ${score} out of ${maxScore} (${statusInfo.label})`
    : `${displayLabel}: ${score} dari ${maxScore} (${statusInfo.label})`;

  return (
    <div
      role="img"
      aria-label={accessibleText}
      className={cn('relative inline-flex flex-col items-center justify-center select-none', className)}
    >
      <svg aria-hidden="true" width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800"
          fill="transparent"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          strokeLinecap="round"
          fill="transparent"
        />
      </svg>
      <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-none">
          {score}
          <span className="text-base font-semibold text-slate-500 dark:text-slate-400 ml-0.5">/{maxScore}</span>
        </span>
        {displayLabel && (
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-1 uppercase tracking-wider">
            {displayLabel}
          </span>
        )}
      </div>
    </div>
  );
}
