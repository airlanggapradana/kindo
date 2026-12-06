import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../lib/utils';

export type LiveBannerTone = 'info' | 'success' | 'warning' | 'error';

interface LiveStatusBannerProps {
  tone?: LiveBannerTone;
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<LiveBannerTone, { box: string; icon: React.ComponentType<{ className?: string }> }> = {
  info: {
    box: 'bg-[#F0FDFA] dark:bg-teal-950/40 border-[#99F6E4] dark:border-teal-800/70 text-[#134E4A] dark:text-teal-200',
    icon: Info,
  },
  success: {
    box: 'bg-[#F0FDF4] dark:bg-emerald-950/40 border-[#BBF7D0] dark:border-emerald-800/70 text-[#15803D] dark:text-emerald-200',
    icon: CheckCircle2,
  },
  warning: {
    box: 'bg-[#FFFBEB] dark:bg-amber-950/40 border-[#FDE68A] dark:border-amber-800/70 text-[#B45309] dark:text-amber-200',
    icon: AlertTriangle,
  },
  error: {
    box: 'bg-[#FEF2F2] dark:bg-rose-950/40 border-[#FECACA] dark:border-rose-900/70 text-[#B91C1C] dark:text-rose-200',
    icon: AlertCircle,
  },
};

export function LiveStatusBanner({
  tone = 'info',
  title,
  children,
  action,
  className,
}: LiveStatusBannerProps) {
  const { box, icon: Icon } = TONE_STYLES[tone];
  const isError = tone === 'error';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={cn(
        'p-3.5 sm:p-4 rounded-2xl border flex items-start gap-3 text-sm leading-relaxed',
        box,
        className,
      )}
    >
      <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-bold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
